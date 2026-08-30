/**
 * Hermes bytecode bundles are served with `content-type: application/javascript`
 * even though the body is binary, so the launch asset has to be sniffed rather
 * than trusted. Layout from hermes' `BytecodeFileHeader`.
 */

/** `0x1F1903C103BC1FC6`, little-endian at offset 0. */
const HERMES_MAGIC = Buffer.from([0xc6, 0x1f, 0xbc, 0x03, 0xc1, 0x03, 0x19, 0x1f]);

export type HermesHeader = {
  bytecodeVersion: number;
  /** SHA-1 of the JavaScript the bundle was compiled from, hex encoded. */
  sourceHash: string;
  fileLength: number;
  globalCodeIndex: number;
  functionCount: number;
  stringKindCount: number;
  identifierCount: number;
  stringCount: number;
  overflowStringCount: number;
  stringStorageSize: number;
};

export function isHermesBytecode(body: Buffer): boolean {
  return body.length >= 8 && body.subarray(0, 8).equals(HERMES_MAGIC);
}

/**
 * Decode the version-stable prefix of the header. Fields after
 * `stringStorageSize` moved between bytecode versions, so they are left out.
 */
export function parseHermesHeader(body: Buffer): HermesHeader | null {
  if (!isHermesBytecode(body) || body.length < 68) {
    return null;
  }

  let offset = 8;
  const bytecodeVersion = body.readUInt32LE(offset);
  offset += 4;
  const sourceHash = body.subarray(offset, offset + 20).toString('hex');
  offset += 20;

  const readNext = () => {
    const value = body.readUInt32LE(offset);
    offset += 4;
    return value;
  };

  return {
    bytecodeVersion,
    sourceHash,
    fileLength: readNext(),
    globalCodeIndex: readNext(),
    functionCount: readNext(),
    stringKindCount: readNext(),
    identifierCount: readNext(),
    stringCount: readNext(),
    overflowStringCount: readNext(),
    stringStorageSize: readNext(),
  };
}

/** Classic `hexdump -C` style output, for the head of a binary asset. */
export function hexDump(body: Buffer, length = 512): string {
  const slice = body.subarray(0, length);
  const lines: string[] = [];

  for (let offset = 0; offset < slice.length; offset += 16) {
    const row = slice.subarray(offset, offset + 16);
    const hex = Array.from(row)
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join(' ')
      .padEnd(47, ' ');
    const ascii = Array.from(row)
      .map((byte) => (byte >= 0x20 && byte < 0x7f ? String.fromCharCode(byte) : '.'))
      .join('');
    lines.push(`${offset.toString(16).padStart(8, '0')}  ${hex}  |${ascii}|`);
  }

  return lines.join('\n');
}
