import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import Appointment, { APPOINTMENT_TYPES } from '@/models/Appointment';
import PrivacyConsent, { PRIVACY_NOTICE_VERSION } from '@/models/PrivacyConsent';
import { sendAppointmentRequestReceived } from '@/lib/email';
import {
  consumePublicRateLimit,
  getRequestClientAddress,
} from '@/lib/public-rate-limit';

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Public appointment spam protection.
const IP_LIMIT = 10;
const IP_WINDOW_MS = 15 * 60 * 1000;
const EMAIL_LIMIT = 3;
const EMAIL_WINDOW_MS = 60 * 60 * 1000;

const appointmentRequestSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  companyName: z.string().trim().max(160).optional().default(''),
  email: z.string().trim().email().max(254),
  contactNumber: z.string().trim().min(7).max(30),
  appointmentType: z.enum(APPOINTMENT_TYPES),
  subject: z.string().trim().min(4).max(160),
  description: z.string().trim().min(10).max(3000),
  projectLocation: z.string().trim().max(240).optional().default(''),
  preferredDate: z.string().regex(DATE_PATTERN),
  preferredTime: z.string().regex(TIME_PATTERN),
  website: z.string().max(200).optional().default(''),
  privacyNoticeAcknowledged: z.literal(true),
  marketingConsent: z.boolean().default(false),
});

function manilaDateString(date: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

function formatManilaDate(date: Date) {
  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

function parseManilaDate(value: string): Date | null {
  if (!DATE_PATTERN.test(value)) return null;

  const date = new Date(`${value}T12:00:00+08:00`);
  if (Number.isNaN(date.getTime())) return null;

  // Prevent invalid calendar dates (for example, February 31)
  // from being silently normalized by the JavaScript Date parser.
  return manilaDateString(date) === value ? date : null;
}

function makeReferenceNumber() {
  const date = manilaDateString(new Date()).replaceAll('-', '');
  return `APT-${date}-${randomBytes(3).toString('hex').toUpperCase()}`;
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

export async function POST(request: NextRequest) {
  try {
    // IP-based protection is applied before parsing the payload so malformed
    // requests and honeypot submissions also consume the IP allowance.
    const clientAddress = getRequestClientAddress(request);
    const ipLimit = await consumePublicRateLimit({
      scope: 'public-appointment-ip',
      identity: clientAddress,
      limit: IP_LIMIT,
      windowMs: IP_WINDOW_MS,
    });

    if (!ipLimit.allowed) {
      return rateLimitedResponse(
        'Too many appointment requests from this network. Please try again later.',
        ipLimit.retryAfterSeconds
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid request body.' },
        { status: 400, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const parsed = appointmentRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please review the form fields and try again.',
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const data = parsed.data;

    // Quietly accept automated submissions caught by the honeypot.
    // Do not save an appointment or send an email for these submissions.
    if (data.website.trim()) {
      return NextResponse.json(
        {
          success: true,
          referenceNumber: makeReferenceNumber(),
          message: 'Your appointment request has been received.',
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const todayInManila = manilaDateString(new Date());
    if (data.preferredDate < todayInManila) {
      return NextResponse.json(
        { success: false, error: 'Please choose today or a future date.' },
        { status: 400, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const requestedDate = parseManilaDate(data.preferredDate);
    if (!requestedDate) {
      return NextResponse.json(
        { success: false, error: 'The preferred date is invalid.' },
        { status: 400, headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    // Email-based protection counts well-formed, non-honeypot requests.
    // The helper hashes the email before storing the rate-limit bucket.
    const emailLimit = await consumePublicRateLimit({
      scope: 'public-appointment-email',
      identity: data.email.toLowerCase(),
      limit: EMAIL_LIMIT,
      windowMs: EMAIL_WINDOW_MS,
    });

    if (!emailLimit.allowed) {
      return rateLimitedResponse(
        'Too many appointment requests were submitted using this email address. Please try again later.',
        emailLimit.retryAfterSeconds
      );
    }

    await dbConnect();

    let referenceNumber = makeReferenceNumber();

    // Retry once in the extremely unlikely event of a reference collision.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const exists = await Appointment.exists({ referenceNumber });
      if (!exists) break;
      referenceNumber = makeReferenceNumber();
    }

    const appointment = await Appointment.create({
      referenceNumber,
      customerName: data.customerName,
      companyName: data.companyName,
      email: data.email,
      contactNumber: data.contactNumber,
      appointmentType: data.appointmentType,
      subject: data.subject,
      description: data.description,
      projectLocation: data.projectLocation,
      requestedDate,
      preferredTime: data.preferredTime,
      scheduledDate: null,
      scheduledTime: '',
      status: 'pending',
      source: 'public',
    });

    // Save the privacy notice and optional marketing choice. If this record
    // cannot be saved, remove the new appointment so no unlogged submission
    // is accepted.
    try {
      await PrivacyConsent.create({
        formType: 'appointment',
        referenceNumber: appointment.referenceNumber,
        privacyNoticeVersion: PRIVACY_NOTICE_VERSION,
        privacyNoticeAcknowledgedAt: new Date(),
        marketingConsent: data.marketingConsent,
        marketingConsentAt: data.marketingConsent ? new Date() : null,
        marketingConsentWithdrawnAt: null,
      });
    } catch (consentError) {
      await Appointment.deleteOne({ _id: appointment._id });
      throw consentError;
    }

    // Send acknowledgment only after the appointment and privacy record have been stored.
    // Email failure must not undo or hide the saved appointment request.
    let emailSent = false;
    let emailId: string | null = null;

    try {
      const emailResult = await sendAppointmentRequestReceived({
        email: appointment.email,
        customerName: appointment.customerName,
        referenceNumber: appointment.referenceNumber,
        appointmentType: appointment.appointmentType,
        subject: appointment.subject,
        projectLocation: appointment.projectLocation ?? '',
        requestedDate: formatManilaDate(appointment.requestedDate),
        preferredTime: appointment.preferredTime,
      });

      emailSent = true;
      emailId = emailResult.id;

      console.log('Appointment request acknowledgment email sent:', {
        referenceNumber: appointment.referenceNumber,
        emailId: emailResult.id,
      });
    } catch (emailError) {
      console.error('Appointment request acknowledgment email failed:', {
        referenceNumber: appointment.referenceNumber,
        error: emailError,
      });
    }

    return NextResponse.json(
      {
        success: true,
        referenceNumber: appointment.referenceNumber,
        message: emailSent
          ? 'Your appointment request has been received. An acknowledgment email has been sent.'
          : 'Your appointment request has been received and is pending confirmation. We could not send the acknowledgment email at this time.',
        emailSent,
        emailId,
      },
      {
        status: 201,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    );
  } catch (error) {
    console.error('Public appointment request error:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Unable to submit your appointment request right now.',
      },
      {
        status: 500,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    );
  }
}
