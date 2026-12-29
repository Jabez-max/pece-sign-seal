import mongoose, {
  Schema,
  type Document,
  type Model,
} from 'mongoose';

export type ServiceStatus = 'draft' | 'published' | 'archived';

export interface IServiceMedia {
  url: string;
  publicId: string;
  resourceType: 'image' | 'video';
  format: string;
  altText: string;
}

export interface IService extends Document {
  title: string;
  slug: string;
  description: string;
  scopeOfServices: string[];
  projectMatchKeywords: string[];
  media: IServiceMedia | null;
  relatedDocumentations: string[];
  status: ServiceStatus;
  sortOrder: number;
  createdBy: mongoose.Types.ObjectId;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const ServiceMediaSchema = new Schema<IServiceMedia>(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
    resourceType: {
      type: String,
      enum: ['image', 'video'],
      required: true,
    },
    format: { type: String, default: '' },
    altText: { type: String, default: '' },
  },
  { _id: false }
);

const ServiceSchema = new Schema<IService>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    description: {
      type: String,
      default: '',
      maxlength: 5000,
    },
    scopeOfServices: {
      type: [String],
      default: [],
    },
    projectMatchKeywords: {
      type: [String],
      default: [],
    },
    media: {
      type: ServiceMediaSchema,
      default: null,
    },
    relatedDocumentations: {
      type: [String],
      default: [],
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
  }
);

ServiceSchema.index({ sortOrder: 1, createdAt: -1 });

const Service: Model<IService> =
  mongoose.models.Service ||
  mongoose.model<IService>('Service', ServiceSchema);

export default Service;
