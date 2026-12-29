import { NextRequest, NextResponse } from 'next/server';

import { requireAdmin } from '@/lib/require-admin';
import { uploadServiceMedia } from '@/lib/cloudinary-service';

const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO_SIZE = 50 * 1024 * 1024;

const IMAGE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
];

const VIDEO_TYPES = [
  'video/mp4',
  'video/webm',
];

function hasValidSignature(buffer: Buffer, mimeType: string) {
  if (mimeType === 'image/jpeg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  if (mimeType === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(
        Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
      )
    );
  }

  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    );
  }

  if (mimeType === 'image/gif') {
    const signature = buffer.toString('ascii', 0, 6);
    return signature === 'GIF87a' || signature === 'GIF89a';
  }

  if (mimeType === 'video/mp4') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 4, 8) === 'ftyp'
    );
  }

  if (mimeType === 'video/webm') {
    return (
      buffer.length >= 4 &&
      buffer.subarray(0, 4).equals(
        Buffer.from([0x1a, 0x45, 0xdf, 0xa3])
      )
    );
  }

  return false;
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
          error: 'Please select an image or video.',
        },
        { status: 400 }
      );
    }

    const mimeType = file.type.toLowerCase();

    const resourceType: 'image' | 'video' =
      VIDEO_TYPES.includes(mimeType) ? 'video' : 'image';

    const isAllowed = resourceType === 'image'
      ? IMAGE_TYPES.includes(mimeType)
      : VIDEO_TYPES.includes(mimeType);

    if (!isAllowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Allowed formats: JPG, PNG, WEBP, GIF, MP4, and WEBM.',
        },
        { status: 400 }
      );
    }

    const maxSize = resourceType === 'image'
      ? MAX_IMAGE_SIZE
      : MAX_VIDEO_SIZE;

    if (file.size <= 0 || file.size > maxSize) {
      return NextResponse.json(
        {
          success: false,
          error: resourceType === 'image'
            ? 'Image must not exceed 10 MB.'
            : 'Video must not exceed 50 MB.',
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    if (!hasValidSignature(buffer, mimeType)) {
      return NextResponse.json(
        {
          success: false,
          error: 'The selected file does not match its file type.',
        },
        { status: 400 }
      );
    }

    const uploaded = await uploadServiceMedia(
      buffer,
      mimeType,
      resourceType
    );

    return NextResponse.json(
      {
        success: true,
        message: 'Service media uploaded successfully.',
        media: {
          url: uploaded.url,
          publicId: uploaded.publicId,
          resourceType: uploaded.resourceType,
          format: uploaded.format,
          altText: '',
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Service media upload error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to upload service media.',
      },
      { status: 500 }
    );
  }
}