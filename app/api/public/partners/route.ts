import { NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import Partner from '@/models/Partner';

function getSafeHttpsUrl(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) return '';

  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:' ? parsed.toString() : '';
  } catch {
    return '';
  }
}

// Public endpoint: exposes only active partners with at least one safe HTTPS link.
export async function GET() {
  try {
    await dbConnect();

    const records = await Partner.find({
      status: 'active',
      $or: [
        { websiteUrl: { $exists: true, $ne: '' } },
        { facebookUrl: { $exists: true, $ne: '' } },
      ],
    })
      .select('name description category websiteUrl facebookUrl sortOrder')
      .sort({ sortOrder: 1, name: 1 })
      .limit(30)
      .lean();

    const partners = records
      .map((partner) => ({
        id: String(partner._id),
        name: partner.name,
        description: partner.description ?? '',
        category: partner.category,
        websiteUrl: getSafeHttpsUrl(partner.websiteUrl),
        facebookUrl: getSafeHttpsUrl(partner.facebookUrl),
        sortOrder: partner.sortOrder ?? 0,
      }))
      .filter((partner) => partner.websiteUrl || partner.facebookUrl);

    return NextResponse.json(
      { success: true, partners },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Public partners loading error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load partners.',
        partners: [],
      },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  }
}
