
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { connection } from 'next/server';

import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  ClipboardList,
  FileCheck2,
  ShieldCheck,
} from 'lucide-react';

import dbConnect from '@/lib/mongodb';
import Service from '@/models/Service';
import Project from '@/models/Project';
import PublicMessageButton from '@/components/public/PublicMessageButton';
import {
  buildPageMetadata,
  getSEOSettings,
  getSiteBaseUrl,
} from '@/lib/seo-settings';

interface ServicePageRecord {
  title: string;
  slug: string;
  description: string;
  scopeOfServices?: string[];
  projectMatchKeywords?: string[];
  media?: {
    url?: string;
    resourceType?: 'image' | 'video';
    altText?: string;
  } | null;
  relatedDocumentations?: string[];
}

interface PublicProjectRecord {
  _id: unknown;
  title?: string;
  category?: string;
  summary?: string;
  completionDate?: Date | string | null;
  coverImage?: {
    url?: string;
    altText?: string;
    caption?: string;
  } | null;
}

interface ServicePageProps {
  params: Promise<{ slug: string }>;
}

function cleanTextList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 30);
}

async function getPublishedService(slug: string) {
  await dbConnect();

  const service = await Service.findOne({
    slug,
    status: 'published',
  })
    .select(
      'title slug description scopeOfServices projectMatchKeywords media relatedDocumentations'
    )
    .lean();

  return service as unknown as ServicePageRecord | null;
}


export async function generateMetadata({
  params,
}: ServicePageProps): Promise<Metadata> {
  // Service metadata depends on the requested slug and published
  // service record, so resolve it at request time.
  await connection();

  const { slug } = await params;
  const service = await getPublishedService(slug);

  // The page itself will render notFound() for an unavailable service.
  // Keep unavailable or unpublished service URLs out of search indexes.
  if (!service) {
    return {
      title: {
        absolute: 'Service Not Found | PECE Sign and Seal',
      },
      robots: {
        index: false,
        follow: false,
      },
    };
  }

  return buildPageMetadata(
    `/services/${slug}`,
    `${service.title} | PECE Sign and Seal`,
    service.description?.trim() ||
      `Explore ${service.title} from PECE Sign and Seal. Contact our team to discuss project scope, technical requirements, and quotation requests.`
  );
}

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getDefaultProjectKeywords(title: string) {
  const ignoredWords = new Set([
    'sign',
    'seal',
    'and',
    'for',
    'the',
    'service',
    'services',
    'system',
    'engineering',
    'plan',
    'plans',
  ]);

  return title
    .split(/[^a-zA-Z0-9]+/)
    .map((word) => word.trim())
    .filter(
      (word) =>
        word.length > 0 &&
        !ignoredWords.has(word.toLowerCase())
    );
}

async function getRelatedPublicProjects(
  service: ServicePageRecord
) {
  const configuredKeywords = cleanTextList(
    service.projectMatchKeywords
  );

  const defaultKeywords = getDefaultProjectKeywords(
    service.title
  );

  const keywordList = Array.from(
    new Set([...configuredKeywords, ...defaultKeywords])
  ).slice(0, 40);

  if (keywordList.length === 0) return [];

  const matchPatterns = keywordList.map(
    (keyword) =>
      new RegExp(
        `(^|[^a-z0-9])${escapeRegex(keyword)}($|[^a-z0-9])`,
        'i'
      )
  );

  await dbConnect();

  const rows = await Project.find({
    status: 'published',
    approvedForPublicDisplay: true,
    completionDate: { $ne: null },
    $or: [
      { category: { $in: matchPatterns } },
      { tags: { $in: matchPatterns } },
    ],
  })
    .select(
      'title category summary completionDate coverImage.url coverImage.altText coverImage.caption'
    )
    .sort({ completionDate: -1, sortOrder: 1 })
    .limit(6)
    .lean();

  return (rows as unknown as PublicProjectRecord[]).map(
    (project) => {
      const completionDate = project.completionDate
        ? new Date(project.completionDate)
        : null;

      const imageUrl = project.coverImage?.url;

      return {
        id: String(project._id),
        title: project.title || 'Completed Engineering Project',
        category: project.category || 'Engineering Project',
        summary: project.summary || '',
        completionYear:
          completionDate &&
          !Number.isNaN(completionDate.getTime())
            ? completionDate.getFullYear()
            : null,
        image:
          typeof imageUrl === 'string' &&
          imageUrl.startsWith('https://')
            ? {
                url: imageUrl,
                altText:
                  project.coverImage?.altText ||
                  project.title ||
                  'Project image',
                caption: project.coverImage?.caption || '',
              }
            : null,
      };
    }
  );
}

/* =========================================
   LOADING FALLBACK
========================================= */

function ServicePageLoading() {
  return (
    <main className="grid min-h-screen place-items-center bg-[#f5f7fb] px-5">
      <div className="text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-blue-100 border-t-blue-600" />

        <p className="mt-4 text-sm font-semibold text-slate-600">
          Loading engineering service...
        </p>

        <p className="mt-1 text-xs text-slate-400">
          Please wait while we retrieve the service information.
        </p>
      </div>
    </main>
  );
}

/* =========================================
   DYNAMIC SERVICE CONTENT
========================================= */

async function ServiceDetailContent({
  params,
}: ServicePageProps) {
  // Wait for an incoming request before accessing MongoDB.
  // This prevents database-dependent content from being
  // evaluated during static prerendering.
  await connection();

  const { slug } = await params;

  let service: ServicePageRecord | null = null;

  try {
    service = await getPublishedService(slug);
  } catch (error) {
    console.error('Service detail loading error:', error);
    throw error;
  }

  if (!service) notFound();

  const scopeItems = cleanTextList(service.scopeOfServices);

  const documentationItems = cleanTextList(
    service.relatedDocumentations
  );

  const projects = await getRelatedPublicProjects(service);

  const quotationUrl = `/quotation?service=${encodeURIComponent(
    service.title
  )}`;

  const hasMedia = Boolean(
    service.media?.url?.startsWith('https://')
  );

  // Build page-specific JSON-LD from the published service record.
  // Do not emit localhost URLs into public structured data.
  const seoSettings = await getSEOSettings();
  const siteBaseUrl = getSiteBaseUrl(seoSettings);
  const hasPublicSiteUrl = siteBaseUrl.startsWith('https://');
  const serviceUrl = new URL(
    `/services/${encodeURIComponent(service.slug)}`,
    siteBaseUrl
  ).toString();

  const serviceStructuredData = hasPublicSiteUrl
    ? {
        '@context': 'https://schema.org',
        '@graph': [
          {
            '@type': 'Service',
            '@id': `${serviceUrl}#service`,
            name: service.title,
            description: service.description,
            serviceType: service.title,
            url: serviceUrl,
            provider: {
              '@type': 'Organization',
              name: seoSettings.siteName,
              url: siteBaseUrl,
            },
            areaServed: {
              '@type': 'Country',
              name: 'Philippines',
            },
            ...(hasMedia && service.media?.resourceType === 'image'
              ? { image: service.media.url }
              : {}),
          },
          {
            '@type': 'BreadcrumbList',
            '@id': `${serviceUrl}#breadcrumb`,
            itemListElement: [
              {
                '@type': 'ListItem',
                position: 1,
                name: 'Home',
                item: siteBaseUrl,
              },
              {
                '@type': 'ListItem',
                position: 2,
                name: 'Engineering Services',
                item: `${siteBaseUrl}/#services`,
              },
              {
                '@type': 'ListItem',
                position: 3,
                name: service.title,
                item: serviceUrl,
              },
            ],
          },
        ],
      }
    : null;

  const serviceStructuredDataText = serviceStructuredData
    ? JSON.stringify(serviceStructuredData).replace(/</g, '\\u003c')
    : '';

  return (
    <main className="min-h-screen bg-[#f5f7fb] text-slate-900">
      {serviceStructuredDataText ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serviceStructuredDataText,
          }}
        />
      ) : null}

      {/* HEADER */}
      <header className="border-b border-white/10 bg-[#071327] text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <Link
            href="/#services"
            className="inline-flex items-center gap-2 text-sm font-semibold text-white/80 transition hover:text-white"
          >
            <ArrowLeft size={17} />
            All Engineering Services
          </Link>

          <Link
            href="/"
            className="text-right leading-tight"
            aria-label="PECE Sign and Seal home"
          >
            <strong className="block text-sm tracking-[0.2em]">
              PECE
            </strong>

            <span className="text-[9px] font-semibold tracking-[0.22em] text-blue-200">
              SIGN &amp; SEAL
            </span>
          </Link>
        </div>
      </header>

      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-[#071327] text-white">
        <div className="absolute inset-0 -z-10 opacity-25">
          <div className="absolute -right-24 -top-28 h-96 w-96 rounded-full bg-blue-500 blur-3xl" />
          <div className="absolute -bottom-40 left-0 h-96 w-96 rounded-full bg-cyan-500 blur-3xl" />
        </div>

        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:py-20">

          <div className="service-detail-enter">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-blue-300/30 bg-blue-400/10 px-4 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-blue-100">
              <span className="h-2 w-2 rounded-full bg-cyan-300" />
              PECE Professional Engineering Services
            </div>

            <p className="mb-3 text-xs font-bold uppercase tracking-[0.22em] text-blue-200">
              Engineering Service
            </p>

            <h1 className="max-w-3xl text-3xl font-bold leading-tight sm:text-4xl lg:text-5xl">
              {service.title}
            </h1>

            <p className="mt-6 max-w-2xl whitespace-pre-line text-sm leading-7 text-slate-200 sm:text-base">
              {service.description}
            </p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href={quotationUrl}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-950/30 transition hover:-translate-y-0.5 hover:bg-blue-500"
              >
                Request a Quotation
                <ArrowUpRight size={17} />
              </Link>

              <PublicMessageButton
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/5 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/10"
              />
            </div>
          </div>

          {/* SERVICE MEDIA */}
          <div className="service-detail-enter overflow-hidden rounded-2xl border border-white/15 bg-white/5 shadow-2xl shadow-black/20">
            {hasMedia &&
            service.media?.resourceType === 'video' ? (
              <video
                src={service.media?.url}
                className="aspect-[16/11] w-full object-cover"
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                aria-label={`${service.title} representative video`}
              />
            ) : hasMedia ? (
              <img
                src={service.media?.url}
                alt={service.media?.altText || service.title}
                className="aspect-[16/11] w-full object-cover"
              />
            ) : (
              <div className="grid aspect-[16/11] place-items-center bg-gradient-to-br from-blue-950 to-slate-800 p-8 text-center">
                <div>
                  <ClipboardList
                    className="mx-auto text-blue-200"
                    size={48}
                    strokeWidth={1.2}
                  />

                  <p className="mt-4 text-sm font-semibold text-white/80">
                    Representative service media
                  </p>

                  <p className="mt-1 text-xs text-white/50">
                    An image or video can be added through Admin Services.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* SCOPE AND DOCUMENTATION */}
      <section className="mx-auto grid max-w-7xl gap-8 px-5 py-12 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:py-16">

        {/* SCOPE */}
        <article className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-blue-700">
              <CheckCircle2 size={22} />
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600">
                Service Scope
              </p>

              <h2 className="text-xl font-bold text-slate-900">
                Scope of Available Services
              </h2>
            </div>
          </div>

          {scopeItems.length > 0 ? (
            <ul className="mt-7 grid gap-4 sm:grid-cols-2">
              {scopeItems.map((item, index) => (
                <li
                  key={`${item}-${index}`}
                  className="flex items-start gap-3 rounded-xl bg-slate-50 p-4 text-sm leading-6 text-slate-700"
                >
                  <CheckCircle2
                    size={17}
                    className="mt-0.5 shrink-0 text-emerald-600"
                  />

                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 rounded-xl bg-slate-50 p-5 text-sm leading-6 text-slate-500">
              Detailed scope information will be confirmed during
              project evaluation. Please contact the team to discuss
              your requirements.
            </p>
          )}
        </article>

        {/* DOCUMENTATION */}
        <aside className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-center gap-3">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-blue-700">
              <FileCheck2 size={22} />
            </div>

            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-600">
                Project Requirements
              </p>

              <h2 className="text-xl font-bold text-slate-900">
                Documentation Requirements
              </h2>
            </div>
          </div>

          {documentationItems.length > 0 ? (
            <ul className="mt-7 space-y-3">
              {documentationItems.map((item, index) => (
                <li
                  key={`${item}-${index}`}
                  className="flex items-start gap-3 text-sm leading-6 text-slate-600"
                >
                  <CheckCircle2
                    size={16}
                    className="mt-1 shrink-0 text-emerald-600"
                  />

                  <span>{item}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-6 rounded-xl bg-slate-50 p-5 text-sm leading-6 text-slate-500">
              Required documents depend on the project type and will
              be advised after initial review.
            </p>
          )}

          <div className="mt-7 rounded-xl border border-blue-100 bg-blue-50/70 p-4">
            <p className="text-xs leading-6 text-blue-900">
              The final list of documents may vary based on project
              specifications, applicable requirements, and professional
              evaluation.
            </p>
          </div>
        </aside>
      </section>

      {/* PROJECT PORTFOLIO */}
      <section className="bg-white py-14 sm:py-16">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">

          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-600">
                Project Portfolio
              </p>

              <h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl">
                Sample Completed Projects
              </h2>

              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">
                Selected projects that are published, approved for
                public display, and matched to this service category.
              </p>
            </div>

            <Link
              href="/#projects"
              className="inline-flex items-center gap-2 text-sm font-bold text-blue-700 transition hover:text-blue-900"
            >
              View Project Portfolio
              <ArrowUpRight size={16} />
            </Link>
          </div>

          {projects.length > 0 ? (
            <div className="mt-8 grid gap-6 md:grid-cols-2 xl:grid-cols-3">
              {projects.map((project) => (
                <article
                  key={project.id}
                  className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lg"
                >
                  {project.image ? (
                    <img
                      src={project.image.url}
                      alt={project.image.altText}
                      className="aspect-[16/10] w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="grid aspect-[16/10] place-items-center bg-slate-100 text-slate-400">
                      <ClipboardList
                        size={38}
                        strokeWidth={1.2}
                      />
                    </div>
                  )}

                  <div className="p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded-full bg-blue-50 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-700">
                        {project.category}
                      </span>

                      {project.completionYear && (
                        <span className="text-xs text-slate-400">
                          Completed {project.completionYear}
                        </span>
                      )}
                    </div>

                    <h3 className="mt-4 text-lg font-bold text-slate-900">
                      {project.title}
                    </h3>

                    {project.summary && (
                      <p className="mt-2 text-sm leading-6 text-slate-600">
                        {project.summary}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          ) : (
            <div className="mt-8 rounded-2xl border border-dashed border-slate-300 bg-slate-50 px-6 py-12 text-center">
              <ClipboardList
                className="mx-auto text-slate-300"
                size={42}
                strokeWidth={1.3}
              />

              <h3 className="mt-4 text-lg font-bold text-slate-800">
                No public project samples yet
              </h3>

              <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-500">
                Approved completed projects will appear here when
                their Category or Tags match this service&apos;s
                project matching keywords.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* CONTACT CTA */}
      <section
        id="contact"
        className="bg-[#071327] px-5 py-14 text-white sm:px-8"
      >
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-7 lg:flex-row lg:items-center">

          <div>
            <div className="flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.2em] text-blue-200">
              <ShieldCheck size={15} />
              Professional Project Coordination
            </div>

            <h2 className="mt-3 text-2xl font-bold sm:text-3xl">
              Discuss your project requirements with our team.
            </h2>

            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-300">
              Submit your inquiry for an initial review. Final scope,
              schedule, and quotation are subject to project evaluation
              and confirmation.
            </p>
          </div>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link
              href={quotationUrl}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-blue-500"
            >
              Request a Quotation
              <ArrowUpRight size={17} />
            </Link>

            <PublicMessageButton
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/10"
            />
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-[#04101f] px-5 py-6 text-center text-xs text-slate-400 sm:px-8">
        © 2026 PECE Sign and Seal | pirma.elektronika
      </footer>

      <style>{`
        .service-detail-enter {
          animation: serviceDetailFade 650ms ease-out both;
        }

        @keyframes serviceDetailFade {
          from {
            opacity: 0;
            transform: translateY(18px);
          }

          to {
            opacity: 1;
            transform: translateY(0);
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .service-detail-enter {
            animation: none;
          }
        }
      `}</style>
    </main>
  );
}

/* =========================================
   PAGE WRAPPER WITH SUSPENSE
========================================= */

export default function ServiceDetailPage({
  params,
}: ServicePageProps) {
  return (
    <Suspense fallback={<ServicePageLoading />}>
      <ServiceDetailContent params={params} />
    </Suspense>
  );
}
