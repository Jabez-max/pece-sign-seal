'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  ChevronDown,
  CircleHelp,
  LoaderCircle,
  Search,
} from 'lucide-react';

type FAQItem = {
  id: string;
  question: string;
  answer: string;
  category: string;
  sortOrder: number;
};

export default function FAQsPage() {
  const [faqs, setFaqs] = useState<FAQItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadFAQs() {
      try {
        const response = await fetch('/api/public/faqs', {
          cache: 'no-store',
          signal: controller.signal,
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error(result.error || 'Unable to load FAQs.');
        }

        setFaqs(Array.isArray(result.faqs) ? result.faqs : []);
        setLoadError('');
      } catch (error) {
        if (controller.signal.aborted) return;

        console.error('Public FAQ request failed:', error);
        setLoadError('We could not load the FAQs right now. Please try again.');
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadFAQs();

    return () => controller.abort();
  }, []);

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(faqs.map((faq) => faq.category))).sort()],
    [faqs]
  );

  const filteredFAQs = useMemo(() => {
    const term = search.trim().toLowerCase();

    return faqs.filter((faq) => {
      const matchesCategory =
        category === 'All' || faq.category === category;

      const matchesSearch =
        !term ||
        faq.question.toLowerCase().includes(term) ||
        faq.answer.toLowerCase().includes(term);

      return matchesCategory && matchesSearch;
    });
  }, [faqs, search, category]);

  return (
    <main className="min-h-screen bg-[#DCE6F0] text-slate-900">
      {/* Navigation */}
      <header className="border-b border-slate-200 bg-[#F8FAFC]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-8">
          <Link
            href="/"
            aria-label="PECE Sign and Seal home"
            className="flex items-center"
          >
            <img
              src="/pece-pirma-elektronika-logo.png"
              alt="Pirma Elektronika - PECE Sign and Seal"
              className="h-12 w-auto max-w-[190px] object-contain"
            />
          </Link>

          <nav className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm font-semibold text-slate-600">
            <Link href="/" className="transition hover:text-blue-700">
              Home
            </Link>

            <Link
              href="/#services"
              className="transition hover:text-blue-700"
            >
              Services
            </Link>

            <Link
              href="/faqs"
              aria-current="page"
              className="text-blue-700"
            >
              FAQs
            </Link>

            <Link
              href="/appointment"
              className="transition hover:text-blue-700"
            >
              Appointments
            </Link>
          </nav>

          <Link
            href="/quotation"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-blue-800"
          >
            Get a Quotation
            <ArrowUpRight size={16} />
          </Link>
        </div>
      </header>

      {/* PECE Blue FAQ Hero */}
      <section className="relative overflow-hidden border-b border-[#174879] bg-gradient-to-br from-[#2E6FAF] via-[#245E99] to-[#174879] px-5 py-16 text-white sm:py-20">
        {/* Decorative circles */}
        <div className="pointer-events-none absolute -right-24 -top-32 h-80 w-80 rounded-full border border-white/15" />

        <div className="pointer-events-none absolute -right-10 -top-16 h-52 w-52 rounded-full border border-white/15" />

        <div className="pointer-events-none absolute -bottom-40 -left-24 h-80 w-80 rounded-full border border-white/10" />

        <div className="relative mx-auto max-w-5xl text-center">
          <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-white/25 bg-white/10 text-white shadow-lg backdrop-blur-sm">
            <CircleHelp size={28} />
          </div>

          <p className="text-xs font-bold uppercase tracking-[0.24em] text-[#F5D58A]">
            Customer Help Center
          </p>

          <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-white sm:text-5xl">
            Frequently Asked Questions
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-blue-50/90 sm:text-base">
            Find helpful information about our engineering services, inquiry
            process, quotations, and appointments.
          </p>

          {/* Search */}
          <div className="mx-auto mt-8 flex max-w-xl items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-slate-500 shadow-md shadow-slate-200/60 transition focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-100">
            <Search size={19} className="shrink-0 text-slate-500" />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search for a question..."
              aria-label="Search frequently asked questions"
              className="w-full bg-transparent text-sm text-slate-900 outline-none placeholder:text-slate-400"
            />
          </div>
        </div>
      </section>

      {/* FAQ Content */}
      <section className="bg-gradient-to-b from-[#DCE6F0] via-[#E5ECF4] to-[#D6E1EC] px-5 py-12 sm:py-16">
        <div className="mx-auto max-w-5xl">
        {!loading && !loadError && faqs.length > 0 && (
          <div className="mb-7 flex flex-wrap justify-center gap-2">
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setCategory(item)}
                className={`rounded-full px-4 py-2 text-xs font-bold transition ${
                  category === item
                    ? 'bg-blue-700 text-white shadow-md shadow-blue-950/10'
                    : 'border border-[#C8D6E5] bg-[#F8FBFF] text-slate-700 hover:border-blue-300 hover:text-blue-700'
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        )}

        {loading ? (
          <div className="flex min-h-48 items-center justify-center gap-3 text-sm font-medium text-slate-500">
            <LoaderCircle className="animate-spin" size={20} />
            Loading FAQs...
          </div>
        ) : loadError ? (
          <div className="rounded-2xl border border-red-200 bg-[#FFF7F7] p-8 text-center text-sm text-red-700">
            {loadError}
          </div>
        ) : filteredFAQs.length === 0 ? (
          <div className="rounded-2xl border border-[#C4D4E4] bg-gradient-to-br from-[#F8FBFF] to-[#E5EEF7] px-6 py-12 text-center shadow-md shadow-[#7895B3]/10">
            <CircleHelp className="mx-auto text-slate-300" size={34} />

            <h2 className="mt-4 text-lg font-bold text-slate-800">
              {faqs.length === 0
                ? 'FAQs are being prepared'
                : 'No matching questions found'}
            </h2>

            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500">
              {faqs.length === 0
                ? 'Our team is preparing answers to common customer questions. Please contact us or send an inquiry for assistance.'
                : 'Try another keyword or choose a different category.'}
            </p>

            {faqs.length === 0 && (
              <Link
                href="/quotation"
                className="mt-6 inline-flex items-center gap-2 rounded-lg bg-[#E2B84B] px-5 py-3 text-sm font-bold text-[#102A46] transition hover:bg-[#F0C967]"
              >
                Send an Inquiry
                <ArrowRight size={16} />
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredFAQs.map((faq, index) => {
              const isOpen = openId === faq.id;

              return (
                <article
                  key={faq.id}
                  className={`overflow-hidden rounded-xl border bg-[#F8FBFF] shadow-sm transition ${
                    isOpen
                      ? 'border-blue-200 shadow-blue-950/5'
                      : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setOpenId(isOpen ? null : faq.id)}
                    aria-expanded={isOpen}
                    aria-controls={`faq-answer-${faq.id}`}
                    className="flex w-full items-center justify-between gap-5 px-5 py-5 text-left sm:px-6"
                  >
                    <span className="flex min-w-0 items-start gap-4">
                      <span className="mt-0.5 text-xs font-extrabold tracking-wider text-blue-600">
                        {String(index + 1).padStart(2, '0')}
                      </span>

                      <span>
                        <span className="block text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600">
                          {faq.category}
                        </span>

                        <span className="mt-1.5 block text-sm font-bold leading-6 text-slate-900 sm:text-base">
                          {faq.question}
                        </span>
                      </span>
                    </span>

                    <ChevronDown
                      size={19}
                      className={`shrink-0 text-slate-400 transition-transform ${
                        isOpen ? 'rotate-180 text-blue-700' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div
                      id={`faq-answer-${faq.id}`}
                      className="border-t border-[#DCE6F0] bg-[#F0F5FA] px-5 py-5 pl-14 sm:px-6 sm:pl-[4.5rem]"
                    >
                      <p className="whitespace-pre-line text-sm leading-7 text-slate-600">
                        {faq.answer}
                      </p>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
        </div>
      </section>

      {/* RELATED PAGES / INTERNAL LINKS */}
      <section
        aria-labelledby="faq-related-links-heading"
        className="border-t border-[#C8D6E5] bg-[#EAF0F6] px-5 py-12 sm:py-14"
      >
        <div className="mx-auto max-w-5xl">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-blue-700">
              Explore PECE
            </p>
            <h2
              id="faq-related-links-heading"
              className="mt-2 text-2xl font-extrabold text-slate-900"
            >
              Helpful pages for your next step
            </h2>
            <p className="mt-3 text-sm leading-6 text-slate-600">
              Learn more about our engineering services, review a service detail,
              or send your project requirements to our team.
            </p>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-3">
            <Link
              href="/#services"
              className="group rounded-xl border border-[#C8D6E5] bg-[#F8FBFF] p-5 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">
                Engineering Services
              </span>
              <span className="mt-2 block text-base font-bold text-slate-900">
                Explore Our Services
              </span>
              <span className="mt-2 block text-sm leading-6 text-slate-600">
                Browse the engineering services and technical solutions featured on our homepage.
              </span>
              <span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-blue-700 group-hover:text-blue-900">
                View Services <ArrowUpRight size={16} />
              </span>
            </Link>

            <Link
              href="/services/sign-seal-for-fdas-751c81"
              className="group rounded-xl border border-[#C8D6E5] bg-[#F8FBFF] p-5 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">
                Featured Service
              </span>
              <span className="mt-2 block text-base font-bold text-slate-900">
                FDAS Sign &amp; Seal
              </span>
              <span className="mt-2 block text-sm leading-6 text-slate-600">
                Read about the professional engineering service for Fire Detection and Alarm Systems.
              </span>
              <span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-blue-700 group-hover:text-blue-900">
                View Service Details <ArrowUpRight size={16} />
              </span>
            </Link>

            <Link
              href="/quotation"
              className="group rounded-xl border border-[#C8D6E5] bg-[#F8FBFF] p-5 shadow-sm transition hover:-translate-y-1 hover:border-blue-300 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <span className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">
                Project Inquiry
              </span>
              <span className="mt-2 block text-base font-bold text-slate-900">
                Request a Quotation
              </span>
              <span className="mt-2 block text-sm leading-6 text-slate-600">
                Share your project scope and requirements so our team can review your inquiry.
              </span>
              <span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-blue-700 group-hover:text-blue-900">
                Get a Quotation <ArrowUpRight size={16} />
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Contact Section */}
      <section className="border-t border-slate-700 bg-[#123B68] px-5 py-12">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-5 text-center sm:flex-row sm:text-left">
          <div>
            <h2 className="text-xl font-extrabold text-white">
              Still have questions?
            </h2>

            <p className="mt-2 text-sm text-slate-300">
              Contact our team or send your project details for review.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <Link
              href="/appointment"
              className="rounded-lg border border-white/30 px-5 py-3 text-sm font-bold text-white transition hover:bg-white/10"
            >
              Book an Appointment
            </Link>

            <Link
              href="/quotation"
              className="inline-flex items-center gap-2 rounded-lg bg-[#E2B84B] px-5 py-3 text-sm font-bold text-[#102A46] transition hover:bg-[#F0C967]"
            >
              Get a Quotation
              <ArrowUpRight size={16} />
            </Link>
          </div>
        </div>
      </section>

      {/* PECE Deep Navy Footer */}
      <footer className="border-t border-slate-700 bg-[#081B30] px-5 py-6 text-center text-xs text-slate-300">
        © PECE Sign and Seal | pirma.elektronika. All rights reserved.
      </footer>
    </main>
  );
}