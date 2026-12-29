import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import SiteSettings from '@/models/SiteSettings';
import { requireAdmin } from '@/lib/require-admin';
import { DEFAULT_SITE_SETTINGS } from '@/lib/site-settings-defaults';

// ===========================================
// URL VALIDATION HELPER
// ===========================================

const optionalUrl = (label: string) =>
  z.string().trim().max(500).refine(
    (value) =>
      value === '' ||
      z.string().url().safeParse(value).success,
    `Please enter a valid ${label} URL.`
  );

// ===========================================
// SETTINGS VALIDATION
// ===========================================

const settingsSchema = z.object({
  businessName: z.string().trim().min(2).max(160),
  brandShortName: z.string().trim().min(1).max(40),
  brandSubtitle: z.string().trim().max(80),
  tagline: z.string().trim().max(300),

  businessEmail: z.string()
    .trim()
    .max(254)
    .refine(
      (value) =>
        value === '' ||
        z.string().email().safeParse(value).success,
      'Please enter a valid business email.'
    ),

  phoneNumber: z.string().trim().max(40),
  businessAddress: z.string().trim().max(300),
  businessHours: z.string().trim().max(200),

  aboutHeading: z.string().trim().min(2).max(180),
  aboutParagraphOne: z.string().trim().max(1000),
  aboutParagraphTwo: z.string().trim().max(1000),

  contactHeading: z.string().trim().min(2).max(180),
  contactDescription: z.string().trim().max(600),
  footerDescription: z.string().trim().max(300),

  // =========================================
  // SOCIAL MEDIA AND BUSINESS LINKS
  // =========================================

  facebookUrl: optionalUrl('Facebook'),

  messengerUrl: optionalUrl('Messenger'),

  instagramUrl: optionalUrl('Instagram'),

  linkedinUrl: optionalUrl('LinkedIn'),

  youtubeUrl: optionalUrl('YouTube'),

  whatsappUrl: optionalUrl('WhatsApp'),

  googleBusinessUrl: optionalUrl('Google Business Profile'),
});

// ===========================================
// MERGE DEFAULT AND SAVED SETTINGS
// ===========================================

function getPublicAndAdminSettings(saved: object | null) {
  return {
    ...DEFAULT_SITE_SETTINGS,
    ...(saved ?? {}),
  };
}

// ===========================================
// GET: LOAD SETTINGS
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

    const saved = await SiteSettings.findOne({ key: 'main' })
      .select('-_id -key -__v -createdAt -updatedAt')
      .lean();

    return NextResponse.json(
      {
        success: true,
        settings: getPublicAndAdminSettings(saved),
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Admin settings GET error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load website settings.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// PATCH: SAVE SETTINGS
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

    const body = await request.json().catch(() => null);
    const validation = settingsSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the settings information.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const saved = await SiteSettings.findOneAndUpdate(
      { key: 'main' },
      {
        $set: validation.data,
        $setOnInsert: { key: 'main' },
      },
      {
        upsert: true,
        returnDocument: 'after',
        runValidators: true,
      }
    )
      .select('-_id -key -__v -createdAt -updatedAt')
      .lean();

    console.info(
      `Website settings updated by admin ${admin.id}`
    );

    return NextResponse.json(
      {
        success: true,
        message: 'Website settings saved successfully.',
        settings: getPublicAndAdminSettings(saved),
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Admin settings PATCH error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to save website settings.',
      },
      { status: 500 }
    );
  }
}