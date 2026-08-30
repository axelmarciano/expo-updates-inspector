import { parseDictionary, serializeDictionary } from 'structured-headers';

import type { SignatureHeaderInfo } from './types';

/** Values expo-updates keeps when decoding an SFV dictionary header. */
export type SfvScalar = string | number | boolean;

/**
 * Decode an Expo SFV dictionary header (`expo-manifest-filters`,
 * `expo-server-defined-headers`) into a plain object.
 *
 * Mirrors `ResponseHeaderData.headerDictionaryToJSONObject`: entries whose value
 * is not a string, number or boolean are ignored rather than failing the parse.
 */
export function parseSfvDictionary(header: string | null | undefined): Record<string, SfvScalar> | null {
  if (!header) {
    return null;
  }
  let dictionary;
  try {
    dictionary = parseDictionary(header);
  } catch {
    return null;
  }

  const result: Record<string, SfvScalar> = {};
  for (const [key, entry] of dictionary) {
    // Inner lists are `[Item[], Parameters]`; a plain item is `[BareItem, Parameters]`.
    const value = entry[0];
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      result[key] = value;
    }
  }
  return result;
}

export function serializeSfvDictionary(dictionary: Record<string, SfvScalar>): string {
  return serializeDictionary(dictionary);
}

const SIGNATURE_KEY = 'sig';
const KEY_ID_KEY = 'keyid';
const ALGORITHM_KEY = 'alg';

export const DEFAULT_KEY_ID = 'root';
export const DEFAULT_ALGORITHM = 'rsa-v1_5-sha256';

/**
 * Build the `expo-expect-signature` request header.
 * Mirrors `CodeSigningConfiguration.getAcceptSignatureHeader`.
 */
export function serializeExpectSignatureHeader({
  keyId = DEFAULT_KEY_ID,
  algorithm = DEFAULT_ALGORITHM,
}: {
  keyId?: string;
  algorithm?: string;
}): string {
  return serializeDictionary({
    [SIGNATURE_KEY]: true,
    [KEY_ID_KEY]: keyId,
    [ALGORITHM_KEY]: algorithm,
  });
}

/**
 * Parse an `expo-signature` response header.
 * Mirrors `SignatureHeaderInfo.parseSignatureHeader`: `keyid` and `alg` fall back
 * to the defaults, but a missing or non-string `sig` is fatal.
 */
export function parseSignatureHeader(header: string): SignatureHeaderInfo {
  const dictionary = parseDictionary(header);

  const signature = dictionary.get(SIGNATURE_KEY)?.[0];
  if (typeof signature !== 'string') {
    throw new Error(`Structured field "${SIGNATURE_KEY}" not found in expo-signature header`);
  }

  const keyId = dictionary.get(KEY_ID_KEY)?.[0];
  const algorithm = dictionary.get(ALGORITHM_KEY)?.[0];

  return {
    signature,
    keyId: typeof keyId === 'string' ? keyId : DEFAULT_KEY_ID,
    algorithm: typeof algorithm === 'string' ? algorithm : DEFAULT_ALGORITHM,
  };
}
