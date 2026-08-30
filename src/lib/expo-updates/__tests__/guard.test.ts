import { describe, expect, it } from 'vitest';

import { assertFetchableUrl, isPrivateAddress } from '../guard';

describe('isPrivateAddress', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254', // cloud instance metadata
    '100.64.0.1', // carrier-grade NAT
    '0.0.0.0',
    '::1',
    'fd00::1',
    'fe80::1',
    '::ffff:127.0.0.1', // an IPv4 loopback hidden in an IPv6 literal
  ])('rejects %s', (address) => {
    expect(isPrivateAddress(address)).toBe(true);
  });

  it.each(['8.8.8.8', '1.1.1.1', '104.18.0.1', '172.32.0.1', '2606:4700::1'])(
    'allows %s',
    (address) => {
      expect(isPrivateAddress(address)).toBe(false);
    }
  );
});

describe('assertFetchableUrl', () => {
  it('accepts http and https', () => {
    expect(assertFetchableUrl('https://u.expo.dev/project').hostname).toBe('u.expo.dev');
    expect(assertFetchableUrl('http://localhost:8081/manifest').port).toBe('8081');
  });

  it('rejects other protocols', () => {
    expect(() => assertFetchableUrl('file:///etc/passwd')).toThrow(/Unsupported protocol/);
    expect(() => assertFetchableUrl('not a url')).toThrow(/not a valid URL/);
  });

  it('honours ALLOWED_UPDATE_HOSTS when set', () => {
    process.env.ALLOWED_UPDATE_HOSTS = 'u.expo.dev, updates.example.com';
    try {
      expect(assertFetchableUrl('https://u.expo.dev/project').hostname).toBe('u.expo.dev');
      expect(() => assertFetchableUrl('https://evil.example/project')).toThrow(
        /not in ALLOWED_UPDATE_HOSTS/
      );
    } finally {
      delete process.env.ALLOWED_UPDATE_HOSTS;
    }
  });
});
