# Hammer development recording access

Status: supported local development configuration, 2026-12-15.

The development listing and playback routes accept `local_root_abs` only as a
selector for an operator-approved startup directory. Browser workspace mappings,
`FORGE_MEDIA_ROOTS`, and Vite's general filesystem allowlist do not grant these
routes authority.

Set `FORGE_HAMMER_DEV_MEDIA_ROOTS` before starting the development server. Its
value is a JSON array of at most 16 absolute Windows directory paths, for example
`["D:\\ForgeMedia\\workspace-one"]`. Approve dedicated media directories; do not
approve source, backup, or evidence directories. No configured roots means no
local recording access. Changing this setting requires a server restart; HTTP
requests cannot add roots. A malformed setting stops startup.

A workspace media directory can contain `recordings/*` and
`hammer/prep/audio-polish/*`. Listing defaults to `recordings` when present and
otherwise lists the explicitly approved directory itself. Existing request and
response shapes remain supported. Media playback supports MP4, WebM, MOV, WAV,
MP3 and M4A, including full, bounded, open-ended and suffix byte requests.
Transcript sidecars remain listing metadata; these routes do not stream them.

These Windows development endpoints use a fixed Windows PowerShell 5.1 native
guard. Other operating systems fail closed. Canonical Tongs/cloud and browser
File System Access playback paths are unchanged. Each configured physical root
is pinned at startup by volume and file identity. Every request verifies it
again, rejects reparse points (including junctions and symlinks), hardlinked
files, protected administration components, traversal, device/UNC spellings and
alternate data streams. Directory handles block rename/delete during access;
playback reads the same validated file handle. Replacing a root requires a
deliberate server restart and approval of the replacement directory.

There is no retention timer, expired deny rule, or temporary path exception.
Denied paths stay denied while output is retained, across media creation and
replacement, and after restart with the same safe configuration. This is a
route-specific property, not certification of every development middleware,
host ACL, backup/sync service, or inspection environment. Other local processing
routes retain their own authentication and authority contracts and are outside
this recording-route fix.

Each request has a 10-second startup/header bound and 30-second output-idle
bound, with at most four concurrent helper processes. Compiler descendants stay
inside each helper's kill-on-close Windows Job, established before compilation.
Disconnect and server close
terminate owned helpers. Closure uncertainty fails closed and is reported;
unconfirmed closure is never treated as successful cleanup.

Run `pnpm --filter nursery test:hammer-dev-media-security` for generated-only
HTTP/native filesystem regression evidence. It creates and removes only its
exclusive disposable directory, never reads real inspection input/output, and
records unavailable OS link capabilities separately from passed tests.

## Processing and Anvil asset admission

The same startup media allowlist and native reader also govern local source
bytes for transcript prep, audio polish and Studio Rack rendering. Absolute
paths and file URLs must map to a configured root; conflicting root/path
declarations fail closed. A denied local read cannot fall back to a pathname
read. Existing authentication, financial admission and canonical cloud-source
contracts still apply. The native reader enforces each existing source-size
limit before reading and returns complete bytes only after clean helper closure.

Local source admission grants no output-write authority. Optional local polish
and render mirrors are suppressed; canonical Tongs output and playback remain
authoritative. A missing or failed canonical render acknowledgement cannot
advertise a processed artifact or a playable output path.

The Anvil development asset middleware has two fixed server roots:
`apps/anvil` and `apps/nursery/public/anvil`. Its separate fixed public-asset
policy supports HTML, scripts, styles, manifests, images, fonts, WASM and media;
it does not make those types available through the media processing reader.
Asset requests, including malformed/escaped Anvil namespace aliases, terminate
inside that boundary on denial. Vite retains its default filesystem denials and
additionally denies alternate filesystem addresses into the fixed Anvil roots,
including Windows trailing-dot/space aliases. It cannot serve the same asset
through a pathname fallback after native rejection.

Missing startup roots remain unapproved until an intentional restart. One
missing mirror does not disable another valid pinned root; a later-created or
replaced directory is never silently adopted. These controls have no retention
timer or evidence-specific path exception. Recheck actual loaded code and
configuration before a separately authorized confidential operation, and retain
the reviewed controls for the complete custody period.

Run `pnpm --filter nursery test:physical-file-admission` for the four-surface
generated-only native/HTTP/Vite proof. The Windows PowerShell 5.1/x64 backend
fails closed on other platforms; the fixture record states unavailable runtime
capabilities explicitly. No test certifies authentic inspection or restoration.
