// Shared server-side AI quota gate. Every AI endpoint must call this after authentication.
export async function enforceAiRequestQuota(supabase: {
  rpc: (fn: string) => Promise<{ data: any; error: any }>;
}): Promise<Response | null> {
  const { data, error } = await supabase.rpc("consume_ai_request");

  if (error || !data) {
    console.error("[ai-quota] Could not verify request allowance:", error?.message || "No quota response");
    return new Response(
      JSON.stringify({ error: "AI usage limit could not be verified. Please try again shortly." }),
      { status: 503, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } },
    );
  }

  if (!data.allowed) {
    return new Response(
      JSON.stringify({
        error: data.is_premium
          ? "You have used all 30 Premium AI requests for the last 24 hours."
          : "You have used all 3 free AI requests for the last 24 hours. Upgrade to Premium for 30 requests per 24 hours.",
        code: "AI_DAILY_LIMIT",
        count: data.count,
        limit: data.limit,
        resetAt: data.reset_at,
        isPremium: data.is_premium,
      }),
      { status: 429, headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*" } },
    );
  }

  return null;
}
