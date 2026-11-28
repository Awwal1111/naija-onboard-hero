# NaijaLancers ChatGPT app

This folder contains the first read-only MCP server for the NaijaLancers marketplace.

## Tools in v1

- `search_freelancers`: search public expert profiles; verification is labelled from the profile's explicit verification status.
- `search_gigs`: search active service listings and show public listing pages.
- `search_jobs`: search only open, approved public job posts.

The server deliberately does not expose contact details, account identifiers, wallet data, balances, private messages, applications, or payment actions. It does not create or modify marketplace records.

## Deployment

The function is deployed separately from the Vercel frontend to the active NaijaLancers Supabase project as `chatgpt-naijalancers`.

MCP endpoint:
`https://jxybqmquymxkvxxpiuhv.supabase.co/functions/v1/chatgpt-naijalancers`

The function uses the Supabase Edge Function's server-side `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` environment variables. The service-role key is never returned to ChatGPT or sent to the browser. The function exposes only the explicit public fields selected in each tool.

## Testing

Use the MCP Inspector with Streamable HTTP against the endpoint. Test initialization, tool discovery, empty searches, matching searches, unknown categories, and the maximum result limit. Confirm that results contain only public listing data.

## Next phase

Add OAuth-backed user identity before enabling any account-specific reads or write actions such as job posting, applications, order management, or messaging. Do not add payment or escrow actions until a separate threat model and explicit confirmation flow are reviewed.
