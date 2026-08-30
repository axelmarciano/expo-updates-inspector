import { capabilities, faq } from '@/lib/seo';
import { XPREM_URL, XpremPitch } from './Xprem';

/**
 * The landing content, shown until a request has been run. It is also what a
 * crawler sees, so it is real prose rather than a placeholder.
 */
export function AboutContent() {
  return (
    <article className="mx-auto w-full max-w-3xl space-y-8 py-10">
      <header>
        <h2 className="font-display text-[26px] leading-[1.15] font-medium tracking-[-0.03em] text-fg-hi">
          Expo-Updates Inspector
        </h2>
        <p className="mt-3 max-w-2xl text-[14px] leading-[1.7] text-fg-mid">
          This web tool fetches the manifest and assets served by an expo-updates server so you can
          troubleshoot your OTA updates. Enter a manifest URL, a platform and a runtime version above.
          The request runs server-side, so the protocol headers, every redirect hop and the raw
          multipart body are all visible. A browser exposes none of that on a cross-origin request.
        </p>
      </header>

      <XpremPitch />

      <section>
        <h3 className="font-display text-[15px] font-medium tracking-[-0.02em] text-fg-hi">
          What it checks
        </h3>
        <ul className="mt-3 grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {capabilities.map((capability) => (
            <li key={capability.title}>
              <h4 className="text-[13px] font-medium text-fg-hi">{capability.title}</h4>
              <p className="mt-1 text-[12.5px] leading-[1.6] text-fg-low">{capability.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <section>
        <h3 className="font-display text-[15px] font-medium tracking-[-0.02em] text-fg-hi">
          Questions
        </h3>
        <dl className="mt-3 divide-y divide-line-subtle border-y border-line-subtle">
          {faq.map((entry) => (
            <div key={entry.question} className="py-3">
              <dt className="text-[13px] font-medium text-fg-hi">{entry.question}</dt>
              <dd className="mt-1 text-[12.5px] leading-[1.65] text-fg-low">{entry.answer}</dd>
            </div>
          ))}
        </dl>
      </section>

      <footer className="flex flex-wrap gap-x-5 gap-y-2 text-[12px] text-fg-low">
        <a
          href="https://docs.expo.dev/technical-specs/expo-updates-1/"
          target="_blank"
          rel="noreferrer"
          className="hover:text-fg-hi"
        >
          Expo Updates v1 specification
        </a>
        <a
          href="https://github.com/expo/expo/tree/main/packages/expo-updates"
          target="_blank"
          rel="noreferrer"
          className="hover:text-fg-hi"
        >
          expo-updates reference client
        </a>
        <a href={XPREM_URL} target="_blank" rel="noreferrer" className="hover:text-fg-hi">
          xprem, the OSS self-hosted OTA updates server
        </a>
      </footer>
    </article>
  );
}
