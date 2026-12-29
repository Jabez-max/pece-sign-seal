import mongoose, { Schema } from 'mongoose';
import type { Model } from 'mongoose';

export type PublicSampleDocumentStatus = 'draft' | 'published' | 'archived';

export interface PublicSampleDocumentRecord {
  title: string;
  category: string;
  description: string;
  cloudinaryPublicId: string;
  fileFormat: 'pdf';
  fileSizeBytes: number;
  redactionConfirmed: boolean;
  redactionConfirmedAt: Date | null;
  redactionConfirmedBy: mongoose.Types.ObjectId | null;
  approvedForPublicDisplay: boolean;
  approvedAt: Date | null;
  approvedBy: mongoose.Types.ObjectId | null;
  status: PublicSampleDocumentStatus;
  sortOrder: number;
  createdBy: mongoose.Types.ObjectId;
  updatedBy: mongoose.Types.ObjectId;
  publishedAt: Date | null;
  createdAt?: Date;
  updatedAt?: Date;
}

const PublicSampleDocumentSchema = new Schema<PublicSampleDocumentRecord>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    cloudinaryPublicId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
      unique: true,
    },
    fileFormat: {
      type: String,
      enum: ['pdf'],
      default: 'pdf',
      required: true,
    },
    fileSizeBytes: {
      type: Number,
      required: true,
      min: 1,
      max: 10 * 1024 * 1024,
    },
    redactionConfirmed: {
      type: Boolean,
      default: false,
      required: true,
    },
    redactionConfirmedAt: {
      type: Date,
      default: null,
    },
    redactionConfirmedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    approvedForPublicDisplay: {
      type: Boolean,
      default: false,
      required: true,
    },
    approvedAt: {
      type: Date,
      default: null,
    },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    status: {
      type: String,
      enum: ['draft', 'published', 'archived'],
      default: 'draft',
      required: true,
    },
    sortOrder: {
      type: Number,
      min: 0,
      max: 100000,
      default: 0,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    publishedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    collection: 'public_sample_documents',
  }
);

const PublicSampleDocument =
  (mongoose.models.PublicSampleDocument as Model<PublicSampleDocumentRecord>) ||
  mongoose.model<PublicSampleDocumentRecord>(
    'PublicSampleDocument',
    PublicSampleDocumentSchema
  );

export default PublicSampleDocument;
