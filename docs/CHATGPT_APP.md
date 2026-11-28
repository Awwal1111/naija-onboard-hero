# NaijaLancers ChatGPT app

This is the first read-only MCP server for the NaijaLancers marketplace.

## Tools in v1

- `search_freelancers`: searches the existing `get_public_experts()` RPC. It returns only public directory fields and uses `expert_verified_at` for the verified-expert label, matching the existing public experts directory.
- `search_gigs`: searches the existing `get_public_gigs()` RPC and returns active public service listings.
- `search_jobs`: searches job posts that are both open and approved for public viewing.

The server deliberately does not expose contact details, email addresses, phone numbers, wallet data, balances, referral codes, private messages, applications, or payment actions. It does not create or modify marketplace records.

## Deployment

The function is deployed separately from the Vercel frontend to the active NaijaLancers Supabase project as `chatgpt-naijalancers`.

MCP endpoint:
`https://jxybqmquymxkvxxpiuhv.supabase.co/functions/v1/chatgpt-naijalancers`

The function uses the Edge Function's server-side `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` environment variables. The service-role key is never returned to ChatGPT or sent to a browser. Every query uses an explicit public-field allowlist or a pre-existing public discovery RPC.

## Security model

- Read-only tools only.
- No OAuth is needed for anonymous public marketplace discovery.
- The Supabase Edge Function is deployed with JWT verification disabled so ChatGPT can discover public listings without a NaijaLancers account.
- Do not add private account data or write tools until OAuth 2.1 identity, per-user authorization, and explicit confirmation flows are implemented.
- Add durable request throttling and audit metrics before public directory submission.

## Validation status

- Confirmed the function is active on the correct Supabase project (deployment version 2).
- Confirmed the two public discovery RPCs used by the server exist in that database.
- A live MCP initialize/tools-call smoke test still needs to be run with MCP Inspector or ChatGPT's custom app setup; this environment cannot issue an outbound POST to the deployed endpoint.

## Next phase

1. Run MCP Inspector against the endpoint and test initialization, tool discovery, and each search tool.
2. Add a ChatGPT-facing UI only if the search results need a richer browsing experience.
3. Implement OAuth before job posting, applications, order management, messaging, or any account-specific actions.
4. Prepare privacy policy, terms, support contact, app metadata, and submission materials for the ChatGPT app directory.
