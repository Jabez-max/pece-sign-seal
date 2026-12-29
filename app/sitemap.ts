import type { MetadataRoute } from 'next';

import dbConnect from '@/lib/mongodb';
import Service from '@/models/Service';
import { getSEOSettings, getSiteBaseUrl } from '@/lib/seo-settings';

/**
 * Public routes that exist as standalone pages in the application.
 * The services listing is currently a section on the homepage (#services),
 * so it is represented by `/` rather than a non-existent `/services` route.
 */
const CORE_PUBLIC_PATHS = ['/', '/quotation', '/appointment', '/faqs'] as const;

const EXCLUDED_PATHS = new Set(['/admin', '/api']);

function normalizeInternalPath(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed || !trimmed.startsWith('/') || trimmed.startsWith('//')) {
    return null;
  }

  // Sitemap entries should be clean page paths, not URLs with query strings
  // or fragments. Do not include external destinations.
  if (trimmed.includes('?') || trimmed.includes('#') || trimmed.includes('\\')) {
    return null;
  }

  const normalized = trimmed === '/' ? '/' : `/${trimmed.replace(/^\/+|\/+$/g, '')}`;

  if (
    EXCLUDED_PATHS.has(normalized) ||
    normalized.startsWith('/admin/') ||
    normalized.startsWith('/api/')
  ) {
    return null;
  }

  return normalized;
}

function getPriority(path: string): number {
  if (path === '/') return 1;
  if (path === '/quotation' || path === '/appointment') return 0.8;
  if (path.startsWith('/services/')) return 0.8;
  if (path === '/faqs') return 0.6;
  return 0.5;
}

function getChangeFrequency(
  path: string
): NonNullable<MetadataRoute.Sitemap[number]['changeFrequency']> {
  if (path === '/') return 'weekly';
  if (path === '/faqs') return 'monthly';
  if (path.startsWith('/services/')) return 'monthly';
  return 'monthly';
}

function validDate(value: unknown): Date | undefined {
  if (!value) return undefined;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const settings = await getSEOSettings();
  const baseUrl = getSiteBaseUrl(settings);
  const entries = new Map<string, MetadataRoute.Sitemap[number]>();

  const pageSettingsByPath = new Map(
    settings.pages.map((page) => [page.path, page])
  );

  const addPath = (rawPath: string, lastModified?: Date) => {
    const normalized = normalizeInternalPath(rawPath);
    if (!normalized) return;

    const pageSetting = pageSettingsByPath.get(normalized);
    if (pageSetting?.noIndex) return;

    // Canonical paths are accepted only as internal absolute paths.
    // This prevents accidental external URLs from entering the sitemap.
    const configuredCanonical = pageSetting?.canonicalPath?.trim();
    const canonicalPath = configuredCanonical
      ? normalizeInternalPath(configuredCanonical)
      : normalized;

    if (!canonicalPath) return;

    let url: string;
    try {
      url = new URL(canonicalPath, baseUrl).toString();
    } catch {
      return;
    }

    const entry: MetadataRoute.Sitemap[number] = {
      url,
      ...(lastModified ? { lastModified } : {}),
      changeFrequency: getChangeFrequency(normalized),
      priority: getPriority(normalized),
    };

    // Map by canonical URL to avoid duplicate sitemap entries.
    entries.set(url, entry);
  };

  for (const path of CORE_PUBLIC_PATHS) {
    addPath(path);
  }

  for (const page of settings.pages) {
    addPath(page.path);
  }

  for (const path of settings.sitemapAdditionalPaths) {
    addPath(path);
  }

  try {
    await dbConnect();

    const services = await Service.find({ status: 'published' })
      .select('slug updatedAt publishedAt')
      .lean();

    for (const service of services as Array<{
      slug?: string;
      updatedAt?: Date | string;
      publishedAt?: Date | string;
    }>) {
      if (!service.slug) continue;

      const modified = validDate(service.updatedAt) ?? validDate(service.publishedAt);
      addPath(`/services/${service.slug}`, modified);
    }
  } catch (error) {
    console.error('Sitemap service lookup error:', error);
  }

  return [...entries.values()].sort((a, b) => a.url.localeCompare(b.url));
}
