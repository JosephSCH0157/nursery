# forge-ffmpeg

Before building the production target, run `node apps/nursery/scripts/build-hammer-worker.mjs` from the repository root with the locked workspace dependencies installed. This creates the required ignored worker bundle from the same Hammer plans and renderer used for local previews. Rebuild after source changes. Production COPY fails if the bundle is absent. The certification stage remains independent.

Hammer uses GET and POST /render/studio-rack with the rotating Netlify service credential. Only the application gateway authenticates the user, reads canonical Tongs media and commits output. The Linux process receives a length-prefixed plan plus bytes, never the user's credentials. An unavailable engine or rejected receipt cannot authorize registration. The standard worker input cap, function payload, memory and request timeout limits apply. A local test does not establish deployed capacity.


This service is a narrow FFmpeg runtime seam for deterministic media transformations used by Forge.

## Native input and network isolation

The supported command runtime is exactly FFmpeg/ffprobe **6.1.6**, the maintained
patch release of the declared 6.1 family. The image builds the official source
archive after SHA-256 and upstream release-key signature verification using
`runtime-contract.json`. It installs neither Debian's 5.1 command package nor an
unverified third-party binary. Both native executable versions and the Hammer/Tongs
declarations are permanent certification checks. Build configuration, source
commitments and GPL notice are retained under `/usr/share/doc/forge-ffmpeg`.
Previously accepted effect plans declaring an older runtime remain immutable and
must be deliberately reaccepted for the new runtime; stale authority fails closed.

All native work requires the Linux image's compiled `forge-media-sandbox` launcher.
It installs `no_new_privs` and an inherited seccomp filter before executing fixed
FFmpeg, ffprobe or Python executables. Socket operations, io_uring and descriptor
stealing are denied, including in Python/OpenCV/FFmpeg descendants. The HTTP server
retains its listener; native children receive no service/provider credentials.
Missing/unsupported sandbox support returns 503 without an unsandboxed fallback.
Windows/macOS development must use the Linux Docker image for native work.

Binary signatures select self-contained media containers. Filename/MIME hints do
not select formats or paths. Native inputs explicitly allow only `file,pipe` and
the selected demuxer, with MOV external references disabled. Playlists, manifests,
concat scripts and unknown bodies return 415. Background replacement images are
binary PNG/JPEG/WebP and canonical background audio remains WAV. The canonical
probe remains video-only; it requires complete duration/dimension metadata.

Native command deadlines are unchanged; stdout/stderr are bounded. Route admission
and temporary inputs remain held until the process group and pipes close.
Build and test without network access or extra capabilities in the test container:

```powershell
docker info
docker build --target certification -t forge-ffmpeg-cert:local forge-ffmpeg
docker run --rm --network none --cap-drop ALL --security-opt no-new-privileges --memory 1g --pids-limit 256 --entrypoint sh forge-ffmpeg-cert:local -c 'npm test && npm run test:native'
```

The image test exercises real MP4/WebM probe/transcode/poster work and successful
MediaPipe/OpenCV rendering with a WAV master/replacement image, plus inert input
rejections, inherited network denial and bounded native cleanup. It does not
perform SSRF reproduction or contact a private endpoint. The service is not
deployed by these commands. Fly kernel/runtime support and the released image must
be verified during a separately authorized rollout; source tests are not production
remediation evidence.

Mechanism references: [Linux seccomp filter inheritance](https://kernel.org/doc/html/latest/userspace-api/seccomp_filter.html),
[FFmpeg MOV external-reference options](https://www.ffmpeg.org/ffmpeg-formats.html#mov_002fmp4_002f3gp).

## Routes

### `GET /health`

Liveness check.

Response:

```json
{
  "ok": true,
  "service": "forge-ffmpeg"
}
```

This is the only unauthenticated endpoint. It performs no media work and does not expose route or limit configuration.

## Service authentication

Every compute endpoint requires `Authorization: Bearer <service-token>`. Tokens are distinct per caller and must be at least 32 characters:

- `FORGE_FFMPEG_NETLIFY_SERVICE_TOKEN_CURRENT` / `_NEXT`
- `FORGE_FFMPEG_SUPABASE_SERVICE_TOKEN_CURRENT` / `_NEXT`
- `FORGE_FFMPEG_WORKER_SERVICE_TOKEN_CURRENT` / `_NEXT`

The service accepts current and next tokens during rotation and derives the caller identity from the matched token. It does not trust a caller-supplied identity header. Missing or duplicate token configuration fails closed.

For the first containment rollout, create three unrelated high-entropy tokens, deploy the matching caller headers first while the old Fly service still ignores them, then configure and deploy the protected Fly service. Verify each caller before removing the unauthenticated revision. For later rotation, add each replacement as `_NEXT`, deploy and verify callers with the replacement value, then promote it to `_CURRENT` and remove the old token.

### `GET /ffmpeg/version`

Proves the runtime can invoke `ffmpeg`.

Requires service authentication.

Response:

```json
{
  "ok": true,
  "service": "forge-ffmpeg",
  "ffmpeg": {
    "first_line": "ffmpeg version ...",
    "lines": ["ffmpeg version ..."]
  }
}
```

Failure response:

```json
{
  "ok": false,
  "error": {
    "message": "spawn EPERM",
    "stderr": null
  }
}
```

### `POST /transcode/wav`

Runs one deterministic audio transform:

- request body: raw binary media file
- response body: `audio/wav`
- output format: mono `48000 Hz` PCM WAV

Optional request headers:

- `Content-Type`: source MIME type when known
- `x-file-name`: informational only; ignored for input format and filesystem paths

Required request header:

- `Authorization`: caller-specific service bearer token

Success response:

- status: `200`
- content-type: `audio/wav`
- headers:
  - `x-forge-request-id`
  - `x-forge-output-format: wav`
  - `x-forge-output-sample-rate: 48000`
  - `x-forge-output-channels: 1`

Failure response:

```json
{
  "ok": false,
  "error": {
    "message": "POST /transcode/wav requires a non-empty binary body.",
    "stderr": null
  }
}
```

## Guardrails

- per-route request, output, duration, concurrency, and requests-per-minute limits are enforced before the expensive route handler runs
- transcode and probe request size defaults to `64 MiB`
- background-effect request size defaults to `64 MiB`
- transcode and probe input duration defaults to `4 hours`; background-effect input defaults to `2 hours`
- ffmpeg timeout defaults to `120000 ms`
- Nursery client retries one transient failure by default for `408`, `429`, `502`, `503`, and `504`
- empty request bodies return `400`
- oversized request bodies return `413`
- ffmpeg failures return JSON with a message and captured `stderr` when available
- structured request logs include caller identity, request ID, route, status, byte counts, and elapsed time; tokens are never logged

## Local Run

The server's liveness/auth/input-admission paths can run directly in Node. Native
processing requires the compiled Linux image described above; direct host runs
without it fail closed. Do not add an environment switch to bypass the launcher.

```powershell
cd forge-ffmpeg
node server.mjs
```

Service listens on port `8080` by default.
## Final background-effect render

`POST /render/background-effect` accepts a bounded JSON body containing `source_base64`, an immutable `plan`, and optional `audio_master_base64` / `replacement_asset_base64`. The plan must carry the pinned fail-closed segmentation authority. The response is the rendered MP4; `x-forge-render-evidence` contains base64url-encoded deterministic evidence. The service never downloads models during a render and deletes request scratch data before responding.

This route requires the worker service token.
