
import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import TransactionRecord from '@/models/TransactionRecord';
import AuditLog from '@/models/AuditLog';
import { requireAdmin } from '@/lib/require-admin';

type AuditChange = {
  field: string;
  previousValue: unknown;
  newValue: unknown;
  changed: boolean;
};

const transactionRecordAuditFields = [
  'title',
  'serviceCategory',
  'publicSummary',
  'privateCustomerName',
  'internalNotes',
  'verificationNotes',
  'completionDate',
  'relatedProjectNumber',
  'verificationStatus',
  'approvedForPublicDisplay',
  'status',
  'sortOrder',
] as const;

type AuditSnapshot = Record<string, unknown> | null;

function comparableAuditValue(field: string, value: unknown): unknown {
  if (field === 'completionDate') {
    if (!value) return null;
    const date = value instanceof Date ? value : new Date(String(value));
    return Number.isNaN(date.getTime())
      ? null
      : date.toISOString().slice(0, 10);
  }

  return value ?? null;
}

function storedAuditValue(field: string, value: unknown): unknown {
  // Keep the text itself out of the audit collection; only indicate that the
  // public summary was set/updated.
  if (field === 'publicSummary') {
    return value ? '[content set/updated]' : null;
  }

  if (
    field === 'privateCustomerName' ||
    field === 'internalNotes' ||
    field === 'verificationNotes'
  ) {
    return value ? '[redacted]' : null;
  }

  return comparableAuditValue(field, value);
}

function buildTransactionRecordAuditChanges(
  previous: AuditSnapshot,
  next: AuditSnapshot
): AuditChange[] {
  const changes: AuditChange[] = [];

  for (const field of transactionRecordAuditFields) {
    const previousRaw = previous ? previous[field] : null;
    const nextRaw = next ? next[field] : null;
    const previousComparable = comparableAuditValue(field, previousRaw);
    const nextComparable = comparableAuditValue(field, nextRaw);

    if (
      JSON.stringify(previousComparable) ===
      JSON.stringify(nextComparable)
    ) {
      continue;
    }

    changes.push({
      field,
      previousValue: previous
        ? storedAuditValue(field, previousRaw)
        : null,
      newValue: next
        ? storedAuditValue(field, nextRaw)
        : null,
      changed: true,
    });
  }

  return changes;
}

function getTransactionRecordAuditAction(changes: AuditChange[]) {
  const fields = new Set(changes.map((change) => change.field));

  if (fields.has('verificationStatus')) {
    return 'transaction_record_verification_changed';
  }

  if (fields.has('approvedForPublicDisplay')) {
    return 'transaction_record_approval_changed';
  }

  if (fields.has('status')) {
    return 'transaction_record_status_changed';
  }

  return 'transaction_record_updated';
}

async function recordTransactionRecordAuditLog(params: {
  adminId: string;
  action: string;
  entityId: string;
  entityReference: string;
  description: string;
  changes: AuditChange[];
}): Promise<boolean> {
  try {
    if (!mongoose.isValidObjectId(params.adminId)) {
      throw new Error('Invalid administrator ID for audit log.');
    }

    await AuditLog.create({
      actorId: new mongoose.Types.ObjectId(params.adminId),
      actorRole: 'admin',
      action: params.action,
      module: 'transactions',
      entityType: 'transaction_record',
      entityId: params.entityId,
      entityReference: params.entityReference,
      description: params.description,
      changes: params.changes,
    });

    return true;
  } catch (error) {
    // The transaction record operation remains saved. The response explicitly
    // reports whether the separate audit record was written successfully.
    console.error('Transaction record audit log write failed:', error);
    return false;
  }
}

const verificationStatuses = [
  'pending',
  'verified',
  'rejected',
] as const;

const recordStatuses = [
  'draft',
  'published',
  'archived',
] as const;

const dateSchema = z.string().regex(
  /^\d{4}-\d{2}-\d{2}$/,
  'Use a valid completion date.'
);

const transactionFieldsSchema = z.object({
  title: z.string().trim().min(3).max(160),

  serviceCategory: z.string().trim().min(2).max(100),

  publicSummary: z.string().trim().min(10).max(600),

  completionDate: dateSchema,

  relatedProjectNumber: z.string()
    .trim()
    .max(60)
    .default(''),

  privateCustomerName: z.string()
    .trim()
    .max(160)
    .default(''),

  internalNotes: z.string()
    .trim()
    .max(2000)
    .default(''),

  verificationNotes: z.string()
    .trim()
    .max(2000)
    .default(''),

  verificationStatus: z.enum(verificationStatuses)
    .default('pending'),

  approvedForPublicDisplay: z.boolean()
    .default(false),

  status: z.enum(recordStatuses)
    .default('draft'),

  sortOrder: z.number()
    .int()
    .min(0)
    .max(100000)
    .default(0),
});

const createTransactionSchema = transactionFieldsSchema;

const updateTransactionSchema =
  transactionFieldsSchema.partial().extend({
    id: z.string().regex(/^[a-f\d]{24}$/i),
  });

function parseCompletionDate(value: string) {
  const date = new Date(`${value}T12:00:00.000Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error('Invalid transaction completion date.');
  }

  return date;
}

function serializeTransaction(
  record: Record<string, unknown>
) {
  return {
    id: String(record._id),

    referenceNumber: record.referenceNumber,

    title: record.title,
    serviceCategory: record.serviceCategory,
    publicSummary: record.publicSummary,

    completionDate: record.completionDate
      ? new Date(
          record.completionDate as string
        ).toISOString().slice(0, 10)
      : null,

    relatedProjectNumber:
      record.relatedProjectNumber ?? '',

    privateCustomerName:
      record.privateCustomerName ?? '',

    internalNotes:
      record.internalNotes ?? '',

    verificationNotes:
      record.verificationNotes ?? '',

    verificationStatus:
      record.verificationStatus,

    verifiedBy: record.verifiedBy
      ? String(record.verifiedBy)
      : null,

    verifiedAt: record.verifiedAt ?? null,

    approvedForPublicDisplay:
      record.approvedForPublicDisplay ?? false,

    approvedBy: record.approvedBy
      ? String(record.approvedBy)
      : null,

    approvedAt: record.approvedAt ?? null,

    status: record.status,

    sortOrder: record.sortOrder ?? 0,

    publishedAt: record.publishedAt ?? null,

    createdAt: record.createdAt ?? null,
    updatedAt: record.updatedAt ?? null,
  };
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function createReferenceNumber() {
  const datePart = new Date()
    .toISOString()
    .slice(0, 10)
    .replaceAll('-', '');

  const randomPart = randomBytes(3)
    .toString('hex')
    .toUpperCase();

  return `PECE-TX-${datePart}-${randomPart}`;
}

// ===========================================
// GET: LIST TRANSACTION RECORDS
// ===========================================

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

    await dbConnect();

    const { searchParams } = new URL(request.url);

    const pageValue = Number.parseInt(
      searchParams.get('page') ?? '1',
      10
    );

    const limitValue = Number.parseInt(
      searchParams.get('limit') ?? '10',
      10
    );

    const page = Number.isFinite(pageValue)
      ? Math.max(1, pageValue)
      : 1;

    const limit = Number.isFinite(limitValue)
      ? Math.min(50, Math.max(1, limitValue))
      : 10;

    const search = (searchParams.get('search') ?? '')
      .trim()
      .slice(0, 100);

    const rawStatus = searchParams.get('status') ?? 'all';

    const rawVerification =
      searchParams.get('verification') ?? 'all';

    const filter: Record<string, unknown> = {};

    if (rawStatus !== 'all') {
      if (!recordStatuses.includes(
        rawStatus as typeof recordStatuses[number]
      )) {
        return NextResponse.json(
          {
            success: false,
            error: 'Invalid publication status.',
          },
          { status: 400 }
        );
      }

      filter.status = rawStatus;
    }

    if (rawVerification !== 'all') {
      if (!verificationStatuses.includes(
        rawVerification as typeof verificationStatuses[number]
      )) {
        return NextResponse.json(
          {
            success: false,
            error: 'Invalid verification status.',
          },
          { status: 400 }
        );
      }

      filter.verificationStatus = rawVerification;
    }

    if (search) {
      const expression = new RegExp(
        escapeRegex(search),
        'i'
      );

      filter.$or = [
        { referenceNumber: expression },
        { title: expression },
        { serviceCategory: expression },
        { privateCustomerName: expression },
        { relatedProjectNumber: expression },
      ];
    }

    const skip = (page - 1) * limit;

    const [
      rows,
      total,
      verified,
      published,
      pending,
      drafts,
    ] = await Promise.all([
      TransactionRecord.find(filter)
        .sort({ sortOrder: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      TransactionRecord.countDocuments({}),

      TransactionRecord.countDocuments({
        verificationStatus: 'verified',
      }),

      TransactionRecord.countDocuments({
        status: 'published',
      }),

      TransactionRecord.countDocuments({
        verificationStatus: 'pending',
      }),

      TransactionRecord.countDocuments({
        status: 'draft',
      }),
    ]);

    return NextResponse.json({
      success: true,

      transactions: rows.map((row) =>
        serializeTransaction(
          row as unknown as Record<string, unknown>
        )
      ),

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },

      stats: {
        total,
        verified,
        published,
        pending,
        drafts,
      },
    });
  } catch (error) {
    console.error('Transaction records listing error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load transaction records.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// POST: CREATE TRANSACTION RECORD
// ===========================================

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

    const body = await request.json();

    const validation =
      createTransactionSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the transaction information.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    if (
      data.approvedForPublicDisplay &&
      data.verificationStatus !== 'verified'
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Verify the transaction before approving it for public display.',
        },
        { status: 400 }
      );
    }

    if (
      data.status === 'published' &&
      (
        data.verificationStatus !== 'verified' ||
        !data.approvedForPublicDisplay
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Verification and administrator approval are required before publishing.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const completionDate =
      parseCompletionDate(data.completionDate);

    const adminId =
      new mongoose.Types.ObjectId(admin.id);

    const isVerified =
      data.verificationStatus === 'verified';

    const isApproved =
      data.approvedForPublicDisplay && isVerified;

    const transaction = await TransactionRecord.create({
      ...data,

      referenceNumber: createReferenceNumber(),

      completionDate,

      verifiedBy: isVerified ? adminId : null,
      verifiedAt: isVerified ? new Date() : null,

      approvedBy: isApproved ? adminId : null,
      approvedAt: isApproved ? new Date() : null,

      createdBy: adminId,
      updatedBy: adminId,

      publishedAt:
        data.status === 'published' ? new Date() : null,
    });

    const createdSnapshot = transaction.toObject() as unknown as Record<string, unknown>;
    const createChanges = buildTransactionRecordAuditChanges(null, createdSnapshot);
    const auditLogSaved = await recordTransactionRecordAuditLog({
      adminId: admin.id,
      action: 'transaction_record_created',
      entityId: transaction._id.toString(),
      entityReference: transaction.referenceNumber,
      description: `Created transaction record ${transaction.referenceNumber}.`,
      changes: createChanges,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Transaction record created successfully.',
        auditLogSaved,
        transaction: serializeTransaction(
          transaction.toObject() as unknown as Record<string, unknown>
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Transaction record creation error:', error);

    const mongoError = error as { code?: number };

    if (mongoError.code === 11000) {
      return NextResponse.json(
        {
          success: false,
          error: 'Reference number conflict. Please try again.',
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to create transaction record.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// PATCH: UPDATE TRANSACTION RECORD
// ===========================================

export async function PATCH(request: NextRequest) {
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

    const body = await request.json();

    const validation =
      updateTransactionSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid transaction record update.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { id, ...updates } = validation.data;

    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid transaction record ID.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const transaction =
      await TransactionRecord.findById(id);

    if (!transaction) {
      return NextResponse.json(
        {
          success: false,
          error: 'Transaction record not found.',
        },
        { status: 404 }
      );
    }

    const previousSnapshot = transaction.toObject() as unknown as Record<string, unknown>;

    const publicContentFields = [
      'title',
      'serviceCategory',
      'publicSummary',
      'completionDate',
      'relatedProjectNumber',
    ];

    const publicContentChanged =
      publicContentFields.some((field) =>
        Object.prototype.hasOwnProperty.call(updates, field)
      );

    const explicitReapproval =
      updates.approvedForPublicDisplay === true;

    const nextVerification =
      updates.verificationStatus ??
      transaction.verificationStatus;

    let nextApproval =
      updates.approvedForPublicDisplay ??
      transaction.approvedForPublicDisplay;

    if (publicContentChanged && !explicitReapproval) {
      nextApproval = false;
    }

    const nextStatus = updates.status ?? (
      publicContentChanged && !explicitReapproval
        ? 'draft'
        : transaction.status
    );

    if (
      nextApproval &&
      nextVerification !== 'verified'
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Only verified transactions can be approved for public display.',
        },
        { status: 400 }
      );
    }

    if (
      nextStatus === 'published' &&
      (
        nextVerification !== 'verified' ||
        !nextApproval
      )
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Verification and administrator approval are required before publishing.',
        },
        { status: 400 }
      );
    }

    // Apply validated fields.
    for (const [key, value] of Object.entries(updates)) {
      if (value === undefined) continue;

      if (key === 'completionDate') {
        transaction.set(
          key,
          parseCompletionDate(value as string)
        );
      } else if (
        key !== 'verificationStatus' &&
        key !== 'approvedForPublicDisplay' &&
        key !== 'status'
      ) {
        transaction.set(key, value);
      }
    }

    const adminId =
      new mongoose.Types.ObjectId(admin.id);

    // Update verification audit trail.
    if (updates.verificationStatus !== undefined) {
      transaction.verificationStatus = nextVerification;

      if (nextVerification === 'verified') {
        transaction.verifiedBy = adminId;
        transaction.verifiedAt = new Date();
      } else {
        transaction.verifiedBy = null;
        transaction.verifiedAt = null;
      }
    }

    // Update publication approval audit trail.
    if (
      publicContentChanged &&
      !explicitReapproval
    ) {
      transaction.approvedForPublicDisplay = false;
      transaction.approvedBy = null;
      transaction.approvedAt = null;
    } else if (
      updates.approvedForPublicDisplay !== undefined
    ) {
      transaction.approvedForPublicDisplay =
        updates.approvedForPublicDisplay;

      transaction.approvedBy =
        updates.approvedForPublicDisplay ? adminId : null;

      transaction.approvedAt =
        updates.approvedForPublicDisplay ? new Date() : null;
    }

    transaction.status = nextStatus;

    if (nextStatus === 'published' && !transaction.publishedAt) {
      transaction.publishedAt = new Date();
    }

    if (nextStatus !== 'published') {
      transaction.publishedAt = null;
    }

    transaction.updatedBy = adminId;

    await transaction.save();

    const updatedSnapshot = transaction.toObject() as unknown as Record<string, unknown>;
    const updateChanges = buildTransactionRecordAuditChanges(
      previousSnapshot,
      updatedSnapshot
    );

    const auditLogSaved = updateChanges.length === 0
      ? true
      : await recordTransactionRecordAuditLog({
          adminId: admin.id,
          action: getTransactionRecordAuditAction(updateChanges),
          entityId: transaction._id.toString(),
          entityReference: transaction.referenceNumber,
          description: `Updated transaction record ${transaction.referenceNumber}. Changed fields: ${updateChanges.map((change) => change.field).join(', ')}.`,
          changes: updateChanges,
        });

    return NextResponse.json({
      success: true,
      message: 'Transaction record updated successfully.',
      auditLogSaved,
      transaction: serializeTransaction(
        transaction.toObject() as unknown as Record<string, unknown>
      ),
    });
  } catch (error) {
    console.error('Transaction record update error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to update transaction record.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// DELETE: REMOVE TRANSACTION RECORD
// ===========================================

export async function DELETE(request: NextRequest) {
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

    const id = searchParams.get('id');

    if (!id || !mongoose.isValidObjectId(id)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid transaction record ID.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const deleted =
      await TransactionRecord.findByIdAndDelete(id);

    if (!deleted) {
      return NextResponse.json(
        {
          success: false,
          error: 'Transaction record not found.',
        },
        { status: 404 }
      );
    }

    const deletedSnapshot = deleted.toObject() as unknown as Record<string, unknown>;
    const deleteChanges = buildTransactionRecordAuditChanges(
      deletedSnapshot,
      null
    );
    const auditLogSaved = await recordTransactionRecordAuditLog({
      adminId: admin.id,
      action: 'transaction_record_deleted',
      entityId: deleted._id.toString(),
      entityReference: deleted.referenceNumber,
      description: `Deleted transaction record ${deleted.referenceNumber}.`,
      changes: deleteChanges,
    });

    return NextResponse.json({
      success: true,
      message: 'Transaction record deleted successfully.',
      auditLogSaved,
    });
  } catch (error) {
    console.error('Transaction record deletion error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to delete transaction record.',
      },
      { status: 500 }
    );
  }
}
