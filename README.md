# Expo Updates Inspector

Simple web UI that helps you debug a server implementing the
[expo-updates protocol](https://docs.expo.dev/technical-specs/expo-updates-1/),
whether that is EAS Update, [xprem](https://www.xprem.dev) or your own.

It makes the same request an Expo app makes when it checks for an update, then
shows you everything that came back: the manifest, the multipart parts, the
response headers, every redirect hop and every asset with its hash verified.

## Run it

```bash
npx expo-updates-inspector
```

That starts the inspector on `http://127.0.0.1:4321` and opens it in your browser.

```bash
npx expo-updates-inspector --port 3000     # pick a port
npx expo-updates-inspector --no-open       # do not open a browser
npx expo-updates-inspector --help          # all options
```

## Finding your manifest URL

**EAS Update**

```
https://u.expo.dev/{projectId}
```

Your `projectId` is in `app.json` under `extra.eas.projectId`, and the same URL is
already in your app config under `updates.url`. EAS also requires the
`expo-channel-name` header, which has its own field in the request bar. Without it
the server answers 400.

**xprem**

```
{BASE_URL}/manifest
```

Add your app id as a custom request header, otherwise the server cannot tell which
app you are asking about:

```
expo-app-id: {your app id}
```

Custom headers go in the **Advanced** panel, and they are applied last, so they
override the protocol headers.

**Anything else**

Whatever URL is in your app config under `updates.url`. The inspector sends the
headers the spec requires (`expo-platform`, `expo-runtime-version`,
`expo-protocol-version`) and shows you exactly what it sent.

## Features

**bsdiff patch debugging.** A device that cannot use a patch falls back to a full
download and says nothing about it. Your app keeps working while every user
downloads the whole bundle on every update. The inspector sends `A-IM: bsdiff` for
the launch asset, runs the same checks the native client runs before applying a
patch, measures what the patch would have saved, and reads the reason out of the
response when the server explains itself. On EAS this is a
[beta feature](https://docs.expo.dev/eas-update/bundle-diffing/) with real
caveats, and the inspector tells you when a `patch-not-found` answer came from a
CDN cache rather than from the patch pipeline.

**Code signing.** Paste your embedded certificate and the inspector sends
`expo-expect-signature`, verifies the `expo-signature` response header with
RSA-SHA256 against that certificate or against the chain in the response, and
checks the leaf certificate's Expo project information against the manifest.

**Everything else it checks**

- The manifest, the `extensions`, `directive` and `certificate_chain` parts of a
  multipart response, and the decoded `expo-manifest-filters` and
  `expo-server-defined-headers` dictionaries.
- Whether the manifest's `metadata` actually passes the filters the server sent.
- Every redirect hop, with credential headers dropped when a hop crosses origins.
- Every asset, downloaded with its EAS authorization header and its base64url
  SHA-256 compared with the manifest.
- Previews for images, fonts, video, audio, PDFs and text, plus the decoded header
  of a Hermes bytecode bundle.
- The server's error body, not just its status line.

## Why it needs a server

A browser cannot speak this protocol on its own. Custom request headers like
`expo-platform` trigger a CORS preflight that update servers do not answer,
response headers like `expo-protocol-version` are invisible cross-origin, a
browser cannot read the `Location` of a redirect, and the EAS asset CDN refuses a
preflighted `Authorization`. So the UI runs in your browser and every request is
made by the inspector's own server.

## Deploying it

The proxy fetches whatever URL it is given.

| Variable | Effect |
| --- | --- |
| `ALLOWED_UPDATE_HOSTS` | Comma-separated hostnames. When set, nothing else can be fetched. |
| `ALLOW_PRIVATE_HOSTS` | `true` allows loopback and private addresses. Off in production, on for the CLI. |
| `NEXT_PUBLIC_SITE_URL` | Canonical origin for metadata, sitemap and structured data. |

Private, loopback and link-local addresses (including cloud metadata at
`169.254.169.254`) are refused in production by default, and the check runs on
every redirect hop.

## Development

```bash
pnpm install
pnpm dev        # http://localhost:3000
pnpm test       # protocol unit tests
pnpm build:cli  # build what npx ships
```

---

Made by the [xprem](https://www.xprem.dev) team. xprem is the OSS self-hosted OTA
updates server for Expo apps. It serves the same protocol this tool inspects,
from your own infrastructure.
