import type { NextRequest } from 'next/server';

import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import AdminSession from '@/models/AdminSession';
import {
  ADMIN_SESSION_COOKIE,
  verifyAdminToken,
} from '@/lib/admin-auth';
import { hashAdminSessionToken } from '@/lib/admin-session';

export async function requireAdmin(request: NextRequest) {
  try {
    const token = request.cookies.get(ADMIN_SESSION_COOKIE)?.value;

    if (!token) return null;

    const tokenSession = await verifyAdminToken(token);
    if (!tokenSession) return null;

    await dbConnect();

    const now = new Date();
    const tokenHash = hashAdminSessionToken(token);

    // A valid JWT is not sufficient by itself: the corresponding database
    // session must still exist, be unrevoked, and remain within its expiry.
    const [sessionRecord, user] = await Promise.all([
      AdminSession.findOne({
        userId: tokenSession.id,
        email: tokenSession.email.toLowerCase(),
        tokenHash,
        revokedAt: null,
        expiresAt: { $gt: now },
      })
        .select('_id')
        .lean(),
      User.findOne({
        _id: tokenSession.id,
        email: tokenSession.email.toLowerCase(),
        role: 'admin',
        isActive: true,
      })
        .select('_id fullName email role isActive')
        .lean(),
    ]);

    if (!sessionRecord || !user || user.role !== 'admin' || user.isActive !== true) {
      return null;
    }

    return {
      id: String(user._id),
      fullName: user.fullName,
      email: user.email,
      role: 'admin' as const,
    };
  } catch (error) {
    console.error('Admin verification error:', error);
    return null;
  }
}
