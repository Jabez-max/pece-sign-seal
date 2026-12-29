
import { NextRequest, NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import {
  ADMIN_SESSION_COOKIE,
  verifyAdminToken,
} from '@/lib/admin-auth';

export async function GET(request: NextRequest) {
  try {
    const token = request.cookies.get(
      ADMIN_SESSION_COOKIE
    )?.value;

    if (!token) {
      return NextResponse.json(
        { authenticated: false },
        { status: 401 }
      );
    }

    const session = await verifyAdminToken(token);

    if (!session) {
      return NextResponse.json(
        { authenticated: false },
        { status: 401 }
      );
    }

    await dbConnect();

    const admin = await User.findOne({
      _id: session.id,
      email: session.email,
      role: 'admin',
      isActive: true,
    }).select('fullName email role');

    if (!admin) {
      return NextResponse.json(
        { authenticated: false },
        { status: 401 }
      );
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        fullName: admin.fullName,
        email: admin.email,
        role: admin.role,
      },
    });
  } catch (error) {
    console.error('Admin session check error:', error);

    return NextResponse.json(
      { authenticated: false },
      { status: 500 }
    );
  }
}
