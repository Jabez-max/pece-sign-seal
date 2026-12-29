import mongoose, { Schema, type Model } from 'mongoose';

const FollowUpNotificationSchema = new Schema(
  {
    followUpKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    followUpType: {
      type: String,
      enum: ['inquiry_status_update', 'quotation_response_reminder'],
      required: true,
      index: true,
    },
    entityType: {
      type: String,
      enum: ['Inquiry', 'Quotation'],
      required: true,
      index: true,
    },
    entityId: {
      type: Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    entityReference: {
      type: String,
      required: true,
      trim: true,
    },
    recipientEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    emailId: {
      type: String,
      default: '',
      trim: true,
    },
    sentAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { timestamps: true }
);

FollowUpNotificationSchema.index({ entityType: 1, entityId: 1, followUpType: 1 });

const FollowUpNotification: Model<any> =
  mongoose.models.FollowUpNotification ||
  mongoose.model('FollowUpNotification', FollowUpNotificationSchema);

export default FollowUpNotification;
