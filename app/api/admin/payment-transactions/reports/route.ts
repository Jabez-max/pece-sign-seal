import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';

import dbConnect from '@/lib/mongodb';
import PaymentTransaction from '@/models/PaymentTransaction';
import { requireAdmin } from '@/lib/require-admin';

const paymentStatuses = [
  'Pending',
  'Awaiting Payment',
  'Partially Paid',
  'Fully Paid',
  'Overdue',
  'Cancelled',
] as const;

const MAX_REPORT_RECORDS = 5000;

function parseDateOnly(value: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;

  const [year, month, day] = value.split('-').map(Number);
  const check = new Date(Date.UTC(year, month - 1, day));

  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  // A date-only value is interpreted using Asia/Manila (UTC+8).
  return new Date(`${value}T00:00:00+08:00`);
}

function startOfNextManilaDay(value: string): Date | null {
  const start = parseDateOnly(value);
  if (!start) return null;
  return new Date(start.getTime() + 24 * 60 * 60 * 1000);
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function sumPayments(payments: Array<{ amount?: number }>) {
  return roundMoney(
    payments.reduce((sum, payment) => sum + Number(payment.amount || 0), 0)
  );
}

function getEffectiveStatus(
  storedStatus: string,
  totalAmount: number,
  paidAmount: number,
  invoiceIssuedAt: Date | null,
  dueDate: Date | null,
  now: Date
) {
  if (storedStatus === 'Cancelled') return 'Cancelled';

  const balance = roundMoney(Math.max(0, totalAmount - paidAmount));

  if (totalAmount > 0 && balance <= 0.005) return 'Fully Paid';

  if (
    invoiceIssuedAt &&
    dueDate &&
    dueDate.getTime() < now.getTime() &&
    balance > 0.005
  ) {
    return 'Overdue';
  }

  if (paidAmount > 0) return 'Partially Paid';
  if (invoiceIssuedAt) return 'Awaiting Payment';
  return 'Pending';
}

function isWithinRange(
  dateValue: Date | string | null | undefined,
  fromDate: Date | null,
  toExclusive: Date | null
) {
  if (!dateValue) return false;
  if (!fromDate && !toExclusive) return true;

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return false;

  if (fromDate && date < fromDate) return false;
  if (toExclusive && date >= toExclusive) return false;
  return true;
}

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin || !mongoose.isValidObjectId(admin.id)) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    await dbConnect();

    const { searchParams } = new URL(request.url);
    const from = searchParams.get('from')?.trim() || '';
    const to = searchParams.get('to')?.trim() || '';
    const statusValue = searchParams.get('status') || 'all';

    if (statusValue !== 'all' && !paymentStatuses.includes(statusValue as typeof paymentStatuses[number])) {
      return NextResponse.json(
        { success: false, error: 'Invalid report status filter.' },
        { status: 400 }
      );
    }

    const fromDate = from ? parseDateOnly(from) : null;
    const toExclusive = to ? startOfNextManilaDay(to) : null;

    if ((from && !fromDate) || (to && !toExclusive)) {
      return NextResponse.json(
        { success: false, error: 'Invalid report date. Use YYYY-MM-DD.' },
        { status: 400 }
      );
    }

    if (fromDate && toExclusive && fromDate >= toExclusive) {
      return NextResponse.json(
        { success: false, error: 'The start date must not be after the end date.' },
        { status: 400 }
      );
    }

    const mongoFilter: Record<string, unknown> = {};
    const conditions: Record<string, unknown>[] = [];

    if (fromDate || toExclusive) {
      const dateCondition: Record<string, Date> = {};
      if (fromDate) dateCondition.$gte = fromDate;
      if (toExclusive) dateCondition.$lt = toExclusive;

      // Include transactions created, invoiced, or paid during the selected period.
      conditions.push({
        $or: [
          { createdAt: dateCondition },
          { invoiceIssuedAt: dateCondition },
          { 'payments.paymentDate': dateCondition },
        ],
      });
    }

    if (conditions.length) mongoFilter.$and = conditions;

    const matchingCount = await PaymentTransaction.countDocuments(mongoFilter);

    if (matchingCount > MAX_REPORT_RECORDS) {
      return NextResponse.json(
        {
          success: false,
          error: `This report contains ${matchingCount} records. Narrow the date range to export up to ${MAX_REPORT_RECORDS} records at a time.`,
        },
        { status: 413 }
      );
    }

    const rows = await PaymentTransaction.find(mongoFilter)
      .sort({ createdAt: -1 })
      .limit(MAX_REPORT_RECORDS)
      .lean();

    const now = new Date();

    const mapped = rows.map((row: any) => {
      const allPayments = (row.payments || []).map((payment: any) => {
        const paymentDate = payment.paymentDate
          ? new Date(payment.paymentDate)
          : null;

        return {
          id: payment._id?.toString() || '',
          amount: roundMoney(Number(payment.amount || 0)),
          paymentDate: paymentDate && !Number.isNaN(paymentDate.getTime())
            ? paymentDate.toISOString()
            : null,
          paymentMethod: payment.paymentMethod || 'other',
          referenceNumber: payment.referenceNumber || '',
          inPeriod: isWithinRange(paymentDate, fromDate, toExclusive),
        };
      });

      const totalAmount = roundMoney(Number(row.totalAmount || 0));
      const paidAmount = sumPayments(allPayments);
      const collectedInPeriod = sumPayments(
        allPayments.filter((payment: any) => payment.inPeriod)
      );
      const outstandingBalance = roundMoney(
        Math.max(0, totalAmount - paidAmount)
      );

      const invoiceIssuedAt = row.invoiceIssuedAt
        ? new Date(row.invoiceIssuedAt)
        : null;
      const dueDate = row.dueDate ? new Date(row.dueDate) : null;

      const effectiveStatus = getEffectiveStatus(
        row.status,
        totalAmount,
        paidAmount,
        invoiceIssuedAt && !Number.isNaN(invoiceIssuedAt.getTime()) ? invoiceIssuedAt : null,
        dueDate && !Number.isNaN(dueDate.getTime()) ? dueDate : null,
        now
      );

      const createdAt = row.createdAt ? new Date(row.createdAt) : null;

      return {
        transactionNumber: row.transactionNumber || '',
        invoiceNumber: row.invoiceNumber || '',
        quotationNumber: row.quotationNumber || '',
        inquiryReferenceNumber: row.inquiryReferenceNumber || '',
        customerName: row.customer?.fullName || '',
        companyName: row.customer?.companyName || '',
        createdAt: createdAt && !Number.isNaN(createdAt.getTime()) ? createdAt.toISOString() : null,
        invoiceIssuedAt: invoiceIssuedAt && !Number.isNaN(invoiceIssuedAt.getTime()) ? invoiceIssuedAt.toISOString() : null,
        dueDate: dueDate && !Number.isNaN(dueDate.getTime()) ? dueDate.toISOString() : null,
        totalAmount,
        paidAmount,
        collectedInPeriod,
        outstandingBalance,
        currency: row.currency || 'PHP',
        status: effectiveStatus,
        payments: allPayments
          .filter((payment: any) => payment.inPeriod)
          .map(({ inPeriod: _inPeriod, ...payment }: any) => payment),
        invoiceIssuedInPeriod: isWithinRange(invoiceIssuedAt, fromDate, toExclusive),
      };
    });

    const transactions = statusValue === 'all'
      ? mapped
      : mapped.filter((row) => row.status === statusValue);

    const nonCancelled = transactions.filter((row) => row.status !== 'Cancelled');

    const summary = {
      totalTransactions: transactions.length,
      invoicesIssued: transactions.filter((row) => row.invoiceIssuedInPeriod).length,
      totalInvoiced: roundMoney(
        transactions
          .filter((row) => row.invoiceIssuedInPeriod && row.status !== 'Cancelled')
          .reduce((sum, row) => sum + row.totalAmount, 0)
      ),
      totalCollectedInPeriod: roundMoney(
        transactions.reduce((sum, row) => sum + row.collectedInPeriod, 0)
      ),
      totalCollectedLifetime: roundMoney(
        transactions.reduce((sum, row) => sum + row.paidAmount, 0)
      ),
      outstandingBalance: roundMoney(
        nonCancelled.reduce((sum, row) => sum + row.outstandingBalance, 0)
      ),
      overdueTransactions: transactions.filter((row) => row.status === 'Overdue').length,
      partiallyPaidTransactions: transactions.filter((row) => row.status === 'Partially Paid').length,
      fullyPaidTransactions: transactions.filter((row) => row.status === 'Fully Paid').length,
    };

    return NextResponse.json(
      {
        success: true,
        generatedAt: now.toISOString(),
        filters: {
          from: from || null,
          to: to || null,
          status: statusValue,
          dateBasis: 'Transactions created, invoices issued, or payments recorded within the selected dates (Philippine time).',
        },
        summary,
        transactions,
      },
      {
        headers: {
          'Cache-Control': 'private, no-store, max-age=0',
          Pragma: 'no-cache',
        },
      }
    );
  } catch (error) {
    console.error('Payment report generation error:', error);

    return NextResponse.json(
      { success: false, error: 'Unable to generate the payment report.' },
      { status: 500 }
    );
  }
}
