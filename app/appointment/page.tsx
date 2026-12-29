
import type { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, CalendarCheck2 } from 'lucide-react';

import { buildPageMetadata } from '@/lib/seo-settings';

import AppointmentRequestForm from './AppointmentRequestForm';

/* =========================================
   APPOINTMENT PAGE SEO
   Managed through Admin > SEO Management.
   Page Path: /appointment
========================================= */

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata(
    '/appointment',
    'Request an Appointment | PECE Sign and Seal',
    'Request a project consultation, site inspection, or engineering document schedule with PECE Sign and Seal. Submit your preferred date and time for coordination with our team.'
  );
}

export default function AppointmentPage() {
  return (
    <main className="relative isolate min-h-screen overflow-hidden bg-[radial-gradient(ellipse_at_top_left,_rgba(37,99,235,0.20),_transparent_42%),radial-gradient(ellipse_at_bottom_right,_rgba(14,165,233,0.14),_transparent_38%),linear-gradient(135deg,#061326_0%,#081a32_48%,#071327_100%)] py-10 sm:py-16">
      {/* Decorative background glows */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-32 top-40 h-80 w-80 rounded-full bg-blue-500/10 blur-3xl"
      />

      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 bottom-20 h-96 w-96 rounded-full bg-cyan-400/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-4xl px-4 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-sm font-semibold text-blue-100 transition hover:border-blue-300/40 hover:bg-white/10 hover:text-white"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to homepage
        </Link>

        <section className="mt-6 overflow-hidden rounded-2xl border border-blue-200/15 bg-white shadow-[0_24px_80px_rgba(0,0,0,0.35)]">
          <div className="relative overflow-hidden bg-[linear-gradient(120deg,#071327_0%,#0b1d38_58%,#102b4d_100%)] px-6 py-8 text-white sm:px-9">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full border border-blue-300/10"
            />

            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-5 -top-12 h-44 w-44 rounded-full border border-cyan-300/10"
            />

            <div className="relative">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-blue-300/20 bg-blue-500/15 text-blue-200 shadow-inner shadow-blue-300/10">
                <CalendarCheck2 className="h-6 w-6" />
              </div>

              <p className="mt-5 text-xs font-bold uppercase tracking-[0.2em] text-blue-200">
                Scheduling &amp; appointment request
              </p>

              <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">
                Let&apos;s schedule a consultation.
              </h1>

              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
                Send your preferred date and time for a project consultation,
                site inspection, or engineering document deadline. Our team
                will review availability and confirm with you.
              </p>
            </div>
          </div>

          {/* Keep the form surface light for clear field readability. */}
          <div className="bg-white p-6 sm:p-9">
            <AppointmentRequestForm />
          </div>
        </section>

        <p className="mt-5 text-center text-xs leading-5 text-slate-400">
          PECE Sign and Seal | pirma.elektronika
        </p>
      </div>
    </main>
  );
}
