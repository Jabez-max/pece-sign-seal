
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import Inquiry from '@/models/Inquiry';
import Quotation from '@/models/Quotation';
import PaymentTransaction from '@/models/PaymentTransaction';
import AuditLog from '@/models/AuditLog';
import { requireAdmin } from '@/lib/require-admin';
import { sendQuotationConfirmation } from '@/lib/email';

type AuditChange = {
  field: string;
  previousValue: unknown;
  newValue: unknown;
  changed: boolean;
};

async function recordQuotationAuditLog(params: {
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
      module: 'quotations',
      entityType: 'quotation',
      entityId: params.entityId,
      entityReference: params.entityReference,
      description: params.description,
      changes: params.changes,
    });

    return true;
  } catch (error) {
    // Do not hide an audit failure. The main quotation operation remains saved,
    // and the API response includes auditLogSaved: false for the admin client.
    console.error('Quotation audit log write failed:', error);
    return false;
  }
}

const quotationStatuses = [
  'draft',
  'sent',
  'accepted',
  'rejected',
  'expired',
] as const;

const itemSchema = z.object({
  description: z.string().trim().min(2).max(300),
  quantity: z.coerce.number().finite().min(0.01).max(1000000),
  unitPrice: z.coerce.number().finite().min(0).max(100000000),
});

const createQuotationSchema = z.object({
  inquiryId: z.string().regex(/^[a-f\d]{24}$/i),
  items: z.array(itemSchema).min(1).max(50),
  discountAmount: z.coerce.number().finite().min(0).default(0),
  additionalCharges: z.coerce.number().finite().min(0).default(0),
  notes: z.string().trim().max(2000).default(''),
  termsAndConditions: z.string().trim().max(4000).default(''),
  validUntil: z.union([
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    z.literal(''),
  ]).optional(),
});

const updateQuotationSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i),
  status: z.enum(quotationStatuses).optional(),
  items: z.array(itemSchema).min(1).max(50).optional(),
  discountAmount: z.coerce.number().finite().min(0).optional(),
  additionalCharges: z.coerce.number().finite().min(0).optional(),
  notes: z.string().trim().max(2000).optional(),
  termsAndConditions: z.string().trim().max(4000).optional(),
  validUntil: z.union([
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    z.literal(''),
    z.null(),
  ]).optional(),
}).refine(
  (data) =>
    data.status !== undefined ||
    data.items !== undefined ||
    data.discountAmount !== undefined ||
    data.additionalCharges !== undefined ||
    data.notes !== undefined ||
    data.termsAndConditions !== undefined ||
    data.validUntil !== undefined,
  { message: 'At least one update field is required.' }
);

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function calculateQuotation(
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
  }>,
  discountAmount: number,
  additionalCharges: number
) {
  const calculatedItems = items.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitPrice: roundMoney(item.unitPrice),
    amount: roundMoney(item.quantity * item.unitPrice),
  }));

  const subtotal = roundMoney(
    calculatedItems.reduce((sum, item) => sum + item.amount, 0)
  );

  const discount = roundMoney(discountAmount);
  const additional = roundMoney(additionalCharges);

  if (discount > subtotal) {
    throw new Error('Discount cannot exceed the quotation subtotal.');
  }

  const totalAmount = roundMoney(
    subtotal - discount + additional
  );

  return {
    items: calculatedItems,
    subtotal,
    discountAmount: discount,
    additionalCharges: additional,
    totalAmount,
  };
}

function serializeQuotation(quotation: {
  _id: { toString(): string };
  quotationNumber: string;
  inquiryId: { toString(): string };
  inquiryReferenceNumber: string;
  customer: {
    fullName: string;
    companyName?: string;
    email: string;
    contactNumber: string;
    projectLocation: string;
  };
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }>;
  subtotal: number;
  discountAmount: number;
  additionalCharges: number;
  totalAmount: number;
  currency: string;
  notes?: string;
  termsAndConditions?: string;
  validUntil?: Date | null;
  status: (typeof quotationStatuses)[number];
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    id: quotation._id.toString(),
    quotationNumber: quotation.quotationNumber,
    inquiryId: quotation.inquiryId.toString(),
    inquiryReferenceNumber: quotation.inquiryReferenceNumber,
    customer: quotation.customer,
    items: quotation.items,
    subtotal: quotation.subtotal,
    discountAmount: quotation.discountAmount,
    additionalCharges: quotation.additionalCharges,
    totalAmount: quotation.totalAmount,
    currency: quotation.currency,
    notes: quotation.notes ?? '',
    termsAndConditions: quotation.termsAndConditions ?? '',
    validUntil: quotation.validUntil
      ? new Date(quotation.validUntil).toISOString().slice(0, 10)
      : null,
    status: quotation.status,
    createdAt: quotation.createdAt
      ? new Date(quotation.createdAt).toISOString()
      : null,
    updatedAt: quotation.updatedAt
      ? new Date(quotation.updatedAt).toISOString()
      : null,
  };
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// =====================================================
// AUTOMATIC PAYMENT TRANSACTION CREATION
// =====================================================

function generateTransactionNumber() {
  const datePart = new Date()
    .toISOString()
    .slice(0, 10)
    .replaceAll('-', '');

  return `PECE-T-${datePart}-${randomBytes(4).toString('hex').toUpperCase()}`;
}

async function createPaymentTransaction(
  quotation: {
    _id: mongoose.Types.ObjectId;
    quotationNumber: string;
    inquiryId: mongoose.Types.ObjectId;
    inquiryReferenceNumber: string;
    customer: {
      fullName: string;
      companyName?: string;
      email: string;
      contactNumber: string;
      projectLocation: string;
    };
    totalAmount: number;
    currency: string;
  },
  adminId: string
) {
  const adminObjectId = new mongoose.Types.ObjectId(adminId);

  try {
    return await PaymentTransaction.findOneAndUpdate(
      { quotationId: quotation._id },
      {
        $setOnInsert: {
          transactionNumber: generateTransactionNumber(),
          quotationId: quotation._id,
          quotationNumber: quotation.quotationNumber,
          inquiryId: quotation.inquiryId,
          inquiryReferenceNumber: quotation.inquiryReferenceNumber,
          customer: {
            fullName: quotation.customer.fullName,
            companyName: quotation.customer.companyName ?? '',
            email: quotation.customer.email,
            contactNumber: quotation.customer.contactNumber,
            projectLocation: quotation.customer.projectLocation,
          },
          totalAmount: quotation.totalAmount,
          currency: quotation.currency || 'PHP',
          payments: [],
          status: 'Pending',
          createdBy: adminObjectId,
          transactionHistory: [
            {
              eventType: 'transaction_created',
              description: `Payment transaction created from accepted quotation ${quotation.quotationNumber}.`,
              performedBy: adminObjectId,
              occurredAt: new Date(),
            },
          ],
        },
      },
      {
        upsert: true,
        new: true,
        setDefaultsOnInsert: true,
        runValidators: true,
      }
    );
  } catch (error) {
    const existingTransaction = await PaymentTransaction.findOne({
      quotationId: quotation._id,
    });

    if (existingTransaction) return existingTransaction;
    throw error;
  }
}

// =====================================================
// GET: LIST QUOTATIONS AND STATISTICS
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
      ...quotationStatuses,
    ]).safeParse(statusValue);

    if (!statusValidation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid quotation status filter.',
        },
        { status: 400 }
      );
    }

    const filter: Record<string, unknown> = {};

    if (statusValidation.data !== 'all') {
      filter.status = statusValidation.data;
    }

    if (search) {
      const expression = new RegExp(escapeRegex(search), 'i');

      filter.$or = [
        { quotationNumber: expression },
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
      draft,
      sent,
      accepted,
      rejected,
      expired,
    ] = await Promise.all([
      Quotation.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Quotation.countDocuments({}),
      Quotation.countDocuments({ status: 'draft' }),
      Quotation.countDocuments({ status: 'sent' }),
      Quotation.countDocuments({ status: 'accepted' }),
      Quotation.countDocuments({ status: 'rejected' }),
      Quotation.countDocuments({ status: 'expired' }),
    ]);

    const quotations = rows.map((row) =>
      serializeQuotation(
        row as unknown as Parameters<typeof serializeQuotation>[0]
      )
    );

    return NextResponse.json({
      success: true,
      quotations,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
      stats: {
        total,
        draft,
        sent,
        accepted,
        rejected,
        expired,
      },
    });
  } catch (error) {
    console.error('Quotation listing error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load quotations.',
      },
      { status: 500 }
    );
  }
}

// =====================================================
// POST: CREATE A NEW QUOTATION FROM AN INQUIRY
// =====================================================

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
    const validation = createQuotationSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the quotation information.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const data = validation.data;

    // Get the actual customer information from MongoDB.
    const inquiry = await Inquiry.findById(data.inquiryId).lean();

    if (!inquiry) {
      return NextResponse.json(
        {
          success: false,
          error: 'The selected customer inquiry was not found.',
        },
        { status: 404 }
      );
    }

    const calculation = calculateQuotation(
      data.items,
      data.discountAmount,
      data.additionalCharges
    );

    let validUntil: Date | null = null;

    if (data.validUntil) {
      validUntil = new Date(`${data.validUntil}T23:59:59.999Z`);

      if (
        Number.isNaN(validUntil.getTime()) ||
        validUntil.toISOString().slice(0, 10) !== data.validUntil
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'Invalid quotation expiration date.',
          },
          { status: 400 }
        );
      }
    }

    const datePart = new Date()
      .toISOString()
      .slice(0, 10)
      .replaceAll('-', '');

    const quotationNumber =
      `PECE-Q-${datePart}-${randomBytes(4).toString('hex').toUpperCase()}`;

    const quotation = await Quotation.create({
      quotationNumber,

      inquiryId: inquiry._id,
      inquiryReferenceNumber: inquiry.referenceNumber,

      customer: {
        fullName: inquiry.fullName,
        companyName: inquiry.companyName ?? '',
        email: inquiry.email,
        contactNumber: inquiry.contactNumber,
        projectLocation: inquiry.projectLocation,
      },

      ...calculation,

      currency: 'PHP',
      notes: data.notes,
      termsAndConditions: data.termsAndConditions,
      validUntil,
      status: 'draft',

      createdBy: new mongoose.Types.ObjectId(admin.id),
    });

    const auditLogSaved = await recordQuotationAuditLog({
      adminId: admin.id,
      action: 'quotation_created',
      entityId: quotation._id.toString(),
      entityReference: quotation.quotationNumber,
      description: `Created quotation ${quotation.quotationNumber}.`,
      changes: [
        { field: 'status', previousValue: null, newValue: 'draft', changed: true },
        { field: 'subtotal', previousValue: null, newValue: Number(quotation.subtotal), changed: true },
        { field: 'discountAmount', previousValue: null, newValue: Number(quotation.discountAmount), changed: true },
        { field: 'additionalCharges', previousValue: null, newValue: Number(quotation.additionalCharges), changed: true },
        { field: 'totalAmount', previousValue: null, newValue: Number(quotation.totalAmount), changed: true },
        { field: 'itemCount', previousValue: null, newValue: quotation.items.length, changed: true },
        {
          field: 'validUntil',
          previousValue: null,
          newValue: quotation.validUntil
            ? new Date(quotation.validUntil).toISOString().slice(0, 10)
            : null,
          changed: true,
        },
      ],
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Quotation created successfully.',
        auditLogSaved,
        quotation: serializeQuotation(
          quotation.toObject() as unknown as Parameters<typeof serializeQuotation>[0]
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Quotation creation error:', error);

    const message =
      error instanceof Error
        ? error.message
        : 'Unable to create quotation.';

    if (message.includes('Discount cannot exceed')) {
      return NextResponse.json(
        { success: false, error: message },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to create quotation. Please try again.',
      },
      { status: 500 }
    );
  }
}

// =====================================================
// PATCH: UPDATE QUOTATION STATUS OR DRAFT DETAILS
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

    const body = await request.json();

    const validation = updateQuotationSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid quotation update.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    if (!mongoose.isValidObjectId(data.id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid quotation ID.' },
        { status: 400 }
      );
    }

    await dbConnect();

    const quotation = await Quotation.findById(data.id);

    if (!quotation) {
      return NextResponse.json(
        { success: false, error: 'Quotation not found.' },
        { status: 404 }
      );
    }

    const previousStatus = quotation.status;

    // Keep an in-memory snapshot so the audit record can describe what changed.
    // Customer contact details and free-text notes/terms are deliberately not
    // copied into the audit log.
    const previousAuditSnapshot = {
      status: quotation.status,
      itemCount: quotation.items.length,
      subtotal: Number(quotation.subtotal),
      discountAmount: Number(quotation.discountAmount),
      additionalCharges: Number(quotation.additionalCharges),
      totalAmount: Number(quotation.totalAmount),
      notes: quotation.notes ?? '',
      termsAndConditions: quotation.termsAndConditions ?? '',
      validUntil: quotation.validUntil
        ? new Date(quotation.validUntil).toISOString().slice(0, 10)
        : null,
    };

    const previousItemsSignature = JSON.stringify(
      quotation.items.map((item: {
        description: string;
        quantity: number;
        unitPrice: number;
      }) => ({
        description: item.description,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      }))
    );

    // Accepted quotations are locked. Financial cancellation or adjustments
    // must be handled through Payment Management.
    if (
      previousStatus === 'accepted' &&
      data.status !== undefined &&
      data.status !== 'accepted'
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Accepted quotations cannot be changed. Manage cancellation through Payment Management.',
        },
        { status: 409 }
      );
    }

    const hasDraftChanges =
      data.items !== undefined ||
      data.discountAmount !== undefined ||
      data.additionalCharges !== undefined ||
      data.notes !== undefined ||
      data.termsAndConditions !== undefined ||
      data.validUntil !== undefined;

    // Prevent editing the financial details after the quotation is sent.
    if (hasDraftChanges && quotation.status !== 'draft') {
      return NextResponse.json(
        {
          success: false,
          error: 'Only draft quotations can be edited.',
        },
        { status: 409 }
      );
    }

    if (hasDraftChanges) {

const currentItems = data.items ?? quotation.items.map(
  (item: {
    description: string;
    quantity: number;
    unitPrice: number;
  }) => ({
    description: item.description,
    quantity: item.quantity,
    unitPrice: item.unitPrice,
  })
);

      const calculation = calculateQuotation(
        currentItems,
        data.discountAmount ?? quotation.discountAmount,
        data.additionalCharges ?? quotation.additionalCharges
      );

      quotation.items = calculation.items;
      quotation.subtotal = calculation.subtotal;
      quotation.discountAmount = calculation.discountAmount;
      quotation.additionalCharges = calculation.additionalCharges;
      quotation.totalAmount = calculation.totalAmount;

      if (data.notes !== undefined) {
        quotation.notes = data.notes;
      }

      if (data.termsAndConditions !== undefined) {
        quotation.termsAndConditions = data.termsAndConditions;
      }

      if (data.validUntil !== undefined) {
        if (data.validUntil === null || data.validUntil === '') {
          quotation.validUntil = null;
        } else {
          const updatedValidUntil = new Date(
            `${data.validUntil}T23:59:59.999Z`
          );

          if (
            Number.isNaN(updatedValidUntil.getTime()) ||
            updatedValidUntil.toISOString().slice(0, 10) !== data.validUntil
          ) {
            return NextResponse.json(
              {
                success: false,
                error: 'Invalid quotation expiration date.',
              },
              { status: 400 }
            );
          }

          quotation.validUntil = updatedValidUntil;
        }
      }
    }

    if (data.status !== undefined) {
      quotation.status = data.status;
    }

    await quotation.save();

    // -------------------------------------------------
    // AUDIT LOG: record quotation changes after the save succeeds.
    // Do not store customer contact details or the contents of notes/terms.
    // -------------------------------------------------
    const auditChanges: AuditChange[] = [];

    const addAuditChange = (
      field: string,
      previousValue: unknown,
      newValue: unknown
    ) => {
      auditChanges.push({
        field,
        previousValue,
        newValue,
        changed: true,
      });
    };

    if (previousAuditSnapshot.status !== quotation.status) {
      addAuditChange(
        'status',
        previousAuditSnapshot.status,
        quotation.status
      );
    }

    const currentItemsSignature = JSON.stringify(
      quotation.items.map((item: {
        description: string;
        quantity: number;
        unitPrice: number;
      }) => ({
        description: item.description,
        quantity: Number(item.quantity),
        unitPrice: Number(item.unitPrice),
      }))
    );

    if (previousItemsSignature !== currentItemsSignature) {
      addAuditChange(
        'items',
        {
          itemCount: previousAuditSnapshot.itemCount,
          subtotal: previousAuditSnapshot.subtotal,
        },
        {
          itemCount: quotation.items.length,
          subtotal: Number(quotation.subtotal),
        }
      );
    }

    if (previousAuditSnapshot.subtotal !== Number(quotation.subtotal)) {
      addAuditChange(
        'subtotal',
        previousAuditSnapshot.subtotal,
        Number(quotation.subtotal)
      );
    }

    if (previousAuditSnapshot.discountAmount !== Number(quotation.discountAmount)) {
      addAuditChange(
        'discountAmount',
        previousAuditSnapshot.discountAmount,
        Number(quotation.discountAmount)
      );
    }

    if (previousAuditSnapshot.additionalCharges !== Number(quotation.additionalCharges)) {
      addAuditChange(
        'additionalCharges',
        previousAuditSnapshot.additionalCharges,
        Number(quotation.additionalCharges)
      );
    }

    if (previousAuditSnapshot.totalAmount !== Number(quotation.totalAmount)) {
      addAuditChange(
        'totalAmount',
        previousAuditSnapshot.totalAmount,
        Number(quotation.totalAmount)
      );
    }

    const currentValidUntil = quotation.validUntil
      ? new Date(quotation.validUntil).toISOString().slice(0, 10)
      : null;

    if (previousAuditSnapshot.validUntil !== currentValidUntil) {
      addAuditChange(
        'validUntil',
        previousAuditSnapshot.validUntil,
        currentValidUntil
      );
    }

    const currentNotes = quotation.notes ?? '';
    if (previousAuditSnapshot.notes !== currentNotes) {
      addAuditChange(
        'notes',
        previousAuditSnapshot.notes ? 'present (content redacted)' : 'empty',
        currentNotes ? 'present (content redacted)' : 'empty'
      );
    }

    const currentTerms = quotation.termsAndConditions ?? '';
    if (previousAuditSnapshot.termsAndConditions !== currentTerms) {
      addAuditChange(
        'termsAndConditions',
        previousAuditSnapshot.termsAndConditions
          ? 'present (content redacted)'
          : 'empty',
        currentTerms ? 'present (content redacted)' : 'empty'
      );
    }

    // A valid PATCH that makes no actual change does not create a misleading log.
    let auditLogSaved = true;

    if (auditChanges.length > 0) {
      const statusChanged = previousAuditSnapshot.status !== quotation.status;

      auditLogSaved = await recordQuotationAuditLog({
        adminId: admin.id,
        action: statusChanged
          ? 'quotation_status_changed'
          : 'quotation_updated',
        entityId: quotation._id.toString(),
        entityReference: quotation.quotationNumber,
        description: statusChanged
          ? `Changed quotation ${quotation.quotationNumber} status from ${previousAuditSnapshot.status} to ${quotation.status}.`
          : `Updated quotation ${quotation.quotationNumber}.`,
        changes: auditChanges,
      });
    }

    // -------------------------------------------------
    // AUTOMATIC QUOTATION CONFIRMATION EMAIL
    // Send only on the first transition into "sent".
    // Email failure does not undo the saved quotation.
    // -------------------------------------------------
    let quotationEmailSent: boolean | null = null;
    let quotationEmailId: string | null = null;

    if (data.status === 'sent' && previousStatus !== 'sent') {
      try {
        const emailResult = await sendQuotationConfirmation({
          email: quotation.customer.email,
          customerName: quotation.customer.fullName,
          quotationNumber: quotation.quotationNumber,
          inquiryReferenceNumber: quotation.inquiryReferenceNumber,
          items: quotation.items.map((item: {
            description: string;
            quantity: number;
            unitPrice: number;
            amount: number;
          }) => ({
            description: item.description,
            quantity: Number(item.quantity),
            unitPrice: Number(item.unitPrice),
            amount: Number(item.amount),
          })),
          subtotal: Number(quotation.subtotal),
          discountAmount: Number(quotation.discountAmount),
          additionalCharges: Number(quotation.additionalCharges),
          totalAmount: Number(quotation.totalAmount),
          currency: quotation.currency || 'PHP',
          validUntil: quotation.validUntil
            ? new Date(quotation.validUntil).toISOString().slice(0, 10)
            : null,
          notes: quotation.notes ?? '',
          termsAndConditions: quotation.termsAndConditions ?? '',
        });

        quotationEmailSent = true;
        quotationEmailId = emailResult.id;

        console.log('Quotation confirmation email sent:', {
          quotationNumber: quotation.quotationNumber,
          emailId: emailResult.id,
        });
      } catch (emailError) {
        quotationEmailSent = false;

        console.error('Quotation confirmation email failed:', {
          quotationNumber: quotation.quotationNumber,
          error: emailError,
        });
      }
    }

    // When a quotation is sent or accepted, reflect it in the inquiry.
    if (
      data.status === 'sent' ||
      data.status === 'accepted'
    ) {
      await Inquiry.findByIdAndUpdate(
        quotation.inquiryId,
        { $set: { status: 'quoted' } }
      );
    }

    // -------------------------------------------------
    // AUTOMATIC PAYMENT TRANSACTION CREATION
    // -------------------------------------------------
    let paymentTransactionCreated = false;

    if (quotation.status === 'accepted') {
      await createPaymentTransaction(
        quotation as unknown as Parameters<typeof createPaymentTransaction>[0],
        admin.id
      );
      paymentTransactionCreated = true;
    }

    const message = quotationEmailSent === true
      ? 'Quotation updated and confirmation email sent.'
      : quotationEmailSent === false
        ? 'Quotation updated, but the confirmation email could not be sent.'
        : paymentTransactionCreated
          ? 'Quotation updated and payment transaction verified successfully.'
          : 'Quotation updated successfully.';

    return NextResponse.json({
      success: true,
      message,
      quotationEmailSent,
      quotationEmailId,
      paymentTransactionCreated,
      auditLogSaved,
      quotation: serializeQuotation(
        quotation.toObject() as unknown as Parameters<typeof serializeQuotation>[0]
      ),
    });
  } catch (error) {
    console.error('Quotation update error:', error);

    const message =
      error instanceof Error
        ? error.message
        : 'Unable to update quotation.';

    if (message.includes('Discount cannot exceed')) {
      return NextResponse.json(
        { success: false, error: message },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to update quotation.',
      },
      { status: 500 }
    );
  }
}
