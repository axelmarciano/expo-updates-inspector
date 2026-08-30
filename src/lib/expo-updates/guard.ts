import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * The API routes fetch arbitrary URLs on behalf of the browser, which is the
 * whole point of the proxy but also makes a public deployment an SSRF relay.
 *
 * - `ALLOWED_UPDATE_HOSTS` (comma-separated hostnames) restricts targets outright.
 * - Otherwise, private and loopback addresses are refused in production, so a
 *   hosted instance cannot be pointed at cloud metadata or an internal service.
 *   `ALLOW_PRIVATE_HOSTS=true` re-enables them, which is what you want when
 *   inspecting a dev server on the same machine.
 */
export function assertFetchableUrl(rawUrl: string): URL {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error(`"${rawUrl}" is not a valid URL`);
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Unsupported protocol "${url.protocol}": only http and https are allowed`);
  }

  const allowList = readAllowList();
  if (allowList.length > 0 && !allowList.includes(url.hostname.toLowerCase())) {
    throw new Error(`Host "${url.hostname}" is not in ALLOWED_UPDATE_HOSTS`);
  }

  return url;
}

function readAllowList(): string[] {
  return (process.env.ALLOWED_UPDATE_HOSTS ?? '')
    .split(',')
    .map((host) => host.trim().toLowerCase())
    .filter(Boolean);
}

function privateHostsAllowed(): boolean {
  return process.env.ALLOW_PRIVATE_HOSTS === 'true' || process.env.NODE_ENV !== 'production';
}

/** Loopback, link-local, private and unique-local ranges, v4 and v6. */
export function isPrivateAddress(address: string): boolean {
  const family = isIP(address);

  if (family === 4) {
    const [a, b] = address.split('.').map(Number);
    return (
      a === 0 || // "this network"
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // carrier-grade NAT
      (a === 169 && b === 254) || // link-local, incl. cloud metadata
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224 // multicast and reserved
    );
  }

  if (family === 6) {
    const normalized = address.toLowerCase().replace(/^\[|\]$/g, '');
    if (normalized === '::1' || normalized === '::') {
      return true;
    }
    // IPv4-mapped addresses hide a v4 target inside a v6 literal.
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(normalized);
    if (mapped) {
      return isPrivateAddress(mapped[1]);
    }
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(normalized);
  }

  return false;
}

/**
 * Resolve a URL's host and refuse it if it points inside the network the server
 * is running on. Called for every hop, since a redirect is the obvious bypass.
 */
export async function assertPublicHost(url: URL): Promise<void> {
  if (privateHostsAllowed()) {
    return;
  }
  // An explicit allow list is a deliberate choice; honour it as-is.
  if (readAllowList().includes(url.hostname.toLowerCase())) {
    return;
  }

  const literal = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(literal)
    ? [{ address: literal }]
    : await lookup(url.hostname, { all: true }).catch(() => {
        throw new Error(`Could not resolve "${url.hostname}"`);
      });

  for (const { address } of addresses) {
    if (isPrivateAddress(address)) {
      throw new Error(
        `Refusing to fetch "${url.hostname}": it resolves to the private address ${address}. ` +
          'Set ALLOW_PRIVATE_HOSTS=true to inspect a server on this network.'
      );
    }
  }
}
