import mongoose, { Schema, type Model } from 'mongoose';

export interface IEmailTemplate {
  key: string;
  label: string;
  description: string;
  subject: string;
  body: string;
  allowedVariables: string[];
  createdAt?: Date;
  updatedAt?: Date;
}

const EmailTemplateSchema = new Schema<IEmailTemplate>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      immutable: true,
    },
    label: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    subject: { type: String, required: true, trim: true, maxlength: 180 },
    body: { type: String, required: true, maxlength: 8000 },
    allowedVariables: { type: [String], default: [] },
  },
  { timestamps: true }
);

const EmailTemplate =
  (mongoose.models.EmailTemplate as Model<IEmailTemplate> | undefined) ||
  mongoose.model<IEmailTemplate>('EmailTemplate', EmailTemplateSchema);

export default EmailTemplate;
