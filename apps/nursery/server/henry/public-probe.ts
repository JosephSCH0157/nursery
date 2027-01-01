import { createHash } from "node:crypto";
import type { PublicTestResult } from "./validation-trace";

export const publicQuestion =
  "What is the difference between Hearth and Anvil, and when should I use each one?";

// An operator can supply this capability in-process to the local rehearsal
// handler. No endpoint, request field, environment switch, file or logger
// enables it. The digest binds the exact offline-reviewed provider body,
// including the public evidence, prompt, model and empty history.
type Pin = { commit: string; version: string; operation: string; bodySha256: string };
export function armPublicProbe({ commit, version, operation, bodySha256 }: Pin) {
  let used = false;
  let value: PublicTestResult | undefined;
  let closed = false;
  const deadline = performance.now() + 120_000;
  let state: "unbound" | "bound" | "captured" | "pin_mismatch" | "expired" | "read" | "empty" | "closed" =
    "unbound";
  const close = () => {
    if (!closed && state !== "read" && state !== "empty" && state !== "expired" && state !== "pin_mismatch")
      state = "closed";
    closed = true;
    value = undefined;
    clearTimeout(timer);
  };
  const timer = setTimeout(() => {
    state = "expired";
    close();
  }, 120_000);
  timer.unref();
  const expired = () => {
    if (!closed && performance.now() >= deadline) {
      state = "expired";
      close();
    }
    return closed;
  };
  return {
    close,
    // No data or detail after close. This distinguishes missed deadlines,
    // pin mismatch and a consumed read without providing a second read.
    status() {
      expired();
      return state;
    },
    take() {
      const snapshot = expired() ? undefined : value;
      if (!closed && state !== "pin_mismatch") state = snapshot ? "read" : "empty";
      close();
      return snapshot;
    },
    bind(actual: { commit: string; version: string; operation: string; body: string }) {
      if (
        used ||
        expired() ||
        actual.operation !== operation ||
        actual.commit !== commit ||
        actual.version !== version ||
        createHash("sha256").update(actual.body).digest("hex") !== bodySha256
      ) {
        if (!used && !closed) state = "pin_mismatch";
        return null;
      }
      state = "bound";
      used = true;
      let captured = false;
      return (result: PublicTestResult) => {
        if (captured || expired()) return;
        captured = true;
        // Already projected to fixed labels and structural flags. Even a
        // confidentiality rejection must leave an observable reason.
        value = structuredClone(result);
        state = "captured";
      };
    },
  };
}

export type PublicProbe = ReturnType<typeof armPublicProbe>;

// This is a separate release check for the fixed public comparison. It
// never controls diagnostic availability or ordinary customer responses.
export function publicContentIssue(candidate: string) {
  const sentences = candidate.match(/[^.!?]+[.!?]*/g) ?? [];
  for (const [i, part] of sentences.entries()) {
    const problem = (trigger: string) => ({ position: i + 1, trigger });
    const prose = part
      .replace(/\bkeep your (?:login|sign-in) details private\b/gi, " ")
      .replace(/\bI(?: am|['’]m) Henry\b/gi, " ")
      .replace(
        /\b(?:Hearth|Anvil|Forge|Hammer|Tongs|Henry|Bar-Stock|Quench|Recording from Script|Keep|Timed|Manual|ASR)\b/g,
        " ",
      );
    if (/\p{Number}{4,}|@/u.test(prose)) return problem("possible_identifier");
    if (
      /\b(?:customer|account|workspace|email|phone|address|token|cookie|credential|private|secret|password|login|session id|auth|my name|your name)\b/iu.test(
        prose,
      )
    )
      return problem("private_context");
    if (
      /\b(?:(?:i am|i['’]m)(?! (?:not sure|unsure|here to|happy to|the blacksmith))|named|belongs to|my name|your name|creator is|owner is|personal|contact|located at|lives at)\b/iu.test(
        prose,
      )
    )
      return problem("identity_statement");
    if (/\p{Lu}[\p{L}-]+\s+\p{Lu}[\p{L}-]+|\p{Lu}{3,}/u.test(prose)) return problem("possible_name");
  }
  return null;
}
