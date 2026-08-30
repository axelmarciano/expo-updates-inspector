import { serializeList } from 'structured-headers';

import { serializeExpectSignatureHeader, serializeSfvDictionary } from './sfv';
import type { Platform } from './types';

export type ExpectSignatureConfig = {
  keyId: string;
  algorithm: string;
};

/**
 * Everything the inspector needs to reproduce an expo-updates manifest request.
 * Mirrors the inputs of `FileDownloader.createRequestForRemoteUpdate`.
 */
export type ManifestRequestConfig = {
  url: string;
  platform: Platform;
  runtimeVersion?: string;
  easClientId?: string;
  /** `Expo-Updates-Environment`. Native clients send `BARE`. */
  updatesEnvironment?: string;
  /** `Expo-Protocol-Version`. `0` selects v0 compatibility mode (directives ignored). */
  protocolVersion?: '0' | '1';
  /** Stored `expo-server-defined-headers` from a previous response. */
  serverDefinedHeaders?: Record<string, string>;
  extraParams?: Record<string, string>;
  currentUpdateId?: string;
  embeddedUpdateId?: string;
  recentFailedUpdateIds?: string[];
  /** Free-form headers set by the user; applied last so they win. */
  customHeaders?: Record<string, string>;
  expectSignature?: ExpectSignatureConfig | null;
};

export type AssetRequestConfig = Pick<
  ManifestRequestConfig,
  | 'platform'
  | 'runtimeVersion'
  | 'easClientId'
  | 'updatesEnvironment'
  | 'protocolVersion'
  | 'currentUpdateId'
  | 'embeddedUpdateId'
  | 'customHeaders'
> & {
  requestedUpdateId?: string;
  /** `assetRequestHeaders[assetKey]` from the extensions part. Carries the EAS authorization. */
  assetRequestHeaders?: Record<string, string>;
  /**
   * Ask for a bsdiff patch with `A-IM: bsdiff`. The native client only does this
   * for the launch asset, and only when the running and requested updates differ.
   */
  requestPatch?: boolean;
};

function assign(headers: Record<string, string>, source: Record<string, string> | undefined): void {
  for (const [key, value] of Object.entries(source ?? {})) {
    if (key.trim() !== '') {
      headers[key] = value;
    }
  }
}

/**
 * Build the headers for a manifest request.
 * Mirrors `FileDownloader.createRequestForRemoteUpdate`, including its ordering:
 * stored/derived headers first, protocol headers next, user headers last.
 */
export function buildManifestRequestHeaders(config: ManifestRequestConfig): Record<string, string> {
  const headers: Record<string, string> = {};

  // Headers the server told us to store and echo back.
  assign(headers, config.serverDefinedHeaders);

  if (config.extraParams && Object.keys(config.extraParams).length > 0) {
    headers['Expo-Extra-Params'] = serializeSfvDictionary(config.extraParams);
  }
  if (config.currentUpdateId) {
    headers['Expo-Current-Update-ID'] = config.currentUpdateId.toLowerCase();
  }
  if (config.embeddedUpdateId) {
    headers['Expo-Embedded-Update-ID'] = config.embeddedUpdateId.toLowerCase();
  }
  if (config.recentFailedUpdateIds && config.recentFailedUpdateIds.length > 0) {
    headers['Expo-Recent-Failed-Update-IDs'] = serializeList(
      config.recentFailedUpdateIds.map((id) => [id, new Map()] as [string, Map<string, never>])
    );
  }

  headers['Accept'] = 'multipart/mixed,application/expo+json,application/json';
  headers['Expo-Platform'] = config.platform;
  headers['Expo-Protocol-Version'] = config.protocolVersion ?? '1';
  headers['Expo-API-Version'] = '1';
  headers['Expo-Updates-Environment'] = config.updatesEnvironment || 'BARE';
  headers['Expo-JSON-Error'] = 'true';
  headers['EAS-Client-ID'] = config.easClientId || crypto.randomUUID();

  if (config.runtimeVersion) {
    headers['Expo-Runtime-Version'] = config.runtimeVersion;
  }

  assign(headers, config.customHeaders);

  if (config.expectSignature) {
    headers['expo-expect-signature'] = serializeExpectSignatureHeader({
      keyId: config.expectSignature.keyId,
      algorithm: config.expectSignature.algorithm,
    });
  }

  return headers;
}

/**
 * Build the headers for an asset request.
 * Mirrors `FileDownloader.createRequestForAsset`.
 */
export function buildAssetRequestHeaders(config: AssetRequestConfig): Record<string, string> {
  const headers: Record<string, string> = {};

  // Carries `authorization: EAS-HMAC-SHA256 …` for EAS-hosted assets.
  assign(headers, config.assetRequestHeaders);

  if (config.currentUpdateId) {
    headers['Expo-Current-Update-ID'] = config.currentUpdateId.toLowerCase();
  }
  if (config.embeddedUpdateId) {
    headers['Expo-Embedded-Update-ID'] = config.embeddedUpdateId.toLowerCase();
  }
  if (config.requestedUpdateId) {
    headers['Expo-Requested-Update-ID'] = config.requestedUpdateId.toLowerCase();
  }

  headers['Accept'] = '*/*';
  if (config.requestPatch) {
    headers['A-IM'] = 'bsdiff';
  }
  headers['Expo-Platform'] = config.platform;
  headers['Expo-Protocol-Version'] = config.protocolVersion ?? '1';
  headers['Expo-API-Version'] = '1';
  headers['Expo-Updates-Environment'] = config.updatesEnvironment || 'BARE';
  headers['EAS-Client-ID'] = config.easClientId || crypto.randomUUID();

  if (config.runtimeVersion) {
    headers['Expo-Runtime-Version'] = config.runtimeVersion;
  }

  assign(headers, config.customHeaders);

  return headers;
}
