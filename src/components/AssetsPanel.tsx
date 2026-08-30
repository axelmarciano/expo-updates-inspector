'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import type { AssetInspection } from '@/lib/expo-updates/asset';
import type { ExpoAsset, ExpoExtensions, ExpoManifest } from '@/lib/expo-updates/types';
import { toAssetRequestConfig, type InspectorConfig } from '@/lib/inspector-config';
import { TextViewer } from './TextViewer';
import {
  Badge,
  Button,
  Checkbox,
  Collapsible,
  KeyValueTable,
  Panel,
  formatBytes,
  formatDuration,
  statusTone,
} from './ui';

type AssetState = { status: 'idle' | 'loading' | 'done'; data?: AssetInspection };

const CONCURRENCY = 6;

async function fetchAssetInspection(
  asset: ExpoAsset,
  config: InspectorConfig,
  extensions: ExpoExtensions | null,
  updateId: string | undefined,
  patchBaseUpdateId: string | null
): Promise<AssetInspection> {
  const response = await fetch('/api/asset', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      asset,
      config: toAssetRequestConfig(
        config,
        extensions?.assetRequestHeaders?.[asset.key],
        updateId,
        patchBaseUpdateId ?? undefined
      ),
      probePatch: patchBaseUpdateId !== null,
    }),
  });
  const payload = await response.json();
  if (!response.ok) {
    throw new Error(payload.error ?? `HTTP ${response.status}`);
  }
  return payload as AssetInspection;
}

function hashBadge(inspection: AssetInspection) {
  if (inspection.error) return <Badge tone="danger">error</Badge>;
  if (inspection.hash.matches === true) return <Badge tone="success">hash ok</Badge>;
  if (inspection.hash.matches === false) return <Badge tone="danger">hash mismatch</Badge>;
  return <Badge tone="warning">no hash</Badge>;
}

function FontPreview({ dataUrl, assetKey }: { dataUrl: string; assetKey: string }) {
  const family = `preview-${assetKey.replace(/[^a-z0-9]/gi, '')}`;
  return (
    <>
      <style>{`@font-face { font-family: "${family}"; src: url("${dataUrl}"); }`}</style>
      <p style={{ fontFamily: `"${family}", serif` }} className="text-[22px] leading-snug break-words">
        The quick brown fox jumps over the lazy dog. 0123456789
      </p>
    </>
  );
}

/**
 * The bsdiff probe. A device that rejects a patch falls back to the full download
 * without telling anyone, so each failed check here is bandwidth quietly wasted on
 * every device that takes this update.
 */
function PatchProbe({ patch }: { patch: NonNullable<AssetInspection['patch']> }) {
  const tone = !patch.offered ? 'neutral' : patch.accepted ? 'success' : 'danger';
  const label = !patch.offered
    ? 'no patch offered'
    : patch.accepted
      ? 'patch would be applied'
      : 'patch would be rejected';

  return (
    <div className="overflow-hidden rounded-sm border border-line">
      <div className="flex items-center gap-2.5 border-b border-line-subtle bg-ink-900 px-3 py-2">
        <span className="font-mono text-[11px] text-fg-low">A-IM: bsdiff</span>
        <Badge tone={tone}>{label}</Badge>
        <span className="ml-auto font-mono text-[10.5px] text-fg-faint">
          HTTP {patch.status} {patch.statusText}
        </span>
      </div>

      {patch.diagnosis && (
        <p className="border-b border-line-subtle bg-warn-tint/40 px-3 py-2 text-[11.5px] leading-[1.55] text-warn">
          {patch.diagnosis}
        </p>
      )}

      <ul className="divide-y divide-line-subtle">
        {patch.checks.map((check) => (
          <li key={check.label} className="flex items-start gap-2.5 px-3 py-2">
            <span className={`mt-px shrink-0 ${check.passed ? 'text-ok' : 'text-danger'}`} aria-hidden>
              {check.passed ? '✓' : '✕'}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-mono text-[11.5px] text-fg-mid">{check.label}</span>
              <span className="block font-mono text-[11px] break-words text-fg-faint">{check.detail}</span>
            </span>
          </li>
        ))}
      </ul>

      {patch.offered && (
        <div className="border-t border-line-subtle px-3 py-2">
          <KeyValueTable
            entries={[
              ['patch size', formatBytes(patch.patchBytes)],
              ['full asset size', patch.fullBytes === null ? 'n/a' : formatBytes(patch.fullBytes)],
              [
                'saving',
                patch.saving === null ? 'n/a' : `${(patch.saving * 100).toFixed(1)}% of the transfer`,
              ],
            ]}
          />
          <p className="mt-2 text-[11px] leading-[1.5] text-fg-faint">
            The patch is measured, not applied: verifying the result needs the bundle of update{' '}
            <span className="font-mono">{patch.baseUpdateId ?? patch.expectedBaseUpdateId}</span>,
            which lives on the device.
          </p>
        </div>
      )}

      <div className="border-t border-line-subtle">
        <Collapsible title={`Probe request headers (${Object.keys(patch.requestHeaders).length})`}>
          <KeyValueTable
            entries={patch.requestHeaders}
            highlight={(key) => key.toLowerCase() === 'a-im'}
          />
        </Collapsible>
        <Collapsible title={`Probe response headers (${Object.keys(patch.headers).length})`}>
          <KeyValueTable
            entries={patch.headers}
            highlight={(key) =>
              ['im', 'expo-base-update-id', 'x-snippets-stage', 'cf-cache-status', 'vary'].includes(
                key.toLowerCase()
              )
            }
          />
        </Collapsible>
      </div>
    </div>
  );
}

function HexDump({ dump }: { dump: string }) {
  return (
    <pre className="max-h-64 overflow-auto rounded border border-line bg-ink-900 p-2 font-mono text-[10.5px] leading-[1.5]">
      {dump}
    </pre>
  );
}

function HermesPreview({
  header,
  dump,
}: {
  header: NonNullable<Extract<AssetInspection['preview'], { kind: 'hermes' }>>['header'];
  dump: string;
}) {
  return (
    <div className="space-y-2">
      <p className="text-[12px]">
        <Badge tone="accent">Hermes bytecode</Badge>{' '}
        <span className="text-fg-low">
          Compiled bundle, not readable JavaScript. Build with{' '}
          <code>jsEngine: &quot;jsc&quot;</code> to get plain JS.
        </span>
      </p>
      {header ? (
        <KeyValueTable
          entries={[
            ['bytecodeVersion', String(header.bytecodeVersion)],
            ['sourceHash (SHA-1 of the JS)', header.sourceHash],
            ['fileLength', header.fileLength.toLocaleString()],
            ['functionCount', header.functionCount.toLocaleString()],
            ['stringCount', header.stringCount.toLocaleString()],
            ['identifierCount', header.identifierCount.toLocaleString()],
            ['stringStorageSize', header.stringStorageSize.toLocaleString()],
            ['globalCodeIndex', String(header.globalCodeIndex)],
          ]}
        />
      ) : (
        <p className="text-[11px] text-fg-low">Header too short to decode.</p>
      )}
      <HexDump dump={dump} />
    </div>
  );
}

function Thumbnail({ inspection }: { inspection: AssetInspection }) {
  const preview = inspection.preview;
  if (preview?.kind === 'image') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={preview.dataUrl}
        alt={inspection.key}
        className="size-16 shrink-0 rounded border border-line bg-[repeating-conic-gradient(var(--border)_0_25%,transparent_0_50%)] bg-[length:12px_12px] object-contain"
      />
    );
  }
  const label =
    preview?.kind === 'font'
      ? 'Aa'
      : preview?.kind === 'text'
        ? '{ }'
        : preview?.kind === 'hermes'
          ? 'HBC'
          : preview?.kind === 'video'
            ? '▶'
            : '·';
  return (
    <div className="flex size-16 shrink-0 items-center justify-center rounded border border-line bg-ink-900 font-mono text-lg text-fg-low">
      {label}
    </div>
  );
}

function AssetDetails({ inspection }: { inspection: AssetInspection }) {
  const preview = inspection.preview;
  return (
    <div className="space-y-2 pt-2">
      {inspection.error && (
        <p className="rounded border border-danger/30 bg-danger-tint px-2 py-1.5 font-mono text-[11px] text-danger">
          {inspection.error}
        </p>
      )}

      <KeyValueTable
        entries={[
          ['url', inspection.url],
          ['status', `${inspection.response.status} ${inspection.response.statusText}`],
          ['content-type', inspection.response.contentType ?? 'n/a'],
          ['content-encoding', inspection.response.contentEncoding ?? '(identity)'],
          ['size', formatBytes(inspection.response.byteLength)],
          ['duration', formatDuration(inspection.response.durationMs)],
          ['hash (manifest)', inspection.hash.expected ?? 'n/a'],
          ['hash (downloaded)', inspection.hash.actual || 'n/a'],
        ]}
      />

      {preview?.kind === 'font' && <FontPreview dataUrl={preview.dataUrl} assetKey={inspection.key} />}
      {preview?.kind === 'video' && <video src={preview.dataUrl} controls className="max-h-72 w-full rounded border border-line" />}
      {preview?.kind === 'audio' && <audio src={preview.dataUrl} controls className="w-full" />}
      {preview?.kind === 'pdf' && (
        <iframe src={preview.dataUrl} className="h-96 w-full rounded border border-line" title={inspection.key} />
      )}
      {inspection.patch && <PatchProbe patch={inspection.patch} />}
      {preview?.kind === 'hermes' && <HermesPreview header={preview.header} dump={preview.hexDump} />}
      {preview?.kind === 'binary' && (
        <div className="space-y-2">
          <p className="text-[11px] text-fg-low">{preview.reason}</p>
          <HexDump dump={preview.hexDump} />
        </div>
      )}
      {preview?.kind === 'text' && (
        <div className="overflow-hidden rounded border border-line">
          <TextViewer
            text={preview.text}
            byteLength={inspection.response.byteLength}
            truncated={preview.truncated}
            fileName={inspection.key}
          />
        </div>
      )}

      <div className="rounded border border-line">
        <Collapsible title={`Request headers (${Object.keys(inspection.request.headers).length})`}>
          <KeyValueTable
            entries={inspection.request.headers}
            highlight={(key) => key.toLowerCase() === 'authorization'}
          />
        </Collapsible>
        <Collapsible title={`Response headers (${Object.keys(inspection.response.headers).length})`}>
          <KeyValueTable entries={inspection.response.headers} />
        </Collapsible>
        {inspection.redirects.length > 0 && (
          <Collapsible title={`Redirects (${inspection.redirects.length})`} defaultOpen>
            <ol className="space-y-1 pt-1">
              {inspection.redirects.map((hop, index) => (
                <li key={index} className="font-mono text-[11px]">
                  <Badge tone={statusTone(hop.status)}>{hop.status}</Badge>{' '}
                  <span className="text-fg-low">{hop.url}</span>
                  <span className="block pl-4 text-blue-300">→ {hop.location}</span>
                </li>
              ))}
            </ol>
          </Collapsible>
        )}
      </div>
    </div>
  );
}

function AssetRow({
  asset,
  state,
  onFetch,
  autoFetch,
}: {
  asset: ExpoAsset;
  state: AssetState;
  onFetch: () => void;
  autoFetch: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const ref = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (!autoFetch || state.status !== 'idle' || !ref.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          onFetch();
          observer.disconnect();
        }
      },
      { rootMargin: '200px' }
    );
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [autoFetch, state.status, onFetch]);

  return (
    <li ref={ref} className="border-b border-line last:border-b-0">
      <div className="flex items-start gap-3 px-3 py-2.5">
        {state.data ? (
          <Thumbnail inspection={state.data} />
        ) : (
          <div className="flex size-16 shrink-0 items-center justify-center rounded border border-line border-dashed text-[10px] text-fg-low">
            {state.status === 'loading' ? '···' : ''}
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <code className="truncate text-[12px]">{asset.key}</code>
            {state.data && hashBadge(state.data)}
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-fg-low">
            <span className="font-mono">{asset.contentType}</span>
            {asset.fileExtension && <span className="font-mono">{asset.fileExtension}</span>}
            {state.data && <span>{formatBytes(state.data.response.byteLength)}</span>}
            {state.data && state.data.redirects.length > 0 && (
              <Badge tone="warning">{state.data.redirects.length} redirect</Badge>
            )}
          </p>
          <p className="mt-0.5 truncate font-mono text-[10.5px] text-fg-low" title={asset.url}>
            {asset.url}
          </p>
        </div>

        <div className="flex shrink-0 gap-1">
          {state.status !== 'done' && (
            <Button onClick={onFetch} disabled={state.status === 'loading'}>
              {state.status === 'loading' ? 'Fetching…' : 'Fetch'}
            </Button>
          )}
          {state.data && (
            <Button onClick={() => setExpanded((value) => !value)}>{expanded ? 'Hide' : 'Details'}</Button>
          )}
        </div>
      </div>
      {expanded && state.data && (
        <div className="border-t border-line bg-ink-900 px-3 pb-3">
          <AssetDetails inspection={state.data} />
        </div>
      )}
    </li>
  );
}

export function AssetsPanel({
  manifest,
  extensions,
  config,
}: {
  manifest: ExpoManifest;
  extensions: ExpoExtensions | null;
  config: InspectorConfig;
}) {
  const [states, setStates] = useState<Record<string, AssetState>>({});
  const [autoFetch, setAutoFetch] = useState(true);
  const [query, setQuery] = useState('');
  // The probe lives here, not in the request bar: it is a property of the launch
  // asset download, and freezing it with the manifest made it silently inert.
  const [probeEnabled, setProbeEnabled] = useState(false);
  const [patchBase, setPatchBase] = useState(config.currentUpdateId);

  // A patch turns one update into another, so a base equal to the update being
  // served has nothing to describe. The native client skips the request entirely.
  const patchBaseIsSelf =
    patchBase.trim() !== '' && patchBase.trim().toLowerCase() === manifest.id.toLowerCase();
  const patchBaseIsUsable = patchBase.trim() !== '' && !patchBaseIsSelf;

  // A new manifest invalidates everything that was downloaded for the previous one.
  useEffect(() => {
    setStates({});
  }, [manifest.id]);

  const fetchOne = useCallback(
    async (asset: ExpoAsset) => {
      setStates((current) =>
        current[asset.key]?.status === 'loading' ? current : { ...current, [asset.key]: { status: 'loading' } }
      );
      try {
        // A patch only exists for the launch asset, and only relative to the
        // update the device already runs.
        const base =
          probeEnabled && asset.key === manifest.launchAsset?.key && patchBaseIsUsable
            ? patchBase.trim()
            : null;
        const data = await fetchAssetInspection(asset, config, extensions, manifest.id, base);
        setStates((current) => ({ ...current, [asset.key]: { status: 'done', data } }));
      } catch (error) {
        setStates((current) => ({
          ...current,
          [asset.key]: {
            status: 'done',
            data: {
              key: asset.key,
              url: asset.url,
              request: { headers: {} },
              redirects: [],
              response: {
                status: 0,
                statusText: '',
                headers: {},
                contentType: null,
                contentEncoding: null,
                byteLength: 0,
                durationMs: 0,
              },
              hash: { expected: asset.hash ?? null, actual: '', matches: null },
              error: (error as Error).message,
              preview: null,
              patch: null,
            },
          },
        }));
      }
    },
    [config, extensions, manifest.id, manifest.launchAsset?.key, probeEnabled, patchBase, patchBaseIsUsable]
  );

  const assets = useMemo(() => manifest.assets ?? [], [manifest.assets]);

  const fetchAll = useCallback(async () => {
    const pending = [manifest.launchAsset, ...assets].filter((asset) => asset && !states[asset.key]?.data);
    for (let i = 0; i < pending.length; i += CONCURRENCY) {
      await Promise.all(pending.slice(i, i + CONCURRENCY).map((asset) => fetchOne(asset)));
    }
  }, [assets, manifest.launchAsset, states, fetchOne]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return assets;
    return assets.filter(
      (asset) =>
        asset.key.toLowerCase().includes(needle) ||
        asset.contentType?.toLowerCase().includes(needle) ||
        asset.fileExtension?.toLowerCase().includes(needle)
    );
  }, [assets, query]);

  const done = Object.values(states).filter((state) => state.data);
  const mismatches = done.filter((state) => state.data?.hash.matches === false || state.data?.error).length;
  const launchState = states[manifest.launchAsset?.key] ?? { status: 'idle' as const };

  return (
    <div className="space-y-3">
      <Panel
        title="Launch asset (JS bundle)"
        subtitle={manifest.launchAsset?.key}
        actions={
          <>
            {launchState.data && hashBadge(launchState.data)}
            <Button
              variant="primary"
              onClick={() => fetchOne(manifest.launchAsset)}
              disabled={launchState.status === 'loading' || !manifest.launchAsset}
            >
              {launchState.status === 'loading'
                ? 'Downloading…'
                : launchState.data
                  ? 'Download again'
                  : 'Download bundle'}
            </Button>
          </>
        }
      >
        <div className="border-b border-line-subtle px-3.5 py-3">
          <Checkbox
            label={
              <>
                Request a bsdiff patch with{' '}
                <span className="font-mono text-fg-low">A-IM: bsdiff</span>
              </>
            }
            checked={probeEnabled}
            onChange={setProbeEnabled}
          />

          {probeEnabled && (
            <div className="mt-2.5 space-y-2 border-l border-line pl-3.5">
              <label className="block">
                <span className="wire-label mb-1 block">base update (expo-current-update-id)</span>
                <input
                  type="text"
                  value={patchBase}
                  placeholder="00000000-0000-0000-0000-000000000000"
                  onChange={(event) => setPatchBase(event.target.value)}
                  className="!max-w-md font-mono !text-[11.5px]"
                />
              </label>

              {patchBase.trim() === '' ? (
                <p className="flex items-start gap-1.5 text-[11.5px] text-warn">
                  <span aria-hidden>!</span>
                  No base update, so no probe. A patch is always relative to the update the device
                  already has, and the server needs to know which one.
                </p>
              ) : patchBaseIsSelf ? (
                <p className="flex items-start gap-1.5 text-[11.5px] text-warn">
                  <span aria-hidden>!</span>
                  This is the update being served, so there is nothing to patch. The native client
                  skips the patch request when the running and requested updates match. Use the
                  update the device is coming from.
                </p>
              ) : (
                <p className="text-[11px] leading-[1.5] text-fg-faint">
                  Downloading the bundle runs one extra request for the launch asset to measure what
                  the patch would have saved, then downloads it in full to verify the hash.
                </p>
              )}
            </div>
          )}
        </div>

        {launchState.data ? (
          <div className="px-3.5 pb-3.5">
            <AssetDetails inspection={launchState.data} />
          </div>
        ) : (
          <p className="p-3.5 font-mono text-[11px] break-all text-fg-low">
            {manifest.launchAsset?.url ?? 'No launch asset in this manifest.'}
          </p>
        )}
      </Panel>

      <Panel
        title={`Assets (${assets.length})`}
        subtitle={
          done.length > 0
            ? `${done.length} downloaded · ${mismatches} failing`
            : 'Hashes are verified against the manifest as each asset downloads.'
        }
        actions={
          <>
            <input
              type="text"
              value={query}
              placeholder="Filter…"
              onChange={(event) => setQuery(event.target.value)}
              className="!w-40 font-mono !text-[11.5px]"
            />
            <label className="flex items-center gap-1.5 px-1 text-[11px] text-fg-low">
              <input
                type="checkbox"
                checked={autoFetch}
                onChange={(event) => setAutoFetch(event.target.checked)}
                className="size-3.5 accent-[var(--accent)]"
              />
              auto
            </label>
            <Button onClick={() => void fetchAll()}>Fetch all</Button>
          </>
        }
      >
        {filtered.length === 0 ? (
          <p className="p-3 text-[12px] text-fg-low">No assets match this filter.</p>
        ) : (
          <ul>
            {filtered.map((asset) => (
              <AssetRow
                key={asset.key}
                asset={asset}
                state={states[asset.key] ?? { status: 'idle' }}
                onFetch={() => void fetchOne(asset)}
                autoFetch={autoFetch}
              />
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
