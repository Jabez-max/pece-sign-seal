import mongoose from 'mongoose';
import { NextRequest, NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import { requireAdmin } from '@/lib/require-admin';
import PrivacyConsent from '@/models/PrivacyConsent';
import Inquiry from '@/models/Inquiry';
import Appointment from '@/models/Appointment';
import AudienceProfile from '@/models/AudienceProfile';

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin || !mongoose.isValidObjectId(admin.id)) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    await dbConnect();
    const records = await PrivacyConsent.find({})
      .sort({ createdAt: -1 })
      .limit(500)
      .lean();

    return NextResponse.json(
      {
        success: true,
        records: records.map((record: any) => ({
          id: String(record._id),
          formType: record.formType,
          referenceNumber: record.referenceNumber,
          privacyNoticeVersion: record.privacyNoticeVersion,
          privacyNoticeAcknowledgedAt: record.privacyNoticeAcknowledgedAt ?? null,
          marketingConsent: Boolean(record.marketingConsent),
          marketingConsentAt: record.marketingConsentAt ?? null,
          marketingConsentWithdrawnAt: record.marketingConsentWithdrawnAt ?? null,
          createdAt: record.createdAt ?? null,
        })),
      },
      { headers: { 'Cache-Control': 'private, no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('Privacy consent listing error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to load privacy consent records.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin || !mongoose.isValidObjectId(admin.id)) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const id = typeof body?.id === 'string' ? body.id : '';
    const action = body?.action;

    if (!mongoose.isValidObjectId(id) || action !== 'withdraw_marketing') {
      return NextResponse.json(
        { success: false, error: 'Invalid consent update request.' },
        { status: 400 }
      );
    }

    await dbConnect();
    const consent = await PrivacyConsent.findById(id);
    if (!consent) {
      return NextResponse.json(
        { success: false, error: 'Consent record was not found.' },
        { status: 404 }
      );
    }

    if (!consent.marketingConsent) {
      return NextResponse.json({ success: true, message: 'Marketing consent is already inactive.' });
    }

    // Resolve the contact address from the original business record, not from
    // the consent collection. Then withdraw all recorded marketing choices
    // associated with that same address and update existing audience profiles.
    let email = '';
    if (consent.formType === 'inquiry') {
      const source = await Inquiry.findOne({ referenceNumber: consent.referenceNumber })
        .select({ email: 1 })
        .lean() as { email?: string } | null;
      email = String(source?.email ?? '').trim().toLowerCase();
    } else {
      const source = await Appointment.findOne({ referenceNumber: consent.referenceNumber })
        .select({ email: 1 })
        .lean() as { email?: string } | null;
      email = String(source?.email ?? '').trim().toLowerCase();
    }

    const withdrawnAt = new Date();
    const current = await PrivacyConsent.findByIdAndUpdate(
      id,
      { $set: { marketingConsent: false, marketingConsentWithdrawnAt: withdrawnAt } },
      { new: true }
    );

    if (email) {
      const emailMatch = new RegExp(`^${escapeRegex(email)}$`, 'i');
      const [inquiries, appointments] = await Promise.all([
        Inquiry.find({ email: emailMatch }).select({ _id: 1, referenceNumber: 1 }).lean(),
        Appointment.find({ email: emailMatch }).select({ referenceNumber: 1 }).lean(),
      ]);
      const inquiryRefs = inquiries.map((item: any) => item.referenceNumber).filter(Boolean);
      const appointmentRefs = appointments.map((item: any) => item.referenceNumber).filter(Boolean);

      await Promise.all([
        inquiryRefs.length
          ? PrivacyConsent.updateMany(
              { formType: 'inquiry', referenceNumber: { $in: inquiryRefs } },
              { $set: { marketingConsent: false, marketingConsentWithdrawnAt: withdrawnAt } }
            )
          : Promise.resolve(),
        appointmentRefs.length
          ? PrivacyConsent.updateMany(
              { formType: 'appointment', referenceNumber: { $in: appointmentRefs } },
              { $set: { marketingConsent: false, marketingConsentWithdrawnAt: withdrawnAt } }
            )
          : Promise.resolve(),
        inquiries.length
          ? AudienceProfile.updateMany(
              { inquiryId: { $in: inquiries.map((item: any) => item._id) } },
              { $set: { marketingConsent: false, consentRecordedAt: null } }
            )
          : Promise.resolve(),
      ]);
    }

    return NextResponse.json({
      success: true,
      message: 'Marketing consent has been withdrawn for the matching customer records.',
      record: current ? {
        id: String(current._id),
        referenceNumber: current.referenceNumber,
        formType: current.formType,
        marketingConsent: current.marketingConsent,
        marketingConsentWithdrawnAt: current.marketingConsentWithdrawnAt,
      } : null,
    });
  } catch (error) {
    console.error('Privacy consent withdrawal error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to withdraw marketing consent.' },
      { status: 500 }
    );
  }
}
