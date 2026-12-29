import { NextRequest, NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import AdminSession from '@/models/AdminSession';

import {
  ADMIN_SESSION_COOKIE,
  createAdminToken,
} from '@/lib/admin-auth';
import { hashAdminSessionToken } from '@/lib/admin-session';
import {
  checkAndConsumeAdminLoginAttempt,
  clearAdminLoginAttempts,
} from '@/lib/admin-login-rate-limit';

const SESSION_DURATION_SECONDS = 8 * 60 * 60;

const loginSchema = z.object({
  email: z.string().trim().email().max(160),
  password: z.string().min(1).max(200),
});

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    const validation = loginSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please enter a valid email and password.',
        },
        { status: 400 }
      );
    }

    const email = validation.data.email.toLowerCase();
    const { password } = validation.data;

    await dbConnect();

    const rateLimit = await checkAndConsumeAdminLoginAttempt(request, email);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          success: false,
          error: 'Too many login attempts. Please try again later.',
        },
        {
          status: 429,
          headers: {
            'Retry-After': String(rateLimit.retryAfterSeconds),
            'Cache-Control': 'no-store',
          },
        }
      );
    }

    const admin = await User.findOne({
      email,
      role: 'admin',
      isActive: true,
    }).select('+passwordHash');

    if (!admin || !(await bcrypt.compare(password, admin.passwordHash))) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid email or password.',
        },
        { status: 401 }
      );
    }

    const token = await createAdminToken({
      id: admin._id.toString(),
      email: admin.email,
    });

    const now = new Date();
    const expiresAt = new Date(
      now.getTime() + SESSION_DURATION_SECONDS * 1000
    );

    // Persist only a SHA-256 hash of the JWT. The raw token stays in the
    // HttpOnly cookie and is never stored in the database.
    await AdminSession.create({
      userId: admin._id,
      email: admin.email,
      tokenHash: hashAdminSessionToken(token),
      lastSeenAt: now,
      expiresAt,
      revokedAt: null,
    });

    // Clear failed-attempt counters after successful authentication.
    await clearAdminLoginAttempts(request, email);

    const response = NextResponse.json(
      {
        success: true,
        message: 'Login successful.',
        user: {
          fullName: admin.fullName,
          email: admin.email,
          role: admin.role,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );

    response.cookies.set(ADMIN_SESSION_COOKIE, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_DURATION_SECONDS,
      expires: expiresAt,
    });

    return response;
  } catch (error) {
    console.error('Admin login error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to process login. Please try again.',
      },
      {
        status: 500,
        headers: {
          'Cache-Control': 'no-store',
        },
      }
    );
  }
}
