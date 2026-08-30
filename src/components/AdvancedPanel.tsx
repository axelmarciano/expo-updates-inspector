'use client';

import type { InspectorConfig } from '@/lib/inspector-config';
import { KeyValueEditor } from './KeyValueEditor';
import { Badge, Checkbox, Field } from './ui';

function Group({
  title,
  badge,
  children,
}: {
  title: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0">
      <h3 className="mb-2.5 flex items-center gap-2 border-b border-line-subtle pb-1.5">
        <span className="font-display text-[12.5px] font-medium text-fg-hi">{title}</span>
        {badge}
      </h3>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

/**
 * Everything past the four fields in the request bar. Laid out full width so the
 * key/value editors have room, rather than crammed into a sidebar column.
 */
export function AdvancedPanel({
  config,
  onChange,
}: {
  config: InspectorConfig;
  onChange: (config: InspectorConfig) => void;
}) {
  function set<K extends keyof InspectorConfig>(key: K, value: InspectorConfig[K]) {
    onChange({ ...config, [key]: value });
  }

  function setCodeSigning<K extends keyof InspectorConfig['codeSigning']>(
    key: K,
    value: InspectorConfig['codeSigning'][K]
  ) {
    onChange({ ...config, codeSigning: { ...config.codeSigning, [key]: value } });
  }

  return (
    <div className="max-h-[52vh] shrink-0 overflow-y-auto border-b border-line bg-ink-950 px-3 py-4">
      <div className="grid gap-6 lg:grid-cols-2 2xl:grid-cols-4">
        <Group title="Client identity">
          <Field label="eas-client-id" wire hint="A random UUID is generated per request when empty.">
            <input
              type="text"
              value={config.easClientId}
              placeholder="(random UUID)"
              onChange={(event) => set('easClientId', event.target.value)}
              className="font-mono !text-[11.5px]"
            />
          </Field>
          <Field label="expo-updates-environment" wire>
            <input
              type="text"
              value={config.updatesEnvironment}
              onChange={(event) => set('updatesEnvironment', event.target.value)}
              className="font-mono !text-[11.5px]"
            />
          </Field>
          <Field
            label="expo-protocol-version"
            wire
            hint={config.protocolVersion === '0' ? 'Version 0 ignores directives.' : undefined}
          >
            <select
              value={config.protocolVersion}
              onChange={(event) => set('protocolVersion', event.target.value as '0' | '1')}
              className="font-mono !text-[11.5px]"
            >
              <option value="1">1</option>
              <option value="0">0 (compatibility)</option>
            </select>
          </Field>
        </Group>

        <Group title="Update state">
          <Field label="expo-current-update-id" wire hint="The update the client is running.">
            <input
              type="text"
              value={config.currentUpdateId}
              onChange={(event) => set('currentUpdateId', event.target.value)}
              className="font-mono !text-[11.5px]"
            />
          </Field>
          <Field label="expo-embedded-update-id" wire hint="The update bundled into the binary.">
            <input
              type="text"
              value={config.embeddedUpdateId}
              onChange={(event) => set('embeddedUpdateId', event.target.value)}
              className="font-mono !text-[11.5px]"
            />
          </Field>
          <Field label="expo-recent-failed-update-ids" wire hint="Comma separated; sent as an SFV list.">
            <input
              type="text"
              value={config.recentFailedUpdateIds}
              onChange={(event) => set('recentFailedUpdateIds', event.target.value)}
              className="font-mono !text-[11.5px]"
            />
          </Field>
          <div className="border-t border-line-subtle pt-3">
            <Checkbox
              label={
                <>
                  Probe the launch asset with{' '}
                  <span className="font-mono text-fg-low">A-IM: bsdiff</span>
                </>
              }
              checked={config.probeBsdiff}
              onChange={(checked) => set('probeBsdiff', checked)}
            />
            <p className="mt-1.5 text-[11px] leading-[1.5] text-fg-faint">
              {config.currentUpdateId.trim() === ''
                ? 'Needs expo-current-update-id: a patch is always relative to the update the device already has.'
                : 'Sends one extra request for the launch asset and checks whether a device would accept the patch.'}
            </p>
          </div>
        </Group>

        <Group title="Headers" badge={<Badge>{config.customHeaders.length} custom</Badge>}>
          <Field label="Custom headers" hint="Applied last, so they override the protocol headers.">
            <KeyValueEditor
              entries={config.customHeaders}
              onChange={(entries) => set('customHeaders', entries)}
            />
          </Field>
          <Field label="expo-extra-params" wire hint="Serialized into one SFV dictionary header.">
            <KeyValueEditor entries={config.extraParams} onChange={(entries) => set('extraParams', entries)} />
          </Field>
          <Field
            label="Stored server-defined headers"
            hint="What a client replays from a previous response's expo-server-defined-headers."
          >
            <KeyValueEditor
              entries={config.serverDefinedHeaders}
              onChange={(entries) => set('serverDefinedHeaders', entries)}
            />
          </Field>
        </Group>

        <Group
          title="Code signing"
          badge={config.codeSigning.enabled ? <Badge tone="accent">on</Badge> : <Badge>off</Badge>}
        >
          <Checkbox
            label={
              <>
                Send <span className="font-mono text-fg-low">expo-expect-signature</span> and verify the
                response
              </>
            }
            checked={config.codeSigning.enabled}
            onChange={(checked) => setCodeSigning('enabled', checked)}
          />
          {config.codeSigning.enabled && (
            <>
              <Field label="Embedded certificate (PEM)" hint="The trusted root, as embedded in the app.">
                <textarea
                  rows={5}
                  value={config.codeSigning.certificatePem}
                  placeholder="-----BEGIN CERTIFICATE-----"
                  onChange={(event) => setCodeSigning('certificatePem', event.target.value)}
                  className="resize-y font-mono !text-[10.5px] !leading-[1.5]"
                />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="keyid" wire>
                  <input
                    type="text"
                    value={config.codeSigning.keyId}
                    onChange={(event) => setCodeSigning('keyId', event.target.value)}
                    className="font-mono !text-[11.5px]"
                  />
                </Field>
                <Field label="alg" wire>
                  <input
                    type="text"
                    value={config.codeSigning.algorithm}
                    onChange={(event) => setCodeSigning('algorithm', event.target.value)}
                    className="font-mono !text-[11.5px]"
                  />
                </Field>
              </div>
              <Checkbox
                label={
                  <>
                    Trust the response&apos;s{' '}
                    <span className="font-mono text-fg-low">certificate_chain</span> part
                  </>
                }
                checked={config.codeSigning.includeManifestResponseCertificateChain}
                onChange={(checked) => setCodeSigning('includeManifestResponseCertificateChain', checked)}
              />
              <Checkbox
                label="Allow unsigned responses"
                checked={config.codeSigning.allowUnsignedManifests}
                onChange={(checked) => setCodeSigning('allowUnsignedManifests', checked)}
              />
            </>
          )}
        </Group>
      </div>
    </div>
  );
}
