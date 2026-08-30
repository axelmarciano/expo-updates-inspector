/**
 * xprem brand lockup and credit. The wordmark keeps the brand face (Space
 * Grotesk) and the azure to indigo brand dot, so it reads the same here as it
 * does on the xprem site. The chip around it belongs to this page, though: a
 * navy block dropped into a paper interface reads as a foreign object.
 */

const XPREM_BLUE = '#2a5fd0';

export const XPREM_URL =
  'https://www.xprem.dev/?utm_source=expo-updates-inspector&utm_medium=referral&utm_campaign=oss-tools';

export function Wordmark({ size = 20 }: { size?: number }) {
  const dot = Math.round(size * 0.24);
  return (
    <span
      className="inline-flex items-end font-wordmark leading-none font-semibold text-fg-hi"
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
      className="xprem-credit group flex items-center gap-2 rounded-sm px-2.5 py-1.5 transition-colors duration-150"
    >
      <span className="hidden text-xs text-fg-low sm:inline">Made by the</span>
      <Wordmark size={14} />
      <span className="hidden text-xs text-fg-low sm:inline">team</span>
      <span className="hidden h-3 w-px bg-line lg:block" />
      <span className="hidden text-xs text-fg-low lg:inline">
        The OSS self-hosted OTA updates server for Expo apps
      </span>
      <span
        className="text-xs transition-colors duration-150"
        style={{ color: XPREM_BLUE }}
        aria-hidden
      >
        ↗
      </span>
    </a>
  );
}
