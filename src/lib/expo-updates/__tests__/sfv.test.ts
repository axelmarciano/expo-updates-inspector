import { describe, expect, it } from 'vitest';

import { parseSfvDictionary, parseSignatureHeader, serializeExpectSignatureHeader } from '../sfv';

describe('parseSfvDictionary', () => {
  it('decodes the manifest filters EAS sends', () => {
    expect(parseSfvDictionary('branchname="production"')).toEqual({ branchname: 'production' });
  });

  it('keeps strings, numbers and booleans', () => {
    expect(parseSfvDictionary('a="x", b=3, c=?1')).toEqual({ a: 'x', b: 3, c: true });
  });

  it('ignores entries that are not scalars, like the native client does', () => {
    expect(parseSfvDictionary('a="x", b=(1 2)')).toEqual({ a: 'x' });
  });

  it('returns null for an absent or unparseable header', () => {
    expect(parseSfvDictionary(null)).toBeNull();
    expect(parseSfvDictionary('!!! not sfv')).toBeNull();
  });
});

describe('serializeExpectSignatureHeader', () => {
  it('matches the header the native clients build', () => {
    expect(serializeExpectSignatureHeader({ keyId: 'root', algorithm: 'rsa-v1_5-sha256' })).toBe(
      'sig, keyid="root", alg="rsa-v1_5-sha256"'
    );
  });
});

describe('parseSignatureHeader', () => {
  it('reads sig, keyid and alg', () => {
    expect(parseSignatureHeader('sig="abc", keyid="key", alg="rsa-v1_5-sha256"')).toEqual({
      signature: 'abc',
      keyId: 'key',
      algorithm: 'rsa-v1_5-sha256',
    });
  });

  it('falls back to the defaults for a missing keyid and alg', () => {
    expect(parseSignatureHeader('sig="abc"')).toEqual({
      signature: 'abc',
      keyId: 'root',
      algorithm: 'rsa-v1_5-sha256',
    });
  });

  it('rejects a header without a signature', () => {
    expect(() => parseSignatureHeader('keyid="root"')).toThrow(/not found in expo-signature header/);
  });
});
