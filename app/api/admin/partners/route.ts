import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import Partner, {
  PARTNER_CATEGORIES,
  PARTNER_STATUSES,
} from '@/models/Partner';
import { requireAdmin } from '@/lib/require-admin';

// ===========================================
// VALIDATION
// ===========================================

function isSafeExternalUrl(value: string) {
  if (!value) return true;

  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

const optionalHttpsUrl = (label: string) =>
  z.string().trim().max(1000).refine(
    isSafeExternalUrl,
    `${label} must be a valid HTTPS URL.`
  );

const partnerFieldsSchema = z.object({
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(1000).default(''),
  category: z.enum(PARTNER_CATEGORIES).default('business-partner'),
  websiteUrl: optionalHttpsUrl('Website URL').default(''),
  facebookUrl: optionalHttpsUrl('Facebook URL').default(''),
  status: z.enum(PARTNER_STATUSES).default('inactive'),
  sortOrder: z.number().int().min(0).max(100000).default(0),
});

const updateSchema = partnerFieldsSchema.partial().extend({
  id: z.string().regex(/^[a-f\d]{24}$/i),
});

// ===========================================
// SERIALIZATION / HELPERS
// ===========================================

function serializePartner(partner: Record<string, unknown>) {
  return {
    id: String(partner._id),
    name: partner.name,
    description: partner.description ?? '',
    category: partner.category,
    websiteUrl: partner.websiteUrl ?? '',
    facebookUrl: partner.facebookUrl ?? '',
    status: partner.status,
    sortOrder: partner.sortOrder ?? 0,
    clickCount: partner.clickCount ?? 0,
    createdAt: partner.createdAt ?? null,
    updatedAt: partner.updatedAt ?? null,
  };
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function adminRequired() {
  return NextResponse.json(
    {
      success: false,
      error: 'Administrator access required.',
    },
    { status: 401 }
  );
}

// ===========================================
// GET: LIST PARTNERS AND STATISTICS
// ===========================================

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) return adminRequired();

    await dbConnect();

    const { searchParams } = new URL(request.url);
    const selectedStatus = searchParams.get('status') ?? 'all';
    const selectedCategory = searchParams.get('category') ?? 'all';
    const search = (searchParams.get('search') ?? '').trim().slice(0, 120);

    const page = Math.max(1, Number(searchParams.get('page')) || 1);
    const limit = Math.min(
      50,
      Math.max(1, Number(searchParams.get('limit')) || 10)
    );

    if (
      selectedStatus !== 'all' &&
      !PARTNER_STATUSES.includes(selectedStatus as typeof PARTNER_STATUSES[number])
    ) {
      return NextResponse.json(
        { success: false, error: 'Invalid partner status filter.' },
        { status: 400 }
      );
    }

    if (
      selectedCategory !== 'all' &&
      !PARTNER_CATEGORIES.includes(selectedCategory as typeof PARTNER_CATEGORIES[number])
    ) {
      return NextResponse.json(
        { success: false, error: 'Invalid partner category filter.' },
        { status: 400 }
      );
    }

    const filter: Record<string, unknown> = {};
    if (selectedStatus !== 'all') filter.status = selectedStatus;
    if (selectedCategory !== 'all') filter.category = selectedCategory;

    if (search) {
      const expression = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { name: expression },
        { description: expression },
        { websiteUrl: expression },
        { facebookUrl: expression },
      ];
    }

    const [partners, filteredTotal, total, active, inactive, suppliers, businessPartners, industryResources] =
      await Promise.all([
        Partner.find(filter)
          .sort({ sortOrder: 1, createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        Partner.countDocuments(filter),
        Partner.countDocuments({}),
        Partner.countDocuments({ status: 'active' }),
        Partner.countDocuments({ status: 'inactive' }),
        Partner.countDocuments({ category: 'supplier' }),
        Partner.countDocuments({ category: 'business-partner' }),
        Partner.countDocuments({ category: 'industry-resource' }),
      ]);

    return NextResponse.json(
      {
        success: true,
        partners: partners.map((partner) =>
          serializePartner(partner as unknown as Record<string, unknown>)
        ),
        stats: {
          total,
          active,
          inactive,
          suppliers,
          businessPartners,
          industryResources,
        },
        pagination: {
          page,
          limit,
          total: filteredTotal,
          totalPages: Math.max(1, Math.ceil(filteredTotal / limit)),
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Admin partners GET error:', error);

    return NextResponse.json(
      { success: false, error: 'Unable to load partners.' },
      { status: 500 }
    );
  }
}

// ===========================================
// POST: CREATE PARTNER
// ===========================================

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) return adminRequired();

    const body = await request.json().catch(() => null);
    const validation = partnerFieldsSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the partner information.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const partner = await Partner.create({
      ...validation.data,
      createdBy: admin.id,
      updatedBy: admin.id,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Partner created successfully.',
        partner: serializePartner(
          partner.toObject() as unknown as Record<string, unknown>
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Admin partner creation error:', error);

    return NextResponse.json(
      { success: false, error: 'Unable to create partner.' },
      { status: 500 }
    );
  }
}

// ===========================================
// PATCH: UPDATE PARTNER
// ===========================================

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) return adminRequired();

    const body = await request.json().catch(() => null);
    const validation = updateSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the partner update.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { id, ...updates } = validation.data;
    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid partner ID.' },
        { status: 400 }
      );
    }

    await dbConnect();

    const partner = await Partner.findByIdAndUpdate(
      id,
      {
        $set: {
          ...updates,
          updatedBy: admin.id,
        },
      },
      {
        new: true,
        runValidators: true,
      }
    ).lean();

    if (!partner) {
      return NextResponse.json(
        { success: false, error: 'Partner not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Partner updated successfully.',
        partner: serializePartner(
          partner as unknown as Record<string, unknown>
        ),
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Admin partner update error:', error);

    return NextResponse.json(
      { success: false, error: 'Unable to update partner.' },
      { status: 500 }
    );
  }
}

// ===========================================
// DELETE: REMOVE PARTNER
// ===========================================

export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) return adminRequired();

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id') ?? '';

    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, error: 'A valid partner ID is required.' },
        { status: 400 }
      );
    }

    await dbConnect();

    const deleted = await Partner.findByIdAndDelete(id).lean();
    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Partner not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Partner deleted successfully.',
      id,
    });
  } catch (error) {
    console.error('Admin partner deletion error:', error);

    return NextResponse.json(
      { success: false, error: 'Unable to delete partner.' },
      { status: 500 }
    );
  }
}
