
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import PaymentTransaction from '@/models/PaymentTransaction';
import AuditLog from '@/models/AuditLog';
import { requireAdmin } from '@/lib/require-admin';

type AuditChange = {
  field: string;
  previousValue: unknown;
  newValue: unknown;
  changed: boolean;
};

async function recordPaymentAuditLog(params: {
  adminId: string;
  action: string;
  entityId: string;
  entityReference: string;
  description: string;
  changes: AuditChange[];
}): Promise<boolean> {
  try {
    await AuditLog.create({
      actorId: new mongoose.Types.ObjectId(params.adminId),
      actorRole: 'admin',
      action: params.action,
      module: 'payment_management',
      entityType: 'payment_transaction',
      entityId: params.entityId,
      entityReference: params.entityReference,
      description: params.description,
      changes: params.changes,
    });

    return true;
  } catch (error) {
    // The financial mutation remains saved; the response reports the audit failure.
    console.error('Payment transaction audit log write failed:', error);
    return false;
  }
}

// =====================================================
// CONSTANTS
// =====================================================

const paymentStatuses = [
  'Pending',
  'Awaiting Payment',
  'Partially Paid',
  'Fully Paid',
  'Overdue',
  'Cancelled',
] as const;

const paymentMethods = [
  'cash',
  'bank_transfer',
  'gcash',
  'maya',
  'check',
  'other',
] as const;

// =====================================================
// VALIDATION
// =====================================================

const issueInvoiceSchema = z.object({
  action: z.literal('issue_invoice'),
  transactionId: z.string().regex(/^[a-f\d]{24}$/i),
  dueDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

const recordPaymentSchema = z.object({
  action: z.literal('record_payment'),
  transactionId: z.string().regex(/^[a-f\d]{24}$/i),
  amount: z.coerce.number().finite().positive().max(100000000),
  paymentDate: z.string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  paymentMethod: z.enum(paymentMethods).default('other'),
  referenceNumber: z.string().trim().max(150).default(''),
  notes: z.string().trim().max(1000).default(''),
});

const cancelTransactionSchema = z.object({
  action: z.literal('cancel_transaction'),
  transactionId: z.string().regex(/^[a-f\d]{24}$/i),
  reason: z.string().trim().max(1000).default(''),
});

const transactionActionSchema = z.discriminatedUnion('action', [
  issueInvoiceSchema,
  recordPaymentSchema,
  cancelTransactionSchema,
]);

// =====================================================
// HELPERS
// =====================================================

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function generateReferenceNumber(prefix: string) {
  const datePart = new Date()
    .toISOString()
    .slice(0, 10)
    .replaceAll('-', '');

  const randomPart = randomBytes(4)
    .toString('hex')
    .toUpperCase();

  return `PECE-${prefix}-${datePart}-${randomPart}`;
}

function parseDateInput(
  value: string,
  endOfDay = false
): Date | null {
  // Use Philippine time (UTC+8) for date-only input.
  const time = endOfDay
    ? '15:59:59.999Z'
    : '04:00:00.000Z';

  const date = new Date(`${value}T${time}`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    return null;
  }

  return date;
}

function calculatePaidAmount(
  payments: Array<{ amount: number }>
) {
  return roundMoney(
    payments.reduce(
      (total, payment) => total + Number(payment.amount || 0),
      0
    )
  );
}

function calculatePaymentStatus(
  totalAmount: number,
  paidAmount: number,
  invoiceIssuedAt: Date | null,
  dueDate: Date | null
) {
  const balance = roundMoney(
    Math.max(0, totalAmount - paidAmount)
  );

  if (totalAmount > 0 && balance <= 0.005) {
    return 'Fully Paid';
  }

  if (
    invoiceIssuedAt &&
    dueDate &&
    dueDate.getTime() < Date.now() &&
    balance > 0.005
  ) {
    return 'Overdue';
  }

  if (paidAmount > 0) {
    return 'Partially Paid';
  }

  if (invoiceIssuedAt) {
    return 'Awaiting Payment';
  }

  return 'Pending';
}

function serializeTransaction(
  transaction: Record<string, any>
) {
  const payments = Array.isArray(transaction.payments)
    ? transaction.payments
    : [];

  const totalAmount = roundMoney(
    Number(transaction.totalAmount || 0)
  );

  const paidAmount = calculatePaidAmount(payments);

  const outstandingBalance = roundMoney(
    Math.max(0, totalAmount - paidAmount)
  );

  return {
    id: transaction._id.toString(),

    transactionNumber: transaction.transactionNumber,

    quotationId: transaction.quotationId?.toString(),
    quotationNumber: transaction.quotationNumber,

    inquiryId: transaction.inquiryId?.toString(),
    inquiryReferenceNumber: transaction.inquiryReferenceNumber,

    customer: transaction.customer,

    invoiceNumber: transaction.invoiceNumber || null,
    invoiceIssuedAt: transaction.invoiceIssuedAt || null,
    dueDate: transaction.dueDate || null,

    totalAmount,
    paidAmount,
    outstandingBalance,

    currency: transaction.currency || 'PHP',

    status: transaction.status,

    payments: payments.map((payment: Record<string, any>) => ({
      id: payment._id?.toString(),
      amount: payment.amount,
      paymentDate: payment.paymentDate,
      paymentMethod: payment.paymentMethod,
      referenceNumber: payment.referenceNumber,
      notes: payment.notes,
      proofs: payment.proofs || [],
      recordedBy: payment.recordedBy?.toString(),
      createdAt: payment.createdAt,
    })),

    transactionHistory: (
      transaction.transactionHistory || []
    ).map((entry: Record<string, any>) => ({
      id: entry._id?.toString(),
      eventType: entry.eventType,
      description: entry.description,
      previousStatus: entry.previousStatus,
      newStatus: entry.newStatus,
      amount: entry.amount,
      performedBy: entry.performedBy?.toString(),
      occurredAt: entry.occurredAt,
    })),

    createdAt: transaction.createdAt,
    updatedAt: transaction.updatedAt,
  };
}

// =====================================================
// GET: LIST TRANSACTIONS AND FINANCIAL STATISTICS
// =====================================================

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

    const statusValue = searchParams.get('status') ?? 'all';

    const statusValidation = z.enum([
      'all',
      ...paymentStatuses,
    ]).safeParse(statusValue);

    if (!statusValidation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid payment status filter.',
        },
        { status: 400 }
      );
    }

    const filter: Record<string, unknown> = {};

    if (statusValidation.data !== 'all') {
      filter.status = statusValidation.data;
    }

    if (search) {
      const escaped = search.replace(
        /[.*+?^${}()|[\]\\]/g,
        '\\$&'
      );

      const expression = new RegExp(escaped, 'i');

      filter.$or = [
        { transactionNumber: expression },
        { quotationNumber: expression },
        { invoiceNumber: expression },
        { inquiryReferenceNumber: expression },
        { 'customer.fullName': expression },
        { 'customer.companyName': expression },
        { 'customer.email': expression },
      ];
    }

    const skip = (page - 1) * limit;

    const [
      rows,
      total,
      statistics,
    ] = await Promise.all([
      PaymentTransaction.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      PaymentTransaction.countDocuments(filter),

      PaymentTransaction.aggregate([
        {
          $match: {
            status: { $ne: 'Cancelled' },
          },
        },
        {
          $addFields: {
            paidAmount: {
              $sum: {
                $map: {
                  input: { $ifNull: ['$payments', []] },
                  as: 'payment',
                  in: { $ifNull: ['$$payment.amount', 0] },
                },
              },
            },
          },
        },
        {
          $addFields: {
            outstandingBalance: {
              $max: [
                0,
                {
                  $subtract: [
                    { $ifNull: ['$totalAmount', 0] },
                    '$paidAmount',
                  ],
                },
              ],
            },
          },
        },
        {
          $group: {
            _id: null,

            totalTransactions: {
              $sum: 1,
            },

            totalInvoiced: {
              $sum: {
                $cond: [
                  { $ne: ['$invoiceIssuedAt', null] },
                  '$totalAmount',
                  0,
                ],
              },
            },

            totalCollected: {
              $sum: '$paidAmount',
            },

            outstandingBalance: {
              $sum: '$outstandingBalance',
            },

            overdueTransactions: {
              $sum: {
                $cond: [
                  { $eq: ['$status', 'Overdue'] },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
    ]);

    const transactions = rows.map((row) =>
      serializeTransaction(
        row as unknown as Record<string, any>
      )
    );

    const stats = statistics[0] || {
      totalTransactions: 0,
      totalInvoiced: 0,
      totalCollected: 0,
      outstandingBalance: 0,
      overdueTransactions: 0,
    };

    return NextResponse.json({
      success: true,

      transactions,

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },

      stats: {
        totalTransactions: stats.totalTransactions,
        totalInvoiced: roundMoney(stats.totalInvoiced),
        totalCollected: roundMoney(stats.totalCollected),
        outstandingBalance: roundMoney(
          stats.outstandingBalance
        ),
        overdueTransactions: stats.overdueTransactions,
      },
    });
  } catch (error) {
    console.error('Payment transaction listing error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load payment transactions.',
      },
      { status: 500 }
    );
  }
}

// =====================================================
// PATCH: INVOICE, PAYMENT AND TRANSACTION ACTIONS
// =====================================================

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

    if (!mongoose.isValidObjectId(admin.id)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid administrator account.',
        },
        { status: 401 }
      );
    }

    const body = await request.json();

    const validation = transactionActionSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid transaction information.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const data = validation.data;

    const transaction = await PaymentTransaction.findById(
      data.transactionId
    ).lean();

    if (!transaction) {
      return NextResponse.json(
        {
          success: false,
          error: 'Payment transaction not found.',
        },
        { status: 404 }
      );
    }

    const adminObjectId = new mongoose.Types.ObjectId(admin.id);

    const version = Number(transaction.__v ?? 0);

    const existingPayments = (
      transaction.payments || []
    ) as Array<{ amount: number }>;

    const paidBefore = calculatePaidAmount(existingPayments);

    const totalAmount = roundMoney(
      Number(transaction.totalAmount || 0)
    );

    const invoiceIssuedAt = transaction.invoiceIssuedAt
      ? new Date(transaction.invoiceIssuedAt)
      : null;

    const dueDate = transaction.dueDate
      ? new Date(transaction.dueDate)
      : null;

    // =================================================
    // ACTION 1: ISSUE INVOICE
    // =================================================

    if (data.action === 'issue_invoice') {
      if (transaction.status === 'Cancelled') {
        return NextResponse.json(
          {
            success: false,
            error: 'Cannot issue an invoice for a cancelled transaction.',
          },
          { status: 409 }
        );
      }

      if (transaction.invoiceNumber || invoiceIssuedAt) {
        return NextResponse.json(
          {
            success: false,
            error: 'An invoice has already been issued for this transaction.',
          },
          { status: 409 }
        );
      }

      if (totalAmount <= 0) {
        return NextResponse.json(
          {
            success: false,
            error: 'Invoice amount must be greater than zero.',
          },
          { status: 400 }
        );
      }

      const parsedDueDate = parseDateInput(
        data.dueDate,
        true
      );

      if (!parsedDueDate) {
        return NextResponse.json(
          {
            success: false,
            error: 'Invalid invoice due date.',
          },
          { status: 400 }
        );
      }

      const now = new Date();

      const invoiceNumber = generateReferenceNumber('INV');

      const newStatus = calculatePaymentStatus(
        totalAmount,
        paidBefore,
        now,
        parsedDueDate
      );

      const updated = await PaymentTransaction.findOneAndUpdate(
        {
          _id: transaction._id,
          __v: version,
        },
        {
          $set: {
            invoiceNumber,
            invoiceIssuedAt: now,
            dueDate: parsedDueDate,
            status: newStatus,
            updatedBy: adminObjectId,
          },

          $push: {
            transactionHistory: {
              eventType: 'invoice_issued',
              description:
                `Invoice ${invoiceNumber} issued. Due date: ${data.dueDate}.`,
              previousStatus: transaction.status,
              newStatus,
              amount: totalAmount,
              performedBy: adminObjectId,
              occurredAt: now,
            },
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

      if (!updated) {
        return NextResponse.json(
          {
            success: false,
            error: 'Transaction changed. Refresh and try again.',
          },
          { status: 409 }
        );
      }

      const auditLogSaved = await recordPaymentAuditLog({
        adminId: admin.id,
        action: 'invoice_issued',
        entityId: updated._id.toString(),
        entityReference: transaction.transactionNumber,
        description: `Issued invoice ${invoiceNumber} for payment transaction ${transaction.transactionNumber}.`,
        changes: [
          {
            field: 'invoiceNumber',
            previousValue: transaction.invoiceNumber ?? null,
            newValue: invoiceNumber,
            changed: true,
          },
          {
            field: 'dueDate',
            previousValue: transaction.dueDate
              ? new Date(transaction.dueDate).toISOString().slice(0, 10)
              : null,
            newValue: data.dueDate,
            changed: true,
          },
          {
            field: 'status',
            previousValue: transaction.status,
            newValue: newStatus,
            changed: transaction.status !== newStatus,
          },
        ],
      });

      return NextResponse.json({
        success: true,
        message: 'Invoice issued successfully.',
        auditLogSaved,
        transaction: serializeTransaction(
          updated.toObject() as unknown as Record<string, any>
        ),
      });
    }

    // =================================================
    // ACTION 2: RECORD CUSTOMER PAYMENT
    // =================================================

    if (data.action === 'record_payment') {
      if (transaction.status === 'Cancelled') {
        return NextResponse.json(
          {
            success: false,
            error: 'Cannot record payment for a cancelled transaction.',
          },
          { status: 409 }
        );
      }

      if (!transaction.invoiceNumber || !invoiceIssuedAt) {
        return NextResponse.json(
          {
            success: false,
            error: 'Issue an invoice before recording payments.',
          },
          { status: 409 }
        );
      }

      const amount = roundMoney(data.amount);

      const balanceBefore = roundMoney(
        totalAmount - paidBefore
      );

      if (balanceBefore <= 0.005) {
        return NextResponse.json(
          {
            success: false,
            error: 'This transaction has already been fully paid.',
          },
          { status: 409 }
        );
      }

      if (amount > balanceBefore + 0.005) {
        return NextResponse.json(
          {
            success: false,
            error: 'Payment amount exceeds the outstanding balance.',
            outstandingBalance: balanceBefore,
          },
          { status: 400 }
        );
      }

      const paymentDate = data.paymentDate
        ? parseDateInput(data.paymentDate)
        : new Date();

      if (!paymentDate) {
        return NextResponse.json(
          {
            success: false,
            error: 'Invalid payment date.',
          },
          { status: 400 }
        );
      }

      const newPaidAmount = roundMoney(
        paidBefore + amount
      );

      const newStatus = calculatePaymentStatus(
        totalAmount,
        newPaidAmount,
        invoiceIssuedAt,
        dueDate
      );

      const previousStatus = transaction.status;

      const now = new Date();

      const updated = await PaymentTransaction.findOneAndUpdate(
        {
          _id: transaction._id,
          __v: version,
          status: { $ne: 'Cancelled' },
        },
        {
          $push: {
            payments: {
              amount,
              paymentDate,
              paymentMethod: data.paymentMethod,
              referenceNumber: data.referenceNumber,
              notes: data.notes,
              proofs: [],
              recordedBy: adminObjectId,
            },

            transactionHistory: {
              eventType: 'payment_recorded',
              description:
                `Payment of ${transaction.currency || 'PHP'} ${amount.toFixed(2)} recorded using ${data.paymentMethod}.`,
              previousStatus,
              newStatus,
              amount,
              performedBy: adminObjectId,
              occurredAt: now,
            },
          },

          $set: {
            status: newStatus,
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

      if (!updated) {
        return NextResponse.json(
          {
            success: false,
            error: 'Transaction changed. Refresh and try again.',
          },
          { status: 409 }
        );
      }

      const balanceAfter = roundMoney(
        Math.max(0, totalAmount - newPaidAmount)
      );

      const auditLogSaved = await recordPaymentAuditLog({
        adminId: admin.id,
        action: 'payment_recorded',
        entityId: updated._id.toString(),
        entityReference: transaction.transactionNumber,
        description: `Recorded a ${transaction.currency || 'PHP'} ${amount.toFixed(2)} payment for transaction ${transaction.transactionNumber}.`,
        changes: [
          {
            field: 'paymentAmount',
            previousValue: null,
            newValue: amount,
            changed: true,
          },
          {
            field: 'paymentMethod',
            previousValue: null,
            newValue: data.paymentMethod,
            changed: true,
          },
          {
            field: 'paidAmount',
            previousValue: paidBefore,
            newValue: newPaidAmount,
            changed: true,
          },
          {
            field: 'outstandingBalance',
            previousValue: balanceBefore,
            newValue: balanceAfter,
            changed: balanceBefore !== balanceAfter,
          },
          {
            field: 'status',
            previousValue: previousStatus,
            newValue: newStatus,
            changed: previousStatus !== newStatus,
          },
        ],
      });

      return NextResponse.json({
        success: true,
        message: 'Customer payment recorded successfully.',
        auditLogSaved,
        transaction: serializeTransaction(
          updated.toObject() as unknown as Record<string, any>
        ),
      });
    }

    // =================================================
    // ACTION 3: CANCEL TRANSACTION
    // =================================================

    if (data.action === 'cancel_transaction') {
      if (transaction.status === 'Cancelled') {
        return NextResponse.json(
          {
            success: false,
            error: 'This transaction is already cancelled.',
          },
          { status: 409 }
        );
      }

      if (paidBefore > 0) {
        return NextResponse.json(
          {
            success: false,
            error:
              'Transactions with recorded payments cannot be cancelled. Handle refunds and financial adjustments separately.',
          },
          { status: 409 }
        );
      }

      const now = new Date();

      const updated = await PaymentTransaction.findOneAndUpdate(
        {
          _id: transaction._id,
          __v: version,
          status: { $ne: 'Cancelled' },
        },
        {
          $set: {
            status: 'Cancelled',
            cancelledAt: now,
            cancelledBy: adminObjectId,
            cancellationReason: data.reason,
            updatedBy: adminObjectId,
          },

          $push: {
            transactionHistory: {
              eventType: 'transaction_cancelled',
              description: data.reason
                ? `Transaction cancelled: ${data.reason}`
                : 'Transaction cancelled by administrator.',
              previousStatus: transaction.status,
              newStatus: 'Cancelled',
              performedBy: adminObjectId,
              occurredAt: now,
            },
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

      if (!updated) {
        return NextResponse.json(
          {
            success: false,
            error: 'Transaction changed. Refresh and try again.',
          },
          { status: 409 }
        );
      }

      const auditLogSaved = await recordPaymentAuditLog({
        adminId: admin.id,
        action: 'transaction_cancelled',
        entityId: updated._id.toString(),
        entityReference: transaction.transactionNumber,
        description: `Cancelled payment transaction ${transaction.transactionNumber}.`,
        changes: [
          {
            field: 'status',
            previousValue: transaction.status,
            newValue: 'Cancelled',
            changed: transaction.status !== 'Cancelled',
          },
          {
            field: 'cancellationReason',
            previousValue: 'not recorded',
            newValue: data.reason
              ? 'provided (content redacted)'
              : 'not provided',
            changed: true,
          },
        ],
      });

      return NextResponse.json({
        success: true,
        message: 'Transaction cancelled successfully.',
        auditLogSaved,
        transaction: serializeTransaction(
          updated.toObject() as unknown as Record<string, any>
        ),
      });
    }

    return NextResponse.json(
      {
        success: false,
        error: 'Unsupported transaction action.',
      },
      { status: 400 }
    );

  } catch (error) {
    console.error('Payment transaction update error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to process payment transaction.',
      },
      { status: 500 }
    );
  }
}
