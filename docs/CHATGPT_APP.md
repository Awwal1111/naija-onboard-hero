# NaijaLancers ChatGPT app

This is the first read-only MCP server for the NaijaLancers marketplace.

## Tools in v1

- `search_freelancers`: searches the existing `get_public_experts()` RPC. It returns only public directory fields and uses `expert_verified_at` for the verified-expert label, matching the existing public expert directory.
- `search_gigs`: searches the existing `get_public_gigs()` RPC and returns active public service listings.
- `search_jobs`: searches job posts that are both open and approved for public viewing.

The server deliberately does not expose contact details, email addresses, phone numbers, wallet data, balances, referral codes, private messages, applications, or payment actions. It does not create or modify marketplace records.

## Deployment

The MCP server runs as a Supabase Edge Function in the active NaijaLancers Supabase project:

`chatgpt-naijalancers`

The public custom-domain endpoint is proxied through the existing Vercel project:

`https://www.naijalancers.name.ng/api/mcp`

The Vercel proxy forwards Streamable HTTP requests to the Supabase function. This keeps the public MCP hostname under NaijaLancers' control for OpenAI domain verification.

The Edge Function uses its server-side `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` environment variables. The service-role key is never returned to ChatGPT or sent to a browser. Every query uses an explicit public-field allowlist or a pre-existing public discovery RPC.

## Domain verification

The Vercel route `/.well-known/openai-apps-challenge` is wired to `api/openai-apps-challenge.ts`. When the OpenAI submission portal issues a domain-verification token, add it to the Vercel project as the encrypted environment variable `OPENAI_APPS_CHALLENGE_TOKEN` for production and redeploy.

## Security model

- Read-only tools only.
- No OAuth is needed for anonymous public marketplace discovery.
- The Supabase Edge Function is deployed with JWT verification disabled so ChatGPT can discover public listings without a NaijaLancers account.
- The proxy forwards only the MCP protocol headers needed for transport and does not expose a general-purpose upstream URL.
- Do not add private account data or write tools until OAuth 2.1 identity, per-user authorization, and explicit confirmation flows are implemented.
- Add durable request throttling and audit metrics before public directory submission.

## Validation status

- Confirmed the Edge Function is active on the correct Supabase project (deployment version 2).
- Confirmed the two public discovery RPCs exist and return public directory data (41 experts and 100 active gigs in the current RPC result set).
- Confirmed six job posts currently meet the open-and-approved filter.
- A live MCP initialize/tools-call smoke test still needs to be run with MCP Inspector or ChatGPT's custom app setup.

## Next phase

1. Deploy the Vercel proxy and challenge route.
2. Run MCP Inspector against `https://www.naijalancers.name.ng/api/mcp` and test initialization, tool discovery, and each search tool.
3. Obtain the OpenAI domain-verification challenge and set `OPENAI_APPS_CHALLENGE_TOKEN` in Vercel.
4. Prepare privacy policy, terms, support contact, app metadata, starter prompts, and submission test cases for the ChatGPT app directory.
5. Implement OAuth before job posting, applications, order management, messaging, or any account-specific actions.
