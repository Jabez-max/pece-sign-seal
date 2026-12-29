import { NextRequest, NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import AdminSession from '@/models/AdminSession';

import { ADMIN_SESSION_COOKIE } from '@/lib/admin-auth';
import { hashAdminSessionToken } from '@/lib/admin-session';

export async function POST(request: NextRequest) {
  const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;
  let revocationFailed = false;

  try {
    if (token) {
      await dbConnect();

      await AdminSession.updateOne(
        {
          tokenHash: hashAdminSessionToken(token),
          revokedAt: null,
        },
        {
          $set: {
            revokedAt: new Date(),
          },
        }
      );
    }
  } catch (error) {
    revocationFailed = true;
    console.error('Admin logout session revocation error:', error);
  }

  // Always clear the browser cookie. If the database operation failed,
  // return 503 so the client does not mistake server-side revocation for success.
  const response = NextResponse.json(
    {
      success: !revocationFailed,
      message: revocationFailed
        ? 'Your browser session was cleared, but server-side session revocation could not be confirmed. Please retry when the connection is restored.'
        : 'Logged out successfully.',
    },
    {
      status: revocationFailed ? 503 : 200,
      headers: {
        'Cache-Control': 'no-store, max-age=0',
      },
    }
  );

  response.cookies.set(ADMIN_SESSION_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
    expires: new Date(0),
  });

  return response;
}
