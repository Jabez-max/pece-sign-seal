
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import Testimonial from '@/models/Testimonial';
import { requireAdmin } from '@/lib/require-admin';

const testimonialStatuses = [
  'draft',
  'published',
  'archived',
] as const;

const testimonialFieldsSchema = z.object({
  customerName: z.string().trim().min(2).max(120),

  customerRole: z.string().trim().max(160).default(''),

  message: z.string().trim().min(20).max(1500),

  rating: z.number().int().min(1).max(5).default(5),

  serviceCategory: z.string().trim().max(100).default(''),

  consentConfirmed: z.boolean().default(false),

  consentDate: z.union([
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    z.literal(''),
    z.null(),
  ]).optional().default(null),

  approvedForPublicDisplay: z.boolean().default(false),

  status: z.enum(testimonialStatuses).default('draft'),

  sortOrder: z.number().int().min(0).max(100000).default(0),
});

const createTestimonialSchema = testimonialFieldsSchema;

const updateTestimonialSchema =
  testimonialFieldsSchema.partial().extend({
    id: z.string().regex(/^[a-f\d]{24}$/i),
  });

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseConsentDate(
  value: string | null | undefined
): Date | null {
  if (!value) return null;

  const date = new Date(`${value}T12:00:00.000Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error('Invalid consent date.');
  }

  return date;
}

function serializeDate(value: unknown): string | null {
  if (!value) return null;

  const date = new Date(value as string);

  if (Number.isNaN(date.getTime())) return null;

  return date.toISOString();
}

function serializeTestimonial(
  item: Record<string, unknown>
) {
  const consentDate = serializeDate(item.consentDate);

  return {
    id: String(item._id),

    customerName: item.customerName,
    customerRole: item.customerRole ?? '',
    message: item.message,
    rating: item.rating,
    serviceCategory: item.serviceCategory ?? '',

    consentConfirmed: item.consentConfirmed ?? false,

    consentDate: consentDate
      ? consentDate.slice(0, 10)
      : null,

    approvedForPublicDisplay:
      item.approvedForPublicDisplay ?? false,

    approvedAt: serializeDate(item.approvedAt),

    status: item.status,

    sortOrder: item.sortOrder ?? 0,

    publishedAt: serializeDate(item.publishedAt),

    createdAt: serializeDate(item.createdAt),
    updatedAt: serializeDate(item.updatedAt),
  };
}

// ===========================================
// GET: LIST TESTIMONIALS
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

    const search = (
      searchParams.get('search') ?? ''
    ).trim();

    const status = searchParams.get('status') ?? 'all';

    const filter: Record<string, unknown> = {};

    if (
      testimonialStatuses.includes(
        status as (typeof testimonialStatuses)[number]
      )
    ) {
      filter.status = status;
    }

    if (search) {
      const safeSearch = escapeRegex(search);

      filter.$or = [
        { customerName: { $regex: safeSearch, $options: 'i' } },
        { customerRole: { $regex: safeSearch, $options: 'i' } },
        { serviceCategory: { $regex: safeSearch, $options: 'i' } },
        { message: { $regex: safeSearch, $options: 'i' } },
      ];
    }

    const skip = (page - 1) * limit;

    const [
      rows,
      total,
      draft,
      published,
      archived,
      approved,
    ] = await Promise.all([
      Testimonial.find(filter)
        .sort({ sortOrder: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Testimonial.countDocuments(filter),

      Testimonial.countDocuments({ status: 'draft' }),

      Testimonial.countDocuments({ status: 'published' }),

      Testimonial.countDocuments({ status: 'archived' }),

      Testimonial.countDocuments({
        consentConfirmed: true,
        approvedForPublicDisplay: true,
      }),
    ]);

    return NextResponse.json({
      success: true,

      testimonials: rows.map((row) =>
        serializeTestimonial(
          row as unknown as Record<string, unknown>
        )
      ),

      stats: {
        total: await Testimonial.countDocuments(),
        draft,
        published,
        archived,
        approved,
      },

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    console.error('Testimonials listing error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load testimonials.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// POST: CREATE TESTIMONIAL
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
      createTestimonialSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the testimonial information.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    let consentDate: Date | null;

    try {
      consentDate = parseConsentDate(data.consentDate);
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: 'Please provide a valid customer consent date.',
        },
        { status: 400 }
      );
    }

    if (data.consentConfirmed && !consentDate) {
      return NextResponse.json(
        {
          success: false,
          error: 'A consent date is required when customer consent is confirmed.',
        },
        { status: 400 }
      );
    }

    if (
      data.status === 'published' &&
      (!data.consentConfirmed ||
        !data.approvedForPublicDisplay)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Customer consent and administrator approval are required before publishing.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const adminId = new mongoose.Types.ObjectId(admin.id);

    const testimonial = await Testimonial.create({
      ...data,

      consentDate,

      createdBy: adminId,

      approvedBy: data.approvedForPublicDisplay
        ? adminId
        : null,

      approvedAt: data.approvedForPublicDisplay
        ? new Date()
        : null,

      publishedAt:
        data.status === 'published'
          ? new Date()
          : null,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Testimonial created successfully.',

        testimonial: serializeTestimonial(
          testimonial.toObject() as unknown as Record<
            string,
            unknown
          >
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Testimonial creation error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to create testimonial.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// PATCH: UPDATE TESTIMONIAL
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
      updateTestimonialSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid testimonial update.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { id, ...updates } = validation.data;

    await dbConnect();

    const testimonial = await Testimonial.findById(id);

    if (!testimonial) {
      return NextResponse.json(
        {
          success: false,
          error: 'Testimonial not found.',
        },
        { status: 404 }
      );
    }

    let nextConsentDate: Date | null;

    try {
      nextConsentDate =
        updates.consentDate !== undefined
          ? parseConsentDate(updates.consentDate)
          : testimonial.consentDate;
    } catch {
      return NextResponse.json(
        {
          success: false,
          error: 'Please provide a valid customer consent date.',
        },
        { status: 400 }
      );
    }

    const nextConsentConfirmed =
      updates.consentConfirmed ??
      testimonial.consentConfirmed;

    const nextApproval =
      updates.approvedForPublicDisplay ??
      testimonial.approvedForPublicDisplay;

    const nextStatus =
      updates.status ?? testimonial.status;

    if (nextConsentConfirmed && !nextConsentDate) {
      return NextResponse.json(
        {
          success: false,
          error: 'A consent date is required when customer consent is confirmed.',
        },
        { status: 400 }
      );
    }

    if (
      nextStatus === 'published' &&
      (!nextConsentConfirmed || !nextApproval)
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Customer consent and administrator approval are required before publishing.',
        },
        { status: 400 }
      );
    }

    const wasApproved = testimonial.approvedForPublicDisplay;

    for (const [key, value] of Object.entries(updates)) {
      if (
        key === 'consentDate' ||
        key === 'status' ||
        value === undefined
      ) {
        continue;
      }

      testimonial.set(key, value);
    }

    testimonial.consentConfirmed = nextConsentConfirmed;

    testimonial.consentDate = nextConsentConfirmed
      ? nextConsentDate
      : null;

    testimonial.approvedForPublicDisplay = nextApproval;

    if (!nextApproval) {
      testimonial.approvedBy = null;
      testimonial.approvedAt = null;
    } else if (!wasApproved) {
      testimonial.approvedBy =
        new mongoose.Types.ObjectId(admin.id);

      testimonial.approvedAt = new Date();
    }

    testimonial.status = nextStatus;

    if (
      nextStatus === 'published' &&
      !testimonial.publishedAt
    ) {
      testimonial.publishedAt = new Date();
    }

    if (nextStatus !== 'published') {
      testimonial.publishedAt = null;
    }

    await testimonial.save();

    return NextResponse.json({
      success: true,
      message: 'Testimonial updated successfully.',

      testimonial: serializeTestimonial(
        testimonial.toObject() as unknown as Record<
          string,
          unknown
        >
      ),
    });
  } catch (error) {
    console.error('Testimonial update error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to update testimonial.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// DELETE: DELETE TESTIMONIAL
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
          error: 'Invalid testimonial ID.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const deleted = await Testimonial.findByIdAndDelete(id);

    if (!deleted) {
      return NextResponse.json(
        {
          success: false,
          error: 'Testimonial not found.',
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Testimonial deleted successfully.',
    });
  } catch (error) {
    console.error('Testimonial deletion error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to delete testimonial.',
      },
      { status: 500 }
    );
  }
}
