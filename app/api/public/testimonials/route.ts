
import { NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import Testimonial from '@/models/Testimonial';

export async function GET() {
  try {
    await dbConnect();

    const rows = await Testimonial.find({
      status: 'published',
      consentConfirmed: true,
      approvedForPublicDisplay: true,
    })
      .select(
        '_id customerName customerRole message rating serviceCategory publishedAt sortOrder'
      )
      .sort({
        sortOrder: 1,
        publishedAt: -1,
      })
      .limit(12)
      .lean();

    const testimonials = rows.map((row) => ({
      id: String(row._id),

      customerName: row.customerName,
      customerRole: row.customerRole ?? '',
      message: row.message,
      rating: row.rating,
      serviceCategory: row.serviceCategory ?? '',

      publishedAt: row.publishedAt
        ? new Date(row.publishedAt).toISOString()
        : null,
    }));

    return NextResponse.json(
      {
        success: true,
        testimonials,
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  } catch (error) {
    console.error('Public testimonials error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load customer testimonials.',
      },
      { status: 500 }
    );
  }
}
