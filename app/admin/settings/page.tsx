
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';

import {
  Building2,
  Globe,
  Share2,
  Save,
  RefreshCw,
  LoaderCircle,
  CheckCircle,
  AlertCircle,
} from 'lucide-react';

import {
  DEFAULT_SITE_SETTINGS,
  type SiteSettingsData,
} from '@/lib/site-settings-defaults';

// ===========================================
// REUSABLE FORM COMPONENTS
// ===========================================

interface InputFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  helper?: string;
}

function InputField({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  helper,
}: InputFieldProps) {
  return (
    <div>
      <label className="mb-2 block text-xs font-semibold text-slate-200">
        {label}
      </label>

      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-[#294666] bg-[#07182d] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
      />

      {helper && (
        <p className="mt-1 text-[10px] text-slate-400">
          {helper}
        </p>
      )}
    </div>
  );
}

interface TextAreaFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  helper?: string;
}

function TextAreaField({
  label,
  value,
  onChange,
  placeholder,
  rows = 4,
  helper,
}: TextAreaFieldProps) {
  return (
    <div>
      <label className="mb-2 block text-xs font-semibold text-slate-200">
        {label}
      </label>

      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={rows}
        className="w-full resize-y rounded-lg border border-[#294666] bg-[#07182d] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-400 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
      />

      {helper && (
        <p className="mt-1 text-[10px] text-slate-400">
          {helper}
        </p>
      )}
    </div>
  );
}

// ===========================================
// SETTINGS PAGE
// ===========================================

export default function AdminSettingsPage() {
  const router = useRouter();

  const [settings, setSettings] = useState<SiteSettingsData>(
    DEFAULT_SITE_SETTINGS
  );

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // ===========================================
  // LOAD SETTINGS
  // ===========================================

  const loadSettings = useCallback(async (showLoader = true) => {
    if (showLoader) {
      setLoading(true);
    }

    setError('');

    try {
      const response = await fetch('/api/admin/settings', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || 'Unable to load website settings.'
        );
      }

      setSettings({
        ...DEFAULT_SITE_SETTINGS,
        ...result.settings,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load website settings.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  // ===========================================
  // UPDATE FIELD
  // ===========================================

  function updateField<K extends keyof SiteSettingsData>(
    field: K,
    value: SiteSettingsData[K]
  ) {
    setSettings((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // ===========================================
  // SAVE SETTINGS
  // ===========================================

  async function handleSave() {
    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch('/api/admin/settings', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(settings),
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        const fieldErrors = result.details
          ? Object.entries(result.details)
              .flatMap(([field, messages]) =>
                Array.isArray(messages)
                  ? messages.map((message) => `${field}: ${message}`)
                  : []
              )
              .join('\n')
          : '';

        throw new Error(
          fieldErrors ||
          result.error ||
          'Unable to save website settings.'
        );
      }

      setSettings({
        ...DEFAULT_SITE_SETTINGS,
        ...result.settings,
      });

      setSuccess(
        'Settings saved successfully. Updated information will appear on the public website.'
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save website settings.'
      );
    } finally {
      setSaving(false);
    }
  }

  // ===========================================
  // REFRESH
  // ===========================================

  function handleRefresh() {
    setRefreshing(true);
    setSuccess('');
    void loadSettings(false);
  }

  // ===========================================
  // UI
  // ===========================================

  return (
    <main className="min-h-screen bg-[#061326] bg-[radial-gradient(ellipse_at_top,_rgba(37,99,235,0.14),_transparent_55%)]">

      {/* HEADER */}
      <header className="border-b border-amber-400/25 bg-[#0b1b32]/95 shadow-[0_8px_30px_rgba(0,0,0,0.18)] backdrop-blur">
        <div className="mx-auto flex max-w-[1200px] flex-col justify-between gap-4 px-5 py-6 sm:flex-row sm:items-center sm:px-8">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-white">
              Website Settings
            </h1>

            <p className="mt-1 text-sm text-slate-400">
              Manage business information and public website content.
            </p>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || refreshing || saving}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#355577] bg-[#102743] px-4 py-3 text-sm font-semibold text-slate-200 transition hover:border-sky-400/60 hover:bg-[#163451] disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={refreshing ? 'animate-spin' : ''}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={handleSave}
              disabled={loading || saving}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:from-blue-500 hover:via-blue-400 hover:to-cyan-400 disabled:opacity-50"
            >
              {saving ? (
                <LoaderCircle size={17} className="animate-spin" />
              ) : (
                <Save size={17} />
              )}

              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1200px] space-y-6 px-5 py-8 sm:px-8">

        {/* NOTICE */}
        <div className="rounded-xl border border-sky-400/20 bg-[#0c2745] p-4 shadow-[0_12px_35px_rgba(0,0,0,0.16)]">
          <div className="flex items-start gap-3">
            <Globe
              size={20}
              className="mt-0.5 shrink-0 text-sky-300"
            />

            <div>
              <h2 className="text-sm font-bold text-sky-200">
                Public Website Connection
              </h2>

              <p className="mt-1 text-xs leading-6 text-slate-300">
                Information saved here is used by the public PECE website.
                Keep contact details accurate and only publish information
                approved for public display.
              </p>
            </div>
          </div>
        </div>

        {/* ERROR */}
        {error && (
          <div className="flex items-start gap-2 rounded-lg border border-red-400/25 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            <AlertCircle size={18} className="mt-0.5 shrink-0" />
            <p className="whitespace-pre-line">{error}</p>
          </div>
        )}

        {/* SUCCESS */}
        {success && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
            <CheckCircle size={18} className="mt-0.5 shrink-0" />
            <p>{success}</p>
          </div>
        )}

        {loading ? (
          <div className="rounded-xl border border-[#294666] bg-[#0b1b32] py-20 text-center shadow-[0_18px_55px_rgba(0,0,0,0.22)]">
            <LoaderCircle
              size={30}
              className="mx-auto animate-spin text-sky-300"
            />
            <p className="mt-3 text-sm text-slate-400">
              Loading website settings...
            </p>
          </div>
        ) : (
          <div className="space-y-6">

            {/* =================================
                BUSINESS PROFILE
            ================================== */}
            <section className="overflow-hidden rounded-xl border border-[#294666] bg-[#0b1b32] shadow-[0_18px_55px_rgba(0,0,0,0.22)]">
              <div className="border-b border-[#294666] bg-[#0d2039] px-6 py-5">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-lg border border-sky-400/20 bg-sky-400/10 text-sky-300">
                    <Building2 size={21} />
                  </div>

                  <div>
                    <h2 className="font-bold text-white">
                      Business Profile
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Company identity and public contact information.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-5 p-6 md:grid-cols-2">

                <InputField
                  label="Full Business Name"
                  value={settings.businessName}
                  onChange={(value) =>
                    updateField('businessName', value)
                  }
                  placeholder="PECE Sign and Seal | pirma.elektronika"
                />

                <InputField
                  label="Brand Name"
                  value={settings.brandShortName}
                  onChange={(value) =>
                    updateField('brandShortName', value)
                  }
                  placeholder="PECE"
                />

                <InputField
                  label="Brand Subtitle"
                  value={settings.brandSubtitle}
                  onChange={(value) =>
                    updateField('brandSubtitle', value)
                  }
                  placeholder="SIGN & SEAL"
                />

                <InputField
                  label="Business Tagline"
                  value={settings.tagline}
                  onChange={(value) =>
                    updateField('tagline', value)
                  }
                  placeholder="Professional Engineering Solutions"
                />

                <InputField
                  label="Business Email"
                  type="email"
                  value={settings.businessEmail}
                  onChange={(value) =>
                    updateField('businessEmail', value)
                  }
                  placeholder="info@example.com"
                  helper="This email may be displayed on the public website."
                />

                <InputField
                  label="Phone / Mobile Number"
                  value={settings.phoneNumber}
                  onChange={(value) =>
                    updateField('phoneNumber', value)
                  }
                  placeholder="+63 9XX XXX XXXX"
                />

                <div className="md:col-span-2">
                  <TextAreaField
                    label="Business Address"
                    value={settings.businessAddress}
                    onChange={(value) =>
                      updateField('businessAddress', value)
                    }
                    placeholder="Enter the approved public business address"
                    rows={2}
                  />
                </div>

                <div className="md:col-span-2">
                  <InputField
                    label="Business Hours"
                    value={settings.businessHours}
                    onChange={(value) =>
                      updateField('businessHours', value)
                    }
                    placeholder="Monday–Friday, 8:00 AM–5:00 PM"
                  />
                </div>

              </div>
            </section>

            {/* =================================
                WEBSITE CONTENT
            ================================== */}
            <section className="overflow-hidden rounded-xl border border-[#294666] bg-[#0b1b32] shadow-[0_18px_55px_rgba(0,0,0,0.22)]">
              <div className="border-b border-[#294666] bg-[#0d2039] px-6 py-5">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-lg border border-indigo-400/20 bg-indigo-400/10 text-indigo-300">
                    <Globe size={21} />
                  </div>

                  <div>
                    <h2 className="font-bold text-white">
                      Website Information
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Edit the About Us, Contact, and footer content.
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-5 p-6">

                <InputField
                  label="About Us Heading"
                  value={settings.aboutHeading}
                  onChange={(value) =>
                    updateField('aboutHeading', value)
                  }
                  placeholder="Technical expertise meets professional service."
                />

                <TextAreaField
                  label="About Us Paragraph 1"
                  value={settings.aboutParagraphOne}
                  onChange={(value) =>
                    updateField('aboutParagraphOne', value)
                  }
                  rows={4}
                />

                <TextAreaField
                  label="About Us Paragraph 2"
                  value={settings.aboutParagraphTwo}
                  onChange={(value) =>
                    updateField('aboutParagraphTwo', value)
                  }
                  rows={4}
                />

                <div className="border-t border-[#294666] pt-5">
                  <h3 className="mb-4 text-sm font-bold text-slate-100">
                    Contact Section
                  </h3>

                  <div className="space-y-5">
                    <InputField
                      label="Contact Heading"
                      value={settings.contactHeading}
                      onChange={(value) =>
                        updateField('contactHeading', value)
                      }
                    />

                    <TextAreaField
                      label="Contact Description"
                      value={settings.contactDescription}
                      onChange={(value) =>
                        updateField('contactDescription', value)
                      }
                      rows={3}
                    />
                  </div>
                </div>

                <div className="border-t border-[#294666] pt-5">
                  <TextAreaField
                    label="Footer Description"
                    value={settings.footerDescription}
                    onChange={(value) =>
                      updateField('footerDescription', value)
                    }
                    rows={3}
                    helper="Line breaks are preserved on the public website."
                  />
                </div>

              </div>
            </section>

            {/* =================================
                SOCIAL MEDIA AND BUSINESS LINKS
            ================================== */}
            <section className="overflow-hidden rounded-xl border border-[#294666] bg-[#0b1b32] shadow-[0_18px_55px_rgba(0,0,0,0.22)]">
              <div className="border-b border-[#294666] bg-[#0d2039] px-6 py-5">
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-lg border border-purple-400/20 bg-purple-400/10 text-purple-300">
                    <Share2 size={21} />
                  </div>

                  <div>
                    <h2 className="font-bold text-white">
                      Social Media Links
                    </h2>
                    <p className="mt-1 text-xs text-slate-400">
                      Add official social media and Google Business Profile URLs.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-5 p-6">

                <InputField
                  label="Facebook URL"
                  type="url"
                  value={settings.facebookUrl}
                  onChange={(value) =>
                    updateField('facebookUrl', value)
                  }
                  placeholder="https://www.facebook.com/yourpage"
                />

                <InputField
                  label="Messenger URL"
                  type="url"
                  value={settings.messengerUrl}
                  onChange={(value) =>
                    updateField('messengerUrl', value)
                  }
                  placeholder="https://m.me/yourpage"
                  helper="Use your official Facebook Messenger page link."
                />

                <InputField
                  label="Instagram URL"
                  type="url"
                  value={settings.instagramUrl}
                  onChange={(value) =>
                    updateField('instagramUrl', value)
                  }
                  placeholder="https://www.instagram.com/yourprofile"
                />

                <InputField
                  label="LinkedIn URL"
                  type="url"
                  value={settings.linkedinUrl}
                  onChange={(value) =>
                    updateField('linkedinUrl', value)
                  }
                  placeholder="https://www.linkedin.com/company/yourcompany"
                />

                <InputField
                  label="YouTube Channel URL"
                  type="url"
                  value={settings.youtubeUrl}
                  onChange={(value) =>
                    updateField('youtubeUrl', value)
                  }
                  placeholder="https://www.youtube.com/@yourchannel"
                />

                <InputField
                  label="WhatsApp Contact URL"
                  type="url"
                  value={settings.whatsappUrl}
                  onChange={(value) =>
                    updateField('whatsappUrl', value)
                  }
                  placeholder="https://wa.me/639XXXXXXXXX"
                  helper="Use the international phone number format without spaces or plus signs."
                />

                <InputField
                  label="Google Business Profile URL"
                  type="url"
                  value={settings.googleBusinessUrl}
                  onChange={(value) =>
                    updateField('googleBusinessUrl', value)
                  }
                  placeholder="https://www.google.com/maps/place/..."
                  helper="Paste the public Google Business Profile or Google Maps sharing link."
                />

              </div>
            </section>

            {/* =================================
                PUBLIC PREVIEW NOTE
            ================================== */}
            <section className="rounded-xl border border-emerald-400/20 bg-emerald-500/10 p-5 shadow-[0_12px_35px_rgba(0,0,0,0.16)]">
              <div className="flex items-start gap-3">
                <CheckCircle
                  size={20}
                  className="mt-0.5 shrink-0 text-emerald-300"
                />

                <div>
                  <h3 className="text-sm font-bold text-emerald-200">
                    Changes are connected to the public website
                  </h3>

                  <p className="mt-1 text-xs leading-6 text-slate-300">
                    After saving, the updated business profile and website
                    text will be loaded by the public website. Refresh the
                    public homepage to see the latest information.
                  </p>
                </div>
              </div>
            </section>

            {/* BOTTOM SAVE BUTTON */}
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 via-blue-500 to-cyan-500 px-7 py-3 text-sm font-bold text-white shadow-lg shadow-blue-950/30 transition hover:from-blue-500 hover:via-blue-400 hover:to-cyan-400 disabled:opacity-50"
              >
                {saving ? (
                  <LoaderCircle
                    size={17}
                    className="animate-spin"
                  />
                ) : (
                  <Save size={17} />
                )}

                {saving ? 'Saving Settings...' : 'Save All Settings'}
              </button>
            </div>

          </div>
        )}
      </div>
    </main>
  );
}
