import mongoose, {
  Schema,
  type Document,
  type Model,
} from 'mongoose';

export interface ISiteSettings extends Document {
  key: string;

  businessName: string;
  brandShortName: string;
  brandSubtitle: string;
  tagline: string;

  businessEmail: string;
  phoneNumber: string;
  businessAddress: string;
  businessHours: string;

  aboutHeading: string;
  aboutParagraphOne: string;
  aboutParagraphTwo: string;

  contactHeading: string;
  contactDescription: string;
  footerDescription: string;

  // Social Media and Business Links
  facebookUrl: string;
  messengerUrl: string;
  googleBusinessUrl: string;
  instagramUrl: string;
  linkedinUrl: string;
  youtubeUrl: string;
  whatsappUrl: string;

  createdAt: Date;
  updatedAt: Date;
}

const SiteSettingsSchema = new Schema<ISiteSettings>(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: 'main',
    },

    businessName: { type: String, default: '' },
    brandShortName: { type: String, default: '' },
    brandSubtitle: { type: String, default: '' },
    tagline: { type: String, default: '' },

    businessEmail: { type: String, default: '' },
    phoneNumber: { type: String, default: '' },
    businessAddress: { type: String, default: '' },
    businessHours: { type: String, default: '' },

    aboutHeading: { type: String, default: '' },
    aboutParagraphOne: { type: String, default: '' },
    aboutParagraphTwo: { type: String, default: '' },

    contactHeading: { type: String, default: '' },
    contactDescription: { type: String, default: '' },
    footerDescription: { type: String, default: '' },

    // Social Media and Business Links
    facebookUrl: { type: String, default: '' },
    messengerUrl: { type: String, default: '' },
    googleBusinessUrl: { type: String, default: '' },
    instagramUrl: { type: String, default: '' },
    linkedinUrl: { type: String, default: '' },
    youtubeUrl: { type: String, default: '' },
    whatsappUrl: { type: String, default: '' },
  },
  {
    timestamps: true,
  }
);

const SiteSettings: Model<ISiteSettings> =
  mongoose.models.SiteSettings ||
  mongoose.model<ISiteSettings>(
    'SiteSettings',
    SiteSettingsSchema
  );

export default SiteSettings;