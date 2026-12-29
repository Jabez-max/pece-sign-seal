
import { NextRequest, NextResponse } from 'next/server';
import { revalidateTag } from 'next/cache';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import SEOSettings from '@/models/SEOSettings';
import { requireAdmin } from '@/lib/require-admin';
import { DEFAULT_SEO_SETTINGS } from '@/lib/seo-defaults';

const pathSchema = z.string().trim().min(1).max(250).refine(
  (value) =>
    value.startsWith('/') &&
    !value.startsWith('//') &&
    !value.includes('?') &&
    !value.includes('#'),
  'Use an internal path beginning with / and do not include a query string or hash.'
);

const seoPageSchema = z.object({
  path: pathSchema,
  title: z.string().trim().max(160).default(''),
  description: z.string().trim().max(320).default(''),
  keywords: z.array(z.string().trim().min(1).max(100)).max(30).default([]),
  canonicalPath: z.union([z.literal(''), pathSchema]).default(''),
  noIndex: z.boolean().default(false),
  ogImage: z.string().trim().max(2000).default('').refine(
    (value) => !value || /^https:\/\//i.test(value),
    'Open Graph image must be an HTTPS URL.'
  ),
});

const redirectSchema = z.object({
  fromPath: pathSchema,
  toPath: pathSchema,
  enabled: z.boolean().default(true),
}).refine(
  (value) => value.fromPath !== value.toPath,
  {
    message: 'Redirect source and destination must be different.',
    path: ['toPath'],
  }
);

const internalLinkSchema = z.object({
  label: z.string().trim().min(1).max(100),
  path: pathSchema,
  anchorText: z.string().trim().max(160).default(''),
});

const seoSettingsSchema = z.object({
  siteUrl: z.string().trim().max(500).default('').refine(
    (value) => {
      if (!value) return true;

      try {
        const url = new URL(value);

        return (
          ['http:', 'https:'].includes(url.protocol) &&
          !url.username &&
          !url.password
        );
      } catch {
        return false;
      }
    },
    'Enter a valid website URL, including https://.'
  ),

  siteName: z.string().trim().min(2).max(160),

  defaultTitle: z.string().trim().min(2).max(160),

  defaultDescription: z.string().trim().min(20).max(320),

  targetKeywords: z.array(
    z.string().trim().min(2).max(100)
  ).max(50),

  googleSiteVerification: z.string().trim().max(300).default(''),

  structuredData: z.string().max(30000).default(''),

  pages: z.array(seoPageSchema).max(100),

  redirects: z.array(redirectSchema).max(100),

  internalLinks: z.array(internalLinkSchema).max(100),

  sitemapAdditionalPaths: z.array(pathSchema).max(100),
}).superRefine((value, context) => {
  if (value.structuredData.trim()) {
    try {
      const parsed: unknown = JSON.parse(value.structuredData);

      if (
        !parsed ||
        typeof parsed !== 'object' ||
        Array.isArray(parsed)
      ) {
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['structuredData'],
          message: 'Structured data must be a JSON object.',
        });
      }
    } catch {
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['structuredData'],
        message: 'Structured data contains invalid JSON.',
      });
    }
  }

  const pagePaths = value.pages.map((page) => page.path);

  if (new Set(pagePaths).size !== pagePaths.length) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['pages'],
      message: 'Each page path must be unique.',
    });
  }

  const fromPaths = value.redirects.map(
    (redirect) => redirect.fromPath
  );

  if (new Set(fromPaths).size !== fromPaths.length) {
    context.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['redirects'],
      message: 'Each redirect source path must be unique.',
    });
  }
});

function serializeSettings(record: Record<string, unknown>) {
  return {
    ...DEFAULT_SEO_SETTINGS,
    ...record,

    targetKeywords: Array.isArray(record.targetKeywords)
      ? record.targetKeywords
      : DEFAULT_SEO_SETTINGS.targetKeywords,

    pages: Array.isArray(record.pages)
      ? record.pages
      : DEFAULT_SEO_SETTINGS.pages,

    redirects: Array.isArray(record.redirects)
      ? record.redirects
      : [],

    internalLinks: Array.isArray(record.internalLinks)
      ? record.internalLinks
      : [],

    sitemapAdditionalPaths: Array.isArray(
      record.sitemapAdditionalPaths
    )
      ? record.sitemapAdditionalPaths
      : [],
  };
}

/**
 * GET: Load SEO settings.
 * Administrator access is required.
 */
export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Administrator access required.',
        },
        { status: 401 }
      );
    }

    await dbConnect();

    const record = await SEOSettings.findOne({
      key: 'default',
    }).lean();

    return NextResponse.json(
      {
        success: true,
        settings: record
          ? serializeSettings(
              record as unknown as Record<string, unknown>
            )
          : DEFAULT_SEO_SETTINGS,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('SEO settings load error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load SEO settings.',
      },
      { status: 500 }
    );
  }
}

/**
 * PATCH: Save SEO settings.
 * Administrator access is required.
 * Invalidates cached SEO data after a successful save.
 */
export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Administrator access required.',
        },
        { status: 401 }
      );
    }

    const body: unknown = await request.json();

    const validation = seoSettingsSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please review the SEO settings.',
          details: validation.error.flatten().fieldErrors,
          formErrors: validation.error.flatten().formErrors,
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const data = {
      ...validation.data,

      siteUrl: validation.data.siteUrl.replace(/\/$/, ''),
    };

    const updated = await SEOSettings.findOneAndUpdate(
      { key: 'default' },
      {
        $set: data,
        $setOnInsert: { key: 'default' },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    ).lean();

    // Immediately expire cached SEO settings.
    // The next request will fetch the latest MongoDB data.
    revalidateTag('seo-settings', { expire: 0 });

    return NextResponse.json(
      {
        success: true,
        message: 'SEO settings saved successfully.',

        settings: updated
          ? serializeSettings(
              updated as unknown as Record<string, unknown>
            )
          : data,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('SEO settings save error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to save SEO settings.',
      },
      { status: 500 }
    );
  }
}
