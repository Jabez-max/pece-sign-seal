import mongoose from 'mongoose';

import AuditLog from '@/models/AuditLog';
import User from '@/models/User';

export type AuditChangeInput = {
  field: string;
  before?: unknown;
  after?: unknown;
};

export type WriteAuditLogInput = {
  actorId: string;
  action: string;
  entityType: string;
  entityId: string;
  entityReference?: string;
  summary: string;
  changes?: AuditChangeInput[];
};

// Avoid putting customer or credential information in the audit trail.
const SENSITIVE_FIELD_PATTERN =
  /(password|token|secret|authorization|email|phone|contact|address|proof|file|document|signature|bank|gcash|maya|notes|description|url)/i;

function safeAuditValue(value: unknown): unknown {
  if (value === undefined) return null;
  if (value === null) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.slice(0, 160);

  if (Array.isArray(value)) {
    return value.slice(0, 10).map((item) => safeAuditValue(item));
  }

  if (typeof value === 'object') {
    // Do not serialize whole Mongoose documents or arbitrary request objects.
    return '[complex value omitted]';
  }

  return String(value).slice(0, 160);
}

export function buildAuditChanges(
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  fields: string[]
): AuditChangeInput[] {
  const changes: AuditChangeInput[] = [];

  for (const field of fields) {
    if (SENSITIVE_FIELD_PATTERN.test(field)) continue;

    const previousValue = before[field];
    const nextValue = after[field];

    const previousSafe = safeAuditValue(previousValue);
    const nextSafe = safeAuditValue(nextValue);

    if (JSON.stringify(previousSafe) === JSON.stringify(nextSafe)) continue;

    changes.push({
      field,
      before: previousSafe,
      after: nextSafe,
    });
  }

  return changes;
}

/**
 * Writes one append-only audit event. Returns false on failure so the calling
 * route can report that the business action succeeded but its audit entry did not.
 */
export async function writeAuditLog(
  input: WriteAuditLogInput
): Promise<boolean> {
  try {
    if (!mongoose.isValidObjectId(input.actorId)) {
      throw new Error('A valid administrator ID is required for audit logging.');
    }

    const actor = await User.findById(input.actorId)
      .select('fullName email')
      .lean();

    const changes = (input.changes ?? [])
      .filter((change) => !SENSITIVE_FIELD_PATTERN.test(change.field))
      .slice(0, 30)
      .map((change) => ({
        field: change.field.slice(0, 80),
        before: safeAuditValue(change.before),
        after: safeAuditValue(change.after),
      }));

    await AuditLog.create({
      actorId: new mongoose.Types.ObjectId(input.actorId),
      actorName:
        typeof actor?.fullName === 'string' && actor.fullName.trim()
          ? actor.fullName.trim()
          : 'Administrator',
      actorEmail:
        typeof actor?.email === 'string' ? actor.email : '',
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId,
      entityReference: input.entityReference ?? '',
      summary: input.summary.slice(0, 500),
      changes,
    });

    return true;
  } catch (error) {
    console.error('Audit log write failed:', error);
    return false;
  }
}
