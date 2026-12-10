import crypto from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  decryptPublishingCredential,
  encryptPublishingCredential,
} from "../../../../packages/tongs/src/server/publishing-credential-crypto";

const TOKEN_URL = "https://oauth2.googleapis.com/token";
const UPLOAD_URL =
  "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status";
const API_URL = "https://www.googleapis.com/youtube/v3";
const CHUNK_BYTES = 8 * 1024 * 1024;
type Json = Record<string, unknown>;
type WorkerConfig = {
  supabaseUrl: string;
  serviceRoleKey: string;
  googleClientId: string;
  googleClientSecret: string;
  fetchImpl?: typeof fetch;
  now?: () => Date;
};

function object(value: unknown): Json {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Json)
    : {};
}
function string(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}
function number(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}
function asset(pkg: Json, kind: string): Json | null {
  return (
    (Array.isArray(pkg.assets) ? pkg.assets : [])
      .map(object)
      .find((item) => item.kind === kind) ?? null
  );
}
function nextRun(seconds = 2): string {
  return new Date(Date.now() + seconds * 1000).toISOString();
}

class PublicationDispatchDeniedError extends Error {}

export class YoutubePublicationWorker {
  private readonly db: SupabaseClient;
  private readonly fetchImpl: typeof fetch;
  constructor(private readonly config: WorkerConfig) {
    this.db = createClient(config.supabaseUrl, config.serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    this.fetchImpl = config.fetchImpl ?? fetch;
  }
  private async rpc(name: string, args: Json): Promise<Json> {
    const result = await this.db.schema("tongs").rpc(name, args);
    if (result.error) throw new Error(`${name}: ${result.error.message}`);
    const body = object(result.data);
    if (
      name === "record_publication_attempt_transition" &&
      body.disposition !== "recorded"
    )
      throw new Error("publication_transition_rejected");
    return body;
  }
  private async assertDispatchAuthority(
    jobId: string,
    workerId: string,
    connectionId: string,
    generationId: string | null,
  ): Promise<void> {
    const result = await this.rpc(
      "authorize_youtube_publication_job_dispatch",
      {
        p_job_id: jobId,
        p_worker_id: workerId,
        p_expected_connection_id: connectionId,
        p_credential_generation_id: generationId,
      },
    );
    if (result.authorized !== true)
      throw new PublicationDispatchDeniedError(
        "publication_authority_unavailable",
      );
  }
  private async accessToken(
    connectionId: string,
    providerFetch: typeof fetch,
    onGeneration: (id: string) => void,
  ): Promise<{ token: string; generationId: string | null }> {
    const authority = await this.rpc(
      "get_publishing_credential_execution_authority",
      { p_connection_id: connectionId },
    );
    const generationId = string(authority.credential_generation_id);
    if (!generationId)
      throw new PublicationDispatchDeniedError("credential_generation_missing");
    onGeneration(generationId);
    const refresh = decryptPublishingCredential({
      ciphertext: String(authority.encrypted_refresh_token),
      encryptionKeyVersion: String(authority.encryption_key_version),
      ciphertextVersion: String(authority.ciphertext_version),
    });
    const response = await providerFetch(TOKEN_URL, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: this.config.googleClientId,
        client_secret: this.config.googleClientSecret,
        refresh_token: refresh,
        grant_type: "refresh_token",
      }),
    });
    const body = object(await response.json().catch(() => ({})));
    const token = string(body.access_token);
    if (!response.ok || !token)
      throw new Error(`youtube_token_refresh_failed:${response.status}`);
    return { token, generationId: string(authority.credential_generation_id) };
  }
  private async canonicalRange(
    workpieceId: string,
    path: string,
    start: number,
    end: number,
    providerFetch: typeof fetch,
  ): Promise<{ bytes: Uint8Array<ArrayBuffer>; total: number; contentType: string }> {
    const row = await this.db
      .schema("tongs")
      .from("workpiece_files")
      .select("storage_bucket,storage_key,bytes,content_type,hash_value")
      .eq("workpiece_id", workpieceId)
      .eq("path", path)
      .single();
    if (row.error || !row.data) throw new Error("canonical_asset_unavailable");
    const total = Number(row.data.bytes);
    const response = await providerFetch(
      `${this.config.supabaseUrl}/storage/v1/object/authenticated/${encodeURIComponent(row.data.storage_bucket)}/${String(row.data.storage_key).split("/").map(encodeURIComponent).join("/")}`,
      {
        headers: {
          authorization: `Bearer ${this.config.serviceRoleKey}`,
          apikey: this.config.serviceRoleKey,
          range: `bytes=${start}-${Math.min(end, total - 1)}`,
        },
      },
    );
    if (!response.ok)
      throw new Error(`canonical_asset_read_failed:${response.status}`);
    return {
      bytes: new Uint8Array(await response.arrayBuffer()),
      total,
      contentType: String(row.data.content_type || "application/octet-stream"),
    };
  }
  private async canonicalFile(
    workpieceId: string,
    path: string,
    providerFetch: typeof fetch,
  ): Promise<{ bytes: Uint8Array<ArrayBuffer>; contentType: string }> {
    const first = await this.canonicalRange(
      workpieceId,
      path,
      0,
      Number.MAX_SAFE_INTEGER,
      providerFetch,
    );
    return { bytes: first.bytes, contentType: first.contentType };
  }
  private async checkpoint(
    workerId: string,
    jobId: string,
    values: Json,
  ): Promise<void> {
    const result = await this.rpc("checkpoint_youtube_publication_job", {
      p_job_id: jobId,
      p_worker_id: workerId,
      p_next_run_at: nextRun(),
      p_provider_processing_state: null,
      p_external_object_id: null,
      p_external_url: null,
      p_retryable: false,
      p_user_action_code: null,
      p_encrypted_session_uri: null,
      p_session_encryption_key_version: null,
      p_session_ciphertext_version: null,
      p_credential_generation_id: null,
      p_provider_request_id: null,
      p_raw_transport_evidence: {},
      ...values,
    });
    if (result.disposition !== "checkpointed")
      throw new Error(`youtube_job_checkpoint_${String(result.disposition)}`);
  }
  private async reconcileSession(
    session: string,
    headers: Record<string, string>,
    total: number,
    providerFetch: typeof fetch,
  ): Promise<{ transferred: number; videoId: string | null }> {
    const response = await providerFetch(session, {
      method: "PUT",
      headers: {
        ...headers,
        "content-length": "0",
        "content-range": `bytes */${total}`,
      },
    });
    if (response.status === 308) {
      const acknowledged =
        Number(
          (response.headers.get("range") ?? "bytes=0--1").split("-").at(-1),
        ) + 1;
      return {
        transferred: Number.isFinite(acknowledged)
          ? Math.max(0, acknowledged)
          : 0,
        videoId: null,
      };
    }
    const body = object(await response.json().catch(() => ({})));
    const videoId = string(body.id);
    if (response.ok && videoId) return { transferred: total, videoId };
    if (response.status === 404 || response.status === 410)
      throw new Error("youtube_resumable_session_expired");
    throw new Error(
      `youtube_resumable_reconciliation_failed:${response.status}`,
    );
  }
  async runOne(
    workerId = `netlify:${crypto.randomUUID()}`,
  ): Promise<{ worked: boolean; jobId?: string }> {
    const claim = await this.rpc("claim_youtube_publication_job", {
      p_worker_id: workerId,
      p_lease_seconds: 840,
    });
    if (claim.disposition !== "claimed") return { worked: false };
    const jobId = String(claim.job_id),
      pkg = object(claim.resolved_package),
      connectionId = String(claim.connection_id),
      video = asset(pkg, "video");
    let currentGenerationId: string | null = null;
    const providerFetch: typeof fetch = async (input, init) => {
      await this.assertDispatchAuthority(
        jobId,
        workerId,
        connectionId,
        currentGenerationId,
      );
      return this.fetchImpl(input, { ...init, redirect: "error" });
    };
    try {
      await this.assertDispatchAuthority(jobId, workerId, connectionId, null);
      if (!video || !string(video.canonical_path))
        throw new Error("canonical_video_missing");
      const { token, generationId } = await this.accessToken(
        connectionId,
        providerFetch,
        (id) => {
          currentGenerationId = id;
        },
      );
      const headers = { authorization: `Bearer ${token}` };
      let session: string | null = null;
      const secret = object(claim.secret);
      if (string(secret.encrypted_resumable_session_uri))
        session = decryptPublishingCredential({
          ciphertext: String(secret.encrypted_resumable_session_uri),
          encryptionKeyVersion: String(secret.session_encryption_key_version),
          ciphertextVersion: String(secret.session_ciphertext_version),
        });
      const state = String(claim.state),
        videoId = string(claim.external_object_id);
      if (state === "provider_processing" && videoId) {
        await this.pollProcessing(workerId, jobId, videoId, headers, providerFetch, claim);
        return { worked: true, jobId };
      }
      if (state === "thumbnail" && videoId) {
        const thumbnail = asset(pkg, "thumbnail");
        if (thumbnail && string(thumbnail.canonical_path)) {
          const file = await this.canonicalFile(
            String(pkg.workpiece_id),
            String(thumbnail.canonical_path),
            providerFetch,
          );
          const response = await providerFetch(
            `https://www.googleapis.com/upload/youtube/v3/thumbnails/set?videoId=${encodeURIComponent(videoId)}&uploadType=media`,
            {
              method: "POST",
              headers: { ...headers, "content-type": file.contentType },
              body: file.bytes,
            },
          );
          if (!response.ok)
            throw new Error(`youtube_thumbnail_failed:${response.status}`);
        }
        const hasCaptions = Boolean(asset(pkg, "caption"));
        await this.checkpoint(workerId, jobId, {
          p_state: hasCaptions ? "captions" : "published",
          p_current_stage: hasCaptions ? "captions" : "published",
          p_transferred_bytes: number(claim.transferred_bytes),
          p_total_bytes: number(claim.total_bytes),
          p_external_object_id: videoId,
          p_external_url: `https://youtu.be/${videoId}`,
        });
        if (!hasCaptions)
          await this.completeAttempt(claim, generationId, videoId);
        return { worked: true, jobId };
      }
      if (state === "captions" && videoId) {
        const caption = asset(pkg, "caption");
        if (caption && string(caption.canonical_path)) {
          const file = await this.canonicalFile(
            String(pkg.workpiece_id),
            String(caption.canonical_path),
            providerFetch,
          );
          const form = new FormData();
          form.append(
            "metadata",
            new Blob(
              [
                JSON.stringify({
                  snippet: {
                    videoId,
                    language: "en",
                    name: "Forge captions",
                    isDraft: false,
                  },
                }),
              ],
              { type: "application/json" },
            ),
          );
          form.append(
            "media",
            new Blob([file.bytes], { type: file.contentType }),
            "captions.vtt",
          );
          const response = await providerFetch(
            "https://www.googleapis.com/upload/youtube/v3/captions?uploadType=multipart&part=snippet",
            { method: "POST", headers, body: form },
          );
          if (!response.ok)
            throw new Error(`youtube_captions_failed:${response.status}`);
        }
        await this.checkpoint(workerId, jobId, {
          p_state: "published",
          p_current_stage: "published",
          p_transferred_bytes: number(claim.transferred_bytes),
          p_total_bytes: number(claim.total_bytes),
          p_external_object_id: videoId,
          p_external_url: `https://youtu.be/${videoId}`,
        });
        await this.completeAttempt(claim, generationId, videoId);
        return { worked: true, jobId };
      }
      let transferred = number(claim.transferred_bytes),
        total = number(claim.total_bytes);
      if (!session) {
        await this.rpc("record_publication_attempt_transition", {
          p_attempt_id: String(claim.publication_attempt_id),
          p_expected_state: "reserved",
          p_new_state: "preparing_execution",
          p_side_effect_possible: false,
          p_adapter_id: "youtube-data-api-v3",
          p_adapter_version: "v3",
          p_normalized_provider_evidence: {},
        });
        const probe = await this.canonicalRange(
          String(pkg.workpiece_id),
          String(video.canonical_path),
          0,
          0,
          providerFetch,
        );
        total = probe.total;
        const title = object(pkg.title),
          description = object(pkg.description);
        const init = await providerFetch(UPLOAD_URL, {
          method: "POST",
          headers: {
            ...headers,
            "content-type": "application/json",
            "x-upload-content-length": String(total),
            "x-upload-content-type": probe.contentType,
          },
          body: JSON.stringify({
            snippet: {
              title: String(title.text),
              description: String(description.text),
              categoryId: string(pkg.category_id) ?? "22",
            },
            status: {
              privacyStatus: String(pkg.visibility ?? "private"),
              publishAt: string(pkg.scheduled_for) ?? undefined,
            },
          }),
        });
        session = init.headers.get("location");
        if (!init.ok || !session)
          throw new Error(`youtube_resumable_init_failed:${init.status}`);
        await this.rpc("record_publication_attempt_transition", {
          p_attempt_id: String(claim.publication_attempt_id),
          p_expected_state: "preparing_execution",
          p_new_state: "submitting",
          p_side_effect_possible: true,
          p_credential_generation_id: generationId,
          p_adapter_id: "youtube-data-api-v3",
          p_adapter_version: "v3",
          p_normalized_provider_evidence: { resumable_session_created: true },
        });
        const encrypted = encryptPublishingCredential(session);
        await this.checkpoint(workerId, jobId, {
          p_state: "video_upload",
          p_current_stage: "video_upload",
          p_transferred_bytes: 0,
          p_total_bytes: total,
          p_encrypted_session_uri: encrypted.ciphertext,
          p_session_encryption_key_version: encrypted.encryptionKeyVersion,
          p_session_ciphertext_version: encrypted.ciphertextVersion,
          p_credential_generation_id: generationId,
        });
        return { worked: true, jobId };
      }
      if (total <= 0) {
        const probe = await this.canonicalRange(
          String(pkg.workpiece_id),
          String(video.canonical_path),
          0,
          0,
          providerFetch,
        );
        total = probe.total;
      }
      const reconciled = await this.reconcileSession(
        session,
        headers,
        total,
        providerFetch,
      );
      transferred = reconciled.transferred;
      if (reconciled.videoId) {
        await this.checkpoint(workerId, jobId, {
          p_state: "provider_processing",
          p_current_stage: "provider_processing",
          p_transferred_bytes: total,
          p_total_bytes: total,
          p_external_object_id: reconciled.videoId,
          p_external_url: `https://youtu.be/${reconciled.videoId}`,
        });
        return { worked: true, jobId };
      }
      const range = await this.canonicalRange(
        String(pkg.workpiece_id),
        String(video.canonical_path),
        transferred,
        transferred + CHUNK_BYTES - 1,
        providerFetch,
      );
      total = range.total;
      const end = transferred + range.bytes.byteLength - 1;
      const upload = await providerFetch(session, {
        method: "PUT",
        headers: {
          ...headers,
          "content-type": range.contentType,
          "content-length": String(range.bytes.byteLength),
          "content-range": `bytes ${transferred}-${end}/${total}`,
        },
        body: range.bytes,
      });
      if (upload.status === 308) {
        const acknowledged =
          Number(
            (upload.headers.get("range") ?? `bytes=0-${end}`).split("-").at(-1),
          ) + 1;
        await this.checkpoint(workerId, jobId, {
          p_state: "video_upload",
          p_current_stage: "video_upload",
          p_transferred_bytes: acknowledged,
          p_total_bytes: total,
        });
        return { worked: true, jobId };
      }
      const uploaded = object(await upload.json().catch(() => ({}))),
        uploadedVideoId = string(uploaded.id);
      if (!upload.ok || !uploadedVideoId)
        throw new Error(`youtube_video_upload_failed:${upload.status}`);
      await this.checkpoint(workerId, jobId, {
        p_state: "provider_processing",
        p_current_stage: "provider_processing",
        p_transferred_bytes: total,
        p_total_bytes: total,
        p_external_object_id: uploadedVideoId,
        p_external_url: `https://youtu.be/${uploadedVideoId}`,
      });
      return { worked: true, jobId };
    } catch (error) {
      if (error instanceof PublicationDispatchDeniedError) {
        await this.checkpoint(workerId, jobId, {
          p_state: "blocked",
          p_current_stage: String(claim.current_stage),
          p_transferred_bytes: number(claim.transferred_bytes),
          p_total_bytes: number(claim.total_bytes),
          p_retryable: false,
          p_user_action_code: error.message,
        }).catch(() => undefined);
        return { worked: true, jobId };
      }
      const exhausted = number(claim.attempt_count) >= 4;
      await this.checkpoint(workerId, jobId, {
        p_state: exhausted ? "failed" : String(claim.state),
        p_current_stage: String(claim.current_stage),
        p_transferred_bytes: number(claim.transferred_bytes),
        p_total_bytes: number(claim.total_bytes),
        p_retryable: true,
        p_next_run_at: nextRun(
          Math.min(300, 2 ** Math.max(1, number(claim.attempt_count))),
        ),
        p_user_action_code:
          error instanceof Error
            ? error.message.slice(0, 160)
            : "youtube_worker_failed",
      }).catch(() => undefined);
      return { worked: true, jobId };
    }
  }
  private async completeAttempt(
    claim: Json,
    generationId: string | null,
    videoId: string,
  ): Promise<void> {
    await this.rpc("record_publication_attempt_transition", {
      p_attempt_id: String(claim.publication_attempt_id),
      p_expected_state: "submitting",
      p_new_state: "succeeded",
      p_side_effect_possible: true,
      p_credential_generation_id: generationId,
      p_adapter_id: "youtube-data-api-v3",
      p_adapter_version: "v3",
      p_external_object_id: videoId,
      p_external_url: `https://youtu.be/${videoId}`,
      p_normalized_provider_evidence: { processing_status: "succeeded" },
    });
  }
  private async pollProcessing(
    workerId: string,
    jobId: string,
    videoId: string,
    headers: Record<string, string>,
    providerFetch: typeof fetch,
    claim: Json,
  ): Promise<void> {
    const response = await providerFetch(
      `${API_URL}/videos?part=processingDetails,status&id=${encodeURIComponent(videoId)}`,
      { headers },
    );
    const body = object(await response.json()),
      item = object(Array.isArray(body.items) ? body.items[0] : null),
      processing =
        string(object(item.processingDetails).processingStatus) ?? "processing";
    await this.checkpoint(workerId, jobId, {
      p_state:
        processing === "succeeded"
          ? "thumbnail"
          : processing === "failed"
            ? "failed"
            : "provider_processing",
      p_current_stage:
        processing === "succeeded" ? "thumbnail" : "provider_processing",
      p_transferred_bytes: number(claim.transferred_bytes),
      p_total_bytes: number(claim.total_bytes),
      p_provider_processing_state: processing,
      p_external_object_id: videoId,
      p_external_url: `https://youtu.be/${videoId}`,
      p_retryable: processing === "failed",
      p_user_action_code:
        processing === "failed" ? "youtube_processing_failed" : null,
    });
  }
}
