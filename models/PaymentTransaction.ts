import mongoose, { Schema } from 'mongoose';

const PaymentProofSchema = new Schema(
  {
    publicId: {
      type: String,
      required: true,
    },

    assetId: {
      type: String,
      default: '',
    },

    resourceType: {
      type: String,
      default: 'raw',
    },

    format: {
      type: String,
      default: '',
    },

    originalFilename: {
      type: String,
      required: true,
    },

    bytes: {
      type: Number,
      default: 0,
      min: 0,
    },

    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: false }
);

const PaymentEntrySchema = new Schema(
  {
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },

    paymentDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    paymentMethod: {
      type: String,
      enum: [
        'cash',
        'bank_transfer',
        'gcash',
        'maya',
        'check',
        'other',
      ],
      default: 'other',
    },

    referenceNumber: {
      type: String,
      default: '',
      trim: true,
    },

    notes: {
      type: String,
      default: '',
      maxlength: 1000,
    },

    proofs: {
      type: [PaymentProofSchema],
      default: [],
    },

    recordedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
  },
  { timestamps: true }
);

const TransactionHistorySchema = new Schema(
  {
    eventType: {
      type: String,
      enum: [
        'transaction_created',
        'invoice_issued',
        'payment_recorded',
        'payment_updated',
        'proof_uploaded',
        'status_changed',
        'transaction_cancelled',
      ],
      required: true,
    },

    description: {
      type: String,
      required: true,
      maxlength: 1000,
    },

    previousStatus: {
      type: String,
      default: '',
    },

    newStatus: {
      type: String,
      default: '',
    },

    amount: {
      type: Number,
      default: null,
      min: 0,
    },

    performedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    occurredAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: false }
);

const PaymentReminderLogSchema = new Schema(
  {
    // Stable key prevents the same reminder from being sent repeatedly.
    // The key should include the reminder type and invoice due date.
    reminderKey: {
      type: String,
      required: true,
      trim: true,
    },

    reminderType: {
      type: String,
      enum: ['before_due', 'due_today', 'overdue'],
      required: true,
    },

    sentAt: {
      type: Date,
      default: Date.now,
      required: true,
    },

    emailId: {
      type: String,
      default: '',
      trim: true,
    },

    dueDateAtSend: {
      type: Date,
      required: true,
    },

    outstandingBalanceAtSend: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const TransactionCustomerSchema = new Schema(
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

const PaymentTransactionSchema = new Schema(
  {
    // Transaction identification
    transactionNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    // Connected quotation
    quotationId: {
      type: Schema.Types.ObjectId,
      ref: 'Quotation',
      required: true,
      unique: true,
      index: true,
    },

    quotationNumber: {
      type: String,
      required: true,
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

    // Customer snapshot
    customer: {
      type: TransactionCustomerSchema,
      required: true,
    },

    // Invoice information
    invoiceNumber: {
      type: String,
      trim: true,
      default: undefined,
      unique: true,
      sparse: true,
    },

    invoiceIssuedAt: {
      type: Date,
      default: null,
    },

    dueDate: {
      type: Date,
      default: null,
    },

    // Financial information
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      default: 'PHP',
      uppercase: true,
    },

    // Individual payment records
    payments: {
      type: [PaymentEntrySchema],
      default: [],
    },

    // Automated payment reminder delivery history
    paymentReminders: {
      type: [PaymentReminderLogSchema],
      default: [],
    },

    // Transaction status
    status: {
      type: String,
      enum: [
        'Pending',
        'Awaiting Payment',
        'Partially Paid',
        'Fully Paid',
        'Overdue',
        'Cancelled',
      ],
      default: 'Pending',
      index: true,
    },

    // Cancellation information
    cancelledAt: {
      type: Date,
      default: null,
    },

    cancelledBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },

    cancellationReason: {
      type: String,
      default: '',
      maxlength: 1000,
    },

    // Audit trail
    transactionHistory: {
      type: [TransactionHistorySchema],
      default: [],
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
  },
  {
    timestamps: true,
  }
);

// Database indexes
PaymentTransactionSchema.index({ createdAt: -1 });
PaymentTransactionSchema.index({ dueDate: 1, status: 1 });
PaymentTransactionSchema.index({ 'customer.email': 1 });
PaymentTransactionSchema.index({ status: 1, createdAt: -1 });
PaymentTransactionSchema.index({ 'paymentReminders.reminderKey': 1 });

const PaymentTransaction =
  mongoose.models.PaymentTransaction ||
  mongoose.model('PaymentTransaction', PaymentTransactionSchema);

export default PaymentTransaction;
