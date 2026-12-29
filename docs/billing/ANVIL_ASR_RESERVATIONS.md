# Anvil live ASR reservation review

Development candidate, 2026-12-29. No activation or deployment receipt.

## Single request

The Forge OpenAI lane sends one normalized mono PCM WAV, model
`gpt-4o-mini-transcribe`, JSON response format and an optional language hint.
There is no prompt, automatic chunking, language retry or redirect. The gateway
checks the WAV duration, rounded up, against 2,000 ms. The operating allowance
checks duration, prompt bytes, model, beneficiary and both budgets on admission
and again before submission. Use the same path in Test and Live.

The [model contract](https://developers.openai.com/api/docs/models/gpt-4o-mini-transcribe)
lists 16,000 context tokens, 2,000 maximum output tokens and USD rates per
million tokens of 3 for audio input, 1.25 for text input and 5 for output.
The [context window](https://developers.openai.com/api/docs/guides/conversation-state)
includes input and output. The [transcription endpoint](https://developers.openai.com/api/reference/resources/audio/subresources/transcriptions/methods/create/)
processes one block when chunking is omitted. It documents neither a tighter
output cap parameter nor a hard maximum audio-token rate per second for this
model. Do not use Realtime token cadence for this file endpoint.

For a single block with A audio, T text and O output tokens, reserve the maximum
of 3A + 1.25T + 5O micros subject to A + T + O ≤ 16,000 and O ≤ 2,000.
The maximum is 52,000 micros at 14,000 audio and 2,000 output. The older
58,000 estimate counted the entire context as input plus additional output.
Recheck before changing model, pricing, request shape or chunking. OpenAI
[lists retirement](https://developers.openai.com/api/docs/deprecations) on
2027-02-26. No model substitution is authorized here.

## Accounting

The two USD 1,000,000-micro caps overlap. One unresolved request reserves
52,000 against each. At most 19 such requests fit across all concurrent
sessions. The client drains one queue serially and rotates its recorder
without intentionally overlapping audio. Transcript overlap is text matching.
Deterministic operation and attempt identities and a unique submission event
prevent resubmission on replay. Each approval locks both budgets in ID order.

The server records response evidence and the canonical owner-cost valuation.
The next admission sees the rounded-up journal amount as soon as the valuation
transaction commits. The immutable original hold remains auditable. This is
usage-based settlement, distinct from a supplier invoice. An explicit final
unbilled rejection releases the hold. Unknown submissions, ambiguous failures,
missing or inconsistent usage and legacy operations retain the full hold.
Do not infer release from elapsed time, client cancellation or user-visible
failure. No customer credit RPC participates.

## Test envelope and planning

After governed installation, use an authenticated operator to create exactly
two drafts with the same 24-hour interval, development runtime, Test financial
environment, null workspace, OpenAI, the model above, USD and route
`anvil.realtime_transcription`. Use a null beneficiary on the platform budget
and the verified owner UUID on the account budget. Set each to 1,000,000 micros,
2,000 ms, zero prompt bytes and 52,000 micros per request. No automatic renewal.
Confirm neither budget has other commitments before activation.

At the default 700 ms endpoint setting the bridge targets 1,200 ms segments,
about 50 requests per continuous minute. The configurable 700–1,800 ms range
corresponds to roughly 86–33 requests per minute before skips and latency.
The stock worker quota of 30 transcodes per minute is insufficient. Use a
dedicated short-segment worker with bounded concurrency and input/output caps.

At the [published estimate](https://developers.openai.com/api/docs/pricing)
of $0.003 per audio minute, 10, 30 and 60 minutes cost approximately $0.03,
$0.09 and $0.18. With one outstanding hold, about $0.948 can be spent before
the next full reservation may fail, roughly 316 minutes at that estimate.
Short-file overhead, silence, per-request rounding and unresolved holds can
reduce this substantially. Measure actual usage and peak holds before setting
any founder beta budget. Never use these projections as enforcement limits.
