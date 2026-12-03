import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CheckCircle2, Loader2, RefreshCw, ShieldAlert, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { supabase } from '@/integrations/supabase/client';
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from '@/components/ui/dialog';

type Challenge = 'blink' | 'turn_left' | 'turn_right';
type Landmark = { x: number; y: number; z?: number };
type FaceLandmarkerLike = {
  detectForVideo: (video: HTMLVideoElement, timestamp: number) => { faceLandmarks?: Landmark[][] };
  close: () => void;
};

const TASKS_VERSION = '0.10.22';
// Use the package's real ESM bundle (rather than the CDN's generated +esm
// wrapper) and try a second CDN if the first one is unavailable.
const MEDIAPIPE_CDNS = [
  `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${TASKS_VERSION}`,
  `https://unpkg.com/@mediapipe/tasks-vision@${TASKS_VERSION}`,
];
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

async function loadMediaPipeVision() {
  const failures: string[] = [];
  for (const cdn of MEDIAPIPE_CDNS) {
    try {
      const vision = await import(/* @vite-ignore */ `${cdn}/vision_bundle.mjs`);
      const files = await vision.FilesetResolver.forVisionTasks(`${cdn}/wasm`);
      return { vision, files };
    } catch (cause) {
      failures.push(cause instanceof Error ? cause.message : String(cause));
    }
  }
  throw new Error(
    `Could not load the face-detection engine from either CDN. Check your internet connection or try again. ${failures.join(' | ')}`
  );
}

const challengeText: Record<Challenge, string> = {
  blink: 'Blink both eyes once',
  turn_left: 'Slowly turn your head to your left',
  turn_right: 'Slowly turn your head to your right',
};

function eyeAspectRatio(points: Landmark[], indexes: number[]): number {
  const distance = (a: Landmark, b: Landmark) => Math.hypot(a.x - b.x, a.y - b.y);
  const [a, b, c, d, e, f] = indexes.map((index) => points[index]);
  return (distance(b, f) + distance(c, e)) / (2 * distance(a, d));
}

interface SelfHostedLivenessPrototypeProps {
  /** This prototype only reports local challenge completion. It never verifies an account. */
  onChallengeComplete?: (result: { completed: true; sessionId: string; challengeOrder: Challenge[]; completedAt: string }) => void;
}

/**
 * Experimental active-liveness UX using MediaPipe Face Landmarker.
 * This is not an anti-spoofing certification, face match, or identity verification.
 * Do not use its client-side result to authorize withdrawals or set trusted profile fields.
 */
export const SelfHostedLivenessPrototype: React.FC<SelfHostedLivenessPrototypeProps> = ({ onChallengeComplete }) => {
  const [open, setOpen] = useState(false);
  const [starting, setStarting] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [challengeOrder, setChallengeOrder] = useState<Challenge[]>([]);
  const [sessionExpiresAt, setSessionExpiresAt] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [completed, setCompleted] = useState(false);
  const [faceVisible, setFaceVisible] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const landmarkerRef = useRef<FaceLandmarkerLike | null>(null);
  const animationRef = useRef<number | null>(null);
  const busyRef = useRef(false);
  const previousEarRef = useRef<number | null>(null);
  const actionFramesRef = useRef(0);
  const orderRef = useRef<Challenge[]>([]);
  const stepRef = useRef(0);

  const stop = useCallback(() => {
    if (animationRef.current !== null) cancelAnimationFrame(animationRef.current);
    animationRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    landmarkerRef.current?.close();
    landmarkerRef.current = null;
    busyRef.current = false;
    setRunning(false);
    setStarting(false);
  }, []);

  useEffect(() => () => stop(), [stop]);

  const reset = () => {
    stop();
    setError(null);
    setChallengeOrder([]);
    setSessionExpiresAt(null);
    setSessionId(null);
    orderRef.current = [];
    stepRef.current = 0;
    setStep(0);
    setCompleted(false);
    setFaceVisible(false);
    previousEarRef.current = null;
    actionFramesRef.current = 0;
  };

  const finishChallenge = useCallback(() => {
    const result = { completed: true as const, sessionId: sessionId ?? '', challengeOrder: orderRef.current, completedAt: new Date().toISOString() };
    setCompleted(true);
    stop();
    onChallengeComplete?.(result);
  }, [onChallengeComplete, sessionId, stop]);

  const advanceChallenge = useCallback(() => {
    actionFramesRef.current = 0;
    const next = stepRef.current + 1;
    stepRef.current = next;
    setStep(next);
    if (next >= orderRef.current.length) finishChallenge();
  }, [finishChallenge]);

  const start = async () => {
    reset();
    setStarting(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera access is not available in this browser.');
      const media = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 24, max: 30 } },
      });
      streamRef.current = media;
      const video = videoRef.current;
      if (!video) throw new Error('Camera preview could not be initialized.');
      video.srcObject = media;
      await video.play();

      // Keep the model/runtime on the browser; no frames are uploaded by this prototype.
      const { vision, files } = await loadMediaPipeVision();
      const landmarker = await vision.FaceLandmarker.createFromOptions(files, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate: 'CPU' },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
      }) as FaceLandmarkerLike;
      landmarkerRef.current = landmarker;

      // The server is authoritative for challenge order and session expiry.
      // The one-time token stays in memory and is not treated as proof.
      const { data: session, error: sessionError } = await supabase.functions.invoke('start-liveness-session', { method: 'POST' });
      if (sessionError) throw new Error(sessionError.message || 'Could not create a secure test session.');
      const validChallenges: Challenge[] = ['blink', 'turn_left', 'turn_right'];
      if (!session?.success || !session.session_id || !session.challenge_token ||
          !Array.isArray(session.challenge_order) || session.challenge_order.length !== 3 ||
          !validChallenges.every((challenge) => session.challenge_order.includes(challenge)) ||
          !session.expires_at || session.verified !== false) {
        throw new Error(session?.error || 'The server returned an invalid liveness session.');
      }
      const order = session.challenge_order as Challenge[];
      const sessionDeadline = Date.parse(session.expires_at);
      setSessionExpiresAt(session.expires_at);
      setSessionId(session.session_id);
      orderRef.current = order;
      setChallengeOrder(order);
      stepRef.current = 0;
      setStep(0);
      setCompleted(false);
      setError(null);
      setRunning(true);
      setStarting(false);

      const detect = () => {
        if (Date.now() >= sessionDeadline) {
          setError('This server-issued test session has expired. Start a new test.');
          stop();
          return;
        }
        const currentVideo = videoRef.current;
        const detector = landmarkerRef.current;
        if (!currentVideo || !detector || currentVideo.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || busyRef.current) {
          animationRef.current = requestAnimationFrame(detect);
          return;
        }
        busyRef.current = true;
        try {
          const result = detector.detectForVideo(currentVideo, performance.now());
          const face = result.faceLandmarks?.[0];
          setFaceVisible(!!face);
          if (!face) {
            actionFramesRef.current = 0;
            previousEarRef.current = null;
          } else {
            const leftEar = eyeAspectRatio(face, [362, 385, 387, 263, 373, 380]);
            const rightEar = eyeAspectRatio(face, [33, 160, 158, 133, 153, 144]);
            const ear = (leftEar + rightEar) / 2;
            const leftCheek = face[234];
            const rightCheek = face[454];
            const nose = face[1];
            const faceWidth = Math.max(0.001, rightCheek.x - leftCheek.x);
            const noseRatio = (nose.x - leftCheek.x) / faceWidth;
            const current = orderRef.current[stepRef.current];
            let actionDetected = false;

            if (current === 'blink') {
              const wasOpen = (previousEarRef.current ?? 0) > 0.22;
              actionDetected = wasOpen && ear < 0.17;
              previousEarRef.current = ear;
            } else if (current === 'turn_left') {
              actionDetected = noseRatio > 0.59;
            } else if (current === 'turn_right') {
              actionDetected = noseRatio < 0.41;
            }

            actionFramesRef.current = actionDetected ? actionFramesRef.current + 1 : 0;
            const enoughFrames = current === 'blink' ? actionFramesRef.current >= 1 : actionFramesRef.current >= 3;
            if (enoughFrames) advanceChallenge();
          }
        } catch (cause) {
          setError(cause instanceof Error ? cause.message : 'Face landmark detection failed.');
          stop();
        } finally {
          busyRef.current = false;
        }
        if (landmarkerRef.current) animationRef.current = requestAnimationFrame(detect);
      };
      animationRef.current = requestAnimationFrame(detect);
    } catch (cause) {
      stop();
      setError(cause instanceof Error ? cause.message : 'Could not start the liveness prototype.');
    }
  };

  const currentChallenge = challengeOrder[step];

  return (
    <Dialog open={open} onOpenChange={(next) => { if (!next) reset(); setOpen(next); }}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm"><Camera className="mr-2 h-4 w-4" /> Test liveness prototype</Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><Camera className="h-5 w-5" /> Active liveness test</DialogTitle>
          <DialogDescription>
            Experimental camera challenge using on-device face landmarks. This test does not verify your identity.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="relative aspect-video overflow-hidden rounded-lg bg-black">
            <video ref={videoRef} autoPlay playsInline muted className="h-full w-full object-cover" />
            {!running && !completed && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-white">
                <Camera className="h-10 w-10 opacity-70" />
                <span className="text-sm">Camera preview will appear here</span>
              </div>
            )}
            {running && (
              <div className="absolute bottom-3 left-3 rounded bg-black/70 px-3 py-1 text-xs text-white">
                {faceVisible ? 'Face detected' : 'Position your face in the frame'}
              </div>
            )}
          </div>

          {error && <div role="alert" className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}

          {running && currentChallenge && (
            <div className="rounded-lg border p-4">
              <p className="text-xs text-muted-foreground">Server-issued challenge {step + 1} of {challengeOrder.length}</p>
              {sessionExpiresAt && <p className="mt-1 text-xs text-muted-foreground">Session expires: {new Date(sessionExpiresAt).toLocaleTimeString()}</p>}
              <p className="mt-1 font-medium">{challengeText[currentChallenge]}</p>
              <div className="mt-3 flex gap-1">
                {challengeOrder.map((challenge, index) => (
                  <div key={challenge} className={`h-1.5 flex-1 rounded ${index < step ? 'bg-green-500' : index === step ? 'bg-primary' : 'bg-muted'}`} />
                ))}
              </div>
            </div>
          )}

          {completed && (
            <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4">
              <div className="flex items-center gap-2 font-medium"><CheckCircle2 className="h-5 w-5 text-green-600" /> Challenge sequence completed</div>
              <p className="mt-2 text-sm text-muted-foreground">This only confirms that the browser detected the requested movements. It does not prove a live human, defeat replay attacks, match an ID photo, or authorize withdrawals.</p>
            </div>
          )}

          <div className="rounded-md bg-muted p-3 text-xs text-muted-foreground">
            <div className="mb-1 flex items-center gap-2 font-semibold"><ShieldAlert className="h-4 w-4" /> Prototype safety notice</div>
            Camera frames are processed locally and are not uploaded by this component. The challenge order comes from an authenticated, short-lived server session. MediaPipe movement checks can still be spoofed; the session and browser result are not identity verification or a production anti-spoofing solution.
          </div>

          <div className="flex gap-2">
            {running ? (
              <Button variant="outline" className="w-full" onClick={reset}><X className="mr-2 h-4 w-4" /> Stop test</Button>
            ) : (
              <Button className="w-full" onClick={start} disabled={starting}>
                {starting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Loading face model…</> : completed ? <><RefreshCw className="mr-2 h-4 w-4" /> Run again</> : <><Camera className="mr-2 h-4 w-4" /> Start test</>}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default SelfHostedLivenessPrototype;
