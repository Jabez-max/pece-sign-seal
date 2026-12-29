import { timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import Inquiry from '@/models/Inquiry';
import Quotation from '@/models/Quotation';
import FollowUpNotification from '@/models/FollowUpNotification';
import {
  sendInquiryFollowUp,
  sendQuotationFollowUp,
} from '@/lib/email-follow-ups';

const INQUIRY_FOLLOW_UP_DAYS = 2;
const QUOTATION_FOLLOW_UP_DAYS = 3;
const MAX_RECORDS_PER_TYPE = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

function isAuthorized(request: NextRequest): boolean {
  const expectedSecret = process.env.CRON_SECRET;
  const authorization = request.headers.get('authorization') ?? '';
  const suppliedSecret = authorization.startsWith('Bearer ')
    ? authorization.slice('Bearer '.length).trim()
    : '';

  if (!expectedSecret || !suppliedSecret) return false;

  const expected = Buffer.from(expectedSecret);
  const supplied = Buffer.from(suppliedSecret);

  return (
    expected.length === supplied.length &&
    timingSafeEqual(expected, supplied)
  );
}

function formatManilaDate(value: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    error.code === 11000
  );
}

async function runFollowUps(dryRun: boolean) {
  await dbConnect();

  const now = new Date();
  const inquiryCutoff = new Date(
    now.getTime() - INQUIRY_FOLLOW_UP_DAYS * DAY_MS,
  );
  const quotationCutoff = new Date(
    now.getTime() - QUOTATION_FOLLOW_UP_DAYS * DAY_MS,
  );

  // Use updatedAt to avoid following up based only on the original submission
  // date when an inquiry has been updated more recently. Older records without
  // updatedAt fall back to createdAt.
  const inquiryStatusFilter = {
    status: { $in: ['pending', 'reviewing'] },
  };
  const inquiryAgeFilter = {
    $or: [
      { updatedAt: { $lte: inquiryCutoff } },
      { updatedAt: null, createdAt: { $lte: inquiryCutoff } },
    ],
  };
  const inquiryContactFilter = {
    email: { $exists: true, $nin: ['', null] },
    fullName: { $exists: true, $nin: ['', null] },
  };

  const quotationStatusFilter = { status: 'sent' };
  const quotationAgeFilter = {
    updatedAt: { $lte: quotationCutoff },
  };
  const quotationContactFilter = {
    'customer.email': { $exists: true, $nin: ['', null] },
    'customer.fullName': { $exists: true, $nin: ['', null] },
  };
  const quotationValidityFilter = {
    $or: [
      { validUntil: null },
      { validUntil: { $exists: false } },
      { validUntil: { $gte: now } },
    ],
  };

  // Staged counts show exactly which eligibility condition removes records.
  const [
    totalInquiries,
    inquiriesWithEligibleStatus,
    inquiriesOldEnough,
    inquiriesWithContact,
    totalQuotations,
    quotationsWithEligibleStatus,
    quotationsOldEnough,
    quotationsWithContact,
    quotationsStillValid,
  ] = await Promise.all([
    Inquiry.countDocuments({}),
    Inquiry.countDocuments(inquiryStatusFilter),
    Inquiry.countDocuments({
      $and: [inquiryStatusFilter, inquiryAgeFilter],
    }),
    Inquiry.countDocuments({
      $and: [inquiryStatusFilter, inquiryContactFilter],
    }),
    Quotation.countDocuments({}),
    Quotation.countDocuments(quotationStatusFilter),
    Quotation.countDocuments({
      $and: [quotationStatusFilter, quotationAgeFilter],
    }),
    Quotation.countDocuments({
      $and: [quotationStatusFilter, quotationContactFilter],
    }),
    Quotation.countDocuments({
      $and: [
        quotationStatusFilter,
        quotationAgeFilter,
        quotationContactFilter,
        quotationValidityFilter,
      ],
    }),
  ]);

  const inquiries = await Inquiry.find({
    $and: [inquiryStatusFilter, inquiryAgeFilter, inquiryContactFilter],
  })
    .sort({ updatedAt: 1, createdAt: 1 })
    .limit(MAX_RECORDS_PER_TYPE)
    .lean();

  const quotations = await Quotation.find({
    $and: [
      quotationStatusFilter,
      quotationAgeFilter,
      quotationContactFilter,
      quotationValidityFilter,
    ],
  })
    .sort({ updatedAt: 1 })
    .limit(MAX_RECORDS_PER_TYPE)
    .lean();

  const inquiryKeys = inquiries.map(
    (item: any) => `inquiry:${String(item._id)}:day-2`,
  );
  const quotationKeys = quotations.map(
    (item: any) => `quotation:${String(item._id)}:day-3`,
  );
  const allKeys = [...inquiryKeys, ...quotationKeys];

  const existingLogs = allKeys.length
    ? await FollowUpNotification.find({ followUpKey: { $in: allKeys } })
        .select({ followUpKey: 1 })
        .lean()
    : [];
  const sentKeys = new Set(
    existingLogs.map((item: any) => String(item.followUpKey)),
  );

  const summary = {
    success: true,
    date: formatManilaDate(now),
    dryRun,
    diagnostics: {
      inquiryCutoff: inquiryCutoff.toISOString(),
      quotationCutoff: quotationCutoff.toISOString(),
      inquiries: {
        totalRecords: totalInquiries,
        matchingStatus: inquiriesWithEligibleStatus,
        oldEnoughByUpdatedAtOrCreatedAt: inquiriesOldEnough,
        withRequiredContactAmongMatchingStatus: inquiriesWithContact,
        eligibleBeforeDuplicateCheck: inquiries.length,
      },
      quotations: {
        totalRecords: totalQuotations,
        matchingStatus: quotationsWithEligibleStatus,
        oldEnoughByUpdatedAt: quotationsOldEnough,
        withRequiredContactAmongMatchingStatus: quotationsWithContact,
        stillValidAndEligibleBeforeDuplicateCheck: quotationsStillValid,
      },
    },
    scannedInquiries: inquiries.length,
    scannedQuotations: quotations.length,
    wouldSend: 0,
    sent: 0,
    skipped: 0,
    failed: 0,
    results: [] as Array<{
      type: 'inquiry_status_update' | 'quotation_response_reminder';
      reference: string;
      status: 'would_send' | 'sent' | 'skipped' | 'failed';
      reason?: string;
      emailId?: string | null;
    }>,
  };

  for (const inquiry of inquiries as any[]) {
    const reference = String(inquiry.referenceNumber ?? inquiry._id);
    const key = `inquiry:${String(inquiry._id)}:day-2`;

    if (sentKeys.has(key)) {
      summary.skipped += 1;
      summary.results.push({
        type: 'inquiry_status_update',
        reference,
        status: 'skipped',
        reason: 'The inquiry follow-up was already recorded.',
      });
      continue;
    }

    if (dryRun) {
      summary.wouldSend += 1;
      summary.results.push({
        type: 'inquiry_status_update',
        reference,
        status: 'would_send',
        reason: `Inquiry has not been updated for at least ${INQUIRY_FOLLOW_UP_DAYS} days.`,
      });
      continue;
    }

    try {
      const emailResult = await sendInquiryFollowUp({
        email: String(inquiry.email),
        customerName: String(inquiry.fullName),
        referenceNumber: reference,
        serviceRequired: inquiry.serviceRequired
          ? String(inquiry.serviceRequired)
          : undefined,
      });

      await FollowUpNotification.create({
        followUpKey: key,
        followUpType: 'inquiry_status_update',
        entityType: 'Inquiry',
        entityId: inquiry._id,
        entityReference: reference,
        recipientEmail: String(inquiry.email),
        emailId: emailResult.id ?? '',
        sentAt: new Date(),
      });

      sentKeys.add(key);
      summary.sent += 1;
      summary.results.push({
        type: 'inquiry_status_update',
        reference,
        status: 'sent',
        emailId: emailResult.id,
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        sentKeys.add(key);
        summary.skipped += 1;
        summary.results.push({
          type: 'inquiry_status_update',
          reference,
          status: 'skipped',
          reason: 'A follow-up log already exists for this inquiry.',
        });
        continue;
      }

      summary.failed += 1;
      summary.results.push({
        type: 'inquiry_status_update',
        reference,
        status: 'failed',
        reason: error instanceof Error ? error.message : 'Unknown email error.',
      });
      console.error('Inquiry follow-up failed:', { reference, error });
    }
  }

  for (const quotation of quotations as any[]) {
    const reference = String(quotation.quotationNumber ?? quotation._id);
    const key = `quotation:${String(quotation._id)}:day-3`;

    if (sentKeys.has(key)) {
      summary.skipped += 1;
      summary.results.push({
        type: 'quotation_response_reminder',
        reference,
        status: 'skipped',
        reason: 'The quotation follow-up was already recorded.',
      });
      continue;
    }

    if (dryRun) {
      summary.wouldSend += 1;
      summary.results.push({
        type: 'quotation_response_reminder',
        reference,
        status: 'would_send',
        reason: `Quotation has remained sent for at least ${QUOTATION_FOLLOW_UP_DAYS} days.`,
      });
      continue;
    }

    try {
      const emailResult = await sendQuotationFollowUp({
        email: String(quotation.customer.email),
        customerName: String(quotation.customer.fullName),
        quotationNumber: reference,
        inquiryReferenceNumber: String(quotation.inquiryReferenceNumber ?? ''),
        totalAmount: Number(quotation.totalAmount ?? 0),
        currency: quotation.currency ? String(quotation.currency) : 'PHP',
        validUntil: quotation.validUntil ?? null,
      });

      await FollowUpNotification.create({
        followUpKey: key,
        followUpType: 'quotation_response_reminder',
        entityType: 'Quotation',
        entityId: quotation._id,
        entityReference: reference,
        recipientEmail: String(quotation.customer.email),
        emailId: emailResult.id ?? '',
        sentAt: new Date(),
      });

      sentKeys.add(key);
      summary.sent += 1;
      summary.results.push({
        type: 'quotation_response_reminder',
        reference,
        status: 'sent',
        emailId: emailResult.id,
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        sentKeys.add(key);
        summary.skipped += 1;
        summary.results.push({
          type: 'quotation_response_reminder',
          reference,
          status: 'skipped',
          reason: 'A follow-up log already exists for this quotation.',
        });
        continue;
      }

      summary.failed += 1;
      summary.results.push({
        type: 'quotation_response_reminder',
        reference,
        status: 'failed',
        reason: error instanceof Error ? error.message : 'Unknown email error.',
      });
      console.error('Quotation follow-up failed:', { reference, error });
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

  if (!isAuthorized(request)) {
    return NextResponse.json(
      { success: false, error: 'Unauthorized.' },
      { status: 401 },
    );
  }

  try {
    const dryRun = request.nextUrl.searchParams.get('dryRun') !== 'false';
    const result = await runFollowUps(dryRun);

    return NextResponse.json(result, {
      status: result.failed > 0 ? 207 : 200,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error) {
    console.error('Customer follow-up scheduler error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to process customer follow-ups.' },
      { status: 500 },
    );
  }
}
