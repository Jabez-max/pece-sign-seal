
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import bcrypt from 'bcryptjs';

import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import AdminSession from '@/models/AdminSession';
import { requireAdmin } from '@/lib/require-admin';

// ===========================================
// ONLINE SESSION SETTINGS
// ===========================================

const ONLINE_TIMEOUT_SECONDS = 90;

// ===========================================
// VALIDATION
// ===========================================

const createAdminSchema = z.object({
  fullName: z.string().trim().min(2).max(120),

  email: z.string()
    .trim()
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),

  password: z.string()
    .min(8, 'Password must have at least 8 characters.')
    .max(12, 'Password must not exceed 12 characters.'),
});

const updateAdminSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i),

  fullName: z.string().trim().min(2).max(120).optional(),

  email: z.string()
    .trim()
    .email()
    .max(254)
    .transform((value) => value.toLowerCase())
    .optional(),

  password: z.string()
    .min(8, 'Password must have at least 8 characters.')
    .max(12, 'Password must not exceed 12 characters.')
    .optional(),
}).refine(
  (data) =>
    data.fullName !== undefined ||
    data.email !== undefined ||
    data.password !== undefined,
  {
    message: 'Provide at least one field to update.',
  }
);

// ===========================================
// SERIALIZE ADMIN
// Never return passwordHash.
// ===========================================

function serializeAdmin(user: Record<string, unknown>) {
  return {
    id: String(user._id),
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
    createdAt: user.createdAt ?? null,
    updatedAt: user.updatedAt ?? null,
  };
}

// ===========================================
// GET: LIST ADMIN ACCOUNTS + ONLINE STATUS
// ===========================================

export async function GET(request: NextRequest) {
  try {
    const currentAdmin = await requireAdmin(request);

    if (!currentAdmin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Administrator access required.',
        },
        { status: 401 }
      );
    }

    await dbConnect();

    const admins = await User.find({
      role: 'admin',
    })
      .select(
        '_id fullName email role isActive createdAt updatedAt'
      )
      .sort({ createdAt: 1 })
      .lean();

    const now = new Date();

    const onlineCutoff = new Date(
      now.getTime() - ONLINE_TIMEOUT_SECONDS * 1000
    );

    // Only enabled admin accounts can appear online.
    const activeAdminIds = admins
      .filter((admin) => admin.isActive === true)
      .map((admin) => admin._id);

    // Find sessions that have sent a recent heartbeat.
    const onlineSessions = activeAdminIds.length > 0
      ? await AdminSession.find({
          userId: { $in: activeAdminIds },
          revokedAt: null,
          expiresAt: { $gt: now },
          lastSeenAt: { $gt: onlineCutoff },
        })
          .select('userId lastSeenAt')
          .lean()
      : [];

    // Store the latest heartbeat per admin account.
    // Multiple browser sessions of one admin count as one account.
    const onlineStatus = new Map<string, Date>();

    for (const session of onlineSessions) {
      const userId = String(session.userId);
      const lastSeenAt = new Date(session.lastSeenAt);

      const existingLastSeen = onlineStatus.get(userId);

      if (
        !existingLastSeen ||
        lastSeenAt.getTime() > existingLastSeen.getTime()
      ) {
        onlineStatus.set(userId, lastSeenAt);
      }
    }

    const users = admins.map((admin) => {
      const id = String(admin._id);
      const lastSeenAt = onlineStatus.get(id) ?? null;

      return {
        ...serializeAdmin(
          admin as unknown as Record<string, unknown>
        ),
        isOnline: Boolean(lastSeenAt),
        lastSeenAt,
      };
    });

    // Account status remains separate from login status.
    const activeCount = admins.filter(
      (admin) => admin.isActive === true
    ).length;

    const inactiveCount = admins.length - activeCount;

    const onlineCount = users.filter(
      (admin) => admin.isOnline
    ).length;

    const offlineCount = users.length - onlineCount;

    return NextResponse.json(
      {
        success: true,
        currentAdminId: currentAdmin.id,

        users,

        stats: {
          total: admins.length,

          // Account enabled/disabled counts
          active: activeCount,
          inactive: inactiveCount,

          // Current login status counts
          online: onlineCount,
          offline: offlineCount,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Admin account listing error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load administrator accounts.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// POST: CREATE NEW ADMIN
// ===========================================

export async function POST(request: NextRequest) {
  try {
    const currentAdmin = await requireAdmin(request);

    if (!currentAdmin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Administrator access required.',
        },
        { status: 401 }
      );
    }

    const body = await request.json();
    const validation = createAdminSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the administrator information.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const { fullName, email, password } = validation.data;

    const existingUser = await User.findOne({ email })
      .select('_id')
      .lean();

    if (existingUser) {
      return NextResponse.json(
        {
          success: false,
          error: 'An account with this email already exists.',
        },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const newAdmin = await User.create({
      fullName,
      email,
      passwordHash,
      role: 'admin',
      isActive: true,
    });

    console.info(
      `New administrator account created by ${currentAdmin.id}: ${newAdmin._id}`
    );

    return NextResponse.json(
      {
        success: true,
        message: 'Administrator account created successfully.',
        user: serializeAdmin(
          newAdmin.toObject() as unknown as Record<string, unknown>
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Admin account creation error:', error);

    const mongoError = error as { code?: number };

    if (mongoError.code === 11000) {
      return NextResponse.json(
        {
          success: false,
          error: 'This email address is already registered.',
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to create administrator account.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// PATCH: UPDATE ADMIN ACCOUNT
// NAME, EMAIL, OR PASSWORD
// ===========================================

export async function PATCH(request: NextRequest) {
  try {
    const currentAdmin = await requireAdmin(request);

    if (!currentAdmin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Administrator access required.',
        },
        { status: 401 }
      );
    }

    const body = await request.json();
    const validation = updateAdminSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid administrator account update.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { id, fullName, email, password } = validation.data;

    await dbConnect();

    const admin = await User.findOne({
      _id: id,
      role: 'admin',
    });

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Administrator account not found.',
        },
        { status: 404 }
      );
    }

    const previousEmail = admin.email;

    // Check whether another account already uses this email.
    if (email && email !== admin.email) {
      const existingUser = await User.findOne({
        email,
        _id: { $ne: admin._id },
      })
        .select('_id')
        .lean();

      if (existingUser) {
        return NextResponse.json(
          {
            success: false,
            error: 'This email address is already registered.',
          },
          { status: 409 }
        );
      }

      admin.email = email;
    }

    if (fullName !== undefined) {
      admin.fullName = fullName;
    }

    if (password !== undefined) {
      admin.passwordHash = await bcrypt.hash(password, 12);
    }

    await admin.save();

    const emailChanged = admin.email !== previousEmail;

    // Revoke old sessions after an email change.
    // The account owner must sign in again using the new email.
    if (emailChanged) {
      await AdminSession.updateMany(
        {
          userId: admin._id,
          revokedAt: null,
        },
        {
          $set: {
            revokedAt: new Date(),
          },
        }
      );
    }

    const requiresLogin =
      emailChanged &&
      String(admin._id) === currentAdmin.id;

    return NextResponse.json({
      success: true,
      message: 'Administrator account updated successfully.',

      user: serializeAdmin(
        admin.toObject() as unknown as Record<string, unknown>
      ),

      requiresLogin,
    });
  } catch (error) {
    console.error('Admin account update error:', error);

    const mongoError = error as { code?: number };

    if (mongoError.code === 11000) {
      return NextResponse.json(
        {
          success: false,
          error: 'This email address is already registered.',
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to update administrator account.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// DELETE: PERMANENTLY DELETE ADMIN ACCOUNT
// ===========================================

export async function DELETE(request: NextRequest) {
  try {
    const currentAdmin = await requireAdmin(request);

    if (!currentAdmin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Administrator access required.',
        },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id || !/^[a-f\d]{24}$/i.test(id)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid administrator account ID.',
        },
        { status: 400 }
      );
    }

    // Prevent deleting the currently signed-in administrator.
    if (id === currentAdmin.id) {
      return NextResponse.json(
        {
          success: false,
          error: 'You cannot delete your own active account.',
        },
        { status: 403 }
      );
    }

    await dbConnect();

    const admin = await User.findOne({
      _id: id,
      role: 'admin',
    });

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Administrator account not found.',
        },
        { status: 404 }
      );
    }

    // Always retain at least one administrator account.
    const totalAdmins = await User.countDocuments({
      role: 'admin',
    });

    if (totalAdmins <= 1) {
      return NextResponse.json(
        {
          success: false,
          error: 'The last administrator account cannot be deleted.',
        },
        { status: 409 }
      );
    }

    await User.deleteOne({
      _id: admin._id,
      role: 'admin',
    });

    // Revoke all login sessions belonging to the deleted admin.
    await AdminSession.updateMany(
      {
        userId: admin._id,
        revokedAt: null,
      },
      {
        $set: {
          revokedAt: new Date(),
        },
      }
    );

    console.info(
      `Administrator ${id} deleted by ${currentAdmin.id}`
    );

    return NextResponse.json({
      success: true,
      message: 'Administrator account deleted successfully.',
      deletedId: id,
    });
  } catch (error) {
    console.error('Admin account deletion error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to delete administrator account.',
      },
      { status: 500 }
    );
  }
}
