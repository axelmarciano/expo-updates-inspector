import type { ResponsePart } from './types';

/** A part plus its raw bytes, which code signing must verify against verbatim. */
export type ParsedPart = ResponsePart & { raw: Buffer };

/** Extract the `boundary` parameter from a `multipart/mixed` content-type. */
export function getMultipartBoundary(contentType: string | null): string | null {
  if (!contentType || !contentType.toLowerCase().trim().startsWith('multipart/')) {
    return null;
  }
  const match = /;\s*boundary\s*=\s*(?:"([^"]*)"|([^;\s]+))/i.exec(contentType);
  return match ? (match[1] ?? match[2] ?? null) : null;
}

/**
 * Read the `name` parameter of a content-disposition header.
 * Mirrors `UpdatesUtils.parseContentDispositionNameParameter`, including its
 * leniency towards invalid 'single-quoted' values.
 */
export function parseContentDispositionName(contentDisposition: string | undefined): string | null {
  if (!contentDisposition) {
    return null;
  }
  const match = /;\s*name\s*=\s*(?:"([^"]*)"|'([^']*)'|([^;\s]+))/i.exec(contentDisposition);
  return match ? (match[1] ?? match[2] ?? match[3] ?? null) : null;
}

const CRLF = Buffer.from('\r\n');
const DOUBLE_CRLF = Buffer.from('\r\n\r\n');
const DOUBLE_LF = Buffer.from('\n\n');

/**
 * Split a `multipart/mixed` body into its parts.
 *
 * Binary-safe (operates on the raw buffer) and tolerant of a zero-length body,
 * which the spec defines as a valid no-op response. okhttp's reader rejects it,
 * so expo-updates special-cases it and so do we.
 */
export function parseMultipartBody(body: Buffer, boundary: string): ParsedPart[] {
  if (body.length === 0) {
    return [];
  }

  const delimiter = Buffer.from(`--${boundary}`);
  const parts: ParsedPart[] = [];

  let cursor = body.indexOf(delimiter);
  if (cursor === -1) {
    throw new Error(`Multipart body does not contain the boundary "${boundary}"`);
  }

  while (cursor !== -1) {
    let contentStart = cursor + delimiter.length;

    // `--boundary--` closes the body; anything after it is the epilogue.
    if (body.subarray(contentStart, contentStart + 2).toString('latin1') === '--') {
      break;
    }

    // Skip the line break that terminates the delimiter line.
    if (body.subarray(contentStart, contentStart + 2).equals(CRLF)) {
      contentStart += 2;
    } else if (body[contentStart] === 0x0a) {
      contentStart += 1;
    }

    const nextDelimiter = body.indexOf(delimiter, contentStart);
    let contentEnd = nextDelimiter === -1 ? body.length : nextDelimiter;
    // The line break before the next delimiter belongs to the delimiter, not the body.
    if (contentEnd >= 2 && body.subarray(contentEnd - 2, contentEnd).equals(CRLF)) {
      contentEnd -= 2;
    } else if (contentEnd >= 1 && body[contentEnd - 1] === 0x0a) {
      contentEnd -= 1;
    }

    const part = body.subarray(contentStart, contentEnd);
    parts.push(readPart(part));

    cursor = nextDelimiter;
  }

  return parts;
}

function readPart(part: Buffer): ParsedPart {
  let headerEnd = part.indexOf(DOUBLE_CRLF);
  let separatorLength = DOUBLE_CRLF.length;
  if (headerEnd === -1) {
    headerEnd = part.indexOf(DOUBLE_LF);
    separatorLength = DOUBLE_LF.length;
  }

  const headerBlock = headerEnd === -1 ? part : part.subarray(0, headerEnd);
  const bodyBuffer = headerEnd === -1 ? Buffer.alloc(0) : part.subarray(headerEnd + separatorLength);

  const headers: Record<string, string> = {};
  for (const line of headerBlock.toString('utf8').split(/\r?\n/)) {
    const separator = line.indexOf(':');
    if (separator > 0) {
      headers[line.slice(0, separator).trim().toLowerCase()] = line.slice(separator + 1).trim();
    }
  }

  return {
    name: parseContentDispositionName(headers['content-disposition']) ?? '',
    headers,
    body: bodyBuffer.toString('utf8'),
    byteLength: bodyBuffer.length,
    raw: bodyBuffer,
  };
}
