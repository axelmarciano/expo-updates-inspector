import { describe, expect, it } from 'vitest';

import { buildAssetRequestHeaders, buildManifestRequestHeaders } from '../request';

describe('buildManifestRequestHeaders', () => {
  it('sends the headers a conformant client must send', () => {
    const headers = buildManifestRequestHeaders({
      url: 'https://u.expo.dev/project',
      platform: 'ios',
      runtimeVersion: '3.0.0',
      easClientId: 'client-id',
    });

    expect(headers).toMatchObject({
      Accept: 'multipart/mixed,application/expo+json,application/json',
      'Expo-Platform': 'ios',
      'Expo-Protocol-Version': '1',
      'Expo-API-Version': '1',
      'Expo-Updates-Environment': 'BARE',
      'Expo-JSON-Error': 'true',
      'EAS-Client-ID': 'client-id',
      'Expo-Runtime-Version': '3.0.0',
    });
  });

  it('omits the runtime version when it is empty', () => {
    const headers = buildManifestRequestHeaders({ url: 'https://x', platform: 'android' });
    expect(headers).not.toHaveProperty('Expo-Runtime-Version');
  });

  it('generates an EAS client id when none is configured', () => {
    const headers = buildManifestRequestHeaders({ url: 'https://x', platform: 'android' });
    expect(headers['EAS-Client-ID']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('lets custom headers override the protocol headers, as requestHeaders does natively', () => {
    const headers = buildManifestRequestHeaders({
      url: 'https://x',
      platform: 'ios',
      customHeaders: { 'Expo-Platform': 'android', 'expo-channel-name': 'preview' },
    });
    expect(headers['Expo-Platform']).toBe('android');
    expect(headers['expo-channel-name']).toBe('preview');
  });

  it('serializes update state as structured fields', () => {
    const headers = buildManifestRequestHeaders({
      url: 'https://x',
      platform: 'ios',
      extraParams: { 'expo-channel-name': 'production' },
      currentUpdateId: '01A052C4-7B2D-7C0F-B0C0-7378CB13D4D0',
      embeddedUpdateId: '01A052C4-0000-0000-0000-000000000000',
      recentFailedUpdateIds: ['id-a', 'id-b'],
    });

    expect(headers['Expo-Extra-Params']).toBe('expo-channel-name="production"');
    expect(headers['Expo-Current-Update-ID']).toBe('01a052c4-7b2d-7c0f-b0c0-7378cb13d4d0');
    expect(headers['Expo-Embedded-Update-ID']).toBe('01a052c4-0000-0000-0000-000000000000');
    expect(headers['Expo-Recent-Failed-Update-IDs']).toBe('"id-a", "id-b"');
  });

  it('adds expo-expect-signature only when code signing is configured', () => {
    expect(buildManifestRequestHeaders({ url: 'https://x', platform: 'ios' })).not.toHaveProperty(
      'expo-expect-signature'
    );
    expect(
      buildManifestRequestHeaders({
        url: 'https://x',
        platform: 'ios',
        expectSignature: { keyId: 'root', algorithm: 'rsa-v1_5-sha256' },
      })['expo-expect-signature']
    ).toBe('sig, keyid="root", alg="rsa-v1_5-sha256"');
  });

  it('replays stored server-defined headers', () => {
    const headers = buildManifestRequestHeaders({
      url: 'https://x',
      platform: 'ios',
      serverDefinedHeaders: { 'expo-custom': 'value' },
    });
    expect(headers['expo-custom']).toBe('value');
  });
});

describe('buildAssetRequestHeaders', () => {
  it('carries the per-asset authorization from the extensions part', () => {
    const headers = buildAssetRequestHeaders({
      platform: 'ios',
      assetRequestHeaders: { authorization: 'EAS-HMAC-SHA256 1787961600-abc' },
    });

    expect(headers.authorization).toBe('EAS-HMAC-SHA256 1787961600-abc');
    expect(headers.Accept).toBe('*/*');
    expect(headers['Expo-Platform']).toBe('ios');
  });

  it('never asks for a bsdiff patch, so the response is always the full asset', () => {
    const headers = buildAssetRequestHeaders({
      platform: 'ios',
      currentUpdateId: 'a',
      requestedUpdateId: 'b',
    });
    expect(headers).not.toHaveProperty('A-IM');
  });
});
