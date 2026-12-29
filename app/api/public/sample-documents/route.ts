import { NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import PublicSampleDocument from '@/models/PublicSampleDocument';

export async function GET() {
  try {
    await dbConnect();

    const documents = await PublicSampleDocument.find({
      status: 'published',
      approvedForPublicDisplay: true,
      redactionConfirmed: true,
    })
      .select('_id title category description fileSizeBytes publishedAt')
      .sort({ sortOrder: 1, publishedAt: -1 })
      .limit(50)
      .lean();

    return NextResponse.json(
      {
        success: true,
        documents: documents.map((document) => ({
          id: String(document._id),
          title: document.title,
          category: document.category,
          description: document.description,
          fileFormat: 'pdf',
          fileSizeBytes: document.fileSizeBytes,
          downloadUrl: `/api/public/sample-documents/${String(document._id)}/download`,
          publishedAt: document.publishedAt ?? null,
        })),
      },
      {
        headers: {
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      }
    );
  } catch (error) {
    console.error('Public sample documents error:', error);

    return NextResponse.json(
      { success: false, error: 'Unable to load sample documents.' },
      { status: 500 }
    );
  }
}
