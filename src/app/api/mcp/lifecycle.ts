import { createHash } from "node:crypto";

// Leave time for the platform to flush the response and run bounded after-work.
export const MCP_WATCHDOG_MS = 50_000;
const INSPECTION_MS = 250;
const MAX_INSPECT_BYTES = 65_536;
const MAX_JSON_BYTES = 8 * 1024 * 1024;
const hash = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 12);
const methods = new Set(["initialize", "ping", "tools/list", "tools/call", "resources/list", "resources/read", "resources/templates/list", "prompts/list", "prompts/get", "notifications/initialized", "notifications/cancelled", "subscriptions/listen"]);
const tools = new Set(["asw_chat_list", "asw_chat_read", "asw_chat_send", "asw_chat_mute", "asw_wake_subscribe", "asw_wake_unsubscribe", "asw_wake_status", "asw_binding_status", "asw_disclosure_catalog", "asw_look", "asw_act", "asw_wait", "asw_read", "asw_return_pack_ack", "asw_cards_list", "asw_card_get", "asw_return_pack"]);
type RpcId = string | number | null;
type Metadata = { method: string | null; tool: string | null; clientName: string | null; clientVersion: string | null; sessionId: string | null; sessionIdHash: string | null; agentHash: string | null; responseMode: "pending" | "json" | "sse" | "none"; requestIds: RpcId[]; batch: boolean; methods: string[]; tools: string[] };
type Log = (value: Record<string, unknown>) => void;

// Client-supplied headers and metadata are untrusted. Only recognize known client
// product names and numeric versions; never record arbitrary UA, arguments or IDs.
function clientInfo(name: unknown, version: unknown): [string | null, string | null] {
  if (typeof name !== "string") return [null, null];
  const known = /^(claude(?:[- ](?:desktop|code|duet|ai))?|chatgpt|muse|cursor|codex|mcp[- ]inspector|modelcontextprotocol)(?:\b|\/)/i.exec(name);
  const uaVersion = /^[^/\s]+\/(\d+(?:\.\d+){0,3})/.exec(name)?.[1];
  const safeVersion = typeof version === "string" && /^\d{1,6}(?:\.\d{1,6}){0,3}$/.test(version) ? version : uaVersion ?? null;
  return [known ? known[1].toLowerCase() : "other", safeVersion];
}
async function inspect(request: Request, meta: Metadata): Promise<void> {
  [meta.clientName, meta.clientVersion] = clientInfo(request.headers.get("user-agent"), undefined);
  const session = request.headers.get("mcp-session-id");
  if (session && session.length <= 256) {
    meta.sessionIdHash = hash(session);
    // UUID session identifiers are not credentials; opaque formats are hashed only.
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(session)) meta.sessionId = session;
  }
  if (request.method !== "POST" || !request.body) return;
  let reader: ReadableStreamDefaultReader<Uint8Array>;
  try { reader = request.clone().body!.getReader(); } catch { return; }
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const payload = await Promise.race([
      (async () => {
        const chunks: Uint8Array[] = []; let size = 0;
        while (true) {
          const next = await reader.read(); if (next.done) break;
          size += next.value.length; if (size > MAX_INSPECT_BYTES) return null;
          chunks.push(next.value);
        }
        const bytes = new Uint8Array(size); let offset = 0;
        for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
        try { return JSON.parse(new TextDecoder().decode(bytes)) as unknown; } catch { return null; }
      })(),
      new Promise<null>(resolve => { timer = setTimeout(() => resolve(null), INSPECTION_MS); }),
    ]);
    if (!payload || typeof payload !== "object") return;
    const messages = (Array.isArray(payload) ? payload : [payload]).slice(0, 100);
    meta.batch = Array.isArray(payload);
    for (const entry of messages) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
      const rpc = entry as { method?: unknown; id?: unknown; params?: { name?: unknown; clientInfo?: { name?: unknown; version?: unknown } } };
      const method = typeof rpc.method === "string" ? (methods.has(rpc.method) ? rpc.method : "other") : null;
      const tool = rpc.method === "tools/call" && typeof rpc.params?.name === "string" ? (tools.has(rpc.params.name) ? rpc.params.name : "other") : null;
      if (method && !meta.methods.includes(method)) meta.methods.push(method);
      if (tool && !meta.tools.includes(tool)) meta.tools.push(tool);
      if (rpc.id === null || typeof rpc.id === "number" || (typeof rpc.id === "string" && rpc.id.length <= MAX_INSPECT_BYTES)) meta.requestIds.push(rpc.id);
      if (rpc.method === "initialize" && rpc.params?.clientInfo) [meta.clientName, meta.clientVersion] = clientInfo(rpc.params.clientInfo.name, rpc.params.clientInfo.version);
    }
    meta.method = meta.batch ? "batch" : meta.methods[0] ?? null;
    meta.tool = meta.batch ? (meta.tools.length ? "batch" : null) : meta.tools[0] ?? null;
  } finally {
    clearTimeout(timer);
    // A tee cancellation can wait for the other branch; never await it.
    void reader.cancel().catch(() => {});
  }
}
const timeoutError = (id: RpcId | undefined) => id === undefined
  ? { code: "temporarily_unavailable", retryable: true, message: "Request did not complete; retry." }
  : { jsonrpc: "2.0", id, error: { code: -32000, message: "Request did not complete; retry with the same idempotency key.", data: { code: "temporarily_unavailable", retryable: true } } };

export async function watchMcpRequest(request: Request, handler: (context: { setAgentId: (id: string) => void; signal: AbortSignal; cancel: () => void }) => Promise<Response>, options: { timeoutMs?: number; log?: Log } = {}): Promise<Response> {
  const started = Date.now(), timeoutMs = options.timeoutMs ?? MCP_WATCHDOG_MS;
  const meta: Metadata = { method: null, tool: null, clientName: null, clientVersion: null, sessionId: null, sessionIdHash: null, agentHash: null, responseMode: "pending", requestIds: [], batch: false, methods: [], tools: [] };
  const log = options.log ?? (value => console.info(JSON.stringify(value)));
  const fields = () => ({ httpMethod: request.method, method: meta.method, tool: meta.tool, methods: meta.methods, tools: meta.tools, clientName: meta.clientName, clientVersion: meta.clientVersion, sessionId: meta.sessionId, sessionIdHash: meta.sessionIdHash, agentHash: meta.agentHash, responseMode: meta.responseMode });
  try { await inspect(request, meta); } catch { /* Disconnected or malformed request: retain safe partial metadata. */ }
  log({ event: "mcp_request_start", ...fields(), durationMs: 0, outcome: "started" });
  const pendingIds = new Set(meta.requestIds);
  const errorBody = () => meta.batch && pendingIds.size
    ? [...pendingIds].map(id => timeoutError(id))
    : timeoutError(meta.requestIds[0]);
  const handlerAbort = new AbortController();
  let done = false, expired = false, onTimeout: (() => void) | undefined;
  const finish = (outcome: string) => {
    if (done) return;
    done = true; clearTimeout(timer); request.signal.removeEventListener("abort", onAbort);
    handlerAbort.abort();
    log({ event: "mcp_request_end", ...fields(), durationMs: Date.now() - started, outcome });
  };
  let resolveTimeout!: (value: null) => void;
  const timeout = new Promise<null>(resolve => { resolveTimeout = resolve; });
  const timer = setTimeout(() => { expired = true; resolveTimeout(null); onTimeout?.(); }, Math.max(0, started + timeoutMs - Date.now()));
  const onAbort = () => { expired = true; resolveTimeout(null); onTimeout?.(); finish("aborted"); };
  request.signal.addEventListener("abort", onAbort, { once: true });
  if (request.signal.aborted) { onAbort(); return new Response(null, { status: 499 }); }
  const pending = Promise.resolve().then(() => handler({ setAgentId: id => { meta.agentHash = hash(id); }, signal: handlerAbort.signal, cancel: () => handlerAbort.abort() }));
  // If a handler resolves after the deadline, do not leave its response stream open.
  void pending.then(response => { if (expired) void response.body?.cancel().catch(() => {}); }, () => {});
  let response: Response | null;
  try { response = await Promise.race([pending, timeout]); }
  catch { meta.responseMode = "json"; finish("error"); return Response.json(errorBody(), { status: 503 }); }
  if (!response) { meta.responseMode = "json"; finish("timeout"); return Response.json(errorBody(), { status: 503, headers: { "Cache-Control": "no-store" } }); }
  const sse = response.headers.get("content-type")?.toLowerCase().includes("text/event-stream") ?? false;
  meta.responseMode = !response.body ? "none" : sse ? "sse" : "json";
  if (!response.body) { finish(response.ok ? "ok" : "error"); return response; }
  const reader = response.body.getReader(), encoder = new TextEncoder(), decoder = new TextDecoder();
  const buffered: Uint8Array[] = [];
  let rpcFinished = false, rpcError = false, partial = "", bytes = 0, closed = false;
  const observe = (chunk: Uint8Array) => {
    if (!sse || !pendingIds.size) return;
    partial += decoder.decode(chunk, { stream: true });
    const frames = partial.split(/\r?\n\r?\n/); partial = frames.pop()!.slice(-MAX_INSPECT_BYTES);
    for (const frame of frames) {
      const data = frame.split(/\r?\n/).filter(line => line.startsWith("data:")).map(line => line.slice(5).trimStart()).join("\n");
      try {
        const parsed = JSON.parse(data) as unknown;
        for (const value of (Array.isArray(parsed) ? parsed : [parsed]) as { id?: RpcId; result?: { isError?: unknown; structuredContent?: { ok?: unknown; error?: unknown } }; error?: unknown }[]) {
          if (value && value.id !== undefined && pendingIds.has(value.id) && ("result" in value || "error" in value)) {
            pendingIds.delete(value.id);
            rpcError ||= !!value.error || value.result?.isError === true || value.result?.structuredContent?.ok === false || !!value.result?.structuredContent?.error;
            rpcFinished = pendingIds.size === 0;
          }
        }
      } catch { /* Ignore non-JSON events. */ }
    }
  };
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      const close = (outcome: string, timedOut: boolean) => {
        if (closed) return; closed = true;
        if (timedOut && request.method !== "GET") {
          const error = JSON.stringify(errorBody());
          if (sse && !rpcFinished) controller.enqueue(encoder.encode(`\n\nevent: message\ndata: ${error}\n\n`));
          else if (!sse) controller.enqueue(encoder.encode(error));
        }
        controller.close(); void reader.cancel().catch(() => {}); finish(outcome);
      };
      onTimeout = () => close(request.signal.aborted ? "aborted" : "timeout", !request.signal.aborted);
      if (expired || request.signal.aborted) { onTimeout(); return; }
      void (async () => {
        try {
          while (!closed) {
            const next = await reader.read();
            if (closed) return;
            if (next.done) {
              if (sse && request.method === "POST" && pendingIds.size) { close("error", true); return; }
              let outcome = response.ok ? "ok" : "error";
              if (!sse) {
                const all = new Uint8Array(bytes); let offset = 0;
                for (const chunk of buffered) { all.set(chunk, offset); offset += chunk.length; controller.enqueue(chunk); }
                try {
                  const value = JSON.parse(new TextDecoder().decode(all)) as { code?: unknown; message?: unknown; error?: unknown; result?: { isError?: unknown; structuredContent?: { ok?: unknown; error?: unknown } } };
                  if (value.code === "temporarily_unavailable" && typeof value.message === "string" && value.message.startsWith("Request timed out")) outcome = "timeout";
                  else if (value.error || value.result?.isError === true || value.result?.structuredContent?.ok === false || value.result?.structuredContent?.error) outcome = "error";
                } catch { /* Non-JSON response; status remains the outcome. */ }
              }
              close(outcome, false); return;
            }
            if (sse) { observe(next.value); controller.enqueue(next.value); if (request.method === "POST" && rpcFinished) { close(rpcError ? "error" : "ok", false); return; } }
            else {
              bytes += next.value.length;
              if (bytes > MAX_JSON_BYTES) { close("error", true); return; }
              buffered.push(next.value);
            }
          }
        } catch { close("error", true); }
      })();
    },
    cancel() { closed = true; void reader.cancel().catch(() => {}); finish("client_cancelled"); },
  });
  const headers = new Headers(response.headers);
  // The watchdog can replace a stalled body with an error of a different length.
  headers.delete("content-length");
  return new Response(body, { status: response.status, statusText: response.statusText, headers });
}
