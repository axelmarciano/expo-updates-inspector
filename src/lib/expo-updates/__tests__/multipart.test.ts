import { describe, expect, it } from 'vitest';

import { getMultipartBoundary, parseContentDispositionName, parseMultipartBody } from '../multipart';

const BOUNDARY = '-----ExpoManifestBoundary-AaBSxHstfA-wwHN4yxPU0A';

/** Shaped exactly like a real EAS response, CRLF line endings included. */
function buildBody(parts: { name: string; contentType: string; body: string; signature?: string }[]): Buffer {
  const chunks = parts.map((part) =>
    [
      `--${BOUNDARY}`,
      `Content-Disposition: form-data; name="${part.name}"`,
      `Content-Type: ${part.contentType}`,
      ...(part.signature ? [`expo-signature: ${part.signature}`] : []),
      '',
      part.body,
    ].join('\r\n')
  );
  return Buffer.from([...chunks, `--${BOUNDARY}--`, ''].join('\r\n'));
}

describe('getMultipartBoundary', () => {
  it('reads an unquoted boundary', () => {
    expect(getMultipartBoundary(`multipart/mixed; boundary=${BOUNDARY}`)).toBe(BOUNDARY);
  });

  it('reads a quoted boundary', () => {
    expect(getMultipartBoundary('multipart/mixed; boundary="abc def"')).toBe('abc def');
  });

  it('returns null for non-multipart content types', () => {
    expect(getMultipartBoundary('application/json')).toBeNull();
    expect(getMultipartBoundary(null)).toBeNull();
  });
});

describe('parseContentDispositionName', () => {
  it('reads quoted, unquoted and single-quoted names', () => {
    expect(parseContentDispositionName('form-data; name="manifest"')).toBe('manifest');
    expect(parseContentDispositionName('form-data; name=manifest')).toBe('manifest');
    // Invalid per RFC, but expo-updates is lenient about it.
    expect(parseContentDispositionName("form-data; name='manifest'")).toBe('manifest');
  });

  it('ignores a disposition without a name', () => {
    expect(parseContentDispositionName('form-data')).toBeNull();
    expect(parseContentDispositionName(undefined)).toBeNull();
  });
});

describe('parseMultipartBody', () => {
  it('splits a manifest + extensions response', () => {
    const manifest = '{"id":"01a052c4-7b2d-7c0f-b0c0-7378cb13d4d0","runtimeVersion":"3.0.0"}';
    const extensions = '{"assetRequestHeaders":{"78e3a2ff":{"authorization":"EAS-HMAC-SHA256 1787961600-abc"}}}';
    const parts = parseMultipartBody(
      buildBody([
        { name: 'manifest', contentType: 'application/json', body: manifest, signature: 'sig="abc"' },
        { name: 'extensions', contentType: 'application/json', body: extensions },
      ]),
      BOUNDARY
    );

    expect(parts.map((part) => part.name)).toEqual(['manifest', 'extensions']);
    expect(parts[0].body).toBe(manifest);
    expect(parts[0].headers['expo-signature']).toBe('sig="abc"');
    expect(parts[0].headers['content-type']).toBe('application/json');
    expect(parts[1].body).toBe(extensions);
  });

  it('preserves the exact bytes of a part, which code signing verifies against', () => {
    const body = '{"a":1}\r\n{"trailing":"whitespace matters"}   ';
    const [part] = parseMultipartBody(
      buildBody([{ name: 'manifest', contentType: 'application/json', body }]),
      BOUNDARY
    );
    expect(part.raw.toString('utf8')).toBe(body);
    expect(part.byteLength).toBe(Buffer.byteLength(body));
  });

  it('treats a zero-length body as a no-op rather than an error', () => {
    // The spec allows it; okhttp's reader does not, which is why expo-updates special-cases it.
    expect(parseMultipartBody(Buffer.alloc(0), BOUNDARY)).toEqual([]);
  });

  it('handles a directive part alongside a certificate chain', () => {
    const parts = parseMultipartBody(
      buildBody([
        { name: 'directive', contentType: 'application/json', body: '{"type":"rollBackToEmbedded"}' },
        { name: 'certificate_chain', contentType: 'application/x-pem-file', body: '-----BEGIN CERTIFICATE-----\r\nMII\r\n-----END CERTIFICATE-----' },
      ]),
      BOUNDARY
    );
    expect(parts.map((part) => part.name)).toEqual(['directive', 'certificate_chain']);
    expect(parts[1].body).toContain('BEGIN CERTIFICATE');
  });

  it('is binary safe', () => {
    const binary = Buffer.from([0xc6, 0x1f, 0xbc, 0x03, 0x00, 0x0d, 0x0a, 0xff]);
    const body = Buffer.concat([
      Buffer.from(`--${BOUNDARY}\r\nContent-Disposition: form-data; name="blob"\r\n\r\n`),
      binary,
      Buffer.from(`\r\n--${BOUNDARY}--\r\n`),
    ]);
    const [part] = parseMultipartBody(body, BOUNDARY);
    expect(part.raw.equals(binary)).toBe(true);
  });

  it('throws when the boundary is absent', () => {
    expect(() => parseMultipartBody(Buffer.from('not multipart'), BOUNDARY)).toThrow(/does not contain the boundary/);
  });
});
