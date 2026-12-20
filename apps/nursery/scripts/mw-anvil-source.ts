import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { createRecordingGuard, recordingRelativePath, RecordingAccessError } from "./hammer-dev-media-guard";

// Recognize escaped spellings only to claim the namespace, never to authorize a
// filename. Nested percent encodings must not fall through to a second decoder.
const encodedAnvil = [..."anvil"].map((letter) => {
  const lower = letter.charCodeAt(0).toString(16);
  const upper = letter.toUpperCase().charCodeAt(0).toString(16);
  return `(?:${letter}|%(?:25)*(?:${lower}|${upper}))`;
}).join("");
const anvilNamespace = new RegExp(`^(?:[/\\\\]|%(?:25)*(?:2f|5c))+${encodedAnvil}(?:[/\\\\. ]|%|$)`, "i");

function ownsAnvilNamespace(value: string): boolean {
  const route = value.replace(/\\/g, "/");
  return anvilNamespace.test(route) || anvilNamespace.test(path.posix.normalize(route));
}

/** Vite's alternate filesystem URLs must not bypass the guarded /anvil route. */
export function anvilAssetFsDenyPatterns(roots: readonly string[]): string[] {
  return roots.flatMap((root) => {
    if (!path.isAbsolute(root)) throw new Error("Anvil asset roots must be absolute.");
    const normalized = path.resolve(root).replace(/\\/g, "/").replace(/\/$/, "");
    const escape = (part: string) => part.replace(/[?*[\]{}()!+@]/g, "\\$&");
    const literal = escape(normalized);
    if (!/^[a-z]:\//i.test(normalized)) return [literal, `${literal}/**`];
    // Win32 accepts trailing dots/spaces on directory components. Vite's lexical
    // deny check must recognize those spellings before its own file reader.
    const aliases = normalized.split("/").map((part, index) => `${escape(part)}${index ? "*([. ])" : ""}`).join("/");
    return [literal, `${literal}/**`, aliases, `${aliases}/**`];
  });
}

/** Fixed server roots only. Owning this namespace also owns its error responses:
 * a denied request must never fall through into Vite's pathname-based serving. */
export function createAnvilSourceMiddleware(options: {
  allowedRoots: readonly string[];
  transformHtml?: (html: string) => string;
}) {
  const roots = [...options.allowedRoots];
  // Native admission is Windows-only. Keep the namespace unavailable on other
  // platforms without preventing unrelated development routes from starting.
  const guard = process.platform === "win32" ? createRecordingGuard(roots) : null;
  const handler = async (req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => {
    const rawPath = (req.url ?? "").split("?")[0].split("#")[0];
    let decoded: string;
    try { decoded = decodeURIComponent(rawPath).replace(/\\/g, "/"); }
    catch {
      if (!ownsAnvilNamespace(rawPath)) { next(); return; }
      decoded = "/anvil/invalid%";
    }
    const route = decoded.replace(/^\/+/, "/");
    const owned = /^\/anvil(?:\/|$)/i.test(route);
    if (!ownsAnvilNamespace(rawPath) && !ownsAnvilNamespace(route)) { next(); return; }
    try {
      if (!guard) throw new RecordingAccessError(503, "Anvil asset guard unavailable.");
      if (!owned || decoded !== route || rawPath.includes("%") && decoded.includes("%")) throw new RecordingAccessError(403);
      if (!["GET", "HEAD"].includes(req.method ?? "GET")) throw new RecordingAccessError(405, "Method not allowed.");
      const relative = recordingRelativePath(route.replace(/^\/anvil\/?/i, "") || "teleprompter_pro.html");
      for (const root of roots) {
        try {
          if (options.transformHtml && relative.toLowerCase().endsWith(".html")) {
            const bytes = await guard.readAsset(root, relative, 8 * 1024 * 1024);
            const html = options.transformHtml(bytes.toString("utf8"));
            res.statusCode = 200;
            res.setHeader("content-type", "text/html; charset=utf-8");
            res.setHeader("cache-control", "no-store");
            res.setHeader("x-content-type-options", "nosniff");
            res.setHeader("content-length", Buffer.byteLength(html));
            res.end(html);
          } else {
            const range = Array.isArray(req.headers.range) ? req.headers.range[0] : req.headers.range;
            await guard.streamAsset(root, relative, range ?? null, res);
          }
          return;
        } catch (error) {
          if (error instanceof RecordingAccessError && error.status === 404) continue;
          throw error;
        }
      }
      throw new RecordingAccessError(404, "Asset not found.");
    } catch (error) {
      if (res.headersSent) { res.destroy(); return; }
      res.statusCode = error instanceof RecordingAccessError ? error.status : 503;
      res.setHeader("content-type", "application/json; charset=utf-8");
      res.setHeader("cache-control", "no-store");
      res.setHeader("x-content-type-options", "nosniff");
      res.end(JSON.stringify({ ok: false, error: "Asset access denied." }));
    }
  };
  return Object.assign(handler, { dispose: () => guard?.dispose() ?? Promise.resolve() });
}
