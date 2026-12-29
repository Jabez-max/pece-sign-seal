
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';

import dbConnect from '@/lib/mongodb';
import PaymentTransaction from '@/models/PaymentTransaction';
import { requireAdmin } from '@/lib/require-admin';

import {
  uploadPrivatePaymentProof,
  deletePrivatePaymentProof,
} from '@/lib/cloudinary';



// =====================================================
// CONFIGURATION
// =====================================================

const MAX_FILE_SIZE = 10 * 1024 * 1024;

// =====================================================
// FILE SIGNATURE VALIDATION
// =====================================================

function detectFileExtension(
  mimeType: string,
  buffer: Buffer
): string | null {
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 5).toString() === '%PDF-'
      ? 'pdf'
      : null;
  }

  if (mimeType === 'image/jpeg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    )
      ? 'jpg'
      : null;
  }

  if (mimeType === 'image/png') {
    const signature = Buffer.from([
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a,
    ]);

    return buffer.subarray(0, 8).equals(signature)
      ? 'png'
      : null;
  }

  if (mimeType === 'image/webp') {
    const isRiff =
      buffer.subarray(0, 4).toString('ascii') === 'RIFF';

    const isWebp =
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';

    return isRiff && isWebp ? 'webp' : null;
  }

  return null;
}

// =====================================================
// POST: UPLOAD PAYMENT PROOF
// =====================================================

export async function POST(request: NextRequest) {
  let uploadedPublicId: string | null = null;

  try {
    // -----------------------------------------------
    // ADMIN AUTHENTICATION
    // -----------------------------------------------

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

    if (!mongoose.isValidObjectId(admin.id)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid administrator account.',
        },
        { status: 401 }
      );
    }

    // -----------------------------------------------
    // READ FORM DATA
    // -----------------------------------------------

    const formData = await request.formData();

    const transactionId = formData.get('transactionId');
    const paymentId = formData.get('paymentId');
    const file = formData.get('file');

    if (
      typeof transactionId !== 'string' ||
      !mongoose.isValidObjectId(transactionId)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid transaction ID.',
        },
        { status: 400 }
      );
    }

    if (
      typeof paymentId !== 'string' ||
      !mongoose.isValidObjectId(paymentId)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid payment ID.',
        },
        { status: 400 }
      );
    }

    if (
      !(file instanceof File) ||
      file.size <= 0
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please select a payment proof file.',
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        {
          success: false,
          error: 'File size must not exceed 10 MB.',
        },
        { status: 400 }
      );
    }

    // -----------------------------------------------
    // FILE CONTENT VALIDATION
    // -----------------------------------------------

    const buffer = Buffer.from(await file.arrayBuffer());

    const extension = detectFileExtension(
      file.type,
      buffer
    );

    if (!extension) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Unsupported file type or invalid file content. Upload a valid PDF, JPG, PNG, or WebP file.',
        },
        { status: 400 }
      );
    }

    const originalFilename = file.name
      .replace(/[\\/]/g, '_')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .slice(0, 180) || 'payment-proof';

    // -----------------------------------------------
    // DATABASE CONNECTION
    // -----------------------------------------------

    await dbConnect();

    const transaction = await PaymentTransaction.findById(
      transactionId
    )
      .select('_id transactionNumber status payments __v')
      .lean();

    if (!transaction) {
      return NextResponse.json(
        {
          success: false,
          error: 'Payment transaction not found.',
        },
        { status: 404 }
      );
    }

    if (transaction.status === 'Cancelled') {
      return NextResponse.json(
        {
          success: false,
          error: 'Cannot upload proof to a cancelled transaction.',
        },
        { status: 409 }
      );
    }

    // -----------------------------------------------
    // FIND THE EXISTING PAYMENT ENTRY
    // -----------------------------------------------

    const payment = (transaction.payments || []).find(
      (entry: { _id: mongoose.Types.ObjectId }) =>
        entry._id.toString() === paymentId
    );

    if (!payment) {
      return NextResponse.json(
        {
          success: false,
          error: 'Payment entry not found.',
        },
        { status: 404 }
      );
    }

    // -----------------------------------------------
    // UPLOAD TO PRIVATE CLOUDINARY STORAGE
    // -----------------------------------------------

    const cloudinaryResult = await uploadPrivatePaymentProof(
      buffer,
      `${transaction.transactionNumber}-${paymentId}`,
      extension
    );

    uploadedPublicId = cloudinaryResult.publicId;

    const adminObjectId = new mongoose.Types.ObjectId(admin.id);
    const now = new Date();

    // -----------------------------------------------
    // PREPARE PAYMENT PROOF
    // -----------------------------------------------

    const proof = {
      publicId: cloudinaryResult.publicId,
      assetId: cloudinaryResult.assetId,
      resourceType: cloudinaryResult.resourceType,
      format: cloudinaryResult.format,
      originalFilename,
      bytes: cloudinaryResult.bytes,
      uploadedBy: adminObjectId,
      uploadedAt: now,
    };

    // -----------------------------------------------
    // SAVE PROOF TO PAYMENT ENTRY
    // -----------------------------------------------

    const updatedTransaction =
      await PaymentTransaction.findOneAndUpdate(
        {
          _id: transaction._id,
          __v: Number(transaction.__v ?? 0),
          status: { $ne: 'Cancelled' },
          'payments._id': payment._id,
        },
        {
          $push: {
            'payments.$.proofs': proof,

            transactionHistory: {
              eventType: 'proof_uploaded',
              description:
                `Payment proof uploaded for payment ${paymentId}. File: ${originalFilename}.`,
              performedBy: adminObjectId,
              occurredAt: now,
            },
          },

          $set: {
            updatedBy: adminObjectId,
          },

          $inc: {
            __v: 1,
          },
        },
        {
          new: true,
          runValidators: true,
        }
      );

    if (!updatedTransaction) {
      throw new Error(
        'TRANSACTION_CHANGED_DURING_PROOF_UPLOAD'
      );
    }

    uploadedPublicId = null;

    // -----------------------------------------------
    // SUCCESS
    // -----------------------------------------------

    return NextResponse.json(
      {
        success: true,
        message: 'Payment proof uploaded successfully.',

        proof: {
          originalFilename,
          format: cloudinaryResult.format,
          bytes: cloudinaryResult.bytes,
          uploadedAt: now.toISOString(),
        },

        transactionId: transaction._id.toString(),
        paymentId,
      },
      { status: 201 }
    );

  } catch (error) {
    console.error('Payment proof upload error:', error);

    // -----------------------------------------------
    // CLEAN UP CLOUDINARY FILE IF DATABASE SAVE FAILS
    // -----------------------------------------------

    if (uploadedPublicId) {
      try {
        await deletePrivatePaymentProof(uploadedPublicId);
      } catch (cleanupError) {
        console.error(
          'Payment proof cleanup error:',
          cleanupError
        );
      }
    }

    const message =
      error instanceof Error ? error.message : '';

    if (message === 'CLOUDINARY_NOT_CONFIGURED') {
      return NextResponse.json(
        {
          success: false,
          error: 'Cloudinary is not configured.',
        },
        { status: 503 }
      );
    }

    if (message === 'TRANSACTION_CHANGED_DURING_PROOF_UPLOAD') {
      return NextResponse.json(
        {
          success: false,
          error: 'Transaction changed during upload. Please refresh and try again.',
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to upload payment proof. Please try again.',
      },
      { status: 500 }
    );
  }
}
