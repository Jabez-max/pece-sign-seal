
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';

import dbConnect from '@/lib/mongodb';
import PaymentTransaction from '@/models/PaymentTransaction';
import { requireAdmin } from '@/lib/require-admin';

import {
  generatePrivatePaymentProofUrl,
} from '@/lib/cloudinary';



export async function GET(request: NextRequest) {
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

    const { searchParams } = new URL(request.url);

    const transactionId = searchParams.get('transactionId');
    const paymentId = searchParams.get('paymentId');
    const proofId = searchParams.get('proofId');

    if (
      !transactionId ||
      !paymentId ||
      !proofId ||
      !mongoose.isValidObjectId(transactionId) ||
      !mongoose.isValidObjectId(paymentId) ||
      !mongoose.isValidObjectId(proofId)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid payment proof reference.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const transaction = await PaymentTransaction.findById(
      transactionId
    )
      .select('payments')
      .lean();

    if (!transaction) {
      return NextResponse.json(
        {
          success: false,
          error: 'Transaction not found.',
        },
        { status: 404 }
      );
    }

    const payment = (transaction.payments || []).find(
      (entry: any) => entry._id.toString() === paymentId
    );

    if (!payment) {
      return NextResponse.json(
        {
          success: false,
          error: 'Payment record not found.',
        },
        { status: 404 }
      );
    }

    const proof = (payment.proofs || []).find(
      (entry: any) => entry._id.toString() === proofId
    );

    if (!proof) {
      return NextResponse.json(
        {
          success: false,
          error: 'Payment proof not found.',
        },
        { status: 404 }
      );
    }

    const download = searchParams.get('download') === 'true';

    const url = generatePrivatePaymentProofUrl(
      proof.publicId,
      proof.format,
      download
    );

    return NextResponse.json(
      {
        success: true,
        url,
        filename: proof.originalFilename,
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
    console.error('Payment proof viewing error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to access payment proof.',
      },
      { status: 500 }
    );
  }
}
