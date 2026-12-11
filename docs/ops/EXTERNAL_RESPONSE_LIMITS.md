# External response limits

Status: Source contract; not evidence of production activation.

B-roll and reference retrieval share a decoded-byte reader. Each read rejects
before retaining bytes beyond its route cap, including absent/false length and
compressed expansion. Content-Length is an early rejection optimization. The
reader uses the route's existing whole-hop signal plus a finite body deadline.
Redirect and error responses are cancelled; oversize, abort, timeout and errors
cancel the body. The pinned native transport tears down decoder, source and
request together on cancellation, with bounded byte-based stream queues.

Existing caps remain: B-roll 250MiB, HTML 5MiB, PDF25MiB, structured CSV2MiB,
optional chart script4MiB. CSV/script limits apply during their own retrieval,
even if MIME/filename suggests a larger PDF limit. Valid inputs retain existing
provenance and media handling.

Active readers use at most eight slots and a shared 512MiB allocation budget,
including fixed-size64KiB blocks and the final contiguous copy. Blocks bound
object count for tiny producer chunks. Abort cancellation has one listener per
reader; it does not retain one pending promise reaction per chunk. Cleanup does
not await an arbitrary injected cancellation promise. These limits cover live
reader-owned allocations, not completed payloads retained by caller pipelines.
Native-process/pipeline admission is item8; PDF parsing expansion is item9.

Checks: external-response-limits.test.mts, external-response-baseline.test.mts,
external-media-network.test.mts, the nearby Tongs media/reference tests and
`node --expose-gc --test packages/tongs/tests/response-reader-memory.test.mjs`.
The memory regression exercises200,000 one-byte chunks with forced GC at EOF;
it is a regression threshold, not an exact process RSS guarantee.

No migration, hosted writes, supplier expenditure or financial authority change.
Keep production builds stopped and all release/financial holds intact under
[AGENTS.md](../../AGENTS.md#production-deployment-policy-canonical).
