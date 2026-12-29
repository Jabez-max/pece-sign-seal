
import mongoose, {
  Schema,
  type Document,
  type Model,
} from 'mongoose';

export type PromotionStatus =
  | 'draft'
  | 'active'
  | 'inactive'
  | 'archived';

export type PromotionPlacement =
  | 'banner'
  | 'announcement'
  | 'both';

export interface IPromotionImage {
  url: string;
  publicId: string;
  altText: string;
}

export interface IPromotion extends Document {
  title: string;
  description: string;
  image: IPromotionImage | null;
  placement: PromotionPlacement;

  promotionalLink: string;
  buttonText: string;

  startDate: Date;
  endDate: Date;

  status: PromotionStatus;
  sortOrder: number;

  clickCount: number;

  createdBy: mongoose.Types.ObjectId;
  updatedBy?: mongoose.Types.ObjectId;
  publishedAt: Date | null;

  createdAt: Date;
  updatedAt: Date;
}

const PromotionImageSchema = new Schema<IPromotionImage>(
  {
    url: {
      type: String,
      required: true,
    },
    publicId: {
      type: String,
      required: true,
    },
    altText: {
      type: String,
      trim: true,
      default: '',
      maxlength: 200,
    },
  },
  { _id: false }
);

const PromotionSchema = new Schema<IPromotion>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },

    image: {
      type: PromotionImageSchema,
      default: null,
    },

    placement: {
      type: String,
      enum: ['banner', 'announcement', 'both'],
      default: 'banner',
      required: true,
    },

    promotionalLink: {
      type: String,
      trim: true,
      default: '',
      maxlength: 2000,
    },

    buttonText: {
      type: String,
      trim: true,
      default: 'Learn More',
      maxlength: 50,
    },

    startDate: {
      type: Date,
      required: true,
      index: true,
    },

    endDate: {
      type: Date,
      required: true,
      index: true,
    },

    status: {
      type: String,
      enum: ['draft', 'active', 'inactive', 'archived'],
      default: 'draft',
      index: true,
    },

    sortOrder: {
      type: Number,
      default: 0,
      min: 0,
      max: 100000,
    },

    clickCount: {
      type: Number,
      default: 0,
      min: 0,
    },

    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },

    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'User',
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

// Validate promotion schedule.
PromotionSchema.pre('validate', function () {
  if (
    this.startDate &&
    this.endDate &&
    this.endDate <= this.startDate
  ) {
    this.invalidate(
      'endDate',
      'The end date must be later than the start date.'
    );
  }

  if (
    (this.placement === 'banner' ||
      this.placement === 'both') &&
    !this.image
  ) {
    this.invalidate(
      'image',
      'A promotional image is required for banner promotions.'
    );
  }
});

// Efficient public promotion lookup.
PromotionSchema.index({
  status: 1,
  startDate: 1,
  endDate: 1,
  sortOrder: 1,
});

// Efficient administrative listing.
PromotionSchema.index({
  status: 1,
  sortOrder: 1,
  createdAt: -1,
});

const Promotion: Model<IPromotion> =
  mongoose.models.Promotion ||
  mongoose.model<IPromotion>(
    'Promotion',
    PromotionSchema
  );

export default Promotion;
