# Identity verification secret

Before deploying the updated `verify-identity` Edge Function, configure a server-side Supabase Edge Function secret named `IDENTITY_HMAC_SECRET` with at least 32 random bytes.

Do not put the secret in source control, frontend environment variables, SQL migrations, or chat. The function intentionally returns HTTP 503 for new Nigerian identity submissions until this secret is configured. Existing identity records are retained and their legacy SHA-256 hashes are still checked during duplicate detection.

The migration adds a keyed-fingerprint column and unique index but does not rewrite legacy hashes because the original identity numbers are not stored and cannot be used to derive HMAC fingerprints.
