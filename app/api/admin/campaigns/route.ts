import { randomBytes } from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import mongoose from 'mongoose';
import { z } from 'zod';

import dbConnect from '@/lib/mongodb';
import { requireAdmin } from '@/lib/require-admin';
import MarketingCampaign, { CAMPAIGN_STATUSES, MARKETING_CHANNELS } from '@/models/MarketingCampaign';
import AudienceProfile, { AUDIENCE_CATEGORIES } from '@/models/AudienceProfile';
import Promotion from '@/models/Promotion';

function isSafeDestination(value: string) {
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try { return new URL(value).protocol === 'https:'; } catch { return false; }
}

const campaignBaseSchema = z.object({
  name: z.string().trim().min(3).max(160),
  description: z.string().trim().max(2000).default(''),
  objective: z.string().trim().max(300).default(''),
  channels: z.array(z.enum(MARKETING_CHANNELS)).min(1).max(MARKETING_CHANNELS.length),
  targetCategories: z.array(z.enum(AUDIENCE_CATEGORIES)).max(AUDIENCE_CATEGORIES.length).default([]),
  targetRegions: z.array(z.string().trim().min(2).max(100)).max(100).default([]),
  destinationUrl: z.string().trim().min(1).max(2000).refine(isSafeDestination, 'Use an HTTPS link or a valid internal path.'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).transform((value) => new Date(`${value}T00:00:00+08:00`)),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).transform((value) => new Date(`${value}T23:59:59.999+08:00`)),
  status: z.enum(CAMPAIGN_STATUSES).default('draft'),
  budget: z.number().min(0).max(100000000).default(0),
});

const campaignFields = campaignBaseSchema.refine((data) => data.endDate.getTime() > data.startDate.getTime(), {
  message: 'End date must be later than start date.', path: ['endDate'],
});

const updateSchema = campaignBaseSchema.partial().extend({ id: z.string().regex(/^[a-f\d]{24}$/i) });

function serializeCampaign(campaign: Record<string, unknown>, eligibleAudience: number) {
  return {
    id: String(campaign._id), name: campaign.name, description: campaign.description ?? '',
    objective: campaign.objective ?? '', channels: campaign.channels ?? [],
    targetCategories: campaign.targetCategories ?? [], targetRegions: campaign.targetRegions ?? [],
    destinationUrl: campaign.destinationUrl, trackingSlug: campaign.trackingSlug,
    startDate: campaign.startDate ? new Date(campaign.startDate as string | Date).toISOString() : null,
    endDate: campaign.endDate ? new Date(campaign.endDate as string | Date).toISOString() : null,
    status: campaign.status, budget: campaign.budget ?? 0, clickCount: campaign.clickCount ?? 0,
    eligibleAudience, createdAt: campaign.createdAt ?? null, updatedAt: campaign.updatedAt ?? null,
  };
}

export async function GET(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) return NextResponse.json({ success: false, error: 'Administrator access required.' }, { status: 401 });

    await dbConnect();
    const [campaigns, promotions] = await Promise.all([
      MarketingCampaign.find({}).sort({ createdAt: -1 }).lean(),
      Promotion.find({}).select('title status clickCount startDate endDate').sort({ createdAt: -1 }).lean(),
    ]);

    const campaignRows = campaigns as unknown as Record<string, unknown>[];
    const promotionRows = promotions as unknown as Record<string, unknown>[];
    const serializedCampaigns = await Promise.all(campaignRows.map(async (campaign) => {
      const filter: Record<string, unknown> = { marketingConsent: true };
      const categories = Array.isArray(campaign.targetCategories) ? campaign.targetCategories : [];
      const regions = Array.isArray(campaign.targetRegions) ? campaign.targetRegions : [];
      if (categories.length) filter.category = { $in: categories };
      if (regions.length) filter.region = { $in: regions };
      const eligibleAudience = await AudienceProfile.countDocuments(filter);
      return serializeCampaign(campaign, eligibleAudience);
    }));

    return NextResponse.json({
      success: true,
      campaigns: serializedCampaigns,
      promotions: promotionRows.map((item) => ({
        id: String(item._id), title: item.title, status: item.status,
        clickCount: item.clickCount ?? 0,
        startDate: item.startDate ? new Date(item.startDate as string | Date).toISOString() : null,
        endDate: item.endDate ? new Date(item.endDate as string | Date).toISOString() : null,
      })),
    }, { headers: { 'Cache-Control': 'no-store, max-age=0' } });
  } catch (error) {
    console.error('Campaign listing error:', error);
    return NextResponse.json({ success: false, error: 'Unable to load campaigns and promotion performance.' }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) return NextResponse.json({ success: false, error: 'Administrator access required.' }, { status: 401 });

    const parsed = campaignFields.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ success: false, error: 'Please check the campaign details.', details: parsed.error.flatten().fieldErrors }, { status: 400 });

    await dbConnect();
    const campaign = await MarketingCampaign.create({
      ...parsed.data,
      trackingSlug: randomBytes(10).toString('hex'),
      createdBy: admin.id,
      updatedBy: admin.id,
    });

    return NextResponse.json({ success: true, campaign: serializeCampaign(campaign.toObject() as unknown as Record<string, unknown>, 0) }, { status: 201 });
  } catch (error) {
    console.error('Campaign creation error:', error);
    return NextResponse.json({ success: false, error: 'Unable to create marketing campaign.' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) return NextResponse.json({ success: false, error: 'Administrator access required.' }, { status: 401 });

    const parsed = updateSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ success: false, error: 'Please check the campaign details.', details: parsed.error.flatten().fieldErrors }, { status: 400 });

    await dbConnect();
    const { id, ...changes } = parsed.data;
    const existing = await MarketingCampaign.findById(id).lean() as Record<string, unknown> | null;
    if (!existing) return NextResponse.json({ success: false, error: 'Campaign not found.' }, { status: 404 });

    const startDate = changes.startDate ?? existing.startDate as Date;
    const endDate = changes.endDate ?? existing.endDate as Date;
    if (new Date(endDate).getTime() <= new Date(startDate).getTime()) {
      return NextResponse.json({ success: false, error: 'End date must be later than start date.' }, { status: 400 });
    }

    const updated = await MarketingCampaign.findByIdAndUpdate(
      id, { $set: { ...changes, updatedBy: admin.id } }, { new: true, runValidators: true }
    ).lean();
    return NextResponse.json({ success: true, campaign: serializeCampaign(updated as unknown as Record<string, unknown>, 0) });
  } catch (error) {
    console.error('Campaign update error:', error);
    return NextResponse.json({ success: false, error: 'Unable to update marketing campaign.' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const admin = await requireAdmin(request);
    if (!admin) return NextResponse.json({ success: false, error: 'Administrator access required.' }, { status: 401 });

    const id = request.nextUrl.searchParams.get('id') || '';
    if (!mongoose.isValidObjectId(id)) return NextResponse.json({ success: false, error: 'A valid campaign ID is required.' }, { status: 400 });

    await dbConnect();
    const result = await MarketingCampaign.findByIdAndDelete(id);
    if (!result) return NextResponse.json({ success: false, error: 'Campaign not found.' }, { status: 404 });
    return NextResponse.json({ success: true, message: 'Campaign deleted.' });
  } catch (error) {
    console.error('Campaign deletion error:', error);
    return NextResponse.json({ success: false, error: 'Unable to delete campaign.' }, { status: 500 });
  }
}
