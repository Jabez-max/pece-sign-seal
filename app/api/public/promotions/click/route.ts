import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';

import dbConnect from '@/lib/mongodb';
import Promotion from '@/models/Promotion';


export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const id = typeof body?.id === 'string' ? body.id : '';

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return NextResponse.json(
        { success: false, error: 'Invalid promotion ID.' },
        { status: 400 }
      );
    }

    await dbConnect();

    const now = new Date();

    const updated = await Promotion.findOneAndUpdate(
      {
        _id: new mongoose.Types.ObjectId(id),
        status: 'active',
        startDate: { $lte: now },
        endDate: { $gte: now },
        promotionalLink: { $ne: '' },
      },
      {
        $inc: { clickCount: 1 },
      },
      { new: false }
    )
      .select('_id')
      .lean();

    return NextResponse.json(
      { success: Boolean(updated) },
      {
        status: updated ? 200 : 404,
        headers: { 'Cache-Control': 'no-store, max-age=0' },
      }
    );
  } catch (error) {
    console.error('Promotion click tracking error:', error);

    return NextResponse.json(
      { success: false },
      { status: 500 }
    );
  }
}
