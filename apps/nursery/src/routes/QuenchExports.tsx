import { useEffect, useRef, useState } from "react";
import { tongsFetch } from "../../../hammer/src/lib/tongsFetch";
import { episodeNotes, finalMaster, verifiedMaster, type MasterRef } from "../lib/quench-master";

function save(blob: Blob, name: string) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

export function QuenchExports(props: {
  workspace: string; workpiece: string; audio: unknown; video: unknown;
  audioEpisode: boolean; title: string; description: string; tags: string[]; includeSources: boolean;
}) {
  const {workspace, workpiece, title, description, tags} = props;
  const audio = finalMaster(workspace, workpiece, "audio", props.audio);
  const video = finalMaster(workspace, workpiece, "video", props.video);
  const programOnly = !props.audioEpisode || Boolean(video);
  const notes = episodeNotes(title, description, tags);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  async function download(master: MasterRef) {
    setStatus("Verifying the edited master…");
    setBusy(true);
    try {
      const file = await verifiedMaster(master, tongsFetch);
      if (!active.current) return;
      save(file, workpiece + (master.kind === "audio" ? (programOnly ? "-program.wav" : ".wav") : ".mp4"));
      setStatus(master.kind === "audio" && file.size > 2_000_000_000
        ? "Local export only. This WAV exceeds the Transistor upload limit."
        : "Master verified. Check your downloads.");
    } catch {
      if (active.current) setStatus("Could not verify the edited master. Reopen the Hammer handoff and try again.");
    } finally {
      if (active.current) setBusy(false);
    }
  }

  return <article aria-label="Transistor and local export">
    <div className="quench-flow__destination-head">
      <div className="quench-flow__provider-mark">T</div>
      <div><h3>Transistor</h3><p>Manual upload and local export</p></div>
    </div>
    {programOnly
      ? <p>The program WAV contains the edited recording. Any intro or outro added to the video is excluded. Check the audio before preparing a separate Transistor upload.</p>
      : <p>Save the WAV and episode notes. Choose your show in Transistor and upload the audio yourself.</p>}
    {props.includeSources && <p>These notes contain the title, description and tags. Add source disclosures manually before publishing.</p>}
    <button type="button" disabled={busy || !audio} onClick={() => audio && void download(audio)}>{programOnly ? "Download program WAV" : "Download edited WAV"}</button>
    <button type="button" disabled={!notes} onClick={() => notes && save(new Blob([notes], {type:"text/plain;charset=utf-8"}), workpiece + ".txt")}>Download episode notes</button>
    {video && <button type="button" disabled={busy} onClick={() => void download(video)}>Download edited MP4</button>}
    {!audio && <p>Render a final audio master in Hammer first.</p>}
    {!notes && <p>Complete the episode title and description first.</p>}
    <p role="status">{status}</p>
  </article>;
}
