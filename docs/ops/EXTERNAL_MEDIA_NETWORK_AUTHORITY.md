# External media network authority

Status: Source operating contract; not evidence of deployed remediation.

B-roll and reference URL retrieval use a native, public-only HTTPS transport by
default, including reference pages, nested scripts/structured data and both
workpiece evidence-inspection paths. Per-route redirect loops remain in charge:
each next URL must pass URL validation and the same transport again. Plain
application fetch is not the production default or an explicit evidence caller.
Trusted code may inject inert transport in tests; request payloads cannot select it.

URL checks reject credentials, nonstandard ports, local hostnames and unsafe
literal addresses. Destination DNS resolves once per connection; every answer
must be public with a coherent address family. The socket uses the validated
address through a fixed lookup callback, with no shared agent or proxy. Its
actual peer must match that pin. Native TLS verification remains enabled and
checks the original hostname, not the chosen address. Destination literals in
mapped/transition/reserved ranges are denied. Public IPv4-mapped socket peers
and equivalent native IPv6 spellings normalize only for peer comparison.

The address/URL/resolution primitives are shared with Hearth's research fetcher.
Hearth retains its existing HTTP/HTTPS, body-size and timeout behavior. Compressed
2001::/23 address handling is conservatively corrected in the shared classifier.
The address policy is conservative; it does not promise reachability of every
Internet-routable special-purpose address.

Existing media/reference route byte thresholds, per-hop timeouts, redirect counts
and content/provenance processing remain in place. DNS resolution now occurs
inside the connection timeout. The standalone compatibility URL assertion is a
preflight utility, never a substitute for the pinned transport. Item 7 streaming
byte-limit/cancellation hardening and item 8 native probing admission remain
separate. No financial admission or supplier execution rules change.

Focused checks:

- `pnpm --filter nursery exec tsx --test tests/external-media-network.test.mts tests/external-media-baseline.test.mts`
- `pnpm --filter @forge/tongs build`
- `node --test packages/tongs/tests/broll-acquisition.test.mjs packages/tongs/tests/reference-source-ingestion.test.mjs packages/tongs/tests/reference-source-evidence.test.mjs packages/tongs/tests/reference-clip-acquisition.test.mjs`
- `pnpm --filter nursery typecheck` and `pnpm build`

Fixtures use inert transport/resolvers and a loopback-only native peer-rejection
server. They do not connect to private third-party services, execute suppliers,
or prove production exploitation. Existing Hearth attachment/funding test failure
is recorded separately in item 6 verification evidence and reproduced on baseline.

Address-policy references: [IANA IPv4 registry](https://www.iana.org/assignments/iana-ipv4-special-registry/),
[IANA IPv6 registry](https://www.iana.org/assignments/iana-ipv6-special-registry/).

No database migration is required. Source integration does not authorize release.
Keep automatic production builds stopped and production/financial holds intact;
follow [AGENTS.md](../../AGENTS.md#production-deployment-policy-canonical).
