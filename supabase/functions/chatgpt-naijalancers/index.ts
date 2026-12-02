import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createMcpHandler, McpServer } from "npm:@modelcontextprotocol/server@2.0.0";
import { createClient } from "npm:@supabase/supabase-js@2.56.1";
import * as z from "npm:zod@4.1.12";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const SITE_URL = "https://naijalancers.name.ng";

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("NaijaLancers MCP is missing Supabase server credentials.");
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

function cleanSearchTerm(value?: string): string {
  return (value ?? "")
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80)
    .toLocaleLowerCase();
}

function includesTerm(values: unknown[], term: string): boolean {
  if (!term) return true;
  return values.some((value) => typeof value === "string" && value.toLocaleLowerCase().includes(term));
}

function expertUrl(profile: { username?: unknown; user_id?: unknown }) {
  const slug =
    typeof profile.username === "string" && profile.username
      ? profile.username
      : typeof profile.user_id === "string"
        ? profile.user_id
        : null;
  return slug ? `${SITE_URL}/p/expert/${encodeURIComponent(slug)}` : SITE_URL;
}

function toolResult(data: Record<string, unknown>) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(data) }],
    structuredContent: data,
  };
}

function toolError(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

const handler = createMcpHandler(() => {
  const server = new McpServer({
    name: "naijalancers",
    version: "1.0.0",
  });

  server.registerTool(
    "search_freelancers",
    {
      title: "Search NaijaLancers freelancers",
      description:
        "Find public freelancer and expert profiles on NaijaLancers. Search by skill, profession, name, bio, or location. The Expert label reflects admin-approved expert status; the separate Verified Expert label is based on the paid verification review.",
      inputSchema: z.object({
        query: z.string().max(80).optional().describe("Skill, profession, name, or keyword"),
        location: z.string().max(80).optional().describe("City, state, or region"),
        limit: z.number().int().min(1).max(10).default(5).describe("Maximum number of results"),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ query, location, limit }) => {
      try {
        const term = cleanSearchTerm(query);
        const place = cleanSearchTerm(location);
        const { data, error } = await db.rpc("get_public_experts");
        if (error) throw error;

        const matches = (data ?? []).filter((profile) => {
          const matchesQuery = includesTerm(
            [profile.full_name, profile.username, profile.profession, profile.bio, profile.skill_category],
            term
          );
          const matchesLocation = includesTerm([profile.state_name], place);
          return matchesQuery && matchesLocation;
        });

        const freelancers = matches.slice(0, limit).map((profile) => ({
          name: profile.full_name || profile.username || "NaijaLancers freelancer",
          username: profile.username,
          profession: profile.profession,
          skillCategory: profile.skill_category,
          yearsExperience: profile.years_experience,
          bio: profile.bio,
          location: profile.state_name,
          rating: profile.average_rating,
          reviewCount: profile.rating_count,
          verifiedExpert: Boolean(profile.is_verified_expert),
          profileImage: profile.profile_picture_url,
          profileUrl: expertUrl(profile),
        }));

        return toolResult({
          source: "NaijaLancers",
          resultCount: freelancers.length,
          freelancers,
          note: "Profiles come from NaijaLancers' public expert directory. Contact and financial details are not shared.",
        });
      } catch (error) {
        console.error("search_freelancers failed", error);
        return toolError("Could not search NaijaLancers freelancer profiles right now.");
      }
    }
  );

  server.registerTool(
    "search_gigs",
    {
      title: "Search NaijaLancers gigs",
      description:
        "Find active services and freelance gigs listed on NaijaLancers. Search by service title, description, category, or freelancer; optionally filter by maximum listed price.",
      inputSchema: z.object({
        query: z.string().max(80).optional().describe("Service, skill, freelancer, or keyword"),
        category: z.string().max(60).optional().describe("Gig category"),
        maxPrice: z.number().nonnegative().optional().describe("Maximum listed price"),
        limit: z.number().int().min(1).max(10).default(5),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ query, category, maxPrice, limit }) => {
      try {
        const term = cleanSearchTerm(query);
        const categoryTerm = cleanSearchTerm(category);
        const { data, error } = await db.rpc("get_public_gigs");
        if (error) throw error;

        const matches = (data ?? []).filter((gig) => {
          const matchesQuery = includesTerm(
            [gig.title, gig.description, gig.category, gig.seller_name, gig.seller_username, gig.seller_profession],
            term
          );
          const matchesCategory = includesTerm([gig.category], categoryTerm);
          const matchesPrice = typeof maxPrice !== "number" || Number(gig.price) <= maxPrice;
          return matchesQuery && matchesCategory && matchesPrice && gig.status === "active";
        });

        const gigs = matches.slice(0, limit).map((gig) => ({
          id: gig.id,
          title: gig.title,
          description: gig.description,
          listedPrice: gig.price,
          category: gig.category,
          images: gig.photo_urls ?? [],
          freelancer: gig.seller_name || gig.seller_username || "NaijaLancers freelancer",
          freelancerProfession: gig.seller_profession,
          gigUrl: `${SITE_URL}/p/gig/${gig.id}`,
          freelancerUrl: expertUrl({ username: gig.seller_username, user_id: gig.user_id }),
        }));

        return toolResult({
          source: "NaijaLancers",
          resultCount: gigs.length,
          gigs,
          note: "Prices are returned as stored in the listing. Open the gig page to confirm its displayed currency and full terms.",
        });
      } catch (error) {
        console.error("search_gigs failed", error);
        return toolError("Could not search NaijaLancers gigs right now.");
      }
    }
  );

  server.registerTool(
    "search_jobs",
    {
      title: "Search NaijaLancers jobs",
      description:
        "Find open, approved job opportunities on NaijaLancers. Search by role, skill, company, description, or location. Only jobs that are open and approved for public viewing are returned.",
      inputSchema: z.object({
        query: z.string().max(80).optional().describe("Job title, skill, industry, or keyword"),
        location: z.string().max(80).optional().describe("Location or region"),
        remoteOnly: z.boolean().optional().describe("Only return remote jobs"),
        limit: z.number().int().min(1).max(10).default(5),
      }),
      annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
    },
    async ({ query, location, remoteOnly, limit }) => {
      try {
        const term = cleanSearchTerm(query);
        const place = cleanSearchTerm(location);
        let request = db
          .from("job_posts")
          .select(
            "id,title,description,company_name,location,job_type,experience_level,budget_min,budget_max,currency,required_skills,application_deadline,is_remote,industry,created_at"
          )
          .eq("status", "open")
          .eq("moderation_status", "approved")
          .order("created_at", { ascending: false })
          .limit(100);

        const { data, error } = await request;
        if (error) throw error;

        const matches = (data ?? []).filter((job) => {
          const matchesQuery = includesTerm(
            [job.title, job.description, job.company_name, job.industry, ...(job.required_skills ?? [])],
            term
          );
          const matchesLocation = includesTerm([job.location], place);
          const matchesRemote = remoteOnly !== true || job.is_remote === true;
          return matchesQuery && matchesLocation && matchesRemote;
        });

        const jobs = matches.slice(0, limit).map((job) => ({
          id: job.id,
          title: job.title,
          description: job.description,
          company: job.company_name,
          location: job.location,
          jobType: job.job_type,
          experienceLevel: job.experience_level,
          budgetMin: job.budget_min,
          budgetMax: job.budget_max,
          currency: job.currency,
          requiredSkills: job.required_skills ?? [],
          applicationDeadline: job.application_deadline,
          remote: job.is_remote,
          industry: job.industry,
          jobUrl: `${SITE_URL}/p/job/${job.id}`,
        }));

        return toolResult({
          source: "NaijaLancers",
          resultCount: jobs.length,
          jobs,
        });
      } catch (error) {
        console.error("search_jobs failed", error);
        return toolError("Could not search NaijaLancers jobs right now.");
      }
    }
  );

  return server;
});

Deno.serve(async (request: Request) => {
  if (request.method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
        "Access-Control-Allow-Headers":
          "authorization, content-type, mcp-protocol-version, mcp-session-id, last-event-id",
        "Access-Control-Expose-Headers": "Mcp-Session-Id, Mcp-Protocol-Version",
      },
    });
  }

  const response = await handler.fetch(request);
  const headers = new Headers(response.headers);
  headers.set("Access-Control-Allow-Origin", "*");
  headers.set("Access-Control-Expose-Headers", "Mcp-Session-Id, Mcp-Protocol-Version");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
});
