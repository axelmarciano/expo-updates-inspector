import { describe, expect, it } from 'vitest';

import { classifyAsset } from '../asset';

describe('classifyAsset', () => {
  it('classifies from the content type', () => {
    expect(classifyAsset('image/png')).toBe('image');
    expect(classifyAsset('font/ttf')).toBe('font');
    expect(classifyAsset('video/mp4')).toBe('video');
    expect(classifyAsset('application/pdf')).toBe('pdf');
    expect(classifyAsset('application/javascript')).toBe('text');
    expect(classifyAsset('application/json; charset=utf-8')).toBe('text');
  });

  it('treats SVG as text so the markup is readable', () => {
    expect(classifyAsset('image/svg+xml')).toBe('text');
  });

  it('falls back to the manifest file extension when the CDN sends no type', () => {
    expect(classifyAsset(null, '.png')).toBe('image');
    expect(classifyAsset(null, '.woff2')).toBe('font');
    expect(classifyAsset('application/octet-stream', '.hbc')).toBe('text');
  });

  it('gives up on anything it cannot place', () => {
    expect(classifyAsset('application/octet-stream')).toBe('binary');
    expect(classifyAsset(null, '.bin')).toBe('binary');
  });
});
