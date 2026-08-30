# Expo Updates Inspector

A web tool that fetches the manifest and assets served by an expo-updates server,
so you can troubleshoot your OTA updates.

It reimplements the client half of the
[Expo Updates v1 protocol](https://docs.expo.dev/technical-specs/expo-updates-1/),
following the native `expo-updates` client (`FileDownloader`, `CodeSigningConfiguration`,
`CertificateChain`) rather than guessing at it.

## Why the requests run server-side

A browser cannot speak this protocol on its own:

| What the protocol needs | What the browser does |
| --- | --- |
| Send `expo-platform`, `expo-runtime-version`, `expo-expect-signature` | Triggers a CORS preflight that update servers do not answer |
| Read `expo-protocol-version`, `expo-manifest-filters`, `expo-server-defined-headers`, `expo-signature` | Hidden unless the server sets `Access-Control-Expose-Headers` |
| Inspect each hop of a redirect chain | `fetch(redirect: 'manual')` returns an opaque response with no `Location` |
| Send `Authorization: EAS-HMAC-SHA256 …` to the asset CDN | Preflighted, and refused |

So the UI is a browser app, but every request is made by a Next.js route handler
(`/api/manifest`, `/api/asset`) that returns the raw headers, the redirect chain
and the decoded multipart body.

## What it shows

- **Manifest**: the parsed body, the decoded `expo-manifest-filters` and
  `expo-server-defined-headers` SFV dictionaries, and whether the manifest's
  `metadata` passes those filters.
- **Multipart parts**: `manifest`, `extensions`, `directive` and `certificate_chain`,
  with their own headers and sizes. A zero-part body is reported as the no-op the
  spec defines, not as a parse error.
- **Directives**: `noUpdateAvailable` and `rollBackToEmbedded`, ignored in v0
  compatibility mode the way the native client ignores them.
- **Redirects**: every hop, its status and its `Location`. Credential headers are
  dropped when a hop crosses origins, as okhttp and browsers do.
- **Assets**: every asset downloaded with its `assetRequestHeaders` from the
  extensions part, its SHA-256 verified against the manifest, and a preview.
  Images, fonts, video, audio, PDFs and text all render; a Hermes launch asset is
  detected by its magic number and its bytecode header is decoded.
- **bsdiff patches**: optionally sends `A-IM: bsdiff` for the launch asset and
  runs the checks the native client runs before applying a patch (`im: bsdiff` or
  a 226, a present `expo-base-update-id`, and a base matching the running update),
  then reports what the patch would have saved. A device that fails any of these
  falls back to a full download silently, so a server producing unusable patches
  looks healthy while every device keeps downloading the whole bundle. The patch
  is measured, not applied: that would need the base bundle, which lives on the device.
- **Code signing**: `expo-expect-signature` is sent, the `expo-signature` response
  header is verified with RSA-SHA256 against the embedded certificate or the
  response's certificate chain, and the leaf's `expoProjectInformation` extension
  is checked against the manifest.
- **Server errors**: the response body, not just the status line. Update servers
  explain the refusal there.

## Running it

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm test       # protocol unit tests
pnpm build
```

## Deploying it

The API routes fetch whatever URL they are given, which is the point of the proxy
and also what makes a public instance worth locking down.

| Variable | Effect |
| --- | --- |
| `ALLOWED_UPDATE_HOSTS` | Comma-separated hostnames. When set, nothing else can be fetched. |
| `ALLOW_PRIVATE_HOSTS` | `true` allows loopback and private addresses. Off in production. |

Private, loopback and link-local addresses (including cloud metadata at
`169.254.169.254`) are refused in production by default, and the check runs on
every redirect hop. Development allows them, so you can inspect a server running
on your own machine.

## Layout

```
src/lib/expo-updates/     the protocol, with no React or Next.js in it
  types.ts                Manifest, Asset, Extensions, Directive
  request.ts              request headers, mirroring FileDownloader
  multipart.ts            binary-safe multipart/mixed parser
  sfv.ts                  Expo SFV dictionaries and the signature header
  codesigning.ts          RSA-SHA256 verification and X.509 chain validation
  hermes.ts               Hermes bytecode detection and header decoding
  patch.ts                A-IM: bsdiff probe and the native client's accept rules
  fetch.ts                redirect-following fetch that reports every hop
  guard.ts                SSRF policy for the proxy
  inspect.ts              one manifest request, fully decoded
  asset.ts                one asset download, hashed and previewed
src/app/api/              the two route handlers
src/components/           the UI
```

---

Made by the [xprem](https://www.xprem.dev) team. xprem is the OSS self-hosted OTA
updates server for Expo apps. It serves the same protocol this tool inspects,
from your own infrastructure.
