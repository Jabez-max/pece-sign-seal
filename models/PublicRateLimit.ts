import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface IPublicRateLimit extends Document {
  key: string;
  count: number;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const PublicRateLimitSchema = new Schema<IPublicRateLimit>(
  {
    // The key is a SHA-256 hash. Raw IP addresses and email addresses
    // are not stored in this collection.
    key: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    count: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true }
);

// Expired rate-limit buckets are cleaned up automatically by MongoDB.
PublicRateLimitSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0 }
);

const PublicRateLimit: Model<IPublicRateLimit> =
  mongoose.models.PublicRateLimit ||
  mongoose.model<IPublicRateLimit>('PublicRateLimit', PublicRateLimitSchema);

export default PublicRateLimit;
