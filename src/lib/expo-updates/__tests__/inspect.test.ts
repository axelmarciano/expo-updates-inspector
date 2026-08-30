import { describe, expect, it } from 'vitest';

import { matchesManifestFilters } from '../inspect';
import type { ExpoManifest } from '../types';

function manifest(metadata: Record<string, string> | undefined): ExpoManifest {
  return {
    id: '01a052c4-7b2d-7c0f-b0c0-7378cb13d4d0',
    createdAt: '2026-08-30T13:03:23.437Z',
    runtimeVersion: '3.0.0',
    launchAsset: { key: 'bundle', contentType: 'application/javascript', url: 'https://x' },
    assets: [],
    metadata,
  };
}

describe('matchesManifestFilters', () => {
  it('passes when there are no filters', () => {
    expect(matchesManifestFilters(manifest({ branchName: 'production' }), null).matches).toBe(true);
  });

  it('passes when the manifest carries no metadata', () => {
    expect(matchesManifestFilters(manifest(undefined), { branchname: 'production' }).matches).toBe(true);
  });

  it('matches metadata keys case-insensitively', () => {
    // EAS sends `branchName` in the manifest but `branchname` in the SFV header.
    expect(matchesManifestFilters(manifest({ branchName: 'production' }), { branchname: 'production' }).matches).toBe(
      true
    );
  });

  it('fails when a mentioned field differs', () => {
    const result = matchesManifestFilters(manifest({ branchName: 'staging' }), { branchname: 'production' });
    expect(result).toEqual({ matches: false, failedKeys: ['branchname'] });
  });

  it('ignores filter keys that the metadata does not mention', () => {
    expect(matchesManifestFilters(manifest({ branchName: 'production' }), { rollout: 'beta' }).matches).toBe(true);
  });
});
