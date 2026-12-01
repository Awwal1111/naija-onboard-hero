import { serve } from "https://deno.land/std@0.168.0/http/server.ts"
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.39.3'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

/**
 * NC SAVINGS - Internal Yield System
 * 
 * Since Moola Market on Celo doesn't support USDT deposits,
 * we implement an internal savings system where:
 * - Users deposit NC to earn yield
 * - Platform pays interest from transaction fees revenue
 * - Interest compounds daily at a fixed APY
 * 
 * This is simpler, more reliable, and doesn't require on-chain transactions.
 */

// Fixed APY for NC savings (can be adjusted by admin)
const DEFAULT_APY = 5.0 // 5% annual yield

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Get authenticated user
    const authHeader = req.headers.get('authorization')
    if (!authHeader) {
      throw new Error('Missing authorization header')
    }

    const token = authHeader.replace('Bearer ', '')
    const { data: { user }, error: authError } = await supabase.auth.getUser(token)

    if (authError || !user) {
      throw new Error('Unauthorized')
    }

    const { action, amount } = await req.json()
    console.log(`[NC_SAVINGS] Action: ${action}, User: ${user.id}, Amount: ${amount}`)

    switch (action) {
      case 'get_apy': {
        // Get APY from system settings or use default
        const { data: apySetting } = await supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'savings_apy')
          .single()

        const apy = apySetting?.value ? parseFloat(apySetting.value) : DEFAULT_APY
        console.log(`[NC_SAVINGS] Current APY: ${apy}%`)

        return new Response(
          JSON.stringify({ success: true, apy: apy.toFixed(2) }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'get_balance': {
        // Get user's staked balance and calculate earned interest
        const { data: position } = await supabase
          .from('usdt_staking_positions')
          .select('*')
          .eq('user_id', user.id)
          .eq('status', 'active')
          .single()

        if (!position) {
          return new Response(
            JSON.stringify({
              success: true,
              position: { amount_staked: 0, amount_earned: 0, total_deposited: 0, total_withdrawn: 0 },
              onChainBalance: '0'
            }),
            { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          )
        }

        // Calculate earned interest since last update
        const { data: apySetting } = await supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'savings_apy')
          .single()
        
        const apy = apySetting?.value ? parseFloat(apySetting.value) : DEFAULT_APY
        const dailyRate = apy / 100 / 365

        const lastUpdate = new Date(position.updated_at || position.created_at)
        const now = new Date()
        const daysSinceUpdate = (now.getTime() - lastUpdate.getTime()) / (1000 * 60 * 60 * 24)
        
        // Compound interest calculation
        const interestEarned = position.amount_staked * dailyRate * daysSinceUpdate
        const totalEarned = (position.amount_earned || 0) + interestEarned

        console.log(`[NC_SAVINGS] Balance: ${position.amount_staked} NC, Earned: ${totalEarned.toFixed(4)} NC`)

        return new Response(
          JSON.stringify({
            success: true,
            position: {
              ...position,
              amount_earned: totalEarned,
              pending_interest: interestEarned
            },
            onChainBalance: position.amount_staked.toString()
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        )
      }

      case 'deposit': {
        const ncAmount = Number(amount);
        if (!Number.isFinite(ncAmount) || ncAmount < 100) {
          throw new Error('Minimum deposit is 100 NC and amount must be valid');
        }
        const { data: apySetting } = await supabase
          .from('system_settings').select('value').eq('key', 'savings_apy').maybeSingle();
        const apy = apySetting?.value ? Number(apySetting.value) : DEFAULT_APY;
        if (!Number.isFinite(apy) || apy < 0 || apy > 100) throw new Error('Savings APY configuration is invalid');

        const { data: result, error: savingsError } = await supabase.rpc('process_nc_savings', {
          p_user_id: user.id,
          p_action: 'deposit',
          p_amount: ncAmount,
          p_apy: apy,
        });
        if (savingsError) throw savingsError;
        await supabase.from('notifications').insert({
          user_id: user.id, type: 'transaction', title: '📈 Savings Deposit Successful',
          message: `You saved ${ncAmount.toLocaleString()} NC and started earning savings interest.`,
          metadata: { amount: ncAmount },
        });
        return new Response(JSON.stringify({
          success: true, ncDeducted: ncAmount,
          message: `Successfully saved ${ncAmount.toLocaleString()} NC!`,
          result,
        }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      case 'withdraw': {
        const ncAmount = Number(amount);
        if (!Number.isFinite(ncAmount) || ncAmount <= 0) throw new Error('Invalid withdrawal amount');
        const { data: apySetting } = await supabase
          .from('system_settings').select('value').eq('key', 'savings_apy').maybeSingle();
        const apy = apySetting?.value ? Number(apySetting.value) : DEFAULT_APY;
        if (!Number.isFinite(apy) || apy < 0 || apy > 100) throw new Error('Savings APY configuration is invalid');

        const { data: result, error: savingsError } = await supabase.rpc('process_nc_savings', {
          p_user_id: user.id,
          p_action: 'withdraw',
          p_amount: ncAmount,
          p_apy: apy,
        });
        if (savingsError) throw savingsError;
        await supabase.from('notifications').insert({
          user_id: user.id, type: 'transaction', title: '💰 Savings Withdrawal Complete',
          message: `Withdrew ${ncAmount.toLocaleString()} NC to your wallet.`,
          metadata: { amount: ncAmount },
        });
        return new Response(JSON.stringify({
          success: true, ncCredited: ncAmount,
          message: `Successfully withdrew ${ncAmount.toLocaleString()} NC!`,
          result,
        }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
      }

      default:
        throw new Error(`Unknown action: ${action}`)
    }

  } catch (error: any) {
    console.error('[NC_SAVINGS] Error:', error)
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
    )
  }
})
