export interface SEOPageSetting {
  path: string;
  title: string;
  description: string;
  keywords: string[];
  canonicalPath: string;
  noIndex: boolean;
  ogImage: string;
}

export interface SEORedirectSetting {
  fromPath: string;
  toPath: string;
  enabled: boolean;
}

export interface SEOInternalLinkSetting {
  label: string;
  path: string;
  anchorText: string;
}

export interface SEOSettingsData {
  siteUrl: string;
  siteName: string;
  defaultTitle: string;
  defaultDescription: string;
  targetKeywords: string[];
  googleSiteVerification: string;
  structuredData: string;
  pages: SEOPageSetting[];
  redirects: SEORedirectSetting[];
  internalLinks: SEOInternalLinkSetting[];
  sitemapAdditionalPaths: string[];
}

export const DEFAULT_SEO_SETTINGS: SEOSettingsData = {
  siteUrl: '',
  siteName: 'PECE Sign and Seal | pirma.elektronika',
  defaultTitle: 'PECE Sign and Seal | pirma.elektronika',
  defaultDescription:
    'Professional Electronics Engineering Solutions | Sign, Seal & Technical Services. Explore PECE services, engineering documentation, project consultation, and quotation requests in the Philippines.',
  targetKeywords: [
    'PECE Sign and Seal Philippines',
    'Professional Electronics Engineer Philippines',
    'Electronics Engineering Services',
    'Engineering Documentation',
    'FDAS Sign and Seal',
    'CCTV Engineering Plans',
    'Telecommunications Engineering Plans',
    'LAN Network Design',
    'Fiber Optic Engineering',
  ],
  googleSiteVerification: '',
  structuredData: '',
  pages: [
    {
      path: '/',
      title: 'PECE Sign and Seal | pirma.elektronika',
      description:
        'Professional Electronics Engineering Solutions | Sign, Seal & Technical Services. Explore PECE services and request a quotation.',
      keywords: ['PECE Sign and Seal Philippines', 'Electronics Engineering Services'],
      canonicalPath: '/',
      noIndex: false,
      ogImage: '',
    },
    {
      path: '/quotation',
      title: 'Request a Quotation | PECE Sign and Seal',
      description:
        'Submit your project requirements and request a quotation from PECE Sign and Seal.',
      keywords: ['Electronics Engineering Quotation', 'PECE Quotation Request'],
      canonicalPath: '/quotation',
      noIndex: false,
      ogImage: '',
    },
    {
      path: '/appointment',
      title: 'Book an Appointment | PECE Sign and Seal',
      description:
        'Request a project consultation or appointment with PECE Sign and Seal.',
      keywords: ['PECE Appointment', 'Engineering Consultation'],
      canonicalPath: '/appointment',
      noIndex: false,
      ogImage: '',
    },
    {
      path: '/faqs',
      title: 'Frequently Asked Questions | PECE Sign and Seal',
      description:
        'Find answers to common questions about PECE Sign and Seal services, inquiries, quotations, and appointments.',
      keywords: ['PECE Sign and Seal FAQs'],
      canonicalPath: '/faqs',
      noIndex: false,
      ogImage: '',
    },
  ],
  redirects: [],
  internalLinks: [
    { label: 'Request a Quotation', path: '/quotation', anchorText: 'Get a Quotation' },
    { label: 'Book an Appointment', path: '/appointment', anchorText: 'Book an Appointment' },
    { label: 'Frequently Asked Questions', path: '/faqs', anchorText: 'FAQs' },
  ],
  sitemapAdditionalPaths: [],
};
