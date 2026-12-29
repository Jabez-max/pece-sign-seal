import type { Metadata } from 'next';
import { cacheLife, cacheTag } from 'next/cache';

import dbConnect from '@/lib/mongodb';
import SEOSettings from '@/models/SEOSettings';

import {
  DEFAULT_SEO_SETTINGS,
  type SEOSettingsData,
} from '@/lib/seo-defaults';

function stringArray(value: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(value)) return fallback;

  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * Retrieves SEO settings from MongoDB.
 * Uses Next.js Cache Components.
 */
export async function getSEOSettings(): Promise<SEOSettingsData> {
  'use cache';

  cacheLife('minutes');
  cacheTag('seo-settings');

  try {
    await dbConnect();

    const record = await SEOSettings.findOne({
      key: 'default',
    }).lean();

    if (!record) {
      return DEFAULT_SEO_SETTINGS;
    }

    return {
      ...DEFAULT_SEO_SETTINGS,

      siteUrl:
        typeof record.siteUrl === 'string'
          ? record.siteUrl
          : '',

      siteName:
        typeof record.siteName === 'string'
          ? record.siteName
          : DEFAULT_SEO_SETTINGS.siteName,

      defaultTitle:
        typeof record.defaultTitle === 'string'
          ? record.defaultTitle
          : DEFAULT_SEO_SETTINGS.defaultTitle,

      defaultDescription:
        typeof record.defaultDescription === 'string'
          ? record.defaultDescription
          : DEFAULT_SEO_SETTINGS.defaultDescription,

      targetKeywords: stringArray(
        record.targetKeywords,
        DEFAULT_SEO_SETTINGS.targetKeywords
      ),

      googleSiteVerification:
        typeof record.googleSiteVerification === 'string'
          ? record.googleSiteVerification
          : '',

      structuredData:
        typeof record.structuredData === 'string'
          ? record.structuredData
          : '',

      pages: Array.isArray(record.pages)
        ? (record.pages as SEOSettingsData['pages'])
        : DEFAULT_SEO_SETTINGS.pages,

      redirects: Array.isArray(record.redirects)
        ? (record.redirects as SEOSettingsData['redirects'])
        : [],

      internalLinks: Array.isArray(record.internalLinks)
        ? (record.internalLinks as SEOSettingsData['internalLinks'])
        : [],

      sitemapAdditionalPaths: stringArray(
        record.sitemapAdditionalPaths
      ),
    };
  } catch (error) {
    console.error('SEO settings read error:', error);

    return DEFAULT_SEO_SETTINGS;
  }
}

/**
 * Returns the website's canonical base URL.
 */
export function getSiteBaseUrl(
  settings?: SEOSettingsData
): string {
  const configured = settings?.siteUrl?.trim();

  const environmentUrl =
    process.env.NEXT_PUBLIC_SITE_URL?.trim();

  const vercelUrl =
    process.env.VERCEL_URL?.trim();

  const candidate =
    configured ||
    environmentUrl ||
    (vercelUrl
      ? `https://${vercelUrl}`
      : 'http://localhost:3000');

  try {
    return new URL(candidate).origin;
  } catch {
    return 'http://localhost:3000';
  }
}

/**
 * Finds page-specific SEO settings using its URL path.
 */
export function getPageSEO(
  path: string,
  settings: SEOSettingsData
): SEOSettingsData['pages'][number] | undefined {
  const normalized =
    path === '/'
      ? '/'
      : `/${path.replace(/^\/+|\/+$/g, '')}`;

  return settings.pages.find(
    (page) => page.path === normalized
  );
}

/**
 * Builds page metadata using admin-configured SEO settings.
 * Includes standard SEO, Open Graph, and Twitter/X metadata.
 */
export async function buildPageMetadata(
  path: string,
  fallbackTitle: string,
  fallbackDescription: string
): Promise<Metadata> {
  const settings = await getSEOSettings();

  const page = getPageSEO(path, settings);

  const title =
    page?.title?.trim() || fallbackTitle;

  const description =
    page?.description?.trim() || fallbackDescription;

  const keywords =
    page?.keywords?.length
      ? page.keywords
      : settings.targetKeywords;

  const canonicalPath =
    page?.canonicalPath?.trim() || path;

  const siteBase =
    getSiteBaseUrl(settings);

  const socialImages = page?.ogImage
    ? [page.ogImage]
    : [];

  const canonicalUrl = new URL(
    canonicalPath,
    siteBase
  ).toString();

  return {
    // Prevents the parent layout title template
    // from appending a duplicate company name.
    title: {
      absolute: title,
    },

    description,
    keywords,

    alternates: {
      canonical: canonicalUrl,
    },

    robots: page?.noIndex
      ? {
          index: false,
          follow: true,
        }
      : {
          index: true,
          follow: true,
        },

    openGraph: {
      type: 'website',
      siteName: settings.siteName,
      title,
      description,
      url: canonicalUrl,

      ...(socialImages.length > 0
        ? { images: socialImages }
        : {}),
    },

    twitter: {
      card: socialImages.length > 0
        ? 'summary_large_image'
        : 'summary',

      title,
      description,

      ...(socialImages.length > 0
        ? { images: socialImages }
        : {}),
    },
  };
}

/**
 * Builds the site-wide Organization and WebSite JSON-LD graph.
 * The graph uses only business facts already configured or present in the site.
 * Add verified address, telephone, email, and social URLs only when available.
 */
export function getStructuredData(
  settings: SEOSettingsData
): Record<string, unknown> | null {
  // An admin-provided JSON-LD object takes precedence over the generated default.
  if (settings.structuredData.trim()) {
    try {
      const parsed: unknown = JSON.parse(settings.structuredData);

      if (
        !parsed ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed)
      ) {
        return null;
      }

      return parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  }

  const baseUrl = getSiteBaseUrl(settings);
  const hasPublicHttpsUrl =
    baseUrl.startsWith('https://') &&
    !baseUrl.includes('localhost');

  const organizationId = hasPublicHttpsUrl
    ? `${baseUrl}/#organization`
    : undefined;

  const organization: Record<string, unknown> = {
    '@type': 'Organization',
    name: settings.siteName,
    description: settings.defaultDescription,
    areaServed: {
      '@type': 'Country',
      name: 'Philippines',
    },
  };

  if (organizationId) {
    organization['@id'] = organizationId;
    organization.url = `${baseUrl}/`;
    organization.logo = {
      '@type': 'ImageObject',
      url: `${baseUrl}/pece-pirma-elektronika-logo.png`,
    };
  }

  const graph: Record<string, unknown>[] = [organization];

  // WebSite markup requires the real public homepage URL.
  // Do not publish localhost or a guessed domain in JSON-LD.
  if (hasPublicHttpsUrl && organizationId) {
    graph.push({
      '@type': 'WebSite',
      '@id': `${baseUrl}/#website`,
      url: `${baseUrl}/`,
      name: settings.siteName,
      publisher: {
        '@id': organizationId,
      },
      inLanguage: 'en-PH',
    });
  }

  return {
    '@context': 'https://schema.org',
    '@graph': graph,
  };
}

export interface ServiceStructuredDataInput {
  name: string;
  description: string;
  path: string;
  imageUrl?: string;
}

/**
 * Builds page-specific Service JSON-LD for a published service detail page.
 * Pass the actual service title, description, slug path, and optional image.
 */
export function getServiceStructuredData(
  settings: SEOSettingsData,
  service: ServiceStructuredDataInput
): Record<string, unknown> | null {
  const name = service.name.trim();
  const description = service.description.trim();
  const path = service.path.trim();

  if (!name || !description || !path.startsWith('/')) {
    return null;
  }

  const baseUrl = getSiteBaseUrl(settings);
  const serviceUrl = new URL(path, `${baseUrl}/`).toString();
  const imageUrl = service.imageUrl?.trim();

  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    '@id': `${serviceUrl}#service`,
    name,
    description,
    url: serviceUrl,
    provider: {
      '@type': 'Organization',
      name: settings.siteName,
    },
    areaServed: {
      '@type': 'Country',
      name: 'Philippines',
    },
    ...(imageUrl && /^https:\/\//i.test(imageUrl)
      ? { image: imageUrl }
      : {}),
  };
}

export interface BreadcrumbStructuredDataItem {
  name: string;
  path: string;
}

/**
 * Builds page-specific BreadcrumbList JSON-LD.
 * Google requires at least two breadcrumb items for breadcrumb markup.
 */
export function getBreadcrumbStructuredData(
  settings: SEOSettingsData,
  items: BreadcrumbStructuredDataItem[]
): Record<string, unknown> | null {
  const validItems = items.filter(
    (item) =>
      typeof item.name === 'string' &&
      item.name.trim().length > 0 &&
      typeof item.path === 'string' &&
      item.path.startsWith('/')
  );

  if (validItems.length < 2) {
    return null;
  }

  const baseUrl = getSiteBaseUrl(settings);

  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: validItems.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name.trim(),
      item: new URL(item.path, `${baseUrl}/`).toString(),
    })),
  };
}
