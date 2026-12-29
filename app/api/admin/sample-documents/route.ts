import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import { requireAdmin } from '@/lib/require-admin';
import PublicSampleDocument from '@/models/PublicSampleDocument';

const statuses = ['draft', 'published', 'archived'] as const;

const createSchema = z.object({
  title: z.string().trim().min(3).max(160),
  category: z.string().trim().min(2).max(100),
  description: z.string().trim().min(10).max(600),
  cloudinaryPublicId: z.string().trim().min(1).max(500),
  fileSizeBytes: z.number().int().min(1).max(10 * 1024 * 1024),
  redactionConfirmed: z.literal(true),
  approvedForPublicDisplay: z.boolean().default(false),
  status: z.enum(statuses).default('draft'),
  sortOrder: z.number().int().min(0).max(100000).default(0),
});

const updateSchema = createSchema.partial().extend({
  id: z.string().regex(/^[a-f\d]{24}$/i),
  redactionConfirmed: z.boolean().optional(),
});

function serializeDocument(record: Record<string, unknown>) {
  return {
    id: String(record._id),
    title: record.title,
    category: record.category,
    description: record.description,
    cloudinaryPublicId: record.cloudinaryPublicId,
    fileFormat: record.fileFormat ?? 'pdf',
    fileSizeBytes: record.fileSizeBytes,
    redactionConfirmed: record.redactionConfirmed ?? false,
    redactionConfirmedAt: record.redactionConfirmedAt ?? null,
    redactionConfirmedBy: record.redactionConfirmedBy
      ? String(record.redactionConfirmedBy)
      : null,
    approvedForPublicDisplay: record.approvedForPublicDisplay ?? false,
    approvedAt: record.approvedAt ?? null,
    approvedBy: record.approvedBy ? String(record.approvedBy) : null,
    status: record.status,
    sortOrder: record.sortOrder ?? 0,
    publishedAt: record.publishedAt ?? null,
    createdAt: record.createdAt ?? null,
    updatedAt: record.updatedAt ?? null,
  };
}

// ===========================================
// GET: ADMIN DOCUMENT LIST
// ===========================================

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    await dbConnect();

    const { searchParams } = new URL(request.url);
    const rawStatus = searchParams.get('status') ?? 'all';
    const search = (searchParams.get('search') ?? '').trim().slice(0, 100);

    if (rawStatus !== 'all' && !statuses.includes(rawStatus as typeof statuses[number])) {
      return NextResponse.json(
        { success: false, error: 'Invalid document status.' },
        { status: 400 }
      );
    }

    const filter: Record<string, unknown> = {};

    if (rawStatus !== 'all') {
      filter.status = rawStatus;
    }

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const expression = new RegExp(escaped, 'i');
      filter.$or = [
        { title: expression },
        { category: expression },
        { description: expression },
      ];
    }

    const [rows, total, draft, published, archived, approved] = await Promise.all([
      PublicSampleDocument.find(filter)
        .sort({ sortOrder: 1, createdAt: -1 })
        .limit(100)
        .lean(),
      PublicSampleDocument.countDocuments({}),
      PublicSampleDocument.countDocuments({ status: 'draft' }),
      PublicSampleDocument.countDocuments({ status: 'published' }),
      PublicSampleDocument.countDocuments({ status: 'archived' }),
      PublicSampleDocument.countDocuments({
        status: 'published',
        approvedForPublicDisplay: true,
        redactionConfirmed: true,
      }),
    ]);

    return NextResponse.json({
      success: true,
      documents: rows.map((row) =>
        serializeDocument(row as unknown as Record<string, unknown>)
      ),
      stats: { total, draft, published, archived, approved },
    });
  } catch (error) {
    console.error('Admin sample documents listing error:', error);

    return NextResponse.json(
      { success: false, error: 'Unable to load sample documents.' },
      { status: 500 }
    );
  }
}

// ===========================================
// POST: CREATE SAMPLE DOCUMENT RECORD
// ===========================================

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const validation = createSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the sample document information.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    if (data.status === 'published' && !data.approvedForPublicDisplay) {
      return NextResponse.json(
        {
          success: false,
          error: 'Approve the redacted document for public display before publishing.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const now = new Date();
    const adminId = new mongoose.Types.ObjectId(admin.id);
    const approved = data.approvedForPublicDisplay;

    const document = await PublicSampleDocument.create({
      title: data.title,
      category: data.category,
      description: data.description,
      cloudinaryPublicId: data.cloudinaryPublicId,
      fileFormat: 'pdf',
      fileSizeBytes: data.fileSizeBytes,
      redactionConfirmed: true,
      redactionConfirmedAt: now,
      redactionConfirmedBy: adminId,
      approvedForPublicDisplay: approved,
      approvedAt: approved ? now : null,
      approvedBy: approved ? adminId : null,
      status: data.status,
      sortOrder: data.sortOrder,
      createdBy: adminId,
      updatedBy: adminId,
      publishedAt: data.status === 'published' ? now : null,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Sample document record created successfully.',
        document: serializeDocument(
          document.toObject() as unknown as Record<string, unknown>
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Sample document creation error:', error);

    const mongoError = error as { code?: number };
    if (mongoError.code === 11000) {
      return NextResponse.json(
        { success: false, error: 'This uploaded PDF is already attached to a sample document.' },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Unable to create the sample document record.' },
      { status: 500 }
    );
  }
}

// ===========================================
// PATCH: UPDATE SAMPLE DOCUMENT
// ===========================================

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    const body = await request.json();
    const validation = updateSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid sample document update.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { id, ...updates } = validation.data;

    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid sample document ID.' },
        { status: 400 }
      );
    }

    if (updates.redactionConfirmed === false) {
      return NextResponse.json(
        {
          success: false,
          error: 'A published sample must remain confirmed as permanently redacted. Archive it if it should no longer be displayed.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const document = await PublicSampleDocument.findById(id);

    if (!document) {
      return NextResponse.json(
        { success: false, error: 'Sample document not found.' },
        { status: 404 }
      );
    }

    const publicFieldsChanged =
      (updates.title !== undefined && updates.title !== document.title) ||
      (updates.category !== undefined && updates.category !== document.category) ||
      (updates.description !== undefined && updates.description !== document.description) ||
      (updates.cloudinaryPublicId !== undefined && updates.cloudinaryPublicId !== document.cloudinaryPublicId) ||
      (updates.fileSizeBytes !== undefined && updates.fileSizeBytes !== document.fileSizeBytes);

    const explicitlyApproved = updates.approvedForPublicDisplay === true;
    let nextApproved =
      updates.approvedForPublicDisplay ?? document.approvedForPublicDisplay;

    if (publicFieldsChanged && !explicitlyApproved) {
      nextApproved = false;
    }

    const nextStatus = updates.status ?? document.status;

    if (nextStatus === 'published' && (!document.redactionConfirmed || !nextApproved)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Permanent redaction confirmation and administrator approval are required before publishing.',
        },
        { status: 400 }
      );
    }

    if (updates.title !== undefined) document.title = updates.title;
    if (updates.category !== undefined) document.category = updates.category;
    if (updates.description !== undefined) document.description = updates.description;
    if (updates.cloudinaryPublicId !== undefined) document.cloudinaryPublicId = updates.cloudinaryPublicId;
    if (updates.fileSizeBytes !== undefined) document.fileSizeBytes = updates.fileSizeBytes;
    if (updates.sortOrder !== undefined) document.sortOrder = updates.sortOrder;
    if (updates.status !== undefined) document.status = updates.status;

    const adminId = new mongoose.Types.ObjectId(admin.id);
    document.updatedBy = adminId;

    if (updates.approvedForPublicDisplay === false || (publicFieldsChanged && !explicitlyApproved)) {
      document.approvedForPublicDisplay = false;
      document.approvedAt = null;
      document.approvedBy = null;
    } else if (explicitlyApproved) {
      document.approvedForPublicDisplay = true;
      document.approvedAt = new Date();
      document.approvedBy = adminId;
    }

    // A document whose public information changed must return to draft
    // unless the administrator explicitly approved the updated version.
    if (publicFieldsChanged && !explicitlyApproved && document.status === 'published') {
      document.status = 'draft';
    }

    if (document.status === 'published' && !document.publishedAt) {
      document.publishedAt = new Date();
    }

    if (document.status !== 'published') {
      document.publishedAt = null;
    }

    await document.save();

    return NextResponse.json({
      success: true,
      message: 'Sample document updated successfully.',
      document: serializeDocument(
        document.toObject() as unknown as Record<string, unknown>
      ),
    });
  } catch (error) {
    console.error('Sample document update error:', error);

    return NextResponse.json(
      { success: false, error: 'Unable to update the sample document.' },
      { status: 500 }
    );
  }
}
