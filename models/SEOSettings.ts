import mongoose, { Schema } from 'mongoose';

const SeoPageSchema = new Schema(
  {
    path: { type: String, required: true, trim: true, maxlength: 250 },
    title: { type: String, default: '', trim: true, maxlength: 160 },
    description: { type: String, default: '', trim: true, maxlength: 320 },
    keywords: { type: [String], default: [] },
    canonicalPath: { type: String, default: '', trim: true, maxlength: 250 },
    noIndex: { type: Boolean, default: false },
    ogImage: { type: String, default: '', trim: true, maxlength: 2000 },
  },
  { _id: false }
);

const SeoRedirectSchema = new Schema(
  {
    fromPath: { type: String, required: true, trim: true, maxlength: 250 },
    toPath: { type: String, required: true, trim: true, maxlength: 250 },
    enabled: { type: Boolean, default: true },
  },
  { _id: false }
);

const SeoInternalLinkSchema = new Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 100 },
    path: { type: String, required: true, trim: true, maxlength: 250 },
    anchorText: { type: String, default: '', trim: true, maxlength: 160 },
  },
  { _id: false }
);

const SEOSettingsSchema = new Schema(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    siteUrl: { type: String, default: '', trim: true, maxlength: 500 },
    siteName: {
      type: String,
      default: 'PECE Sign and Seal | pirma.elektronika',
      trim: true,
      maxlength: 160,
    },
    defaultTitle: {
      type: String,
      default: 'PECE Sign and Seal | pirma.elektronika',
      trim: true,
      maxlength: 160,
    },
    defaultDescription: {
      type: String,
      default:
        'Professional Electronics Engineering Solutions | Sign, Seal & Technical Services. Explore PECE services, engineering documentation, project consultation, and quotation requests in the Philippines.',
      trim: true,
      maxlength: 320,
    },
    targetKeywords: { type: [String], default: [] },
    googleSiteVerification: { type: String, default: '', trim: true, maxlength: 300 },
    structuredData: { type: String, default: '', maxlength: 30000 },
    pages: { type: [SeoPageSchema], default: [] },
    redirects: { type: [SeoRedirectSchema], default: [] },
    internalLinks: { type: [SeoInternalLinkSchema], default: [] },
    sitemapAdditionalPaths: { type: [String], default: [] },
  },
  { timestamps: true, collection: 'seo_settings' }
);

const SEOSettings =
  mongoose.models.SEOSettings || mongoose.model('SEOSettings', SEOSettingsSchema);

export default SEOSettings;
