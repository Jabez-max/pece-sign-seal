import { NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import FAQ from '@/models/FAQ';

export async function GET() {
  try {
    await dbConnect();
    const rows = await FAQ.find({ status: 'published' })
      .select('question answer category sortOrder')
      .sort({ sortOrder: 1, createdAt: 1 })
      .limit(200)
      .lean();

    const faqs = rows.map((item) => ({
      id: String(item._id),
      question: item.question,
      answer: item.answer,
      category: item.category || 'General',
      sortOrder: item.sortOrder ?? 0,
    }));

    return NextResponse.json(
      { success: true, faqs },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('Public FAQ loading error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to load FAQs.' },
      { status: 500 }
    );
  }
}
