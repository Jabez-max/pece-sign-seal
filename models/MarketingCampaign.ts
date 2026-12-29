import mongoose, { Schema, type Document, type Model } from 'mongoose';

export const MARKETING_CHANNELS = [
  'facebook',
  'instagram',
  'linkedin',
  'youtube',
  'messenger',
  'whatsapp',
  'email',
  'website',
  'other',
] as const;

export const CAMPAIGN_STATUSES = [
  'draft',
  'scheduled',
  'active',
  'paused',
  'completed',
] as const;

export type MarketingChannel = (typeof MARKETING_CHANNELS)[number];
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];

export interface IMarketingCampaign extends Document {
  name: string;
  description: string;
  objective: string;
  channels: MarketingChannel[];
  targetCategories: string[];
  targetRegions: string[];
  destinationUrl: string;
  trackingSlug: string;
  startDate: Date;
  endDate: Date;
  status: CampaignStatus;
  budget: number;
  clickCount: number;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const marketingCampaignSchema = new Schema<IMarketingCampaign>(
  {
    name: { type: String, required: true, trim: true, minlength: 3, maxlength: 160 },
    description: { type: String, trim: true, maxlength: 2000, default: '' },
    objective: { type: String, trim: true, maxlength: 300, default: '' },
    channels: [{ type: String, enum: MARKETING_CHANNELS, required: true }],
    targetCategories: [{ type: String, enum: [
      'residential', 'commercial', 'contractor', 'engineering-consultant', 'industrial', 'government-related',
    ] }],
    targetRegions: [{ type: String, trim: true, maxlength: 100 }],
    destinationUrl: { type: String, required: true, trim: true, maxlength: 2000 },
    trackingSlug: { type: String, required: true, unique: true, index: true },
    startDate: { type: Date, required: true, index: true },
    endDate: { type: Date, required: true, index: true },
    status: { type: String, enum: CAMPAIGN_STATUSES, default: 'draft', index: true },
    budget: { type: Number, min: 0, default: 0 },
    clickCount: { type: Number, min: 0, default: 0 },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

marketingCampaignSchema.index({ status: 1, startDate: 1, endDate: 1 });

const MarketingCampaign =
  (mongoose.models.MarketingCampaign as Model<IMarketingCampaign>) ||
  mongoose.model<IMarketingCampaign>('MarketingCampaign', marketingCampaignSchema);

export default MarketingCampaign;
