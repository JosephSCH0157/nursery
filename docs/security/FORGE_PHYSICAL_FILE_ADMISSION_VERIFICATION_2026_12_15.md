# Forge development physical-file admission

Date: 2026-12-15 UTC. Source baseline:
`5b8bd4535a027cf81db40d13505e39d127124bb0`.

## Authorized correction

The existing reviewed Windows file-handle boundary now also governs local
source bytes for transcript prep, audio polish and Studio Rack rendering, and
the fixed Anvil development asset roots. Browser request paths cannot grant
filesystem authority. Media uses the explicit startup allowlist; assets use
their two fixed roots and a separate fixed public-asset type policy.

Native metadata enforces the existing 256MiB media cap before content reads.
Complete buffered reads are returned only after actual helper closure and exact
size/range-header agreement. Failure clears partial buffers. Root identity,
same-handle content reads, reparse/hardlink denial and directory locks remain
in force. Absolute paths, file URLs and mapped URL-failure fallback use the same
reader. Denial cannot downgrade to a pathname read or canonical fallback.

Optional local output mirrors are suppressed because source admission grants
no output-write authority. Canonical Tongs commits and playback are preserved.
Studio Rack cannot report a processed output path without canonical authority
and an acknowledged commit. Existing authentication, provider admission,
financial and lifecycle gates remain in place.

Anvil namespace errors terminate inside its middleware. Both fixed roots use
native admission, including public-mirror fallback. A failed startup approval
stays failed; later directory creation or replacement is never autoapproved.
Vite retains its default denies and additionally denies alternate filesystem
addresses into the same asset roots, including Windows trailing-dot/space
aliases. Nested percent encodings and malformed Anvil spellings cannot fall
through to another static/pathname server.

These are persistent request/configuration controls, with no retention expiry
or temporary exception. Current listener absence is not their proof. A future
confidential operation must verify actual loaded code/configuration and retain
these exact controls throughout custody; a stale or mismatched Forge process
requires HOLD. This does not reopen the previously accepted same-account,
privileged-host, sync or backup residual terms.

## Actual disposable verification

Final four-surface proof:

- `artifacts/tmp/forge-physical-file-admission-proof-5d4ad430-da8b-4b97-9782-45f85b4e03bd.json`
- SHA256 `9d0792e6fcb34702b76f91601be2581380ce6b36af2eff4f21e1837ee54192d8`.
- 36 native/HTTP/Vite subcases passed; zero failures. Actual source and test
  hashes remained unchanged across the run.
- Authentication and AssemblyAI canonical-source restrictions reject before
  local reading. All three routes admit allowed media and deny unsafe roots,
  protected components, traversal, junctions, hardlinks and fallback aliases
  without downstream provider/canonical-write effects on denied cases.
- A one-byte read cap returns 413, a request above the existing global cap
  returns 400, and an exact 96,044-byte cap returns every expected byte.
- Actual POST race: 219 junction swaps, 11 lock denials, six requests and zero
  outside bytes admitted. New/replaced fake protected generations stay denied.
- An owned actual Vite server rejects eight alternate URLs; 24 component-alias
  matcher assertions pass. Allowed public HTML/JS/manifest/media serving,
  mirrored assets and seeking work. Output-junction targets remain unchanged.
- Owned servers and guards closed; the exclusive generated fixture was removed.

Fresh recording regression on the same runtime bytes:

- `artifacts/tmp/hammer-dev-media-security-proof-3e8865e0-436e-41f3-ab64-55de6f136e21.json`
- SHA256 `10ea55230e32a822fcb32990f39e8508ca7cb3c1e513e26c95b22fbbc1ee2673`.
- 28 native cases passed; zero failures; one actual file-symlink case unavailable
  because Windows denied its creation (`EPERM`). It is not counted as passed.
  Generic reparse rejection is independently source-reviewed; actual junctions
  and hardlinks are exercised. Browser WebM decoding, playback and seeking pass.

Both existing audio/render suites passed with real Windows admission. Original
format/channel, waveform, segmentation, DSP and loudness assertions remain.
Render assertions inspect captured acknowledged canonical bytes, with additional
missing-authority/rejected-ack failed/null-output checks. All seven transcript
policy/preflight cases pass without weakening financial or authentication
assertions. Algorithm fixtures on unsupported platforms remain explicitly
separate from native Windows boundary certification.

Type checks for Nursery app/config/scripts, full Nursery lint, production Vite
build (1,198 modules), workspace contract preflight and Hearth bundle budget
passed. Lint retains four existing hook warnings in Quench/TongsBranding. Build
retains existing dynamic/static-import and chunk-size warnings. No rules or
assertions were suppressed, caps raised or inspection deadlines extended.

Earlier generated proof records remain retained: an initial test expected a
native call for a traversal rejected earlier by normalization; another fixture
attacker could not immediately restore a directory while a correct no-delete
handle lock was active. The latter fixture now uses bounded restoration retries
for its exact owned directory, without retrying HTTP/provider requests or any
inspection. Those failed test records are not promoted to passes.

## Review and inspection boundary

The accompanying independent review JSON binds exact source/test/proof hashes
and the observed limitations. The final main commit and post-commit checkout
verification are bound in the external replacement owner-decision bundle to
avoid self-referential commit hashes. Original 330d… runtime package, source
closure and issuance procedure remain unchanged; the new serving supplement
does not replace canonical `approvedPackageSha256` or expand its 53 programs.

The finite configured-serving defect is closed for these reviewed bytes and
configuration. Inspection 04 still requires fresh explicit owner approval and
actual dispatch-time safety observations. Operation ID/window remain unissued.
No acquisition access, decryption, historical restoration, inspection dispatch,
hosted migration, spending or deployment occurred. Existing evidence, slots,
late-review deficiencies and Joe's Anvil physical acceptance remain preserved.
No historical/full-tail or integrated-release certification PASS is declared.
