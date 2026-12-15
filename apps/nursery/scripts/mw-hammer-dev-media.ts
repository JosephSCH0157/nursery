import type { IncomingMessage, ServerResponse } from "node:http";
import { createRecordingGuard, RecordingAccessError } from "./hammer-dev-media-guard";

type Next = (err?: unknown) => void;
const RECORDINGS_ROUTE = "/api/hammer/dev-recordings";
const MEDIA_ROUTE = "/api/hammer/dev-media";

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-content-type-options", "nosniff");
  res.end(JSON.stringify(payload));
}

/** Callers select preapproved roots; they cannot grant filesystem authority. */
export function createHammerDevMediaMiddleware(options: {
  allowedRoots?: readonly string[]; admission?: ReturnType<typeof createRecordingGuard>;
} = {}) {
  const guard = options.admission ?? createRecordingGuard(options.allowedRoots ?? []);
  const handler = async (req: IncomingMessage, res: ServerResponse, next: Next) => {
    try {
      const url = new URL(req.url || "", "http://localhost");
      if (url.pathname !== RECORDINGS_ROUTE && url.pathname !== MEDIA_ROUTE) { next(); return; }
      if ((req.method || "GET").toUpperCase() !== "GET") { sendJson(res, 405, { ok: false, error: "Method not allowed." }); return; }
      const root = url.searchParams.get("local_root_abs");
      if (!root) { sendJson(res, 400, { ok: false, error: "An approved recording root is required." }); return; }
      if (url.pathname === MEDIA_ROUTE) {
        const relative = url.searchParams.get("local_relpath");
        if (!relative) { sendJson(res, 400, { ok: false, error: "A recording path is required." }); return; }
        const range = Array.isArray(req.headers.range) ? req.headers.range[0] : req.headers.range;
        await guard.stream(root, relative, range ?? null, res); return;
      }
      const reply = await guard.list(root, url.searchParams.get("folder"));
      const data = reply as unknown as { directory_abs: string; files: Array<Record<string, unknown>> };
      if (!data || !Array.isArray(data.files)) throw new RecordingAccessError(503);
      const files = data.files.map((entry) => ({ ...entry, playback_url: `${MEDIA_ROUTE}?${new URLSearchParams({
        local_root_abs: root, local_relpath: String(entry.local_relpath),
      })}` }));
      sendJson(res, 200, { ok: true, local_root_abs: root, directory_abs: data.directory_abs, files });
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      sendJson(res, error instanceof RecordingAccessError ? error.status : 503,
        { ok: false, error: error instanceof RecordingAccessError ? error.message : "Recording guard unavailable." });
    }
  };
  return Object.assign(handler, { dispose: () => guard.dispose() });
}
