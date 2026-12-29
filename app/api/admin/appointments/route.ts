import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import { requireAdmin } from '@/lib/require-admin';
import Appointment, {
  APPOINTMENT_STATUSES,
  APPOINTMENT_TYPES,
} from '@/models/Appointment';
import {
  sendAppointmentConfirmation,
  sendAppointmentRescheduled,
} from '@/lib/email';
import { writeAuditLog, buildAuditChanges } from '@/lib/audit-log';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const createSchema = z.object({
  customerName: z.string().trim().min(2).max(120),
  companyName: z.string().trim().max(160).optional().default(''),
  email: z.string().trim().email().max(254),
  contactNumber: z.string().trim().min(7).max(30),
  appointmentType: z.enum(APPOINTMENT_TYPES),
  subject: z.string().trim().min(4).max(160),
  description: z.string().trim().min(10).max(3000),
  projectLocation: z.string().trim().max(240).optional().default(''),
  requestedDate: z.string().regex(DATE_PATTERN),
  preferredTime: z.string().regex(TIME_PATTERN),
  status: z.enum(APPOINTMENT_STATUSES).optional().default('confirmed'),
});

const updateSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i),
  status: z.enum(APPOINTMENT_STATUSES).optional(),
  scheduledDate: z.string().regex(DATE_PATTERN).nullable().optional(),
  scheduledTime: z.string().regex(TIME_PATTERN).optional(),
  adminNotes: z.string().max(3000).optional(),
  assignedTo: z.string().trim().max(120).optional(),
}).refine(
  (data) =>
    data.status !== undefined ||
    data.scheduledDate !== undefined ||
    data.scheduledTime !== undefined ||
    data.adminNotes !== undefined ||
    data.assignedTo !== undefined,
  { message: 'At least one appointment field must be updated.' }
);

function dateFromManilaDate(value: string) {
  return new Date(`${value}T12:00:00+08:00`);
}

function manilaDateString(value: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(value);
}

function isValidManilaDateString(value: string) {
  if (!DATE_PATTERN.test(value)) return false;
  const date = dateFromManilaDate(value);
  return !Number.isNaN(date.getTime()) && manilaDateString(date) === value;
}

function formatManilaDate(value: Date | string | null | undefined) {
  if (!value) return 'Not specified';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not specified';

  return new Intl.DateTimeFormat('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

function makeReferenceNumber() {
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date()).replaceAll('-', '');
  return `APT-${date}-${randomBytes(3).toString('hex').toUpperCase()}`;
}

function getMonthRange(month: string) {
  if (!/^\d{4}-\d{2}$/.test(month)) return null;
  const [year, monthNumber] = month.split('-').map(Number);
  if (monthNumber < 1 || monthNumber > 12) return null;
  const from = new Date(`${month}-01T00:00:00+08:00`);
  const to = new Date(Date.UTC(year, monthNumber, 1, -8, 0, 0));
  return { from, to };
}

function appointmentEmailDetails(appointment: {
  email: string;
  customerName: string;
  referenceNumber: string;
  appointmentType: string;
  subject: string;
  projectLocation?: string | null;
  scheduledDate?: Date | string | null;
  scheduledTime?: string | null;
  adminNotes?: string | null;
}) {
  return {
    email: appointment.email,
    customerName: appointment.customerName,
    referenceNumber: appointment.referenceNumber,
    appointmentType: appointment.appointmentType,
    subject: appointment.subject,
    projectLocation: appointment.projectLocation ?? '',
    scheduledDate: formatManilaDate(appointment.scheduledDate),
    scheduledTime: appointment.scheduledTime ?? '',
    adminNotes: appointment.adminNotes ?? '',
  };
}

// =====================================================
// GET: LIST APPOINTMENTS AND STATISTICS
// =====================================================

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized.' },
        { status: 401 }
      );
    }

    await dbConnect();

    const params = request.nextUrl.searchParams;
    const pageValue = Number(params.get('page') || 1);
    const limitValue = Number(params.get('limit') || 100);
    const page = Number.isFinite(pageValue) ? Math.max(1, Math.floor(pageValue)) : 1;
    const limit = Number.isFinite(limitValue)
      ? Math.min(100, Math.max(1, Math.floor(limitValue)))
      : 100;
    const status = params.get('status') || '';
    const search = (params.get('search') || '').trim().slice(0, 100);
    const month = params.get('month') || '';

    type AppointmentQueryFilter = Record<string, unknown>;
    const filter: AppointmentQueryFilter = {};

    if (APPOINTMENT_STATUSES.includes(status as (typeof APPOINTMENT_STATUSES)[number])) {
      filter.status = status as (typeof APPOINTMENT_STATUSES)[number];
    }

    const conditions: AppointmentQueryFilter[] = [];

    if (search) {
      const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(safeSearch, 'i');
      conditions.push({
        $or: [
          { referenceNumber: regex },
          { customerName: regex },
          { email: regex },
          { subject: regex },
          { contactNumber: regex },
        ],
      });
    }

    if (month) {
      const range = getMonthRange(month);
      if (!range) {
        return NextResponse.json(
          { success: false, error: 'Invalid month filter.' },
          { status: 400 }
        );
      }
      conditions.push({
        $or: [
          { scheduledDate: { $gte: range.from, $lt: range.to } },
          {
            $and: [
              { $or: [{ scheduledDate: null }, { scheduledDate: { $exists: false } }] },
              { requestedDate: { $gte: range.from, $lt: range.to } },
            ],
          },
        ],
      });
    }

    if (conditions.length > 0) {
      filter.$and = conditions;
    }

    const [
      appointments,
      total,
      pending,
      confirmed,
      rescheduled,
      completed,
      cancelled,
    ] = await Promise.all([
      Appointment.find(filter)
        .sort({ scheduledDate: 1, requestedDate: 1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Appointment.countDocuments(filter),
      Appointment.countDocuments({ status: 'pending' }),
      Appointment.countDocuments({ status: 'confirmed' }),
      Appointment.countDocuments({ status: 'rescheduled' }),
      Appointment.countDocuments({ status: 'completed' }),
      Appointment.countDocuments({ status: 'cancelled' }),
    ]);

    return NextResponse.json(
      {
        success: true,
        appointments,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
        stats: {
          total: pending + confirmed + rescheduled + completed + cancelled,
          pending,
          confirmed,
          rescheduled,
          completed,
          cancelled,
        },
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('Admin appointments GET error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to load appointments.' },
      { status: 500 }
    );
  }
}

// =====================================================
// POST: ADMIN CREATES AN APPOINTMENT ON BEHALF OF CLIENT
// =====================================================

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized.' },
        { status: 401 }
      );
    }

    const parsed = createSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please review the appointment details.',
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    if (!isValidManilaDateString(data.requestedDate)) {
      return NextResponse.json(
        { success: false, error: 'Invalid appointment date.' },
        { status: 400 }
      );
    }

    await dbConnect();

    const requestedDate = dateFromManilaDate(data.requestedDate);
    const isScheduled = data.status === 'confirmed' || data.status === 'rescheduled';

    const appointment = await Appointment.create({
      ...data,
      referenceNumber: makeReferenceNumber(),
      requestedDate,
      scheduledDate: isScheduled ? requestedDate : null,
      scheduledTime: isScheduled ? data.preferredTime : '',
      source: 'admin',
      createdBy: admin.id,
      updatedBy: admin.id,
    });

    const auditLogSaved = await writeAuditLog({
      actorId: admin.id,
      action: 'created',
      entityType: 'appointment',
      entityId: String(appointment._id),
      entityReference: appointment.referenceNumber,
      summary: `Created appointment ${appointment.referenceNumber}.`,
    });

    let appointmentEmailSent: boolean | null = null;
    let appointmentEmailId: string | null = null;
    let appointmentEmailType: 'confirmation' | null = null;

    // Admin-created bookings are made on behalf of a customer.
    // Send a confirmation only when the new appointment has a confirmed schedule.
    if (isScheduled) {
      try {
        const emailResult = await sendAppointmentConfirmation({
          ...appointmentEmailDetails(appointment),
        });
        appointmentEmailSent = true;
        appointmentEmailId = emailResult.id;
        appointmentEmailType = 'confirmation';
        console.log('Admin-created appointment confirmation email sent:', {
          referenceNumber: appointment.referenceNumber,
          emailId: emailResult.id,
        });
      } catch (emailError) {
        appointmentEmailSent = false;
        console.error('Admin-created appointment confirmation email failed:', {
          referenceNumber: appointment.referenceNumber,
          error: emailError,
        });
      }
    }

    return NextResponse.json(
      {
        success: true,
        message: appointmentEmailSent === true
          ? 'Appointment created and confirmation email sent to the customer.'
          : appointmentEmailSent === false
            ? 'Appointment created, but the confirmation email could not be sent.'
            : 'Appointment created successfully.',
        appointment,
        appointmentEmailSent,
        appointmentEmailId,
        appointmentEmailType,
        auditLogSaved,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Admin appointments POST error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to create appointment.' },
      { status: 500 }
    );
  }
}

// =====================================================
// PATCH: UPDATE STATUS OR APPOINTMENT DETAILS
// =====================================================

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized.' },
        { status: 401 }
      );
    }

    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid appointment update.',
          issues: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { id, ...data } = parsed.data;
    if (data.scheduledDate && !isValidManilaDateString(data.scheduledDate)) {
      return NextResponse.json(
        { success: false, error: 'Invalid scheduled date.' },
        { status: 400 }
      );
    }

    await dbConnect();

    const existing = await Appointment.findById(new mongoose.Types.ObjectId(id)).lean();
    if (!existing) {
      return NextResponse.json(
        { success: false, error: 'Appointment not found.' },
        { status: 404 }
      );
    }

    const previousAuditState = existing as unknown as Record<string, unknown>;
    const previousStatus = existing.status;
    const nextStatus = data.status ?? existing.status;
    const nextScheduledDate = data.scheduledDate !== undefined
      ? (data.scheduledDate ? dateFromManilaDate(data.scheduledDate) : null)
      : existing.scheduledDate;
    const nextScheduledTime = data.scheduledTime !== undefined
      ? data.scheduledTime
      : (existing.scheduledTime ?? '');

    const isNextScheduleActive = nextStatus === 'confirmed' || nextStatus === 'rescheduled';
    if (isNextScheduleActive && (!nextScheduledDate || !nextScheduledTime)) {
      return NextResponse.json(
        {
          success: false,
          error: 'A scheduled date and time are required before confirming an appointment.',
        },
        { status: 400 }
      );
    }

    const previousDateKey = existing.scheduledDate
      ? manilaDateString(new Date(existing.scheduledDate))
      : '';
    const nextDateKey = nextScheduledDate
      ? manilaDateString(new Date(nextScheduledDate))
      : '';
    const scheduleChanged =
      previousDateKey !== nextDateKey ||
      (existing.scheduledTime ?? '') !== nextScheduledTime;

    const updates: Record<string, unknown> = { updatedBy: admin.id };
    if (data.status !== undefined) updates.status = data.status;
    if (data.scheduledDate !== undefined) updates.scheduledDate = nextScheduledDate;
    if (data.scheduledTime !== undefined) updates.scheduledTime = data.scheduledTime;
    if (data.adminNotes !== undefined) updates.adminNotes = data.adminNotes;
    if (data.assignedTo !== undefined) updates.assignedTo = data.assignedTo;

    const appointment = await Appointment.findByIdAndUpdate(
      new mongoose.Types.ObjectId(id),
      { $set: updates },
      { new: true, runValidators: true }
    ).lean();

    if (!appointment) {
      return NextResponse.json(
        { success: false, error: 'Appointment not found.' },
        { status: 404 }
      );
    }

    const auditLogSaved = await writeAuditLog({
      actorId: admin.id,
      action: 'updated',
      entityType: 'appointment',
      entityId: String(appointment._id),
      entityReference: appointment.referenceNumber,
      summary: `Updated appointment ${appointment.referenceNumber}.`,
      changes: buildAuditChanges(
        previousAuditState,
        appointment as unknown as Record<string, unknown>,
        ['status', 'scheduledDate', 'scheduledTime', 'adminNotes', 'assignedTo']
      ),
    });

    let appointmentEmailSent: boolean | null = null;
    let appointmentEmailId: string | null = null;
    let appointmentEmailType: 'confirmation' | 'rescheduled' | null = null;

    const previousStatusWasScheduled =
      previousStatus === 'confirmed' || previousStatus === 'rescheduled';
    const hadPreviousSchedule = Boolean(existing.scheduledDate && existing.scheduledTime);
    const firstConfirmation =
      isNextScheduleActive &&
      (!previousStatusWasScheduled || !hadPreviousSchedule);
    const isReschedule =
      isNextScheduleActive &&
      previousStatusWasScheduled &&
      hadPreviousSchedule &&
      scheduleChanged;

    try {
      if (firstConfirmation) {
        const emailResult = await sendAppointmentConfirmation({
          ...appointmentEmailDetails(appointment),
        });
        appointmentEmailSent = true;
        appointmentEmailId = emailResult.id;
        appointmentEmailType = 'confirmation';
        console.log('Appointment confirmation email sent:', {
          referenceNumber: appointment.referenceNumber,
          emailId: emailResult.id,
        });
      } else if (isReschedule) {
        const emailResult = await sendAppointmentRescheduled({
          email: appointment.email,
          customerName: appointment.customerName,
          referenceNumber: appointment.referenceNumber,
          appointmentType: appointment.appointmentType,
          subject: appointment.subject,
          projectLocation: appointment.projectLocation ?? '',
          previousScheduledDate: formatManilaDate(existing.scheduledDate),
          previousScheduledTime: existing.scheduledTime ?? '',
          scheduledDate: formatManilaDate(appointment.scheduledDate),
          scheduledTime: appointment.scheduledTime ?? '',
          adminNotes: appointment.adminNotes ?? '',
        });
        appointmentEmailSent = true;
        appointmentEmailId = emailResult.id;
        appointmentEmailType = 'rescheduled';
        console.log('Appointment rescheduled email sent:', {
          referenceNumber: appointment.referenceNumber,
          emailId: emailResult.id,
        });
      }
    } catch (emailError) {
      appointmentEmailSent = false;
      console.error('Appointment status email failed:', {
        referenceNumber: appointment.referenceNumber,
        emailType: firstConfirmation ? 'confirmation' : 'rescheduled',
        error: emailError,
      });
    }

    return NextResponse.json({
      success: true,
      message: appointmentEmailSent === true
        ? appointmentEmailType === 'confirmation'
          ? 'Appointment confirmed and confirmation email sent to the customer.'
          : 'Appointment rescheduled and notification email sent to the customer.'
        : appointmentEmailSent === false
          ? 'Appointment updated, but the customer email could not be sent.'
          : 'Appointment updated successfully.',
      appointment,
      appointmentEmailSent,
      appointmentEmailId,
      appointmentEmailType,
      auditLogSaved,
    });
  } catch (error) {
    console.error('Admin appointments PATCH error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to update appointment.' },
      { status: 500 }
    );
  }
}

// =====================================================
// DELETE: REMOVE APPOINTMENT
// =====================================================

export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized.' },
        { status: 401 }
      );
    }

    const id = request.nextUrl.searchParams.get('id') || '';
    if (!/^[a-f\d]{24}$/i.test(id)) {
      return NextResponse.json(
        { success: false, error: 'Valid appointment ID is required.' },
        { status: 400 }
      );
    }

    await dbConnect();
    const deleted = await Appointment.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'Appointment not found.' },
        { status: 404 }
      );
    }

    const auditLogSaved = await writeAuditLog({
      actorId: admin.id,
      action: 'deleted',
      entityType: 'appointment',
      entityId: String(deleted._id),
      entityReference: deleted.referenceNumber,
      summary: `Deleted appointment ${deleted.referenceNumber}.`,
    });

    return NextResponse.json({
      success: true,
      message: 'Appointment deleted.',
      auditLogSaved,
    });
  } catch (error) {
    console.error('Admin appointments DELETE error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to delete appointment.' },
      { status: 500 }
    );
  }
}
