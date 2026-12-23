import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-internal-function-token",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

type Json = Record<string, unknown>;

function response(body: Json, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function requiredString(value: unknown, field: string, max = 2000): string {
  if (typeof value !== "string" || !value.trim() || value.length > max) {
    throw new Error(`Invalid ${field}`);
  }
  return value.trim();
}

function optionalString(value: unknown, field: string, max = 500): string | null {
  if (value == null || value === "") return null;
  return requiredString(value, field, max);
}

function optionalUuid(value: unknown, field: string): string | null {
  const v = optionalString(value, field, 64);
  if (v && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v)) {
    throw new Error(`Invalid ${field}`);
  }
  return v;
}

async function isInternalFunctionRequest(req: Request, client: ReturnType<typeof createClient>): Promise<boolean> {
  const token = req.headers.get("x-internal-function-token");
  if (!token || token.length < 32 || token.length > 256) return false;
  const { data, error } = await client.rpc("verify_internal_function_token", { p_token: token });
  return !error && data === true;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return response({ error: "Method not allowed" }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return response({ error: "Server configuration unavailable" }, 500);

  const client = createClient(url, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  if (!(await isInternalFunctionRequest(req, client))) {
    return response({ error: "Unauthorized" }, 401);
  }

  try {
    const rawBody = await req.text();
    if (rawBody.length > 16000) return response({ error: "Request body too large" }, 413);
    const parsed: unknown = JSON.parse(rawBody);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return response({ error: "Request body must be a JSON object" }, 400);
    }
    const body = parsed as Json;
    const action = requiredString(body.action, "action", 40);

    if (action === "list_open_cases") {
      const requestedLimit = body.limit === undefined ? 100 : body.limit;
      if (typeof requestedLimit !== "number" || !Number.isInteger(requestedLimit)) {
        throw new Error("Invalid limit");
      }
      const limit = Math.max(1, Math.min(requestedLimit, 250));
      const { data, error } = await client.rpc("operations_case_list_open", { p_limit: limit });
      if (error) throw error;
      return response({ cases: data ?? [] });
    }

    if (action === "create_or_get_case") {
      const featureKey = requiredString(body.feature_key, "feature_key", 100);
      const summary = requiredString(body.summary, "summary", 2000);
      const issueFingerprint = optionalString(body.issue_fingerprint, "issue_fingerprint", 200);
      const source = optionalString(body.source, "source", 80);
      const gmailThreadId = optionalString(body.gmail_thread_id, "gmail_thread_id", 300);
      const { data, error } = await client.rpc("operations_case_create_or_get", {
        p_user_id: optionalUuid(body.user_id, "user_id"),
        p_support_ticket_id: optionalUuid(body.support_ticket_id, "support_ticket_id"),
        p_feature_key: featureKey,
        p_issue_fingerprint: issueFingerprint,
        p_summary: summary,
        p_source: source,
        p_gmail_thread_id: gmailThreadId,
      });
      if (error) throw error;
      return response({ case_id: data });
    }

    if (action === "append_event") {
      const caseId = requiredString(body.case_id, "case_id", 64);
      if (!/^[0-9a-f-]{36}$/i.test(caseId)) throw new Error("Invalid case_id");
      const eventType = requiredString(body.event_type, "event_type", 40);
      const actorType = requiredString(body.actor_type, "actor_type", 20);
      const summary = requiredString(body.summary, "summary", 2000);
      const gmailMessageId = optionalString(body.gmail_message_id, "gmail_message_id", 300);
      const externalEventId = optionalString(body.external_event_id, "external_event_id", 300);
      const metadata = body.metadata && typeof body.metadata === "object" && !Array.isArray(body.metadata)
        ? body.metadata : {};
      if (JSON.stringify(metadata).length > 4000) throw new Error("metadata too large");
      const { data, error } = await client.rpc("operations_case_append_event", {
        p_case_id: caseId,
        p_event_type: eventType,
        p_actor_type: actorType,
        p_summary: summary,
        p_gmail_message_id: gmailMessageId,
        p_external_event_id: externalEventId,
        p_metadata: metadata,
      });
      if (error) throw error;
      return response({ inserted: data === true, duplicate: data === false });
    }

    if (action === "update_status") {
      const caseId = requiredString(body.case_id, "case_id", 64);
      if (!/^[0-9a-f-]{36}$/i.test(caseId)) throw new Error("Invalid case_id");
      const status = requiredString(body.status, "status", 40);
      const nextAction = optionalString(body.next_action, "next_action", 1000);
      const nextActionAt = optionalString(body.next_action_at, "next_action_at", 50);
      const { data, error } = await client.rpc("operations_case_update_status", {
        p_case_id: caseId,
        p_status: status,
        p_next_action: nextAction,
        p_next_action_at: nextActionAt,
      });
      if (error) throw error;
      return response({ updated: data === true });
    }

    return response({ error: "Unsupported action" }, 400);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Request failed";
    return response({ error: message }, 400);
  }
});
