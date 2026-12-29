'use client';

import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Building2,
  ExternalLink,
  Globe,
  Handshake,
  Link2,
} from 'lucide-react';

interface PublicPartner {
  id: string;
  name: string;
  description: string;
  category: 'supplier' | 'business-partner' | 'industry-resource';
  websiteUrl: string;
  facebookUrl: string;
  sortOrder: number;
}

interface PartnersResponse {
  success?: boolean;
  partners?: PublicPartner[];
}

const categoryLabels: Record<PublicPartner['category'], string> = {
  supplier: 'Supplier',
  'business-partner': 'Business Partner',
  'industry-resource': 'Industry Resource',
};

const categoryIcons: Record<PublicPartner['category'], typeof Building2> = {
  supplier: Building2,
  'business-partner': Handshake,
  'industry-resource': Link2,
};

function isSafeHttpsLink(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

function trackPartnerClick(id: string): void {
  void fetch('/api/public/partners/click', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
    keepalive: true,
  }).catch((error: unknown) => {
    console.error('Unable to track partner click:', error);
  });
}

export default function PublicPartnersSection() {
  const [partners, setPartners] = useState<PublicPartner[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    async function loadPartners() {
      try {
        const response = await fetch('/api/public/partners', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });

        const result: PartnersResponse = await response.json();

        if (!response.ok || !result.success) {
          throw new Error('Unable to load partners.');
        }

        if (!mounted) return;

        const items = Array.isArray(result.partners) ? result.partners : [];
        setPartners(
          items
            .filter(
              (partner) =>
                isSafeHttpsLink(partner.websiteUrl) ||
                isSafeHttpsLink(partner.facebookUrl)
            )
            .sort((first, second) => first.sortOrder - second.sortOrder)
        );
      } catch (error) {
        if (!mounted || controller.signal.aborted) return;

        console.error('Public partners loading error:', error);
        setPartners([]);
      }
    }

    void loadPartners();

    return () => {
      mounted = false;
      controller.abort();
    };
  }, []);

  if (partners.length === 0) return null;

  return (
    <section
      id="partners"
      aria-labelledby="partners-heading"
      className="relative overflow-hidden border-y border-slate-200 bg-slate-50 px-5 py-16 sm:px-8 sm:py-20"
    >
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-blue-100/60 blur-3xl" />

      <div className="relative mx-auto max-w-7xl">
        <div className="mx-auto mb-10 max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-4 py-2 text-[10px] font-bold uppercase tracking-[0.2em] text-blue-800 shadow-sm">
            <Handshake size={14} />
            Our Network
          </span>

          <h2
            id="partners-heading"
            className="mt-5 text-3xl font-bold tracking-tight text-[#071327] sm:text-4xl"
          >
            Partners &amp; Industry Network
          </h2>

          <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-slate-600 sm:text-base">
            We value our suppliers, business partners, and industry resources
            that support professional coordination and project requirements.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {partners.map((partner) => {
            const CategoryIcon = categoryIcons[partner.category] ?? Building2;
            const websiteUrl = isSafeHttpsLink(partner.websiteUrl)
              ? partner.websiteUrl
              : '';
            const facebookUrl = isSafeHttpsLink(partner.facebookUrl)
              ? partner.facebookUrl
              : '';

            return (
              <article
                key={partner.id}
                className="flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition duration-200 hover:-translate-y-1 hover:border-blue-200 hover:shadow-lg"
              >
                <div className="flex items-start justify-between gap-4">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-800">
                    <CategoryIcon size={22} />
                  </span>
                  <span className="rounded-full bg-slate-100 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.12em] text-slate-600">
                    {categoryLabels[partner.category] ?? 'Partner'}
                  </span>
                </div>

                <h3 className="mt-5 text-lg font-bold leading-snug text-[#071327]">
                  {partner.name}
                </h3>

                {partner.description ? (
                  <p className="mt-2 flex-1 whitespace-pre-line text-sm leading-6 text-slate-600">
                    {partner.description}
                  </p>
                ) : (
                  <div className="flex-1" />
                )}

                <div className="mt-6 flex flex-wrap gap-2">
                  {websiteUrl && (
                    <a
                      href={websiteUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackPartnerClick(partner.id)}
                      className="inline-flex items-center gap-2 rounded-lg bg-[#071327] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-700"
                    >
                      <Globe size={14} />
                      Visit Website
                      <ArrowUpRight size={13} />
                    </a>
                  )}

                  {facebookUrl && (
                    <a
                      href={facebookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => trackPartnerClick(partner.id)}
                      className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-800"
                    >
                      <ExternalLink size={14} />
                      Facebook
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
