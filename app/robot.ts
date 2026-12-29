import type { MetadataRoute } from 'next';

import { getSEOSettings, getSiteBaseUrl } from '@/lib/seo-settings';

export const dynamic = 'force-dynamic';

export default async function robots(): Promise<MetadataRoute.Robots> {
  const settings = await getSEOSettings();
  const baseUrl = getSiteBaseUrl(settings);

  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: ['/admin/', '/api/'],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
