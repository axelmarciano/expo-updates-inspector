import type { RedirectHop } from './types';

/**
 * A device applies a bsdiff patch against the bundle it already has on disk, and
 * falls back to a full download whenever anything about the patch response is
 * wrong. The fallback is silent, so a server that produces unusable patches looks
 * healthy while every device keeps downloading the whole bundle.
 *
 * The inspector has no base bundle to patch, so it checks the part it can: that
 * the server answers the `A-IM: bsdiff` request the way the native client
 * requires, and how much the patch would have saved.
 */

const IM_HEADER = 'im';
const BASE_UPDATE_ID_HEADER = 'expo-base-update-id';
/** RFC 3229 "IM Used", which the native client accepts in place of the `im` header. */
const IM_USED_STATUS = 226;

export type PatchCheck = {
  label: string;
  passed: boolean;
  detail: string;
};

export type PatchProbe = {
  /** The server answered with a patch rather than the full asset. */
  offered: boolean;
  /** The native client would have applied this patch instead of falling back. */
  accepted: boolean;
  status: number;
  statusText: string;
  im: string | null;
  baseUpdateId: string | null;
  expectedBaseUpdateId: string | null;
  patchBytes: number;
  fullBytes: number | null;
  /** Fraction of the full asset saved, when both sizes are known. */
  saving: number | null;
  checks: PatchCheck[];
  redirects: RedirectHop[];
  headers: Record<string, string>;
  /** Headers actually sent, so the probe can be checked rather than trusted. */
  requestHeaders: Record<string, string>;
  /** Why the full asset came back, read off the response when it says so. */
  diagnosis: string | null;
};

/** Does this response carry a patch? Mirrors `parsePatchResponseMetadata`. */
export function isPatchResponse(status: number, headers: Headers): boolean {
  return hasBsdiffIm(headers) || status === IM_USED_STATUS;
}

/**
 * When the server sends the full asset, the response usually says why. Two causes
 * account for most of it and they call for opposite fixes, so the cache status is
 * read before the origin's verdict: a CDN hit means the verdict is whatever was
 * stored earlier, not an answer to this request.
 */
function diagnose(headers: Headers): string | null {
  // Cloudflare Snippets, which EAS uses for patch delivery, name the stage they stopped at.
  const stage = headers.get('x-snippets-stage');
  const cacheStatus = headers.get('cf-cache-status') ?? headers.get('x-cache');
  const fromCache = /hit/i.test(cacheStatus ?? '');
  const age = Number.parseInt(headers.get('age') ?? '', 10);
  const vary = headers.get('vary');
  const variesOnAim = /a-im/i.test(vary ?? '');

  if (fromCache && !variesOnAim) {
    const cachedFor = Number.isFinite(age) ? ` It has been cached for ${formatAge(age)}.` : '';
    const staleVerdict = stage
      ? ` The "${stage}" verdict (x-snippets-stage) was stored with it, so it answers whenever that ` +
        'entry was created, not this request.'
      : '';
    return (
      `Served from a CDN edge cache (${cacheStatus}) whose vary header (${vary ?? 'absent'}) covers ` +
      'neither A-IM nor the update ids, so one cached object answers every request for this asset ' +
      `and the origin never sees the patch request.${cachedFor}${staleVerdict} Only a cold asset ` +
      'reaches the patch pipeline.'
    );
  }

  if (stage) {
    return (
      `The origin's patch pipeline ran and stopped at "${stage}" (x-snippets-stage). ` +
      'It has no patch for this pair of updates. EAS precomputes one only against the update that ' +
      'was newest when this one was published, and generation takes a few minutes after publishing.'
    );
  }

  if (fromCache) {
    return `Served from a CDN edge cache (${cacheStatus}) that does vary on A-IM, so this is a cached full asset.`;
  }

  return null;
}

function formatAge(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

function hasBsdiffIm(headers: Headers): boolean {
  return (headers.get(IM_HEADER) ?? '')
    .split(',')
    .some((token) => token.trim().toLowerCase() === 'bsdiff');
}

/**
 * Run the checks `validatePatchResponseMetadata` runs before applying a patch.
 * Every failure here is a case where a device would quietly download the whole
 * bundle instead.
 */
export function evaluatePatchResponse({
  status,
  statusText,
  headers,
  patchBytes,
  fullBytes,
  expectedBaseUpdateId,
  redirects,
  headerRecord,
  requestHeaders,
}: {
  status: number;
  statusText: string;
  headers: Headers;
  patchBytes: number;
  fullBytes: number | null;
  expectedBaseUpdateId: string | null;
  redirects: RedirectHop[];
  headerRecord: Record<string, string>;
  requestHeaders: Record<string, string>;
}): PatchProbe {
  const im = headers.get(IM_HEADER);
  const baseUpdateId = headers.get(BASE_UPDATE_ID_HEADER);
  const offered = isPatchResponse(status, headers);

  const checks: PatchCheck[] = [];

  checks.push({
    label: 'Patch response',
    passed: offered,
    detail: offered
      ? `${hasBsdiffIm(headers) ? `im: ${im}` : ''}${
          hasBsdiffIm(headers) && status === IM_USED_STATUS ? ', ' : ''
        }${status === IM_USED_STATUS ? `${IM_USED_STATUS} IM Used` : ''}`
      : `The server sent the full asset (HTTP ${status}, no im: bsdiff).`,
  });

  if (offered) {
    checks.push({
      label: `${BASE_UPDATE_ID_HEADER} present`,
      passed: baseUpdateId !== null,
      detail:
        baseUpdateId ?? 'Missing. The client cannot tell which bundle the patch applies to.',
    });

    const idsMatch =
      baseUpdateId !== null &&
      expectedBaseUpdateId !== null &&
      baseUpdateId.toLowerCase() === expectedBaseUpdateId.toLowerCase();

    checks.push({
      label: 'Base matches the running update',
      passed: idsMatch,
      detail: idsMatch
        ? `Patch is against ${baseUpdateId}, the update sent as expo-current-update-id.`
        : `Patch is against ${baseUpdateId ?? 'an unnamed update'}, but the request declared ` +
          `${expectedBaseUpdateId ?? 'no expo-current-update-id'}.`,
    });
  }

  const saving = fullBytes !== null && fullBytes > 0 ? 1 - patchBytes / fullBytes : null;

  return {
    offered,
    accepted: offered && checks.every((check) => check.passed),
    status,
    statusText,
    im,
    baseUpdateId,
    expectedBaseUpdateId,
    patchBytes,
    fullBytes,
    saving,
    checks,
    redirects,
    headers: headerRecord,
    requestHeaders,
    diagnosis: offered ? null : diagnose(headers),
  };
}
