
import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/require-admin';
import {
  isCloudinaryConfigured,
  uploadProjectImage,
} from '@/lib/cloudinary';

const MAX_FILE_SIZE = 5 * 1024 * 1024; // 5 MB

const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
];

function isValidImageSignature(
  buffer: Buffer,
  mimeType: string
): boolean {
  // JPEG signature
  if (mimeType === 'image/jpeg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  // PNG signature
  if (mimeType === 'image/png') {
    const signature = [
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a,
    ];

    return (
      buffer.length >= 8 &&
      signature.every((byte, index) => buffer[index] === byte)
    );
  }

  // WEBP signature
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.toString('ascii', 0, 4) === 'RIFF' &&
      buffer.toString('ascii', 8, 12) === 'WEBP'
    );
  }

  return false;
}

export async function POST(request: NextRequest) {
  try {
    // Only authenticated admins can upload images.
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        { success: false, message: 'Unauthorized access.' },
        { status: 401 }
      );
    }

    // Check Cloudinary configuration.
    if (!isCloudinaryConfigured()) {
      return NextResponse.json(
        {
          success: false,
          message: 'Cloudinary is not configured. Check your environment variables.',
        },
        { status: 503 }
      );
    }

    // Read uploaded form data.
    const formData = await request.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, message: 'Please select an image file.' },
        { status: 400 }
      );
    }

    // Validate file size.
    if (file.size === 0) {
      return NextResponse.json(
        { success: false, message: 'The selected file is empty.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          message: 'Image must not exceed 5 MB.',
        },
        { status: 400 }
      );
    }

    // Validate MIME type.
    const mimeType = file.type.toLowerCase();

    if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
      return NextResponse.json(
        {
          success: false,
          message: 'Only JPG, PNG, and WEBP images are allowed.',
        },
        { status: 400 }
      );
    }

    // Read and verify actual file content.
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (!isValidImageSignature(buffer, mimeType)) {
      return NextResponse.json(
        {
          success: false,
          message: 'Invalid image file. Please upload a valid JPG, PNG, or WEBP image.',
        },
        { status: 400 }
      );
    }

    // Upload to Cloudinary.
    const uploaded = await uploadProjectImage(
      buffer,
      'project-image',
      mimeType
    );

    return NextResponse.json(
      {
        success: true,
        message: 'Project image uploaded successfully.',
        image: {
          url: uploaded.secureUrl,
          publicId: uploaded.publicId,
          resourceType: uploaded.resourceType,
          bytes: uploaded.bytes,
          width: uploaded.width,
          height: uploaded.height,
          format: uploaded.format,
          originalName: file.name.slice(0, 180),
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Project image upload error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Unable to upload image. Please check the server logs.',
      },
      { status: 500 }
    );
  }
}
