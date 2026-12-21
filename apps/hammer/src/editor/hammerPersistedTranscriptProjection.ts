import { useMemo } from "react";
import type { MediaRef } from "../../../../packages/contracts/hammer/media-resolver.contract";
import type { HammerTranscriptSegment } from "../../../../packages/contracts/hammer/transcript.contract";
import type { HammerPersistedStructuredTranscript } from "../persistence/hammerPersistenceContract";
import { preserveTranscriptMetadata } from "../prep/hammerPrep";
import { cloneHammerDerivedTextLayers, cloneHammerStructuredTranscript } from "../macros/hammerDerivedTranscriptLayers";

export type HammerPersistedTranscriptProjectionInput = {
  segments: HammerTranscriptSegment[];
  existingTranscript: HammerPersistedStructuredTranscript | null;
  mediaRef: MediaRef | null;
  transcriptId: string;
  derivedTextLayers: HammerPersistedStructuredTranscript["derived_text_layers"];
};

export function buildHammerPersistedTranscriptProjection(
  input: HammerPersistedTranscriptProjectionInput,
): HammerPersistedStructuredTranscript {
  const base = preserveTranscriptMetadata(
    input.segments,
    cloneHammerStructuredTranscript(input.existingTranscript),
    input.mediaRef,
    input.transcriptId,
  );
  return {
    ...base,
    derived_text_layers: cloneHammerDerivedTextLayers(input.derivedTextLayers),
  };
}

/** Slot-preserving persistence projection hook owned by the snapshot emitter authority. */
export function useHammerPersistedTranscriptProjection(
  input: HammerPersistedTranscriptProjectionInput,
): HammerPersistedStructuredTranscript {
  const { segments, existingTranscript, mediaRef, transcriptId, derivedTextLayers } = input;
  return useMemo(
    () => buildHammerPersistedTranscriptProjection({
      segments,
      existingTranscript,
      mediaRef,
      transcriptId,
      derivedTextLayers,
    }),
    [derivedTextLayers, existingTranscript, mediaRef, segments, transcriptId],
  );
}
