
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import Promotion from '@/models/Promotion';
import { requireAdmin } from '@/lib/require-admin';
import { deletePromotionImage } from '@/lib/cloudinary-service';

const promotionStatuses = [
  'draft',
  'active',
  'inactive',
  'archived',
] as const;

const promotionPlacements = [
  'banner',
  'announcement',
  'both',
] as const;

function isSafePromotionLink(value: string) {
  if (!value) return true;

  // Allow internal website paths.
  if (value.startsWith('/') && !value.startsWith('//')) {
    return true;
  }

  // External links must use HTTPS.
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

const imageSchema = z.object({
  url: z.string().url().max(2000).refine(
    (value) => value.startsWith('https://'),
    'Image must use a secure HTTPS URL.'
  ),
  publicId: z.string().trim().min(1).max(300),
  altText: z.string().trim().max(200).default(''),
}).nullable();

const promotionFieldsSchema = z.object({
  title: z.string().trim().min(3).max(160),

  description: z.string().trim().min(1).max(2000),

  image: imageSchema.default(null),

  placement: z.enum(promotionPlacements).default('banner'),

  promotionalLink: z.string()
    .trim()
    .max(2000)
    .default('')
    .refine(
      isSafePromotionLink,
      'Promotional links must use HTTPS or a valid internal path.'
    ),

  buttonText: z.string().trim().max(50).default('Learn More'),

  startDate: z.coerce.date(),

  endDate: z.coerce.date(),

  status: z.enum(promotionStatuses).default('draft'),

  sortOrder: z.number().int().min(0).max(100000).default(0),
});

const updateSchema = promotionFieldsSchema.partial().extend({
  id: z.string().regex(/^[a-f\d]{24}$/i),
});

function serializePromotion(
  promotion: Record<string, unknown>
) {
  const startDate = promotion.startDate
    ? new Date(promotion.startDate as string | Date).toISOString()
    : null;

  const endDate = promotion.endDate
    ? new Date(promotion.endDate as string | Date).toISOString()
    : null;

  return {
    id: String(promotion._id),
    title: promotion.title,
    description: promotion.description,
    image: promotion.image ?? null,
    placement: promotion.placement,
    promotionalLink: promotion.promotionalLink ?? '',
    buttonText: promotion.buttonText ?? 'Learn More',
    startDate,
    endDate,
    status: promotion.status,
    sortOrder: promotion.sortOrder ?? 0,
    clickCount: promotion.clickCount ?? 0,
    publishedAt: promotion.publishedAt ?? null,
    createdAt: promotion.createdAt ?? null,
    updatedAt: promotion.updatedAt ?? null,
  };
}

function validatePromotion(data: {
  placement?: string;
  image?: unknown;
  startDate?: Date;
  endDate?: Date;
}) {
  if (
    data.startDate &&
    data.endDate &&
    data.endDate.getTime() <= data.startDate.getTime()
  ) {
    return 'The end date must be later than the start date.';
  }

  if (
    (data.placement === 'banner' ||
      data.placement === 'both') &&
    !data.image
  ) {
    return 'Upload an image for banner promotions.';
  }

  return null;
}

async function safelyDeletePromotionImage(
  publicId?: string
) {
  if (!publicId) return;

  try {
    const result = await deletePromotionImage(publicId);

    if (
      result.result !== 'ok' &&
      result.result !== 'not found'
    ) {
      console.error(
        'Promotion image deletion was not confirmed:',
        publicId,
        result.result
      );
    }
  } catch (error) {
    console.error(
      'Unable to delete promotion image:',
      error
    );
  }
}

// ===========================================
// GET: LIST PROMOTIONS AND STATISTICS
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

    const selectedStatus = searchParams.get('status') ?? 'all';
    const search = (searchParams.get('search') ?? '').trim();

    const page = Math.max(
      1,
      Number(searchParams.get('page')) || 1
    );

    const limit = Math.min(
      50,
      Math.max(1, Number(searchParams.get('limit')) || 10)
    );

    const filter: Record<string, unknown> = {};

    if (selectedStatus !== 'all') {
      if (
        !promotionStatuses.includes(
          selectedStatus as typeof promotionStatuses[number]
        )
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'Invalid promotion status.',
          },
          { status: 400 }
        );
      }

      filter.status = selectedStatus;
    }

    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    const skip = (page - 1) * limit;

    const [
      promotions,
      filteredTotal,
      total,
      draft,
      active,
      inactive,
      archived,
    ] = await Promise.all([
      Promotion.find(filter)
        .sort({ sortOrder: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Promotion.countDocuments(filter),
      Promotion.countDocuments({}),
      Promotion.countDocuments({ status: 'draft' }),
      Promotion.countDocuments({ status: 'active' }),
      Promotion.countDocuments({ status: 'inactive' }),
      Promotion.countDocuments({ status: 'archived' }),
    ]);

    return NextResponse.json(
      {
        success: true,

        promotions: promotions.map((item) =>
          serializePromotion(
            item as unknown as Record<string, unknown>
          )
        ),

        stats: {
          total,
          draft,
          active,
          inactive,
          archived,
        },

        pagination: {
          page,
          limit,
          total: filteredTotal,
          totalPages: Math.max(
            1,
            Math.ceil(filteredTotal / limit)
          ),
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Admin promotions listing error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load promotions.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// POST: CREATE PROMOTION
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

    const validation = promotionFieldsSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the promotion information.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    const promotionError = validatePromotion(data);

    if (promotionError) {
      return NextResponse.json(
        {
          success: false,
          error: promotionError,
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const promotion = await Promotion.create({
      ...data,
      createdBy: admin.id,
      updatedBy: admin.id,
      publishedAt:
        data.status === 'active' ? new Date() : null,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Promotion created successfully.',
        promotion: serializePromotion(
          promotion.toObject() as unknown as Record<string, unknown>
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Promotion creation error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to create promotion.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// PATCH: UPDATE PROMOTION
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

    const validation = updateSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid promotion update.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { id, ...updates } = validation.data;

    await dbConnect();

    const promotion = await Promotion.findById(id);

    if (!promotion) {
      return NextResponse.json(
        {
          success: false,
          error: 'Promotion not found.',
        },
        { status: 404 }
      );
    }

    const nextData = {
      title: updates.title ?? promotion.title,
      description: updates.description ?? promotion.description,
      image: updates.image !== undefined
        ? updates.image
        : promotion.image,
      placement: updates.placement ?? promotion.placement,
      promotionalLink:
        updates.promotionalLink ?? promotion.promotionalLink,
      buttonText: updates.buttonText ?? promotion.buttonText,
      startDate: updates.startDate ?? promotion.startDate,
      endDate: updates.endDate ?? promotion.endDate,
      status: updates.status ?? promotion.status,
      sortOrder: updates.sortOrder ?? promotion.sortOrder,
    };

    const promotionError = validatePromotion(nextData);

    if (promotionError) {
      return NextResponse.json(
        {
          success: false,
          error: promotionError,
        },
        { status: 400 }
      );
    }

    const oldImagePublicId = promotion.image?.publicId;

    promotion.title = nextData.title;
    promotion.description = nextData.description;
    promotion.image = nextData.image;
    promotion.placement = nextData.placement;
    promotion.promotionalLink = nextData.promotionalLink;
    promotion.buttonText = nextData.buttonText;
    promotion.startDate = nextData.startDate;
    promotion.endDate = nextData.endDate;
    promotion.status = nextData.status;
    promotion.sortOrder = nextData.sortOrder;
    promotion.updatedBy = new mongoose.Types.ObjectId(admin.id);

    if (
      nextData.status === 'active' &&
      !promotion.publishedAt
    ) {
      promotion.publishedAt = new Date();
    }

    if (
      nextData.status === 'draft' ||
      nextData.status === 'inactive'
    ) {
      promotion.publishedAt = null;
    }

    await promotion.save();

    // Delete the replaced image only after the DB save succeeds.
    if (
      oldImagePublicId &&
      oldImagePublicId !== promotion.image?.publicId
    ) {
      await safelyDeletePromotionImage(oldImagePublicId);
    }

    return NextResponse.json({
      success: true,
      message: 'Promotion updated successfully.',
      promotion: serializePromotion(
        promotion.toObject() as unknown as Record<string, unknown>
      ),
    });
  } catch (error) {
    console.error('Promotion update error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to update promotion.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// DELETE: REMOVE PROMOTION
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

    const id = new URL(request.url).searchParams.get('id');

    if (!id || !/^[a-f\d]{24}$/i.test(id)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid promotion ID.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const promotion = await Promotion.findById(id);

    if (!promotion) {
      return NextResponse.json(
        {
          success: false,
          error: 'Promotion not found.',
        },
        { status: 404 }
      );
    }

    const imagePublicId = promotion.image?.publicId;

    await Promotion.deleteOne({
      _id: promotion._id,
    });

    await safelyDeletePromotionImage(imagePublicId);

    return NextResponse.json({
      success: true,
      message: 'Promotion deleted successfully.',
      deletedId: id,
    });
  } catch (error) {
    console.error('Promotion deletion error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to delete promotion.',
      },
      { status: 500 }
    );
  }
}
