import type { HammerEditorialAuthorityGraph } from "../../../../packages/contracts/hammer/editorial-authority.contract";
import type { HammerLookPreset } from "../../../../packages/contracts/hammer/edit-instruction.contract";
type HammerVisualLutPreset = HammerLookPreset | "neutral";

export function resolveActiveLookPreset(
  graph: HammerEditorialAuthorityGraph | null | undefined,
): HammerVisualLutPreset | null {
  const operation = (graph?.operations ?? []).find((candidate) => (
    candidate.lifecycle === "active" && candidate.instruction.type === "apply_look"
  )) ?? null;
  return operation?.instruction.type === "apply_look" ? operation.instruction.preset : null;
}

export function resolveActiveExposureAdjustment(
  graph: HammerEditorialAuthorityGraph | null | undefined,
): number | null {
  const operation = (graph?.operations ?? []).find((candidate) => (
    candidate.lifecycle === "active" && candidate.instruction.type === "apply_exposure"
  )) ?? null;
  return operation?.instruction.type === "apply_exposure" ? operation.instruction.exposure : null;
}
