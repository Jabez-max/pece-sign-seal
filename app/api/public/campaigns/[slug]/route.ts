import { NextRequest, NextResponse } from 'next/server';
import dbConnect from '@/lib/mongodb';
import MarketingCampaign from '@/models/MarketingCampaign';

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    if (!/^[a-f0-9]{20}$/.test(slug)) {
      return NextResponse.json({ success: false, error: 'Campaign link not found.' }, { status: 404 });
    }

    await dbConnect();
    const now = new Date();
    const campaign = await MarketingCampaign.findOneAndUpdate(
      { trackingSlug: slug, status: { $in: ['active', 'scheduled'] }, startDate: { $lte: now }, endDate: { $gte: now } },
      { $inc: { clickCount: 1 } },
      { new: true }
    ).select('destinationUrl').lean() as { destinationUrl?: string } | null;

    if (!campaign?.destinationUrl) {
      return NextResponse.json({ success: false, error: 'This campaign link is inactive or expired.' }, { status: 404 });
    }

    let destination: URL;
    if (campaign.destinationUrl.startsWith('/') && !campaign.destinationUrl.startsWith('//')) {
      destination = new URL(campaign.destinationUrl, request.url);
    } else {
      destination = new URL(campaign.destinationUrl);
      if (destination.protocol !== 'https:') {
        return NextResponse.json({ success: false, error: 'Invalid campaign destination.' }, { status: 400 });
      }
    }

    return NextResponse.redirect(destination, { status: 307 });
  } catch (error) {
    console.error('Campaign click tracking error:', error);
    return NextResponse.json({ success: false, error: 'Unable to open campaign destination.' }, { status: 500 });
  }
}
