import { useState } from "react";
import { initiateRecordingDownload, prepareRecordingDownload, type RecordingDownloadTarget } from "../lib/recordingDownload";

export default function DownloadRecordingButton(props: RecordingDownloadTarget & { className?: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function download() {
    setBusy(true); setMessage(null); setError(null);
    try {
      const recording = await prepareRecordingDownload(props);
      initiateRecordingDownload(recording);
      setMessage("Download requested. Check your browser’s downloads for progress and any transfer errors.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The recording could not be downloaded. Try again.");
    } finally { setBusy(false); }
  }
  return <div>
    <button type="button" className={props.className} disabled={busy} onClick={() => void download()}>
      {busy ? "Preparing Download…" : "Download Recording"}
    </button>
    {message ? <p role="status">{message}</p> : null}
    {error ? <p role="alert">{error}</p> : null}
  </div>;
}
