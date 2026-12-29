import mongoose, { Schema, type Document, type Model } from 'mongoose';

export const PRIVACY_NOTICE_VERSION = '1.0';
export const PRIVACY_FORM_TYPES = ['inquiry', 'appointment'] as const;
export type PrivacyFormType = (typeof PRIVACY_FORM_TYPES)[number];

export interface IPrivacyConsent extends Document {
  formType: PrivacyFormType;
  referenceNumber: string;
  privacyNoticeVersion: string;
  privacyNoticeAcknowledgedAt: Date;
  marketingConsent: boolean;
  marketingConsentAt: Date | null;
  marketingConsentWithdrawnAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const PrivacyConsentSchema = new Schema<IPrivacyConsent>(
  {
    formType: {
      type: String,
      enum: PRIVACY_FORM_TYPES,
      required: true,
      index: true,
    },
    referenceNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
      index: true,
    },
    privacyNoticeVersion: {
      type: String,
      required: true,
      trim: true,
      maxlength: 20,
    },
    privacyNoticeAcknowledgedAt: {
      type: Date,
      required: true,
    },
    marketingConsent: {
      type: Boolean,
      default: false,
      index: true,
    },
    marketingConsentAt: {
      type: Date,
      default: null,
    },
    marketingConsentWithdrawnAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

PrivacyConsentSchema.index(
  { formType: 1, referenceNumber: 1 },
  { unique: true }
);
PrivacyConsentSchema.index({ marketingConsent: 1, createdAt: -1 });

const PrivacyConsent =
  (mongoose.models.PrivacyConsent as Model<IPrivacyConsent>) ||
  mongoose.model<IPrivacyConsent>('PrivacyConsent', PrivacyConsentSchema);

export default PrivacyConsent;
