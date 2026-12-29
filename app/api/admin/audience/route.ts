
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import { requireAdmin } from '@/lib/require-admin';
import Inquiry from '@/models/Inquiry';
import AudienceProfile, {
  AUDIENCE_CATEGORIES,
} from '@/models/AudienceProfile';
import PrivacyConsent from '@/models/PrivacyConsent';

// Admin can edit customer classification and location only.
// Marketing consent must come from the customer's original consent record.
const profileSchema = z.object({
  inquiryId: z.string().regex(/^[a-f\d]{24}$/i),
  category: z.enum(AUDIENCE_CATEGORIES),
  region: z.string().trim().max(100).default(''),
  province: z.string().trim().max(100).default(''),
  city: z.string().trim().max(100).default(''),
});

type PlainRecord = Record<string, unknown>;

type ConsentSnapshot = {
  marketingConsentAt?: Date | null;
  marketingConsentWithdrawnAt?: Date | null;
} | null;

// Only an active, non-withdrawn consent record is considered valid.
function hasActiveConsent(consent: ConsentSnapshot): boolean {
  return Boolean(
    consent &&
    !consent.marketingConsentWithdrawnAt
  );
}

// Marketing consent is always derived from PrivacyConsent,
// not from the stored AudienceProfile value.
function serializeProfile(
  value: PlainRecord,
  consent: ConsentSnapshot
) {
  const activeConsent = hasActiveConsent(consent);

  return {
    id: String(value._id),
    inquiryId: String(value.inquiryId),
    category: value.category,
    region: value.region ?? '',
    province: value.province ?? '',
    city: value.city ?? '',

    marketingConsent: activeConsent,
    consentRecordedAt: activeConsent
      ? consent?.marketingConsentAt ?? null
      : null,

    createdAt: value.createdAt ?? null,
    updatedAt: value.updatedAt ?? null,
  };
}

// =====================================================
// GET: LOAD CUSTOMER AUDIENCE RECORDS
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

    const [inquiries, profiles] = await Promise.all([
      Inquiry.find({})
        .select(
          'referenceNumber fullName companyName serviceRequired projectLocation createdAt'
        )
        .sort({ createdAt: -1 })
        .limit(1000)
        .lean(),

      AudienceProfile.find({}).lean(),
    ]);

    const inquiryRows =
      inquiries as unknown as PlainRecord[];

    const profileRows =
      profiles as unknown as PlainRecord[];

    // Collect valid inquiry reference numbers.
    const referenceNumbers = inquiryRows
      .map((item) => String(item.referenceNumber ?? ''))
      .filter(Boolean);

    // Retrieve active customer consents directly from PrivacyConsent.
    const consentRows = referenceNumbers.length
      ? await PrivacyConsent.find({
          formType: 'inquiry',
          referenceNumber: {
            $in: referenceNumbers,
          },
          marketingConsent: true,
          marketingConsentWithdrawnAt: null,
        })
          .select(
            'referenceNumber marketingConsentAt marketingConsentWithdrawnAt'
          )
          .lean()
      : [];

    const profileByInquiry = new Map<string, PlainRecord>(
      profileRows.map((profile) => [
        String(profile.inquiryId),
        profile,
      ])
    );

    const consentByReference = new Map<
      string,
      ConsentSnapshot
    >();

    for (const item of consentRows as unknown as Array<{
      referenceNumber: string;
      marketingConsentAt?: Date | null;
      marketingConsentWithdrawnAt?: Date | null;
    }>) {
      consentByReference.set(
        String(item.referenceNumber),
        {
          marketingConsentAt: item.marketingConsentAt ?? null,
          marketingConsentWithdrawnAt:
            item.marketingConsentWithdrawnAt ?? null,
        }
      );
    }

    // Combine inquiry, audience profile, and verified consent data.
    const allRecords = inquiryRows.map((inquiry) => {
      const inquiryId = String(inquiry._id);
      const referenceNumber = String(
        inquiry.referenceNumber ?? ''
      );

      const profile = profileByInquiry.get(inquiryId);

      const consent =
        consentByReference.get(referenceNumber) ?? null;

      const activeConsent = hasActiveConsent(consent);

      return {
        inquiryId,
        referenceNumber: referenceNumber || '—',
        fullName: inquiry.fullName ?? 'Customer',
        companyName: inquiry.companyName ?? '',
        serviceRequired: inquiry.serviceRequired ?? '',
        projectLocation: inquiry.projectLocation ?? '',
        submittedAt: inquiry.createdAt ?? null,

        // Top-level verified consent status.
        marketingConsent: activeConsent,
        marketingConsentAt: activeConsent
          ? consent?.marketingConsentAt ?? null
          : null,

        // Preserve the existing nested profile response structure.
        profile: profile
          ? serializeProfile(profile, consent)
          : null,
      };
    });

    // =================================================
    // FILTERING
    // =================================================

    const params = request.nextUrl.searchParams;

    const selectedCategory =
      params.get('category') || 'all';

    const search = (params.get('search') || '')
      .trim()
      .toLowerCase();

    const selectedRegion = (params.get('region') || '')
      .trim()
      .toLowerCase();

    const records = allRecords.filter((record) => {
      if (
        selectedCategory === 'unclassified' &&
        record.profile
      ) {
        return false;
      }

      if (
        selectedCategory !== 'all' &&
        selectedCategory !== 'unclassified' &&
        record.profile?.category !== selectedCategory
      ) {
        return false;
      }

      if (selectedRegion) {
        const location = [
          record.profile?.region,
          record.profile?.province,
          record.profile?.city,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();

        if (!location.includes(selectedRegion)) {
          return false;
        }
      }

      if (search) {
        const haystack = [
          record.referenceNumber,
          record.fullName,
          record.companyName,
          record.serviceRequired,
          record.projectLocation,
        ]
          .join(' ')
          .toLowerCase();

        if (!haystack.includes(search)) {
          return false;
        }
      }

      return true;
    });

    // =================================================
    // CATEGORY STATISTICS
    // =================================================

    const categoryCounts = Object.fromEntries(
      AUDIENCE_CATEGORIES.map((category) => [
        category,
        allRecords.filter(
          (record) => record.profile?.category === category
        ).length,
      ])
    );

    const classifiedCount = allRecords.filter(
      (record) => record.profile !== null
    ).length;

    const marketingConsentedCount = allRecords.filter(
      (record) => record.marketingConsent
    ).length;

    return NextResponse.json(
      {
        success: true,
        records,

        stats: {
          totalInquiries: inquiryRows.length,
          classified: classifiedCount,
          unclassified: Math.max(
            0,
            inquiryRows.length - classifiedCount
          ),
          marketingConsented: marketingConsentedCount,
          categoryCounts,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Audience records loading error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load audience records.',
      },
      { status: 500 }
    );
  }
}

// =====================================================
// POST: CREATE OR UPDATE AUDIENCE CLASSIFICATION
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

    const parsed = profileSchema.safeParse(
      await request.json()
    );

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the audience classification.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const inquiry = await Inquiry.findById(
      parsed.data.inquiryId
    )
      .select('_id referenceNumber')
      .lean() as {
        _id: mongoose.Types.ObjectId;
        referenceNumber: string;
      } | null;

    if (!inquiry) {
      return NextResponse.json(
        {
          success: false,
          error: 'The selected inquiry was not found.',
        },
        { status: 404 }
      );
    }

    // Verify the customer's original consent.
    // Admin-submitted marketingConsent values are never accepted.
    const consentRecord = await PrivacyConsent.findOne({
      formType: 'inquiry',
      referenceNumber: inquiry.referenceNumber,
      marketingConsent: true,
      marketingConsentWithdrawnAt: null,
    })
      .select(
        'marketingConsentAt marketingConsentWithdrawnAt'
      )
      .lean();

    const consent =
      consentRecord as unknown as ConsentSnapshot;

    const activeConsent = hasActiveConsent(consent);

    const inquiryObjectId =
      new mongoose.Types.ObjectId(parsed.data.inquiryId);

    // Save classification fields only.
    // Synchronize the legacy consent fields from the real consent record.
    const update: PlainRecord = {
      inquiryId: inquiryObjectId,
      category: parsed.data.category,
      region: parsed.data.region,
      province: parsed.data.province,
      city: parsed.data.city,

      marketingConsent: activeConsent,
      consentRecordedAt: activeConsent
        ? consent?.marketingConsentAt ?? null
        : null,

      updatedBy: admin.id,
    };

    const profile = await AudienceProfile.findOneAndUpdate(
      {
        inquiryId: inquiryObjectId,
      },
      {
        $set: update,
        $setOnInsert: {
          createdBy: admin.id,
        },
      },
      {
        new: true,
        upsert: true,
        runValidators: true,
        setDefaultsOnInsert: true,
      }
    ).lean();

    return NextResponse.json({
      success: true,
      profile: serializeProfile(
        profile as unknown as PlainRecord,
        consent
      ),
    });
  } catch (error) {
    console.error('Audience profile save error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to save audience classification.',
      },
      { status: 500 }
    );
  }
}

// =====================================================
// DELETE: REMOVE AUDIENCE CLASSIFICATION
// =====================================================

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

    const inquiryId =
      request.nextUrl.searchParams.get('inquiryId') || '';

    if (!mongoose.isValidObjectId(inquiryId)) {
      return NextResponse.json(
        {
          success: false,
          error: 'A valid inquiry ID is required.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    await AudienceProfile.deleteOne({
      inquiryId: new mongoose.Types.ObjectId(inquiryId),
    });

    return NextResponse.json({
      success: true,
      message: 'Audience classification removed.',
    });
  } catch (error) {
    console.error('Audience classification removal error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to remove audience classification.',
      },
      { status: 500 }
    );
  }
}
