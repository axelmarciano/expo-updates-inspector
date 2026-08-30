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
};

/** Does this response carry a patch? Mirrors `parsePatchResponseMetadata`. */
export function isPatchResponse(status: number, headers: Headers): boolean {
  return hasBsdiffIm(headers) || status === IM_USED_STATUS;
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
}: {
  status: number;
  statusText: string;
  headers: Headers;
  patchBytes: number;
  fullBytes: number | null;
  expectedBaseUpdateId: string | null;
  redirects: RedirectHop[];
  headerRecord: Record<string, string>;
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
  };
}
