import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';

import dbConnect from '@/lib/mongodb';
import PublicSampleDocument from '@/models/PublicSampleDocument';
import { createAuthenticatedSamplePdfDownloadUrl } from '@/lib/cloudinary-sample-documents';

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function GET(_request: NextRequest, context: RouteContext) {
  try {
    const { id } = await context.params;

    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, error: 'Sample document not found.' },
        { status: 404 }
      );
    }

    await dbConnect();

    const document = await PublicSampleDocument.findOne({
      _id: id,
      status: 'published',
      approvedForPublicDisplay: true,
      redactionConfirmed: true,
    })
      .select('cloudinaryPublicId')
      .lean();

    if (!document) {
      return NextResponse.json(
        { success: false, error: 'Sample document is not available for public access.' },
        { status: 404 }
      );
    }

    const signedUrl = createAuthenticatedSamplePdfDownloadUrl(
      document.cloudinaryPublicId
    );

    return NextResponse.redirect(signedUrl, {
      status: 302,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
        'Referrer-Policy': 'no-referrer',
      },
    });
  } catch (error) {
    console.error('Sample document download error:', error);

    return NextResponse.json(
      { success: false, error: 'Unable to prepare the sample document download.' },
      { status: 500 }
    );
  }
}
