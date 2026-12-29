
import mongoose, { Schema } from 'mongoose';

const AttachmentSchema = new Schema(
  {
    originalName: {
      type: String,
      required: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    size: {
      type: Number,
      required: true,
    },
    publicId: {
      type: String,
      required: true,
    },
    resourceType: {
      type: String,
      default: 'raw',
    },
    deliveryType: {
      type: String,
      default: 'authenticated',
    },
  },
  { _id: false }
);

const InquirySchema = new Schema(
  {
    referenceNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    fullName: {
      type: String,
      required: true,
      trim: true,
    },

    companyName: {
      type: String,
      default: '',
      trim: true,
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    contactNumber: {
      type: String,
      required: true,
      trim: true,
    },

    serviceRequired: {
      type: String,
      required: true,
    },

    projectLocation: {
      type: String,
      required: true,
    },

    projectDescription: {
      type: String,
      required: true,
    },

    preferredSchedule: {
      type: String,
      default: '',
    },

    attachment: {
      type: AttachmentSchema,
      default: undefined,
    },

    status: {
      type: String,
      enum: ['pending', 'reviewing', 'quoted', 'closed'],
      default: 'pending',
    },
  },
  {
    timestamps: true,
  }
);

const Inquiry =
  mongoose.models.Inquiry ||
  mongoose.model('Inquiry', InquirySchema);

export default Inquiry;
