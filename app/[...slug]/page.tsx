
import { notFound, permanentRedirect } from 'next/navigation';

import { getSEOSettings } from '@/lib/seo-settings';

export const instant = false;

interface SEOAliasPageProps {
  params: Promise<{ slug: string[] }>;
  searchParams?: Promise<
    Record<string, string | string[] | undefined>
  >;
}

function normalizePath(value: string): string {
  const segments = value.split('/').filter(Boolean);

  return segments.length > 0
    ? `/${segments.join('/')}`
    : '/';
}

function isSafeInternalPath(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('\\') &&
    !value.includes('?') &&
    !value.includes('#')
  );
}

export default async function SEOAliasPage({
  params,
  searchParams,
}: SEOAliasPageProps): Promise<never> {
  const { slug } = await params;

  const requestedPath = normalizePath(`/${slug.join('/')}`);

  const settings = await getSEOSettings();

  // Build a safe map of enabled internal redirects.
  const redirectMap = new Map<string, string>();

  for (const item of settings.redirects) {
    if (!item.enabled) continue;

    if (
      !isSafeInternalPath(item.fromPath) ||
      !isSafeInternalPath(item.toPath)
    ) {
      continue;
    }

    const fromPath = normalizePath(item.fromPath);
    const toPath = normalizePath(item.toPath);

    if (fromPath !== toPath) {
      redirectMap.set(fromPath, toPath);
    }
  }

  // Find the first matching redirect.
  let destination = redirectMap.get(requestedPath);

  if (!destination) {
    notFound();
  }

  // Resolve redirect chains and prevent redirect loops.
  const visited = new Set<string>([requestedPath]);
  let hops = 0;
  const MAX_REDIRECT_HOPS = 10;

  while (redirectMap.has(destination)) {
    if (
      visited.has(destination) ||
      hops >= MAX_REDIRECT_HOPS
    ) {
      notFound();
    }

    visited.add(destination);

    destination = redirectMap.get(destination)!;
    hops += 1;
  }

  if (visited.has(destination)) {
    notFound();
  }

  // Preserve the original query parameters.
  const queryParams = searchParams
    ? await searchParams
    : {};

  const query = new URLSearchParams();

  for (const [key, value] of Object.entries(queryParams)) {
    if (typeof value === 'string') {
      query.set(key, value);
    } else if (Array.isArray(value)) {
      value.forEach((item) => query.append(key, item));
    }
  }

  const queryString = query.toString();

  const redirectUrl = queryString
    ? `${destination}?${queryString}`
    : destination;

  // Perform a permanent HTTP 308 redirect.
  permanentRedirect(redirectUrl);
}
