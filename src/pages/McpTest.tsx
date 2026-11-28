import { useState } from "react";
import { Activity, CheckCircle2, Circle, Clock3, Loader2, Play, ShieldCheck, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

type TestStatus = "pending" | "running" | "success" | "error";
type TestResult = { id: string; label: string; status: TestStatus; detail: string };

const MCP_URL = "https://www.naijalancers.name.ng/api/mcp";
const initialTests: TestResult[] = [
  { id: "connect", label: "Reach MCP endpoint", status: "pending", detail: "Waiting to run" },
  { id: "initialize", label: "Initialize MCP session", status: "pending", detail: "Waiting to run" },
  { id: "tools", label: "Discover available tools", status: "pending", detail: "Waiting to run" },
  { id: "freelancers", label: "Search freelancer directory", status: "pending", detail: "Waiting to run" },
  { id: "gigs", label: "Search active gigs", status: "pending", detail: "Waiting to run" },
  { id: "jobs", label: "Search open jobs", status: "pending", detail: "Waiting to run" },
];

function extractRpcPayload(text: string): any {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try { return JSON.parse(trimmed); } catch { /* Streamable HTTP may return SSE */ }
  const dataLines = trimmed.split(/\r?\n/).filter((line) => line.startsWith("data:"));
  for (const line of dataLines.reverse()) {
    const value = line.slice(5).trim();
    if (!value || value === "[DONE]") continue;
    try { return JSON.parse(value); } catch { /* try another event */ }
  }
  return null;
}

async function sendRpc(method: string, id: number | string | null, params: Record<string, unknown> | undefined, sessionId?: string) {
  const headers: Record<string, string> = {
    Accept: "application/json, text/event-stream",
    "Content-Type": "application/json",
  };
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;
  if (method !== "initialize" && sessionId) headers["Mcp-Protocol-Version"] = "2025-03-26";
  const body: Record<string, unknown> = { jsonrpc: "2.0", method };
  if (id !== null) body.id = id;
  if (params) body.params = params;
  const response = await fetch(MCP_URL, { method: "POST", headers, body: JSON.stringify(body) });
  const responseText = await response.text();
  const payload = extractRpcPayload(responseText);
  if (!response.ok) {
    const serverMessage = payload?.error?.message || payload?.message;
    throw new Error(serverMessage ? String(serverMessage).slice(0, 180) : `HTTP ${response.status} ${response.statusText}`);
  }
  if (payload?.error) throw new Error(String(payload.error.message || "MCP returned a JSON-RPC error").slice(0, 180));
  return { response, payload };
}

function StatusIcon({ status }: { status: TestStatus }) {
  if (status === "success") return <CheckCircle2 className="h-5 w-5 text-emerald-600" />;
  if (status === "error") return <XCircle className="h-5 w-5 text-destructive" />;
  if (status === "running") return <Loader2 className="h-5 w-5 animate-spin text-primary" />;
  return <Circle className="h-5 w-5 text-muted-foreground/50" />;
}

export default function McpTest() {
  const [tests, setTests] = useState(initialTests);
  const [running, setRunning] = useState(false);
  const [finished, setFinished] = useState(false);
  const [startedAt, setStartedAt] = useState<string | null>(null);

  const update = (id: string, status: TestStatus, detail: string) => {
    setTests((current) => current.map((test) => test.id === id ? { ...test, status, detail } : test));
  };

  const runAllTests = async () => {
    if (running) return;
    setRunning(true);
    setFinished(false);
    setStartedAt(new Date().toLocaleString());
    setTests(initialTests);
    let sessionId: string | undefined;
    try {
      update("connect", "running", "Sending a protocol-compliant POST request…");
      const init = await sendRpc("initialize", 1, {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "NaijaLancers Connection Tester", version: "1.0.0" },
      });
      update("connect", "success", `Endpoint responded with HTTP ${init.response.status}`);
      sessionId = init.response.headers.get("mcp-session-id") || undefined;
      if (!init.payload?.result?.protocolVersion) {
        throw new Error("The server responded, but the MCP initialize result was missing or unreadable.");
      }
      update("initialize", "success", `Protocol ${init.payload.result.protocolVersion} initialized`);

      await sendRpc("notifications/initialized", null, undefined, sessionId);

      update("tools", "running", "Requesting tools/list…");
      const toolsResult = await sendRpc("tools/list", 2, {}, sessionId);
      const toolNames: string[] = (toolsResult.payload?.result?.tools || []).map((tool: any) => String(tool.name));
      const expected = ["search_freelancers", "search_gigs", "search_jobs"];
      const missing = expected.filter((name) => !toolNames.includes(name));
      if (missing.length) throw new Error(`Missing expected tools: ${missing.join(", ")}`);
      update("tools", "success", `Found all 3 discovery tools: ${expected.join(", ")}`);

      const calls = [
        { id: "freelancers", name: "search_freelancers", args: { query: "designer", limit: 2 }, label: "Freelancer search" },
        { id: "gigs", name: "search_gigs", args: { query: "design", limit: 2 }, label: "Gig search" },
        { id: "jobs", name: "search_jobs", args: { query: "developer", limit: 2 }, label: "Job search" },
      ];
      for (const call of calls) {
        update(call.id, "running", `Calling ${call.name}…`);
        try {
          const result = await sendRpc("tools/call", call.id, { name: call.name, arguments: call.args }, sessionId);
          if (result.payload?.result?.isError) throw new Error("The tool reported an execution error.");
          const structured = result.payload?.result?.structuredContent;
          const textBlock = result.payload?.result?.content?.find((item: any) => item.type === "text")?.text;
          let count: number | undefined = structured?.resultCount;
          if (count === undefined && typeof textBlock === "string") {
            try { count = JSON.parse(textBlock)?.resultCount; } catch { /* count remains unknown */ }
          }
          update(call.id, "success", typeof count === "number" ? `Tool executed successfully; ${count} matching public result(s)` : "Tool executed successfully");
        } catch (error) {
          update(call.id, "error", error instanceof Error ? error.message : `${call.label} failed`);
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unexpected connection error";
      const pending = tests.filter((test) => test.status === "pending" || test.status === "running");
      const firstPending = pending[0]?.id || "connect";
      update(firstPending, "error", message);
    } finally {
      setRunning(false);
      setFinished(true);
    }
  };

  const passed = tests.filter((test) => test.status === "success").length;
  const failed = tests.filter((test) => test.status === "error").length;

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <header className="space-y-3">
          <a href="/" className="text-sm font-medium text-primary hover:underline">← NaijaLancers home</a>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Activity className="h-6 w-6" /></div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">Developer diagnostics</p>
              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">MCP Connection Tester</h1>
            </div>
          </div>
          <p className="max-w-xl text-sm leading-6 text-muted-foreground">
            Run one check to verify the NaijaLancers ChatGPT connection, discover its tools, and test public freelancer, gig and job search.
          </p>
        </header>

        <section className="rounded-2xl border bg-card p-4 shadow-sm sm:p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
            <div className="min-w-0">
              <h2 className="font-semibold">Safe, read-only checks</h2>
              <p className="mt-1 text-sm leading-5 text-muted-foreground">This test uses public discovery tools only. It does not sign in, change listings, submit applications, or display private account or payment information.</p>
              <p className="mt-2 break-all font-mono text-xs text-muted-foreground">{MCP_URL}</p>
            </div>
          </div>
        </section>

        <section className="overflow-hidden rounded-2xl border bg-card shadow-sm">
          <div className="flex items-center justify-between border-b px-4 py-4 sm:px-5">
            <div>
              <h2 className="font-semibold">Connection checks</h2>
              <p className="mt-1 text-xs text-muted-foreground">6 tests · runs in sequence</p>
            </div>
            {finished && <span className={failed ? "text-sm font-semibold text-destructive" : "text-sm font-semibold text-emerald-600"}>{passed}/6 passed</span>}
          </div>
          <div className="divide-y">
            {tests.map((test) => (
              <div key={test.id} className="flex items-start gap-3 px-4 py-4 sm:px-5">
                <div className="pt-0.5"><StatusIcon status={test.status} /></div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium">{test.label}</p>
                  <p className="mt-1 break-words text-xs leading-5 text-muted-foreground">{test.detail}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="border-t bg-muted/20 p-4 sm:p-5">
            <Button onClick={runAllTests} disabled={running} className="h-12 w-full gap-2 text-sm font-semibold">
              {running ? <><Loader2 className="h-4 w-4 animate-spin" /> Running tests…</> : <><Play className="h-4 w-4" /> {finished ? "Run tests again" : "Run all tests"}</>}
            </Button>
            {startedAt && <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground"><Clock3 className="h-3.5 w-3.5" /> Last run: {startedAt}</p>}
          </div>
        </section>

        {finished && (
          <section className="rounded-2xl border bg-card p-4 sm:p-5">
            <h2 className="font-semibold">Test report</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {failed === 0
                ? "All checks passed. The MCP endpoint initialized, exposed the expected tools, and completed all three discovery calls."
                : `${passed} checks passed and ${failed} failed. Review the failed step above. This report checks the live MCP server; OpenAI domain verification and app approval are separate.`}
            </p>
            <p className="mt-3 text-xs text-muted-foreground">Run time: {startedAt || "—"} · No private listing data is included in this report.</p>
          </section>
        )}
        <footer className="pb-4 text-center text-xs text-muted-foreground">NaijaLancers · MCP diagnostics · Read-only</footer>
      </div>
    </main>
  );
}
