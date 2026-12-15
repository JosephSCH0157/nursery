import { spawn, type ChildProcessWithoutNullStreams } from "node:child_process";
import type { ServerResponse } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

type RecordingRoot = Readonly<{ path: string; volume: string; fileId: string }>;
type Reply = Record<string, unknown> & { ok: boolean; statusCode?: number };
const helper = fileURLToPath(new URL("./hammer-dev-media-windows.ps1", import.meta.url));
const protectedNames = new Set([".git", "forge-private-evidence", ".hg", ".svn"]);
const contentTypes = new Set(["video/mp4", "video/webm", "video/quicktime", "audio/wav", "audio/mpeg", "audio/mp4"]);

export class RecordingAccessError extends Error {
  readonly status: number;
  constructor(status: number, message = "Recording access denied.") { super(message); this.status = status; }
}

function safeParts(parts: string[]): boolean {
  return parts.length > 0 && parts.every((part) => part && part !== "." && part !== ".."
    && ![...part].some((char) => char.charCodeAt(0) < 32)
    && !/[:<>"|?*]/.test(part) && !/[. ]$/.test(part) && !protectedNames.has(part.toLowerCase()));
}

export function recordingSelector(value: string): string {
  const normalized = value.replace(/\//g, "\\").replace(/\\+$/, "");
  if (normalized.length > 4096 || !/^[a-z]:\\/i.test(normalized) || !safeParts(normalized.slice(3).split("\\"))) {
    throw new RecordingAccessError(403);
  }
  return path.win32.normalize(normalized).toLowerCase();
}

export function recordingRelativePath(value: string): string {
  const normalized = value.replace(/\\/g, "/");
  if (normalized.length > 4096 || !safeParts(normalized.split("/"))) throw new RecordingAccessError(403);
  return normalized;
}

export function parseHammerDevMediaRoots(raw: string | undefined): string[] {
  if (!raw?.trim()) return [];
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new Error("FORGE_HAMMER_DEV_MEDIA_ROOTS must be a JSON array."); }
  if (!Array.isArray(value) || value.length > 16 || !value.every((entry) => typeof entry === "string")) {
    throw new Error("FORGE_HAMMER_DEV_MEDIA_ROOTS must contain at most 16 recording directories.");
  }
  value.forEach(recordingSelector);
  return [...value];
}

/** Pin component handles against rename; validate and stream the same file handle. */
export function createRecordingGuard(allowedRoots: readonly string[]) {
  const configured = [...allowedRoots].map((root) => ({ root, selector: recordingSelector(root) }));
  const active = new Map<ChildProcessWithoutNullStreams, { stop: () => void; done: Promise<void> }>();
  let disposed = false;

  function run(payload: Record<string, unknown>, response?: ServerResponse): Promise<Reply> {
    if (disposed || process.platform !== "win32" || active.size >= 4) return Promise.reject(new RecordingAccessError(503, "Recording guard unavailable."));
    const input = JSON.stringify(payload);
    if (Buffer.byteLength(input) > 16384) return Promise.reject(new RecordingAccessError(400));
    const systemRoot = process.env.SystemRoot ?? process.env.WINDIR;
    if (!systemRoot) return Promise.reject(new RecordingAccessError(503));
    const env: NodeJS.ProcessEnv = { SystemRoot: systemRoot, WINDIR: systemRoot, PATH: path.win32.join(systemRoot, "System32") };
    for (const key of ["USERPROFILE", "APPDATA", "LOCALAPPDATA", "TEMP", "TMP"]) if (process.env[key]) env[key] = process.env[key];
    const child = spawn(path.win32.join(systemRoot, "System32/WindowsPowerShell/v1.0/powershell.exe"),
      ["-NoLogo", "-NoProfile", "-NonInteractive", "-File", helper], { env, windowsHide: true, stdio: "pipe" });
    let closeDone!: () => void;
    const done = new Promise<void>((resolve) => { closeDone = resolve; });
    return new Promise<Reply>((resolve, reject) => {
      let ready = false, abandoned = false, failed = false, diagnostic = false;
      let control = Buffer.alloc(0), header: Reply | undefined, received = 0, expected = 0;
      let timer: ReturnType<typeof setTimeout>, closureTimer: ReturnType<typeof setTimeout> | undefined;
      const stop = () => {
        abandoned = true; child.stdin.destroy(); child.kill();
        // The native Job owns compiler children before compilation begins.
        // Retain the active entry if actual closure cannot be confirmed.
        closureTimer ??= setTimeout(() => reject(new RecordingAccessError(503, "Recording guard closure unresolved.")), 5000);
        closureTimer.unref();
      };
      const arm = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => { failed = true; stop(); }, ms); timer.unref(); };
      const abort = () => { if (!response?.writableEnded) stop(); };
      active.set(child, { stop, done });
      response?.once("close", abort);
      arm(10000);
      child.stdin.on("error", () => { /* Rejected/aborted children close input. */ });
      child.stderr.on("data", () => { diagnostic = true; });
      child.on("error", () => { failed = true; });
      function bytes(chunk: Buffer) {
        if (!response || !header?.ok || header.statusCode === 416) { if (chunk.length) failed = true; return; }
        received += chunk.length;
        if (received > expected) { failed = true; child.kill(); return; }
        if (!response.write(chunk)) { child.stdout.pause(); response.once("drain", () => child.stdout.resume()); }
      }
      child.stdout.on("data", (chunk: Buffer) => {
        if (abandoned || failed) return;
        arm(30000);
        if (header) { bytes(chunk); return; }
        control = Buffer.concat([control, chunk]);
        if (control.length > 1024 * 1024) { failed = true; child.kill(); return; }
        for (;;) {
          const newline = control.indexOf(10); if (newline < 0) return;
          let message: Reply & { ready?: boolean };
          try { message = JSON.parse(control.subarray(0, newline).toString("utf8")); }
          catch { failed = true; child.kill(); return; }
          control = control.subarray(newline + 1);
          if (!ready) {
            if (message.ready !== true) { failed = true; child.kill(); return; }
            ready = true; child.stdin.end(input + "\n"); arm(10000);
            if (!control.length) return;
            continue;
          }
          header = message;
          if (typeof header.ok !== "boolean") { failed = true; child.kill(); return; }
          if (response && header.ok) {
            const status = header.statusCode;
            const { size, start, end, length, contentType } = header;
            if (![200, 206, 416].includes(status ?? 0) || ![size, start, end, length].every(Number.isSafeInteger)
              || typeof size !== "number" || size < 0 || typeof length !== "number" || length < 0
              || typeof contentType !== "string" || !contentTypes.has(contentType)) { failed = true; child.kill(); return; }
            expected = length;
            response.statusCode = status!;
            response.setHeader("content-type", contentType); response.setHeader("cache-control", "no-store");
            response.setHeader("x-content-type-options", "nosniff"); response.setHeader("accept-ranges", "bytes");
            response.setHeader("content-length", length);
            if (status === 206) response.setHeader("content-range", `bytes ${start}-${end}/${size}`);
            if (status === 416) response.setHeader("content-range", `bytes */${size}`);
          }
          bytes(control); control = Buffer.alloc(0); return;
        }
      });
      child.once("close", (code) => {
        clearTimeout(timer); clearTimeout(closureTimer); active.delete(child); closeDone(); response?.off("close", abort);
        control = Buffer.alloc(0);
        if (failed || diagnostic || abandoned || !header) { reject(new RecordingAccessError(503, "Recording guard unavailable.")); return; }
        if (!header.ok) { reject(new RecordingAccessError([400, 403, 404].includes(header.statusCode ?? 0) ? header.statusCode! : 503)); return; }
        if (code !== 0 || (response && received !== expected)) { reject(new RecordingAccessError(503)); return; }
        if (response) response.end(); resolve(header);
      });
    });
  }

  // Sequential initialization bounds compilation and supports all configured roots.
  const registry = (async () => {
    const roots = new Map<string, RecordingRoot>();
    for (const { root, selector } of configured) {
      const reply = await run({ action: "approve", root });
      const pin = reply.root as RecordingRoot | undefined;
      if (!pin || typeof pin.path !== "string" || recordingSelector(pin.path) !== selector
        || typeof pin.volume !== "string" || typeof pin.fileId !== "string") throw new RecordingAccessError(503);
      roots.set(selector, Object.freeze({ ...pin }));
    }
    return roots;
  })();
  void registry.catch(() => { /* Surface fail-closed through requests. */ });
  async function selected(value: string): Promise<RecordingRoot> {
    const selector = recordingSelector(value);
    if (!configured.some((entry) => entry.selector === selector)) throw new RecordingAccessError(403);
    const pin = (await registry).get(selector); if (!pin || disposed) throw new RecordingAccessError(403); return pin;
  }
  return {
    async list(root: string, folder: string | null) {
      const pin = await selected(root);
      return run({ action: "list", root: pin.path, pin, folder: folder ? recordingRelativePath(folder) : null });
    },
    async stream(root: string, relativePath: string, range: string | null, response: ServerResponse) {
      const pin = await selected(root);
      return run({ action: "stream", root: pin.path, pin, relativePath: recordingRelativePath(relativePath), range }, response);
    },
    async dispose() {
      disposed = true;
      const processes = [...active.values()]; processes.forEach((entry) => entry.stop());
      let deadline: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([Promise.all(processes.map((entry) => entry.done)), new Promise<never>((_, reject) => {
          deadline = setTimeout(() => reject(new RecordingAccessError(503, "Recording guard closure unresolved.")), 5000);
        })]);
      } finally { clearTimeout(deadline); }
    },
  };
}
