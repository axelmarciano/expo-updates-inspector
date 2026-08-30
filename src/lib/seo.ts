/**
 * Canonical origin. Set `NEXT_PUBLIC_SITE_URL` at deploy time: metadata,
 * the sitemap and the JSON-LD all resolve against it, and a wrong value is
 * worse than none.
 */
export const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');

export const siteName = 'Expo Updates Inspector';

export const tagline =
  'Fetch and debug the manifest and assets served by an expo-updates server.';

export const description =
  'A free web tool that fetches the manifest and assets served by an expo-updates server, ' +
  'so you can troubleshoot your OTA updates. Inspects the multipart response, redirect chains, ' +
  'EAS asset authorization, code signing and asset hashes for Expo and EAS Update.';

export const xpremUrl = 'https://www.xprem.dev';

/** Doubles as page content and as FAQPage structured data, so the two agree. */
export const faq = [
  {
    question: 'What does this tool do?',
    answer:
      'It performs the same request an Expo app makes when it checks for an update, then shows you ' +
      'everything the server sent back: the manifest, the multipart parts, the response headers, the ' +
      'redirect chain and every asset with its hash verified.',
  },
  {
    question: 'Why can a browser not call an update server directly?',
    answer:
      'The protocol requires custom request headers such as expo-platform and expo-runtime-version, ' +
      'which trigger a CORS preflight that update servers do not answer. Response headers like ' +
      'expo-protocol-version and expo-manifest-filters are also invisible cross-origin, and a browser ' +
      'cannot read the Location header of a redirect. This tool makes the request server-side instead.',
  },
  {
    question: 'Why does EAS Update answer 400 or 404?',
    answer:
      'EAS requires the expo-runtime-version, expo-channel-name and expo-platform headers. A 400 means ' +
      'one is missing and a 404 usually means the channel or the runtime version does not exist for that ' +
      'project. The response body names the exact problem, and this tool shows it.',
  },
  {
    question: 'Why is the JavaScript bundle unreadable?',
    answer:
      'On a Hermes build the launch asset is compiled bytecode served as application/javascript, not ' +
      'JavaScript source. The tool detects it by its magic number and decodes the bytecode header: ' +
      'version, source hash, function and string counts.',
  },
  {
    question: 'Does it verify code signing?',
    answer:
      'Yes. It sends expo-expect-signature, verifies the expo-signature response header with RSA-SHA256 ' +
      'against your embedded certificate or the certificate chain in the response, and checks the leaf ' +
      "certificate's Expo project information against the manifest.",
  },
  {
    question: 'Is anything stored?',
    answer:
      'Requests are proxied and not persisted on the server. Your request history stays in your own ' +
      "browser's local storage.",
  },
];

/** The checks the inspector runs, shown on the page and worth indexing. */
export const capabilities = [
  {
    title: 'Manifest and multipart response',
    body: 'Parses the manifest, extensions, directive and certificate_chain parts of a multipart/mixed response, plus single-part JSON responses.',
  },
  {
    title: 'Redirect chains',
    body: 'Follows 3xx hops one at a time and reports each status and Location, dropping credential headers when a hop crosses origins.',
  },
  {
    title: 'EAS asset authorization',
    body: 'Replays the per-asset authorization headers from the extensions part, so protected assets on the EAS CDN download the way a device downloads them.',
  },
  {
    title: 'Asset hash verification',
    body: 'Recomputes the base64url SHA-256 of every asset and compares it with the hash in the manifest.',
  },
  {
    title: 'Code signing',
    body: 'Verifies the expo-signature header with RSA-SHA256 and validates the X.509 chain, including the Expo project information extension.',
  },
  {
    title: 'Asset previews',
    body: 'Renders images, fonts, video, audio, PDFs and text, and decodes the header of a Hermes bytecode bundle.',
  },
];
