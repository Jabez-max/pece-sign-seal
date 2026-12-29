import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import PaymentTransaction from '@/models/PaymentTransaction';
import {
  sendPaymentReminder,
  type PaymentReminderType,
} from '@/lib/email';

const REMINDER_DAYS_BEFORE_DUE = 3;
const MAX_TRANSACTIONS_PER_RUN = 250;
const DAY_MS = 24 * 60 * 60 * 1000;

const eligibleStatuses = [
  'Awaiting Payment',
  'Partially Paid',
  'Overdue',
] as const;

function manilaDateString(value: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}

function formatManilaDate(value: Date): string {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(value);
}

function calendarDayNumber(value: string): number {
  return Date.parse(`${value}T00:00:00.000Z`);
}

function getReminderType(
  dueDateKey: string,
  todayKey: string,
): { type: PaymentReminderType; daysOverdue?: number } | null {
  const difference = Math.round(
    (calendarDayNumber(dueDateKey) - calendarDayNumber(todayKey)) / DAY_MS,
  );

  if (difference === REMINDER_DAYS_BEFORE_DUE) {
    return { type: 'before_due' };
  }

  if (difference === 0) {
    return { type: 'due_today' };
  }

  // Send one overdue notice on the first calendar day after the due date.
  // This avoids sending repeated daily emails to the same customer.
  if (difference < 0) {
    return { type: 'overdue', daysOverdue: Math.abs(difference) };
  }

  return null;
}

function isValidCronSecret(request: NextRequest): boolean {
  const expectedSecret = process.env.CRON_SECRET;
  const authorization = request.headers.get('authorization') ?? '';
  const suppliedSecret = authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length).trim()
    : '';

  if (!expectedSecret || !suppliedSecret) return false;

  const expected = Buffer.from(expectedSecret);
  const supplied = Buffer.from(suppliedSecret);

  return expected.length === supplied.length && timingSafeEqual(expected, supplied);
}

function calculateAmounts(transaction: {
  totalAmount?: number;
  payments?: Array<{ amount?: number }>;
}) {
  const totalAmount = Math.round(
    (Number(transaction.totalAmount ?? 0) + Number.EPSILON) * 100,
  ) / 100;

  const paidAmount = Math.round(
    ((transaction.payments ?? []).reduce(
      (sum, payment) => sum + Number(payment.amount ?? 0),
      0,
    ) + Number.EPSILON) * 100,
  ) / 100;

  const outstandingBalance = Math.round(
    (Math.max(0, totalAmount - paidAmount) + Number.EPSILON) * 100,
  ) / 100;

  return { totalAmount, paidAmount, outstandingBalance };
}

async function runPaymentReminders(dryRun = false) {
  await dbConnect();

  const now = new Date();
  const todayKey = manilaDateString(now);

  const transactions = await PaymentTransaction.find({
    invoiceNumber: { $exists: true, $nin: ['', null] },
    invoiceIssuedAt: { $ne: null },
    dueDate: { $ne: null },
    status: { $in: [...eligibleStatuses] },
  })
    .sort({ dueDate: 1 })
    .limit(MAX_TRANSACTIONS_PER_RUN)
    .lean();

  const summary = {
    success: true,
    date: todayKey,
    scanned: transactions.length,
    sent: 0,
    skipped: 0,
    failed: 0,
    wouldSend: 0,
    dryRun,
    results: [] as Array<{
      transactionNumber: string;
      reminderType?: PaymentReminderType;
      status: 'sent' | 'skipped' | 'failed' | 'would_send';
      reason?: string;
      emailId?: string | null;
    }>,
  };

  for (const transaction of transactions) {
    const transactionNumber = String(transaction.transactionNumber ?? 'Unknown');
    const dueDate = transaction.dueDate ? new Date(transaction.dueDate) : null;
    const invoiceNumber = String(transaction.invoiceNumber ?? '').trim();
    const customer = transaction.customer;

    if (
      !dueDate ||
      Number.isNaN(dueDate.getTime()) ||
      !invoiceNumber ||
      !customer?.email ||
      !customer?.fullName
    ) {
      summary.skipped += 1;
      summary.results.push({
        transactionNumber,
        status: 'skipped',
        reason: 'Missing or invalid invoice, due date, or customer email details.',
      });
      continue;
    }

    const { totalAmount, paidAmount, outstandingBalance } = calculateAmounts({
      totalAmount: transaction.totalAmount,
      payments: transaction.payments,
    });

    if (outstandingBalance <= 0.005) {
      summary.skipped += 1;
      summary.results.push({
        transactionNumber,
        status: 'skipped',
        reason: 'No outstanding balance remains.',
      });
      continue;
    }

    const dueDateKey = manilaDateString(dueDate);
    const reminder = getReminderType(dueDateKey, todayKey);

    if (!reminder) {
      summary.skipped += 1;
      summary.results.push({
        transactionNumber,
        status: 'skipped',
        reason: 'No reminder is scheduled for this transaction today.',
      });
      continue;
    }

    const reminderKey = `${reminder.type}:${dueDateKey}`;
    const previousReminders = (transaction.paymentReminders ?? []) as Array<{
      reminderKey?: string;
    }>;

    if (previousReminders.some((entry) => entry.reminderKey === reminderKey)) {
      summary.skipped += 1;
      summary.results.push({
        transactionNumber,
        reminderType: reminder.type,
        status: 'skipped',
        reason: 'This reminder was already recorded for the current due date.',
      });
      continue;
    }

    if (dryRun) {
      summary.wouldSend += 1;
      summary.results.push({
        transactionNumber,
        reminderType: reminder.type,
        status: 'would_send',
        reason: `Eligible for ${reminder.type} reminder; no email was sent in dry-run mode.`,
      });
      continue;
    }

    try {
      const emailResult = await sendPaymentReminder({
        email: String(customer.email),
        customerName: String(customer.fullName),
        transactionNumber,
        invoiceNumber,
        quotationNumber: transaction.quotationNumber
          ? String(transaction.quotationNumber)
          : undefined,
        dueDate: formatManilaDate(dueDate),
        totalAmount,
        paidAmount,
        outstandingBalance,
        currency: transaction.currency ? String(transaction.currency) : 'PHP',
        reminderType: reminder.type,
        ...(reminder.daysOverdue !== undefined
          ? { daysOverdue: reminder.daysOverdue }
          : {}),
      });

      // Resend receives a stable idempotency key from sendPaymentReminder().
      // This conditional update also prevents duplicate reminder log entries.
      await PaymentTransaction.updateOne(
        {
          _id: transaction._id,
          'paymentReminders.reminderKey': { $ne: reminderKey },
        },
        {
          $push: {
            paymentReminders: {
              reminderKey,
              reminderType: reminder.type,
              sentAt: new Date(),
              emailId: emailResult.id ?? '',
              dueDateAtSend: dueDate,
              outstandingBalanceAtSend: outstandingBalance,
            },
          },
        },
      );

      summary.sent += 1;
      summary.results.push({
        transactionNumber,
        reminderType: reminder.type,
        status: 'sent',
        emailId: emailResult.id,
      });

      console.log('Payment reminder email sent:', {
        transactionNumber,
        invoiceNumber,
        reminderType: reminder.type,
        emailId: emailResult.id,
      });
    } catch (error) {
      summary.failed += 1;
      summary.results.push({
        transactionNumber,
        reminderType: reminder.type,
        status: 'failed',
        reason: error instanceof Error ? error.message : 'Unknown email error.',
      });

      console.error('Payment reminder email failed:', {
        transactionNumber,
        invoiceNumber,
        reminderType: reminder.type,
        error,
      });
    }
  }

  return summary;
}

export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET) {
    return NextResponse.json(
      { success: false, error: 'CRON_SECRET is not configured.' },
      { status: 503 },
    );
  }

  if (!isValidCronSecret(request)) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized.' },
      { status: 401 },
    );
  }

  try {
    const dryRun = request.nextUrl.searchParams.get('dryRun') === 'true';
    const result = await runPaymentReminders(dryRun);
    return NextResponse.json(result, {
      status: result.failed > 0 ? 207 : 200,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error) {
    console.error('Payment reminder scheduler error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to process payment reminders.' },
      { status: 500 },
    );
  }
}
