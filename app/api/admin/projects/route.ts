
import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import Project from '@/models/Project';
import { requireAdmin } from '@/lib/require-admin';
import { cleanupUnusedProjectImages } from '@/lib/project-image-cleanup';

const projectStatuses = ['draft', 'published', 'archived'] as const;

// ===========================================
// IMAGE VALIDATION
// ===========================================

const imageSchema = z.object({
  url: z.string().url().max(2000).refine(
    (value) => value.startsWith('https://'),
    'Project images must use secure HTTPS URLs.'
  ),
  publicId: z.string().max(300).optional().default(''),
  altText: z.string().trim().max(200).default(''),
  caption: z.string().trim().max(300).default(''),
});

// ===========================================
// PROJECT VALIDATION
// ===========================================

const projectFieldsSchema = z.object({
  title: z.string().trim().min(3).max(160),
  category: z.string().trim().min(2).max(100),
  summary: z.string().trim().min(10).max(300),
  description: z.string().trim().min(10).max(5000),
  scopeOfWork: z.string().trim().max(4000).default(''),
  clientName: z.string().trim().max(160).default(''),
  publicClientName: z.string().trim().max(160).default(''),
  clientNameApproved: z.boolean().default(false),
  projectLocation: z.string().trim().max(200).default(''),
  publicLocation: z.string().trim().max(200).default(''),
  completionDate: z.union([
    z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    z.literal(''),
    z.null(),
  ]).optional().default(null),
  coverImage: imageSchema.nullable().optional(),
  gallery: z.array(imageSchema).max(30).default([]),
  tags: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  isFeatured: z.boolean().default(false),
  approvedForPublicDisplay: z.boolean().default(false),
  status: z.enum(projectStatuses).default('draft'),
  sortOrder: z.number().int().min(0).max(100000).default(0),
});

const createProjectSchema = projectFieldsSchema;

const updateProjectSchema = projectFieldsSchema.partial().extend({
  id: z.string().regex(/^[a-f\d]{24}$/i),
});

// ===========================================
// IMAGE REFERENCE HELPERS
// ===========================================

interface ProjectImageReference {
  publicId?: string;
}

interface ProjectImageContainer {
  coverImage?: ProjectImageReference | null;
  gallery?: ProjectImageReference[] | null;
}

function collectProjectImagePublicIds(
  project: unknown
): string[] {
  if (!project || typeof project !== 'object') {
    return [];
  }

  const data = project as ProjectImageContainer;

  const publicIds: string[] = [];

  const coverPublicId = data.coverImage?.publicId?.trim();

  if (coverPublicId) {
    publicIds.push(coverPublicId);
  }

  if (Array.isArray(data.gallery)) {
    for (const image of data.gallery) {
      const publicId = image?.publicId?.trim();

      if (publicId) {
        publicIds.push(publicId);
      }
    }
  }

  return [...new Set(publicIds)];
}

// ===========================================
// SAFE CLOUDINARY CLEANUP
// ===========================================

async function safelyCleanupProjectImages(
  publicIds: string[]
) {
  const uniqueIds = [
    ...new Set(
      publicIds.map((id) => id.trim()).filter(Boolean)
    ),
  ];

  if (uniqueIds.length === 0) {
    return {
      deleted: [],
      skipped: [],
      failed: [],
    };
  }

  try {
    return await cleanupUnusedProjectImages(uniqueIds);
  } catch (error) {
    console.error(
      'Unexpected project image cleanup error:',
      error
    );

    return {
      deleted: [],
      skipped: [],
      failed: uniqueIds,
    };
  }
}

// ===========================================
// SERIALIZE PROJECT
// ===========================================

function serializeProject(project: Record<string, unknown>) {
  return {
    id: String(project._id),
    projectNumber: project.projectNumber,
    title: project.title,
    category: project.category,
    summary: project.summary,
    description: project.description,
    scopeOfWork: project.scopeOfWork ?? '',
    clientName: project.clientName ?? '',
    publicClientName: project.publicClientName ?? '',
    clientNameApproved: project.clientNameApproved ?? false,
    projectLocation: project.projectLocation ?? '',
    publicLocation: project.publicLocation ?? '',
    completionDate: project.completionDate
      ? new Date(
          project.completionDate as string
        ).toISOString().slice(0, 10)
      : null,
    coverImage: project.coverImage ?? null,
    gallery: project.gallery ?? [],
    tags: project.tags ?? [],
    isFeatured: project.isFeatured ?? false,
    approvedForPublicDisplay:
      project.approvedForPublicDisplay ?? false,
    status: project.status,
    sortOrder: project.sortOrder ?? 0,
    publishedAt: project.publishedAt ?? null,
    createdAt: project.createdAt ?? null,
    updatedAt: project.updatedAt ?? null,
  };
}

// ===========================================
// UTILITIES
// ===========================================

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function parseCompletionDate(
  value: string | null | undefined
) {
  if (!value) return null;

  const date = new Date(`${value}T12:00:00.000Z`);

  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
  ) {
    throw new Error('Invalid project completion date.');
  }

  return date;
}

// ===========================================
// GET: LIST PROJECTS AND STATISTICS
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

    const pageValue = Number.parseInt(
      searchParams.get('page') ?? '1',
      10
    );

    const limitValue = Number.parseInt(
      searchParams.get('limit') ?? '10',
      10
    );

    const page = Number.isFinite(pageValue)
      ? Math.max(1, pageValue)
      : 1;

    const limit = Number.isFinite(limitValue)
      ? Math.min(50, Math.max(1, limitValue))
      : 10;

    const search = (searchParams.get('search') ?? '')
      .trim()
      .slice(0, 100);

    const rawStatus = searchParams.get('status') ?? 'all';

    const filter: Record<string, unknown> = {};

    if (rawStatus !== 'all') {
      if (
        !projectStatuses.includes(
          rawStatus as typeof projectStatuses[number]
        )
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'Invalid project status.',
          },
          { status: 400 }
        );
      }

      filter.status = rawStatus;
    }

    if (search) {
      const expression = new RegExp(
        escapeRegex(search),
        'i'
      );

      filter.$or = [
        { projectNumber: expression },
        { title: expression },
        { category: expression },
        { summary: expression },
        { projectLocation: expression },
      ];
    }

    const skip = (page - 1) * limit;

    const [
      rows,
      total,
      draft,
      published,
      archived,
      approved,
    ] = await Promise.all([
      Project.find(filter)
        .sort({ sortOrder: 1, createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      Project.countDocuments({}),
      Project.countDocuments({ status: 'draft' }),
      Project.countDocuments({ status: 'published' }),
      Project.countDocuments({ status: 'archived' }),
      Project.countDocuments({
        approvedForPublicDisplay: true,
        status: 'published',
      }),
    ]);

    return NextResponse.json({
      success: true,

      projects: rows.map((row) =>
        serializeProject(
          row as unknown as Record<string, unknown>
        )
      ),

      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },

      stats: {
        total,
        draft,
        published,
        archived,
        approved,
      },
    });
  } catch (error) {
    console.error('Projects listing error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load projects.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// POST: CREATE PROJECT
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

    const validation = createProjectSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Please check the project information.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const data = validation.data;

    if (
      data.status === 'published' &&
      !data.approvedForPublicDisplay
    ) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Approve the project for public display before publishing.',
        },
        { status: 400 }
      );
    }

    if (
      data.clientNameApproved &&
      !data.publicClientName.trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          error: 'Provide the approved public client name.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const completionDate = parseCompletionDate(
      data.completionDate
    );

    const datePart = new Date()
      .toISOString()
      .slice(0, 10)
      .replaceAll('-', '');

    const projectNumber =
      `PECE-P-${datePart}-${randomBytes(3).toString('hex').toUpperCase()}`;

    const project = await Project.create({
      ...data,
      completionDate,
      projectNumber,
      createdBy: new mongoose.Types.ObjectId(admin.id),
      publishedAt:
        data.status === 'published' ? new Date() : null,
    });

    return NextResponse.json(
      {
        success: true,
        message: 'Project created successfully.',
        project: serializeProject(
          project.toObject() as unknown as Record<string, unknown>
        ),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error('Project creation error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to create project.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// PATCH: UPDATE PROJECT
// WITH OLD IMAGE CLEANUP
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

    const validation = updateProjectSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid project update.',
          details: validation.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { id, ...updates } = validation.data;

    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid project ID.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    const project = await Project.findById(id);

    if (!project) {
      return NextResponse.json(
        {
          success: false,
          error: 'Project not found.',
        },
        { status: 404 }
      );
    }

    // Keep old image references before modifying the project.
    const previousImagePublicIds =
      collectProjectImagePublicIds(project.toObject());

    const nextStatus = updates.status ?? project.status;

    const nextApproval =
      updates.approvedForPublicDisplay ??
      project.approvedForPublicDisplay;

    if (nextStatus === 'published' && !nextApproval) {
      return NextResponse.json(
        {
          success: false,
          error:
            'Approve the project for public display before publishing.',
        },
        { status: 400 }
      );
    }

    if (nextStatus === 'published') {
      const clientNameApproved =
        updates.clientNameApproved ??
        project.clientNameApproved;

      const publicClientName =
        updates.publicClientName ??
        project.publicClientName;

      if (
        clientNameApproved &&
        !publicClientName.trim()
      ) {
        return NextResponse.json(
          {
            success: false,
            error: 'Provide the approved public client name.',
          },
          { status: 400 }
        );
      }
    }

    // Apply validated fields only.
    for (const [key, value] of Object.entries(updates)) {
      if (key === 'completionDate') {
        project.set(
          key,
          parseCompletionDate(
            value as string | null | undefined
          )
        );
      } else if (value !== undefined) {
        project.set(key, value);
      }
    }

    project.status = nextStatus;

    if (
      nextStatus === 'published' &&
      !project.publishedAt
    ) {
      project.publishedAt = new Date();
    }

    if (nextStatus !== 'published') {
      project.publishedAt = null;
    }

    // FIRST: Save new references in MongoDB.
    await project.save();

    // SECOND: Find old references no longer used.
    const currentImagePublicIds =
      collectProjectImagePublicIds(project.toObject());

    const currentImageSet = new Set(currentImagePublicIds);

    const removedImagePublicIds =
      previousImagePublicIds.filter(
        (publicId) => !currentImageSet.has(publicId)
      );

    // THIRD: Delete only images no project still uses.
    const imageCleanup =
      await safelyCleanupProjectImages(
        removedImagePublicIds
      );

    return NextResponse.json({
      success: true,
      message: 'Project updated successfully.',

      project: serializeProject(
        project.toObject() as unknown as Record<string, unknown>
      ),

      imageCleanup: {
        requested: removedImagePublicIds.length,
        deleted: imageCleanup.deleted.length,
        skipped: imageCleanup.skipped.length,
        failed: imageCleanup.failed.length,
      },
    });
  } catch (error) {
    console.error('Project update error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to update project.',
      },
      { status: 500 }
    );
  }
}

// ===========================================
// DELETE: DELETE PROJECT
// WITH CLOUDINARY CLEANUP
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

    const { searchParams } = new URL(request.url);

    const id = searchParams.get('id');

    if (!id || !mongoose.isValidObjectId(id)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Invalid project ID.',
        },
        { status: 400 }
      );
    }

    await dbConnect();

    // FIRST: Delete the project record.
    const deleted = await Project.findByIdAndDelete(id);

    if (!deleted) {
      return NextResponse.json(
        {
          success: false,
          error: 'Project not found.',
        },
        { status: 404 }
      );
    }

    // Capture image IDs from the deleted record.
    const deletedImagePublicIds =
      collectProjectImagePublicIds(deleted.toObject());

    // SECOND: Delete images only if no project still uses them.
    const imageCleanup =
      await safelyCleanupProjectImages(
        deletedImagePublicIds
      );

    return NextResponse.json({
      success: true,
      message: 'Project deleted successfully.',

      imageCleanup: {
        requested: deletedImagePublicIds.length,
        deleted: imageCleanup.deleted.length,
        skipped: imageCleanup.skipped.length,
        failed: imageCleanup.failed.length,
      },
    });
  } catch (error) {
    console.error('Project deletion error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to delete project.',
      },
      { status: 500 }
    );
  }
}
