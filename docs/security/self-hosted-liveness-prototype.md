# Self-hosted liveness prototype

## Scope
This is an isolated, experimental active-liveness UI prototype for NaijaLancers. It uses MediaPipe Face Landmarker in the browser and asks the user to complete a randomly ordered blink / head-turn sequence.

## Important security boundary
- This component does **not** verify identity or prove a live human.
- It does not upload camera frames, create trusted verification records, set `profiles.face_verified`, set `identity_verified`, or authorize withdrawals.
- Client-side landmark checks are not trustworthy evidence: a modified browser can forge the result, and movement checks alone do not reliably defeat recorded-video or screen-replay attacks.
- Do not connect the callback to account verification or payout logic.
- Production requires a server-issued, short-lived, one-use challenge session and server-side validation of signed evidence, plus a separately evaluated passive presentation-attack detector and ID-to-selfie face match. Any uploaded biometric evidence needs explicit informed consent, strict access controls, encryption, retention limits, and deletion procedures.

## Runtime
The component loads MediaPipe Tasks Vision and its face-landmarker model from public CDNs at runtime. Camera access requires HTTPS (or localhost) and user permission. The first run needs an internet connection to load the runtime/model.

## Manual test plan
1. Open the component in a secure browser context and grant camera permission.
2. Confirm the challenge order varies between runs.
3. Complete blink, left-turn and right-turn prompts in the displayed order.
4. Confirm the UI only reports local challenge completion and never shows an identity-verified state.
5. Deny camera permission and confirm a readable error is shown.
6. Try a still photo / replayed video and record whether it passes; expected result is that this prototype may be fooled, which is why it must not be used for production decisions.
7. Confirm closing the dialog stops camera tracks and releases the MediaPipe instance.

## Integration
Keep this component separate from `FaceVerificationDialog` during the prototype phase. Add it to an internal/admin test surface only after code review. Do not expose a verified badge or connect it to withdrawals.
