# Server-issued liveness challenge sessions

## What this adds
- An authenticated Edge Function restricted to super admins issues a random order of blink / left-turn / right-turn challenges.
- Each session is tied to the authenticated user and expires after five minutes. The Edge Function checks for a maximum of five session creations per user in 15 minutes; this count-then-insert check is not atomic under concurrent requests and must be replaced with an atomic database-backed limiter before production.
- A random one-time challenge token is returned once; only its SHA-256 hash is stored.
- The session table has RLS enabled and no direct access for anon or authenticated clients. Only the service role can access it.

## What this does NOT prove
The browser still performs landmark detection locally. A modified client can fake challenge completion, and a photo/video replay may pass. The token binds a later submission to a server-created session; it does not prove that the submitted movements came from a live person.

Do not mark a user verified, set face verification flags, approve identity, or authorize withdrawals from this session or from client-reported completion. A separate trusted server-side presentation-attack detector / verification provider must validate evidence before any production decision.

## Deployment order
1. Apply the migration to a non-production test database first.
2. Deploy `start-liveness-session` with JWT verification enabled.
3. Test authenticated issuance, expiry, per-user rate limit, and denial of direct table access.
4. Add a separate evidence submission / validation endpoint only after selecting and evaluating a trusted PAD approach.
5. Keep the prototype disconnected from `verify-identity`, wallet code, and withdrawal authorization.
