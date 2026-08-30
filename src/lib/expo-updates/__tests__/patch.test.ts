import { describe, expect, it } from 'vitest';

import { evaluatePatchResponse, isPatchResponse } from '../patch';

const BASE = '01a052c4-7b2d-7c0f-b0c0-7378cb13d4d0';

function evaluate({
  status = 200,
  headers = {},
  expectedBaseUpdateId = BASE,
  patchBytes = 38_200,
  fullBytes = 3_038_396,
}: {
  status?: number;
  headers?: Record<string, string>;
  expectedBaseUpdateId?: string | null;
  patchBytes?: number;
  fullBytes?: number | null;
}) {
  return evaluatePatchResponse({
    status,
    statusText: 'OK',
    headers: new Headers(headers),
    patchBytes,
    fullBytes,
    expectedBaseUpdateId,
    redirects: [],
    headerRecord: headers,
    requestHeaders: { 'A-IM': 'bsdiff' },
  });
}

describe('isPatchResponse', () => {
  it('accepts the im header or a 226, as the native client does', () => {
    expect(isPatchResponse(200, new Headers({ im: 'bsdiff' }))).toBe(true);
    expect(isPatchResponse(226, new Headers())).toBe(true);
    expect(isPatchResponse(200, new Headers({ im: 'gzip, bsdiff' }))).toBe(true);
    expect(isPatchResponse(200, new Headers({ im: 'BSDIFF' }))).toBe(true);
  });

  it('rejects a plain full-asset response', () => {
    expect(isPatchResponse(200, new Headers())).toBe(false);
    expect(isPatchResponse(200, new Headers({ im: 'gzip' }))).toBe(false);
  });
});

describe('evaluatePatchResponse', () => {
  it('accepts a well-formed patch and measures the saving', () => {
    const probe = evaluate({ headers: { im: 'bsdiff', 'expo-base-update-id': BASE } });

    expect(probe.offered).toBe(true);
    expect(probe.accepted).toBe(true);
    expect(probe.saving).toBeCloseTo(0.9874, 3);
  });

  it('matches the base update id case-insensitively', () => {
    const probe = evaluate({
      headers: { im: 'bsdiff', 'expo-base-update-id': BASE.toUpperCase() },
    });
    expect(probe.accepted).toBe(true);
  });

  it('rejects a patch with no expo-base-update-id', () => {
    const probe = evaluate({ headers: { im: 'bsdiff' } });

    expect(probe.offered).toBe(true);
    expect(probe.accepted).toBe(false);
    expect(probe.checks.find((check) => check.label.includes('expo-base-update-id'))?.passed).toBe(false);
  });

  it('rejects a patch built against a different update', () => {
    const probe = evaluate({
      headers: { im: 'bsdiff', 'expo-base-update-id': 'ffffffff-0000-0000-0000-000000000000' },
    });
    expect(probe.accepted).toBe(false);
  });

  it('reports a full-asset response as no patch offered', () => {
    const probe = evaluate({ headers: {} });

    expect(probe.offered).toBe(false);
    expect(probe.accepted).toBe(false);
    expect(probe.checks).toHaveLength(1);
  });

  it('reads the origin pipeline stage when the origin actually answered', () => {
    const probe = evaluate({
      headers: { 'x-snippets-stage': 'patch-not-found', 'cf-cache-status': 'MISS' },
    });

    expect(probe.offered).toBe(false);
    expect(probe.diagnosis).toContain('patch-not-found');
    expect(probe.diagnosis).toContain("origin's patch pipeline");
  });

  it('blames the CDN when a cache hit answered without consulting the origin', () => {
    const probe = evaluate({
      headers: { 'cf-cache-status': 'HIT', vary: 'Accept-Encoding, Origin' },
    });

    expect(probe.diagnosis).toContain('never sees the patch request');
  });

  it('treats a cached pipeline verdict as stale rather than as an answer', () => {
    // What EAS returns once the full asset is warm at the edge: the stage header
    // is part of the cached object, so it describes an older request.
    const probe = evaluate({
      headers: {
        'x-snippets-stage': 'patch-not-found',
        'cf-cache-status': 'HIT',
        vary: 'Accept-Encoding, Origin',
        age: '4540',
      },
    });

    expect(probe.diagnosis).toContain('not this request');
    expect(probe.diagnosis).toContain('1.3 h');
  });

  it('reports a fresh cache age in minutes', () => {
    const probe = evaluate({
      headers: { 'cf-cache-status': 'HIT', vary: 'Accept-Encoding', age: '600' },
    });
    expect(probe.diagnosis).toContain('10 min');
  });

  it('does not blame the cache when it varies on A-IM', () => {
    const probe = evaluate({
      headers: { 'cf-cache-status': 'HIT', vary: 'Accept-Encoding, A-IM' },
    });

    expect(probe.diagnosis).toContain('does vary on A-IM');
  });

  it('offers no diagnosis when a patch did arrive', () => {
    const probe = evaluate({
      headers: { im: 'bsdiff', 'expo-base-update-id': BASE, 'cf-cache-status': 'HIT' },
    });
    expect(probe.diagnosis).toBeNull();
  });

  it('leaves the saving unknown until the full size is measured', () => {
    const probe = evaluate({
      headers: { im: 'bsdiff', 'expo-base-update-id': BASE },
      fullBytes: null,
    });
    expect(probe.saving).toBeNull();
  });
});
