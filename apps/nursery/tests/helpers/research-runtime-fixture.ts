import { createHearthResearchRuntime as createRuntime, extractUrlToResearchSource as extractSource } from '../../server/hearth/hearth-research-runtime';
export * from '../../server/hearth/hearth-research-runtime';

// Test transports are explicit: changing global fetch must not replace the
// production socket-pinned public-network implementation.
export function createHearthResearchRuntime(...args: Parameters<typeof createRuntime>) {
  const runtime = createRuntime(...args);
  return { ...runtime, run: (input: Parameters<typeof runtime.run>[0]) => runtime.run({ ...input, fetchImpl: input.fetchImpl ?? globalThis.fetch }) };
}
export function extractUrlToResearchSource(input: Parameters<typeof extractSource>[0]) {
  return extractSource({ ...input, fetchImpl: input.fetchImpl ?? globalThis.fetch });
}
