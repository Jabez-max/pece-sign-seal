
'use client';

import { useEffect, useState } from 'react';
import {
  MessageSquareQuote,
  Star,
  Quote,
} from 'lucide-react';

interface PublicTestimonial {
  id: string;
  customerName: string;
  customerRole: string;
  message: string;
  rating: number;
  serviceCategory: string;
  publishedAt: string | null;
}

export default function PublicTestimonialsSection() {
  const [testimonials, setTestimonials] = useState<
    PublicTestimonial[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;

    const controller = new AbortController();

    async function loadTestimonials() {
      setLoading(true);
      setError('');

      try {
        const response = await fetch(
          '/api/public/testimonials',
          {
            method: 'GET',
            cache: 'no-store',
            signal: controller.signal,
          }
        );

        const result = await response.json().catch(() => null);

        if (!active) return;

        if (!response.ok || !result?.success) {
          throw new Error(
            result?.error || 'Unable to load testimonials.'
          );
        }

        setTestimonials(
          Array.isArray(result.testimonials)
            ? result.testimonials
            : []
        );
      } catch (err) {
        if (!active || controller.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load testimonials.'
        );
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void loadTestimonials();

    return () => {
      active = false;
      controller.abort();
    };
  }, [retryCount]);

  return (
    <section
      id="testimonials"
      className="section-padding bg-[#f4f7fb]"
    >
      <div className="container mx-auto max-w-7xl px-5 sm:px-8">

        {/* SECTION HEADER */}
        <div className="mb-12 flex flex-col justify-between gap-5 md:flex-row md:items-end">

          <div>
            <div className="section-label">
              <span>CLIENT FEEDBACK</span>
              <div />
            </div>

            <h2 className="mt-4 text-3xl font-bold leading-tight text-[#071327] sm:text-4xl">
              Experiences built on
              <span className="block text-blue-600">
                trust and service.
              </span>
            </h2>

            <p className="mt-4 max-w-xl text-sm leading-7 text-slate-600">
              Read feedback shared by customers who have
              authorized their testimonials for public display.
            </p>
          </div>

          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3">
            <div className="grid h-10 w-10 place-items-center rounded-lg bg-blue-50 text-blue-600">
              <MessageSquareQuote size={20} />
            </div>

            <div>
              <strong className="block text-sm text-slate-900">
                Customer Feedback
              </strong>

              <span className="text-[10px] uppercase tracking-wider text-slate-400">
                Approved testimonials
              </span>
            </div>
          </div>
        </div>

        {/* LOADING */}
        {loading ? (
          <div className="rounded-xl border border-slate-200 bg-white p-12 text-center">
            <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />

            <p className="mt-4 text-sm text-slate-500">
              Loading customer feedback...
            </p>
          </div>
        ) : error ? (

          /* ERROR */
          <div className="rounded-xl border border-red-200 bg-white p-10 text-center">
            <p className="text-sm font-semibold text-slate-800">
              Unable to load customer testimonials.
            </p>

            <p className="mt-2 text-xs text-slate-500">
              {error}
            </p>

            <button
              type="button"
              onClick={() =>
                setRetryCount((current) => current + 1)
              }
              className="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-700"
            >
              Try Again
            </button>
          </div>
        ) : testimonials.length === 0 ? (

          /* EMPTY STATE */
          <div className="rounded-xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">

            <div className="mx-auto grid h-16 w-16 place-items-center rounded-2xl bg-blue-50 text-blue-600">
              <MessageSquareQuote size={30} />
            </div>

            <h3 className="mt-5 text-lg font-bold text-slate-900">
              Customer feedback will appear here.
            </h3>

            <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-500">
              Testimonials will be displayed after genuine
              customer feedback has been received, authorized,
              reviewed, and approved for public viewing.
            </p>

          </div>
        ) : (

          /* TESTIMONIAL CARDS */
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">

            {testimonials.map((item) => (
              <article
                key={item.id}
                className="group relative flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl"
              >

                <div className="absolute right-5 top-5 text-blue-100 transition group-hover:text-blue-200">
                  <Quote size={36} fill="currentColor" />
                </div>

                {/* RATING */}
                <div
                  className="mb-5 flex items-center gap-1 text-amber-400"
                  aria-label={`${item.rating} out of 5 stars`}
                >
                  {Array.from(
                    { length: 5 },
                    (_, index) => (
                      <Star
                        key={index}
                        size={16}
                        fill={
                          index < item.rating
                            ? 'currentColor'
                            : 'none'
                        }
                        className={
                          index < item.rating
                            ? 'text-amber-400'
                            : 'text-slate-200'
                        }
                      />
                    )
                  )}
                </div>

                {/* MESSAGE */}
                <blockquote className="flex-1 text-sm leading-7 text-slate-600">
                  “{item.message}”
                </blockquote>

                {/* SERVICE CATEGORY */}
                {item.serviceCategory && (
                  <div className="mt-5">
                    <span className="inline-flex rounded-full bg-blue-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-blue-700">
                      {item.serviceCategory}
                    </span>
                  </div>
                )}

                {/* CUSTOMER */}
                <div className="mt-6 flex items-center gap-3 border-t border-slate-100 pt-5">

                  <div className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#071327] text-sm font-bold text-white">
                    {item.customerName
                      .trim()
                      .charAt(0)
                      .toUpperCase()}
                  </div>

                  <div className="min-w-0">
                    <strong className="block truncate text-sm font-bold text-slate-900">
                      {item.customerName}
                    </strong>

                    {item.customerRole && (
                      <span className="mt-1 block truncate text-xs text-slate-500">
                        {item.customerRole}
                      </span>
                    )}

                    <span className="mt-1 block text-[9px] font-bold uppercase tracking-widest text-emerald-700">
                      Approved Customer Feedback
                    </span>
                  </div>

                </div>

              </article>
            ))}

          </div>
        )}

        {/* PRIVACY NOTICE */}
        <p className="mt-8 text-center text-[11px] leading-6 text-slate-500">
          Testimonials are displayed with customer permission
          and administrator approval. Names and other identifying
          details are limited to the information authorized
          for public display.
        </p>

      </div>
    </section>
  );
}
