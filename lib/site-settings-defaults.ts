export interface SiteSettingsData {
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
  instagramUrl: string;
  linkedinUrl: string;
  youtubeUrl: string;
  whatsappUrl: string;
  googleBusinessUrl: string;
}

export const DEFAULT_SITE_SETTINGS: SiteSettingsData = {
  businessName: 'PECE Sign and Seal | pirma.elektronika',
  brandShortName: 'PECE',
  brandSubtitle: 'SIGN & SEAL',
  tagline:
    'Professional Electronics Engineering Solutions | Sign, Seal & Technical Services',

  businessEmail: '',
  phoneNumber: '',
  businessAddress: '',
  businessHours: '',

  aboutHeading:
    'Technical expertise meets professional service.',

  aboutParagraphOne:
    'PECE Sign and Seal | pirma.elektronika is a professional engineering services platform focused on electronics engineering solutions, sign-and-seal services, and technical support.',

  aboutParagraphTwo:
    'We aim to make project inquiries, documentation, quotation requests, and transaction coordination more convenient through an organized digital experience.',

  contactHeading: "Let's build something precise.",

  contactDescription:
    'Get in touch with us for service inquiries, project requirements, and quotation requests.',

  footerDescription:
    'Professional Electronics Engineering Solutions\nSign, Seal & Technical Services',

  facebookUrl: '',
  messengerUrl: '',
  instagramUrl: '',
  linkedinUrl: '',
  youtubeUrl: '',
  whatsappUrl: '',
  googleBusinessUrl: '',
};