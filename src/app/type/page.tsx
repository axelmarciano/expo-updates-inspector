/**
 * Temporary type specimen. Renders the same fragments of the inspector in each
 * candidate stack so a face can be picked by eye rather than by description.
 * Delete this route once one is chosen.
 */
const CANDIDATES = [
  {
    id: 'system',
    name: 'System (applied now)',
    note: 'SF Pro + SF Mono here, Segoe + Consolas on Windows. What Postman, GitHub and Xcode do.',
    display: '-apple-system, BlinkMacSystemFont, sans-serif',
    sans: '-apple-system, BlinkMacSystemFont, sans-serif',
    mono: "ui-monospace, 'SF Mono', Menlo, monospace",
  },
  {
    id: 'plex',
    name: 'IBM Plex',
    note: 'Sans + Mono + Sans Condensed. Engineering, slightly institutional.',
    display: "'IBM Plex Sans Condensed'",
    sans: "'IBM Plex Sans'",
    mono: "'IBM Plex Mono'",
  },
  {
    id: 'fira',
    name: 'Fira',
    note: 'Fira Sans + Fira Mono. Mozilla. Warm, humanist, made for screens and code.',
    display: "'Fira Sans Condensed'",
    sans: "'Fira Sans'",
    mono: "'Fira Mono'",
  },
  {
    id: 'source',
    name: 'Source',
    note: 'Source Sans 3 + Source Code Pro. Adobe. Quiet, dense, reads like a real IDE.',
    display: "'Source Sans 3'",
    sans: "'Source Sans 3'",
    mono: "'Source Code Pro'",
  },
  {
    id: 'franklin',
    name: 'Libre Franklin + DM Mono',
    note: 'American gothic headings over a narrow, elegant mono. More editorial.',
    display: "'Libre Franklin'",
    sans: "'Libre Franklin'",
    mono: "'DM Mono'",
  },
  {
    id: 'archivo',
    name: 'Archivo + Azeret Mono',
    note: 'Grotesque with real bite over a geometric mono. The most opinionated.',
    display: "'Archivo'",
    sans: "'Archivo'",
    mono: "'Azeret Mono'",
  },
] as const;

const FONT_CSS =
  'https://fonts.googleapis.com/css2?' +
  [
    'family=IBM+Plex+Sans:wght@400;500;600',
    'family=IBM+Plex+Sans+Condensed:wght@500;600',
    'family=IBM+Plex+Mono:wght@400;500;600',
    'family=Fira+Sans:wght@400;500;600',
    'family=Fira+Sans+Condensed:wght@500;600',
    'family=Fira+Mono:wght@400;500;700',
    'family=Source+Sans+3:wght@400;500;600',
    'family=Source+Code+Pro:wght@400;500;600',
    'family=Libre+Franklin:wght@400;500;600',
    'family=DM+Mono:wght@400;500',
    'family=Archivo:wght@400;500;600',
    'family=Azeret+Mono:wght@400;500;600',
  ].join('&') +
  '&display=swap';

function Specimen({ candidate }: { candidate: (typeof CANDIDATES)[number] }) {
  const { display, sans, mono } = candidate;
  return (
    <section className="rounded-md border border-line bg-surface" style={{ fontFamily: sans }}>
      <header className="flex items-baseline gap-3 border-b border-line-subtle bg-chrome px-4 py-2.5">
        <h2 className="text-lg font-semibold text-fg-hi" style={{ fontFamily: display }}>
          {candidate.name}
        </h2>
        <p className="text-xs text-fg-low">{candidate.note}</p>
        <code className="ml-auto font-mono text-2xs text-fg-faint" style={{ fontFamily: mono }}>
          {candidate.id}
        </code>
      </header>

      {/* Request bar */}
      <div className="flex flex-wrap items-end gap-2 border-b border-line-subtle bg-chrome px-3 py-2.5">
        <span className="mb-1.5 text-xs font-semibold text-ok">GET</span>
        {[
          ['manifest url', 'https://u.expo.dev/0f1c2b3a-…', '300px'],
          ['expo-runtime-version', '1.0.0', '150px'],
          ['expo-channel-name', 'production', '150px'],
        ].map(([label, value, width]) => (
          <label key={label} className="block" style={{ width }}>
            <span className="mb-1 block text-2xs text-fg-faint" style={{ fontFamily: mono }}>
              {label}
            </span>
            <span
              className="block truncate rounded-xs border border-line bg-surface px-2 py-[5px] text-sm text-fg-hi"
              style={{ fontFamily: mono }}
            >
              {value}
            </span>
          </label>
        ))}
        <span className="rounded-xs bg-accent px-2.5 py-1.5 text-sm font-semibold text-white">
          Fetch manifest
        </span>
      </div>

      {/* Response strip */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line-subtle px-3.5 py-2.5">
        <span className="text-xs font-semibold text-ok">GET</span>
        <span className="min-w-0 flex-1 truncate text-sm text-fg-hi" style={{ fontFamily: mono }}>
          https://u.expo.dev/0f1c2b3a-4d5e-6f70-8192-a3b4c5d6e7f8
        </span>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ok">
          <span className="status-dot" />
          200 <span className="font-normal">OK</span>
        </span>
        <span className="badge badge-success">update available</span>
        <span className="badge badge-neutral">3 parts</span>
        <span className="badge badge-warning">no expo-protocol-version</span>
      </div>

      {/* Headers table */}
      <div className="px-3.5 py-3">
        <table
          className="w-full table-fixed border-collapse text-sm"
          style={{ fontFamily: mono }}
        >
          <tbody>
            {[
              ['expo-protocol-version', '1'],
              ['expo-sfv-version', '0'],
              ['expo-manifest-filters', 'branchname="production"'],
              ['content-type', 'multipart/mixed; boundary=--0xKhTmLbOuNdArY'],
            ].map(([key, value]) => (
              <tr key={key} className="border-b border-line-subtle/70 last:border-b-0">
                <td className="w-[34%] py-[5px] pr-4 text-fg-low">{key}</td>
                <td className="py-[5px] break-words text-fg-mid">{value}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-3 max-w-2xl text-base text-fg-mid">
          This web tool fetches the manifest and assets served by an expo-updates server so you can
          troubleshoot your OTA updates. The request runs server-side, so the protocol headers,
          every redirect hop and the raw multipart body are all visible.
        </p>
      </div>
    </section>
  );
}

export default function TypeSpecimen() {
  return (
    <>
      <link rel="stylesheet" href={FONT_CSS} />
      <div className="mx-auto max-w-4xl space-y-6 px-6 py-10">
        <h1 className="font-display text-2xl font-semibold text-fg-hi">Type specimen</h1>
        <p className="text-base text-fg-mid">
          Same fragments, five stacks. Tell me which one and I will wire it into the app and delete
          this route.
        </p>
        {CANDIDATES.map((candidate) => (
          <Specimen key={candidate.id} candidate={candidate} />
        ))}
      </div>
    </>
  );
}
