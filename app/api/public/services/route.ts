import { NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import Service from '@/models/Service';

export async function GET() {
  try {
    await dbConnect();

    const services = await Service.find({
      status: 'published',
    })
      .select(
        'title slug description scopeOfServices media relatedDocumentations sortOrder publishedAt'
      )
      .sort({ sortOrder: 1, publishedAt: -1 })
      .lean();

    const publicServices = services.map((service) => ({
      id: String(service._id),
      title: service.title,
      slug: service.slug,
      description: service.description,
      scopeOfServices: service.scopeOfServices ?? [],
      media: service.media ?? null,
      relatedDocumentations: service.relatedDocumentations ?? [],
      sortOrder: service.sortOrder ?? 0,
    }));

    return NextResponse.json(
      {
        success: true,
        services: publicServices,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Public services error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load published services.',
      },
      { status: 500 }
    );
  }
}
