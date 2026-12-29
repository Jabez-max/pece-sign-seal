import { NextRequest, NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import { requireAdmin } from '@/lib/require-admin';
import AuditLog from '@/models/AuditLog';

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    await dbConnect();

    const params = request.nextUrl.searchParams;
    const pageValue = Number(params.get('page') || 1);
    const limitValue = Number(params.get('limit') || 25);
    const page = Number.isFinite(pageValue) ? Math.max(1, Math.floor(pageValue)) : 1;
    const limit = Number.isFinite(limitValue)
      ? Math.min(100, Math.max(1, Math.floor(limitValue)))
      : 25;

    const action = (params.get('action') || '').trim().slice(0, 80);
    const entityType = (params.get('entityType') || '').trim().slice(0, 80);
    const search = (params.get('search') || '').trim().slice(0, 100);

    const filter: Record<string, unknown> = {};

    if (action && action !== 'all') filter.action = action;
    if (entityType && entityType !== 'all') filter.entityType = entityType;

    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const expression = new RegExp(escaped, 'i');
      filter.$or = [
        { actorName: expression },
        { actorEmail: expression },
        { entityReference: expression },
        { entityId: expression },
        { summary: expression },
      ];
    }

    const [logs, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    return NextResponse.json(
      {
        success: true,
        logs: logs.map((log) => ({
          id: String(log._id),
          actorId: String(log.actorId),
          actorName: log.actorName,
          actorEmail: log.actorEmail,
          action: log.action,
          entityType: log.entityType,
          entityId: log.entityId,
          entityReference: log.entityReference,
          summary: log.summary,
          changes: Array.isArray(log.changes) ? log.changes : [],
          createdAt: log.createdAt,
        })),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.max(1, Math.ceil(total / limit)),
        },
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (error) {
    console.error('Audit log listing error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to load audit logs.' },
      { status: 500 }
    );
  }
}
