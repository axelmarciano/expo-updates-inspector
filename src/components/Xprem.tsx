/**
 * xprem brand lockup and credit. The wordmark is typeset (Space Grotesk plus
 * the azure→indigo brand dot), matching the one on the xprem site.
 */

export const XPREM_URL =
  'https://www.xprem.dev/?utm_source=expo-updates-inspector&utm_medium=referral&utm_campaign=oss-tools';

export function Wordmark({ size = 20 }: { size?: number }) {
  const dot = Math.round(size * 0.24);
  return (
    <span
      className="inline-flex items-end font-display leading-none font-semibold text-fg-hi"
      style={{ fontSize: size, letterSpacing: '-0.03em' }}
    >
      xprem
      <span
        aria-hidden
        className="rounded-full"
        style={{
          width: dot,
          height: dot,
          background: 'var(--accent-dot)',
          marginLeft: Math.round(size * 0.09),
          marginBottom: Math.round(size * 0.06),
        }}
      />
    </span>
  );
}

/** Compact credit for the app header. */
export function XpremCredit() {
  return (
    <a
      href={XPREM_URL}
      target="_blank"
      rel="noreferrer"
      className="group flex items-center gap-2.5 rounded-sm border border-line px-3 py-1.5 transition-colors duration-150 hover:border-line-strong"
    >
      <span className="hidden text-[11.5px] text-fg-faint sm:inline">Made by the</span>
      <Wordmark size={15} />
      <span className="hidden text-[11.5px] text-fg-faint sm:inline">team</span>
      <span className="hidden h-3.5 w-px bg-line lg:block" />
      <span className="hidden text-[11.5px] text-fg-low transition-colors duration-150 group-hover:text-fg-mid lg:inline">
        The OSS self-hosted OTA updates server for Expo apps
      </span>
      <span className="text-[11px] text-fg-faint transition-colors duration-150 group-hover:text-blue-300">
        ↗
      </span>
    </a>
  );
}

/** Fuller card, shown in the empty state where there is room to sell it. */
export function XpremPitch() {
  return (
    <a
      href={XPREM_URL}
      target="_blank"
      rel="noreferrer"
      className="group block rounded-lg border border-line bg-ink-950 p-5 text-left transition-colors duration-150 hover:border-blue-500/45"
      style={{
        backgroundImage: 'radial-gradient(118% 88% at 50% -30%, rgba(76, 141, 242, 0.10), transparent 62%)',
      }}
    >
      <span className="eyebrow">Made by the xprem team</span>
      {/* The wordmark is inline-flex, so it flows inside the sentence and the
          line wraps around it instead of leaving it stranded beside a block. */}
      <p className="mt-3 font-display text-[16.5px] leading-[1.45] font-medium tracking-[-0.02em] text-fg-hi">
        <Wordmark size={21} />
        <span className="ml-1.5">is the OSS self-hosted OTA updates server for Expo apps</span>
      </p>
      <p className="mt-2.5 text-[13px] leading-[1.65] text-fg-low">
        It serves the same protocol this tool inspects, from your own infrastructure.
      </p>
      <p className="mt-3.5 text-[13px] font-medium text-blue-300 transition-colors duration-150 group-hover:text-blue-400">
        xprem.dev →
      </p>
    </a>
  );
}
