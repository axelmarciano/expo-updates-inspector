import { base64UrlSha256, fetchFollowingRedirects, headersToObject } from './fetch';
import { hexDump, isHermesBytecode, parseHermesHeader, type HermesHeader } from './hermes';
import { evaluatePatchResponse, type PatchProbe } from './patch';
import { buildAssetRequestHeaders, type AssetRequestConfig } from './request';
import type { AssetInspectionResult, ExpoAsset } from './types';

/** Above this size an asset is described but not sent back inline. */
const MAX_INLINE_BYTES = 12 * 1024 * 1024;
/** Text previews are capped so a multi-megabyte bundle stays renderable. */
const MAX_TEXT_CHARS = 1_000_000;

/** What the content type says an asset is; Hermes bytecode is sniffed separately. */
export type AssetKind = 'image' | 'font' | 'video' | 'audio' | 'pdf' | 'text' | 'binary';

export type AssetPreview =
  | { kind: 'image' | 'font' | 'video' | 'audio' | 'pdf'; dataUrl: string }
  | { kind: 'text'; text: string; truncated: boolean; lineCount: number }
  | { kind: 'hermes'; header: HermesHeader | null; hexDump: string }
  | { kind: 'binary'; reason: string; hexDump: string };

export type AssetInspection = AssetInspectionResult & {
  preview: AssetPreview | null;
  /** Result of the `A-IM: bsdiff` probe, when one was requested. */
  patch: PatchProbe | null;
};

const TEXT_CONTENT_TYPES = [
  'application/javascript',
  'text/javascript',
  'application/json',
  'application/expo+json',
  'image/svg+xml',
];

/** Classify an asset from its content type, falling back to the file extension. */
export function classifyAsset(contentType: string | null, fileExtension?: string): AssetKind {
  const type = (contentType ?? '').split(';')[0].trim().toLowerCase();

  if (type.startsWith('image/') && type !== 'image/svg+xml') return 'image';
  if (type.startsWith('font/') || type === 'application/font-woff' || type === 'application/x-font-ttf')
    return 'font';
  if (type.startsWith('video/')) return 'video';
  if (type.startsWith('audio/')) return 'audio';
  if (type === 'application/pdf') return 'pdf';
  if (type.startsWith('text/') || TEXT_CONTENT_TYPES.includes(type)) return 'text';

  // EAS omits the content type on some CDN responses; the manifest extension still tells us.
  const extension = (fileExtension ?? '').toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.bmp', '.ico'].includes(extension)) return 'image';
  if (['.ttf', '.otf', '.woff', '.woff2'].includes(extension)) return 'font';
  if (['.mp4', '.mov', '.webm'].includes(extension)) return 'video';
  if (['.mp3', '.wav', '.aac', '.m4a'].includes(extension)) return 'audio';
  if (['.js', '.hbc', '.json', '.txt', '.svg', '.map'].includes(extension)) return 'text';

  return 'binary';
}

function buildPreview(
  body: Buffer,
  contentType: string | null,
  asset: Pick<ExpoAsset, 'contentType' | 'fileExtension'>
): AssetPreview {
  // A Hermes launch asset is advertised as application/javascript, so sniff first.
  if (isHermesBytecode(body)) {
    return { kind: 'hermes', header: parseHermesHeader(body), hexDump: hexDump(body) };
  }

  const kind = classifyAsset(contentType ?? asset.contentType, asset.fileExtension);

  if (kind === 'text') {
    const text = body.toString('utf8');
    const truncated = text.length > MAX_TEXT_CHARS;
    const shown = truncated ? text.slice(0, MAX_TEXT_CHARS) : text;
    return {
      kind: 'text',
      text: shown,
      truncated,
      lineCount: shown.split('\n').length,
    };
  }

  if (kind === 'binary') {
    return {
      kind: 'binary',
      reason: `No preview for content-type "${contentType ?? 'unknown'}"`,
      hexDump: hexDump(body),
    };
  }

  if (body.length > MAX_INLINE_BYTES) {
    return {
      kind: 'binary',
      reason: `Asset is larger than ${MAX_INLINE_BYTES / 1024 / 1024} MB`,
      hexDump: hexDump(body),
    };
  }

  const mediaType = (contentType ?? asset.contentType ?? 'application/octet-stream').split(';')[0].trim();
  return { kind, dataUrl: `data:${mediaType};base64,${body.toString('base64')}` };
}

/**
 * Download one asset the way expo-updates would, verify its hash, and build a preview.
 * Mirrors `FileDownloader.downloadAssetAndVerifyHashAndWriteToPath`, minus the bsdiff
 * patch path: the inspector always requests the full asset.
 */
/** One request with `A-IM: bsdiff`, evaluated against the native client's rules. */
async function requestPatch(asset: ExpoAsset, config: AssetRequestConfig): Promise<PatchProbe> {
  const headers = buildAssetRequestHeaders({ ...config, requestPatch: true });
  const { response, redirects } = await fetchFollowingRedirects({ url: asset.url, headers });
  const body = Buffer.from(await response.arrayBuffer());

  return evaluatePatchResponse({
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
    patchBytes: body.length,
    fullBytes: null,
    expectedBaseUpdateId: config.currentUpdateId ?? null,
    redirects,
    headerRecord: headersToObject(response.headers),
    requestHeaders: headers,
  });
}

export async function inspectAsset({
  asset,
  config,
  includePreview = true,
  probePatch = false,
}: {
  asset: ExpoAsset;
  config: AssetRequestConfig;
  includePreview?: boolean;
  /** Ask for a bsdiff patch first, then download the full asset to compare. */
  probePatch?: boolean;
}): Promise<AssetInspection> {
  const requestHeaders = buildAssetRequestHeaders({ ...config, requestPatch: false });

  const base: AssetInspection = {
    key: asset.key,
    url: asset.url,
    request: { headers: requestHeaders },
    redirects: [],
    response: {
      status: 0,
      statusText: '',
      headers: {},
      contentType: null,
      contentEncoding: null,
      byteLength: 0,
      durationMs: 0,
    },
    hash: { expected: asset.hash ?? null, actual: '', matches: null },
    error: null,
    preview: null,
    patch: null,
  };

  try {
    // Probe first: the full download that follows gives the size to compare against.
    const probe = probePatch ? await requestPatch(asset, config) : null;

    const { response, redirects, durationMs } = await fetchFollowingRedirects({
      url: asset.url,
      headers: requestHeaders,
    });
    const body = Buffer.from(await response.arrayBuffer());

    base.redirects = redirects;
    base.response = {
      status: response.status,
      statusText: response.statusText,
      headers: headersToObject(response.headers),
      contentType: response.headers.get('content-type'),
      // fetch transparently decodes gzip/br, so this reports what the server sent.
      contentEncoding: response.headers.get('content-encoding'),
      byteLength: body.length,
      durationMs,
    };

    if (!response.ok) {
      base.error = `Asset download request not successful: HTTP ${response.status} ${response.statusText}`;
      const text = body.toString('utf8').slice(0, 4000);
      base.preview = { kind: 'text', text, truncated: false, lineCount: text.split('\n').length };
      return base;
    }

    const actual = base64UrlSha256(body);
    base.hash = {
      expected: asset.hash ?? null,
      actual,
      matches: asset.hash ? asset.hash === actual : null,
    };

    if (includePreview) {
      base.preview = buildPreview(body, base.response.contentType, asset);
    }

    if (probe) {
      base.patch = { ...probe, fullBytes: body.length, saving: 1 - probe.patchBytes / body.length };
    }
  } catch (error) {
    base.error = (error as Error).message;
  }

  return base;
}
