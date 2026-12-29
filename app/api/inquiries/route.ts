import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import Inquiry from '@/models/Inquiry';
import PrivacyConsent, { PRIVACY_NOTICE_VERSION } from '@/models/PrivacyConsent';
import User from '@/models/User';
import { requireAdmin } from '@/lib/require-admin';

import {
  isCloudinaryConfigured,
  uploadPrivateInquiryFile,
} from '@/lib/cloudinary';

import { sendInquiryAcknowledgment } from '@/lib/email';
import {
  consumePublicRateLimit,
  getRequestClientAddress,
} from '@/lib/public-rate-limit';

// =====================================================
// CONFIGURATION
// =====================================================

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const IP_LIMIT = 10;
const IP_WINDOW_MS = 15 * 60 * 1000;
const EMAIL_LIMIT = 3;
const EMAIL_WINDOW_MS = 60 * 60 * 1000;

// Keep this value server-side in .env.local / deployment environment.
const DEVELOPER_EMAIL = (process.env.DEVELOPER_EMAIL || '').trim().toLowerCase();

const allowedMimeTypes = [
  'application/pdf',
  'image/jpeg',
  'image/png',
];

// =====================================================
// INQUIRY VALIDATION
// =====================================================

const inquirySchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  companyName: z.string().trim().max(120).default(''),
  email: z.string().trim().email().max(160),
  contactNumber: z.string().trim().min(7).max(30),
  serviceRequired: z.string().trim().min(2).max(120),
  projectLocation: z.string().trim().min(2).max(180),
  projectDescription: z.string().trim().min(10).max(4000),
  preferredSchedule: z.string().trim().max(120).default(''),
  // Required: the customer must acknowledge the privacy notice.
  privacyNoticeAcknowledged: z.literal(true),
  // Optional: unchecked is recorded as false.
  marketingConsent: z.boolean().default(false),
});

// =====================================================
// FILE SIGNATURE VALIDATION
// =====================================================

function hasValidFileSignature(
  mimeType: string,
  buffer: Buffer
): boolean {
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  }

  if (mimeType === 'image/png') {
    const signature = Buffer.from([
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a,
    ]);

    return buffer.subarray(0, 8).equals(signature);
  }

  if (mimeType === 'image/jpeg') {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }

  return false;
}

function rateLimitedResponse(message: string, retryAfterSeconds: number) {
  return NextResponse.json(
    {
      success: false,
      error: message,
      retryAfterSeconds,
    },
    {
      status: 429,
      headers: {
        'Retry-After': String(retryAfterSeconds),
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  );
}

// =====================================================
// POST: SUBMIT CUSTOMER INQUIRY
// =====================================================

export async function POST(request: NextRequest) {
  try {
    // Verify the actual administrator session before allowing any exemption.
    // The email typed into the public form alone can never grant unlimited use.
    let isAuthenticatedDeveloper = false;

    if (DEVELOPER_EMAIL) {
      const admin = await requireAdmin(request);

      if (admin?.id) {
        await dbConnect();

        const adminAccount = await User.findById(admin.id)
          .select('email role isActive')
          .lean();

        isAuthenticatedDeveloper = Boolean(
          adminAccount &&
          typeof adminAccount.email === 'string' &&
          adminAccount.email.trim().toLowerCase() === DEVELOPER_EMAIL &&
          adminAccount.role === 'admin' &&
          adminAccount.isActive === true
        );
      }
    }

    // -------------------------------------------------
    // IP-BASED RATE LIMIT
    // -------------------------------------------------

    if (!isAuthenticatedDeveloper) {
      const clientAddress = getRequestClientAddress(request);
      const ipLimit = await consumePublicRateLimit({
        scope: 'public-inquiry-ip',
        identity: clientAddress,
        limit: IP_LIMIT,
        windowMs: IP_WINDOW_MS,
      });

      if (!ipLimit.allowed) {
        return rateLimitedResponse(
          'Too many inquiry submissions. Please try again later.',
          ipLimit.retryAfterSeconds
        );
      }
    }

    const formData = await request.formData();

    const getText = (name: string) => {
      const value = formData.get(name);
      return typeof value === 'string' ? value : '';
    };

    // -------------------------------------------------
    // ANTI-SPAM HONEYPOT
    // -------------------------------------------------

    if (String(formData.get('website') ?? '').trim()) {
      return NextResponse.json(
        { success: false, error: 'Invalid submission.' },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // -------------------------------------------------
    // VALIDATE CUSTOMER INFORMATION AND CONSENT
    // -------------------------------------------------

    const validation = inquirySchema.safeParse({
      fullName: getText('fullName'),
      companyName: getText('companyName'),
      email: getText('email'),
      contactNumber: getText('contactNumber'),
      serviceRequired: getText('serviceRequired'),
      projectLocation: getText('projectLocation'),
      projectDescription: getText('projectDescription'),
      preferredSchedule: getText('preferredSchedule'),
      privacyNoticeAcknowledged:
        formData.get('privacyNoticeAcknowledged') === 'true',
      marketingConsent: formData.get('marketingConsent') === 'true',
    });

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the required fields and acknowledge the Privacy Policy.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400, headers: { 'Cache-Control': 'no-store' } }
      );
    }

    // Only the authenticated developer account submitting its own configured
    // email address is exempt from the email-based limit.
    const isDeveloperSubmission =
      isAuthenticatedDeveloper &&
      validation.data.email.trim().toLowerCase() === DEVELOPER_EMAIL;

    // -------------------------------------------------
    // EMAIL-BASED RATE LIMIT
    // -------------------------------------------------

    if (!isDeveloperSubmission) {
      const emailLimit = await consumePublicRateLimit({
        scope: 'public-inquiry-email',
        identity: validation.data.email.toLowerCase(),
        limit: EMAIL_LIMIT,
        windowMs: EMAIL_WINDOW_MS,
      });

      if (!emailLimit.allowed) {
        return rateLimitedResponse(
          'Too many inquiries were submitted using this email address. Please try again later.',
          emailLimit.retryAfterSeconds
        );
      }
    }

    // -------------------------------------------------
    // VALIDATE OPTIONAL ATTACHMENT
    // -------------------------------------------------

    const attachmentValue = formData.get('attachment');
    const attachmentFile =
      attachmentValue instanceof File && attachmentValue.size > 0
        ? attachmentValue
        : null;

    let fileBuffer: Buffer | null = null;

    if (attachmentFile) {
      if (attachmentFile.size > MAX_FILE_SIZE) {
        return NextResponse.json(
          { success: false, error: 'The attachment must not exceed 10 MB.' },
          { status: 400 }
        );
      }

      if (!allowedMimeTypes.includes(attachmentFile.type)) {
        return NextResponse.json(
          { success: false, error: 'Only PDF, JPG, and PNG files are accepted.' },
          { status: 400 }
        );
      }

      fileBuffer = Buffer.from(await attachmentFile.arrayBuffer());

      if (!hasValidFileSignature(attachmentFile.type, fileBuffer)) {
        return NextResponse.json(
          {
            success: false,
            error: 'The uploaded file is invalid or does not match its file type.',
          },
          { status: 400 }
        );
      }

      if (!isCloudinaryConfigured()) {
        return NextResponse.json(
          {
            success: false,
            error: 'Document storage is not configured yet. Please submit without an attachment for now.',
          },
          { status: 503 }
        );
      }
    }

    // -------------------------------------------------
    // CONNECT TO DATABASE
    // -------------------------------------------------

    await dbConnect();

    // -------------------------------------------------
    // GENERATE INQUIRY REFERENCE NUMBER
    // -------------------------------------------------

    const datePart = new Date()
      .toISOString()
      .slice(0, 10)
      .replaceAll('-', '');

    const referenceNumber =
      `PECE-${datePart}-${randomBytes(3).toString('hex').toUpperCase()}`;

    // -------------------------------------------------
    // UPLOAD CUSTOMER ATTACHMENT
    // -------------------------------------------------

    let attachmentData = undefined;

    if (attachmentFile && fileBuffer) {
      const uploaded = await uploadPrivateInquiryFile(
        fileBuffer,
        referenceNumber
      );

      attachmentData = {
        originalName: attachmentFile.name.slice(0, 180),
        mimeType: attachmentFile.type,
        size: attachmentFile.size,
        publicId: uploaded.publicId,
        resourceType: uploaded.resourceType,
        deliveryType: 'authenticated',
      };
    }

    // -------------------------------------------------
    // SAVE PRIVACY ACKNOWLEDGMENT AND MARKETING CHOICE
    // -------------------------------------------------

    const marketingConsent = validation.data.marketingConsent;

    const consentRecord = await PrivacyConsent.create({
      formType: 'inquiry',
      referenceNumber,
      privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
      privacyNoticeAcknowledgedAt: new Date(),
      marketingConsent,
      marketingConsentAt: marketingConsent ? new Date() : null,
      marketingConsentWithdrawnAt: null,
    });

    // -------------------------------------------------
    // SAVE INQUIRY TO MONGODB
    // If the inquiry fails, remove the consent record so the two collections
    // do not become inconsistent.
    // -------------------------------------------------

    let inquiry;

    try {
      inquiry = await Inquiry.create({
        referenceNumber,
        fullName: validation.data.fullName,
        companyName: validation.data.companyName,
        email: validation.data.email,
        contactNumber: validation.data.contactNumber,
        serviceRequired: validation.data.serviceRequired,
        projectLocation: validation.data.projectLocation,
        projectDescription: validation.data.projectDescription,
        preferredSchedule: validation.data.preferredSchedule,
        attachment: attachmentData,
        status: 'pending',
      });
    } catch (saveError) {
      try {
        await PrivacyConsent.deleteOne({ _id: consentRecord._id });
      } catch (cleanupError) {
        console.error('Privacy consent cleanup failed after inquiry save error:', cleanupError);
      }
      throw saveError;
    }

    console.log(`Inquiry saved successfully: ${inquiry.referenceNumber}`);
    console.log('Privacy consent saved successfully:', {
      referenceNumber: inquiry.referenceNumber,
      marketingConsent,
      privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
    });

    // -------------------------------------------------
    // AUTOMATIC INQUIRY ACKNOWLEDGMENT EMAIL
    // -------------------------------------------------

    let emailSent = false;

    try {
      const emailResult = await sendInquiryAcknowledgment({
        email: inquiry.email,
        customerName: inquiry.fullName,
        referenceNumber: inquiry.referenceNumber,
      });

      emailSent = true;
      console.log('Inquiry acknowledgment email sent:', {
        referenceNumber: inquiry.referenceNumber,
        emailId: emailResult.id,
      });
    } catch (emailError) {
      // Email failure must not invalidate a saved inquiry or consent record.
      console.error('Inquiry acknowledgment email failed:', {
        referenceNumber: inquiry.referenceNumber,
        error: emailError,
      });
    }

    // -------------------------------------------------
    // SUCCESS RESPONSE
    // -------------------------------------------------

    return NextResponse.json(
      {
        success: true,
        message: 'Your inquiry has been received successfully.',
        referenceNumber: inquiry.referenceNumber,
        emailSent,
        privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
        marketingConsentRecorded: marketingConsent,
      },
      {
        status: 201,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    );
  } catch (error) {
    console.error('Inquiry submission error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to process your inquiry. Please try again later.',
      },
      { status: 500, headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  }
}
