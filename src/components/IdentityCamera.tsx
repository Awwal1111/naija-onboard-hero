import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Camera, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { canvasToSmallJpeg } from '@/lib/compressImage'

interface Props {
  facing: 'user' | 'environment'
  instruction: string
  /** Big text shown over the picture, e.g. the one-time code to hold up. */
  overlay?: string
  onCapture: (blob: Blob) => void
}

/** Live camera only (no gallery picker), so photos are taken now, not reused. */
export const IdentityCamera: React.FC<Props> = ({ facing, instruction, overlay, onCapture }) => {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState<{ blob: Blob; url: string } | null>(null)
  const [busy, setBusy] = useState(false)

  const stop = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }, [])

  const start = useCallback(async () => {
    setError(null)
    stop()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } },
        audio: false,
      })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => undefined)
      }
    } catch {
      setError('We could not open your camera. Allow camera access in your browser settings and try again.')
    }
  }, [facing, stop])

  useEffect(() => {
    void start()
    return () => stop()
  }, [start, stop])

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview.url) }, [preview])

  const snap = async () => {
    if (!videoRef.current) return
    setBusy(true)
    try {
      const blob = await canvasToSmallJpeg(videoRef.current)
      setPreview({ blob, url: URL.createObjectURL(blob) })
    } catch {
      setError('Could not take the photo. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  if (error) {
    return (
      <div className="space-y-3 rounded-2xl border border-destructive/30 bg-destructive/5 p-4 text-sm">
        <p>{error}</p>
        <Button variant="outline" onClick={start}>Try again</Button>
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">{instruction}</p>
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-black">
        <video ref={videoRef} playsInline muted className={`h-full w-full object-cover ${facing === 'user' ? '-scale-x-100' : ''} ${preview ? 'hidden' : ''}`} />
        {preview && <img src={preview.url} alt="Your photo" className="h-full w-full object-cover" />}
        {overlay && !preview && (
          <div className="absolute left-3 top-3 rounded-lg bg-background/90 px-3 py-1.5 text-lg font-bold tracking-widest">{overlay}</div>
        )}
      </div>
      {preview ? (
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" onClick={() => setPreview(null)}>
            <RefreshCw className="mr-2 h-4 w-4" /> Retake
          </Button>
          <Button onClick={() => onCapture(preview.blob)}>Use this photo</Button>
        </div>
      ) : (
        <Button className="w-full" onClick={snap} disabled={busy}>
          <Camera className="mr-2 h-4 w-4" /> {busy ? 'Processing…' : 'Take photo'}
        </Button>
      )}
    </div>
  )
}

export default IdentityCamera
