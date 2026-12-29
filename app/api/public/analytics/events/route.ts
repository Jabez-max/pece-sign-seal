import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import VisitorEvent from '@/models/VisitorEvent';

const EventPayloadSchema = z.object({
  eventType: z.enum(['page_view', 'quote_click', 'inquiry_submit']),
  pagePath: z
    .string()
    .min(1)
    .max(300)
    .regex(/^\/(?!\/)/, 'Invalid page path.'),
  pageTitle: z.string().max(160).optional().default(''),
  visitorId: z
    .string()
    .min(16)
    .max(100)
    .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid visitor identifier.'),
  referrer: z.string().max(2048).optional().default(''),
});

function classifySource(
  referrer: string,
  requestHost: string
): { category: 'direct' | 'search' | 'social' | 'referral' | 'internal'; domain: string } {
  if (!referrer) return { category: 'direct', domain: '' };

  try {
    const parsed = new URL(referrer);
    const domain = parsed.hostname.toLowerCase().replace(/^www\./, '');
    const currentHost = requestHost.toLowerCase().split(':')[0].replace(/^www\./, '');

    if (domain && domain === currentHost) {
      return { category: 'internal', domain };
    }

    if (
      /(^|\.)(google\.[a-z.]+|bing\.com|yahoo\.[a-z.]+|duckduckgo\.com|baidu\.com)$/.test(domain)
    ) {
      return { category: 'search', domain };
    }

    if (
      /(^|\.)(facebook\.com|instagram\.com|tiktok\.com|linkedin\.com|youtube\.com|x\.com|twitter\.com|pinterest\.com)$/.test(domain)
    ) {
      return { category: 'social', domain };
    }

    return { category: 'referral', domain };
  } catch {
    return { category: 'direct', domain: '' };
  }
}

function classifyDevice(userAgent: string): 'desktop' | 'mobile' | 'tablet' | 'unknown' {
  const ua = userAgent.toLowerCase();
  if (!ua) return 'unknown';
  if (/bot|crawler|spider|preview|headless/.test(ua)) return 'unknown';
  if (/ipad|tablet|kindle|silk/.test(ua)) return 'tablet';
  if (/mobi|iphone|ipod|android.*mobile|windows phone/.test(ua)) return 'mobile';
  return 'desktop';
}

export async function POST(request: NextRequest) {
  try {
    const origin = request.headers.get('origin');
    const requestHost = request.headers.get('x-forwarded-host') || request.headers.get('host') || '';

    if (origin && requestHost) {
      try {
        const originHost = new URL(origin).host;
        if (originHost !== requestHost) {
          return NextResponse.json(
            { success: false, error: 'Invalid request origin.' },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json(
          { success: false, error: 'Invalid request origin.' },
          { status: 403 }
        );
      }
    }

    const rawBody = await request.json();
    const parsed = EventPayloadSchema.safeParse(rawBody);

    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'Invalid analytics event.' },
        { status: 400 }
      );
    }

    const data = parsed.data;

    // Never record admin pages, API paths, or framework internals as public traffic.
    if (
      data.pagePath.startsWith('/admin') ||
      data.pagePath.startsWith('/api') ||
      data.pagePath.startsWith('/_next')
    ) {
      return NextResponse.json({ success: true, ignored: true });
    }

    const hashSecret =
      process.env.VISITOR_ANALYTICS_HASH_SECRET ||
      process.env.MONGODB_URI ||
      'pece-visitor-analytics-default';
    const visitorIdHash = createHash('sha256')
      .update(`${hashSecret}:${data.visitorId}`)
      .digest('hex');

    const source = classifySource(data.referrer, requestHost);
    const deviceCategory = classifyDevice(request.headers.get('user-agent') || '');

    await dbConnect();
    await VisitorEvent.create({
      eventType: data.eventType,
      pagePath: data.pagePath,
      pageTitle: data.pageTitle,
      visitorIdHash,
      sourceCategory: source.category,
      sourceDomain: source.domain,
      deviceCategory,
      expiresAt: new Date(Date.now() + 180 * 24 * 60 * 60 * 1000),
    });

    return NextResponse.json({ success: true }, { status: 201 });
  } catch (error) {
    console.error('Public analytics event error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to record analytics event.' },
      { status: 500 }
    );
  }
}
