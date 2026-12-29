import { NextRequest, NextResponse } from 'next/server';

import { requireAdmin } from '@/lib/require-admin';
import { uploadAuthenticatedSamplePdf } from '@/lib/cloudinary-sample-documents';

const MAX_FILE_SIZE = 10 * 1024 * 1024;

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    const formData = await request.formData();
    const file = formData.get('file');
    const redactionConfirmed = formData.get('redactionConfirmed');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { success: false, error: 'Choose a PDF file to upload.' },
        { status: 400 }
      );
    }

    if (redactionConfirmed !== 'true') {
      return NextResponse.json(
        {
          success: false,
          error: 'Confirm that the uploaded PDF is already permanently redacted.',
        },
        { status: 400 }
      );
    }

    if (file.size < 1 || file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { success: false, error: 'PDF files must be no larger than 10 MB.' },
        { status: 400 }
      );
    }

    if (!file.name.toLowerCase().endsWith('.pdf')) {
      return NextResponse.json(
        { success: false, error: 'Only PDF files are allowed.' },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const pdfHeader = buffer.subarray(0, 5).toString('ascii');

    if (pdfHeader !== '%PDF-') {
      return NextResponse.json(
        { success: false, error: 'The selected file is not a valid PDF.' },
        { status: 400 }
      );
    }

    const uploaded = await uploadAuthenticatedSamplePdf(buffer);

    return NextResponse.json(
      {
        success: true,
        message: 'Redacted sample PDF uploaded to protected storage.',
        asset: {
          publicId: uploaded.public_id,
          fileSizeBytes: uploaded.bytes ?? file.size,
          format: uploaded.format ?? 'pdf',
        },
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Sample document upload error:', error);

    return NextResponse.json(
      { success: false, error: 'Unable to upload the sample PDF.' },
      { status: 500 }
    );
  }
}
