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
