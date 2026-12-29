
import mongoose, { Schema } from 'mongoose';

const ProjectImageSchema = new Schema(
  {
    url: {
      type: String,
      required: true,
    },

    publicId: {
      type: String,
      default: '',
    },

    altText: {
      type: String,
      default: '',
      trim: true,
      maxlength: 200,
    },

    caption: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
  },
  { _id: false }
);

const ProjectSchema = new Schema(
  {
    projectNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },

    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 5000,
    },

    scopeOfWork: {
      type: String,
      default: '',
      trim: true,
      maxlength: 4000,
    },

    // Internal client information.
    // Never display this publicly by default.
    clientName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 160,
    },

    publicClientName: {
      type: String,
      default: '',
      trim: true,
      maxlength: 160,
    },

    clientNameApproved: {
      type: Boolean,
      default: false,
    },

    // Internal project location.
    projectLocation: {
      type: String,
      default: '',
      trim: true,
      maxlength: 200,
    },

    publicLocation: {
      type: String,
      default: '',
      trim: true,
      maxlength: 200,
    },

    completionDate: {
      type: Date,
      default: null,
    },

    coverImage: {
      type: ProjectImageSchema,
      default: undefined,
    },

    gallery: {
      type: [ProjectImageSchema],
      default: [],
    },

    tags: {
      type: [String],
      default: [],
    },

    isFeatured: {
      type: Boolean,
      default: false,
    },

    // Explicit authorization before public display.
    approvedForPublicDisplay: {
      type: Boolean,
      default: false,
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

ProjectSchema.index({
  status: 1,
  approvedForPublicDisplay: 1,
  sortOrder: 1,
});

ProjectSchema.index({
  createdAt: -1,
});

const Project =
  mongoose.models.Project ||
  mongoose.model('Project', ProjectSchema);

export default Project;
