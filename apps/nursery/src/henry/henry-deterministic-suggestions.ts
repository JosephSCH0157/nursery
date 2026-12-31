import type {
  HearthHenrySignal,
  HenryContext,
  HenryMode,
  HenrySuggestion,
} from "@forge/shared/henry";

type DeterministicSuggestionInput = {
  context: HenryContext;
  mode: HenryMode | null;
  hearthSignal: HearthHenrySignal | null;
};

function isExploratoryQuestion(text: string): boolean {
  return /(what do you think|does this work|am i reading this right|pressure[- ]?test|help me frame)/i.test(text);
}

export function getHenryDeterministicSuggestion(input: DeterministicSuggestionInput): HenrySuggestion | null {
  const { context, mode, hearthSignal } = input;
  if (context.surface !== "hearth") return null;
  if (!mode || !hearthSignal) return null;

  if (mode === "idle") {
    return {
      kind: "question",
      text: "Want to heat this into an outline, or keep exploring the angle first?",
    };
  }

  if (mode === "warming") {
    return {
      kind: "clarify",
      text: "Try starting the draft with your strongest line.",
    };
  }

  if (mode === "blocked") {
    return {
      kind: "anvil_readiness",
      text: "This may need clean speaker tags before Anvil can read it cleanly.",
    };
  }

  if (mode === "structuring") {
    return {
      kind: "cadence",
      text: "Try splitting long sentences into shorter read-aloud beats before recording.",
    };
  }

  if (mode === "reviewing") {
    return {
      kind: "clarify",
      text: "Ready means recordable, not perfect. Want one light pass for cadence, or keep this version?",
    };
  }

  if (mode === "recording_ready") {
    return {
      kind: "anvil_readiness",
      text: "This looks recordable. Not perfect, recordable.",
    };
  }

  return null;
}

export function buildHenryHearthChatAnswer(args: {
  question: string;
  context: HenryContext;
  mode: HenryMode | null;
  suggestion: HenrySuggestion | null;
}): string | null {
  if (args.context.surface !== "hearth") return null;
  const question = args.question.trim();
  if (!question) return null;

  if (/rewrite|reword|tighten|edit/i.test(question)) {
    return "For a rewrite, paste the section into Hearth’s rewrite tool and review the result there. I can explain the steps here.";
  }

  if (/ready|recordable|send.*anvil/i.test(question)) {
    return "Ready means recordable, not perfect. Try one read-through to spot awkward pauses.";
  }

  if (isExploratoryQuestion(question)) {
    return "What is the one claim you want the listener to remember at the end?";
  }

  return null;
}
