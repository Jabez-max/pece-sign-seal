import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import Service from '@/models/Service';
import { requireAdmin } from '@/lib/require-admin';
import { deleteServiceMedia } from '@/lib/cloudinary-service';

const statuses = ['draft', 'published', 'archived'] as const;

const mediaSchema = z.object({
  url: z.string().url().max(2000).refine(
    (value) => value.startsWith('https://'),
    'Media must use a secure HTTPS URL.'
  ),
  publicId: z.string().trim().min(1).max(300),
  resourceType: z.enum(['image', 'video']),
  format: z.string().max(30).default(''),
  altText: z.string().trim().max(200).default(''),
}).nullable();

const serviceFieldsSchema = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().max(5000).default(''),
  scopeOfServices: z.array(
    z.string().trim().min(1).max(300)
  ).max(30).default([]),
  projectMatchKeywords: z.array(
    z.string().trim().min(1).max(100)
  ).max(30).default([]),
  media: mediaSchema.default(null),
  relatedDocumentations: z.array(
    z.string().trim().min(1).max(180)
  ).max(30).default([]),
  status: z.enum(statuses).default('draft'),
  sortOrder: z.number().int().min(0).max(100000).default(0),
});

const updateSchema = serviceFieldsSchema.partial().extend({
  id: z.string().regex(/^[a-f\d]{24}$/i),
});

function createSlug(title: string) {
  const base = title
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 90);

  return `${base || 'service'}-${randomBytes(3).toString('hex')}`;
}

function serializeService(service: Record<string, unknown>) {
  return {
    id: String(service._id),
    title: service.title,
    slug: service.slug,
    description: service.description ?? '',
    scopeOfServices: service.scopeOfServices ?? [],
    projectMatchKeywords: service.projectMatchKeywords ?? [],
    media: service.media ?? null,
    relatedDocumentations: service.relatedDocumentations ?? [],
    status: service.status,
    sortOrder: service.sortOrder ?? 0,
    publishedAt: service.publishedAt ?? null,
    createdAt: service.createdAt ?? null,
    updatedAt: service.updatedAt ?? null,
  };
}

function validatePublish(data: {
  status?: string;
  description?: string;
  media?: unknown;
}) {
  if (data.status !== 'published') return null;

  if (!data.media) {
    return 'Upload an image or video before publishing this service.';
  }

  if (!data.description || data.description.trim().length < 10) {
    return 'Add a service description with at least 10 characters before publishing.';
  }

  return null;
}

async function safelyDeleteMedia(
  publicId: string | undefined,
  resourceType: 'image' | 'video' | undefined
) {
  if (!publicId || !resourceType) return;

  try {
    const result = await deleteServiceMedia(publicId, resourceType);

    if (
      result.result !== 'ok' &&
      result.result !== 'not found'
    ) {
      console.error(
        `Cloudinary service media deletion not confirmed: ${publicId}`,
        result.result
      );
    }
  } catch (error) {
    console.error(
      `Unable to delete old service media ${publicId}:`,
      error
    );
  }
}

// ===========================================
// GET: LIST SERVICES AND STATISTICS
// ===========================================

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Administrator access required.',
        },
        { status: 401 }
      );
    }

    await dbConnect();

    const { searchParams } = new URL(request.url);
    const selectedStatus = searchParams.get('status') ?? 'all';

    const filter: Record<string, unknown> = {};

    if (selectedStatus !== 'all') {
      if (!statuses.includes(selectedStatus as typeof statuses[number])) {
        return NextResponse.json(
          {
            success: false,
            error: 'Invalid service status.',
          },
          { status: 400 }
        );
      }

      filter.status = selectedStatus;
    }

    const [services, total, draft, published, archived] =
      await Promise.all([
        Service.find(filter)
          .sort({ sortOrder: 1, createdAt: -1 })
          .lean(),

        Service.countDocuments({}),
        Service.countDocuments({ status: 'draft' }),
        Service.countDocuments({ status: 'published' }),
        Service.countDocuments({ status: 'archived' }),
      ]);

    return NextResponse.json(
      {
        success: true,
        services: services.map((item) =>
          serializeService(
            item as unknown as Record<string, unknown>
          )
        ),
        stats: {
          total,
          draft,
          published,
          archived,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Admin services listing error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load services.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// POST: CREATE SERVICE
// ===========================================

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Administrator access required.',
        },
        { status: 401 }
      );
    }

    const body = await request.json();
    const validation = serviceFieldsSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the service information.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    const publishError = validatePublish(data);

    if (publishError) {
      return NextResponse.json(
        { success: false, error: publishError },
        { status: 400 }
      );
    }

    await dbConnect();

    const service = await Service.create({
      ...data,
      slug: createSlug(data.title),
      createdBy: admin.id,
      publishedAt: data.status === 'published' ? new Date() : null,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Service created successfully.',
        service: serializeService(
          service.toObject() as unknown as Record<string, unknown>
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Service creation error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to create service.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// PATCH: UPDATE SERVICE
// ===========================================

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Administrator access required.',
        },
        { status: 401 }
      );
    }

    const body = await request.json();
    const validation = updateSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid service update.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { id, ...updates } = validation.data;

    await dbConnect();

    const service = await Service.findById(id);

    if (!service) {
      return NextResponse.json(
        {
          success: false,
          error: 'Service not found.',
        },
        { status: 404 }
      );
    }

    const nextStatus = updates.status ?? service.status;
    const nextDescription = updates.description ?? service.description;
    const nextMedia = updates.media !== undefined
      ? updates.media
      : service.media;

    const publishError = validatePublish({
      status: nextStatus,
      description: nextDescription,
      media: nextMedia,
    });

    if (publishError) {
      return NextResponse.json(
        { success: false, error: publishError },
        { status: 400 }
      );
    }

    const oldMedia = service.media
      ? {
          publicId: service.media.publicId,
          resourceType: service.media.resourceType,
        }
      : null;

    if (updates.title !== undefined) service.title = updates.title;
    if (updates.description !== undefined) {
      service.description = updates.description;
    }
    if (updates.scopeOfServices !== undefined) {
      service.scopeOfServices = updates.scopeOfServices;
    }
    if (updates.projectMatchKeywords !== undefined) {
      service.projectMatchKeywords = updates.projectMatchKeywords;
    }
    if (updates.media !== undefined) service.media = updates.media;
    if (updates.relatedDocumentations !== undefined) {
      service.relatedDocumentations = updates.relatedDocumentations;
    }
    if (updates.sortOrder !== undefined) {
      service.sortOrder = updates.sortOrder;
    }

    service.status = nextStatus;

    if (nextStatus === 'published' && !service.publishedAt) {
      service.publishedAt = new Date();
    }

    if (nextStatus !== 'published') {
      service.publishedAt = null;
    }

    await service.save();

    // Delete old media only after the database update succeeds.
    if (
      oldMedia &&
      oldMedia.publicId !== service.media?.publicId
    ) {
      await safelyDeleteMedia(
        oldMedia.publicId,
        oldMedia.resourceType
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Service updated successfully.',
      service: serializeService(
        service.toObject() as unknown as Record<string, unknown>
      ),
    });
  } catch (error) {
    console.error('Service update error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to update service.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// DELETE: DELETE SERVICE
// ===========================================

export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);

    if (!admin) {
      return NextResponse.json(
        {
          success: false,
          error: 'Administrator access required.',
        },
        { status: 401 }
      );
    }

    const id = new URL(request.url).searchParams.get('id');

    if (!id || !/^[a-f\d]{24}$/i.test(id)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid service ID.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const service = await Service.findById(id);

    if (!service) {
      return NextResponse.json(
        {
          success: false,
          error: 'Service not found.',
        },
        { status: 404 }
      );
    }

    const media = service.media
      ? {
          publicId: service.media.publicId,
          resourceType: service.media.resourceType,
        }
      : null;

    await Service.deleteOne({ _id: service._id });

    if (media) {
      await safelyDeleteMedia(
        media.publicId,
        media.resourceType
      );
    }

    return NextResponse.json({
      success: true,
      message: 'Service deleted successfully.',
      deletedId: id,
    });
  } catch (error) {
    console.error('Service deletion error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to delete service.',
      },
      { status: 500 }
    );
  }
}