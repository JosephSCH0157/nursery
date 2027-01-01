import { projectPackageRanges } from "./hammerPackageRanges";
import type { HammerMediaProvenance } from "./hammerMediaProvenance";
import type { HammerAudioTreatmentV1 } from "./hammerAudioGraphV1";
import type { HammerSourceGroupV1, HammerVisualCompositionV1 } from "./hammerVisualCompositionV1";
import { signHammerCaptionArtifactV1, validateHammerCaptionArtifactV1, validateHammerGraphicTemplateV1, type HammerCaptionArtifactV1, type HammerGraphicTemplateV1 } from "./hammerCaptionGraphicsTemplatesV1";

export type HammerCompositionTrackKind = "video" | "audio" | "caption" | "graphic";
export type HammerCompositionClipKind = "media" | "caption" | "graphic" | "transition";

export type HammerCompositionClipV2 = Readonly<{
  clip_id: string;
  track_id: string;
  kind: HammerCompositionClipKind;
  source_media_id: string | null;
  source_start_sec: number;
  source_end_sec: number;
  timeline_start_sec: number;
  timeline_end_sec: number;
  enabled: boolean;
  linked_group_id: string | null;
  payload: Readonly<Record<string, unknown>>;
}>;

export type HammerCompositionTrackV2 = Readonly<{
  track_id: string;
  kind: HammerCompositionTrackKind;
  role: string;
  locked: boolean;
  muted: boolean;
  solo: boolean;
  visible: boolean;
  clips: readonly HammerCompositionClipV2[];
}>;

export type HammerCompositionV2 = Readonly<{
  schema_version: 2;
  composition_id: string;
  workspace_id: string;
  workpiece_id: string;
  recording_revision_id: string;
  revision: number;
  parent_revision: number | null;
  created_at: string;
  updated_at: string;
  source_media: readonly HammerMediaProvenance[];
  source_groups: readonly HammerSourceGroupV1[];
  tracks: readonly HammerCompositionTrackV2[];
  transcript: Readonly<{ transcript_id: string | null; corrections: readonly { segment_id: string; corrected_text: string }[] }>;
  captions: Readonly<{ artifact_id: string | null; based_on_transcript_id: string | null; stale: boolean; artifact?: HammerCaptionArtifactV1 | null }>;
  audio_treatments: readonly HammerAudioTreatmentV1[];
  color?: Readonly<{ whiteBalance: number; colorAmount: number }>;
  rendered_audio?: Readonly<{ id: string; hash: string; mix: "program" }>;
  editorial_authority: Readonly<Record<string, unknown>>;
  automated_placements: readonly Readonly<{ placement_id: string; payload: Readonly<Record<string, unknown>> }>[];
  packaging: Readonly<{ intro_clip_id: string | null; outro_clip_id: string | null; thumbnail_asset_id: string | null; reference_asset_ids?: readonly string[] }>;
  history_head_id: string | null;
  fingerprint: string;
}>;

export type HammerCompositionCommand =
  | Readonly<{ type: "split_clip"; clip_id: string; at_sec: number }>
  | Readonly<{ type: "trim_clip"; clip_id: string; start_sec: number; end_sec: number }>
  | Readonly<{ type: "delete_media_range"; start_sec: number; end_sec: number; ripple: boolean }>
  | Readonly<{ type: "set_track_state"; track_id: string; locked?: boolean; muted?: boolean; solo?: boolean; visible?: boolean }>
  | Readonly<{ type: "correct_transcript"; segment_id: string; corrected_text: string }>
  | Readonly<{ type: "correct_caption"; clip_id: string; corrected_text: string }>
  | Readonly<{ type: "delete_transcript_range"; start_sec: number; end_sec: number; ripple: boolean }>
  | Readonly<{ type: "set_angle"; clip_id: string; source_media_id: string }>
  | Readonly<{ type: "upsert_source_group"; source_group: HammerSourceGroupV1 }>
  | Readonly<{ type: "set_visual_composition"; clip_id: string; visual: HammerVisualCompositionV1 }>
  | Readonly<{ type: "upsert_visual_clip"; clip: HammerCompositionClipV2 }>
  | Readonly<{ type: "set_transition"; clip_id: string; transition: Readonly<Record<string, unknown>> }>
  | Readonly<{ type: "upsert_graphic"; clip: HammerCompositionClipV2 }>
  | Readonly<{ type: "set_caption_artifact"; artifact_id: string | null; based_on_transcript_id: string | null }>
  | Readonly<{ type: "set_caption_artifact_v1"; artifact: HammerCaptionArtifactV1 }>
  | Readonly<{ type: "edit_caption_cue"; cue_id: string; corrected_text: string }>
  | Readonly<{ type: "upsert_graphic_template"; clip: HammerCompositionClipV2; template: HammerGraphicTemplateV1 }>
  | Readonly<{ type: "bind_release_projection"; authority: HammerCompositionV2["editorial_authority"];
      color: NonNullable<HammerCompositionV2["color"]>;
      audio: NonNullable<HammerCompositionV2["rendered_audio"]>;
      projection: Pick<HammerCompositionV2, "tracks" | "source_media" | "packaging"> }>
  | Readonly<{ type: "set_editorial_authority"; authority: Readonly<Record<string, unknown>> }>
  | Readonly<{ type: "set_automated_placement"; placement_id: string; payload: Readonly<Record<string, unknown>> }>
  | Readonly<{ type: "set_clip_payload"; clip_id: string; payload: Readonly<Record<string, unknown>> }>
  | Readonly<{ type: "set_audio_treatments"; treatments: readonly HammerAudioTreatmentV1[] }>
  | Readonly<{ type: "set_packaging"; intro_clip_id: string | null; outro_clip_id: string | null; thumbnail_asset_id: string | null; reference_asset_ids?: readonly string[] }>;

export type HammerCompositionHistoryEntryV2 = Readonly<{
  entry_id: string;
  label: string;
  command: HammerCompositionCommand;
  before: HammerCompositionV2;
  after: HammerCompositionV2;
  created_at: string;
}>;

export type HammerCompositionHistoryV2 = Readonly<{
  schema_version: 2;
  base: HammerCompositionV2;
  entries: readonly HammerCompositionHistoryEntryV2[];
  head_index: number;
}>;

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value as Record<string, unknown>).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${JSON.stringify(k)}:${stable(v)}`).join(",")}}`;
  return JSON.stringify(value);
}

export function hammerStableFingerprint(value: unknown): string {
  const text = stable(value);
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  return `fnv1a:${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

function withRevision(composition: HammerCompositionV2, patch: Omit<Partial<HammerCompositionV2>, "fingerprint">): HammerCompositionV2 {
  const next = { ...composition, ...patch, parent_revision: composition.revision, revision: composition.revision + 1, updated_at: new Date().toISOString(), fingerprint: "" };
  return Object.freeze({ ...next, fingerprint: hammerStableFingerprint({ ...next, fingerprint: undefined }) });
}

function mapClips(composition: HammerCompositionV2, mapper: (clip: HammerCompositionClipV2) => HammerCompositionClipV2 | readonly HammerCompositionClipV2[]): readonly HammerCompositionTrackV2[] {
  return composition.tracks.map((track) => Object.freeze({ ...track, clips: track.clips.flatMap(mapper) }));
}

function requireEditableTrack(composition: HammerCompositionV2, clipId: string): HammerCompositionTrackV2 {
  const track = composition.tracks.find((candidate) => candidate.clips.some((clip) => clip.clip_id === clipId));
  if (!track) throw new Error("composition_clip_missing");
  if (track.locked) throw new Error("composition_track_locked");
  return track;
}

function linkedClipIds(composition: HammerCompositionV2, clipId: string): ReadonlySet<string> {
  const selected = composition.tracks.flatMap((track) => track.clips).find((clip) => clip.clip_id === clipId);
  if (!selected) throw new Error("composition_clip_missing");
  if (!selected.linked_group_id) return new Set([clipId]);
  return new Set(composition.tracks.flatMap((track) => track.clips).filter((clip) => clip.linked_group_id === selected.linked_group_id).map((clip) => clip.clip_id));
}

function deleteRangeFromClip(clip: HammerCompositionClipV2, startSec: number, endSec: number, ripple: boolean): readonly HammerCompositionClipV2[] {
  const duration = endSec - startSec;
  if (clip.timeline_end_sec <= startSec) return [clip];
  if (clip.timeline_start_sec >= endSec) return [ripple ? Object.freeze({ ...clip, timeline_start_sec: clip.timeline_start_sec - duration, timeline_end_sec: clip.timeline_end_sec - duration }) : clip];
  const output: HammerCompositionClipV2[] = [];
  if (clip.timeline_start_sec < startSec) {
    output.push(Object.freeze({ ...clip, clip_id: clip.timeline_end_sec > endSec ? `${clip.clip_id}:left` : clip.clip_id, timeline_end_sec: startSec, source_end_sec: clip.source_start_sec + (startSec - clip.timeline_start_sec) }));
  }
  if (clip.timeline_end_sec > endSec) {
    const rightStart = ripple ? startSec : endSec;
    output.push(Object.freeze({ ...clip, clip_id: clip.timeline_start_sec < startSec ? `${clip.clip_id}:right` : clip.clip_id, timeline_start_sec: rightStart, timeline_end_sec: clip.timeline_end_sec - (ripple ? duration : 0), source_start_sec: clip.source_start_sec + (endSec - clip.timeline_start_sec) }));
  }
  return output;
}

export function applyHammerCompositionCommand(composition: HammerCompositionV2, command: HammerCompositionCommand): HammerCompositionV2 {
  if (command.type === "upsert_source_group") {
    const sourceIds = new Set(composition.source_media.map((source) => source.media_id));
    if (!sourceIds.has(command.source_group.primary_source_media_id) || command.source_group.members.some((member) => !sourceIds.has(member.source_media_id))) throw new Error("source_group_media_unresolved");
    return withRevision(composition, { source_groups: [...composition.source_groups.filter((group) => group.source_group_id !== command.source_group.source_group_id), command.source_group] });
  }
  if (command.type === "set_track_state") return withRevision(composition, { tracks: composition.tracks.map((track) => track.track_id === command.track_id ? Object.freeze({
    ...track,
    ...(typeof command.locked === "boolean" ? { locked: command.locked } : {}),
    ...(typeof command.muted === "boolean" ? { muted: command.muted } : {}),
    ...(typeof command.solo === "boolean" ? { solo: command.solo } : {}),
    ...(typeof command.visible === "boolean" ? { visible: command.visible } : {}),
  }) : track) });
  if (command.type === "correct_transcript") return withRevision(composition, { transcript: Object.freeze({ ...composition.transcript, corrections: [...composition.transcript.corrections.filter((row) => row.segment_id !== command.segment_id), { segment_id: command.segment_id, corrected_text: command.corrected_text }] }), captions: Object.freeze({ ...composition.captions, stale: true }) });
  if (command.type === "set_audio_treatments") return withRevision(composition, { audio_treatments: command.treatments });
  if (command.type === "bind_release_projection") {
    if (!command.audio.id || !/^[0-9a-f]{64}$/.test(command.audio.hash) || command.audio.mix !== "program")
      throw new Error("composition_audio_invalid");
    const {tracks, source_media, packaging} = command.projection;
    return withRevision(composition, {tracks, source_media, packaging, editorial_authority: command.authority,
      color: command.color, rendered_audio: command.audio});
  }
  if (command.type === "set_editorial_authority") return withRevision(composition, { editorial_authority: command.authority });
  if (command.type === "set_caption_artifact") return withRevision(composition, { captions: Object.freeze({ artifact_id: command.artifact_id, based_on_transcript_id: command.based_on_transcript_id, stale: false }) });
  if (command.type === "set_caption_artifact_v1") {
    validateHammerCaptionArtifactV1(command.artifact);
    return withRevision(composition, { captions: Object.freeze({ artifact_id: command.artifact.artifact_id, based_on_transcript_id: command.artifact.based_on_transcript_id, stale: false, artifact: command.artifact }) });
  }
  if (command.type === "edit_caption_cue") {
    const artifact = composition.captions.artifact;
    if (!artifact) throw new Error("caption_artifact_missing");
    const cue = artifact.cues.find((candidate) => candidate.cue_id === command.cue_id);
    if (!cue) throw new Error("caption_cue_missing");
    const updatedCue = Object.freeze({ ...cue, text: command.corrected_text, reading_speed_cps: command.corrected_text.length / (cue.end_sec - cue.start_sec) });
    const { fingerprint: _priorFingerprint, ...artifactSeed } = artifact;
    const updatedArtifact = signHammerCaptionArtifactV1({ ...artifactSeed, cues: artifact.cues.map((candidate) => candidate.cue_id === command.cue_id ? updatedCue : candidate) });
    return withRevision(composition, { captions: Object.freeze({ ...composition.captions, artifact: updatedArtifact, artifact_id: updatedArtifact.artifact_id, based_on_transcript_id: updatedArtifact.based_on_transcript_id, stale: false }) });
  }
  if (command.type === "set_automated_placement") return withRevision(composition, { automated_placements: [...composition.automated_placements.filter((row) => row.placement_id !== command.placement_id), Object.freeze({ placement_id: command.placement_id, payload: command.payload })] });
  if (command.type === "set_packaging") return withRevision(composition, { packaging: Object.freeze({ ...command }) });
  if (command.type === "upsert_graphic") {
    const track = composition.tracks.find((candidate) => candidate.track_id === command.clip.track_id);
    if (!track) throw new Error("composition_track_missing");
    if (track.locked) throw new Error("composition_track_locked");
    return withRevision(composition, { tracks: composition.tracks.map((candidate) => candidate.track_id === command.clip.track_id ? Object.freeze({ ...candidate, clips: [...candidate.clips.filter((clip) => clip.clip_id !== command.clip.clip_id), command.clip] }) : candidate) });
  }
  if (command.type === "upsert_graphic_template") {
    validateHammerGraphicTemplateV1(command.template);
    const track = composition.tracks.find((candidate) => candidate.track_id === command.clip.track_id);
    if (!track || track.kind !== "graphic") throw new Error("graphic_template_track_invalid");
    if (track.locked) throw new Error("composition_track_locked");
    const clip = Object.freeze({ ...command.clip, kind: "graphic" as const, source_media_id: null, payload: Object.freeze({ ...command.clip.payload, template: command.template }) });
    return withRevision(composition, { tracks: composition.tracks.map((candidate) => candidate.track_id === command.clip.track_id ? Object.freeze({ ...candidate, clips: [...candidate.clips.filter((row) => row.clip_id !== clip.clip_id), clip] }) : candidate) });
  }
  if (command.type === "upsert_visual_clip") {
    const track = composition.tracks.find((candidate) => candidate.track_id === command.clip.track_id);
    if (!track || (track.kind !== "video" && track.kind !== "graphic")) throw new Error("visual_track_invalid");
    if (track.locked) throw new Error("composition_track_locked");
    if (command.clip.source_media_id && !composition.source_media.some((source) => source.media_id === command.clip.source_media_id)) throw new Error("composition_source_missing");
    return withRevision(composition, { tracks: composition.tracks.map((candidate) => candidate.track_id === track.track_id ? Object.freeze({ ...candidate, clips: [...candidate.clips.filter((clip) => clip.clip_id !== command.clip.clip_id), command.clip] }) : candidate) });
  }
  if (command.type === "set_angle") {
    requireEditableTrack(composition, command.clip_id);
    if (!composition.source_media.some((source) => source.media_id === command.source_media_id)) throw new Error("composition_source_missing");
    return withRevision(composition, { tracks: mapClips(composition, (clip) => clip.clip_id === command.clip_id ? Object.freeze({ ...clip, source_media_id: command.source_media_id }) : clip) });
  }
  if (command.type === "set_transition" || command.type === "correct_caption" || command.type === "set_clip_payload" || command.type === "set_visual_composition") {
    requireEditableTrack(composition, command.clip_id);
    return withRevision(composition, { tracks: mapClips(composition, (clip) => clip.clip_id === command.clip_id ? Object.freeze({ ...clip, payload: command.type === "set_transition" ? Object.freeze({ ...clip.payload, transition: command.transition }) : command.type === "correct_caption" ? Object.freeze({ ...clip.payload, corrected_text: command.corrected_text }) : command.type === "set_visual_composition" ? Object.freeze({ ...clip.payload, visual: command.visual }) : command.payload }) : clip) });
  }
  if (command.type === "trim_clip") {
    const selectedTrack = requireEditableTrack(composition, command.clip_id);
    const selected = selectedTrack.clips.find((clip) => clip.clip_id === command.clip_id)!;
    if (command.start_sec < 0 || command.end_sec <= command.start_sec) throw new Error("trim_range_invalid");
    const startDelta = command.start_sec - selected.timeline_start_sec;
    const endDelta = command.end_sec - selected.timeline_end_sec;
    const ids = linkedClipIds(composition, command.clip_id);
    for (const track of composition.tracks) if (track.locked && track.clips.some((clip) => ids.has(clip.clip_id))) throw new Error("composition_track_locked");
    const intro = command.clip_id === composition.packaging.intro_clip_id;
    if (intro || command.clip_id === composition.packaging.outro_clip_id) {
      const duration = command.end_sec - command.start_sec;
      // Trim commands use the displayed program clock, even for a legacy span.
      const offset = intro ? 0 : projectPackageRanges(composition).offset;
      const from = (selected.payload.package_trim === true ? selected.source_start_sec : 0) + startDelta - offset;
      const available = composition.source_media.find(m => m.media_id === selected.source_media_id)?.duration_ms;
      if (!available || !Number.isFinite(from + duration) || from < 0 || from + duration > available / 1000 + 0.0005) throw new Error("package_trim_invalid");
      const delta = duration - (selected.timeline_end_sec - selected.timeline_start_sec);
      if (intro && delta && composition.tracks.some(track => track.locked &&
        track.clips.length > 0)) {
        throw new Error("composition_track_locked");
      }
      const shift = (time: number) => Math.round((time + delta) * 1000) / 1000;
      let { captions, automated_placements } = composition;
      if (intro && delta) {
        if (captions.artifact) {
          const { fingerprint: _priorFingerprint, ...seed } = captions.artifact;
          const cues = seed.cues.map(cue => ({ ...cue, start_sec: shift(cue.start_sec), end_sec: shift(cue.end_sec) }));
          captions = { ...captions, artifact: signHammerCaptionArtifactV1({ ...seed, cues }) };
        }
        automated_placements = automated_placements.map(placement => {
          const payload = { ...placement.payload };
          if (typeof payload.start_sec === "number") payload.start_sec = shift(payload.start_sec);
          if (typeof payload.end_sec === "number") payload.end_sec = shift(payload.end_sec);
          return { ...placement, payload };
        });
      }
      return withRevision(composition, { captions, automated_placements, tracks: mapClips(composition, clip => {
        if (ids.has(clip.clip_id)) return Object.freeze({ ...clip, source_start_sec: from, source_end_sec: from + duration,
          timeline_end_sec: clip.timeline_start_sec + duration, payload: { ...clip.payload, package_trim: true } });
        if (!intro || !delta) return clip;
        return Object.freeze({ ...clip, timeline_start_sec: shift(clip.timeline_start_sec), timeline_end_sec: shift(clip.timeline_end_sec) });
      }) });
    }
    return withRevision(composition, { tracks: mapClips(composition, (clip) => ids.has(clip.clip_id) ? Object.freeze({ ...clip, timeline_start_sec: clip.timeline_start_sec + startDelta, timeline_end_sec: clip.timeline_end_sec + endDelta, source_start_sec: clip.source_start_sec + startDelta, source_end_sec: clip.source_end_sec + endDelta }) : clip) });
  }
  if (command.type === "split_clip") {
    requireEditableTrack(composition, command.clip_id);
    const ids = linkedClipIds(composition, command.clip_id);
    for (const track of composition.tracks) if (track.locked && track.clips.some((clip) => ids.has(clip.clip_id))) throw new Error("composition_track_locked");
    return withRevision(composition, { tracks: mapClips(composition, (clip) => !ids.has(clip.clip_id) || command.at_sec <= clip.timeline_start_sec || command.at_sec >= clip.timeline_end_sec ? clip : [Object.freeze({ ...clip, clip_id: `${clip.clip_id}:a`, timeline_end_sec: command.at_sec, source_end_sec: clip.source_start_sec + (command.at_sec - clip.timeline_start_sec) }), Object.freeze({ ...clip, clip_id: `${clip.clip_id}:b`, timeline_start_sec: command.at_sec, source_start_sec: clip.source_start_sec + (command.at_sec - clip.timeline_start_sec) })]) });
  }
  if (command.start_sec < 0 || command.end_sec <= command.start_sec) throw new Error("delete_range_invalid");
  for (const track of composition.tracks) {
    const affected = track.clips.some((clip) => (clip.timeline_start_sec < command.end_sec && clip.timeline_end_sec > command.start_sec) || (command.ripple && clip.timeline_start_sec >= command.end_sec));
    if (track.locked && affected) throw new Error("composition_track_locked");
  }
  return withRevision(composition, { tracks: composition.tracks.map((track) => Object.freeze({ ...track, clips: track.clips.flatMap((clip) => deleteRangeFromClip(clip, command.start_sec, command.end_sec, command.ripple)) })) });
}

export function createHammerCompositionHistory(base: HammerCompositionV2): HammerCompositionHistoryV2 {
  return Object.freeze({ schema_version: 2, base, entries: [], head_index: -1 });
}

export function commitHammerCompositionCommand(history: HammerCompositionHistoryV2, command: HammerCompositionCommand, label: string): HammerCompositionHistoryV2 {
  const before = history.head_index >= 0 ? history.entries[history.head_index].after : history.base;
  const applied = applyHammerCompositionCommand(before, command);
  const entryId = `history:${applied.revision}:${hammerStableFingerprint(command)}`;
  const next = { ...applied, history_head_id: entryId, fingerprint: "" };
  const after = Object.freeze({ ...next, fingerprint: hammerStableFingerprint({ ...next, fingerprint: undefined }) });
  const entries = [...history.entries.slice(0, history.head_index + 1), Object.freeze({ entry_id: entryId, label, command, before, after, created_at: after.updated_at })];
  return Object.freeze({ ...history, entries, head_index: entries.length - 1 });
}

export function undoHammerComposition(history: HammerCompositionHistoryV2): HammerCompositionHistoryV2 {
  return Object.freeze({ ...history, head_index: Math.max(-1, history.head_index - 1) });
}

export function redoHammerComposition(history: HammerCompositionHistoryV2): HammerCompositionHistoryV2 {
  return Object.freeze({ ...history, head_index: Math.min(history.entries.length - 1, history.head_index + 1) });
}

export function readHammerCompositionAtHead(history: HammerCompositionHistoryV2): HammerCompositionV2 {
  return history.head_index < 0 ? history.base : history.entries[history.head_index].after;
}
