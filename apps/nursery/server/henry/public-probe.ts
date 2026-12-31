import { createHash } from "node:crypto";
import type { PublicTestResult } from "./conversation";

export const publicQuestion = "What is the difference between Hearth and Anvil, and when should I use each one?";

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
  const close = () => {
    closed = true;
    value = undefined;
    clearTimeout(timer);
  };
  const timer = setTimeout(close, 120_000);
  timer.unref();
  const expired = () => closed || performance.now() >= deadline;
  return {
    close,
    take() {
      const snapshot = expired() ? undefined : value;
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
      )
        return null;
      used = true;
      let captured = false;
      return (result: PublicTestResult) => {
        if (captured || expired()) return;
        captured = true;
        if (!safePublicCandidate(result.candidate)) return;
        value = structuredClone(result);
      };
    },
  };
}

export type PublicProbe = ReturnType<typeof armPublicProbe>;

export function safePublicCandidate(candidate: string) {
  // Even a public fixture must not expose personal data or identifiers.
  // The whole-answer confidentiality filter has already run.
  if (
    /\p{Number}|@|[^\p{L}\p{M}\p{P} ]|\b(?:customer|account|workspace|email|phone|address|token|cookie|credential|private|secret|password|key|login|session id|auth|my name|your name)\b/iu.test(
      candidate,
    )
  )
    return false;
  // Product names and UI titles occur in the public fixture. Withhold
  // identity statements or other apparent personal names entirely.
  const prose = candidate.replace(
    /\b(?:Hearth|Anvil|Forge|Hammer|Tongs|Henry|Bar-Stock|Quench|Recording from Script|Keep|Timed|Manual)\b/g,
    " ",
  );
  if (
    /\b(?:(?:i am|i['’]m)(?! (?:not sure|unsure|here to|happy to))|named|called|belongs to|my name|your name|user|creator is|owner is|personal|contact|located at|lives at)\b/iu.test(
      prose,
    ) ||
    /\p{Lu}[\p{L}-]+\s+\p{Lu}[\p{L}-]+|(?:\p{Ll}|,|:)\s+\p{Lu}[\p{L}-]+|\p{Lu}{3,}/u.test(prose)
  )
    return false;
  return true;
}
