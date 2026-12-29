import { NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import Promotion from '@/models/Promotion';


// Public endpoint: only currently active and date-valid promotions are exposed.
export async function GET() {
  try {
    await dbConnect();

    const now = new Date();

    const records = await Promotion.find({
      status: 'active',
      startDate: { $lte: now },
      endDate: { $gte: now },
    })
      .select(
        'title description image placement promotionalLink buttonText sortOrder'
      )
      .sort({ sortOrder: 1, publishedAt: -1, createdAt: -1 })
      .limit(12)
      .lean();

    const promotions = records.map((promotion) => ({
      id: String(promotion._id),
      title: promotion.title,
      description: promotion.description,
      image: promotion.image
        ? {
            url: promotion.image.url,
            altText: promotion.image.altText ?? '',
          }
        : null,
      placement: promotion.placement,
      promotionalLink: promotion.promotionalLink ?? '',
      buttonText: promotion.buttonText ?? 'Learn More',
      sortOrder: promotion.sortOrder ?? 0,
    }));

    return NextResponse.json(
      {
        success: true,
        promotions,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Public promotions loading error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load promotions.',
        promotions: [],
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
