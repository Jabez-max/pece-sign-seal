import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import Partner from '@/models/Partner';

const clickSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i),
});

// Public click counter. Only active partners with an external link
// can receive a click increment. Counts are raw click events, not unique visitors.
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const validation = clickSchema.safeParse(body);

    if (!validation.success || !mongoose.isValidObjectId(validation.data?.id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid partner ID.' },
        { status: 400 }
      );
    }

    await dbConnect();

    const updated = await Partner.findOneAndUpdate(
      {
        _id: validation.data.id,
        status: 'active',
        $or: [
          { websiteUrl: { $exists: true, $ne: '' } },
          { facebookUrl: { $exists: true, $ne: '' } },
        ],
      },
      { $inc: { clickCount: 1 } },
      { new: true, projection: { _id: 1, clickCount: 1 } }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { success: false, error: 'Active partner link not found.' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { success: true, clickCount: updated.clickCount },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('Public partner click tracking error:', error);

    return NextResponse.json(
      { success: false, error: 'Unable to track partner click.' },
      { status: 500 }
    );
  }
}
