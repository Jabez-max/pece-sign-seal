
import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';

import {
  ArrowLeft,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  ShieldCheck,
} from 'lucide-react';

import { buildPageMetadata } from '@/lib/seo-settings';

import QuotationForm from './QuotationForm';

/* =========================================
   QUOTATION PAGE SEO
   Managed through Admin > SEO Management.
   Page Path: /quotation
========================================= */

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata(
    '/quotation',
    'Get a Quotation | PECE Sign and Seal',
    'Submit your electronics engineering project inquiry and request a quotation from PECE Sign and Seal. Share your project requirements and coordinate with our team.'
  );
}

interface QuotationPageProps {
  searchParams: Promise<{
    service?: string | string[];
  }>;
}

/* =========================================
   ASYNC QUOTATION FORM
   Reads searchParams inside Suspense.
========================================= */

async function QuotationFormContent({
  searchParams,
}: QuotationPageProps) {
  const params = await searchParams;

  const serviceValue = Array.isArray(params.service)
    ? params.service[0] ?? ''
    : params.service ?? '';

  const preselectedService = serviceValue
    .trim()
    .slice(0, 120);

  return (
    <QuotationForm
      preselectedService={preselectedService}
    />
  );
}

/* =========================================
   FORM LOADING FALLBACK
========================================= */

function QuotationFormLoading() {
  return (
    <div
      className="flex min-h-[350px] flex-col items-center justify-center rounded-xl border border-slate-200 bg-white p-8 text-center"
      role="status"
      aria-live="polite"
    >
      <div className="h-9 w-9 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />

      <p className="mt-4 text-sm font-semibold text-slate-700">
        Loading quotation form...
      </p>

      <p className="mt-1 text-xs text-slate-400">
        Preparing your project inquiry.
      </p>
    </div>
  );
}

/* =========================================
   MAIN QUOTATION PAGE
========================================= */

export default function QuotationPage({
  searchParams,
}: QuotationPageProps) {
  return (
    <main className="quotation-page">
      {/* HEADER */}
      <header className="quotation-page-header">
        <div className="quote-container quote-header-inner">
          <Link
            href="/"
            className="quote-brand"
            aria-label="Pirma Elektronika - PECE Sign and Seal home"
          >
            <img
              src="/pece-pirma-elektronika-logo.png"
              alt="Pirma Elektronika - PECE Sign and Seal"
              className="h-12 w-auto max-w-[190px] object-contain"
            />
          </Link>

          <Link href="/" className="quote-back-link">
            <ArrowLeft size={15} />
            Back to Website
          </Link>
        </div>
      </header>

      {/* HERO */}
      <section className="quote-hero">
        <div className="quote-container">
          <div className="quote-eyebrow">
            <span className="status-dot" />
            PROJECT INQUIRY AND QUOTATION
          </div>

          <h1>
            Let&apos;s discuss
            <br />
            <span>your project.</span>
          </h1>

          <p>
            Provide your project details and engineering
            requirements. Our team can review your inquiry
            and coordinate the next steps.
          </p>

          <div className="quote-breadcrumb">
            <Link href="/">Home</Link>
            <span>/</span>
            <strong>Get a Quotation</strong>
          </div>
        </div>
      </section>

      {/* MAIN QUOTATION SECTION */}
      <section className="quote-main-section">
        <div className="quote-container quote-layout">
          {/* QUOTATION FORM */}
          <div className="quote-form-card">
            <div className="quote-form-heading">
              <div className="quote-heading-icon">
                <ClipboardList size={23} />
              </div>

              <div>
                <span>START YOUR INQUIRY</span>
                <h2>Project Information</h2>
                <p>
                  Fields marked with * are required.
                </p>
              </div>
            </div>

            {/* SEARCH PARAMS INSIDE SUSPENSE */}
            <Suspense fallback={<QuotationFormLoading />}>
              <QuotationFormContent
                searchParams={searchParams}
              />
            </Suspense>
          </div>

          {/* SIDEBAR */}
          <aside className="quote-sidebar">
            {/* WHAT HAPPENS NEXT */}
            <div className="quote-sidebar-card">
              <div className="quote-sidebar-icon">
                <FileCheck2 size={25} />
              </div>

              <span>WHAT HAPPENS NEXT?</span>
              <h3>
                A clear process from inquiry to coordination.
              </h3>

              <div className="quote-steps">
                <div>
                  <span>01</span>
                  <section>
                    <strong>Inquiry Submission</strong>
                    <p>Send your project requirements.</p>
                  </section>
                </div>

                <div>
                  <span>02</span>
                  <section>
                    <strong>Requirement Review</strong>
                    <p>Your inquiry is reviewed by the team.</p>
                  </section>
                </div>

                <div>
                  <span>03</span>
                  <section>
                    <strong>Quotation Process</strong>
                    <p>Scope and pricing are coordinated.</p>
                  </section>
                </div>
              </div>
            </div>

            {/* PRIVACY NOTICE */}
            <div className="quote-privacy-card">
              <ShieldCheck size={24} />
              <h3>Confidential Information</h3>
              <p>
                Supporting documents and customer information
                are intended for authorized project personnel.
                They will not be displayed publicly without
                appropriate authorization.
              </p>
            </div>

            {/* PROFESSIONAL DISCLAIMER */}
            <div className="quote-sidebar-note">
              <CheckCircle2 size={16} />
              <span>
                Submission does not automatically mean
                project approval or professional sign-and-seal
                authorization.
              </span>
            </div>
          </aside>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="quote-footer">
        <div className="quote-container">
          © 2026 PECE Sign and Seal | pirma.elektronika
        </div>
      </footer>
    </main>
  );
}
