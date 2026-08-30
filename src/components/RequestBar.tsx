'use client';

import type { InspectorConfig } from '@/lib/inspector-config';
import { Badge, Button } from './ui';

/**
 * Checks worth running before spending a round trip. A conformant server must be
 * sent `expo-runtime-version`, and EAS answers 400 without it, so the request is
 * blocked rather than sent to fail.
 */
function validate(config: InspectorConfig): { blocker: string | null; warning: string | null } {
  const url = config.url.trim();

  if (url === '') {
    return { blocker: 'Enter the manifest URL of an update server.', warning: null };
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { blocker: `"${url}" is not a valid URL.`, warning: null };
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { blocker: 'The manifest URL must be http or https.', warning: null };
  }

  if (config.runtimeVersion.trim() === '') {
    return {
      blocker: 'expo-runtime-version is required by the protocol. Most servers answer 400 without it.',
      warning: null,
    };
  }

  const isEas = parsed.hostname === 'u.expo.dev' || parsed.hostname.endsWith('.expo.dev');
  if (isEas && config.channelName.trim() === '') {
    return {
      blocker: null,
      warning: 'EAS Update requires expo-channel-name and will answer 400 without it.',
    };
  }

  return { blocker: null, warning: null };
}

/** A labelled control in the request bar. The label is the wire name it sets. */
function BarField({
  label,
  width,
  children,
}: {
  label: string;
  width?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block min-w-0" style={width ? { width } : undefined}>
      <span className="mb-1 block font-mono text-[10px] text-fg-faint">{label}</span>
      {children}
    </label>
  );
}

export function RequestBar({
  config,
  onChange,
  onSubmit,
  isLoading,
  advancedOpen,
  onToggleAdvanced,
  customHeaderCount,
}: {
  config: InspectorConfig;
  onChange: (config: InspectorConfig) => void;
  onSubmit: () => void;
  isLoading: boolean;
  advancedOpen: boolean;
  onToggleAdvanced: () => void;
  customHeaderCount: number;
}) {
  function set<K extends keyof InspectorConfig>(key: K, value: InspectorConfig[K]) {
    onChange({ ...config, [key]: value });
  }

  const { blocker, warning } = validate(config);

  return (
    <form
      className="shrink-0 border-b border-line bg-ink-900 px-3 py-2.5"
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="flex flex-wrap items-end gap-2">
        <span className="mb-1.5 shrink-0 font-mono text-[10.5px] tracking-[0.14em] text-fg-faint">GET</span>

        <div className="min-w-[280px] flex-1">
          <BarField label="manifest url">
            <input
              type="url"
              required
              value={config.url}
              placeholder="https://u.expo.dev/00000000-0000-0000-0000-000000000000"
              onChange={(event) => set('url', event.target.value)}
              className="font-mono !text-[12px]"
            />
          </BarField>
        </div>

        <BarField label="expo-platform" width="104px">
          <select
            value={config.platform}
            onChange={(event) => set('platform', event.target.value as 'ios' | 'android')}
            className="font-mono !text-[12px]"
          >
            <option value="ios">ios</option>
            <option value="android">android</option>
          </select>
        </BarField>

        <BarField label="expo-runtime-version" width="150px">
          <input
            type="text"
            required
            value={config.runtimeVersion}
            placeholder="1.0.0"
            onChange={(event) => set('runtimeVersion', event.target.value)}
            className={`font-mono !text-[12px] ${
              config.runtimeVersion.trim() === '' && config.url.trim() !== ''
                ? '!border-danger/50'
                : ''
            }`}
          />
        </BarField>

        <BarField label="expo-channel-name" width="150px">
          <input
            type="text"
            value={config.channelName}
            placeholder="production"
            onChange={(event) => set('channelName', event.target.value)}
            className="font-mono !text-[12px]"
          />
        </BarField>

        <div className="flex items-center gap-2">
          <Button type="submit" variant="primary" disabled={isLoading || blocker !== null}>
            {isLoading ? 'Fetching…' : 'Fetch manifest'}
          </Button>

          <button
            type="button"
            onClick={onToggleAdvanced}
            className={`inline-flex items-center gap-1.5 rounded-xs border px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors duration-150 ${
              advancedOpen
                ? 'border-blue-500/45 bg-blue-900/50 text-blue-300'
                : 'border-line-strong text-fg-mid hover:border-fg-low hover:text-fg-hi'
            }`}
          >
            Advanced
            {customHeaderCount > 0 && <Badge tone="accent">{customHeaderCount}</Badge>}
            {config.codeSigning.enabled && <Badge tone="accent">signed</Badge>}
            <span className={`text-[8px] transition-transform duration-150 ${advancedOpen ? 'rotate-180' : ''}`}>
              ▼
            </span>
          </button>
        </div>
      </div>

      {(blocker || warning) && config.url.trim() !== '' && (
        <p
          className={`mt-2 flex items-start gap-1.5 text-[11.5px] ${
            blocker ? 'text-danger' : 'text-warn'
          }`}
        >
          <span aria-hidden>{blocker ? '✕' : '!'}</span>
          {blocker ?? warning}
        </p>
      )}
    </form>
  );
}
