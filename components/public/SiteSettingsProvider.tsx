'use client';

import {
  createContext,
  useContext,
  useEffect,
  useState,
} from 'react';

import type { ReactNode } from 'react';

import {
  DEFAULT_SITE_SETTINGS,
  type SiteSettingsData,
} from '@/lib/site-settings-defaults';

interface SiteSettingsContextValue {
  settings: SiteSettingsData;
  loading: boolean;
}

const SiteSettingsContext =
  createContext<SiteSettingsContextValue>({
    settings: DEFAULT_SITE_SETTINGS,
    loading: true,
  });

interface ProviderProps {
  children: ReactNode;
}

export function SiteSettingsProvider({
  children,
}: ProviderProps) {
  const [settings, setSettings] = useState<SiteSettingsData>(
    DEFAULT_SITE_SETTINGS
  );

  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;

    async function loadPublicSettings() {
      try {
        const response = await fetch('/api/public/site-settings', {
          method: 'GET',
          cache: 'no-store',
        });

        if (!response.ok) {
          throw new Error('Unable to load website settings.');
        }

        const result = await response.json();

        if (mounted && result.success && result.settings) {
          setSettings({
            ...DEFAULT_SITE_SETTINGS,
            ...result.settings,
          });
        }
      } catch (error) {
        console.error('Public website settings error:', error);
      } finally {
        if (mounted) setLoading(false);
      }
    }

    void loadPublicSettings();

    return () => {
      mounted = false;
    };
  }, []);

  return (
    <SiteSettingsContext.Provider value={{ settings, loading }}>
      {children}
    </SiteSettingsContext.Provider>
  );
}

// ===========================================
// INTERNAL HOOK
// ===========================================

function useSiteSettings() {
  return useContext(SiteSettingsContext);
}

// ===========================================
// PUBLIC BRAND NAME
// ===========================================

export function PublicBrandName() {
  const { settings } = useSiteSettings();

  return (
    <span className="brand-name">
      <strong>{settings.brandShortName}</strong>
      <small>{settings.brandSubtitle}</small>
    </span>
  );
}

// ===========================================
// PUBLIC ABOUT CONTENT
// ===========================================

export function PublicAboutContent() {
  const { settings } = useSiteSettings();

  return (
    <>
      <h2>{settings.aboutHeading}</h2>

      {settings.aboutParagraphOne && (
        <p>{settings.aboutParagraphOne}</p>
      )}

      {settings.aboutParagraphTwo && (
        <p>{settings.aboutParagraphTwo}</p>
      )}

      <a href="#services" className="text-link">
        Discover our services
        <span aria-hidden="true"> ↗</span>
      </a>
    </>
  );
}

// ===========================================
// PUBLIC CONTACT INTRO
// ===========================================

export function PublicContactIntro() {
  const { settings } = useSiteSettings();

  return (
    <>
      <h2>{settings.contactHeading}</h2>
      <p>{settings.contactDescription}</p>
    </>
  );
}

// ===========================================
// PUBLIC CONTACT DETAILS
// ===========================================

export function PublicContactDetails() {
  const { settings } = useSiteSettings();

  const phoneLink = settings.phoneNumber.replace(
    /[^\d+]/g,
    ''
  );

  const contactItems = [
    {
      label: 'Mobile Number',
      value: settings.phoneNumber,
      href: phoneLink ? `tel:${phoneLink}` : '',
    },
    {
      label: 'Email Address',
      value: settings.businessEmail,
      href: settings.businessEmail
        ? `mailto:${settings.businessEmail}`
        : '',
    },
    {
      label: 'Business Address',
      value: settings.businessAddress,
      href: '',
    },
    {
      label: 'Business Hours',
      value: settings.businessHours,
      href: '',
    },
  ].filter((item) => item.value.trim().length > 0);

  const socialLinks = [
    {
      label: 'Facebook Page',
      url: settings.facebookUrl,
    },
    {
      label: 'Google Business Profile',
      url: settings.googleBusinessUrl,
    },
    {
      label: 'Instagram',
      url: settings.instagramUrl,
    },
    {
      label: 'LinkedIn',
      url: settings.linkedinUrl,
    },
  ].filter((item) => item.url.trim().length > 0);

  return (
    <>
      {contactItems.length > 0 ? (
        contactItems.map((item) => (
          <div className="contact-placeholder" key={item.label}>
            <span>{item.label}</span>

            <strong>
              {item.href ? (
                <a href={item.href}>
                  {item.value}
                </a>
              ) : (
                item.value
              )}
            </strong>
          </div>
        ))
      ) : (
        <div className="contact-placeholder">
          <span>Business Contact Information</span>
          <strong>
            Contact information will be announced soon.
          </strong>
        </div>
      )}

      {/* OFFICIAL ONLINE PAGES */}
      {socialLinks.length > 0 && (
        <div className="contact-placeholder">
          <span>OFFICIAL ONLINE PAGES</span>

          <div className="mt-3 flex flex-wrap gap-3">
            {socialLinks.map((item) => (
              <a
                key={item.label}
                href={item.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-50"
              >
                {item.label}
                <span className="ml-2" aria-hidden="true">
                  ↗
                </span>
              </a>
            ))}
          </div>
        </div>
      )}

      <p className="contact-admin-note">
        Contact information is managed by the PECE administrator.
      </p>
    </>
  );
}

// ===========================================
// PUBLIC FOOTER DESCRIPTION
// ===========================================

export function PublicFooterDescription() {
  const { settings } = useSiteSettings();

  return (
    <p className="whitespace-pre-line">
      {[settings.footerDescription, settings.tagline]
        .filter(Boolean)
        .join('\n')}
    </p>
  );
}


// ===========================================
// PUBLIC COPYRIGHT
// ===========================================

export function PublicCopyright() {
  const { settings } = useSiteSettings();

  const [year, setYear] = useState<number | null>(null);

  useEffect(() => {
    setYear(new Date().getFullYear());
  }, []);

  return (
    <span>
      © {year !== null ? year : ''} {settings.businessName}.
    </span>
  );
}
