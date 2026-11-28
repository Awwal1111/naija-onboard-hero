import { Readable } from "node:stream";

export const config = {
  api: { bodyParser: false },
};

const UPSTREAM_MCP_URL =
  "https://jxybqmquymxkvxxpiuhv.supabase.co/functions/v1/chatgpt-naijalancers";
const MAX_REQUEST_BYTES = 1024 * 1024;
const SUPABASE_PUBLISHABLE_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const FORWARDED_REQUEST_HEADERS = [
  "accept",
  "content-type",
  "authorization",
  "mcp-protocol-version",
  "mcp-session-id",
  "last-event-id",
];

async function readBody(req: any): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > MAX_REQUEST_BYTES) {
      throw new Error("REQUEST_TOO_LARGE");
    }
    chunks.push(buffer);
  }

  return Buffer.concat(chunks);
}

function copyHeader(source: Headers, target: any, name: string) {
  const value = source.get(name);
  if (value) target.setHeader(name, value);
}

export default async function handler(req: any, res: any) {
  const method = String(req.method || "GET").toUpperCase();
  if (!["GET", "POST", "DELETE", "OPTIONS"].includes(method)) {
    res.setHeader("Allow", "GET, POST, DELETE, OPTIONS");
    return res.status(405).json({ error: "Method not allowed" });
  }

  const headers = new Headers();
  if (SUPABASE_PUBLISHABLE_KEY) headers.set("apikey", SUPABASE_PUBLISHABLE_KEY);
  for (const name of FORWARDED_REQUEST_HEADERS) {
    const value = req.headers[name];
    if (typeof value === "string") headers.set(name, value);
    else if (Array.isArray(value)) headers.set(name, value.join(", "));
  }

  try {
    const body =
      method === "GET" || method === "OPTIONS"
        ? undefined
        : await readBody(req);

    const upstream = await fetch(UPSTREAM_MCP_URL, {
      method,
      headers,
      body: body?.length ? body : undefined,
      redirect: "manual",
    });

    res.statusCode = upstream.status;
    res.statusMessage = upstream.statusText;
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader(
      "Access-Control-Allow-Methods",
      "GET, POST, DELETE, OPTIONS"
    );
    res.setHeader(
      "Access-Control-Allow-Headers",
      "authorization, content-type, mcp-protocol-version, mcp-session-id, last-event-id"
    );
    res.setHeader(
      "Access-Control-Expose-Headers",
      "Mcp-Session-Id, Mcp-Protocol-Version"
    );

    for (const name of [
      "content-type",
      "mcp-session-id",
      "mcp-protocol-version",
      "retry-after",
    ]) {
      copyHeader(upstream.headers, res, name);
    }

    if (!upstream.body) return res.end();
    Readable.fromWeb(upstream.body as any).pipe(res);
  } catch (error) {
    if (error instanceof Error && error.message === "REQUEST_TOO_LARGE") {
      return res.status(413).json({ error: "Request body is too large" });
    }

    console.error("NaijaLancers MCP proxy failed", error);
    return res.status(502).json({ error: "NaijaLancers MCP is temporarily unavailable" });
  }
}
