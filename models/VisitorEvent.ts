import mongoose, { Schema, type Document, type Model } from 'mongoose';

export const VISITOR_EVENT_TYPES = [
  'page_view',
  'quote_click',
  'inquiry_submit',
] as const;

export type VisitorEventType = (typeof VISITOR_EVENT_TYPES)[number];

export const VISITOR_SOURCE_CATEGORIES = [
  'direct',
  'search',
  'social',
  'referral',
  'internal',
] as const;

export type VisitorSourceCategory =
  (typeof VISITOR_SOURCE_CATEGORIES)[number];

export const VISITOR_DEVICE_CATEGORIES = [
  'desktop',
  'mobile',
  'tablet',
  'unknown',
] as const;

export type VisitorDeviceCategory =
  (typeof VISITOR_DEVICE_CATEGORIES)[number];

export interface IVisitorEvent extends Document {
  eventType: VisitorEventType;
  pagePath: string;
  pageTitle: string;
  visitorIdHash: string;
  sourceCategory: VisitorSourceCategory;
  sourceDomain: string;
  deviceCategory: VisitorDeviceCategory;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const VisitorEventSchema = new Schema<IVisitorEvent>(
  {
    eventType: {
      type: String,
      enum: VISITOR_EVENT_TYPES,
      required: true,
      index: true,
    },
    pagePath: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    pageTitle: {
      type: String,
      default: '',
      trim: true,
      maxlength: 160,
    },
    visitorIdHash: {
      type: String,
      required: true,
      maxlength: 64,
      index: true,
    },
    sourceCategory: {
      type: String,
      enum: VISITOR_SOURCE_CATEGORIES,
      default: 'direct',
      index: true,
    },
    sourceDomain: {
      type: String,
      default: '',
      trim: true,
      maxlength: 253,
    },
    deviceCategory: {
      type: String,
      enum: VISITOR_DEVICE_CATEGORIES,
      default: 'unknown',
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

VisitorEventSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
VisitorEventSchema.index({ createdAt: -1, eventType: 1 });
VisitorEventSchema.index({ eventType: 1, pagePath: 1, createdAt: -1 });
VisitorEventSchema.index({ eventType: 1, visitorIdHash: 1, createdAt: -1 });

const VisitorEventModel =
  (mongoose.models.VisitorEvent as Model<IVisitorEvent>) ||
  mongoose.model<IVisitorEvent>('VisitorEvent', VisitorEventSchema);

export default VisitorEventModel;
