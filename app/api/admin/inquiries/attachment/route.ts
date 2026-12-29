import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';

import dbConnect from '@/lib/mongodb';
import Inquiry from '@/models/Inquiry';
import { requireAdmin } from '@/lib/require-admin';
import { generatePrivateInquiryFileUrl } from '@/lib/cloudinary-inquiry';

interface InquiryAttachmentRecord {
  attachment?: {
    originalName?: string;
    mimeType?: string;
    size?: number;
    publicId?: string;
    resourceType?: string;
    deliveryType?: string;
  } | null;
}

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
]);

export async function GET(request: NextRequest) {
  try {
    // Never issue a private Cloudinary URL without an active admin session.
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        {
          status: 401,
          headers: { 'Cache-Control': 'private, no-store, max-age=0' },
        }
      );
    }

    const inquiryId = request.nextUrl.searchParams.get('inquiryId') ?? '';

    if (!mongoose.isValidObjectId(inquiryId)) {
      return NextResponse.json(
        { success: false, error: 'A valid inquiry ID is required.' },
        {
          status: 400,
          headers: { 'Cache-Control': 'private, no-store, max-age=0' },
        }
      );
    }

    await dbConnect();

    // The browser supplies only the inquiry ID. The private Cloudinary ID
    // is loaded from MongoDB and is never accepted from client input.
    const inquiry = await Inquiry.findById(inquiryId)
      .select('attachment')
      .lean() as unknown as InquiryAttachmentRecord | null;

    if (!inquiry) {
      return NextResponse.json(
        { success: false, error: 'Inquiry not found.' },
        {
          status: 404,
          headers: { 'Cache-Control': 'private, no-store, max-age=0' },
        }
      );
    }

    const attachment = inquiry.attachment;

    if (!attachment?.publicId) {
      return NextResponse.json(
        { success: false, error: 'This inquiry has no attachment.' },
        {
          status: 404,
          headers: { 'Cache-Control': 'private, no-store, max-age=0' },
        }
      );
    }

    const mimeType = attachment.mimeType;

    if (
      attachment.deliveryType !== 'authenticated' ||
      attachment.resourceType !== 'raw' ||
      !mimeType ||
      !ALLOWED_MIME_TYPES.has(mimeType)
    ) {
      return NextResponse.json(
        { success: false, error: 'The stored attachment metadata is invalid.' },
        {
          status: 409,
          headers: { 'Cache-Control': 'private, no-store, max-age=0' },
        }
      );
    }

    const download = request.nextUrl.searchParams.get('download') === 'true';
    const url = generatePrivateInquiryFileUrl(
      attachment.publicId,
      mimeType,
      download
    );

    return NextResponse.json(
      {
        success: true,
        url,
        filename: attachment.originalName ?? 'inquiry-attachment',
        mimeType,
        expiresIn: 300,
      },
      {
        headers: {
          'Cache-Control': 'private, no-store, max-age=0',
          Pragma: 'no-cache',
        },
      }
    );
  } catch (error) {
    console.error('Inquiry attachment access error:', error);

    return NextResponse.json(
      { success: false, error: 'Unable to access inquiry attachment.' },
      {
        status: 500,
        headers: { 'Cache-Control': 'private, no-store, max-age=0' },
      }
    );
  }
}
