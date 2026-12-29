'use client';

import { useEffect, useState } from 'react';

type PublicSocialSettings = {
  facebookUrl?: string;
  messengerUrl?: string;
  instagramUrl?: string;
  linkedinUrl?: string;
  youtubeUrl?: string;
  whatsappUrl?: string;
  googleBusinessUrl?: string;
};

type SocialLink = {
  label: string;
  href: string | null;
  mark: string;
};

function safeExternalUrl(value?: string): string | null {
  if (!value?.trim()) return null;

  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' || url.protocol === 'http:'
      ? url.toString()
      : null;
  } catch {
    return null;
  }
}

export default function PublicSocialLinks() {
  const [settings, setSettings] = useState<PublicSocialSettings>({});

  useEffect(() => {
    let isMounted = true;

    async function loadSocialLinks() {
      try {
        const response = await fetch('/api/public/site-settings', {
          method: 'GET',
          cache: 'no-store',
        });

        if (!response.ok) {
          throw new Error(`Public settings request failed: ${response.status}`);
        }

        const result = await response.json();

        if (isMounted && result.success && result.settings) {
          setSettings(result.settings as PublicSocialSettings);
        }
      } catch (error) {
        console.error('Public social links loading error:', error);
      }
    }

    void loadSocialLinks();

    return () => {
      isMounted = false;
    };
  }, []);

  const links: SocialLink[] = [
    {
      label: 'Facebook',
      href: safeExternalUrl(settings.facebookUrl),
      mark: 'f',
    },
    {
      label: 'Messenger',
      href: safeExternalUrl(settings.messengerUrl),
      mark: 'M',
    },
    {
      label: 'Instagram',
      href: safeExternalUrl(settings.instagramUrl),
      mark: '◎',
    },
    {
      label: 'LinkedIn',
      href: safeExternalUrl(settings.linkedinUrl),
      mark: 'in',
    },
    {
      label: 'YouTube',
      href: safeExternalUrl(settings.youtubeUrl),
      mark: '▶',
    },
    {
      label: 'WhatsApp',
      href: safeExternalUrl(settings.whatsappUrl),
      mark: 'W',
    },
    {
      label: 'Google Business Profile',
      href: safeExternalUrl(settings.googleBusinessUrl),
      mark: 'G',
    },
  ];

  const availableLinks = links.filter(
    (link): link is SocialLink & { href: string } => Boolean(link.href)
  );

  if (availableLinks.length === 0) return null;

  return (
    <section
      aria-label="PECE social media and business profiles"
      className="mx-auto flex w-full flex-col gap-3 border-t border-white/10 py-6"
    >
      <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-slate-400">
        Connect with PECE
      </h2>

      <div className="flex flex-wrap items-center gap-3">
        {availableLinks.map(({ label, href, mark }) => (
          <a
            key={label}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Visit PECE on ${label}`}
            title={label}
            className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 transition hover:border-blue-400/60 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-400"
          >
            <span
              aria-hidden="true"
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white/10 text-[11px] font-bold text-white"
            >
              {mark}
            </span>
            <span>{label}</span>
          </a>
        ))}
      </div>
    </section>
  );
}
