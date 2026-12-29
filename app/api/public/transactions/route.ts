
import { NextRequest, NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import TransactionRecord from '@/models/TransactionRecord';

function serializePublicTransaction(
  record: Record<string, unknown>
) {
  const rawDate = record.completionDate;

  return {
    id: String(record._id),
    referenceNumber: record.referenceNumber,
    title: record.title,
    serviceCategory: record.serviceCategory,
    publicSummary: record.publicSummary,

    completionDate: rawDate
      ? new Date(rawDate as string).toISOString().slice(0, 10)
      : null,

    verificationStatus: 'verified',

    verifiedAt: record.verifiedAt ?? null,
  };
}

export async function GET(request: NextRequest) {
  try {
    await dbConnect();

    const { searchParams } = new URL(request.url);

    const referenceNumber = (
      searchParams.get('reference') ?? ''
    )
      .trim()
      .toUpperCase();

    // Keep enum values as exact string literals.
    const publicFilter = {
      status: 'published' as const,
      verificationStatus: 'verified' as const,
      approvedForPublicDisplay: true,
    };

    const headers = {
      'Cache-Control': 'no-store',
    };

    // ===========================================
    // VERIFY ONE PUBLIC REFERENCE NUMBER
    // ===========================================

    if (referenceNumber) {
      if (
        !/^PECE-TX-\d{8}-[A-F0-9]{6}$/.test(referenceNumber)
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'Invalid transaction reference number.',
          },
          {
            status: 400,
            headers,
          }
        );
      }

      const record = await TransactionRecord.findOne({
        ...publicFilter,
        referenceNumber,
      })
        .select(
          '_id referenceNumber title serviceCategory publicSummary completionDate verificationStatus verifiedAt'
        )
        .lean();

      if (!record) {
        return NextResponse.json(
          {
            success: false,
            error:
              'No verified public transaction was found for this reference number.',
          },
          {
            status: 404,
            headers,
          }
        );
      }

      return NextResponse.json(
        {
          success: true,
          transaction: serializePublicTransaction(
            record as unknown as Record<string, unknown>
          ),
        },
        { headers }
      );
    }

    // ===========================================
    // PUBLIC TRANSACTION LIST
    // ===========================================

    const limitValue = Number.parseInt(
      searchParams.get('limit') ?? '8',
      10
    );

    const limit = Number.isFinite(limitValue)
      ? Math.min(12, Math.max(1, limitValue))
      : 8;

    const records = await TransactionRecord.find(
      publicFilter
    )
      .select(
        '_id referenceNumber title serviceCategory publicSummary completionDate verificationStatus verifiedAt sortOrder'
      )
      .sort({
        sortOrder: 1,
        completionDate: -1,
        createdAt: -1,
      })
      .limit(limit)
      .lean();

    return NextResponse.json(
      {
        success: true,
        transactions: records.map((record) =>
          serializePublicTransaction(
            record as unknown as Record<string, unknown>
          )
        ),
      },
      { headers }
    );
  } catch (error) {
    console.error(
      'Public transaction records error:',
      error
    );

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load verified transaction records.',
      },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}
