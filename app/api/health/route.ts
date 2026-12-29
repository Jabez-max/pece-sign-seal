
import { NextResponse } from 'next/server';
import mongoose from 'mongoose';
import dbConnect from '@/lib/mongodb';

export async function GET() {
  try {
    await dbConnect();

    const databaseName =
      mongoose.connection.db?.databaseName ?? null;

    return NextResponse.json({
      success: true,
      message: 'MongoDB connected successfully!',
      database: databaseName,
    });
  } catch (error) {
    console.error('MongoDB connection error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'MongoDB connection failed.',
      },
      { status: 500 }
    );
  }
}
