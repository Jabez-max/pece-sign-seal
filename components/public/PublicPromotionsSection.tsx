'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowUpRight, Megaphone, Sparkles } from 'lucide-react';

interface PublicPromotion {
  id: string;
  title: string;
  description: string;
  image: {
    url: string;
    altText: string;
  } | null;
  placement: 'banner' | 'announcement' | 'both';
  promotionalLink: string;
  buttonText: string;
  sortOrder: number;
}

interface PromotionsResponse {
  success?: boolean;
  promotions?: PublicPromotion[];
}

function isExternalLink(value: string): boolean {
  return /^https:\/\//i.test(value);
}

function trackPromotionClick(id: string): void {
  // Keep the click request alive while the visitor navigates away.
  void fetch('/api/public/promotions/click', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id }),
    keepalive: true,
  }).catch((error: unknown) => {
    console.error('Unable to track promotion click:', error);
  });
}

export default function PublicPromotionsSection() {
  const [promotions, setPromotions] = useState<PublicPromotion[]>([]);

  useEffect(() => {
    const controller = new AbortController();
    let mounted = true;

    async function loadPromotions() {
      try {
        const response = await fetch('/api/public/promotions', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });

        const result: PromotionsResponse = await response.json();

        if (!response.ok || !result.success) {
          throw new Error('Unable to load promotions.');
        }

        if (mounted) {
          const items = Array.isArray(result.promotions)
            ? result.promotions
            : [];

          setPromotions(
            [...items].sort((first, second) => first.sortOrder - second.sortOrder)
          );
        }
      } catch (error) {
        if (!mounted || controller.signal.aborted) return;

        console.error('Public promotions loading error:', error);
        setPromotions([]);
      }
    }

    void loadPromotions();

    return () => {
      mounted = false;
      controller.abort();
    };
  }, []);

  const banners = useMemo(
    () =>
      promotions.filter(
        (promotion) =>
          (promotion.placement === 'banner' || promotion.placement === 'both') &&
          Boolean(promotion.image?.url)
      ),
    [promotions]
  );

  const announcements = useMemo(
    () =>
      promotions.filter(
        (promotion) =>
          promotion.placement === 'announcement' ||
          promotion.placement === 'both'
      ),
    [promotions]
  );

  if (promotions.length === 0) return null;

  return (
    <>
      {/* ANNOUNCEMENTS */}
      {announcements.length > 0 && (
        <section
          aria-label="PECE announcements"
          className="border-b border-blue-100 bg-blue-50"
        >
          <div className="mx-auto max-w-7xl space-y-2 px-5 py-4 sm:px-8">
            {announcements.map((promotion) => {
              const external = isExternalLink(promotion.promotionalLink);

              return (
                <article
                  key={`announcement-${promotion.id}`}
                  className="flex flex-col gap-3 rounded-xl border border-blue-100 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-blue-50 text-blue-700">
                      <Megaphone size={19} />
                    </span>
                    <div className="min-w-0">
                      <p className="text-[9px] font-bold uppercase tracking-[0.18em] text-blue-700">
                        Announcement
                      </p>
                      <h2 className="mt-1 text-sm font-bold text-slate-900">
                        {promotion.title}
                      </h2>
                      <p className="mt-1 whitespace-pre-line text-xs leading-5 text-slate-600">
                        {promotion.description}
                      </p>
                    </div>
                  </div>

                  {promotion.promotionalLink && (
                    <Link
                      href={promotion.promotionalLink}
                      target={external ? '_blank' : undefined}
                      rel={external ? 'noopener noreferrer' : undefined}
                      onClick={() => trackPromotionClick(promotion.id)}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#071327] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-700"
                    >
                      {promotion.buttonText || 'Learn More'}
                      <ArrowUpRight size={14} />
                    </Link>
                  )}
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* PROMOTIONAL BANNERS */}
      {banners.length > 0 && (
        <section
          aria-label="Featured promotions"
          className="bg-[#071327] px-5 py-6 sm:px-8"
        >
          <div className="mx-auto grid max-w-7xl gap-5">
            {banners.map((promotion) => {
              const external = isExternalLink(promotion.promotionalLink);
              const imageUrl = promotion.image?.url;

              if (!imageUrl) return null;

              return (
                <article
                  key={`banner-${promotion.id}`}
                  className="relative isolate flex min-h-[260px] items-end overflow-hidden rounded-2xl bg-slate-900 shadow-xl sm:min-h-[330px]"
                >
                  <img
                    src={imageUrl}
                    alt={promotion.image?.altText || promotion.title}
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 h-full w-full object-cover"
                  />

                  <div className="absolute inset-0 bg-gradient-to-r from-[#071327]/95 via-[#071327]/75 to-[#071327]/20" />

                  <div className="relative z-10 max-w-3xl p-6 text-white sm:p-10">
                    <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.18em] text-blue-100 backdrop-blur-sm">
                      <Sparkles size={12} />
                      Featured Promotion
                    </span>

                    <h2 className="mt-4 text-2xl font-bold leading-tight sm:text-4xl">
                      {promotion.title}
                    </h2>

                    <p className="mt-3 max-w-2xl whitespace-pre-line text-sm leading-6 text-slate-200 sm:text-base sm:leading-7">
                      {promotion.description}
                    </p>

                    {promotion.promotionalLink && (
                      <Link
                        href={promotion.promotionalLink}
                        target={external ? '_blank' : undefined}
                        rel={external ? 'noopener noreferrer' : undefined}
                        onClick={() => trackPromotionClick(promotion.id)}
                        className="mt-6 inline-flex items-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-500"
                      >
                        {promotion.buttonText || 'Learn More'}
                        <ArrowUpRight size={16} />
                      </Link>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}
    </>
  );
}
