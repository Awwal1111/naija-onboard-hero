import React, { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CheckCircle2, Clock, ShieldCheck, XCircle } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/hooks/use-toast'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Checkbox } from '@/components/ui/checkbox'
import { IdentityCamera } from '@/components/IdentityCamera'

type DocType = 'national_id' | 'drivers_license' | 'voters_card' | 'passport'
type Step = 'intro' | 'front' | 'back' | 'holding' | 'frames' | 'review'

const DOCS: { id: DocType; label: string }[] = [
  { id: 'national_id', label: 'National ID card (NIN)' },
  { id: 'drivers_license', label: "Driver's licence" },
  { id: 'voters_card', label: "Voter's card" },
  { id: 'passport', label: 'International passport' },
]

const FRAME_TEXT: Record<string, string> = {
  front: 'Look straight at the camera',
  left: 'Turn your head slowly to your left',
  right: 'Turn your head slowly to your right',
}

interface Challenge {
  id: string
  challenge_code: string
  challenge_order: string[]
  challenge_expires_at: string
}

const VerifyIdentity: React.FC = () => {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { toast } = useToast()
  const queryClient = useQueryClient()

  const [step, setStep] = useState<Step>('intro')
  const [docType, setDocType] = useState<DocType>('national_id')
  const [consent, setConsent] = useState(false)
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [front, setFront] = useState<Blob | null>(null)
  const [back, setBack] = useState<Blob | null>(null)
  const [holding, setHolding] = useState<Blob | null>(null)
  const [frames, setFrames] = useState<Blob[]>([])
  const [busy, setBusy] = useState(false)

  const { data: latest, isLoading } = useQuery({
    queryKey: ['my-identity-submission', user?.id],
    enabled: !!user,
    queryFn: async () => {
      const { data } = await supabase
        .from('identity_document_submissions' as any)
        .select('id, status, review_reason, created_at')
        .neq('status', 'draft')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      return data as { id: string; status: string; review_reason: string | null; created_at: string } | null
    },
  })

  const [startOver, setStartOver] = useState(false)
  useEffect(() => { if (latest?.status === 'pending') setStartOver(false) }, [latest])

  const needsBack = docType !== 'passport'
  const order = challenge?.challenge_order ?? []
  const frameIndex = frames.length

  const secondsLeft = useMemo(() => {
    if (!challenge) return 0
    return Math.max(0, Math.round((new Date(challenge.challenge_expires_at).getTime() - Date.now()) / 1000))
  }, [challenge, step, frames.length])

  const begin = async () => {
    setBusy(true)
    try {
      const { data, error } = await supabase.rpc('start_identity_submission' as any, { p_doc_type: docType })
      if (error) throw error
      const row = (data as any)?.[0]
      if (!row) throw new Error('Could not start verification')
      setChallenge(row as Challenge)
      setFront(null); setBack(null); setHolding(null); setFrames([])
      setStep('front')
    } catch (e: any) {
      toast({ title: 'Could not start', description: e.message, variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const upload = async (blob: Blob, name: string) => {
    const path = `${user!.id}/${challenge!.id}/${name}.jpg`
    const { error } = await supabase.storage.from('identity-documents').upload(path, blob, { contentType: 'image/jpeg', upsert: true })
    if (error) throw error
    return path
  }

  const submit = async () => {
    if (!challenge || !front || !holding || frames.length !== 3 || (needsBack && !back)) return
    setBusy(true)
    try {
      const [fp, bp, hp, f1, f2, f3] = await Promise.all([
        upload(front, 'front'),
        back ? upload(back, 'back') : Promise.resolve(null),
        upload(holding, 'holding'),
        upload(frames[0], 'frame1'),
        upload(frames[1], 'frame2'),
        upload(frames[2], 'frame3'),
      ])
      const { error } = await supabase.rpc('submit_identity_submission' as any, {
        p_id: challenge.id, p_front: fp, p_back: bp, p_holding: hp, p_frames: [f1, f2, f3],
      })
      if (error) throw error
      await queryClient.invalidateQueries({ queryKey: ['my-identity-submission'] })
      toast({ title: 'Sent for review', description: 'We will check your photos and update you soon.' })
      setChallenge(null)
      setStep('intro')
    } catch (e: any) {
      toast({ title: 'Could not send', description: e.message, variant: 'destructive' })
    } finally {
      setBusy(false)
    }
  }

  const header = (
    <header className="sticky top-0 z-40 flex items-center gap-3 border-b border-border bg-background/95 px-4 py-3 backdrop-blur-sm">
      <Button variant="ghost" size="icon" onClick={() => navigate(-1)} aria-label="Back"><ArrowLeft className="h-5 w-5" /></Button>
      <h1 className="text-lg font-bold">Verify your identity</h1>
    </header>
  )

  if (isLoading) return <div className="min-h-screen bg-background">{header}</div>

  // Status screens
  if (!startOver && latest && step === 'intro') {
    const info =
      latest.status === 'pending'
        ? { icon: Clock, title: 'Under review', text: 'We received your photos. A person on our team will check them, usually within a day or two.' }
        : latest.status === 'approved'
          ? { icon: CheckCircle2, title: 'You are verified', text: 'Your identity is verified. Thank you.' }
          : { icon: XCircle, title: latest.status === 'resubmit' ? 'Please send new photos' : 'Not approved', text: latest.review_reason || 'Please try again with clear photos.' }
    const Icon = info.icon
    return (
      <div className="min-h-screen bg-background">
        {header}
        <main className="mx-auto max-w-md space-y-4 p-4 text-center">
          <Icon className="mx-auto mt-8 h-14 w-14 text-primary" />
          <h2 className="text-xl font-semibold">{info.title}</h2>
          <p className="text-sm text-muted-foreground">{info.text}</p>
          {(latest.status === 'rejected' || latest.status === 'resubmit') && <Button onClick={() => setStartOver(true)}>Try again</Button>}
        </main>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-background pb-10">
      {header}
      <main className="mx-auto max-w-md space-y-4 p-4">
        {step === 'intro' && (
          <>
            <Card>
              <CardContent className="space-y-3 p-4 text-sm">
                <div className="flex items-center gap-2 font-semibold"><ShieldCheck className="h-5 w-5 text-primary" /> What you will need (about 3 minutes)</div>
                <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
                  <li>Your ID, front and back</li>
                  <li>A pen and paper</li>
                  <li>Good light, and your face clearly visible</li>
                </ol>
                <p className="text-xs text-muted-foreground">Photos are taken live with your camera. They are kept private, seen only by our review team, and deleted after the review period.</p>
              </CardContent>
            </Card>
            <div className="space-y-2">
              <p className="text-sm font-medium">Which ID will you use?</p>
              {DOCS.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setDocType(d.id)}
                  className={`w-full rounded-xl border px-4 py-3 text-left text-sm ${docType === d.id ? 'border-primary bg-primary/5 font-medium' : 'border-border'}`}
                >
                  {d.label}
                </button>
              ))}
            </div>
            <label className="flex items-start gap-3 text-sm">
              <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
              <span>I agree that NaijaLancers may use these photos to check who I am, and delete them after the review period.</span>
            </label>
            <Button className="w-full" disabled={!consent || busy} onClick={begin}>{busy ? 'Starting…' : 'Start'}</Button>
          </>
        )}

        {step === 'front' && (
          <IdentityCamera key="front" facing="environment" instruction="Put the FRONT of your ID in view. Make sure all text is sharp and nothing is covered." onCapture={(b) => { setFront(b); setStep(needsBack ? 'back' : 'holding') }} />
        )}
        {step === 'back' && (
          <IdentityCamera key="back" facing="environment" instruction="Now the BACK of your ID." onCapture={(b) => { setBack(b); setStep('holding') }} />
        )}
        {step === 'holding' && challenge && (
          <div className="space-y-3">
            <Card><CardContent className="p-4 text-sm">
              Write this code on paper: <span className="text-xl font-bold tracking-widest">{challenge.challenge_code}</span>
              <br />Hold the paper and your ID next to your face, then take the photo. Code expires in about {Math.ceil(secondsLeft / 60)} min.
            </CardContent></Card>
            <IdentityCamera key="holding" facing="user" overlay={challenge.challenge_code} instruction="Show your face, your ID and the paper with the code." onCapture={(b) => { setHolding(b); setStep('frames') }} />
          </div>
        )}
        {step === 'frames' && challenge && (
          <div className="space-y-3">
            <p className="text-sm font-medium">Quick face check: photo {frameIndex + 1} of 3</p>
            <IdentityCamera
              key={`frame-${frameIndex}`}
              facing="user"
              instruction={FRAME_TEXT[order[frameIndex]] ?? 'Look at the camera'}
              onCapture={(b) => {
                const next = [...frames, b]
                setFrames(next)
                if (next.length === 3) setStep('review')
              }}
            />
          </div>
        )}
        {step === 'review' && (
          <>
            <p className="text-sm text-muted-foreground">Everything is ready. Send it for review.</p>
            <Button className="w-full" disabled={busy} onClick={submit}>{busy ? 'Sending…' : 'Send for review'}</Button>
            <Button variant="ghost" className="w-full" onClick={() => setStep('intro')}>Cancel</Button>
          </>
        )}
      </main>
    </div>
  )
}

export default VerifyIdentity
