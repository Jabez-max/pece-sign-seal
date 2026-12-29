import mongoose, { Schema, type Document, type Model } from 'mongoose';

export const APPOINTMENT_TYPES = [
  'consultation',
  'site-inspection',
  'document-deadline',
] as const;
export type AppointmentType = (typeof APPOINTMENT_TYPES)[number];

export const APPOINTMENT_STATUSES = [
  'pending',
  'confirmed',
  'rescheduled',
  'completed',
  'cancelled',
] as const;
export type AppointmentStatus = (typeof APPOINTMENT_STATUSES)[number];

export interface IAppointment extends Document {
  referenceNumber: string;
  customerName: string;
  companyName: string;
  email: string;
  contactNumber: string;
  appointmentType: AppointmentType;
  subject: string;
  description: string;
  projectLocation: string;
  requestedDate: Date;
  preferredTime: string;
  scheduledDate: Date | null;
  scheduledTime: string;
  status: AppointmentStatus;
  adminNotes: string;
  assignedTo: string;
  source: 'public' | 'admin';
  createdBy: string;
  updatedBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const AppointmentSchema = new Schema<IAppointment>(
  {
    referenceNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    customerName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    companyName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 160,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    contactNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    appointmentType: {
      type: String,
      enum: APPOINTMENT_TYPES,
      required: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 3000,
    },
    projectLocation: {
      type: String,
      default: '',
      trim: true,
      maxlength: 240,
    },
    requestedDate: {
      type: Date,
      required: true,
      index: true,
    },
    preferredTime: {
      type: String,
      required: true,
      match: [/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm time.'],
    },
    scheduledDate: {
      type: Date,
      default: null,
      index: true,
    },
    scheduledTime: {
      type: String,
      default: '',
      match: [/^$|^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour HH:mm time.'],
    },
    status: {
      type: String,
      enum: APPOINTMENT_STATUSES,
      default: 'pending',
      index: true,
    },
    adminNotes: {
      type: String,
      default: '',
      maxlength: 3000,
    },
    assignedTo: {
      type: String,
      default: '',
      trim: true,
      maxlength: 120,
    },
    source: {
      type: String,
      enum: ['public', 'admin'],
      default: 'public',
    },
    createdBy: { type: String, default: '' },
    updatedBy: { type: String, default: '' },
  },
  { timestamps: true }
);

AppointmentSchema.index({ status: 1, scheduledDate: 1, requestedDate: 1 });
AppointmentSchema.index({ email: 1, createdAt: -1 });

const Appointment: Model<IAppointment> =
  (mongoose.models.Appointment as Model<IAppointment>) ||
  mongoose.model<IAppointment>('Appointment', AppointmentSchema);

export default Appointment;
