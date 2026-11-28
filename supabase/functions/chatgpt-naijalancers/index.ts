import "jsr:@supabase/functions-js/edge-runtime.d.ts";

import { createMcpHandler, McpServer } from "npm:@modelcontextprotocol/server@2.0.0";
import { createClient } from "npm:@supabase/supabase-js@2.56.1";
import * as z from "npm:zod@4.1.12";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL");
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const SITE_URL = "https://www.naijalancers.name.ng";

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  throw new Error("NaijaLancers MCP is missing Supabase server credentials.");
}

const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

type JsonRecord = Record<string, unknown>;

function cleanSearchTerm(value?: string): string {
  return (value ?? "")
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}\s-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
}

function toolResult(data: JsonRecord) {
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

function expertUrl(profile: { username?: string | null; user_id?: string | null }) {
  const slug = profile.username || profile.user_id;
  return slug ? `${SITE_URL}/p/expert/${encodeURIComponent(slug)}` : SITE_URL;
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
        "Find public freelancer and expert profiles on NaijaLancers. Search by skill, profession, name, bio, or Nigerian location. Results clearly distinguish profiles marked verified from those not marked verified. Never infer verification from ratings or profile completeness.",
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
        let request = db
          .from("profiles")
          .select(
            "user_id,full_name,username,bio,profession,profile_picture_url,state_name,lga_name,country_code,average_rating,rating_count,completed_jobs_count,verification_status,is_expert"
          )
          .eq("is_expert", true)
          .order("average_rating", { ascending: false, nullsFirst: false })
          .limit(limit);

        if (term) {
          request = request.or(
            `full_name.ilike.%${term}%,username.ilike.%${term}%,profession.ilike.%${term}%,bio.ilike.%${term}%`
          );
        }
        if (place) request = request.ilike("state_name", `%${place}%`);

        const { data, error } = await request;
        if (error) throw error;

        const freelancers = (data ?? []).map((profile) => ({
          name: profile.full_name || profile.username || "NaijaLancers freelancer",
          username: profile.username,
          profession: profile.profession,
          bio: profile.bio,
          location: [profile.lga_name, profile.state_name, profile.country_code]
            .filter(Boolean)
            .join(", "),
          rating: profile.average_rating,
          reviewCount: profile.rating_count,
          completedJobs: profile.completed_jobs_count,
          verificationStatus:
            profile.verification_status === "verified" ? "Verified" : "Not marked verified",
          profileImage: profile.profile_picture_url,
          profileUrl: expertUrl(profile),
        }));

        return toolResult({
          source: "NaijaLancers",
          resultCount: freelancers.length,
          freelancers,
          note: "Verification labels reflect the current NaijaLancers profile record. Contact and financial details are not shared.",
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
        "Find active services and freelance gigs listed on NaijaLancers. Search by service title, description, category, provider, or filter by maximum listed price.",
      inputSchema: z.object({
        query: z.string().max(80).optional().describe("Service, skill, or keyword"),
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
        let request = db
          .from("jobs_services")
          .select(
            "id,user_id,title,description,price,category,photo_urls,average_rating,review_count,delivery_days,status"
          )
          .eq("status", "active")
          .order("average_rating", { ascending: false, nullsFirst: false })
          .limit(limit);

        if (term) request = request.or(
          `title.ilike.%${term}%,description.ilike.%${term}%,category.ilike.%${term}%`
        );
        if (categoryTerm) request = request.ilike("category", `%${categoryTerm}%`);
        if (typeof maxPrice === "number") request = request.lte("price", maxPrice);

        const { data, error } = await request;
        if (error) throw error;

        const userIds = [...new Set((data ?? []).map((gig) => gig.user_id).filter(Boolean))];
        const profileMap = new Map<string, JsonRecord>();
        if (userIds.length) {
          const { data: profiles, error: profileError } = await db
            .from("profiles")
            .select("user_id,full_name,username,profession,verification_status")
            .in("user_id", userIds);
          if (profileError) throw profileError;
          for (const profile of profiles ?? []) profileMap.set(profile.user_id, profile);
        }

        const gigs = (data ?? []).map((gig) => {
          const profile = profileMap.get(gig.user_id) ?? {};
          return {
            id: gig.id,
            title: gig.title,
            description: gig.description,
            listedPrice: gig.price,
            category: gig.category,
            rating: gig.average_rating,
            reviewCount: gig.review_count,
            deliveryDays: gig.delivery_days,
            images: gig.photo_urls ?? [],
            freelancer: profile.full_name || profile.username || "NaijaLancers freelancer",
            freelancerProfession: profile.profession,
            freelancerVerification:
              profile.verification_status === "verified" ? "Verified" : "Not marked verified",
            gigUrl: `${SITE_URL}/p/gig/${gig.id}`,
            freelancerUrl: expertUrl(profile),
          };
        });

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
          .limit(limit);

        if (term) request = request.or(
          `title.ilike.%${term}%,description.ilike.%${term}%,company_name.ilike.%${term}%,industry.ilike.%${term}%`
        );
        if (place) request = request.ilike("location", `%${place}%`);
        if (remoteOnly === true) request = request.eq("is_remote", true);

        const { data, error } = await request;
        if (error) throw error;

        const jobs = (data ?? []).map((job) => ({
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
