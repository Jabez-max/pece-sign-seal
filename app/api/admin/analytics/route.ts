import { NextRequest, NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import { requireAdmin } from '@/lib/require-admin';
import VisitorEvent from '@/models/VisitorEvent';

const DAY_MS = 24 * 60 * 60 * 1000;
const MANILA_OFFSET_MS = 8 * 60 * 60 * 1000;

function manilaMidnightUtc(date: Date): Date {
  const manilaDate = new Date(date.getTime() + MANILA_OFFSET_MS);
  const year = manilaDate.getUTCFullYear();
  const month = manilaDate.getUTCMonth();
  const day = manilaDate.getUTCDate();
  return new Date(Date.UTC(year, month, day) - MANILA_OFFSET_MS);
}

function dateKeyInManila(date: Date): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized.' },
        { status: 401 }
      );
    }

    const rangeParam = request.nextUrl.searchParams.get('range') || '30d';
    const range = ['7d', '30d', '90d'].includes(rangeParam)
      ? rangeParam
      : '30d';
    const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;

    const now = new Date();
    const todayStart = manilaMidnightUtc(now);
    const start = new Date(todayStart.getTime() - (days - 1) * DAY_MS);
    const match = { createdAt: { $gte: start, $lte: now } };
    const pageViewMatch = { ...match, eventType: 'page_view' as const };

    await dbConnect();

    const [
      visits,
      uniqueVisitorIds,
      quoteClicks,
      inquiries,
      inquiryVisitorIds,
      dailyRows,
      topPageRows,
      topServiceRows,
      sourceRows,
      deviceRows,
    ] = await Promise.all([
      VisitorEvent.countDocuments(pageViewMatch),
      VisitorEvent.distinct('visitorIdHash', pageViewMatch),
      VisitorEvent.countDocuments({ ...match, eventType: 'quote_click' }),
      VisitorEvent.countDocuments({ ...match, eventType: 'inquiry_submit' }),
      VisitorEvent.distinct('visitorIdHash', {
        ...match,
        eventType: 'inquiry_submit',
      }),
      VisitorEvent.aggregate([
        { $match: pageViewMatch },
        {
          $group: {
            _id: {
              $dateToString: {
                format: '%Y-%m-%d',
                date: '$createdAt',
                timezone: 'Asia/Manila',
              },
            },
            visits: { $sum: 1 },
            visitors: { $addToSet: '$visitorIdHash' },
          },
        },
        {
          $project: {
            _id: 0,
            date: '$_id',
            visits: 1,
            uniqueVisitors: { $size: '$visitors' },
          },
        },
        { $sort: { date: 1 } },
      ]),
      VisitorEvent.aggregate([
        { $match: pageViewMatch },
        { $group: { _id: '$pagePath', views: { $sum: 1 } } },
        { $sort: { views: -1 } },
        { $limit: 8 },
        { $project: { _id: 0, path: '$_id', views: 1 } },
      ]),
      VisitorEvent.aggregate([
        { $match: { ...pageViewMatch, pagePath: /^\/services\// } },
        { $group: { _id: '$pagePath', views: { $sum: 1 } } },
        { $sort: { views: -1 } },
        { $limit: 8 },
        { $project: { _id: 0, path: '$_id', views: 1 } },
      ]),
      VisitorEvent.aggregate([
        { $match: pageViewMatch },
        { $group: { _id: '$sourceCategory', views: { $sum: 1 } } },
        { $sort: { views: -1 } },
        { $project: { _id: 0, source: '$_id', views: 1 } },
      ]),
      VisitorEvent.aggregate([
        { $match: pageViewMatch },
        { $group: { _id: '$deviceCategory', views: { $sum: 1 } } },
        { $sort: { views: -1 } },
        { $project: { _id: 0, device: '$_id', views: 1 } },
      ]),
    ]);

    const dailyMap = new Map<string, { visits: number; uniqueVisitors: number }>(
      dailyRows.map((row: { date: string; visits: number; uniqueVisitors: number }) => [
        row.date,
        { visits: row.visits, uniqueVisitors: row.uniqueVisitors },
      ])
    );

    const daily = Array.from({ length: days }, (_, index) => {
      const date = new Date(start.getTime() + index * DAY_MS);
      const key = dateKeyInManila(date);
      const values = dailyMap.get(key);
      return {
        date: key,
        visits: values?.visits ?? 0,
        uniqueVisitors: values?.uniqueVisitors ?? 0,
      };
    });

    const uniqueVisitors = uniqueVisitorIds.length;
    const uniqueInquirers = inquiryVisitorIds.length;
    const conversionRate = uniqueVisitors > 0
      ? Number(((uniqueInquirers / uniqueVisitors) * 100).toFixed(2))
      : 0;

    return NextResponse.json(
      {
        success: true,
        range,
        summary: {
          visits,
          uniqueVisitors,
          quoteClicks,
          inquiries,
          conversionRate,
        },
        daily,
        topPages: topPageRows,
        topServices: topServiceRows,
        sources: sourceRows,
        devices: deviceRows,
        generatedAt: now.toISOString(),
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Admin visitor analytics error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to load visitor analytics.' },
      { status: 500 }
    );
  }
}
