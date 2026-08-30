import type { CodeSigningConfig } from './expo-updates/codesigning';
import type { AssetRequestConfig, ManifestRequestConfig } from './expo-updates/request';
import type { Platform } from './expo-updates/types';

export type KeyValueEntry = { id: string; key: string; value: string; enabled: boolean };

export type InspectorConfig = {
  url: string;
  platform: Platform;
  runtimeVersion: string;
  /**
   * EAS-specific: `u.expo.dev` rejects a request without it. Native clients send it
   * through `expo.updates.requestHeaders`, i.e. alongside the other custom headers.
   */
  channelName: string;
  easClientId: string;
  updatesEnvironment: string;
  protocolVersion: '0' | '1';
  currentUpdateId: string;
  embeddedUpdateId: string;
  recentFailedUpdateIds: string;
  extraParams: KeyValueEntry[];
  serverDefinedHeaders: KeyValueEntry[];
  customHeaders: KeyValueEntry[];
  codeSigning: {
    enabled: boolean;
    certificatePem: string;
    keyId: string;
    algorithm: string;
    includeManifestResponseCertificateChain: boolean;
    allowUnsignedManifests: boolean;
  };
};

export function newEntry(key = '', value = ''): KeyValueEntry {
  return { id: crypto.randomUUID(), key, value, enabled: true };
}

export const DEFAULT_CONFIG: InspectorConfig = {
  url: '',
  platform: 'ios',
  runtimeVersion: '',
  channelName: '',
  easClientId: '',
  updatesEnvironment: 'BARE',
  protocolVersion: '1',
  currentUpdateId: '',
  embeddedUpdateId: '',
  recentFailedUpdateIds: '',
  extraParams: [],
  serverDefinedHeaders: [],
  customHeaders: [],
  codeSigning: {
    enabled: false,
    certificatePem: '',
    keyId: 'root',
    algorithm: 'rsa-v1_5-sha256',
    includeManifestResponseCertificateChain: false,
    allowUnsignedManifests: false,
  },
};

function toRecord(entries: KeyValueEntry[]): Record<string, string> {
  return Object.fromEntries(
    entries.filter((entry) => entry.enabled && entry.key.trim() !== '').map((entry) => [entry.key.trim(), entry.value])
  );
}

/** Channel name first so an explicit custom header of the same name still wins. */
function requestHeaders(config: InspectorConfig): Record<string, string> {
  return {
    ...(config.channelName.trim() ? { 'expo-channel-name': config.channelName.trim() } : {}),
    ...toRecord(config.customHeaders),
  };
}

export function toManifestRequestConfig(config: InspectorConfig): ManifestRequestConfig {
  return {
    url: config.url.trim(),
    platform: config.platform,
    runtimeVersion: config.runtimeVersion.trim() || undefined,
    easClientId: config.easClientId.trim() || undefined,
    updatesEnvironment: config.updatesEnvironment.trim() || undefined,
    protocolVersion: config.protocolVersion,
    serverDefinedHeaders: toRecord(config.serverDefinedHeaders),
    extraParams: toRecord(config.extraParams),
    currentUpdateId: config.currentUpdateId.trim() || undefined,
    embeddedUpdateId: config.embeddedUpdateId.trim() || undefined,
    recentFailedUpdateIds: config.recentFailedUpdateIds
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
    customHeaders: requestHeaders(config),
    expectSignature: config.codeSigning.enabled
      ? { keyId: config.codeSigning.keyId, algorithm: config.codeSigning.algorithm }
      : null,
  };
}

export function toAssetRequestConfig(
  config: InspectorConfig,
  assetRequestHeaders: Record<string, string> | undefined,
  requestedUpdateId?: string,
  /** Overrides `expo-current-update-id` for a patch probe against a chosen base. */
  currentUpdateId?: string
): AssetRequestConfig {
  return {
    platform: config.platform,
    runtimeVersion: config.runtimeVersion.trim() || undefined,
    easClientId: config.easClientId.trim() || undefined,
    updatesEnvironment: config.updatesEnvironment.trim() || undefined,
    protocolVersion: config.protocolVersion,
    currentUpdateId: (currentUpdateId ?? config.currentUpdateId).trim() || undefined,
    embeddedUpdateId: config.embeddedUpdateId.trim() || undefined,
    requestedUpdateId,
    assetRequestHeaders,
    customHeaders: requestHeaders(config),
  };
}

export function toCodeSigningConfig(config: InspectorConfig): CodeSigningConfig | null {
  if (!config.codeSigning.enabled || config.codeSigning.certificatePem.trim() === '') {
    return null;
  }
  return {
    embeddedCertificatePem: config.codeSigning.certificatePem.trim(),
    keyId: config.codeSigning.keyId.trim() || 'root',
    algorithm: config.codeSigning.algorithm.trim() || 'rsa-v1_5-sha256',
    includeManifestResponseCertificateChain: config.codeSigning.includeManifestResponseCertificateChain,
    allowUnsignedManifests: config.codeSigning.allowUnsignedManifests,
  };
}

/* --- Persistence ------------------------------------------------------- */

const HISTORY_KEY = 'expo-updates-inspector:history';
const LAST_CONFIG_KEY = 'expo-updates-inspector:last-config';
const MAX_HISTORY = 25;

export type HistoryEntry = {
  id: string;
  at: number;
  url: string;
  platform: Platform;
  runtimeVersion: string;
  channelName: string;
  status: number;
  updateId: string | null;
  config: InspectorConfig;
};

function read<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function write(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Quota exceeded or storage disabled: history is a convenience, not a requirement.
  }
}

export const storage = {
  loadHistory: () => read<HistoryEntry[]>(HISTORY_KEY, []),
  pushHistory(entry: HistoryEntry): HistoryEntry[] {
    const history = [entry, ...read<HistoryEntry[]>(HISTORY_KEY, [])].slice(0, MAX_HISTORY);
    write(HISTORY_KEY, history);
    return history;
  },
  /** Refresh an existing row in place, so re-opening an entry does not clone it. */
  updateHistory(id: string, patch: Partial<HistoryEntry>): HistoryEntry[] {
    const history = read<HistoryEntry[]>(HISTORY_KEY, []).map((entry) =>
      entry.id === id ? { ...entry, ...patch } : entry
    );
    write(HISTORY_KEY, history);
    return history;
  },
  clearHistory: () => write(HISTORY_KEY, []),
  loadLastConfig: () => read<InspectorConfig | null>(LAST_CONFIG_KEY, null),
  saveLastConfig: (config: InspectorConfig) => write(LAST_CONFIG_KEY, config),
};
