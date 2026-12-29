import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import Inquiry from '@/models/Inquiry';
import { requireAdmin } from '@/lib/require-admin';

const INQUIRY_STATUSES = ['pending', 'reviewing', 'quoted', 'closed'] as const;

const updateInquirySchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid inquiry ID.'),
  status: z.enum(INQUIRY_STATUSES),
});

type InquiryForResponse = {
  _id: mongoose.Types.ObjectId | string;
  referenceNumber?: string;
  fullName?: string;
  companyName?: string;
  email?: string;
  contactNumber?: string;
  serviceRequired?: string;
  projectLocation?: string;
  projectDescription?: string;
  preferredSchedule?: string;
  status?: (typeof INQUIRY_STATUSES)[number];
  attachment?: {
    originalName?: string;
    mimeType?: string;
    size?: number;
  } | null;
  createdAt?: Date | string | null;
  updatedAt?: Date | string | null;
};

function toIsoString(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function serializeInquiry(value: unknown) {
  const inquiry = value as InquiryForResponse;

  return {
    id: String(inquiry._id),
    referenceNumber: inquiry.referenceNumber ?? '',
    fullName: inquiry.fullName ?? '',
    companyName: inquiry.companyName ?? '',
    email: inquiry.email ?? '',
    contactNumber: inquiry.contactNumber ?? '',
    serviceRequired: inquiry.serviceRequired ?? '',
    projectLocation: inquiry.projectLocation ?? '',
    projectDescription: inquiry.projectDescription ?? '',
    preferredSchedule: inquiry.preferredSchedule ?? '',
    status: inquiry.status ?? 'pending',
    // Do not expose Cloudinary publicId or other private storage metadata.
    attachment: inquiry.attachment
      ? {
          originalName: inquiry.attachment.originalName ?? 'Attachment',
          mimeType: inquiry.attachment.mimeType ?? 'application/octet-stream',
          size: Number(inquiry.attachment.size ?? 0),
        }
      : null,
    createdAt: toIsoString(inquiry.createdAt),
    updatedAt: toIsoString(inquiry.updatedAt),
  };
}

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { success: false, error },
    {
      status,
      headers: { 'Cache-Control': 'private, no-store, max-age=0' },
    }
  );
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// GET: list inquiries, apply filters/search, and return dashboard statistics.
export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) {
      return jsonError('Administrator access required.', 401);
    }

    await dbConnect();

    const params = request.nextUrl.searchParams;
    const requestedPage = Number.parseInt(params.get('page') ?? '1', 10);
    const requestedLimit = Number.parseInt(params.get('limit') ?? '10', 10);
    const page = Number.isFinite(requestedPage) ? Math.max(1, requestedPage) : 1;
    const limit = Number.isFinite(requestedLimit)
      ? Math.min(100, Math.max(1, requestedLimit))
      : 10;

    const status = (params.get('status') ?? 'all').toLowerCase();
    const search = (params.get('search') ?? '').trim().slice(0, 100);

    if (status !== 'all' && !INQUIRY_STATUSES.includes(status as (typeof INQUIRY_STATUSES)[number])) {
      return jsonError('Invalid inquiry status filter.', 400);
    }

    const filter: Record<string, any> = {};

    if (status !== 'all') {
      filter.status = status;
    }

    if (search) {
      const expression = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { referenceNumber: expression },
        { fullName: expression },
        { companyName: expression },
        { email: expression },
        { contactNumber: expression },
        { serviceRequired: expression },
        { projectLocation: expression },
      ];
    }

    const skip = (page - 1) * limit;

    const [rows, filteredTotal, totalCount, pending, reviewing, quoted, closed] = await Promise.all([
      Inquiry.find(filter)
        .select(
          '_id referenceNumber fullName companyName email contactNumber serviceRequired projectLocation projectDescription preferredSchedule status attachment.originalName attachment.mimeType attachment.size createdAt updatedAt'
        )
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Inquiry.countDocuments(filter),
      Inquiry.countDocuments({}),
      Inquiry.countDocuments({ status: 'pending' }),
      Inquiry.countDocuments({ status: 'reviewing' }),
      Inquiry.countDocuments({ status: 'quoted' }),
      Inquiry.countDocuments({ status: 'closed' }),
    ]);

    const inquiries = rows.map((row) => serializeInquiry(row));

    return NextResponse.json(
      {
        success: true,
        inquiries,
        stats: {
          total: totalCount,
          pending,
          reviewing,
          quoted,
          closed,
        },
        pagination: {
          page,
          limit,
          total: filteredTotal,
          totalPages: Math.ceil(filteredTotal / limit),
        },
      },
      {
        headers: { 'Cache-Control': 'private, no-store, max-age=0' },
      }
    );
  } catch (error) {
    console.error('Admin inquiry listing error:', error);
    return jsonError('Unable to load inquiries.', 500);
  }
}

// PATCH: update an inquiry's workflow status.
export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) {
      return jsonError('Administrator access required.', 401);
    }

    const body = await request.json();
    const validation = updateInquirySchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid inquiry update.',
          details: validation.error.flatten().fieldErrors,
        },
        {
          status: 400,
          headers: { 'Cache-Control': 'private, no-store, max-age=0' },
        }
      );
    }

    await dbConnect();

    if (!mongoose.isValidObjectId(validation.data.id)) {
      return jsonError('Invalid inquiry ID.', 400);
    }

    const updated = await Inquiry.findByIdAndUpdate(
      validation.data.id,
      { $set: { status: validation.data.status } },
      { new: true, runValidators: true }
    )
      .select(
        '_id referenceNumber fullName companyName email contactNumber serviceRequired projectLocation projectDescription preferredSchedule status attachment.originalName attachment.mimeType attachment.size createdAt updatedAt'
      )
      .lean();

    if (!updated) {
      return jsonError('Inquiry not found.', 404);
    }

    return NextResponse.json(
      {
        success: true,
        message: 'Inquiry status updated successfully.',
        inquiry: serializeInquiry(updated),
      },
      {
        headers: { 'Cache-Control': 'private, no-store, max-age=0' },
      }
    );
  } catch (error) {
    console.error('Admin inquiry update error:', error);
    return jsonError('Unable to update inquiry status.', 500);
  }
}
