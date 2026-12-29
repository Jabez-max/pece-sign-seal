
import { NextResponse } from 'next/server';

import dbConnect from '@/lib/mongodb';
import Project from '@/models/Project';

type PlainRecord = Record<string, unknown>;

interface PublicProjectImage {
  url: string;
  altText: string;
  caption: string;
}

function asRecord(value: unknown): PlainRecord | null {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value)
  ) {
    return null;
  }

  return value as PlainRecord;
}

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function booleanValue(value: unknown): boolean {
  return value === true;
}

function serializeImage(
  value: unknown
): PublicProjectImage | null {
  const image = asRecord(value);

  if (!image) return null;

  const url = stringValue(image.url);

  if (!url.startsWith('https://')) {
    return null;
  }

  return {
    url,
    altText: stringValue(image.altText),
    caption: stringValue(image.caption),
  };
}

function serializeDate(value: unknown): string | null {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime())
      ? null
      : value.toISOString().slice(0, 10);
  }

  if (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}/.test(value)
  ) {
    return value.slice(0, 10);
  }

  return null;
}

function serializeProject(value: unknown) {
  const project = asRecord(value);

  if (!project) return null;

  const gallery = Array.isArray(project.gallery)
    ? project.gallery
        .map(serializeImage)
        .filter(
          (image): image is PublicProjectImage => image !== null
        )
    : [];

  const tags = Array.isArray(project.tags)
    ? project.tags
        .filter(
          (tag): tag is string =>
            typeof tag === 'string' && tag.trim().length > 0
        )
        .slice(0, 10)
    : [];

  const clientNameApproved = booleanValue(
    project.clientNameApproved
  );

  return {
    id: String(project._id ?? ''),
    projectNumber: stringValue(project.projectNumber),
    title: stringValue(project.title),
    category: stringValue(project.category),
    summary: stringValue(project.summary),

    // Only return the public version of client information.
    publicClientName: clientNameApproved
      ? stringValue(project.publicClientName)
      : '',

    clientNameApproved,

    // Never return internal project locations.
    publicLocation: stringValue(project.publicLocation),

    completionDate: serializeDate(project.completionDate),
    coverImage: serializeImage(project.coverImage),
    gallery,
    tags,
    isFeatured: booleanValue(project.isFeatured),
  };
}

export async function GET() {
  try {
    await dbConnect();

    const rows = await Project.find({
      status: 'published',
      approvedForPublicDisplay: true,
      completionDate: { $ne: null },
    })
      .select(
        [
          'projectNumber',
          'title',
          'category',
          'summary',
          'publicClientName',
          'clientNameApproved',
          'publicLocation',
          'completionDate',
          'coverImage',
          'gallery',
          'tags',
          'isFeatured',
          'sortOrder',
        ].join(' ')
      )
      .sort({
        isFeatured: -1,
        sortOrder: 1,
        completionDate: -1,
      })
      .limit(9)
      .lean();

    const projects = rows
      .map((row) =>
        serializeProject(
          row as unknown as PlainRecord
        )
      )
      .filter((project) => project !== null);

    return NextResponse.json(
      {
        success: true,
        projects,
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (error) {
    console.error('Public projects GET error:', error);

    return NextResponse.json(
      {
        success: false,
        error: 'Unable to load approved projects.',
      },
      { status: 500 }
    );
  }
}
