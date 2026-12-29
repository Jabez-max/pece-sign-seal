
'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';

import type { LucideIcon } from 'lucide-react';

import {
  ArrowUpRight,
  AudioLines,
  BriefcaseBusiness,
  Cable,
  Camera,
  CarFront,
  Check,
  FileCheck,
  Flame,
  HeartPulse,
  LoaderCircle,
  Network,
  Sun,
} from 'lucide-react';

// ===========================================
// TYPES
// ===========================================

interface PublicServiceMedia {
  url: string;
  resourceType: 'image' | 'video';
  altText: string;
}

interface PublicService {
  id: string;
  title: string;
  slug: string;
  description: string;
  media: PublicServiceMedia | null;
  relatedDocumentations: string[];
  sortOrder: number;
}

// ===========================================
// SERVICE ICON MAPPING
// ===========================================

function getServiceIcon(title: string): LucideIcon {
  const value = title.toLowerCase();

  if (/\b(fd|fdas|fire|alarm)\b/.test(value)) {
    return Flame;
  }

  if (/\b(cctv|camera|surveillance)\b/.test(value)) {
    return Camera;
  }

  if (/\b(solar|photovoltaic|solar pv)\b/.test(value)) {
    return Sun;
  }

  if (/\b(ev|electric vehicle|charging)\b/.test(value)) {
    return CarFront;
  }

  if (/\b(audio|sound|speaker)\b/.test(value)) {
    return AudioLines;
  }

  if (/\b(data|network|lan|structured cabling)\b/.test(value)) {
    return Network;
  }

  if (/\b(biomed|bio-med|medical|biomedical)\b/.test(value)) {
    return HeartPulse;
  }

  if (/\b(fiber|fibre|optics|optical)\b/.test(value)) {
    return Cable;
  }

  return FileCheck;
}

// ===========================================
// MAIN PUBLIC SERVICES SECTION
// ===========================================

export default function PublicServicesSection() {
  const [services, setServices] = useState<PublicService[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // ===========================================
  // LOAD PUBLISHED SERVICES
  // ===========================================

  useEffect(() => {
    let mounted = true;

    const controller = new AbortController();

    async function loadServices() {
      try {
        const response = await fetch('/api/public/services', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });

        const result = await response.json();

        if (!response.ok || !result.success) {
          throw new Error('Unable to load services.');
        }

        if (mounted) {
          const publishedServices: PublicService[] =
            Array.isArray(result.services)
              ? result.services
              : [];

          setServices(
            [...publishedServices].sort(
              (a, b) => a.sortOrder - b.sortOrder
            )
          );

          setLoadError(false);
        }
      } catch (error) {
        if (!mounted || controller.signal.aborted) return;

        console.error(
          'Public services loading error:',
          error
        );

        setLoadError(true);
        setServices([]);
      } finally {
        if (mounted) {
          setLoading(false);
        }
      }
    }

    void loadServices();

    return () => {
      mounted = false;
      controller.abort();
    };
  }, []);

  // ===========================================
  // UI
  // ===========================================

  return (
    <>
      <section
        className="services-section section-padding"
        id="services"
      >
        <div className="container">

          {/* SECTION HEADING */}
          <div className="section-heading">

            <div>

              <div className="section-label">
                <span>01 / WHAT WE DO</span>
                <div />
              </div>

              <h2>
                Our Engineering
                <span> Services.</span>
              </h2>

              <p>
                Explore our professional sign-and-seal services,
                technical solutions, and related engineering documentation.
              </p>

            </div>

            <Link
              href="/quotation"
              className="button-outline"
            >
              Discuss Your Project
              <ArrowUpRight size={17} />
            </Link>

          </div>

          {/* LOADING */}
          {loading && (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-200 bg-white py-16 text-center">

              <LoaderCircle
                size={32}
                className="animate-spin text-blue-600"
              />

              <p className="mt-3 text-sm text-slate-500">
                Loading engineering services...
              </p>

            </div>
          )}

          {/* ERROR */}
          {!loading && loadError && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-center">

              <p className="text-sm font-semibold text-red-700">
                Unable to load services at this time.
              </p>

              <p className="mt-1 text-xs text-red-600">
                Please refresh the page or contact the website administrator.
              </p>

            </div>
          )}

          {/* EMPTY STATE */}
          {!loading && !loadError && services.length === 0 && (
            <div className="rounded-xl border border-slate-200 bg-white px-5 py-16 text-center">

              <BriefcaseBusiness
                size={42}
                strokeWidth={1.3}
                className="mx-auto text-slate-300"
              />

              <h3 className="mt-4 text-lg font-bold text-slate-800">
                Our services are being updated.
              </h3>

              <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-slate-500">
                Please check back soon for our latest engineering
                sign-and-seal services and documentation offerings.
              </p>

            </div>
          )}

          {/* PUBLISHED SERVICE CARDS */}
          {!loading && !loadError && services.length > 0 && (
            <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">

              {services.map((service, index) => {
                const Icon = getServiceIcon(service.title);

                const documentations =
                  service.relatedDocumentations ?? [];

                return (
                  <article
                    key={service.id}
                    className="service-card-enter group flex h-full flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-2 hover:border-blue-200 hover:shadow-xl"
                    style={{
                      animationDelay: `${index * 100}ms`,
                    }}
                  >

                    {/* SERVICE MEDIA */}
                    <div className="relative aspect-[16/10] overflow-hidden bg-[#071327]">

                      {service.media?.resourceType === 'video' ? (
                        <video
                          src={service.media.url}
                          className="pointer-events-none h-full w-full object-cover transition duration-700 group-hover:scale-110"
                          autoPlay
                          muted
                          loop
                          playsInline
                          preload="metadata"
                          aria-label={`${service.title} service video`}
                        />
                      ) : service.media?.url ? (
                        <img
                          src={service.media.url}
                          alt={service.media.altText || service.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition duration-700 group-hover:scale-110"
                        />
                      ) : (
                        <div className="grid h-full w-full place-items-center text-white">
                          <Icon
                            size={55}
                            strokeWidth={1.2}
                          />
                        </div>
                      )}

                      {/* SERVICE NUMBER */}
                      <span className="absolute left-4 top-4 rounded-md bg-[#071327]/90 px-3 py-1.5 text-[10px] font-bold tracking-wider text-white backdrop-blur-sm">
                        SERVICE {String(index + 1).padStart(2, '0')}
                      </span>

                      {/* SERVICE ICON */}
                      <div className="absolute bottom-4 right-4 grid h-11 w-11 place-items-center rounded-xl border border-white/30 bg-white/90 text-blue-700 shadow-lg backdrop-blur-sm transition duration-300 group-hover:scale-110 group-hover:bg-blue-600 group-hover:text-white">
                        <Icon size={23} />
                      </div>

                    </div>

                    {/* SERVICE DETAILS */}
                    <div className="flex flex-1 flex-col p-6">

                      <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600">
                        PROFESSIONAL SIGN & SEAL
                      </span>

                      <h3 className="mt-2 text-lg font-bold text-slate-900 transition group-hover:text-blue-700">
                        {service.title}
                      </h3>

                      <p className="mt-3 flex-1 whitespace-pre-line text-sm leading-6 text-slate-600">
                        {service.description}
                      </p>

                      {/* DOCUMENTATION PREVIEW */}
                      {documentations.length > 0 && (
                        <div className="mt-5 border-t border-slate-100 pt-4">

                          <h4 className="mb-3 flex items-center gap-2 text-xs font-bold text-slate-800">
                            <FileCheck
                              size={16}
                              className="text-blue-600"
                            />

                            Related Documentations
                          </h4>

                          <ul className="space-y-2">
                            {documentations
                              .slice(0, 3)
                              .map((document) => (
                                <li
                                  key={document}
                                  className="flex items-start gap-2 text-xs leading-5 text-slate-600"
                                >
                                  <Check
                                    size={14}
                                    className="mt-0.5 shrink-0 text-emerald-600"
                                  />

                                  <span>{document}</span>
                                </li>
                              ))}
                          </ul>

                          {documentations.length > 3 && (
                            <p className="mt-2 text-[10px] font-semibold text-blue-600">
                              + {documentations.length - 3} more documentations
                            </p>
                          )}

                        </div>
                      )}

                      {/* CARD ACTIONS */}
                      <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">

                        <Link
                          href={`/services/${service.slug}`}
                          className="inline-flex items-center gap-2 text-sm font-bold text-blue-700 transition hover:text-blue-900"
                        >
                          Learn More
                          <ArrowUpRight size={16} />
                        </Link>

                        <Link
                          href={`/quotation?service=${encodeURIComponent(service.title)}`}
                          className="inline-flex items-center gap-1.5 rounded-md bg-[#071327] px-3 py-2.5 text-[11px] font-bold text-white transition hover:bg-blue-700"
                        >
                          Request Information
                          <ArrowUpRight size={14} />
                        </Link>

                      </div>

                    </div>
                  </article>
                );
              })}

            </div>
          )}

          {/* DISCLAIMER */}
          <p className="service-disclaimer mt-8">
            Service scope and availability are subject to confirmation.
            Actual sign-and-seal work requires review and authorization
            by the responsible professional.
          </p>

          {/* RELATED INTERNAL LINKS */}
          <nav
            aria-label="Related PECE website pages"
            className="mt-10 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
          >
            <div className="max-w-2xl">
              <span className="text-[10px] font-bold uppercase tracking-[0.16em] text-blue-600">
                NEXT STEPS
              </span>
              <h3 className="mt-2 text-xl font-bold text-slate-900">
                Explore More or Discuss Your Project
              </h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">
                Learn more about our process, review common questions, or
                contact our team to discuss your electronics engineering
                requirements.
              </p>
            </div>

            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <Link
                href="/faqs"
                className="group rounded-xl border border-slate-200 p-4 transition hover:border-blue-300 hover:bg-blue-50"
              >
                <span className="block text-sm font-bold text-slate-900 group-hover:text-blue-700">
                  Frequently Asked Questions
                </span>
                <span className="mt-1 block text-xs leading-5 text-slate-500">
                  Find answers about services, quotations, and appointments.
                </span>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-blue-700">
                  Read FAQs <ArrowUpRight size={14} />
                </span>
              </Link>

              <Link
                href="/quotation"
                className="group rounded-xl border border-slate-200 p-4 transition hover:border-blue-300 hover:bg-blue-50"
              >
                <span className="block text-sm font-bold text-slate-900 group-hover:text-blue-700">
                  Request a Quotation
                </span>
                <span className="mt-1 block text-xs leading-5 text-slate-500">
                  Share your project details and request a project estimate.
                </span>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-blue-700">
                  Get a Quotation <ArrowUpRight size={14} />
                </span>
              </Link>

              <Link
                href="/appointment"
                className="group rounded-xl border border-slate-200 p-4 transition hover:border-blue-300 hover:bg-blue-50"
              >
                <span className="block text-sm font-bold text-slate-900 group-hover:text-blue-700">
                  Book an Appointment
                </span>
                <span className="mt-1 block text-xs leading-5 text-slate-500">
                  Arrange a consultation with the PECE team.
                </span>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-blue-700">
                  Request an Appointment <ArrowUpRight size={14} />
                </span>
              </Link>
            </div>
          </nav>

        </div>

        {/* CARD ANIMATIONS */}
        <style jsx>{`
          .service-card-enter {
            opacity: 0;
            animation: serviceFadeUp 650ms ease-out forwards;
          }

          @keyframes serviceFadeUp {
            from {
              opacity: 0;
              transform: translateY(24px);
            }
            to {
              opacity: 1;
              transform: translateY(0);
            }
          }

          @media (prefers-reduced-motion: reduce) {
            .service-card-enter {
              opacity: 1;
              animation: none;
            }
          }
        `}</style>

      </section>

    </>
  );
}
