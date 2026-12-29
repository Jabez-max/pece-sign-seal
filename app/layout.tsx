import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import './globals.css';

import {
  getSEOSettings,
  getSiteBaseUrl,
  getStructuredData,
} from '@/lib/seo-settings';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSEOSettings();
  const baseUrl = getSiteBaseUrl(settings);
  const hasProductionUrl =
    settings.siteUrl.trim().length > 0 ||
    Boolean(
      process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.VERCEL_URL
    );

  return {
    metadataBase: hasProductionUrl ? new URL(baseUrl) : undefined,
    title: {
      default: settings.defaultTitle,
      template: `%s | ${settings.siteName}`,
    },
    description: settings.defaultDescription,
    applicationName: settings.siteName,
    keywords: settings.targetKeywords,
    category: 'Engineering Services',
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        'max-image-preview': 'large',
        'max-snippet': -1,
        'max-video-preview': -1,
      },
    },
    verification: settings.googleSiteVerification
      ? { google: settings.googleSiteVerification }
      : undefined,
    openGraph: {
      type: 'website',
      siteName: settings.siteName,
      title: settings.defaultTitle,
      description: settings.defaultDescription,
      ...(hasProductionUrl ? { url: `${baseUrl}/` } : {}),
    },
    twitter: {
      card: 'summary_large_image',
      title: settings.defaultTitle,
      description: settings.defaultDescription,
    },
  };
}

export default async function RootLayout({
  children,
}: LayoutProps<'/'>) {
  const settings = await getSEOSettings();
  const structuredData = getStructuredData(settings);
  const structuredDataText = structuredData
    ? JSON.stringify(structuredData).replace(/</g, '\\u003c')
    : '';

  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {structuredDataText ? (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: structuredDataText }}
          />
        ) : null}
        {children}
      </body>
    </html>
  );
}
