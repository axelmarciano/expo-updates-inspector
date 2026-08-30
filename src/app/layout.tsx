import type { Metadata } from 'next';
import { Geist, JetBrains_Mono, Space_Grotesk } from 'next/font/google';

import { description, faq, siteName, siteUrl, tagline, xpremUrl } from '@/lib/seo';
import './globals.css';

const grotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-grotesk',
  display: 'swap',
});

const geist = Geist({ subsets: ['latin'], variable: '--font-geist', display: 'swap' });

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--font-jbmono',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${siteName}: debug EAS Update and expo-updates manifests`,
    template: `%s | ${siteName}`,
  },
  description,
  applicationName: siteName,
  keywords: [
    'expo updates',
    'expo-updates',
    'EAS Update',
    'OTA updates',
    'expo manifest',
    'expo updates debugger',
    'expo updates inspector',
    'expo-channel-name',
    'expo-runtime-version',
    'expo code signing',
    'React Native OTA',
    'self-hosted expo updates server',
  ],
  authors: [{ name: 'xprem', url: xpremUrl }],
  creator: 'xprem',
  publisher: 'xprem',
  alternates: { canonical: '/' },
  openGraph: {
    type: 'website',
    url: siteUrl,
    siteName,
    title: `${siteName}: debug EAS Update and expo-updates manifests`,
    description: tagline,
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: `${siteName}: debug EAS Update and expo-updates manifests`,
    description: tagline,
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, 'max-image-preview': 'large', 'max-snippet': -1 },
  },
  category: 'technology',
};

/**
 * Structured data. The FAQ entries come from the same module the page renders,
 * so the markup and the rich result can never drift apart.
 */
const structuredData = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebApplication',
      '@id': `${siteUrl}/#app`,
      name: siteName,
      url: siteUrl,
      description,
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Any',
      browserRequirements: 'Requires JavaScript',
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
      author: { '@type': 'Organization', name: 'xprem', url: xpremUrl },
    },
    {
      '@type': 'FAQPage',
      '@id': `${siteUrl}/#faq`,
      mainEntity: faq.map((entry) => ({
        '@type': 'Question',
        name: entry.question,
        acceptedAnswer: { '@type': 'Answer', text: entry.answer },
      })),
    },
  ],
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${grotesk.variable} ${geist.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(structuredData) }}
        />
        {children}
      </body>
    </html>
  );
}
