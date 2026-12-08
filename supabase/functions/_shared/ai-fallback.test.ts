import { aiFetch } from "./ai-fallback.ts";

function withEnv(values: Record<string, string | undefined>, run: () => Promise<void>) {
  return async () => {
    const previous = Object.fromEntries(Object.keys(values).map((key) => [key, Deno.env.get(key)]));
    const originalFetch = globalThis.fetch;
    for (const [key, value] of Object.entries(values)) {
      if (value === undefined) Deno.env.delete(key);
      else Deno.env.set(key, value);
    }
    try {
      await run();
    } finally {
      globalThis.fetch = originalFetch;
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) Deno.env.delete(key);
        else Deno.env.set(key, value);
      }
    }
  };
}

Deno.test({
  name: "aiFetch falls back to Groq when the primary gateway rejects an unauthenticated request",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: withEnv({ LOVABLE_API_KEY: undefined, GROQ_API_KEY: "test-groq-key", GROQ_MODELS: "openai/gpt-oss-20b", POLLINATIONS_API_KEY: undefined }, async () => {
    const calls: string[] = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("ai.gateway.lovable.dev")) return new Response("unauthorized", { status: 401 });
      if (url.includes("api.groq.com")) {
        if (new Headers(init?.headers).get("Authorization") !== "Bearer test-groq-key") {
          return new Response("missing Groq auth", { status: 401 });
        }
        const body = JSON.parse(String(init?.body));
        if (body.model !== "openai/gpt-oss-20b") return new Response("unexpected model", { status: 400 });
        return Response.json({ choices: [{ message: { content: "Groq fallback works" } }] });
      }
      return new Response("unexpected provider", { status: 500 });
    }) as typeof fetch;

    const response = await aiFetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "user", content: "hello" }] }),
    });
    const result = await response.json();
    if (!response.ok || result.choices?.[0]?.message?.content !== "Groq fallback works") {
      throw new Error("Groq fallback response was not returned");
    }
    if (calls.length !== 2 || !calls[1].includes("api.groq.com")) {
      throw new Error(`Expected primary then Groq; got ${calls.join(", ")}`);
    }
  }),
});

Deno.test({
  name: "Pollinations fallback preserves SSE streaming and sends its secret key",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: withEnv({ LOVABLE_API_KEY: undefined, GROQ_API_KEY: undefined, GROQ_MODELS: "openai/gpt-oss-20b", POLLINATIONS_API_KEY: "test-pollinations-key" }, async () => {
    let pollinationsCalled = false;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("ai.gateway.lovable.dev")) return new Response("unauthorized", { status: 401 });
      if (url.includes("api.groq.com")) return new Response("missing Groq key", { status: 401 });
      if (url.includes("gen.pollinations.ai")) {
        pollinationsCalled = true;
        if (new Headers(init?.headers).get("Authorization") !== "Bearer test-pollinations-key") {
          return new Response("missing Pollinations auth", { status: 401 });
        }
        return new Response("data: {\"choices\":[{\"delta\":{\"content\":\"hello\"}}]}\n\ndata: [DONE]\n", {
          status: 200,
          headers: { "Content-Type": "text/event-stream" },
        });
      }
      return new Response("unexpected provider", { status: 500 });
    }) as typeof fetch;

    const response = await aiFetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ stream: true, messages: [{ role: "user", content: "hello" }] }),
    });
    const streamText = await response.text();
    if (!response.ok || !pollinationsCalled || !streamText.includes("data: [DONE]")) {
      throw new Error("Pollinations SSE stream was not preserved");
    }
    if (response.headers.get("Content-Type") !== "text/event-stream") {
      throw new Error("Pollinations stream content type was not preserved");
    }
  }),
});

Deno.test({
  name: "a failed fallback chain is not executed twice",
  sanitizeOps: false,
  sanitizeResources: false,
  fn: withEnv({ LOVABLE_API_KEY: undefined, GROQ_API_KEY: "test-groq-key", GROQ_MODELS: "openai/gpt-oss-20b", POLLINATIONS_API_KEY: "test-pollinations-key" }, async () => {
    const counts = { primary: 0, groq: 0, pollinations: 0 };
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("ai.gateway.lovable.dev")) {
        counts.primary++;
        return new Response("unauthorized", { status: 401 });
      }
      if (url.includes("api.groq.com")) {
        counts.groq++;
        return new Response("Groq unavailable", { status: 503 });
      }
      if (url.includes("gen.pollinations.ai")) {
        counts.pollinations++;
        return new Response("Pollinations unavailable", { status: 503 });
      }
      return new Response("unexpected provider", { status: 500 });
    }) as typeof fetch;

    let rejected = false;
    try {
      await aiFetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: [{ role: "user", content: "hello" }] }),
      });
    } catch {
      rejected = true;
    }
    if (!rejected || counts.primary !== 1 || counts.groq !== 1 || counts.pollinations !== 1) {
      throw new Error(`Fallback chain should run once; counts: ${JSON.stringify(counts)}`);
    }
  }),
});
