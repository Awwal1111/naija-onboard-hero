import React, { useState, useEffect } from 'react'
import { ArrowLeft, Trash2, Lock, Moon, Sun, Bell, Shield, HelpCircle, FileText, User, Activity, TrendingUp, CheckCircle, ShieldCheck, Phone, Mail, Fingerprint, IdCard, ShieldAlert, Send } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useToast } from '@/hooks/use-toast'
import { useAuth } from '@/hooks/useAuth'
import { useProfile } from '@/hooks/useProfile'
import { useBiometric } from '@/hooks/useBiometric'
import { supabase } from '@/integrations/supabase/client'
import { useUserSecrets } from '@/hooks/useUserSecrets'
import { Logo } from '@/components/ui/logo'
import { Separator } from '@/components/ui/separator'
import { PushNotificationToggle } from '@/components/PushNotificationToggle'
import { EmailVerificationStatus } from '@/components/EmailVerificationBanner'
import { UserBadges } from '@/components/UserBadges'

import { PhoneVerificationDialog } from '@/components/PhoneVerificationDialog'
import { LoginHistoryCard } from '@/components/LoginHistoryCard'
import { AccountTypeSettings } from '@/components/AccountTypeSettings'
import { InternationalSettings } from '@/components/settings/InternationalSettings'
import { UserModeSettings } from '@/components/settings/UserModeSettings'
import { SMSNotificationSettings } from '@/components/settings/SMSNotificationSettings'
import TelegramConnectCard from '@/components/TelegramConnectCard'
import PhysicalWorkTrustedContacts from '@/components/PhysicalWorkTrustedContacts'

const BiometricToggle = () => {
  const { isAvailable, isEnabled, enableBiometric, disableBiometric, loading } = useBiometric()
  
  const handleToggle = async () => {
    if (isEnabled) {
      await disableBiometric()
    } else {
      await enableBiometric()
    }
  }
  
  return (
    <div className="flex items-center gap-3">
      {!isAvailable && (
        <Badge variant="secondary" className="text-xs">Not Available</Badge>
      )}
      {isEnabled && (
        <Badge className="bg-green-500 text-xs">Enabled</Badge>
      )}
      <Switch
        checked={isEnabled}
        onCheckedChange={handleToggle}
        disabled={!isAvailable || loading}
      />
    </div>
  )
}

interface NotificationPreferences {
  chats: boolean
  jobs: boolean
  referrals: boolean
  tasks: boolean
  expertStatus: boolean
}

const Settings = () => {
  const navigate = useNavigate()
  const { toast } = useToast()
  const { user } = useAuth()
  const { profile, updateProfile } = useProfile()
  const { hasPin } = useUserSecrets()
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [notifications, setNotifications] = useState<NotificationPreferences>({
    chats: true,
    jobs: true,
    referrals: true,
    tasks: true,
    expertStatus: true
  })
  const [emailNotifications, setEmailNotifications] = useState(true)
  const [telegramNotifications, setTelegramNotifications] = useState(false)
  const [savingTelegram, setSavingTelegram] = useState(false)
  const [emailDigestFrequency, setEmailDigestFrequency] = useState<'daily' | 'weekly' | 'monthly' | 'never'>('weekly')
  const [phoneVerifyOpen, setPhoneVerifyOpen] = useState(false)
  const [publicProfileEnabled, setPublicProfileEnabled] = useState(false)
  const [savingPublicProfile, setSavingPublicProfile] = useState(false)

  useEffect(() => {
    if (!user) return
    supabase.from('notification_preferences').select('telegram_enabled, email_enabled, category_preferences').eq('user_id', user.id).maybeSingle()
      .then(({ data, error }) => {
        if (error) console.error('Could not load notification preferences:', error)
        setTelegramNotifications(data?.telegram_enabled === true)
        if (data) {
          setEmailNotifications(data.email_enabled !== false)
          if (data.category_preferences && typeof data.category_preferences === 'object') setNotifications(prev => ({ ...prev, ...(data.category_preferences as Partial<NotificationPreferences>) }))
        }
      })
  }, [user?.id])

  useEffect(() => {
    if (profile) {
      setEmailDigestFrequency((profile as any).email_digest_frequency || 'weekly')
      setPublicProfileEnabled((profile as any).public_profile_enabled === true)
    }
  }, [profile])

  useEffect(() => {
    const savedTheme = localStorage.getItem('theme') as 'light' | 'dark' || 'light'
    setTheme(savedTheme)
    document.documentElement.classList.toggle('dark', savedTheme === 'dark')
  }, [])

  const handleThemeChange = (newTheme: 'light' | 'dark') => {
    setTheme(newTheme)
    localStorage.setItem('theme', newTheme)
    document.documentElement.classList.toggle('dark', newTheme === 'dark')
    toast({ title: "Theme Updated", description: `Switched to ${newTheme} mode` })
  }



  const handleNotificationChange = async (key: keyof NotificationPreferences, value: boolean) => {
    const updated = { ...notifications, [key]: value }
    setNotifications(updated)
    if (!user) return
    const { error } = await supabase.from('notification_preferences').upsert({ user_id: user.id, category_preferences: updated, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
    if (error) {
      setNotifications(notifications)
      toast({ title: 'Could not save notification category', description: error.message, variant: 'destructive' })
    }
  }

  const handleDeleteAccount = async () => {
    if (!user?.email) return
    const confirmed = confirm("Submit an account deletion request? Your account will remain active until our support team reviews the request and checks for outstanding orders, escrow, or wallet balances.")
    if (!confirmed) return
    try {
      const { error } = await supabase.from('support_tickets').insert({
        user_id: user.id,
        email: user.email,
        name: user.user_metadata?.full_name || user.email,
        category: 'account',
        subject: 'Account deletion request',
        description: 'I am requesting deletion of my NaijaLancers account and associated personal data, subject to applicable legal, financial, escrow, and record-retention obligations.',
        priority: 'high',
        status: 'open'
      })
      if (error) throw error
      toast({ title: 'Request submitted', description: 'Support will review your account, wallet, and outstanding transactions before processing deletion.' })
    } catch (error) {
      console.error('Account deletion request failed:', error)
      toast({ title: 'Could not submit request', description: 'Please contact support to request account deletion.', variant: 'destructive' })
    }
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="bg-background border-b border-border px-6 py-4 flex items-center justify-between sticky top-0 z-10">
        <div className="flex items-center gap-4">
          <button onClick={() => navigate(-1)}>
            <ArrowLeft className="h-6 w-6 text-muted-foreground hover:text-foreground transition-colors" />
          </button>
          <h1 className="text-xl font-semibold">App Settings</h1>
        </div>
        <Logo />
      </header>

      <div className="px-4 py-6 max-w-2xl mx-auto">
        <Tabs defaultValue="account" className="w-full">
          <TabsList className="w-full grid grid-cols-4 mb-6">
            <TabsTrigger value="account" className="text-xs sm:text-sm">
              <User className="h-4 w-4 mr-1 hidden sm:inline" />
              Account
            </TabsTrigger>
            <TabsTrigger value="notifications" className="text-xs sm:text-sm">
              <Bell className="h-4 w-4 mr-1 hidden sm:inline" />
              Alerts
            </TabsTrigger>
            <TabsTrigger value="verification" className="text-xs sm:text-sm">
              <ShieldCheck className="h-4 w-4 mr-1 hidden sm:inline" />
              Verify
            </TabsTrigger>
            <TabsTrigger value="security" className="text-xs sm:text-sm">
              <Shield className="h-4 w-4 mr-1 hidden sm:inline" />
              Security
            </TabsTrigger>
          </TabsList>

          {/* ===== ACCOUNT TAB ===== */}
          <TabsContent value="account" className="space-y-6">
            {/* Account Actions */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="h-5 w-5" />
                  Account
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium">Analytics</h4>
                    <p className="text-sm text-muted-foreground">View your performance metrics</p>
                  </div>
                  <Button variant="outline" onClick={() => navigate('/analytics')}>
                    <TrendingUp className="h-4 w-4 mr-2" />
                    View
                  </Button>
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium">Activity Log</h4>
                    <p className="text-sm text-muted-foreground">View your recent actions</p>
                  </div>
                  <Button variant="outline" onClick={() => navigate('/activity-log')}>
                    <Activity className="h-4 w-4 mr-2" />
                    View
                  </Button>
                </div>
              </CardContent>
            </Card>

            <AccountTypeSettings />
            <UserModeSettings />
            <InternationalSettings />

            {/* Preferences */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Sun className="h-5 w-5" />
                  Preferences
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium">Theme</h4>
                    <p className="text-sm text-muted-foreground">Light or dark mode</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Sun className={`h-4 w-4 ${theme === 'light' ? 'text-primary' : 'text-muted-foreground'}`} />
                    <Switch 
                      checked={theme === 'dark'} 
                      onCheckedChange={(checked) => handleThemeChange(checked ? 'dark' : 'light')}
                    />
                    <Moon className={`h-4 w-4 ${theme === 'dark' ? 'text-primary' : 'text-muted-foreground'}`} />
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* About */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <HelpCircle className="h-5 w-5" />
                  About
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <button onClick={() => navigate('/terms-conditions')} className="flex items-center gap-3 w-full p-3 rounded-lg hover:bg-accent transition-colors">
                  <FileText className="h-5 w-5 text-muted-foreground" />
                  <span>Terms & Conditions</span>
                </button>
                <button onClick={() => navigate('/help-support')} className="flex items-center gap-3 w-full p-3 rounded-lg hover:bg-accent transition-colors">
                  <HelpCircle className="h-5 w-5 text-muted-foreground" />
                  <span>Help & Support</span>
                </button>
              </CardContent>
            </Card>

            {/* Danger Zone */}
            <Card className="border-destructive/30">
              <CardContent className="pt-6">
                <Button variant="destructive" onClick={handleDeleteAccount} className="w-full">
                  <Trash2 className="h-4 w-4 mr-2" />
                  Request Account Deletion
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ===== NOTIFICATIONS TAB ===== */}
          <TabsContent value="notifications" className="space-y-6">
            {/* In-App Notifications */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bell className="h-5 w-5" />
                  Notification Preferences
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {Object.entries({
                  chats: 'Chat Messages',
                  jobs: 'New Job Posts',
                  referrals: 'Referral Updates',
                  tasks: 'New Tasks Available',
                  expertStatus: 'Expert Status Updates'
                }).map(([key, label]) => (
                  <div key={key} className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">{label}</span>
                    <Switch 
                      checked={notifications[key as keyof NotificationPreferences]}
                      onCheckedChange={(checked) => handleNotificationChange(key as keyof NotificationPreferences, checked)}
                    />
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Email Notifications */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="h-5 w-5" />
                  Email Notifications
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium">Email Alerts</h4>
                    <p className="text-sm text-muted-foreground">Receive email notifications</p>
                  </div>
                  <Switch 
                    checked={emailNotifications}
                    onCheckedChange={async (checked) => {
                      const previous = emailNotifications
                      setEmailNotifications(checked)
                      if (user) {
                        const { error } = await supabase.from('notification_preferences').upsert({ user_id: user.id, email_enabled: checked, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
                        if (error) { setEmailNotifications(previous); toast({ title: 'Could not update email preferences', description: error.message, variant: 'destructive' }) }
                        else {
                          const { error: profileError } = await supabase.from('profiles').update({ email_notifications: checked }).eq('user_id', user.id)
                          if (profileError) console.error('Could not sync legacy email preference:', profileError)
                          toast({ title: checked ? 'Email notifications enabled' : 'Email notifications disabled' })
                        }
                      }
                    }}
                  />
                </div>
                <Separator />
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-medium">Digest Frequency</h4>
                    <p className="text-sm text-muted-foreground">Summary of platform activity</p>
                  </div>
                  <Select 
                    value={emailDigestFrequency} 
                    onValueChange={async (v: 'daily' | 'weekly' | 'monthly' | 'never') => {
                      const previous = emailDigestFrequency
                      if (user) {
                        const { error } = await supabase.from('profiles').update({ email_digest_frequency: v }).eq('user_id', user.id)
                        if (error) {
                          toast({ title: 'Could not save digest frequency', description: error.message, variant: 'destructive' })
                          setEmailDigestFrequency(previous)
                        } else {
                          setEmailDigestFrequency(v)
                          toast({ title: `Digest frequency set to ${v}` })
                        }
                      }
                    }}
                  >
                    <SelectTrigger className="w-32">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="bg-background border border-border z-[100]">
                      <SelectItem value="daily">Daily</SelectItem>
                      <SelectItem value="weekly">Weekly</SelectItem>
                      <SelectItem value="monthly">Monthly</SelectItem>
                      <SelectItem value="never">Never</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </CardContent>
            </Card>

            {/* Telegram notifications require an explicit opt-in and a verified bot link. */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Send className="h-5 w-5" />Telegram Notifications</CardTitle>
                <p className="text-sm text-muted-foreground">Choose whether NaijaLancers may send account and activity alerts to your linked Telegram account.</p>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div><h4 className="font-medium">Allow Telegram alerts</h4><p className="text-xs text-muted-foreground">You can turn this off at any time.</p></div>
                  <Switch checked={telegramNotifications} disabled={savingTelegram || !user} onCheckedChange={async (checked) => {
                    if (!user) return
                    setSavingTelegram(true)
                    const { error } = await supabase.from('notification_preferences').upsert({ user_id: user.id, telegram_enabled: checked, updated_at: new Date().toISOString() }, { onConflict: 'user_id' })
                    if (error) { toast({ title: 'Could not update Telegram settings', description: error.message, variant: 'destructive' }) }
                    else { setTelegramNotifications(checked); toast({ title: checked ? 'Telegram alerts enabled' : 'Telegram alerts disabled' }) }
                    setSavingTelegram(false)
                  }} />
                </div>
                <p className="text-xs text-muted-foreground">Enabling this setting does not link your account. Connect the bot below and verify your email to receive messages.</p>
                <TelegramConnectCard notificationsEnabled={telegramNotifications} />
              </CardContent>
            </Card>

            {/* Push Notifications */}
            <PushNotificationToggle />
            
            {/* SMS Settings */}
            <SMSNotificationSettings />

          </TabsContent>

          {/* ===== VERIFICATION TAB ===== */}
          <TabsContent value="verification" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldCheck className="h-5 w-5" />
                  Verification Status
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Current Badges */}
                <div className="flex items-center justify-between p-3 bg-muted/50 rounded-lg">
                  <div>
                    <h4 className="font-medium">Your Badges</h4>
                    <p className="text-xs text-muted-foreground mt-1">Earned verification badges</p>
                  </div>
                  <UserBadges 
                    badges={{
                      isExpert: profile?.is_expert,
                      emailVerified: (profile as any)?.email_verified,
                      phoneVerified: (profile as any)?.phone_verified,
                      averageRating: profile?.average_rating,
                      ratingCount: profile?.rating_count,
                      avgResponseTimeSeconds: (profile as any)?.avg_response_time_seconds
                    }}
                    size="md"
                  />
                </div>

                <Separator />

                {/* Email Verification */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-full ${(profile as any)?.email_verified ? 'bg-green-100 dark:bg-green-900/30' : 'bg-amber-100 dark:bg-amber-900/30'}`}>
                      <Mail className={`h-4 w-4 ${(profile as any)?.email_verified ? 'text-green-600 dark:text-green-400' : 'text-amber-600 dark:text-amber-400'}`} />
                    </div>
                    <div>
                      <h4 className="font-medium">Email</h4>
                      <p className="text-xs text-muted-foreground">{user?.email}</p>
                    </div>
                  </div>
                  <EmailVerificationStatus 
                    email={user?.email}
                    isVerified={(profile as any)?.email_verified}
                  />
                </div>

                <Separator />

                {/* Phone Verification */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-full ${(profile as any)?.phone_verified ? 'bg-green-100 dark:bg-green-900/30' : 'bg-muted'}`}>
                      <Phone className={`h-4 w-4 ${(profile as any)?.phone_verified ? 'text-green-600 dark:text-green-400' : 'text-muted-foreground'}`} />
                    </div>
                    <div>
                      <h4 className="font-medium">Phone Number</h4>
                      <p className="text-xs text-muted-foreground">
                        {(profile as any)?.phone_verified 
                          ? (profile as any)?.phone_number || 'Verified'
                          : 'Verify via code sent to Telegram'
                        }
                      </p>
                    </div>
                  </div>
                  {(profile as any)?.phone_verified ? (
                    <div className="flex items-center gap-2 text-green-600 dark:text-green-400">
                      <CheckCircle className="h-4 w-4" />
                      <span className="text-sm font-medium">Verified</span>
                    </div>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => setPhoneVerifyOpen(true)}>
                      Verify Phone
                    </Button>
                  )}
                </div>

                <PhoneVerificationDialog 
                  open={phoneVerifyOpen} 
                  onOpenChange={setPhoneVerifyOpen}
                />

                <Separator />



                {/* NIN/BVN Identity Verification */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className={`p-2 rounded-full ${(profile as any)?.identity_verified ? 'bg-green-100 dark:bg-green-900/30' : 'bg-muted'}`}>
                      <IdCard className={`h-4 w-4 ${(profile as any)?.identity_verified ? 'text-green-600 dark:text-green-400' : 'text-muted-foreground'}`} />
                    </div>
                    <div>
                      <h4 className="font-medium">Government ID</h4>
                      <p className="text-xs text-muted-foreground">
                        {(profile as any)?.identity_verified 
                          ? 'Identity verified'
                          : 'Verify with your ID and a live photo'}
                      </p>
                    </div>
                  </div>
                  {(profile as any)?.identity_verified ? (
                    <Badge variant="secondary">Verified</Badge>
                  ) : (
                    <Button size="sm" onClick={() => navigate('/verify-identity')}>Verify</Button>
                  )}
                </div>
              </CardContent>
            </Card>

            {/* Login History */}
            <LoginHistoryCard />
          </TabsContent>

          {/* ===== SECURITY TAB ===== */}
          <TabsContent value="security" className="space-y-6">
            {/* Privacy */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Shield className="h-5 w-5" />
                  Privacy
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border p-3 space-y-3">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <h4 className="font-medium">Public professional profile</h4>
                      <p className="text-sm text-muted-foreground">Allow anyone to view your public NaijaLancers profile. Search engines may index it, helping clients discover your work.</p>
                    </div>
                    <Switch
                      checked={publicProfileEnabled}
                      disabled={savingPublicProfile}
                      onCheckedChange={async (checked) => {
                        const previous = publicProfileEnabled
                        setPublicProfileEnabled(checked)
                        setSavingPublicProfile(true)
                        const result = await updateProfile({ public_profile_enabled: checked })
                        if (!result.success) setPublicProfileEnabled(previous)
                        setSavingPublicProfile(false)
                      }}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">Off by default. Your phone number, email, wallet balance and private account information are not included on the public profile. Google indexing is not guaranteed and may take time.</p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base"><ShieldCheck className="h-4 w-4" />Physical work safety</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                <p className="text-sm text-muted-foreground">View your active in-person work safety setups, meeting points and planned check-ins.</p>
                <Button variant="outline" className="w-full" onClick={() => navigate('/safety')}>Open safety dashboard</Button>
              </CardContent>
            </Card>

            <PhysicalWorkTrustedContacts />

            {/* Biometric Authentication */}
            <Card className="border-primary/20 bg-primary/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Fingerprint className="h-5 w-5 text-primary" />
                  Biometric Authentication
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <p className="font-medium">Fingerprint / Face ID</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      Use fingerprint or Face ID instead of manually entering your transaction PIN on supported Android devices.
                    </p>
                  </div>
                  <BiometricToggle />
                </div>
              </CardContent>
            </Card>

            {/* Security Features */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ShieldAlert className="h-5 w-5" />
                  Security Features
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-4 border rounded-lg">
                  <div className="flex-1">
                    <h4 className="font-medium">Transaction PIN</h4>
                    <p className="text-xs text-muted-foreground mt-1">
                      Secure payments with 4-digit PIN
                    </p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => navigate('/settings/pin')}>
                    <Lock className="h-4 w-4 mr-2" />
                    {hasPin ? 'Change' : 'Set Up'}
                  </Button>
                </div>
                {/* Authenticator setup is hidden while the sign-in check is rolled back, so nobody
                    enrolls an authenticator that login would not enforce. */}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

export default Settings
