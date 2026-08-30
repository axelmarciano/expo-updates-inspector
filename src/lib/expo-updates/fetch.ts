import { createHash } from 'node:crypto';

import { assertPublicHost } from './guard';
import type { RedirectHop } from './types';

/** Base64URL-encoded SHA-256, the encoding the manifest's `hash` fields use. */
export function base64UrlSha256(body: Buffer): string {
  return createHash('sha256').update(body).digest('base64url');
}

export function headersToObject(headers: Headers): Record<string, string> {
  const result: Record<string, string> = {};
  headers.forEach((value, key) => {
    result[key] = value;
  });
  return result;
}

export type FollowedResponse = {
  response: Response;
  /** Every 3xx hop that led here, in order. Empty when there was no redirect. */
  redirects: RedirectHop[];
  finalUrl: string;
  durationMs: number;
  /** Headers actually sent on the final request, after any redirect stripping. */
  finalHeaders: Record<string, string>;
};

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

/** Headers a well-behaved client drops when a redirect crosses origins. */
const CREDENTIAL_HEADERS = ['authorization', 'cookie', 'proxy-authorization'];

/**
 * Perform a GET and follow redirects manually so every hop can be reported.
 *
 * `redirect: 'manual'` is used instead of the platform's automatic following: it is
 * the only way to see the intermediate status codes and `location` headers, which
 * a browser would never expose cross-origin.
 */
export async function fetchFollowingRedirects({
  url,
  headers,
  maxRedirects = 10,
  timeoutMs = 30_000,
}: {
  url: string;
  headers: Record<string, string>;
  maxRedirects?: number;
  timeoutMs?: number;
}): Promise<FollowedResponse> {
  const redirects: RedirectHop[] = [];
  const startedAt = performance.now();

  let currentUrl = url;
  let currentHeaders = { ...headers };

  for (let hop = 0; ; hop++) {
    await assertPublicHost(new URL(currentUrl));

    const hopStartedAt = performance.now();
    const response = await fetch(currentUrl, {
      method: 'GET',
      headers: currentHeaders,
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
      cache: 'no-store',
    });
    const hopDurationMs = performance.now() - hopStartedAt;

    if (!REDIRECT_STATUSES.has(response.status)) {
      return {
        response,
        redirects,
        finalUrl: currentUrl,
        durationMs: performance.now() - startedAt,
        finalHeaders: currentHeaders,
      };
    }

    const location = response.headers.get('location');
    redirects.push({
      url: currentUrl,
      status: response.status,
      statusText: response.statusText,
      location,
      headers: headersToObject(response.headers),
      durationMs: hopDurationMs,
    });

    if (!location) {
      throw new Error(`Received a ${response.status} with no location header from ${currentUrl}`);
    }
    if (hop >= maxRedirects) {
      throw new Error(`Exceeded ${maxRedirects} redirects starting from ${url}`);
    }

    const nextUrl = new URL(location, currentUrl);
    // Credentials must not leak to another origin; okhttp and browsers strip them too.
    if (new URL(currentUrl).origin !== nextUrl.origin) {
      currentHeaders = Object.fromEntries(
        Object.entries(currentHeaders).filter(
          ([key]) => !CREDENTIAL_HEADERS.includes(key.toLowerCase())
        )
      );
    }
    currentUrl = nextUrl.toString();

    // Drain the redirect body so the connection can be reused.
    await response.arrayBuffer().catch(() => undefined);
  }
}
