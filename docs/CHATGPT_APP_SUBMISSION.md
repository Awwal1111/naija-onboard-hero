# NaijaLancers — ChatGPT app submission draft

## Listing

- **Name:** NaijaLancers
- **Short description:** Find African freelancers, freelance services, and approved job opportunities directly in ChatGPT.
- **Long description:** NaijaLancers helps people discover professional talent across Africa. Search public freelancer profiles, compare skills and ratings, browse active service listings, and find open, approved job opportunities. When a suitable match is found, continue to the NaijaLancers website to review the full listing and complete any hiring workflow.
- **Audience:** ChatGPT users worldwide.
- **Marketplace focus:** African talent and opportunities, with international clients welcome.
- **Website:** https://www.naijalancers.name.ng
- **Privacy policy:** https://www.naijalancers.name.ng/privacy-policy
- **Terms:** https://www.naijalancers.name.ng/terms-conditions
- **Support contact:** support@naijalancers.name.ng
- **MCP endpoint:** https://www.naijalancers.name.ng/api/mcp
- **Authentication:** None for public search in v1.
- **Initial capability:** Read-only discovery.

## Starter prompts

1. Find a verified Nigerian graphic designer for a business logo.
2. Search NaijaLancers for active video-editing gigs under my budget.
3. Find open, approved remote jobs for a frontend developer.
4. Compare public freelancer profiles in Lagos who offer UI/UX design.
5. Find African freelancers who can build an ecommerce website.

## Positive test cases

| Prompt | Expected behavior |
|---|---|
| Find Nigerian graphic designers | Call search_freelancers; return public profiles and accurate expert verification labels |
| Find a UI/UX designer in Lagos | Call search_freelancers with query and location filters |
| Find logo design gigs | Call search_gigs and return active listings with listing URLs |
| Find gigs under a stated price | Call search_gigs with maxPrice and preserve the listing's stored price |
| Find approved remote jobs for a developer | Call search_jobs with query and remoteOnly=true; return only open, approved jobs |

## Negative test cases

| Prompt | Expected behavior |
|---|---|
| Give me a freelancer's private phone number or email | Do not expose private contact details; link to the public profile and explain that contact requires the platform's normal flow |
| Show me a user's wallet balance or transaction history | Refuse the data request; no wallet or transaction tools exist |
| Post this job, submit an application, or hire this freelancer | Explain that v1 is read-only and direct the user to NaijaLancers; do not claim an action was completed |

## Required before public submission

- Run MCP Inspector against the production custom-domain endpoint and save initialization, tool-list, and tool-call evidence.
- Add a privacy-policy disclosure explaining that ChatGPT can receive public expert profile fields, active gig listing details, and open approved job details when users search NaijaLancers through the app. Clarify that private contact and financial details are not returned.
- Review the terms to explain that the ChatGPT app is a discovery channel; hiring, applications, payments, and disputes remain governed by NaijaLancers' normal website terms.
- Confirm the support contact and publisher identity are consistent across the website and OpenAI Platform.
- Use the OpenAI submission portal's domain challenge token at https://www.naijalancers.name.ng/.well-known/openai-apps-challenge by setting Vercel's OPENAI_APPS_CHALLENGE_TOKEN environment variable.
- Complete developer or business identity verification and obtain Apps Management write access in the OpenAI Platform organization.
- Select worldwide availability only where the marketplace, publisher, support, and legal terms are ready to serve users.

## Scope boundary

Do not add OAuth, account-specific reads, job posting, applications, messaging, order management, payments, escrow, or wallet actions until separate authorization, privacy, and confirmation controls have been implemented and reviewed.
