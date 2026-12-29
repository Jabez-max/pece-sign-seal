
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';

import dbConnect from '@/lib/mongodb';
import PaymentTransaction from '@/models/PaymentTransaction';
import Quotation from '@/models/Quotation';
import { requireAdmin } from '@/lib/require-admin';


function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin || !mongoose.isValidObjectId(admin.id)) {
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

    if (!transactionId || !mongoose.isValidObjectId(transactionId)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid transaction ID.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const transaction = await PaymentTransaction.findById(
      transactionId
    ).lean();

    if (!transaction) {
      return NextResponse.json(
        {
          success: false,
          error: 'Transaction not found.',
        },
        { status: 404 }
      );
    }

    if (!transaction.invoiceNumber || !transaction.invoiceIssuedAt) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please issue an invoice before downloading it.',
        },
        { status: 409 }
      );
    }

    const quotation = await Quotation.findById(
      transaction.quotationId
    ).lean();

    if (!quotation) {
      return NextResponse.json(
        {
          success: false,
          error: 'The original quotation could not be found.',
        },
        { status: 409 }
      );
    }

    const payments = (transaction.payments || []).map(
      (payment: any) => ({
        id: payment._id?.toString(),
        amount: roundMoney(Number(payment.amount || 0)),
        paymentDate: payment.paymentDate,
        paymentMethod: payment.paymentMethod,
        referenceNumber: payment.referenceNumber || '',
        notes: payment.notes || '',
      })
    );

    const totalAmount = roundMoney(
      Number(transaction.totalAmount || 0)
    );

    const paidAmount = roundMoney(
      payments.reduce(
        (sum: number, payment: { amount: number }) =>
          sum + payment.amount,
        0
      )
    );

    const outstandingBalance = roundMoney(
      Math.max(0, totalAmount - paidAmount)
    );

    return NextResponse.json(
      {
        success: true,

        invoice: {
          companyName: 'PECE Sign and Seal',
          companyTagline:
            'Professional Electronics Engineering Solutions | Sign, Seal & Technical Services',

          transactionNumber: transaction.transactionNumber,
          quotationNumber: transaction.quotationNumber,
          inquiryReferenceNumber:
            transaction.inquiryReferenceNumber,

          invoiceNumber: transaction.invoiceNumber,
          invoiceIssuedAt: transaction.invoiceIssuedAt,
          dueDate: transaction.dueDate,

          customer: transaction.customer,

          items: quotation.items.map((item: any) => ({
            description: item.description,
            quantity: Number(item.quantity),
            unitPrice: roundMoney(Number(item.unitPrice)),
            amount: roundMoney(Number(item.amount)),
          })),

          subtotal: roundMoney(Number(quotation.subtotal || 0)),
          discountAmount: roundMoney(
            Number(quotation.discountAmount || 0)
          ),
          additionalCharges: roundMoney(
            Number(quotation.additionalCharges || 0)
          ),

          totalAmount,
          paidAmount,
          outstandingBalance,

          currency: transaction.currency || 'PHP',
          status: transaction.status,

          payments,

          notes: quotation.notes || '',
          termsAndConditions:
            quotation.termsAndConditions || '',
        },
      },
      {
        headers: {
          'Cache-Control': 'private, no-store, max-age=0',
          Pragma: 'no-cache',
        },
      }
    );
  } catch (error) {
    console.error('Invoice data retrieval error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to retrieve invoice information.',
      },
      { status: 500 }
    );
  }
}
