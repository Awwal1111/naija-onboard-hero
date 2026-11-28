import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '@/hooks/useAuth'
import { supabase } from '@/integrations/supabase/client'
import { toast } from 'sonner'

// Streak rewards: Day 1 = 5 NC, rising to 35 NC on Day 7.
const getStreakReward = (streakDay: number): number => Math.min(Math.max(streakDay, 1), 7) * 5

type ClaimResult = {
  success?: boolean
  already_claimed?: boolean
  streak?: number
  reward?: number
  error?: string
}

export const useDailySignin = () => {
  const { user } = useAuth()
  const [hasSignedInToday, setHasSignedInToday] = useState(false)
  const [loading, setLoading] = useState(true)
  const [claiming, setClaiming] = useState(false)
  const [currentStreak, setCurrentStreak] = useState(0)
  const [nextReward, setNextReward] = useState(5)

  const checkTodaySignin = useCallback(async () => {
    if (!user) {
      setHasSignedInToday(false)
      setCurrentStreak(0)
      setNextReward(5)
      setLoading(false)
      return
    }

    try {
      setLoading(true)
      // Use UTC to match the database claim date.
      const today = new Date().toISOString().slice(0, 10)
      const { data: todaySignin, error: todayError } = await supabase
        .from('daily_signins')
        .select('id, streak_count')
        .eq('user_id', user.id)
        .eq('signin_date', today)
        .maybeSingle()

      if (todayError) throw todayError

      if (todaySignin) {
        const streak = todaySignin.streak_count || 1
        setHasSignedInToday(true)
        setCurrentStreak(streak)
        setNextReward(getStreakReward(streak < 7 ? streak + 1 : 1))
        return
      }

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('current_streak, last_signin_date')
        .eq('user_id', user.id)
        .single()

      if (profileError) throw profileError

      const yesterday = new Date()
      yesterday.setUTCDate(yesterday.getUTCDate() - 1)
      const yesterdayStr = yesterday.toISOString().slice(0, 10)
      const streakContinues = profile?.last_signin_date === yesterdayStr
      const streak = streakContinues ? (profile?.current_streak || 0) : 0

      setHasSignedInToday(false)
      setCurrentStreak(streak)
      setNextReward(getStreakReward(streak > 0 && streak < 7 ? streak + 1 : 1))
    } catch (error) {
      console.error('Error checking daily signin:', error)
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void checkTodaySignin()
  }, [checkTodaySignin])

  const claimDailyBonus = async () => {
    if (!user || hasSignedInToday || claiming) return

    try {
      setClaiming(true)
      // The database determines date, streak, reward, and wallet credit.
      const { data, error } = await supabase.rpc('claim_daily_signin')
      if (error) throw error

      const result = data as ClaimResult
      if (!result?.success) {
        throw new Error(result?.error || 'Could not claim daily sign-in reward')
      }

      const streak = result.streak || 1
      const reward = result.reward || getStreakReward(streak)
      setHasSignedInToday(true)
      setCurrentStreak(streak)
      setNextReward(getStreakReward(streak < 7 ? streak + 1 : 1))

      if (result.already_claimed) {
        toast.info('You have already claimed today’s sign-in reward.')
      } else {
        const streakEmoji = streak >= 7 ? '🔥' : streak >= 3 ? '⚡' : '✨'
        toast.success(`${streakEmoji} Day ${streak} streak! You earned ${reward} NC!`)
      }
    } catch (error) {
      console.error('Error claiming daily signin:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to claim daily bonus. Please try again.')
      await checkTodaySignin()
    } finally {
      setClaiming(false)
    }
  }

  return {
    hasSignedInToday,
    loading,
    claiming,
    currentStreak,
    nextReward,
    claimDailyBonus,
    checkTodaySignin,
    getStreakReward
  }
}
