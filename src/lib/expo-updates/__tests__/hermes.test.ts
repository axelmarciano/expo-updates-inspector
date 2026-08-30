import { describe, expect, it } from 'vitest';

import { hexDump, isHermesBytecode, parseHermesHeader } from '../hermes';

/** A synthetic header with the same layout as a real Hermes bundle's first 68 bytes. */
function buildHermesHeader(): Buffer {
  const header = Buffer.alloc(80);
  Buffer.from([0xc6, 0x1f, 0xbc, 0x03, 0xc1, 0x03, 0x19, 0x1f]).copy(header, 0);
  header.writeUInt32LE(96, 8); // version
  Buffer.alloc(20, 0xab).copy(header, 12); // sourceHash
  header.writeUInt32LE(3_038_396, 32); // fileLength
  header.writeUInt32LE(0, 36); // globalCodeIndex
  header.writeUInt32LE(1234, 40); // functionCount
  header.writeUInt32LE(3, 44); // stringKindCount
  header.writeUInt32LE(500, 48); // identifierCount
  header.writeUInt32LE(900, 52); // stringCount
  header.writeUInt32LE(1, 56); // overflowStringCount
  header.writeUInt32LE(65_536, 60); // stringStorageSize
  return header;
}

describe('isHermesBytecode', () => {
  it('recognises the magic number', () => {
    expect(isHermesBytecode(buildHermesHeader())).toBe(true);
  });

  it('rejects plain JavaScript and short buffers', () => {
    expect(isHermesBytecode(Buffer.from('var __BUNDLE_START_TIME__=Date.now();'))).toBe(false);
    expect(isHermesBytecode(Buffer.from([0xc6, 0x1f]))).toBe(false);
  });
});

describe('parseHermesHeader', () => {
  it('decodes the version-stable prefix', () => {
    expect(parseHermesHeader(buildHermesHeader())).toEqual({
      bytecodeVersion: 96,
      sourceHash: 'ab'.repeat(20),
      fileLength: 3_038_396,
      globalCodeIndex: 0,
      functionCount: 1234,
      stringKindCount: 3,
      identifierCount: 500,
      stringCount: 900,
      overflowStringCount: 1,
      stringStorageSize: 65_536,
    });
  });

  it('returns null for a non-Hermes or truncated buffer', () => {
    expect(parseHermesHeader(Buffer.from('not hermes'))).toBeNull();
    expect(parseHermesHeader(buildHermesHeader().subarray(0, 40))).toBeNull();
  });
});

describe('hexDump', () => {
  it('formats offset, hex and ascii columns', () => {
    expect(hexDump(Buffer.from('abc'))).toBe(
      '00000000  61 62 63                                         |abc|'
    );
  });
});
