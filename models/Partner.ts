import mongoose, {
  Schema,
  type Document,
  type Model,
} from 'mongoose';

export const PARTNER_CATEGORIES = [
  'supplier',
  'business-partner',
  'industry-resource',
] as const;

export type PartnerCategory =
  (typeof PARTNER_CATEGORIES)[number];

export const PARTNER_STATUSES = [
  'active',
  'inactive',
] as const;

export type PartnerStatus =
  (typeof PARTNER_STATUSES)[number];

export interface IPartner extends Document {
  name: string;
  description: string;
  category: PartnerCategory;
  websiteUrl: string;
  facebookUrl: string;
  status: PartnerStatus;
  sortOrder: number;
  clickCount: number;
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const PartnerSchema = new Schema<IPartner>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },

    description: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },

    category: {
      type: String,
      enum: PARTNER_CATEGORIES,
      required: true,
      default: 'business-partner',
    },

    websiteUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },

    facebookUrl: {
      type: String,
      trim: true,
      default: '',
      maxlength: 1000,
    },

    status: {
      type: String,
      enum: PARTNER_STATUSES,
      default: 'inactive',
      required: true,
      index: true,
    },

    sortOrder: {
      type: Number,
      default: 0,
      min: 0,
      max: 100000,
    },

    clickCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    createdBy: {
      type: String,
      default: '',
      maxlength: 100,
    },

    updatedBy: {
      type: String,
      default: '',
      maxlength: 100,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

PartnerSchema.index({ status: 1, category: 1, sortOrder: 1, createdAt: -1 });
PartnerSchema.index({ name: 1 });

const Partner: Model<IPartner> =
  mongoose.models.Partner ||
  mongoose.model<IPartner>('Partner', PartnerSchema);

export default Partner;
