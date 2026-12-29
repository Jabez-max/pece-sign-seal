import mongoose, { Schema, type Model } from 'mongoose';

export type FAQStatus = 'draft' | 'published';

export interface IFAQ {
  question: string;
  answer: string;
  category: string;
  status: FAQStatus;
  sortOrder: number;
  createdBy?: mongoose.Types.ObjectId;
  createdAt?: Date;
  updatedAt?: Date;
}

const FAQSchema = new Schema<IFAQ>(
  {
    question: {
      type: String,
      required: true,
      trim: true,
      minlength: 8,
      maxlength: 240,
    },
    answer: {
      type: String,
      required: true,
      trim: true,
      minlength: 8,
      maxlength: 5000,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
      default: 'General',
    },
    status: {
      type: String,
      enum: ['draft', 'published'],
      default: 'draft',
      required: true,
    },
    sortOrder: {
      type: Number,
      min: 0,
      max: 9999,
      default: 0,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
    },
  },
  { timestamps: true }
);

const FAQ =
  (mongoose.models.FAQ as Model<IFAQ> | undefined) ||
  mongoose.model<IFAQ>('FAQ', FAQSchema);

export default FAQ;
