# Hammer development recording boundary verification

Date: 2026-12-15 (UTC). Source baseline: `686b3d6fc0735cd7b37cf70c2582ab5d72208212`.
Scope: the development `/api/hammer/dev-recordings` and
`/api/hammer/dev-media` endpoints. This record does not authorize inspection,
restoration, hosted changes, spending, release certification or deployment.

## Defect and correction

The former endpoints accepted arbitrary caller-selected absolute roots. Their
lexical relative-path check did not constrain physical junction/symlink targets;
playback also allowed arbitrary file extensions. Vite's own filesystem denial
does not govern custom middleware that handles a request first.

The correction uses an independent, server-owned startup allowlist, empty by
default. Browser mappings and general Vite filesystem allowances cannot enlarge
it. Unknown roots are rejected before filesystem lookup. Approved roots are
pinned by native volume/file identity, then revalidated per request. The native
Windows guard rejects reparse components and multiply linked files, retains
directory handles without delete sharing, and streams from the same verified
file handle. Media-only playback retains full and ranged responses; safe
transcript-sidecar listing metadata and existing workspace/direct-directory
listing shapes remain supported. See [operator configuration](HAMMER_DEV_RECORDING_ACCESS.md).

There is no retention-period expiry or temporary exclusion exception in this
boundary. The same checks apply to every request, including after new files are
created, replaced or retained. Live generated-fixture checks and the independent
source review establish this invariant for these endpoints. They do not
establish that an already-running user server has loaded these bytes or that all
other host services and routes are excluded.

## Verification record

The independent review JSON alongside this report binds the exact implementation
and test hashes, actual native outcomes, cleanup observations and limitations.
Only exclusive generated fixtures and an owned loopback HTTP server are used.
Real protected input/output paths, acquisition records, inspection slots and
credentials are not test inputs.

Additional checks passed:

- Nursery application/configuration, scripts, publication-worker and
  brand-inspection TypeScript checks.
- Targeted lint, and complete Nursery lint: zero errors, four existing warnings
  in `Quench.tsx` and `TongsBranding.tsx` about hook dependencies.
- Production Vite build: 1,198 modules; Hearth bundle budget passed. Existing
  dynamic/static import and large-chunk warnings remain.
- Six Hammer hydration/runtime-boundary tests; nine local-media integrity,
  media-truth and launch-context results; Hammer media-runtime test file.
- Workspace contract preflight for 11 active packages; `git diff --check`.

Final Windows fixture run `5057f0fc-7d38-4e43-b8f7-1778246ae55b` completed
2026-12-15T12:01:29.574Z: 28 native cases passed, zero failed, one unavailable
file-symlink case. Its proof SHA256 is
`dd648aef38a2dd6554af2e1e386e775676b9ad77c431de01e560b1e3730b9b97`.
The outer test and portable selector case also passed (TAP: 30 pass, zero fail,
one skip). Actual Windows file-symlink creation returned `EPERM` even outside
the tool sandbox. Generic reparse rejection is independently reviewed and
actual junctions are tested, but file-symlink execution is not represented as
verified.

The native proof records real 320x180 WebM decoding, playback progress and an
exact one-second seek; bounded/open/suffix and invalid-range responses; Unicode
filename round trips; 275 real junction replacements during ten requests with
zero outside-canary bytes; hardlink denial; physical-root replacement denial;
and four denials of newly created/replaced fake protected generations while the
server remained active. Immediate pre-READY disposal took 4 ms. After a client
disconnected following 65,536 media bytes, file rename succeeded in 13 ms and a
subsequent seek returned 206. The browser, owned server and helpers closed, the
exclusive disposable fixture was removed, and all four implementation hashes
were unchanged across the run.

An initial fixture setup failure preceded any server/native dispatch. A later
native run exposed absent-Range handling returning 416 because PowerShell
converted a null string argument to empty. That failed proof is retained, not
promoted to a pass. The correction passes an explicit Range-presence boolean.
The final native run also verifies BOM-free UTF-8 metadata for Unicode filenames.

## Inspection authorization disposition

The preserved `330d3bdef73e0537c424fd1a31c33c91c198cdb8d8d29f806faa200cc0ab2297`
package is not rewritten. A new serving-boundary supplement or revised composite
inspection decision must bind the changed source/configuration, final main
revision and independent fixture proof, with fresh explicit owner approval
before any future inspection. That decision must also bind the actual serving
and retention controls for the whole execution environment. This route fix does
not certify authenticated local processing routes, static asset roots, host
ACLs, backup/sync services or future runtime state.

Inspection 04 is not dispatched; its live operation ID/window remain unissued.
Existing accepted evidence, protected slots, frozen packages and the recorded
late-review deficiency are preserved. No accepted acquisition or protected
inspection evidence is opened, moved or probed by this task. Canonical Tongs
persistence and Joe's Anvil physical acceptance are unaffected. Release remains
NO-GO under the existing owner holds.
