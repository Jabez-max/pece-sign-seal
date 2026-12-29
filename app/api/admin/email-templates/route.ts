import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import { requireAdmin } from '@/lib/require-admin';
import EmailTemplate from '@/models/EmailTemplate';
import {
  EMAIL_TEMPLATE_DEFAULTS,
  EMAIL_TEMPLATE_KEYS,
} from '@/lib/email-template-defaults';

const updateSchema = z.object({
  key: z.enum(EMAIL_TEMPLATE_KEYS),
  subject: z.string().trim().min(3).max(180),
  body: z.string().trim().min(10).max(8000),
});

function unsupportedVariables(body: string, allowed: string[]) {
  const used = Array.from(body.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g))
    .map((match) => match[1]);
  return Array.from(new Set(used.filter((key) => !allowed.includes(key))));
}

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

    await EmailTemplate.bulkWrite(
      EMAIL_TEMPLATE_DEFAULTS.map((template) => ({
        updateOne: {
          filter: { key: template.key },
          update: { $setOnInsert: template },
          upsert: true,
        },
      }))
    );

    const templates = await EmailTemplate.find({})
      .sort({ label: 1 })
      .lean();

    return NextResponse.json({
      success: true,
      templates: templates.map((template) => ({
        id: String(template._id),
        key: template.key,
        label: template.label,
        description: template.description,
        subject: template.subject,
        body: template.body,
        allowedVariables: template.allowedVariables ?? [],
        updatedAt: template.updatedAt ?? null,
      })),
    });
  } catch (error) {
    console.error('Email template listing error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to load message templates.' },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        { success: false, error: 'Administrator access required.' },
        { status: 401 }
      );
    }

    const parsed = updateSchema.safeParse(await request.json());

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the subject and message body.',
          details: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const templateDefault = EMAIL_TEMPLATE_DEFAULTS.find(
      (template) => template.key === data.key
    );

    if (!templateDefault) {
      return NextResponse.json(
        { success: false, error: 'Unknown message template.' },
        { status: 400 }
      );
    }

    const invalidVariables = [
      ...unsupportedVariables(data.subject, templateDefault.allowedVariables),
      ...unsupportedVariables(data.body, templateDefault.allowedVariables),
    ];

    if (invalidVariables.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: `Unsupported placeholder(s): ${Array.from(new Set(invalidVariables)).join(', ')}`,
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const updated = await EmailTemplate.findOneAndUpdate(
      { key: data.key },
      {
        $set: {
          subject: data.subject,
          body: data.body,
        },
        $setOnInsert: {
          label: templateDefault.label,
          description: templateDefault.description,
          allowedVariables: templateDefault.allowedVariables,
        },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();

    return NextResponse.json({
      success: true,
      message: 'Message template saved successfully.',
      template: updated
        ? {
            id: String(updated._id),
            key: updated.key,
            label: updated.label,
            subject: updated.subject,
            body: updated.body,
            allowedVariables: updated.allowedVariables ?? [],
            updatedAt: updated.updatedAt ?? null,
          }
        : null,
    });
  } catch (error) {
    console.error('Email template update error:', error);
    return NextResponse.json(
      { success: false, error: 'Unable to save message template.' },
      { status: 500 }
    );
  }
}
