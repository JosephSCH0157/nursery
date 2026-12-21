import type { HammerCompositionClipV2, HammerCompositionV2 } from "./hammerCompositionV2";

const seconds = (time: number) => Math.round(time * 1000) / 1000;

// Project package windows for preview and export without rewriting legacy history.
// A saved timeline span alone is not evidence of a creator trim.
export function projectPackageRanges(composition: HammerCompositionV2) {
  const { intro_clip_id: introId, outro_clip_id: outroId } = composition.packaging;
  if (!introId && !outroId) return { composition, offset: 0 };
  const clips = composition.tracks.flatMap(track => track.clips);
  const find = (id: string | null) => clips.find(c => c.clip_id === id && c.enabled);
  const intro = find(introId);
  const outro = find(outroId);
  const range = (clip: HammerCompositionClipV2, start: number) => {
    const source = composition.source_media.find(s => s.media_id === clip.source_media_id);
    const duration = (source?.duration_ms ?? 0) / 1000;
    if (!(duration > 0 && Number.isFinite(duration))) throw new Error("package_media_duration_unavailable");
    const trimmed = clip.payload.package_trim === true;
    const from = trimmed ? clip.source_start_sec : 0;
    const to = trimmed ? clip.source_end_sec : duration;
    if (!(from >= 0 && to > from && to <= duration + 0.0005)) throw new Error("package_trim_invalid");
    return { ...clip, source_start_sec: from, source_end_sec: to,
      timeline_start_sec: start, timeline_end_sec: seconds(start + to - from) };
  };
  const first = intro && range(intro, 0);
  const offset = first && intro ? seconds(first.timeline_end_sec - intro.timeline_end_sec) : 0;
  const last = outro && range(outro, seconds(outro.timeline_start_sec + offset));
  const shift = (clip: HammerCompositionClipV2) => {
    if (clip === intro && first) return first;
    if (clip === outro && last) return last;
    if (!offset) return clip;
    return { ...clip, timeline_start_sec: seconds(clip.timeline_start_sec + offset),
      timeline_end_sec: seconds(clip.timeline_end_sec + offset) };
  };
  const tracks = composition.tracks.map(track => ({ ...track, clips: track.clips.map(shift) }));
  return { composition: { ...composition, tracks }, offset };
}
