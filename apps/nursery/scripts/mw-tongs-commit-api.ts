import { withMediaAdmission, type MediaAdmissionClient, type NativeMediaContext } from "../../../packages/tongs/src/server/media-admission.ts";
import { withAdmissionEnforcement } from "../server/auth/admission-enforcement";
import { readTongsUserAccessToken } from "../../../packages/tongs/src/user-authorization.ts";
import { Buffer } from "node:buffer";
import { storageReleasePauseResponse } from "../../../supabase/functions/_shared/storage-release-pause.ts";
import type { IncomingMessage, ServerResponse } from "node:http";
import { createClient } from "@supabase/supabase-js";
import { evaluateReferenceVisualReadiness } from "../../../packages/shared/reference-visual-readiness.ts";
import { generateCanonicalCleanupCandidates } from "../server/tongs/hammer-cleanup-review-generator";
import type { Database } from "../../../packages/tongs/src/db.types.ts";
import { handleHammerShortsAuthorityRequest } from "../../../packages/tongs/src/hammer-shorts-authority.ts";
// Use the workspace source in dev so new Tongs routes are available after a Vite restart
// without depending on a separately rebuilt package dist snapshot.
import {
  createTongsCommitApiHandlerWithService,
  createTongsCommitService,
  type BrollAcquisitionRuntime,
  type BrollVideoProvider,
  type TongsCommitApiOptions,
} from "../../../packages/tongs/src/workpiece-commit-api.ts";
import { RunwayBrollVideoProvider } from "../../../packages/tongs/src/providers/runway-broll-video-provider.ts";
import {
  deriveBrollPoster,
  fetchExternalBrollMedia,
  fetchExternalMediaBytes,
  inspectBrollMedia,
} from "../../../packages/tongs/src/broll-acquisition.ts";
import { renderCanonicalReferenceVisual } from "../../../packages/tongs/src/reference-visual-renderer.ts";
import {
  derivePosterWithForgeFfmpeg,
  probeMediaWithForgeFfmpeg,
  readForgeFfmpegClientConfig,
} from "../server/forge-ffmpeg-client";
import { probeHammerSourceDeskMediaWithOwnerCost } from "../server/hammer/forge-owner-cost-media-probe";
import {
  createSupabaseOwnerAuthorityReader,
  ForgeOwnerExecutionCoordinator,
} from "../server/accounting/forge-owner-execution-coordinator";
import { createOwnerNarrativeInterpretationExecutor } from "../server/hearth/owner-narrative-interpretation-execution";
import {
  createOwnerUnifiedVisualPlanExecutor,
  createOwnerUnifiedVisualPlanPreflight,
} from "../server/hearth/owner-unified-visual-plan-execution";
import { createOwnerHearthImageExecutionExecutor } from "../server/hearth/owner-hearth-image-execution";
import { createOwnerHearthRunwayExecutionBoundary } from "../server/hearth/owner-hearth-runway-execution";
import { resolveTongsRuntimeConfig, type ResolvedTongsRuntimeConfig } from "../server/tongs/tongs-runtime-config";
import {
  startWorkpieceJobRunner,
  type WorkpieceJobRunnerHandle,
} from "../server/tongs/workpiece-job-runner";
import { resolveWorkpieceJobRunnerAuthority } from "./workpiece-job-runner-authority";

type Next = (err?: unknown) => void;

export type NurseryTongsMiddleware = {
  (req: IncomingMessage, res: ServerResponse, next: Next): Promise<void>;
  dispose(): Promise<void>;
};

export function isClientAbortError(error: unknown, req?: Pick<IncomingMessage, "aborted" | "destroyed">): boolean {
  if (req?.aborted || req?.destroyed) return true;
  if (!error || typeof error !== "object") return false;
  const row = error as { code?: unknown; message?: unknown };
  return row.code === "ECONNRESET" || row.code === "ERR_STREAM_PREMATURE_CLOSE" || row.message === "aborted";
}

export type NurseryTongsProviderBoundary = {
  options: TongsCommitApiOptions;
  provider: BrollVideoProvider | undefined;
  acquisitionRuntime: BrollAcquisitionRuntime;
  diagnostic: {
    runwayConfigured: boolean;
    providerConstructed: boolean;
    providerInjected: boolean;
    lazyFallbackDisabled: boolean;
    acquisitionRuntimeInjected: boolean;
    lateAcquisitionImportDisabled: boolean;
    ownerImageCredentialConfigured: boolean;
    ownerImageExecutorInjected: boolean;
  };
};

function detectTimedBrollMime(bytes: Uint8Array): "video/mp4" | "video/webm" | null {
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(4, 8)) === "ftyp") return "video/mp4";
  if (bytes.length >= 4 && bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3) return "video/webm";
  return null;
}

export function resolveNurseryTongsProviderBoundary(
  config: ResolvedTongsRuntimeConfig,
  createRunwayProvider: (apiKey: string) => BrollVideoProvider = (apiKey) => new RunwayBrollVideoProvider(apiKey),
  mediaAdmissionClient?: MediaAdmissionClient,
): NurseryTongsProviderBoundary {
  const runwayApiKey = config.options.runwayApiKey?.trim();
  const provider = runwayApiKey ? createRunwayProvider(runwayApiKey) : undefined;
  const ownerRunwayApiKey = config.ownerHearthRunwayApiKey?.trim();
  const ownerRunwayProvider = ownerRunwayApiKey ? createRunwayProvider(ownerRunwayApiKey) : undefined;
  const forgeFfmpeg = readForgeFfmpegClientConfig(process.env, { callerId: "netlify" });
  let ownerServiceClient: ReturnType<typeof createClient<Database>> | null = null;
  let ownerCostGateClient: {
    rpc(name: string, args?: Record<string, unknown>): Promise<{
      data: unknown;
      error: { message?: string; code?: string } | null;
    }>;
  } | null = null;
  const ownerCostGate = {
    rpc: async (name: string, args?: Record<string, unknown>) => {
      if (!config.options.supabaseUrl || !config.options.supabaseServiceRoleKey) {
        throw new Error("Hammer owner-cost accounting service is not configured.");
      }
      ownerServiceClient ??= createClient<Database>(
        config.options.supabaseUrl,
        config.options.supabaseServiceRoleKey,
        { auth: { persistSession: false, autoRefreshToken: false } },
      );
      ownerCostGateClient ??= ownerServiceClient.schema("tongs") as unknown as typeof ownerCostGateClient;
      return ownerCostGateClient!.rpc(name, args);
    },
  };
  let ownerNarrativeInterpretationExecutor: TongsCommitApiOptions["ownerNarrativeInterpretationExecutor"];
  let ownerUnifiedVisualPlanExecutor: TongsCommitApiOptions["ownerUnifiedVisualPlanExecutor"];
  let ownerUnifiedVisualPlanPreflight: TongsCommitApiOptions["ownerUnifiedVisualPlanPreflight"];
  let ownerImageExecutionExecutor: TongsCommitApiOptions["ownerImageExecutionExecutor"];
  let ownerRunwayExecutionBoundary: TongsCommitApiOptions["ownerRunwayExecutionBoundary"];
  if (config.options.supabaseUrl && config.options.supabaseServiceRoleKey) {
    ownerServiceClient = createClient<Database>(
      config.options.supabaseUrl,
      config.options.supabaseServiceRoleKey,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const ownerAuthorityReader = createSupabaseOwnerAuthorityReader(ownerServiceClient);
    ownerNarrativeInterpretationExecutor = createOwnerNarrativeInterpretationExecutor({
      gate: ownerCostGate,
      authorityReader: ownerAuthorityReader,
      coordinator: new ForgeOwnerExecutionCoordinator({
        gate: ownerCostGate,
        authorityReader: ownerAuthorityReader,
      }),
      credential: config.ownerHearthOpenAiApiKey,
    });
    ownerUnifiedVisualPlanExecutor = createOwnerUnifiedVisualPlanExecutor({
      gate: ownerCostGate,
      authorityReader: ownerAuthorityReader,
      coordinator: new ForgeOwnerExecutionCoordinator({
        gate: ownerCostGate,
        authorityReader: ownerAuthorityReader,
      }),
      credential: config.ownerHearthOpenAiApiKey,
    });
    ownerUnifiedVisualPlanPreflight = createOwnerUnifiedVisualPlanPreflight({
      gate: ownerCostGate,
      authorityReader: ownerAuthorityReader,
      credential: config.ownerHearthOpenAiApiKey,
    });
    ownerImageExecutionExecutor = createOwnerHearthImageExecutionExecutor({
      gate: ownerCostGate,
      authorityReader: ownerAuthorityReader,
      coordinator: new ForgeOwnerExecutionCoordinator({
        gate: ownerCostGate,
        authorityReader: ownerAuthorityReader,
      }),
      credential: config.ownerHearthOpenAiImageApiKey,
    });
    ownerRunwayExecutionBoundary = createOwnerHearthRunwayExecutionBoundary({
      gate: ownerCostGate,
      authorityReader: ownerAuthorityReader,
      credential: config.ownerHearthRunwayApiKey,
    });
  }
  const admit = <T>(context: NativeMediaContext | undefined, work: (signal: AbortSignal) => Promise<T>) => {
    if (!config.options.supabaseUrl || !config.options.supabaseServiceRoleKey) throw new Error("native_inspection_authority_missing");
    ownerServiceClient ??= createClient<Database>(config.options.supabaseUrl, config.options.supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });
    return withMediaAdmission(mediaAdmissionClient ?? ownerServiceClient as unknown as MediaAdmissionClient, context, work);
  };
  const acquisitionRuntime: BrollAcquisitionRuntime = {
    inspectMedia: (bytes, expected, context) => admit(context, async signal => {
      if (!forgeFfmpeg || expected !== "video") return inspectBrollMedia(bytes, expected, signal);
      const mimeType = detectTimedBrollMime(bytes);
      if (!mimeType) throw new Error("broll_media_signature_invalid");
      const inspected = await probeMediaWithForgeFfmpeg({
        client: forgeFfmpeg,
        signal,
        sourceBytes: bytes,
        sourceFilename: mimeType === "video/mp4" ? "broll.mp4" : "broll.webm",
        contentType: mimeType,
      });
      return {
        bytes,
        mimeType,
        width: inspected.width,
        height: inspected.height,
        durationMs: inspected.durationMs,
        hasAudioStream: inspected.hasAudio,
        hasVideoStream: true,
      };
    }),
    inspectSourceDeskMedia: (bytes, expected, context) => admit(context, async signal => {
      if (!forgeFfmpeg || expected !== "video") return inspectBrollMedia(bytes, expected, signal);
      const mimeType = detectTimedBrollMime(bytes);
      if (!mimeType) throw new Error("broll_media_signature_invalid");
      const inspected = await probeHammerSourceDeskMediaWithOwnerCost({
        gate: ownerCostGate,
        client: forgeFfmpeg,
        signal,
        sourceBytes: bytes,
        context: { ...context, contentType: mimeType },
      });
      return {
        bytes,
        mimeType,
        width: inspected.width,
        height: inspected.height,
        durationMs: inspected.durationMs,
        hasAudioStream: inspected.hasAudio,
        hasVideoStream: true,
        ownerCostOperationId: inspected.ownerCostOperationId,
      };
    }),
    derivePoster: (video, context) => admit(context, async signal => {
      if (!forgeFfmpeg) return deriveBrollPoster(video, signal);
      const poster = await derivePosterWithForgeFfmpeg({
        client: forgeFfmpeg,
        signal,
        sourceBytes: video.bytes,
        sourceFilename: video.mimeType === "video/mp4" ? "broll.mp4" : "broll.webm",
        contentType: video.mimeType,
      });
      return inspectBrollMedia(new Uint8Array(poster.posterBytes), "poster");
    }),
    fetchExternalMedia: (url, context) => admit(context, signal => fetchExternalBrollMedia(url, undefined, signal)),
    inspectReferenceImage: (bytes) => inspectBrollMedia(bytes, "poster"),
    fetchExternalBytes: url => fetchExternalMediaBytes(url, undefined, undefined, 16 * 1024 * 1024),
    renderReferenceVisual: renderCanonicalReferenceVisual,
  };
  const options: TongsCommitApiOptions = {
    ...config.options,
    cleanupReviewGenerator: generateCanonicalCleanupCandidates,
    // Nursery owns provider construction. Removing the key from the downstream
    // options makes the Vite-sensitive lazy fallback impossible in this process.
    runwayApiKey: undefined,
    brollVideoProvider: provider,
    ownerBrollVideoProvider: ownerRunwayProvider,
    brollAcquisitionRuntime: acquisitionRuntime,
    ownerNarrativeInterpretationExecutor,
    ownerUnifiedVisualPlanExecutor,
    ownerUnifiedVisualPlanPreflight,
    ownerImageExecutionExecutor,
    ownerRunwayExecutionBoundary,
  };
  return {
    options,
    provider,
    acquisitionRuntime,
    diagnostic: {
      runwayConfigured: Boolean(runwayApiKey),
      providerConstructed: Boolean(provider),
      providerInjected: options.brollVideoProvider === provider && Boolean(provider),
      lazyFallbackDisabled: options.runwayApiKey == null,
      acquisitionRuntimeInjected: options.brollAcquisitionRuntime === acquisitionRuntime,
      lateAcquisitionImportDisabled: true,
      ownerImageCredentialConfigured: Boolean(config.ownerHearthOpenAiImageApiKey?.trim()),
      ownerImageExecutorInjected: Boolean(options.ownerImageExecutionExecutor),
    },
  };
}

function readBody(req: IncomingMessage): Promise<Uint8Array | undefined> {
  const method = (req.method || "GET").toUpperCase();
  if (method === "GET" || method === "HEAD") return Promise.resolve(undefined);

  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on("end", () => resolve(chunks.length ? Buffer.concat(chunks) : undefined));
    req.on("error", reject);
  });
}

function nodeHeadersToFetch(headers: IncomingMessage["headers"]): Headers {
  const result = new Headers();
  for (const [key, value] of Object.entries(headers)) {
    if (value == null) continue;
    if (Array.isArray(value)) {
      for (const one of value) result.append(key, one);
    } else {
      result.set(key, value);
    }
  }
  // Drop hop-by-hop headers to avoid protocol mismatch issues.
  result.delete("connection");
  result.delete("keep-alive");
  result.delete("transfer-encoding");
  result.delete("upgrade");
  return result;
}

async function writeFetchResponse(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;

  response.headers.forEach((value, key) => {
    if (key.toLowerCase() === "transfer-encoding") return;
    res.setHeader(key, value);
  });

  const body = Buffer.from(await response.arrayBuffer());
  if (!res.getHeader("content-length")) {
    res.setHeader("content-length", String(body.length));
  }
  res.end(body);
}

export async function createNurseryTongsMiddleware(opts?: {
  routePrefix?: string;
  /** Isolated-test seam. Production callers must leave this undefined. */
  testOnlyOptionsOverride?: Partial<TongsCommitApiOptions>;
}): Promise<NurseryTongsMiddleware> {
  const routePrefix = (opts?.routePrefix ?? "/tongs").replace(/\/+$/, "") || "/tongs";
  const config = resolveTongsRuntimeConfig();
  const runnerAuthority = resolveWorkpieceJobRunnerAuthority(
    process.env,
    config.options.supabaseUrl,
  );
  const providerBoundary = resolveNurseryTongsProviderBoundary(config);
  // Keep Vite's in-process Tongs preflight attached to this source module.
  // A bare @forge/shared import is externalized by the config runner and can
  // otherwise remain cached while Hearth HMR begins using a rebuilt dist file.
  providerBoundary.options.referenceVisualReadinessEvaluator =
    evaluateReferenceVisualReadiness;
  if (opts?.testOnlyOptionsOverride) {
    const localApi = /^http:\/\/(127\.0\.0\.1|localhost):\d+\/?$/i.test(config.options.supabaseUrl);
    if (process.env.NODE_ENV === "production" || !localApi) {
      throw new Error("testOnlyOptionsOverride is restricted to an isolated local Supabase runtime");
    }
    providerBoundary.options = { ...providerBoundary.options, ...opts.testOnlyOptionsOverride };
  }
  const service = config.missing.length ? null : createTongsCommitService(providerBoundary.options);
  const handler = service ? createTongsCommitApiHandlerWithService(service, config.options.apiToken) : null;
  const shortsServiceClient = config.missing.length ? null : createClient<Database>(config.options.supabaseUrl, config.options.supabaseServiceRoleKey, { auth: { persistSession: false, autoRefreshToken: false } });

  console.info("[nursery:tongs-commit-api] provider boundary", {
    ...providerBoundary.diagnostic,
    serviceCreated: Boolean(service),
    serviceProviderMatches: Boolean(service && providerBoundary.provider && service.brollVideoProvider === providerBoundary.provider),
    acquisitionRuntimeLoaded: [deriveBrollPoster, fetchExternalBrollMedia, inspectBrollMedia].every(
      (dependency) => typeof dependency === "function",
    ),
    serviceAcquisitionRuntimeMatches: Boolean(service && service.brollAcquisitionRuntime === providerBoundary.acquisitionRuntime),
  });

  let runnerHandle: WorkpieceJobRunnerHandle | null = null;
  if (service && runnerAuthority.enabled) {
    runnerHandle = await startWorkpieceJobRunner(
      { service },
      { targetKey: runnerAuthority.targetKey },
    );
  }

  if (!handler) {
    console.warn("[nursery:tongs-commit-api] not mounted: missing required env", config.missing);
  } else if (config.allowUnsafeNoToken && !config.options.apiToken) {
    console.warn("[nursery:tongs-commit-api] running without token guard because TONGS_ALLOW_UNSAFE_NO_TOKEN=1");
  }

  const middleware = async function nurseryTongsMiddleware(req: IncomingMessage, res: ServerResponse, next: Next) {
    try {
      const rawUrl = req.url || "";
      const origin = `http://${req.headers.host || "localhost"}`;
      const parsedUrl = new URL(rawUrl, origin);
      const pathname = parsedUrl.pathname;
      const isTarget =
        pathname === routePrefix || pathname.startsWith(`${routePrefix}/`);
      if (!isTarget) return next();

      const paused = storageReleasePauseResponse(process.env.FORGE_STORAGE_RELEASE_MODE);
      if (paused) {
        await writeFetchResponse(res, paused);
        return;
      }

      if (!handler) {
        res.statusCode = 503;
        res.setHeader("content-type", "application/json; charset=utf-8");
        res.end(
          JSON.stringify({
            ok: false,
            error: {
              code: "tongs_commit_api_unconfigured",
              message: "Missing required server env for Tongs Commit API",
              missing_env: config.missing,
            },
          }),
        );
        return;
      }

      const fullUrl = parsedUrl.toString();
      const streaming=req.method==="POST" && pathname.endsWith("/hammer/recording-import") && Boolean(req.headers["x-forge-recording"]);
      const body = streaming ? undefined : await readBody(req);
      const requestBody = body ? new Uint8Array(body) : undefined;
      const controller=new AbortController();
      if(streaming){
        req.once("aborted",()=>controller.abort());
        res.once("close",()=>{if(!res.writableFinished)controller.abort();});
      }
      const request = new Request(fullUrl, {
        method: req.method || "GET",
        headers: nodeHeadersToFetch(req.headers),
        ...(streaming ? {body:req as unknown as BodyInit,duplex:"half",signal:controller.signal} : {body:requestBody}),
      });

      const response = await withAdmissionEnforcement(request, "new_customer_operation", async () => {
      let result: Response;
      if (pathname.startsWith(`${routePrefix}/hammer/shorts`)) {
        const accessToken = readTongsUserAccessToken(request);
        if (!accessToken) {
          result = new Response(JSON.stringify({ ok: false, error: { code: "hammer_shorts_auth_required" } }), { status: 401, headers: { "content-type": "application/json" } });
        } else {
          const userClient = createClient<Database>(config.options.supabaseUrl, config.options.supabaseServiceRoleKey, {
            auth: { persistSession: false, autoRefreshToken: false },
            global: { headers: { Authorization: `Bearer ${accessToken}` } },
          });
          result = await handleHammerShortsAuthorityRequest(request, userClient, shortsServiceClient ?? undefined)
            ?? new Response(JSON.stringify({ ok: false, error: { code: "hammer_shorts_route_not_found" } }), { status: 404 });
        }
      } else {
        result = await handler(request);
      }
      return result;
      });
      await writeFetchResponse(res, response);
    } catch (error) {
      // Browser navigation, HMR, or cancellation can close a request while a
      // long-running media operation is in flight. It is not a Vite error and
      // must not be forwarded to the dev error overlay.
      if (isClientAbortError(error, req)) return;
      next(error);
    }
  } as NurseryTongsMiddleware;
  middleware.dispose = async () => {
    const ownedRunner = runnerHandle;
    runnerHandle = null;
    await ownedRunner?.dispose();
  };
  return middleware;
}
