
import mongoose, { Schema } from 'mongoose';

const QuotationItemSchema = new Schema(
  {
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },

    quantity: {
      type: Number,
      required: true,
      min: 0.01,
    },

    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const QuotationCustomerSchema = new Schema(
  {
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

    projectLocation: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false }
);

const QuotationSchema = new Schema(
  {
    quotationNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    inquiryId: {
      type: Schema.Types.ObjectId,
      ref: 'Inquiry',
      required: true,
      index: true,
    },

    inquiryReferenceNumber: {
      type: String,
      required: true,
    },

    customer: {
      type: QuotationCustomerSchema,
      required: true,
    },

    items: {
      type: [QuotationItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: 'A quotation must have at least one item.',
      },
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },

    discountAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    additionalCharges: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      default: 'PHP',
    },

    notes: {
      type: String,
      default: '',
      maxlength: 2000,
    },

    termsAndConditions: {
      type: String,
      default: '',
      maxlength: 4000,
    },

    validUntil: {
      type: Date,
      default: null,
    },

    status: {
      type: String,
      enum: [
        'draft',
        'sent',
        'accepted',
        'rejected',
        'expired',
      ],
      default: 'draft',
      index: true,
    },

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

QuotationSchema.index({ createdAt: -1 });

const Quotation =
  mongoose.models.Quotation ||
  mongoose.model('Quotation', QuotationSchema);

export default Quotation;
