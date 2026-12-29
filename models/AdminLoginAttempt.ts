import mongoose, { Schema, type Document, type Model } from 'mongoose';

export interface IAdminLoginAttempt extends Document {
  key: string;
  attempts: number;
  windowStartedAt: Date;
  windowEndsAt: Date;
}

const AdminLoginAttemptSchema = new Schema<IAdminLoginAttempt>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
    },
    attempts: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    windowStartedAt: {
      type: Date,
      required: true,
    },
    windowEndsAt: {
      type: Date,
      required: true,
    },
  },
  { versionKey: false }
);

// MongoDB removes expired rate-limit records automatically.
AdminLoginAttemptSchema.index(
  { windowEndsAt: 1 },
  { expireAfterSeconds: 0 }
);

const AdminLoginAttempt: Model<IAdminLoginAttempt> =
  mongoose.models.AdminLoginAttempt ||
  mongoose.model<IAdminLoginAttempt>(
    'AdminLoginAttempt',
    AdminLoginAttemptSchema
  );

export default AdminLoginAttempt;
