
import { NextRequest, NextResponse } from 'next/server';

import { requireAdmin } from '@/lib/require-admin';
import { uploadPromotionImage } from '@/lib/cloudinary-service';


const MAX_FILE_SIZE = 5 * 1024 * 1024;

function detectImageMimeType(buffer: Buffer): string | null {
  // JPEG
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'image/jpeg';
  }

  // PNG
  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(
      Buffer.from([
        0x89, 0x50, 0x4e, 0x47,
        0x0d, 0x0a, 0x1a, 0x0a,
      ])
    )
  ) {
    return 'image/png';
  }

  // WEBP
  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp';
  }

  return null;
}

export async function POST(request: NextRequest) {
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

    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please select an image.',
        },
        { status: 400 }
      );
    }

    if (file.size === 0 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          error: 'Image must not exceed 5 MB.',
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const mimeType = detectImageMimeType(buffer);

    if (!mimeType) {
      return NextResponse.json(
        {
          success: false,
          error: 'Only valid JPG, PNG, and WEBP images are allowed.',
        },
        { status: 400 }
      );
    }

    if (file.type && file.type.toLowerCase() !== mimeType) {
      return NextResponse.json(
        {
          success: false,
          error: 'Image MIME type does not match its content.',
        },
        { status: 400 }
      );
    }

    const uploaded = await uploadPromotionImage(
      buffer,
      mimeType
    );

    const altText = file.name
      .replace(/\.[^.]+$/, '')
      .trim()
      .slice(0, 200);

    return NextResponse.json(
      {
        success: true,
        message: 'Promotion image uploaded successfully.',
        image: {
          url: uploaded.url,
          publicId: uploaded.publicId,
          altText,
        },
      },
      {
        status: 201,
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Promotion image upload error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to upload promotion image.',
      },
      { status: 500 }
    );
  }
}
