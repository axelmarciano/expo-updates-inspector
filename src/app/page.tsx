'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import { AboutContent } from '@/components/AboutContent';
import { AdvancedPanel } from '@/components/AdvancedPanel';
import { HistoryRail } from '@/components/HistoryRail';
import { RequestBar } from '@/components/RequestBar';
import { ResultView } from '@/components/ResultView';
import { XpremCredit } from '@/components/Xprem';
import type { ManifestInspectionResult } from '@/lib/expo-updates/types';
import {
  DEFAULT_CONFIG,
  storage,
  toCodeSigningConfig,
  toManifestRequestConfig,
  type HistoryEntry,
  type InspectorConfig,
} from '@/lib/inspector-config';

export default function Home() {
  const [config, setConfig] = useState<InspectorConfig>(DEFAULT_CONFIG);
  const [result, setResult] = useState<ManifestInspectionResult | null>(null);
  // The config the current result came from, so asset requests keep matching the
  // manifest on screen even while the request bar is being edited.
  const [resultConfig, setResultConfig] = useState<InspectorConfig>(DEFAULT_CONFIG);
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  // Responses for this session's history rows. Kept out of localStorage: a
  // manifest with its multipart parts is far too large to persist 25 times over.
  const responses = useRef(new Map<string, ManifestInspectionResult>());

  useEffect(() => {
    /* eslint-disable react-hooks/set-state-in-effect --
       localStorage can only be read after hydration: seeding these from state
       initializers would make the server and client renders disagree. */
    setHistory(storage.loadHistory());
    const last = storage.loadLastConfig();
    if (last) {
      setConfig({ ...DEFAULT_CONFIG, ...last });
    }
    /* eslint-enable react-hooks/set-state-in-effect */
  }, []);

  /**
   * Run a request. Without `attachTo` this is a new request and gets its own
   * history row; with it, the response refreshes the row that was re-opened.
   */
  const run = useCallback(async (target: InspectorConfig, attachTo?: string) => {
    setIsLoading(true);
    setError(null);
    storage.saveLastConfig(target);

    try {
      const response = await fetch('/api/manifest', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          request: toManifestRequestConfig(target),
          codeSigning: toCodeSigningConfig(target),
        }),
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error ?? `HTTP ${response.status}`);
      }

      const inspection = payload as ManifestInspectionResult;
      const id = attachTo ?? crypto.randomUUID();
      const fields = {
        at: Date.now(),
        url: target.url,
        platform: target.platform,
        runtimeVersion: target.runtimeVersion,
        channelName: target.channelName,
        status: inspection.response.status,
        updateId: inspection.manifest?.parsed?.id ?? null,
        config: target,
      };

      responses.current.set(id, inspection);
      setResult(inspection);
      setResultConfig(target);
      setActiveEntryId(id);
      setHistory(
        attachTo ? storage.updateHistory(attachTo, fields) : storage.pushHistory({ id, ...fields })
      );
    } catch (caught) {
      setError((caught as Error).message);
      setResult(null);
      setActiveEntryId(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  /** Re-open a past request: its configuration and, when we still hold it, its response. */
  const openEntry = useCallback(
    (entry: HistoryEntry) => {
      const restored = { ...DEFAULT_CONFIG, ...entry.config };
      setConfig(restored);
      setActiveEntryId(entry.id);

      const cached = responses.current.get(entry.id);
      if (cached) {
        setResult(cached);
        setResultConfig(restored);
        setError(null);
        return;
      }
      // Nothing cached (an entry from a previous session), so fetch it again and
      // refresh this row rather than adding a duplicate.
      void run(restored, entry.id);
    },
    [run]
  );

  return (
    <div className="flex h-dvh flex-col">
      <header className="flex shrink-0 items-center gap-4 border-b border-line bg-ink-900 px-4 py-2.5">
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h1 className="font-display text-[14px] font-semibold tracking-[-0.02em] text-fg-hi">
            Expo Updates Inspector
          </h1>
          <span className="hidden font-mono text-[11px] text-fg-faint md:inline">protocol v1</span>
        </div>

        <div className="ml-auto flex items-center gap-2.5">
          <a
            href="https://docs.expo.dev/technical-specs/expo-updates-1/"
            target="_blank"
            rel="noreferrer"
            className="hidden text-[11.5px] text-fg-low transition-colors duration-150 hover:text-fg-hi sm:inline"
          >
            Spec ↗
          </a>
          <XpremCredit />
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <aside className="hidden w-[272px] shrink-0 border-r border-line bg-ink-900 lg:block">
          <HistoryRail
            history={history}
            activeId={activeEntryId}
            onOpen={openEntry}
            onClear={() => {
              storage.clearHistory();
              responses.current.clear();
              setHistory([]);
              setActiveEntryId(null);
            }}
          />
        </aside>

        <main className="flex min-w-0 flex-1 flex-col">
          <RequestBar
            config={config}
            onChange={setConfig}
            onSubmit={() => void run(config)}
            isLoading={isLoading}
            advancedOpen={advancedOpen}
            onToggleAdvanced={() => setAdvancedOpen((open) => !open)}
            customHeaderCount={config.customHeaders.filter((entry) => entry.enabled && entry.key).length}
          />

          {advancedOpen && <AdvancedPanel config={config} onChange={setConfig} />}

          {error && (
            <div className="m-3 shrink-0 rounded-md border border-danger/30 bg-danger-tint px-3 py-2 text-[12px] text-danger">
              {error}
            </div>
          )}

          {result ? (
            <ResultView result={result} config={resultConfig} />
          ) : (
            !error && (
              <div className="min-h-0 flex-1 overflow-y-auto px-6">
                <AboutContent />
              </div>
            )
          )}
        </main>
      </div>
    </div>
  );
}
