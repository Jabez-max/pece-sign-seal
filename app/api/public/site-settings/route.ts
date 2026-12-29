import { NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import SiteSettings from '@/models/SiteSettings';
import { DEFAULT_SITE_SETTINGS } from '@/lib/site-settings-defaults';

export async function GET() {
  try {
    await dbConnect();

    const saved = await SiteSettings.findOne({ key: 'main' })
      .select(
        [
          '-_id',
          '-key',
          '-__v',
          '-createdAt',
          '-updatedAt',
        ].join(' ')
      )
      .lean();

    const settings = {
      ...DEFAULT_SITE_SETTINGS,
      ...(saved ?? {}),
    };

    // Explicit public allowlist.
    // Never return private admin or integration credentials.
    const publicSettings = {
      businessName: settings.businessName,
      brandShortName: settings.brandShortName,
      brandSubtitle: settings.brandSubtitle,
      tagline: settings.tagline,

      businessEmail: settings.businessEmail,
      phoneNumber: settings.phoneNumber,
      businessAddress: settings.businessAddress,
      businessHours: settings.businessHours,

      aboutHeading: settings.aboutHeading,
      aboutParagraphOne: settings.aboutParagraphOne,
      aboutParagraphTwo: settings.aboutParagraphTwo,

      contactHeading: settings.contactHeading,
      contactDescription: settings.contactDescription,
      footerDescription: settings.footerDescription,

      // Social Media and Business Links
      facebookUrl: settings.facebookUrl,
      messengerUrl: settings.messengerUrl,
      instagramUrl: settings.instagramUrl,
      linkedinUrl: settings.linkedinUrl,
      youtubeUrl: settings.youtubeUrl,
      whatsappUrl: settings.whatsappUrl,
      googleBusinessUrl: settings.googleBusinessUrl,
    };

    return NextResponse.json(
      {
        success: true,
        settings: publicSettings,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Public site settings error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load website information.',
      },
      { status: 500 }
    );
  }
}