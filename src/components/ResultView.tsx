'use client';

import { useState, type ReactNode } from 'react';

import type { CodeSigningResult, ExpoManifest, ManifestInspectionResult } from '@/lib/expo-updates/types';
import type { InspectorConfig } from '@/lib/inspector-config';
import { AssetsPanel } from './AssetsPanel';
import { JsonViewer } from './JsonViewer';
import { TextViewer } from './TextViewer';
import {
  Badge,
  Collapsible,
  CopyButton,
  KeyValueTable,
  Panel,
  formatBytes,
  formatDuration,
  statusTone,
  type Tone,
} from './ui';

const TABS = ['Overview', 'Manifest', 'Assets', 'Signing', 'Raw'] as const;
type Tab = (typeof TABS)[number];

/** Request headers that come from the protocol rather than from the user. */
const PROTOCOL_HEADERS = new Set([
  'accept',
  'expo-platform',
  'expo-protocol-version',
  'expo-api-version',
  'expo-updates-environment',
  'expo-json-error',
  'eas-client-id',
  'expo-runtime-version',
  'expo-expect-signature',
]);

/** One metric in the response strip. Values are self-describing, so the strip
 *  reads as a sentence and carries no labels. */
function Metric({ children, muted = false }: { children: ReactNode; muted?: boolean }) {
  return (
    <span className={`font-mono text-[11.5px] ${muted ? 'text-fg-faint' : 'text-fg-mid'}`}>{children}</span>
  );
}

function Separator() {
  return <span className="text-fg-faint/60" aria-hidden>·</span>;
}

/** How fresh the update the server picked actually is: "3 min ago", "in 2 h". */
function relativeTime(iso: string): string {
  const deltaMs = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(deltaMs)) return 'unknown date';

  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['second', 1000],
    ['minute', 60_000],
    ['hour', 3_600_000],
    ['day', 86_400_000],
    ['month', 2_592_000_000],
    ['year', 31_536_000_000],
  ];
  const formatter = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });
  let [unit, ms] = units[0];
  for (const [candidateUnit, candidateMs] of units) {
    if (Math.abs(deltaMs) >= candidateMs) [unit, ms] = [candidateUnit, candidateMs];
  }
  return formatter.format(Math.round(deltaMs / ms), unit);
}

/** The identity of the update the server returned, which is what to read first. */
function UpdateIdentity({ manifest }: { manifest: ExpoManifest }) {
  return (
    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 border-b border-line-subtle px-3.5 py-2.5">
      <span className="wire-label shrink-0">update</span>
      <code className="font-mono text-[12.5px] text-blue-300 select-all">{manifest.id}</code>
      <CopyButton value={manifest.id} label="⧉" />
      <Separator />
      <Metric>rv {manifest.runtimeVersion}</Metric>
      <Separator />
      <Metric muted>{relativeTime(manifest.createdAt)}</Metric>
      {Object.entries(manifest.metadata ?? {}).map(([key, value]) => (
        <span key={key} className="contents">
          <Separator />
          <Metric muted>
            {key} <span className="text-fg-mid">{String(value)}</span>
          </Metric>
        </span>
      ))}
    </div>
  );
}

/**
 * The body an update server returns with a 4xx or 5xx. EAS puts the actionable
 * part there (which header is missing, which runtime version it knows about),
 * so it gets its own panel rather than being buried in the raw tab.
 */
function ServerError({
  error,
  status,
}: {
  error: NonNullable<ManifestInspectionResult['serverError']>;
  status: number;
}) {
  const links = [...error.body.matchAll(/https?:\/\/[^\s"'<>)]+/g)].map((match) => match[0]);

  return (
    <section className="overflow-hidden rounded-md border border-danger/40 bg-danger-tint">
      <header className="flex items-center gap-2.5 border-b border-danger/25 px-3.5 py-2.5">
        <Badge tone="danger">HTTP {status}</Badge>
        <h2 className="font-display text-[13.5px] font-medium text-danger">
          The server refused the request
        </h2>
        <span className="ml-auto font-mono text-[10.5px] text-fg-faint">
          {error.contentType ?? 'no content-type'}
        </span>
      </header>

      <div className="px-3.5 py-3">
        {error.json !== null ? (
          <JsonViewer value={error.json} defaultDepth={4} />
        ) : (
          <pre className="max-h-64 overflow-auto font-mono text-[11.5px] leading-[1.6] break-words whitespace-pre-wrap text-fg-mid">
            {error.body || '(empty body)'}
          </pre>
        )}

        {links.length > 0 && (
          <p className="mt-2.5 flex flex-wrap gap-3">
            {links.map((link) => (
              <a
                key={link}
                href={link}
                target="_blank"
                rel="noreferrer"
                className="text-[11.5px] text-blue-300 underline decoration-dotted"
              >
                {link} ↗
              </a>
            ))}
          </p>
        )}
      </div>
    </section>
  );
}

function signingTone(result: CodeSigningResult): Tone {
  if (result.result === 'valid') return result.projectInformationMatches === false ? 'warning' : 'success';
  if (result.result === 'invalid') return 'danger';
  return 'neutral';
}

function SigningResult({ title, result }: { title: string; result: CodeSigningResult }) {
  return (
    <Panel title={title} actions={<Badge tone={signingTone(result)}>{result.result}</Badge>}>
      <div className="p-3">
        {result.result === 'skipped' && <p className="text-[12px] text-fg-low">{result.reason}</p>}
        {result.result === 'invalid' && (
          <p className="font-mono text-[11.5px] text-danger">{result.error}</p>
        )}
        {result.result === 'valid' && (
          <KeyValueTable
            entries={[
              ['keyid', result.info.keyId],
              ['alg', result.info.algorithm],
              ['certificate chain', result.chainSubjects.join(' → ')],
              [
                'expoProjectInformation',
                result.expoProjectInformation
                  ? `${result.expoProjectInformation.projectId} / ${result.expoProjectInformation.scopeKey}`
                  : '(none, so the certificate is valid for all projects)',
              ],
              [
                'matches response',
                result.projectInformationMatches === null ? 'n/a' : String(result.projectInformationMatches),
              ],
            ]}
          />
        )}
        {result.result !== 'valid' && 'info' in result && result.info && (
          <div className="mt-2">
            <KeyValueTable
              entries={[
                ['keyid', result.info.keyId],
                ['alg', result.info.algorithm],
              ]}
            />
          </div>
        )}
      </div>
    </Panel>
  );
}

export function ResultView({
  result,
  config,
}: {
  result: ManifestInspectionResult;
  config: InspectorConfig;
}) {
  const [tab, setTab] = useState<Tab>('Overview');
  const manifest = result.manifest?.parsed ?? null;
  const extra = manifest?.extra as { eas?: { projectId?: string }; scopeKey?: string } | undefined;
  const easProjectId = extra?.eas?.projectId ?? null;
  const scopeKey = extra?.scopeKey ?? null;

  const outcome = result.protocol.isNoOp
    ? { label: 'no-op', tone: 'neutral' as Tone }
    : result.directive
      ? { label: `directive · ${result.directive.parsed?.type ?? 'unknown'}`, tone: 'warning' as Tone }
      : manifest
        ? { label: 'update available', tone: 'success' as Tone }
        : { label: 'no update', tone: 'danger' as Tone };

  const summary = (
    <div className="rounded-md border border-line bg-ink-950">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line-subtle px-3.5 py-2.5">
        <span className="font-mono text-[10.5px] tracking-[0.14em] text-fg-faint">GET</span>
        <span className="min-w-0 flex-1 truncate font-mono text-[12px] text-fg-hi" title={result.response.url}>
          {result.response.url}
        </span>
        <Badge tone={statusTone(result.response.status)}>
          {result.response.status} {result.response.statusText}
        </Badge>
        <Badge tone={outcome.tone}>{outcome.label}</Badge>
      </div>
      {manifest && <UpdateIdentity manifest={manifest} />}
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-3.5 py-2">
        <Metric>{formatDuration(result.response.durationMs)}</Metric>
        <Separator />
        <Metric>{formatBytes(result.response.byteLength)}</Metric>
        <Separator />
        <Metric muted={result.protocol.protocolVersion === null}>
          {result.protocol.protocolVersion === null
            ? 'no expo-protocol-version'
            : `protocol v${result.protocol.protocolVersion}`}
        </Metric>
        <Separator />
        <Metric muted={result.redirects.length === 0}>
          {result.redirects.length === 0
            ? 'no redirect'
            : `${result.redirects.length} redirect${result.redirects.length > 1 ? 's' : ''}`}
        </Metric>
        {result.parts && (
          <>
            <Separator />
            <Metric muted={result.parts.length === 0}>
              {result.parts.length} multipart {result.parts.length === 1 ? 'part' : 'parts'}
            </Metric>
          </>
        )}
        {manifest && (
          <>
            <Separator />
            <Metric>{(manifest.assets ?? []).length + 1} assets</Metric>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="space-y-3 px-3 pt-3">
        {summary}
        {result.serverError && <ServerError error={result.serverError} status={result.response.status} />}
      </div>

      <nav className="flex gap-1 border-b border-line px-3 pt-3">
        {TABS.map((name) => {
          const disabled = (name === 'Assets' && !manifest) || (name === 'Manifest' && !result.manifest);
          return (
            <button
              key={name}
              type="button"
              disabled={disabled}
              onClick={() => setTab(name)}
              className={`relative -mb-px border-b px-3 py-2 text-[12.5px] font-medium transition-colors duration-150 disabled:opacity-30 ${
                tab === name
                  ? 'border-blue-500 text-fg-hi'
                  : 'border-transparent text-fg-low hover:text-fg-mid'
              }`}
            >
              {name}
              {name === 'Assets' && manifest && (
                <span className="ml-1.5 font-mono text-[10.5px] text-fg-faint">
                  {(manifest.assets ?? []).length + 1}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3">
        {result.warnings.length > 0 && (
          <ul className="space-y-1">
            {result.warnings.map((warning, index) => (
              <li
                key={index}
                className="rounded-md border border-warn/30 bg-warn-tint px-3 py-2 text-[12px] text-warn"
              >
                {warning}
              </li>
            ))}
          </ul>
        )}

        {tab === 'Overview' && (
          <>
            {manifest && (
              <Panel
                title="Update"
                subtitle={`Served for ${config.platform}${
                  config.channelName ? ` · channel ${config.channelName}` : ''
                }`}
                actions={<CopyButton value={manifest.id} label="Copy ID" />}
              >
                <div className="p-3.5">
                  <KeyValueTable
                    entries={[
                      ['id', manifest.id],
                      [
                        'createdAt',
                        `${manifest.createdAt}  (${relativeTime(manifest.createdAt)})`,
                      ],
                      ['runtimeVersion', manifest.runtimeVersion],
                      ...Object.entries(manifest.metadata ?? {}).map(
                        ([key, value]) => [`metadata.${key}`, String(value)] as [string, string]
                      ),
                      ...(easProjectId ? ([['extra.eas.projectId', easProjectId]] as [string, string][]) : []),
                      ...(scopeKey ? ([['extra.scopeKey', scopeKey]] as [string, string][]) : []),
                      ['launchAsset.key', manifest.launchAsset?.key ?? 'n/a'],
                      ['launchAsset.hash', manifest.launchAsset?.hash ?? 'n/a'],
                      ['assets', `${(manifest.assets ?? []).length} + 1 launch asset`],
                    ]}
                    highlight={(key) => key === 'id'}
                  />
                </div>
              </Panel>
            )}

            {result.redirects.length > 0 && (
              <Panel title={`Redirect chain (${result.redirects.length})`}>
                <ol className="divide-y divide-line">
                  {result.redirects.map((hop, index) => (
                    <li key={index} className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <Badge tone={statusTone(hop.status)}>
                          {hop.status} {hop.statusText}
                        </Badge>
                        <span className="text-[11px] text-fg-low">{formatDuration(hop.durationMs)}</span>
                      </div>
                      <p className="mt-1 font-mono text-[11px] break-all text-fg-low">{hop.url}</p>
                      <p className="font-mono text-[11px] break-all text-blue-300">→ {hop.location}</p>
                    </li>
                  ))}
                  <li className="px-3 py-2">
                    <Badge tone={statusTone(result.response.status)}>{result.response.status}</Badge>
                    <p className="mt-1 font-mono text-[11px] break-all">{result.response.url}</p>
                  </li>
                </ol>
              </Panel>
            )}

            <Panel title="Decoded protocol headers">
              <div className="p-3">
                <KeyValueTable
                  entries={[
                    ['expo-protocol-version', String(result.protocol.protocolVersion ?? '(absent)')],
                    ['expo-sfv-version', result.protocol.sfvVersion ?? '(absent)'],
                  ]}
                />
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <div>
                    <h3 className="wire-label mb-1.5">expo-manifest-filters</h3>
                    {result.protocol.manifestFilters ? (
                      <KeyValueTable
                        entries={Object.entries(result.protocol.manifestFilters).map(
                          ([key, value]) => [key, String(value)] as [string, string]
                        )}
                      />
                    ) : (
                      <p className="text-[12px] text-fg-low">Not sent</p>
                    )}
                  </div>
                  <div>
                    <h3 className="wire-label mb-1.5">expo-server-defined-headers</h3>
                    {result.protocol.serverDefinedHeaders ? (
                      <KeyValueTable
                        entries={Object.entries(result.protocol.serverDefinedHeaders).map(
                          ([key, value]) => [key, String(value)] as [string, string]
                        )}
                      />
                    ) : (
                      <p className="text-[12px] text-fg-low">Not sent</p>
                    )}
                  </div>
                </div>
              </div>
            </Panel>

            {result.directive && (
              <Panel
                title="Directive"
                actions={<Badge tone={signingTone(result.directive.codeSigning)}>{result.directive.codeSigning.result}</Badge>}
              >
                <div className="p-3">
                  {result.directive.parseError ? (
                    <p className="font-mono text-[11.5px] text-danger">{result.directive.parseError}</p>
                  ) : (
                    <>
                      <p className="mb-2">
                        <Badge tone="accent">{result.directive.parsed?.type}</Badge>
                      </p>
                      <JsonViewer value={result.directive.parsed} defaultDepth={3} />
                    </>
                  )}
                </div>
              </Panel>
            )}

            <Panel title={`Request headers (${Object.keys(result.request.headers).length})`}>
              <div className="p-3">
                <KeyValueTable
                  entries={result.request.headers}
                  highlight={(key) => !PROTOCOL_HEADERS.has(key.toLowerCase())}
                />
                <p className="mt-2 text-[11px] text-fg-low">Highlighted rows are not part of the base protocol.</p>
              </div>
            </Panel>

            <Panel title={`Response headers (${Object.keys(result.response.headers).length})`}>
              <div className="p-3">
                <KeyValueTable
                  entries={result.response.headers}
                  highlight={(key) => key.toLowerCase().startsWith('expo-')}
                />
              </div>
            </Panel>

            {result.parts && (
              <Panel title={`Multipart parts (${result.parts.length})`}>
                {result.parts.length === 0 ? (
                  <p className="p-3 text-[12px] text-fg-low">
                    Zero parts. The spec treats this as a no-op response.
                  </p>
                ) : (
                  result.parts.map((part, index) => (
                    <Collapsible
                      key={index}
                      title={part.name || '(unnamed part)'}
                      badge={<Badge>{formatBytes(part.byteLength)}</Badge>}
                    >
                      <KeyValueTable entries={part.headers} />
                    </Collapsible>
                  ))
                )}
              </Panel>
            )}
          </>
        )}

        {tab === 'Manifest' && result.manifest && (
          <>
            {result.manifest.parseError && (
              <Panel title="Parse error">
                <p className="p-3 font-mono text-[11.5px] text-danger">{result.manifest.parseError}</p>
              </Panel>
            )}
            <Panel title="Manifest body" actions={<CopyButton value={result.manifest.raw} label="Copy JSON" />}>
              <div className="max-h-[70vh] overflow-auto p-3">
                <JsonViewer value={manifest} defaultDepth={2} />
              </div>
            </Panel>
            {result.extensions && (
              <Panel title="Extensions">
                <div className="max-h-96 overflow-auto p-3">
                  <JsonViewer value={result.extensions} defaultDepth={1} />
                </div>
              </Panel>
            )}
          </>
        )}

        {tab === 'Assets' && manifest && (
          <AssetsPanel manifest={manifest} extensions={result.extensions} config={config} />
        )}

        {tab === 'Signing' && (
          <>
            {result.manifest && <SigningResult title="Manifest signature" result={result.manifest.codeSigning} />}
            {result.directive && <SigningResult title="Directive signature" result={result.directive.codeSigning} />}
            <Panel
              title="certificate_chain part"
              actions={result.certificateChain ? <CopyButton value={result.certificateChain} label="Copy PEM" /> : undefined}
            >
              {result.certificateChain ? (
                <pre className="max-h-96 overflow-auto p-3 font-mono text-[10.5px] break-all whitespace-pre-wrap">
                  {result.certificateChain}
                </pre>
              ) : (
                <p className="p-3 text-[12px] text-fg-low">The response did not include a certificate chain.</p>
              )}
            </Panel>
          </>
        )}

        {tab === 'Raw' && (
          <Panel title="Raw response body">
            <TextViewer
              text={result.rawBody ?? result.manifest?.raw ?? '(empty body)'}
              byteLength={result.response.byteLength}
              fileName="expo-update-response.txt"
            />
          </Panel>
        )}
      </div>
    </div>
  );
}
