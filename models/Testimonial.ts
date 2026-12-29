
import mongoose, { Schema } from 'mongoose';
import type { Document, Model } from 'mongoose';

export type TestimonialStatus =
  | 'draft'
  | 'published'
  | 'archived';

export interface TestimonialDocument extends Document {
  customerName: string;
  customerRole: string;
  message: string;
  rating: number;
  serviceCategory: string;

  consentConfirmed: boolean;
  consentDate: Date | null;

  approvedForPublicDisplay: boolean;
  approvedBy: mongoose.Types.ObjectId | null;
  approvedAt: Date | null;

  status: TestimonialStatus;
  sortOrder: number;

  createdBy: mongoose.Types.ObjectId;
  publishedAt: Date | null;
}

const testimonialSchema = new Schema<TestimonialDocument>(
  {
    customerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },

    customerRole: {
      type: String,
      trim: true,
      maxlength: 160,
      default: '',
    },

    message: {
      type: String,
      required: true,
      trim: true,
      minlength: 20,
      maxlength: 1500,
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      default: 5,
    },

    serviceCategory: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },

    // Customer authorization
    consentConfirmed: {
      type: Boolean,
      default: false,
    },

    consentDate: {
      type: Date,
      default: null,
    },

    // Administrator approval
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
      default: 0,
      min: 0,
    },

    createdBy: {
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
    collection: 'testimonials',
  }
);

testimonialSchema.index({
  status: 1,
  approvedForPublicDisplay: 1,
  consentConfirmed: 1,
  sortOrder: 1,
});

const Testimonial =
  (mongoose.models.Testimonial as Model<TestimonialDocument>) ||
  mongoose.model<TestimonialDocument>(
    'Testimonial',
    testimonialSchema
  );

export default Testimonial;
