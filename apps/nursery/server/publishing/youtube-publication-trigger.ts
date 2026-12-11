import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { YoutubePublicationWorker } from "./youtube-publication-worker";

export const PUBLICATION_TRIGGER_SECRET_ENV = "FORGE_YOUTUBE_PUBLICATION_WORKER_TRIGGER_SECRET";
export const PUBLICATION_BACKGROUND_PATH = "/.netlify/functions/youtube-publication-background";
export const PUBLICATION_WORKER_RUN_MS = 12 * 60 * 1000;
export const PUBLICATION_MAX_JOBS_PER_RUN = 25;

type ReadEnv = (name: string) => string | undefined;
type Worker = { runOne(workerId: string): Promise<{ worked: boolean }> };
export type PublicationWorkerLease = {
  acquire(workerId: string): Promise<boolean>;
  release(workerId: string): Promise<void>;
};
type WorkerOptions = ConstructorParameters<typeof YoutubePublicationWorker>[0];
type Dependencies = {
  readEnv: ReadEnv;
  createLease?: (url: string, key: string) => PublicationWorkerLease;
  createWorker?: (options: WorkerOptions) => Worker;
  fetchImpl?: typeof fetch;
  now?: () => number;
};
export type PublicationScheduleContext = {
  site: { url: string };
  deploy: { context: string; published: boolean };
};

function response(status: number, code: string): Response {
  return Response.json({ code }, { status, headers: { "cache-control": "no-store" } });
}

function triggerSecret(readEnv: ReadEnv): string | null {
  const value = readEnv(PUBLICATION_TRIGGER_SECRET_ENV)?.trim();
  // Provision at least 32 random bytes, encoded as base64url or hex. No default.
  return value && /^[a-zA-Z0-9_-]{43,128}$/.test(value) ? value : null;
}

function required(readEnv: ReadEnv, name: string): string {
  const value = readEnv(name)?.trim();
  if (!value) throw new Error("publication_worker_unconfigured");
  return value;
}

function createLease(url: string, key: string): PublicationWorkerLease {
  const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }).schema("tongs");
  return {
    async acquire(workerId) {
      const { data, error } = await client.rpc("acquire_youtube_publication_worker_lease", { p_worker_id: workerId })
        .abortSignal(AbortSignal.timeout(10_000));
      if (error || !data || typeof data.acquired !== "boolean") throw new Error("publication_worker_admission_unavailable");
      return data.acquired;
    },
    async release(workerId) {
      const { error } = await client.rpc("release_youtube_publication_worker_lease", { p_worker_id: workerId })
        .abortSignal(AbortSignal.timeout(10_000));
      if (error) throw new Error("publication_worker_release_unavailable");
    },
  };
}

/** The only HTTP boundary that can construct a privileged queue-draining worker. */
export function createYoutubePublicationWorkerTrigger(deps: Dependencies) {
  return async (request: Request): Promise<Response> => {
    if (request.method !== "POST") return response(405, "method_not_allowed");
    const match = /^Bearer ([a-zA-Z0-9_-]{43,128})$/.exec(request.headers.get("authorization") ?? "");
    if (!match) return response(401, "publication_worker_trigger_required");
    const secret = triggerSecret(deps.readEnv);
    if (!secret) return response(503, "publication_worker_trigger_unconfigured");
    const digest = (value: string) => createHash("sha256").update(value).digest();
    if (!timingSafeEqual(digest(match[1]!), digest(secret))) return response(403, "publication_worker_trigger_denied");

    const workerId = randomUUID();
    let lease: PublicationWorkerLease;
    try {
      lease = (deps.createLease ?? createLease)(required(deps.readEnv, "TONGS_SUPABASE_URL"), required(deps.readEnv, "TONGS_SERVICE_ROLE_KEY"));
      if (!await lease.acquire(workerId)) return response(202, "publication_worker_busy");
    } catch {
      return response(503, "publication_worker_admission_unavailable");
    }

    const now = deps.now ?? Date.now;
    const deadline = now() + PUBLICATION_WORKER_RUN_MS;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), PUBLICATION_WORKER_RUN_MS);
    timer.unref();
    let result: Response;
    try {
      const transport = deps.fetchImpl ?? fetch;
      const fetchImpl: typeof fetch = async (input, init) => {
        if (now() >= deadline) controller.abort();
        controller.signal.throwIfAborted();
        const signals = [controller.signal];
        if (init?.signal) signals.push(init.signal);
        if (input instanceof Request) signals.push(input.signal);
        return transport(input, { ...init, signal: AbortSignal.any(signals) });
      };
      const worker = (deps.createWorker ?? (options => new YoutubePublicationWorker(options)))({
        supabaseUrl: required(deps.readEnv, "TONGS_SUPABASE_URL"),
        serviceRoleKey: required(deps.readEnv, "TONGS_SERVICE_ROLE_KEY"),
        googleClientId: required(deps.readEnv, "FORGE_GOOGLE_OAUTH_CLIENT_ID"),
        googleClientSecret: required(deps.readEnv, "FORGE_GOOGLE_OAUTH_CLIENT_SECRET"),
        fetchImpl,
      });
      for (let count = 0; count < PUBLICATION_MAX_JOBS_PER_RUN && now() < deadline; count++) {
        if (!(await worker.runOne(`netlify:${workerId}`)).worked) break;
      }
      result = response(200, "publication_worker_completed");
    } catch {
      // Existing job checkpoints/leases retain retry and uncertain-submission state.
      result = response(503, "publication_worker_failed");
    } finally {
      clearTimeout(timer);
      controller.abort();
      try { await lease.release(workerId); }
      catch { console.error("publication_worker_release_unavailable"); }
    }
    return result;
  };
}

/** Called only by the platform's scheduled entrypoint, never a browser route. */
export function createYoutubePublicationRecoveryTrigger(deps: Pick<Dependencies, "readEnv" | "fetchImpl">) {
  return async (context: PublicationScheduleContext): Promise<Response> => {
    if (context.deploy.context !== "production" || context.deploy.published !== true) return response(403, "publication_schedule_context_denied");
    const secret = triggerSecret(deps.readEnv);
    if (!secret) return response(503, "publication_worker_trigger_unconfigured");
    try {
      const site = new URL(context.site.url);
      if (site.protocol !== "https:" || site.username || site.password || site.port || site.search || site.hash || site.pathname !== "/") {
        return response(503, "publication_schedule_origin_invalid");
      }
      const upstream = await (deps.fetchImpl ?? fetch)(new URL(PUBLICATION_BACKGROUND_PATH, site), {
        method: "POST", headers: { authorization: `Bearer ${secret}` }, redirect: "error", signal: AbortSignal.timeout(10_000),
      });
      if (upstream.status !== 202) return response(503, "publication_worker_trigger_failed");
      return response(202, "publication_worker_triggered");
    } catch {
      return response(503, "publication_worker_trigger_failed");
    }
  };
}
