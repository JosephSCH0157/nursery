# PDF attachment extraction limits

Status: source contract; not evidence of production activation.

Every PDF parser entry point is asynchronous and uses the same isolated Node
worker implementation. The Hearth attachment path awaits the result before
finalizing canonical parse state. Static worker source uses builtins only;
request bytes are transferred as bounded data, never evaluated as source. This
avoids runtime dependencies on bundler-generated worker file paths.

One five-second deadline includes startup, parser A, parser B, normal/raw
inflate attempts and result delivery. The API event loop terminates the worker
at expiry or request abort, including during pathological regex work. Local
admission permits two workers, with no unbounded queue, and remains occupied
until exit. Worker JavaScript heap/stack limits supplement explicit byte/work
bounds; they do not constitute an OS memory sandbox or a total RSS guarantee.

Limits: input10MiB, decoded output4MiB per stream and16MiB per document,
128 stream markers,20,000 text tokens and120,000 extracted characters.
Decoding produces16KiB chunks and checks counters before retaining each chunk.
Bytes produced by failed zlib attempts remain charged to both stream and
aggregate budgets when trying raw deflate. Resource/deadline failures never
retry with a fresh allowance or return partial text. Inputs exceeding a limit
remain available for the existing manual-text extraction workflow.

Uncompressed literal/array text, escaped/hex strings and ordinary zlib/raw
compressed documents retain support. The V1 parser remains a limited text
extractor, not OCR or a complete PDF implementation. Existing no-text failures
retain their canonical error; resource failures record a specific reason with
needs_text_extraction, null extracted_text and null text_source. No new schema
or alternate persistence path is introduced.

Regression tests reproduce the prior expansion using immutable source and the
installed fflate implementation, then cover both decoders, aggregate and token
limits, CPU deadline/event-loop responsiveness, abort/admission recovery,
ordinary controls and canonical attachment finalization without partial text.
No hosted migrations, deployments, supplier spending or financial changes.
Production release holds remain under [AGENTS.md](../../AGENTS.md#production-deployment-policy-canonical).
