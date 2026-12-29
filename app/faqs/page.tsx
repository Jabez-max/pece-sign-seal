
import type { Metadata } from 'next';

import { buildPageMetadata } from '@/lib/seo-settings';
import FAQsPage from './FAQsPage';

/* =========================================
   FAQ PAGE SEO
   Managed through Admin > SEO Management.
   Page Path: /faqs
========================================= */

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata(
    '/faqs',
    'Frequently Asked Questions | PECE Sign and Seal',
    'Find answers to common questions about PECE Sign and Seal services, electronics engineering plans, inquiries, quotations, appointments, and project coordination.'
  );
}

export default function FAQsRoute() {
  return <FAQsPage />;
}
