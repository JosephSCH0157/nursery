export type HenryMode =
  | "idle"
  | "warming"
  | "structuring"
  | "recording_ready"
  | "blocked"
  | "reviewing";

export type HenrySuggestionKind =
  | "question"
  | "clarify"
  | "structure"
  | "cadence"
  | "anvil_readiness"
  | "research_prompt"
  | "none";

export type HenryAILane =
  | "free_help"
  | "user_metered"
  | "none";

export const HENRY_PRINCIPLES = {
  neverPush: true,
  preserveUserVoice: true,
  illuminateDontDirect: true,
  userOwnsTruth: true,
  aiMustBeExplicit: true,
  noHiddenAutomation: true,
} as const;

export const HENRY_HEARTH_SIGNAL_EVENT = "forge:henry:hearth-signal";

export interface HenrySuggestion {
  kind: HenrySuggestionKind;
  text: string;
}

export interface HearthHenrySignal {
  surface: "hearth";
  workspaceId: string | null;
  workpieceId: string | null;
  hasActiveSpark: boolean;
  hasDraft: boolean;
  tagValidationOk: boolean | null;
  hasPacingCues: boolean | null;
  isApprovedOrReady: boolean;
  updatedAtIso: string;
}

// Current UI hints only. Never an authority source or a carrier for project data.
export const HENRY_ACTIVITY = {
  preparing: "Hammer is preparing the recording for editing. It may need to load the recording and align the transcript. I can’t estimate the remaining time.",
  transcribing: "Hammer is preparing the transcript so edits can follow the recording. Keep the editor open while this runs.",
  prepared: "Hammer reports that preparation is complete. Review playback before adjusting cuts.",
  rendering: "Hammer is rendering the final audio for release. Wait for its render result before handing off to Quench.",
  renderFailed: "Release preparation needs attention. Check the error in Hammer and verify the saved revision before trying again.",
  prepFailed: "Hammer couldn’t prepare the recording. Check the preparation message and the selected take before retrying.",
  recovery: "Hammer reports a recovery or editing conflict. Keep this tab open and review the recovery options before replacing any work.",
  saving: "Hammer is saving your edits. Wait for the save indicator before leaving.",
  saved: "Hammer reports the edit is saved.",
  saveFailed: "Hammer couldn’t save. Keep this tab open, check your connection and review the save error before retrying.",
  checking: "Anvil is checking the script handoff. Wait for confirmation before starting a take.",
  handoffFailed: "Anvil couldn’t validate this handoff. Check the approved script in Hearth and open Recording from there.",
  package: "Quench is preparing the manual publishing package. This does not publish the episode.",
  blocked: "Quench reports that the release needs attention. Review the missing items for the selected destination.",
  publishing: "Quench is establishing the publication request. Check its status before submitting again.",
  releaseError: "Quench reports a problem. Check the destination and existing publication status before retrying.",
  owner: "This workspace lists you as owner.",
  admin: "This workspace lists you as an administrator.",
  editor: "This workspace lists you as an editor.",
  viewer: "This workspace lists you as a viewer.",
} as const;

export type HenryActivity = keyof typeof HENRY_ACTIVITY;
type Scope = { workspaceId?: string | null; workpieceId?: string | null };
const probe = "forge:henry:activity";
export function offerHenryActivity(scope: Scope, ...facts: (HenryActivity | false | null | undefined)[]) {
  function report(event: Event) {
    const detail = (event as CustomEvent).detail;
    if (scope.workspaceId && scope.workspaceId === detail?.workspaceId &&
        (scope.workpieceId ?? null) === detail.workpieceId && Array.isArray(detail.facts)) {
      detail.facts.push(...facts.filter(Boolean));
    }
  }
  window.addEventListener(probe, report);
  return () => window.removeEventListener(probe, report);
}

export function readHenryActivity(scope: Scope): HenryActivity[] {
  const facts: unknown[] = [];
  if (typeof window !== "undefined" && scope.workspaceId) {
    window.dispatchEvent(new CustomEvent(probe, { detail: {
      workspaceId: scope.workspaceId, workpieceId: scope.workpieceId ?? null, facts,
    } }));
  }
  return facts.filter((x): x is HenryActivity =>
    typeof x === "string" && Object.prototype.hasOwnProperty.call(HENRY_ACTIVITY, x));
}
