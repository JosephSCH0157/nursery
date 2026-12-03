import { tongsFetch } from "./tongsFetch";

export type RecordingDownloadTarget = { workspaceId: string; workpieceId: string };
export type RecordingDownload = { url: string; filename: string; bytes: number; sha256: string };

/** Only the authorization receipt is read into memory; media stays on the signed Storage path. */
export async function prepareRecordingDownload(
  target: RecordingDownloadTarget,
  fetcher: typeof tongsFetch = tongsFetch,
  mediaFetch: typeof fetch = fetch,
): Promise<RecordingDownload> {
  const response = await fetcher(
    `/tongs/workspaces/${encodeURIComponent(target.workspaceId)}/workpieces/${encodeURIComponent(target.workpieceId)}/recording-download`,
    { method: "GET", timeoutMs: 30_000 },
  );
  const payload = await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.error?.message || "The recording download could not be authorized.");
  const data = payload?.data;
  if (typeof data?.url !== "string" || typeof data?.download_filename !== "string" || !data.download_filename.trim()
    || typeof data?.source_sha256 !== "string" || !/^[a-f0-9]{64}$/i.test(data.source_sha256)
    || !Number.isSafeInteger(data?.byte_size) || data.byte_size <= 0) {
    throw new Error("The original recording identity or size could not be verified.");
  }
  // Fail before starting a browser download if Storage has lost or denied the original.
  // Cancel immediately after the headers; never consume the recording into a Blob.
  const probe = await mediaFetch(data.url, {
    headers: { Range: "bytes=0-0" }, cache: "no-store", signal: AbortSignal.timeout(30_000),
  });
  const range = probe.headers.get("content-range");
  const length = probe.headers.get("content-length");
  await probe.body?.cancel();
  if (!probe.ok) throw new Error(`The original recording is unavailable (Storage returned ${probe.status}).`);
  const observedSize = probe.status === 206 ? range?.match(/\/(\d+)$/)?.[1] : length;
  if (observedSize != null && Number(observedSize) !== data.byte_size) {
    throw new Error("The stored recording size does not match its canonical registration. Download stopped.");
  }
  return { url: data.url, filename: data.download_filename, bytes: data.byte_size, sha256: data.source_sha256 };
}

export function initiateRecordingDownload(download: RecordingDownload): void {
  const link = document.createElement("a");
  link.href = download.url;
  link.download = download.filename;
  link.rel = "noopener";
  document.body.append(link);
  link.click();
  link.remove();
}
