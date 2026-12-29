
import { NextRequest, NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import AdminSession from '@/models/AdminSession';

import {
  ADMIN_SESSION_COOKIE,
  verifyAdminToken,
} from '@/lib/admin-auth';

import { hashAdminSessionToken } from '@/lib/admin-session';

export async function POST(request: NextRequest) {
  try {
    const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;

    if (!token) {
      return NextResponse.json(
        { success: false, error: 'Not authenticated.' },
        { status: 401 }
      );
    }

    const session = await verifyAdminToken(token);

    if (!session?.id || !session?.email) {
      return NextResponse.json(
        { success: false, error: 'Invalid session.' },
        { status: 401 }
      );
    }

    await dbConnect();

    const admin = await User.findOne({
      _id: session.id,
      email: session.email,
      role: 'admin',
      isActive: true,
    }).select('_id');

    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Admin account is unavailable.' },
        { status: 401 }
      );
    }

    const now = new Date();

    const updatedSession = await AdminSession.findOneAndUpdate(
      {
        userId: admin._id,
        tokenHash: hashAdminSessionToken(token),
        revokedAt: null,
        expiresAt: { $gt: now },
      },
      {
        $set: {
          lastSeenAt: now,
        },
      },
      {
        returnDocument: 'after',
      }
    ).select('_id');

    if (!updatedSession) {
      return NextResponse.json(
        { success: false, error: 'Login session has expired.' },
        { status: 401 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Session updated.',
    });
  } catch (error) {
    console.error('Admin heartbeat error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to update session.',
      },
      { status: 500 }
    );
  }
}
