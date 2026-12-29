
import mongoose, { Schema } from 'mongoose';
import type { Document, Model } from 'mongoose';

export type TransactionVerificationStatus =
  | 'pending'
  | 'verified'
  | 'rejected';

export type TransactionRecordStatus =
  | 'draft'
  | 'published'
  | 'archived';

export interface TransactionRecordDocument extends Document {
  referenceNumber: string;

  title: string;
  serviceCategory: string;
  publicSummary: string;
  completionDate: Date;

  relatedProjectNumber: string;

  privateCustomerName: string;
  internalNotes: string;
  verificationNotes: string;

  verificationStatus: TransactionVerificationStatus;
  verifiedBy: mongoose.Types.ObjectId | null;
  verifiedAt: Date | null;

  approvedForPublicDisplay: boolean;
  approvedBy: mongoose.Types.ObjectId | null;
  approvedAt: Date | null;

  status: TransactionRecordStatus;
  sortOrder: number;

  createdBy: mongoose.Types.ObjectId;
  updatedBy: mongoose.Types.ObjectId | null;

  publishedAt: Date | null;
}

const transactionRecordSchema =
  new Schema<TransactionRecordDocument>(
    {
      referenceNumber: {
        type: String,
        required: true,
        unique: true,
        trim: true,
        uppercase: true,
        maxlength: 60,
      },

      title: {
        type: String,
        required: true,
        trim: true,
        maxlength: 160,
      },

      serviceCategory: {
        type: String,
        required: true,
        trim: true,
        maxlength: 100,
      },

      publicSummary: {
        type: String,
        required: true,
        trim: true,
        minlength: 10,
        maxlength: 600,
      },

      completionDate: {
        type: Date,
        required: true,
      },

      relatedProjectNumber: {
        type: String,
        trim: true,
        maxlength: 60,
        default: '',
      },

      // PRIVATE INFORMATION - ADMIN ONLY
      privateCustomerName: {
        type: String,
        trim: true,
        maxlength: 160,
        default: '',
      },

      internalNotes: {
        type: String,
        trim: true,
        maxlength: 2000,
        default: '',
      },

      verificationNotes: {
        type: String,
        trim: true,
        maxlength: 2000,
        default: '',
      },

      // VERIFICATION
      verificationStatus: {
        type: String,
        enum: ['pending', 'verified', 'rejected'],
        default: 'pending',
        index: true,
      },

      verifiedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },

      verifiedAt: {
        type: Date,
        default: null,
      },

      // PUBLICATION APPROVAL
      approvedForPublicDisplay: {
        type: Boolean,
        default: false,
      },

      approvedBy: {
        type: Schema.Types.ObjectId,
        ref: 'User',
        default: null,
      },

      approvedAt: {
        type: Date,
        default: null,
      },

      status: {
        type: String,
        enum: ['draft', 'published', 'archived'],
        default: 'draft',
        index: true,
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
        default: null,
      },

      publishedAt: {
        type: Date,
        default: null,
      },
    },
    {
      timestamps: true,
      collection: 'transaction_records',
    }
  );

// Database-level validation for published records.
transactionRecordSchema.pre('validate', function () {
  if (this.status === 'published') {
    if (this.verificationStatus !== 'verified') {
      this.invalidate(
        'verificationStatus',
        'A transaction must be verified before publishing.'
      );
    }

    if (!this.verifiedBy || !this.verifiedAt) {
      this.invalidate(
        'verifiedAt',
        'A verification record is required before publishing.'
      );
    }

    if (!this.approvedForPublicDisplay) {
      this.invalidate(
        'approvedForPublicDisplay',
        'Administrator approval is required before publishing.'
      );
    }

    if (!this.approvedBy || !this.approvedAt) {
      this.invalidate(
        'approvedAt',
        'An administrator approval record is required.'
      );
    }

    if (!this.publishedAt) {
      this.publishedAt = new Date();
    }
  }
});

transactionRecordSchema.index({
  status: 1,
  verificationStatus: 1,
  approvedForPublicDisplay: 1,
  sortOrder: 1,
});

const TransactionRecord =
  (mongoose.models.TransactionRecord as Model<TransactionRecordDocument>) ||
  mongoose.model<TransactionRecordDocument>(
    'TransactionRecord',
    transactionRecordSchema
  );

export default TransactionRecord;
