import { useState, useEffect } from 'react';
import { useAuth } from '@/hooks/useAuth';
import { supabase } from '@/integrations/supabase/client';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { toast } from 'sonner';
import { 
  Code, Copy, Eye, EyeOff, RefreshCw, Loader2, ArrowLeft,
  Wallet, Video, Bell, MessageSquare, Shield, BookOpen,
  Terminal, Play, ChevronRight, ExternalLink, TrendingUp, DollarSign,
  Power, BarChart3, Activity
} from 'lucide-react';
import { Switch } from '@/components/ui/switch';
import { useNavigate } from 'react-router-dom';
import DeveloperEscrow from '@/components/developer/DeveloperEscrow';
import DeveloperMoneyFlows from '@/components/developer/DeveloperMoneyFlows';
import { ShieldCheck, Banknote } from 'lucide-react';

interface ApiEndpoint {
  method: 'GET' | 'POST' | 'PUT' | 'DELETE';
  path: string;
  description: string;
  category: string;
  cost: number;
  rateLimit: number;
  params?: { name: string; type: string; required: boolean; description: string }[];
  response?: string;
}

const API_ENDPOINTS: ApiEndpoint[] = [
  // Wallet APIs
  {
    method: 'POST',
    path: '/wallet/create',
    description: 'Create a new Celo wallet for your user',
    category: 'Web3 Wallet',
    cost: 0,
    rateLimit: 10,
    params: [
      { name: 'external_user_id', type: 'string', required: true, description: 'Your unique user identifier' }
    ],
    response: '{ "address": "0x...", "external_user_id": "user123", "network": "celo-mainnet" }'
  },
  {
    method: 'GET',
    path: '/wallet/balance',
    description: 'Get wallet balance (CELO, cUSD, USDT)',
    category: 'Web3 Wallet',
    cost: 0,
    rateLimit: 100,
    params: [
      { name: 'address', type: 'string', required: false, description: 'Wallet address (or use external_user_id)' },
      { name: 'external_user_id', type: 'string', required: false, description: 'Your user identifier' }
    ],
    response: '{ "balances": { "CELO": "1.5", "cUSD": "100.00", "USDT": "50.00" } }'
  },
  {
    method: 'POST',
    path: '/wallet/transfer',
    description: 'Transfer tokens from one wallet to another',
    category: 'Web3 Wallet',
    cost: 5,
    rateLimit: 50,
    params: [
      { name: 'from_external_user_id', type: 'string', required: true, description: 'Sender user ID' },
      { name: 'to_address', type: 'string', required: true, description: 'Recipient wallet address' },
      { name: 'amount', type: 'number', required: true, description: 'Amount to transfer' },
      { name: 'token', type: 'string', required: false, description: 'Token: CELO, cUSD, USDT (default: cUSD)' }
    ],
    response: '{ "transaction_hash": "0x...", "explorer_url": "https://celoscan.io/tx/..." }'
  },
  // Video APIs
  {
    method: 'POST',
    path: '/video/create-room',
    description: 'Create a video conference room',
    category: 'Video Conferencing',
    cost: 50,
    rateLimit: 20,
    params: [
      { name: 'room_name', type: 'string', required: true, description: 'Display name for the room' },
      { name: 'max_participants', type: 'number', required: false, description: 'Max participants (default: 10)' },
      { name: 'features', type: 'object', required: false, description: '{ screen_sharing, chat, recording }' }
    ],
    response: '{ "room_id": "...", "join_url": "https://...", "embed_code": "<iframe>..." }'
  },
  {
    method: 'POST',
    path: '/video/join-room',
    description: 'Get join credentials for a room',
    category: 'Video Conferencing',
    cost: 0,
    rateLimit: 100,
    params: [
      { name: 'room_id', type: 'string', required: true, description: 'Room ID to join' },
      { name: 'user_name', type: 'string', required: false, description: 'Display name' },
      { name: 'user_id', type: 'string', required: false, description: 'Your user identifier' }
    ],
    response: '{ "join_url": "https://...", "webrtc_config": { "iceServers": [...] } }'
  },
  // Push Notifications (the only notification channel we offer — email/SMS removed)
  {
    method: 'POST',
    path: '/notifications/push',
    description: 'Send a push notification to a NaijaLancers user',
    category: 'Notifications',
    cost: 0.5,
    rateLimit: 500,
    params: [
      { name: 'user_id', type: 'string', required: true, description: 'NaijaLancers user ID' },
      { name: 'title', type: 'string', required: true, description: 'Notification title' },
      { name: 'message', type: 'string', required: true, description: 'Notification body' },
      { name: 'data', type: 'object', required: false, description: 'Custom data payload' }
    ],
    response: '{ "status": "sent" }'
  },

  // AI APIs
  {
    method: 'POST',
    path: '/ai/chat',
    description: 'Send a message to AI assistant',
    category: 'AI Services',
    cost: 1,
    rateLimit: 100,
    params: [
      { name: 'message', type: 'string', required: true, description: 'User message' },
      { name: 'context', type: 'array', required: false, description: 'Previous messages for context' }
    ],
    response: '{ "response": "AI response text...", "usage": { "tokens": 150 } }'
  },
  // Payment APIs
  {
    method: 'POST',
    path: '/payments/escrow/create',
    description: 'Create an escrow payment',
    category: 'Payments',
    cost: 10,
    rateLimit: 50,
    params: [
      { name: 'payer_external_id', type: 'string', required: true, description: 'Payer user ID' },
      { name: 'payee_external_id', type: 'string', required: true, description: 'Payee user ID' },
      { name: 'amount', type: 'number', required: true, description: 'Amount in Naira' },
      { name: 'description', type: 'string', required: false, description: 'Payment description' }
    ],
    response: '{ "escrow_id": "...", "status": "pending", "actions": { "fund": "...", "release": "..." } }'
  },
  // Quidax Ramp Proxy (NGN ↔ USDT)
  {
    method: 'POST',
    path: '/quidax-proxy/quotes',
    description: 'Get a price quote (NGN ↔ USDT) via our Quidax proxy. No Quidax account needed.',
    category: 'Payments',
    cost: 5,
    rateLimit: 100,
    params: [
      { name: 'from_currency', type: 'string', required: true, description: 'e.g. ngn' },
      { name: 'to_currency', type: 'string', required: true, description: 'e.g. usdt' },
      { name: 'from_amount', type: 'number', required: true, description: 'Amount to convert' }
    ],
    response: '{ "data": { "quoted_price": "...", "rate": "..." } }'
  },
  {
    method: 'POST',
    path: '/payments/escrow/create',
    description: 'Create off-chain NC escrow (held in our ledger, instant release)',
    category: 'Payments',
    cost: 10,
    rateLimit: 50,
    params: [
      { name: 'payer_external_id', type: 'string', required: true, description: 'Buyer user ID' },
      { name: 'payee_external_id', type: 'string', required: true, description: 'Seller user ID' },
      { name: 'amount', type: 'number', required: true, description: 'Amount in NC (Naira)' },
      { name: 'description', type: 'string', required: false, description: 'Description' }
    ],
    response: '{ "escrow_id": "esc_...", "status": "funded" }'
  },
  {
    method: 'POST',
    path: '/payments/escrow/release',
    description: 'Release escrow to seller (instant NC credit)',
    category: 'Payments',
    cost: 0,
    rateLimit: 100,
    params: [
      { name: 'escrow_id', type: 'string', required: true, description: 'Escrow ID returned by create' }
    ],
    response: '{ "status": "released", "amount_credited": 1000 }'
  },
  {
    method: 'POST',
    path: '/payments/escrow/refund',
    description: 'Refund escrow back to buyer',
    category: 'Payments',
    cost: 0,
    rateLimit: 100,
    params: [
      { name: 'escrow_id', type: 'string', required: true, description: 'Escrow ID' }
    ],
    response: '{ "status": "refunded" }'
  },
  {
    method: 'POST',
    path: '/payments/credit',
    description: 'Instantly credit NC to one of your end-users (debits your developer NC balance)',
    category: 'Payments',
    cost: 0,
    rateLimit: 200,
    params: [
      { name: 'external_user_id', type: 'string', required: true, description: 'Recipient user ID' },
      { name: 'amount', type: 'number', required: true, description: 'NC to credit' },
      { name: 'reference', type: 'string', required: false, description: 'Your idempotency / display reference' }
    ],
    response: '{ "status": "credited", "new_balance": 5000 }'
  },
  {
    method: 'POST',
    path: '/payments/payout',
    description: 'Debit NC from one of your end-users (returns NC to your developer balance)',
    category: 'Payments',
    cost: 0,
    rateLimit: 200,
    params: [
      { name: 'external_user_id', type: 'string', required: true, description: 'User to debit' },
      { name: 'amount', type: 'number', required: true, description: 'NC to debit' },
      { name: 'reference', type: 'string', required: false, description: 'Reference' }
    ],
    response: '{ "status": "paid", "new_balance": 4500 }'
  },
  {
    method: 'POST',
    path: '/ramp/quote/buy',
    description: 'Quote: NGN → USDT (deposit)',
    category: 'Payments',
    cost: 0,
    rateLimit: 200,
    params: [
      { name: 'ngn_amount', type: 'number', required: true, description: 'Amount in NGN to spend' }
    ],
    response: '{ "ngn": 10000, "usdt": 6.45, "rate": 1550.0 }'
  },
  {
    method: 'POST',
    path: '/ramp/quote/sell',
    description: 'Quote: USDT → NGN (withdraw)',
    category: 'Payments',
    cost: 0,
    rateLimit: 200,
    params: [
      { name: 'usdt_amount', type: 'number', required: true, description: 'USDT to sell' }
    ],
    response: '{ "usdt": 10, "ngn": 15400, "rate": 1540.0 }'
  },
  {
    method: 'POST',
    path: '/ramp/session/buy',
    description: 'Hosted Quidax checkout (NGN card/bank → NC) for an end-user',
    category: 'Payments',
    cost: 50,
    rateLimit: 50,
    params: [
      { name: 'external_user_id', type: 'string', required: true, description: 'User who is depositing' },
      { name: 'ngn_amount', type: 'number', required: true, description: 'NGN to deposit' },
      { name: 'redirect_url', type: 'string', required: false, description: 'Where to send the user after payment' }
    ],
    response: '{ "session_id": "...", "checkout_url": "https://...", "expires_at": "..." }'
  },
  {
    method: 'POST',
    path: '/ramp/session/sell',
    description: 'Withdraw NC to a Nigerian bank account',
    category: 'Payments',
    cost: 50,
    rateLimit: 50,
    params: [
      { name: 'external_user_id', type: 'string', required: true, description: 'User withdrawing' },
      { name: 'ngn_amount', type: 'number', required: true, description: 'NGN to withdraw' },
      { name: 'bank_code', type: 'string', required: true, description: 'Nigerian bank code' },
      { name: 'account_number', type: 'string', required: true, description: '10-digit NUBAN' }
    ],
    response: '{ "payout_id": "...", "status": "processing" }'
  },
  // On-chain escrow + contracts
  {
    method: 'POST',
    path: '/escrow/onchain/deploy',
    description: 'Deploy a per-deal Solidity escrow contract on Celo (cUSD/USDT)',
    category: 'Web3 Wallet',
    cost: 100,
    rateLimit: 20,
    params: [
      { name: 'external_user_id', type: 'string', required: true, description: 'Deployer (signs gasless tx via managed wallet)' },
      { name: 'buyer_address', type: 'string', required: true, description: '0x address of buyer' },
      { name: 'seller_address', type: 'string', required: true, description: '0x address of seller' },
      { name: 'token', type: 'string', required: true, description: 'cUSD or USDT' },
      { name: 'fee_bps', type: 'number', required: false, description: 'Your fee in basis points (max 2000 = 20%)' },
      { name: 'fee_recipient', type: 'string', required: false, description: '0x address (default: platform)' }
    ],
    response: '{ "contract_address": "0x...", "tx_hash": "0x...", "explorer_url": "..." }'
  },
  {
    method: 'POST',
    path: '/contracts/call',
    description: 'Sign and send any contract call from a managed user wallet (gasless, billed in NC)',
    category: 'Web3 Wallet',
    cost: 20,
    rateLimit: 50,
    params: [
      { name: 'external_user_id', type: 'string', required: true, description: 'Whose managed wallet should sign' },
      { name: 'contract_address', type: 'string', required: true, description: 'Target 0x contract' },
      { name: 'abi', type: 'array', required: true, description: 'Function ABI fragment' },
      { name: 'method', type: 'string', required: true, description: 'Method name (e.g. release)' },
      { name: 'args', type: 'array', required: false, description: 'Method arguments' }
    ],
    response: '{ "tx_hash": "0x...", "block_number": 12345 }'
  },
  {
    method: 'POST',
    path: '/contracts/read',
    description: 'Read-only contract call (no gas, no signing)',
    category: 'Web3 Wallet',
    cost: 0,
    rateLimit: 200,
    params: [
      { name: 'contract_address', type: 'string', required: true, description: 'Target contract' },
      { name: 'abi', type: 'array', required: true, description: 'Function ABI fragment' },
      { name: 'method', type: 'string', required: true, description: 'View method name' },
      { name: 'args', type: 'array', required: false, description: 'Arguments' }
    ],
    response: '{ "result": "..." }'
  }
];

const CATEGORIES = [
  { id: 'all', label: 'All APIs', icon: Code },
  { id: 'Payments', label: 'Payments & Escrow', icon: Shield },
  { id: 'Web3 Wallet', label: 'Web3 Wallet', icon: Wallet },
  { id: 'Video Conferencing', label: 'Video', icon: Video },
  { id: 'AI Services', label: 'AI', icon: MessageSquare },
  { id: 'Notifications', label: 'Push', icon: Bell }
];


const getExampleBody = (endpoint: ApiEndpoint) => Object.fromEntries(
  (endpoint.params || [])
    .filter((param) => param.required)
    .map((param) => [
      param.name,
      param.type === 'number' ? 0 : param.type === 'array' ? [] : param.type === 'object' ? {} : `<${param.name}>`
    ])
);

export default function DeveloperPortal() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [apiKey, setApiKey] = useState<string | null>(null); // only set when freshly generated this session
  const [sandboxKey, setSandboxKey] = useState<string | null>(null); // only set when freshly generated this session
  const [apiKeyLast4, setApiKeyLast4] = useState<string | null>(null);
  const [sandboxKeyLast4, setSandboxKeyLast4] = useState<string | null>(null);
  const [showApiKey, setShowApiKey] = useState(false);
  const [showSandboxKey, setShowSandboxKey] = useState(false);
  const [useSandbox, setUseSandbox] = useState(true);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [regeneratingSandbox, setRegeneratingSandbox] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedEndpoint, setSelectedEndpoint] = useState<ApiEndpoint | null>(API_ENDPOINTS[0] ?? null);
  const [testInput, setTestInput] = useState(() => JSON.stringify(getExampleBody(API_ENDPOINTS[0]), null, 2));
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [usage, setUsage] = useState<{ total_calls: number; total_cost: number; this_month: number } | null>(null);
  const [accountType, setAccountType] = useState<string>('personal');
  const [ncBalance, setNcBalance] = useState(0);
  const [apiKeyEnabled, setApiKeyEnabled] = useState(true);
  const [togglingKey, setTogglingKey] = useState(false);
  const [recentCalls, setRecentCalls] = useState<Array<{ endpoint: string; status_code: number; cost_nc: number; created_at: string; external_service: string | null }>>([]);
  const [endpointBreakdown, setEndpointBreakdown] = useState<Array<{ endpoint: string; count: number; cost: number }>>([]);
  const [quidaxStats, setQuidaxStats] = useState({ calls: 0, earned: 0 });


  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    fetchDeveloperData();
  }, [user, authLoading]);

  const fetchDeveloperData = async () => {
    try {
      const [{ data: profile }, { data: secrets }, { data: financial }] = await Promise.all([
        supabase.from('profiles').select('account_type').eq('user_id', user?.id).single(),
        supabase.from('user_secrets').select('api_key_last4, sandbox_api_key_last4, api_key_enabled, api_key_hash, sandbox_api_key_hash').eq('user_id', user?.id).single(),
        supabase.rpc('get_my_financial_profile')
      ]);

      if (profile) {
        // Raw keys are NEVER read back from the DB — only last4 is shown for identification.
        setApiKeyLast4((secrets as any)?.api_key_last4 || null);
        setSandboxKeyLast4((secrets as any)?.sandbox_api_key_last4 || null);
        setApiKeyEnabled((secrets as any)?.api_key_enabled !== false);
        setAccountType((profile as any).account_type || 'personal');
        setNcBalance(Number((financial as any)?.[0]?.wallet_balance ?? 0));
      }


      // Get usage stats
      const startOfMonth = new Date();
      startOfMonth.setDate(1);
      startOfMonth.setHours(0, 0, 0, 0);

      // Egress control: was .limit(500) — reduced to 100 (last 100 calls is plenty for
      // the breakdown + recent-activity feed, and cuts payload ~5x).
      const { data: usageData } = await supabase
        .from('api_usage')
        .select('endpoint, status_code, cost_nc, created_at, external_service')
        .eq('user_id', user?.id)
        .order('created_at', { ascending: false })
        .limit(100);

      if (usageData) {
        const total_calls = usageData.length;
        const total_cost = usageData.reduce((sum, u: any) => sum + (Number(u.cost_nc) || 0), 0);
        const this_month = usageData.filter(u => new Date(u.created_at) >= startOfMonth).length;
        setUsage({ total_calls, total_cost, this_month });

        // Recent 20 calls for the activity feed
        setRecentCalls(usageData.slice(0, 20) as any);

        // Endpoint breakdown
        const groups = new Map<string, { count: number; cost: number }>();
        usageData.forEach((u: any) => {
          const k = u.endpoint || 'unknown';
          const cur = groups.get(k) || { count: 0, cost: 0 };
          cur.count++;
          cur.cost += Number(u.cost_nc) || 0;
          groups.set(k, cur);
        });
        const breakdown = Array.from(groups.entries())
          .map(([endpoint, v]) => ({ endpoint, count: v.count, cost: v.cost }))
          .sort((a, b) => b.count - a.count)
          .slice(0, 10);
        setEndpointBreakdown(breakdown);

        // Quidax-specific stats
        const quidaxRows = usageData.filter((u: any) => u.external_service === 'quidax');
        setQuidaxStats({
          calls: quidaxRows.length,
          earned: quidaxRows.reduce((s: number, r: any) => s + (Number(r.cost_nc) || 0), 0),
        });
      }
    } catch (error) {
      console.error('Error fetching developer data:', error);
    } finally {
      setLoading(false);
    }
  };

  const toggleApiKey = async (enabled: boolean) => {
    if (!user) return;
    setTogglingKey(true);
    try {
      const { error } = await supabase
        .from('user_secrets')
        .update({ api_key_enabled: enabled } as any)
        .eq('user_id', user.id);
      if (error) throw error;
      setApiKeyEnabled(enabled);
      toast.success(enabled ? 'API key enabled — accepting requests' : 'API key disabled — all requests blocked');
    } catch (e: any) {
      toast.error(e.message || 'Failed to update key status');
    } finally {
      setTogglingKey(false);
    }
  };

  const upgradeToDevloper = async () => {
    try {
      setLoading(true);

      // Mark account as developer first (RPC requires authenticated session anyway)
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ account_type: 'developer' } as any)
        .eq('user_id', user?.id);
      if (updateError) throw updateError;

      // Generate both keys — the SQL functions store hashes + last4 and return the raw key once.
      const { data: keyData, error: keyError } = await supabase.rpc('generate_api_key');
      if (keyError || !keyData) throw new Error('Failed to generate API key');

      const { data: sandboxData } = await supabase.rpc('generate_sandbox_api_key');

      setApiKey(keyData);
      setApiKeyLast4(String(keyData).slice(-4));
      if (sandboxData) {
        setSandboxKey(sandboxData);
        setSandboxKeyLast4(String(sandboxData).slice(-4));
      }
      setAccountType('developer');
      toast.success('Welcome! Copy your keys now — they will not be shown again.');
    } catch (error: any) {
      console.error('Upgrade error:', error);
      toast.error(error.message || 'Failed to upgrade account');
    } finally {
      setLoading(false);
    }
  };

  const regenerateApiKey = async () => {
    if (!confirm('Regenerate your LIVE API key?\n\nYour current key will stop working immediately, and the new key will be shown only once. Make sure you can copy it now.')) {
      return;
    }
    try {
      setRegenerating(true);
      const { data: keyData, error: keyError } = await supabase.rpc('generate_api_key');
      if (keyError || !keyData) throw new Error('Failed to generate new API key');
      setApiKey(keyData);
      setApiKeyLast4(String(keyData).slice(-4));
      toast.success('Live key regenerated — copy it now, you will not see it again.');
    } catch (error: any) {
      console.error('Regenerate error:', error);
      toast.error(error.message || 'Failed to regenerate API key');
    } finally {
      setRegenerating(false);
    }
  };

  const regenerateSandboxKey = async () => {
    if (!confirm('Regenerate your sandbox (test) API key?\n\nYour current test key will stop working immediately. Live key is not affected.')) {
      return;
    }
    try {
      setRegeneratingSandbox(true);
      const { data: keyData, error: keyError } = await supabase.rpc('generate_sandbox_api_key');
      if (keyError || !keyData) throw new Error('Failed to generate new sandbox key');
      setSandboxKey(keyData);
      setSandboxKeyLast4(String(keyData).slice(-4));
      toast.success('Sandbox key regenerated — copy it now, you will not see it again.');
    } catch (error: any) {
      console.error('Regenerate sandbox error:', error);
      toast.error(error.message || 'Failed to regenerate sandbox key');
    } finally {
      setRegeneratingSandbox(false);
    }
  };

  const copyApiKey = () => {
    if (apiKey) {
      navigator.clipboard.writeText(apiKey);
      toast.success('API key copied!');
    }

  };

  const copySandboxKey = () => {
    if (sandboxKey) {
      navigator.clipboard.writeText(sandboxKey);
      toast.success('Sandbox key copied!');
    }
  };

  const testEndpoint = async () => {
    const activeKey = useSandbox ? sandboxKey : apiKey;
    if (!selectedEndpoint || !activeKey) {
      toast.error(useSandbox
        ? 'Sandbox key not available in this session. Click regenerate to get a fresh one.'
        : 'Live key not available in this session (keys are shown only once at generation). Regenerate to test, or paste your saved key into your own client.');
      return;
    }
    if (!useSandbox && !confirm('You are about to run this against LIVE mode.\n\nReal NC will be deducted and real funds may move. Continue?')) {
      return;
    }

    setTesting(true);
    setTestResult(null);

    try {
      const body = JSON.parse(testInput);
      const url = `${import.meta.env.VITE_SUPABASE_URL ?? 'https://jxybqmquymxkvxxpiuhv.supabase.co'}/functions/v1/developer-api${selectedEndpoint.path}`;

      const response = await fetch(url, {
        method: selectedEndpoint.method,
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': activeKey,
        },
        body: selectedEndpoint.method !== 'GET' ? JSON.stringify(body) : undefined
      });

      
      const data = await response.json();
      
      setTestResult(JSON.stringify(data, null, 2));
      
      if (response.ok) {
        toast.success('API call successful!');
      } else {
        toast.error(data.error || 'API call failed');
      }
    } catch (error: any) {
      console.error('Test error:', error);
      setTestResult(JSON.stringify({ error: error.message }, null, 2));
      toast.error('Failed to test endpoint: ' + error.message);
    } finally {
      setTesting(false);
    }
  };

  // Business-priority order: payments first, then wallet, video, AI, push
  const CATEGORY_ORDER = ['Payments', 'Web3 Wallet', 'Video Conferencing', 'AI Services', 'Notifications'];
  const sortedEndpoints = [...API_ENDPOINTS].sort((a, b) => {
    const ai = CATEGORY_ORDER.indexOf(a.category);
    const bi = CATEGORY_ORDER.indexOf(b.category);
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });
  const filteredEndpoints = selectedCategory === 'all'
    ? sortedEndpoints
    : sortedEndpoints.filter(e => e.category === selectedCategory);


  const methodColors: Record<string, string> = {
    GET: 'bg-green-500',
    POST: 'bg-blue-500',
    PUT: 'bg-yellow-500',
    DELETE: 'bg-red-500'
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Show upgrade prompt if not a developer
  if (user && accountType !== 'developer') {
    return (
      <div className="min-h-screen bg-background p-4 md:p-8">
        <Button variant="ghost" onClick={() => navigate(-1)} className="mb-6">
          <ArrowLeft className="h-4 w-4 mr-2" /> Back
        </Button>
        
        <div className="max-w-2xl mx-auto text-center space-y-6">
          <div className="w-20 h-20 bg-primary/10 rounded-full flex items-center justify-center mx-auto">
            <Code className="h-10 w-10 text-primary" />
          </div>
          
          <h1 className="text-3xl font-bold">Developer Portal</h1>
          <p className="text-muted-foreground text-lg">
            Wallet-as-a-Service, escrow, NGN ↔ USDT ramps, video, AI, and push —
            everything you need to ship a fintech or marketplace product on Celo.
          </p>
          
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4 my-8">
            {[
              { icon: Shield, label: 'Escrow & Payments', desc: 'NC + on-chain escrow' },
              { icon: Wallet, label: 'Web3 Wallets', desc: 'Managed Celo wallets' },
              { icon: Banknote, label: 'NGN ↔ USDT Ramp', desc: 'Hosted Quidax checkout' },
              { icon: Video, label: 'Video Calls', desc: 'WebRTC conferencing' },
              { icon: MessageSquare, label: 'AI Assistant', desc: 'GPT-powered chat' },
              { icon: Bell, label: 'Push Notifications', desc: 'Reach your users' }

            ].map((item, i) => (
              <Card key={i} className="p-4 text-center">
                <item.icon className="h-8 w-8 mx-auto mb-2 text-primary" />
                <h3 className="font-medium">{item.label}</h3>
                <p className="text-xs text-muted-foreground">{item.desc}</p>
              </Card>
            ))}
          </div>
          
          <Button size="lg" onClick={upgradeToDevloper} className="gap-2">
            <Code className="h-5 w-5" />
            Become a Developer
          </Button>
          
          <p className="text-sm text-muted-foreground">
            Free to start • Pay only for what you use
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="border-b">
        <div className="max-w-7xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-xl font-bold flex items-center gap-2">
                <Code className="h-5 w-5 text-primary" />
                Developer Portal
              </h1>
              <p className="text-sm text-muted-foreground">API Documentation & Testing</p>
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="text-right hidden md:block">
              <p className="text-sm text-muted-foreground">NC Balance</p>
              <p className="font-bold text-primary">₦{ncBalance.toLocaleString()}</p>
            </div>
            <Button variant="outline" size="sm" onClick={() => navigate('/settings')}>
              Top Up
            </Button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* API Key Section */}
        <Card className="mb-6">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <Shield className="h-5 w-5" />
              {user ? 'Your API Keys' : 'Developer access'}
            </CardTitle>
          </CardHeader>
          <CardContent>
            {user ? (
              <div className="grid gap-4 md:grid-cols-2">
                {/* SANDBOX (TEST) KEY */}
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 text-xs font-medium">TEST MODE</span>
                      <span className="text-xs text-muted-foreground">Free • Mocked • No real funds</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Input
                        type={showSandboxKey && sandboxKey ? 'text' : 'password'}
                        value={sandboxKey || (sandboxKeyLast4 ? `nl_test_••••••••••••••${sandboxKeyLast4}` : '')}
                        placeholder="No sandbox key yet — click regenerate"
                        readOnly
                        className="pr-10 font-mono text-sm"
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                        onClick={() => setShowSandboxKey(!showSandboxKey)}
                        disabled={!sandboxKey}
                        title={sandboxKey ? 'Toggle visibility' : 'Full key only shown right after generation'}
                      >
                        {showSandboxKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                    <Button variant="outline" size="sm" onClick={copySandboxKey} disabled={!sandboxKey}>
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="sm" onClick={regenerateSandboxKey} disabled={regeneratingSandbox}>
                      {regeneratingSandbox ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                    </Button>
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">
                    {sandboxKey
                      ? 'Copy this key now — for security it will be hidden on next page load.'
                      : 'Use this key in development & CI. Every endpoint returns a realistic mock response. Never charged.'}
                  </p>
                </div>

                {/* LIVE KEY */}
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-400 px-2 py-0.5 text-xs font-medium">LIVE MODE</span>
                      <span className="text-xs text-muted-foreground">Real funds • NC will be deducted</span>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Input
                        type={showApiKey && apiKey ? 'text' : 'password'}
                        value={apiKey || (apiKeyLast4 ? `nl_live_••••••••••••••${apiKeyLast4}` : '')}
                        placeholder="No live key yet — click regenerate"
                        readOnly
                        className="pr-10 font-mono text-sm"
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="absolute right-1 top-1/2 -translate-y-1/2 h-7 w-7"
                        onClick={() => setShowApiKey(!showApiKey)}
                        disabled={!apiKey}
                        title={apiKey ? 'Toggle visibility' : 'Full key only shown right after generation'}
                      >
                        {showApiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                      </Button>
                    </div>
                    <Button variant="outline" size="sm" onClick={copyApiKey} disabled={!apiKey}>
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button variant="outline" size="sm" onClick={regenerateApiKey} disabled={regenerating}>
                      {regenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                    </Button>
                  </div>
                  {apiKey && (
                    <p className="text-xs text-amber-600 dark:text-amber-400 mt-2">
                      ⚠ Copy this key now — it is hashed at rest and will not be shown again.
                    </p>
                  )}
                  <div className="mt-3 flex items-center justify-between p-2 rounded border bg-background/60">
                    <div className="flex items-center gap-2">
                      <Power className={`h-4 w-4 ${apiKeyEnabled ? 'text-emerald-500' : 'text-destructive'}`} />
                      <p className="text-xs">{apiKeyEnabled ? 'Live key active' : 'Live key disabled'}</p>
                    </div>
                    <Switch checked={apiKeyEnabled} onCheckedChange={toggleApiKey} disabled={togglingKey} />
                  </div>
                </div>

                <p className="md:col-span-2 text-xs text-muted-foreground">
                  Send your chosen key in the <code className="bg-muted px-1 rounded">x-api-key</code> header. Keys prefixed with <code className="bg-muted px-1 rounded">nl_test_</code> always run in sandbox mode.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">
                  Browse the full API reference and code examples in read-only mode. Sign in to generate live + test API keys, run sandbox calls, and use the money or escrow tools.
                </p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <Button onClick={() => navigate('/login')}>Sign in</Button>
                  <Button variant="outline" onClick={() => navigate('/signup')}>Create account</Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>


        {/* Usage Stats */}
        {usage && (
          <div className="grid grid-cols-3 gap-4 mb-6">
            <Card className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground mb-1">
                <Terminal className="h-4 w-4" />
                <span className="text-xs">Total Calls</span>
              </div>
              <p className="text-2xl font-bold">{usage.total_calls.toLocaleString()}</p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground mb-1">
                <TrendingUp className="h-4 w-4" />
                <span className="text-xs">This Month</span>
              </div>
              <p className="text-2xl font-bold">{usage.this_month.toLocaleString()}</p>
            </Card>
            <Card className="p-4">
              <div className="flex items-center gap-2 text-muted-foreground mb-1">
                <DollarSign className="h-4 w-4" />
                <span className="text-xs">Total Spent</span>
              </div>
              <p className="text-2xl font-bold">₦{usage.total_cost.toLocaleString()}</p>
            </Card>
          </div>
        )}

        <Tabs defaultValue="endpoints" className="space-y-4">
          <TabsList>
            <TabsTrigger value="endpoints" className="gap-2">
              <BookOpen className="h-4 w-4" /> API Reference
            </TabsTrigger>
            <TabsTrigger value="sdk" className="gap-2">
              <Code className="h-4 w-4" /> SDK & Webhooks
            </TabsTrigger>
            <TabsTrigger value="stats" className="gap-2">
              <BarChart3 className="h-4 w-4" /> Stats
            </TabsTrigger>
            <TabsTrigger value="playground" className="gap-2">
              <Terminal className="h-4 w-4" /> Playground
            </TabsTrigger>
            <TabsTrigger value="money" className="gap-2">
              <Banknote className="h-4 w-4" /> Money
            </TabsTrigger>
            <TabsTrigger value="escrow" className="gap-2">
              <ShieldCheck className="h-4 w-4" /> Escrow
            </TabsTrigger>
          </TabsList>

          <TabsContent value="money" className="space-y-4">
            <DeveloperMoneyFlows apiKey={apiKey} />
          </TabsContent>

          <TabsContent value="escrow" className="space-y-4">
            <DeveloperEscrow apiKey={apiKey} />
          </TabsContent>

          <TabsContent value="stats" className="space-y-4">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">Total Calls</p>
                <p className="text-2xl font-bold">{usage?.total_calls.toLocaleString() || 0}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">This Month</p>
                <p className="text-2xl font-bold">{usage?.this_month.toLocaleString() || 0}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">NC Spent</p>
                <p className="text-2xl font-bold">₦{usage?.total_cost.toLocaleString() || 0}</p>
              </Card>
              <Card className="p-4">
                <p className="text-xs text-muted-foreground">Quidax Calls</p>
                <p className="text-2xl font-bold">{quidaxStats.calls.toLocaleString()}</p>
                <p className="text-[10px] text-muted-foreground">₦{quidaxStats.earned} fees</p>
              </Card>
            </div>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <TrendingUp className="h-4 w-4" /> Top Endpoints
                </CardTitle>
              </CardHeader>
              <CardContent>
                {endpointBreakdown.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">No API calls yet</p>
                ) : (
                  <div className="space-y-2">
                    {endpointBreakdown.map(b => (
                      <div key={b.endpoint} className="flex items-center justify-between text-sm py-2 border-b last:border-0">
                        <code className="text-xs bg-muted px-2 py-1 rounded">{b.endpoint}</code>
                        <div className="flex items-center gap-3">
                          <span className="text-muted-foreground">{b.count} calls</span>
                          <span className="font-medium">₦{b.cost.toLocaleString()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base flex items-center gap-2">
                  <Activity className="h-4 w-4" /> Recent Activity
                </CardTitle>
                <CardDescription>Last 20 API calls</CardDescription>
              </CardHeader>
              <CardContent>
                {recentCalls.length === 0 ? (
                  <p className="text-sm text-muted-foreground text-center py-4">No recent calls</p>
                ) : (
                  <ScrollArea className="h-[320px]">
                    <div className="space-y-1">
                      {recentCalls.map((c, i) => (
                        <div key={i} className="flex items-center justify-between gap-2 text-xs py-2 border-b last:border-0">
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <Badge variant={c.status_code < 400 ? 'default' : 'destructive'} className="shrink-0 text-[10px]">
                              {c.status_code}
                            </Badge>
                            <code className="truncate">{c.endpoint}</code>
                            {c.external_service && (
                              <Badge variant="outline" className="text-[10px] shrink-0">{c.external_service}</Badge>
                            )}
                          </div>
                          <div className="flex items-center gap-2 shrink-0 text-muted-foreground">
                            <span>₦{c.cost_nc || 0}</span>
                            <span>{new Date(c.created_at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="endpoints" className="space-y-4">
            {/* Category Filter */}
            <ScrollArea className="w-full">
              <div className="flex gap-2 pb-2">
                {CATEGORIES.map(cat => (
                  <Button
                    key={cat.id}
                    variant={selectedCategory === cat.id ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setSelectedCategory(cat.id)}
                    className="gap-2 whitespace-nowrap"
                  >
                    <cat.icon className="h-4 w-4" />
                    {cat.label}
                  </Button>
                ))}
              </div>
            </ScrollArea>

            {/* Endpoints List */}
            <div className="grid gap-3">
              {filteredEndpoints.map((endpoint, i) => {
                const isOpen = selectedEndpoint?.path === endpoint.path;
                const baseUrl = `${import.meta.env.VITE_SUPABASE_URL ?? 'https://YOUR_PROJECT.supabase.co'}/functions/v1/developer-api`;
                const exampleBody = getExampleBody(endpoint);
                const curl = `curl -X ${endpoint.method} '${baseUrl}${endpoint.path}' \\
  -H 'x-api-key: YOUR_API_KEY' \\
  -H 'Content-Type: application/json'${endpoint.method !== 'GET' ? ` \\
  -d '${JSON.stringify(exampleBody)}'` : ''}`;
                const js = `const res = await fetch('${baseUrl}${endpoint.path}', {
  method: '${endpoint.method}',
  headers: {
    'x-api-key': 'YOUR_API_KEY',
    'Content-Type': 'application/json',
  },${endpoint.method !== 'GET' ? `
  body: JSON.stringify(${JSON.stringify(exampleBody, null, 2)}),` : ''}
});
const data = await res.json();`;
                return (
                  <Card
                    key={i}
                    className={`transition-all hover:border-primary ${isOpen ? 'border-primary ring-2 ring-primary/20' : ''}`}
                  >
                    <CardContent className="p-4">
                      <div
                        className="flex items-start justify-between gap-4 cursor-pointer"
                        onClick={() => {
                          setSelectedEndpoint(isOpen ? null : endpoint);
                          setTestInput(JSON.stringify(exampleBody, null, 2));
                        }}
                      >
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <Badge className={`${methodColors[endpoint.method]} text-white text-xs`}>
                              {endpoint.method}
                            </Badge>
                            <code className="text-sm font-mono truncate">{endpoint.path}</code>
                          </div>
                          <p className="text-sm text-muted-foreground">{endpoint.description}</p>
                          <div className="flex items-center gap-4 mt-2 text-xs text-muted-foreground">
                            <span>Rate: {endpoint.rateLimit}/hr</span>
                            <span>Cost: {endpoint.cost > 0 ? `₦${endpoint.cost}` : 'Free'}</span>
                          </div>
                        </div>
                        <ChevronRight className={`h-5 w-5 text-muted-foreground flex-shrink-0 transition-transform ${isOpen ? 'rotate-90' : ''}`} />
                      </div>

                      {isOpen && (
                        <div className="mt-4 space-y-3 border-t pt-4">
                          {endpoint.params && endpoint.params.length > 0 && (
                            <div>
                              <h4 className="text-xs font-semibold mb-2 text-muted-foreground uppercase">Parameters</h4>
                              <div className="space-y-1.5">
                                {endpoint.params.map((p, j) => (
                                  <div key={j} className="text-xs">
                                    <code className="bg-muted px-1.5 py-0.5 rounded">{p.name}</code>
                                    <span className="text-muted-foreground ml-2">{p.type}{p.required && ' • required'}</span>
                                    <p className="text-muted-foreground mt-0.5 ml-1">{p.description}</p>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}

                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <h4 className="text-xs font-semibold text-muted-foreground uppercase">cURL</h4>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 text-xs gap-1"
                                onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(curl); toast.success('Copied'); }}
                              >
                                <Copy className="h-3 w-3" /> Copy
                              </Button>
                            </div>
                            <pre className="bg-muted text-xs p-3 rounded overflow-x-auto font-mono">{curl}</pre>
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <h4 className="text-xs font-semibold text-muted-foreground uppercase">JavaScript</h4>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="h-6 text-xs gap-1"
                                onClick={(e) => { e.stopPropagation(); navigator.clipboard.writeText(js); toast.success('Copied'); }}
                              >
                                <Copy className="h-3 w-3" /> Copy
                              </Button>
                            </div>
                            <pre className="bg-muted text-xs p-3 rounded overflow-x-auto font-mono">{js}</pre>
                          </div>

                          {endpoint.response && (
                            <div>
                              <h4 className="text-xs font-semibold mb-1.5 text-muted-foreground uppercase">Example response</h4>
                              <pre className="bg-muted text-xs p-3 rounded overflow-x-auto font-mono">{endpoint.response}</pre>
                            </div>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          <TabsContent value="sdk" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Mini App SDK Reference</CardTitle>
                <CardDescription>Direct access to the SDK events, webhook flow, and code examples you said were missing.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 md:grid-cols-2">
                  <div className="rounded-lg border p-4 space-y-2">
                    <h3 className="font-medium">Core events</h3>
                    <ul className="text-sm text-muted-foreground space-y-1">
                      <li><code>njl_ready</code> — app announces it is ready</li>
                      <li><code>njl_identify</code> — NaijaLancers sends signed-in user context</li>
                      <li><code>njl_charge</code> → <code>njl_charge_result</code></li>
                      <li><code>njl_payout</code> → <code>njl_payout_result</code></li>
                      <li><code>njl_verify_pin</code> → <code>njl_verify_pin_result</code></li>
                    </ul>
                  </div>
                  <div className="rounded-lg border p-4 space-y-2">
                    <h3 className="font-medium">Webhook delivery</h3>
                    <ul className="text-sm text-muted-foreground space-y-1">
                      <li>Configure per app in <code>Apps → My Apps → Webhook &amp; Secret</code></li>
                      <li>Header: <code>X-Naijalancers-Signature: sha256=&lt;hex&gt;</code></li>
                      <li>Verify against the raw request body using your webhook secret</li>
                      <li>Successful NC and USDT charges are delivered as <code>charge.completed</code></li>
                    </ul>
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-medium">Mini app charge example</h3>
                    <Button asChild variant="outline" size="sm" className="gap-2">
                      <a href="/developers#miniapp-sdk">
                        Open full SDK docs <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  </div>
                  <pre className="bg-muted text-xs p-3 rounded overflow-x-auto font-mono">{`const requestId = 'req_' + Math.random().toString(36).slice(2);
window.parent.postMessage({
  type: 'njl_charge',
  amount: 1.5,
  description: 'Pro Plan',
  charge_type: 'subscription',
  currency: 'USDT',
  to: '0xYourTreasuryAddress',
  requestId,
}, '*');

window.addEventListener('message', (event) => {
  if (event.data?.type === 'njl_charge_result') {
    console.log(event.data.success, event.data.txRef, event.data.error);
  }
});`}</pre>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="font-medium">Webhook verification example</h3>
                    <Button asChild variant="outline" size="sm" className="gap-2">
                      <a href="/developers#webhooks">
                        Open webhook docs <ExternalLink className="h-3.5 w-3.5" />
                      </a>
                    </Button>
                  </div>
                  <pre className="bg-muted text-xs p-3 rounded overflow-x-auto font-mono">{`const sig = req.headers['x-naijalancers-signature'];
const expected = 'sha256=' + crypto
  .createHmac('sha256', process.env.NAIJALANCERS_WEBHOOK_SECRET)
  .update(rawBody)
  .digest('hex');

if (sig !== expected) return res.status(401).end();

const evt = JSON.parse(rawBody.toString());
if (evt.event === 'charge.completed') {
  // store evt.request_id idempotently before granting value
}`}</pre>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="playground" className="space-y-4">
            {selectedEndpoint ? (
              <div className="grid md:grid-cols-2 gap-4">
                {/* Request */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm flex items-center gap-2">
                      <Badge className={`${methodColors[selectedEndpoint.method]} text-white`}>
                        {selectedEndpoint.method}
                      </Badge>
                      <code className="text-sm">{selectedEndpoint.path}</code>
                    </CardTitle>
                    <CardDescription>{selectedEndpoint.description}</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Parameters */}
                    {selectedEndpoint.params && selectedEndpoint.params.length > 0 && (
                      <div>
                        <h4 className="text-sm font-medium mb-2">Parameters</h4>
                        <div className="space-y-2">
                          {selectedEndpoint.params.map((param, i) => (
                            <div key={i} className="text-sm">
                              <code className="bg-muted px-1 rounded">{param.name}</code>
                              <span className="text-muted-foreground ml-2">
                                ({param.type}) {param.required && <Badge variant="outline" className="text-xs ml-1">required</Badge>}
                              </span>
                              <p className="text-xs text-muted-foreground mt-0.5">{param.description}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Request Body */}
                    <div>
                      <h4 className="text-sm font-medium mb-2">Request Body</h4>
                      <textarea
                        value={testInput}
                        onChange={(e) => setTestInput(e.target.value)}
                        className="w-full h-32 p-3 font-mono text-sm bg-muted rounded-md border resize-none"
                        placeholder="{}"
                      />
                    </div>

                    <div className="flex items-center justify-between p-2 rounded-md border bg-muted/40 mb-2">
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${useSandbox ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400' : 'bg-amber-500/15 text-amber-700 dark:text-amber-400'}`}>
                          {useSandbox ? 'TEST MODE' : 'LIVE MODE'}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {useSandbox ? 'Mocked response · no NC charged' : 'Real funds will move · NC will be deducted'}
                        </span>
                      </div>
                      <Switch checked={useSandbox} onCheckedChange={setUseSandbox} />
                    </div>

                    <Button onClick={testEndpoint} disabled={testing} className="w-full gap-2">
                      {testing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                      Send Request {useSandbox ? '(Test)' : '(Live)'}
                    </Button>

                  </CardContent>
                </Card>

                {/* Response */}
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">Response</CardTitle>
                    <CardDescription>
                      {testResult ? 'Live response' : 'Example response'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <pre className="bg-muted p-4 rounded-md overflow-auto text-sm font-mono h-64">
                      {testResult || selectedEndpoint.response || '// Response will appear here'}
                    </pre>
                  </CardContent>
                </Card>
              </div>
            ) : (
              <Card className="p-8 text-center">
                <Terminal className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="font-medium mb-2">Select an API endpoint</h3>
                <p className="text-sm text-muted-foreground">
                  Choose an endpoint from the API Reference tab to test it here
                </p>
              </Card>
            )}
          </TabsContent>
        </Tabs>

        {/* Quick Start */}
        <Card className="mt-6">
          <CardHeader>
            <CardTitle className="text-lg">Quick Start</CardTitle>
          </CardHeader>
          <CardContent>
            <pre className="bg-muted p-4 rounded-md overflow-auto text-sm font-mono">
{`// Example: Create a wallet for your user
const response = await fetch('${import.meta.env.VITE_SUPABASE_URL}/functions/v1/developer-api/wallet/create', {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-api-key': '${apiKey ? `${apiKey.slice(0, 8)}...` : 'YOUR_API_KEY'}'
  },
  body: JSON.stringify({
    external_user_id: 'your-user-123'
  })
});

const { address, network } = await response.json();
console.log('Wallet created:', address);`}
            </pre>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
