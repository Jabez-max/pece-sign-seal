import mongoose, { Schema, type Document, type Model } from 'mongoose';

export const AUDIENCE_CATEGORIES = [
  'residential',
  'commercial',
  'contractor',
  'engineering-consultant',
  'industrial',
  'government-related',
] as const;

export type AudienceCategory = (typeof AUDIENCE_CATEGORIES)[number];

export interface IAudienceProfile extends Document {
  inquiryId: mongoose.Types.ObjectId;
  category: AudienceCategory;
  region: string;
  province: string;
  city: string;
  marketingConsent: boolean;
  consentRecordedAt: Date | null;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const audienceProfileSchema = new Schema<IAudienceProfile>(
  {
    inquiryId: {
      type: Schema.Types.ObjectId,
      ref: 'Inquiry',
      required: true,
      unique: true,
      index: true,
    },
    category: {
      type: String,
      enum: AUDIENCE_CATEGORIES,
      required: true,
      index: true,
    },
    region: { type: String, trim: true, maxlength: 100, default: '', index: true },
    province: { type: String, trim: true, maxlength: 100, default: '' },
    city: { type: String, trim: true, maxlength: 100, default: '' },
    marketingConsent: { type: Boolean, default: false, index: true },
    consentRecordedAt: { type: Date, default: null },
    createdBy: { type: String, required: true },
    updatedBy: { type: String, required: true },
  },
  { timestamps: true }
);

audienceProfileSchema.index({ category: 1, region: 1, marketingConsent: 1 });

const AudienceProfile =
  (mongoose.models.AudienceProfile as Model<IAudienceProfile>) ||
  mongoose.model<IAudienceProfile>('AudienceProfile', audienceProfileSchema);

export default AudienceProfile;
