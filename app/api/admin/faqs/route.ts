import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import { requireAdmin } from '@/lib/require-admin';
import FAQ from '@/models/FAQ';

const faqFieldsSchema = z.object({
  question: z.string().trim().min(8).max(240),
  answer: z.string().trim().min(8).max(5000),
  category: z.string().trim().min(2).max(60).default('General'),
  status: z.enum(['draft', 'published']).default('draft'),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

const updateSchema = faqFieldsSchema.partial().extend({
  id: z.string().regex(/^[a-f\d]{24}$/i),
}).refine(
  (data) => Object.keys(data).some((key) => key !== 'id'),
  { message: 'At least one FAQ field must be provided.' }
);

function toISOString(value: unknown): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function serializeFAQ(item: Record<string, unknown>) {
  return {
    id: String(item._id),
    question: item.question,
    answer: item.answer,
    category: item.category ?? 'General',
    status: item.status,
    sortOrder: item.sortOrder ?? 0,
    createdAt: toISOString(item.createdAt),
    updatedAt: toISOString(item.updatedAt),
  };
}

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    await dbConnect();
    const rows = await FAQ.find({})
      .sort({ sortOrder: 1, updatedAt: -1 })
      .limit(500)
      .lean();

    return NextResponse.json(
      { success: true, faqs: rows.map((item) => serializeFAQ(item as unknown as Record<string, unknown>)) },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('Admin FAQ listing error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to load FAQs.' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    const parsed = faqFieldsSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the FAQ information.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    await dbConnect();
    const created = await FAQ.create({
      ...parsed.data,
      createdBy: mongoose.isValidObjectId(admin.id)
        ? new mongoose.Types.ObjectId(admin.id)
        : undefined,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'FAQ created successfully.',
        faq: serializeFAQ(created.toObject() as unknown as Record<string, unknown>),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('FAQ creation error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to create FAQ.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the FAQ update.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { id, ...updates } = parsed.data;
    await dbConnect();
    const faq = await FAQ.findById(id);

    if (!faq) {
      return NextResponse.json(
        { success: false, error: 'FAQ not found.' },
        { status: 404 }
      );
    }

    Object.assign(faq, updates);
    await faq.save();

    return NextResponse.json({
      success: true,
      message: 'FAQ updated successfully.',
      faq: serializeFAQ(faq.toObject() as unknown as Record<string, unknown>),
    });
  } catch (error) {
    console.error('FAQ update error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to update FAQ.' },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    const id = request.nextUrl.searchParams.get('id');
    if (!id || !mongoose.isValidObjectId(id)) {
      return NextResponse.json(
        { success: false, error: 'A valid FAQ ID is required.' },
        { status: 400 }
      );
    }

    await dbConnect();
    const deleted = await FAQ.findByIdAndDelete(id);
    if (!deleted) {
      return NextResponse.json(
        { success: false, error: 'FAQ not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json({ success: true, message: 'FAQ deleted successfully.' });
  } catch (error) {
    console.error('FAQ deletion error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to delete FAQ.' },
      { status: 500 }
    );
  }
}
