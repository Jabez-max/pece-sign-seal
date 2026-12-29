
'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Globe,
  LoaderCircle,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
} from 'lucide-react';

import {
  DEFAULT_SEO_SETTINGS,
  type SEOSettingsData,
  type SEOPageSetting,
  type SEORedirectSetting,
  type SEOInternalLinkSetting,
} from '@/lib/seo-defaults';

function Field({
  label,
  value,
  onChange,
  placeholder,
  helper,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  helper?: string;
  type?: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-semibold text-slate-700">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      />
      {helper && <span className="mt-1.5 block text-[11px] leading-5 text-slate-500">{helper}</span>}
    </label>
  );
}

function TextArea({
  label,
  value,
  onChange,
  placeholder,
  rows = 4,
  helper,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  helper?: string;
}) {
  return (
    <label className="block">
      <span className="mb-2 block text-xs font-semibold text-slate-700">{label}</span>
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        rows={rows}
        className="w-full resize-y rounded-lg border border-slate-200 bg-white px-3.5 py-3 text-sm leading-6 text-slate-800 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
      />
      {helper && <span className="mt-1.5 block text-[11px] leading-5 text-slate-500">{helper}</span>}
    </label>
  );
}

function Section({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div className="border-b border-slate-200 px-5 py-4 md:px-6">
        <h2 className="font-bold text-slate-900">{title}</h2>
        <p className="mt-1 text-xs leading-5 text-slate-500">{description}</p>
      </div>
      <div className="space-y-5 p-5 md:p-6">{children}</div>
    </section>
  );
}

const blankPage = (): SEOPageSetting => ({
  path: '/new-page',
  title: '',
  description: '',
  keywords: [],
  canonicalPath: '',
  noIndex: false,
  ogImage: '',
});

const blankRedirect = (): SEORedirectSetting => ({
  fromPath: '/old-page',
  toPath: '/',
  enabled: true,
});

const blankInternalLink = (): SEOInternalLinkSetting => ({
  label: '',
  path: '/',
  anchorText: '',
});

export default function AdminSEOPage() {
  const router = useRouter();
  const [settings, setSettings] = useState<SEOSettingsData>(DEFAULT_SEO_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [keywordText, setKeywordText] = useState(DEFAULT_SEO_SETTINGS.targetKeywords.join('\n'));
  const [sitemapPathText, setSitemapPathText] = useState('');

  const loadSettings = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/seo', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });
      const result = await response.json();
      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to load SEO settings.');
      const merged = { ...DEFAULT_SEO_SETTINGS, ...result.settings } as SEOSettingsData;
      setSettings(merged);
      setKeywordText(merged.targetKeywords.join('\n'));
      setSitemapPathText(merged.sitemapAdditionalPaths.join('\n'));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load SEO settings.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => {
    void loadSettings();
  }, [loadSettings]);

  const sitemapPreview = useMemo(() => {
    const base = settings.siteUrl.trim().replace(/\/$/, '') || 'https://your-domain.com';
    return `${base}/sitemap.xml`;
  }, [settings.siteUrl]);

  function update<K extends keyof SEOSettingsData>(key: K, value: SEOSettingsData[K]) {
    setSettings((current) => ({ ...current, [key]: value }));
  }

  function updatePage(index: number, patch: Partial<SEOPageSetting>) {
    setSettings((current) => ({
      ...current,
      pages: current.pages.map((page, pageIndex) => pageIndex === index ? { ...page, ...patch } : page),
    }));
  }

  function updateRedirect(index: number, patch: Partial<SEORedirectSetting>) {
    setSettings((current) => ({
      ...current,
      redirects: current.redirects.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item),
    }));
  }

  function updateInternalLink(index: number, patch: Partial<SEOInternalLinkSetting>) {
    setSettings((current) => ({
      ...current,
      internalLinks: current.internalLinks.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item),
    }));
  }

  async function handleSave() {
    setSaving(true);
    setError('');
    setSuccess('');

    const payload: SEOSettingsData = {
      ...settings,
      targetKeywords: keywordText.split('\n').map((item) => item.trim()).filter(Boolean),
      sitemapAdditionalPaths: sitemapPathText.split('\n').map((item) => item.trim()).filter(Boolean),
    };

    try {
      const response = await fetch('/api/admin/seo', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }
      if (!response.ok || !result.success) {
        const fields = result.details
          ? Object.entries(result.details).flatMap(([field, messages]) =>
              Array.isArray(messages) ? messages.map((message) => `${field}: ${message}`) : []
            ).join('\n')
          : '';
        throw new Error(fields || result.formErrors?.join('\n') || result.error || 'Unable to save SEO settings.');
      }
      const saved = { ...DEFAULT_SEO_SETTINGS, ...result.settings } as SEOSettingsData;
      setSettings(saved);
      setKeywordText(saved.targetKeywords.join('\n'));
      setSitemapPathText(saved.sitemapAdditionalPaths.join('\n'));
      setSuccess('SEO settings saved successfully. Public metadata and sitemap will use the saved settings where configured.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save SEO settings.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-[70vh] items-center justify-center bg-[#f5f3ee]">
        <div className="text-center">
          <LoaderCircle className="mx-auto animate-spin text-blue-600" size={30} />
          <p className="mt-3 text-sm text-slate-500">Loading SEO settings...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f5f3ee] px-4 py-6 md:px-8 md:py-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex min-w-0 flex-col justify-between gap-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm md:p-6 xl:flex-row xl:items-center">
          <div className="flex min-w-0 items-start gap-3">
            <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-blue-700">
              <Search size={22} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-bold tracking-[2px] text-blue-600">ADMINISTRATION / WEBSITE</p>
              <h1 className="mt-1 text-xl font-bold text-slate-900 md:text-2xl">SEO & Keyword Management</h1>
              <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-500">Manage search titles, descriptions, target keywords, canonical paths, redirects, structured data, sitemap entries, and Google site verification.</p>
            </div>
          </div>
          <div className="flex w-full flex-wrap items-center justify-end gap-2 xl:w-auto xl:shrink-0">
            <button type="button" onClick={() => { setRefreshing(true); void loadSettings(false); }} disabled={refreshing || saving} className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50">
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Refresh
            </button>
            <button type="button" onClick={handleSave} disabled={saving} className="inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-blue-800 disabled:opacity-50">
              {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}
              {saving ? 'Saving...' : 'Save SEO Settings'}
            </button>
          </div>
        </header>

        {error && <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"><AlertCircle size={17} className="mt-0.5 shrink-0" /><p className="whitespace-pre-line">{error}</p></div>}
        {success && <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><CheckCircle2 size={17} className="mt-0.5 shrink-0" /><p>{success}</p></div>}

        <Section title="1. Website Identity & Default Metadata" description="These values provide the default search metadata for public pages that do not define their own page-level metadata.">
          <div className="grid gap-5 md:grid-cols-2">
            <Field label="Public Website URL" value={settings.siteUrl} onChange={(value) => update('siteUrl', value)} placeholder="https://www.yourdomain.com" helper="Set this to the final production domain. It is used for canonical URLs, sitemap links, and structured data." />
            <Field label="Website / Business Name" value={settings.siteName} onChange={(value) => update('siteName', value)} placeholder="PECE Sign and Seal | pirma.elektronika" />
            <div className="md:col-span-2"><Field label="Default Page Title" value={settings.defaultTitle} onChange={(value) => update('defaultTitle', value)} placeholder="PECE Sign and Seal | pirma.elektronika" helper="Recommended: keep the title descriptive and concise." /></div>
            <div className="md:col-span-2"><TextArea label="Default Meta Description" value={settings.defaultDescription} onChange={(value) => update('defaultDescription', value)} rows={3} helper="Write a unique, accurate summary of the business. Avoid keyword lists or repeated phrases." /></div>
            <div className="md:col-span-2"><TextArea label="Target Keywords (one per line)" value={keywordText} onChange={setKeywordText} rows={5} helper="Use only keywords relevant to actual services offered. Search engines may not use the keywords meta tag as a ranking signal, but the list can help your team manage targeting." /></div>
          </div>
        </Section>

        <Section title="2. Page Titles, Meta Descriptions & Canonical URLs" description="Maintain a page-level SEO record for each public route. These records can be connected to each route's Next.js generateMetadata function.">
          <div className="space-y-4">
            {settings.pages.map((page, index) => (
              <div key={`${page.path}-${index}`} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 md:p-5">
                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800">Page SEO #{index + 1}</span>
                  <button type="button" onClick={() => update('pages', settings.pages.filter((_, pageIndex) => pageIndex !== index))} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"><Trash2 size={13} /> Remove</button>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <Field label="Page Path" value={page.path} onChange={(value) => updatePage(index, { path: value })} placeholder="/quotation" helper="Internal path beginning with /." />
                  <Field label="Page Title" value={page.title} onChange={(value) => updatePage(index, { title: value })} placeholder="Request a Quotation | PECE" />
                  <div className="md:col-span-2"><TextArea label="Meta Description" value={page.description} onChange={(value) => updatePage(index, { description: value })} rows={2} placeholder="Summarize this specific page." /></div>
                  <Field label="Canonical Path" value={page.canonicalPath} onChange={(value) => updatePage(index, { canonicalPath: value })} placeholder="/quotation" helper="Leave blank to use the page path." />
                  <Field label="Open Graph Image URL" value={page.ogImage} onChange={(value) => updatePage(index, { ogImage: value })} placeholder="https://.../social-preview.jpg" />
                  <div className="md:col-span-2"><TextArea label="Page Keywords (one per line)" value={page.keywords.join('\n')} onChange={(value) => updatePage(index, { keywords: value.split('\n').map((item) => item.trim()).filter(Boolean) })} rows={2} /></div>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 md:col-span-2"><input type="checkbox" checked={page.noIndex} onChange={(event) => updatePage(index, { noIndex: event.target.checked })} className="h-4 w-4 rounded border-slate-300 text-blue-600" /> Do not allow search engines to index this page (noindex)</label>
                </div>
              </div>
            ))}
            <button type="button" onClick={() => update('pages', [...settings.pages, blankPage()])} className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-700 hover:bg-blue-100"><Plus size={15} /> Add Page SEO Record</button>
          </div>
        </Section>

        <Section title="3. Custom Page URLs (Redirects)" description="Add permanent internal redirects when a public page URL changes. Keep the destination active and avoid redirect chains.">
          <div className="space-y-3">
            {settings.redirects.map((item, index) => (
              <div key={`${item.fromPath}-${index}`} className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 md:grid-cols-[1fr_1fr_auto_auto] md:items-end">
                <Field label="Old Path" value={item.fromPath} onChange={(value) => updateRedirect(index, { fromPath: value })} placeholder="/old-service" />
                <Field label="New Path" value={item.toPath} onChange={(value) => updateRedirect(index, { toPath: value })} placeholder="/services/new-service" />
                <label className="flex items-center gap-2 pb-3 text-xs text-slate-700"><input type="checkbox" checked={item.enabled} onChange={(event) => updateRedirect(index, { enabled: event.target.checked })} className="h-4 w-4 rounded border-slate-300" /> Enabled</label>
                <button type="button" onClick={() => update('redirects', settings.redirects.filter((_, itemIndex) => itemIndex !== index))} className="mb-2 rounded-md p-2 text-red-600 hover:bg-red-50" aria-label="Remove redirect"><Trash2 size={16} /></button>
              </div>
            ))}
            <button type="button" onClick={() => update('redirects', [...settings.redirects, blankRedirect()])} className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-700 hover:bg-blue-100"><Plus size={15} /> Add URL Redirect</button>
            <p className="text-[11px] leading-5 text-amber-700">Redirect rules are saved here. They take effect only after the URL redirect handler is installed and the destination has been checked.</p>
          </div>
        </Section>

        <Section title="4. Internal Links" description="Keep a simple reference list of useful internal destinations and suggested anchor text for content editing.">
          <div className="space-y-3">
            {settings.internalLinks.map((item, index) => (
              <div key={`${item.label}-${index}`} className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 md:grid-cols-3 md:items-end">
                <Field label="Link Label" value={item.label} onChange={(value) => updateInternalLink(index, { label: value })} placeholder="Request a Quotation" />
                <Field label="Internal Path" value={item.path} onChange={(value) => updateInternalLink(index, { path: value })} placeholder="/quotation" />
                <div className="flex items-end gap-2"><div className="min-w-0 flex-1"><Field label="Suggested Anchor Text" value={item.anchorText} onChange={(value) => updateInternalLink(index, { anchorText: value })} placeholder="Get a Quotation" /></div><button type="button" onClick={() => update('internalLinks', settings.internalLinks.filter((_, linkIndex) => linkIndex !== index))} className="mb-1 rounded-md p-2 text-red-600 hover:bg-red-50" aria-label="Remove internal link"><Trash2 size={16} /></button></div>
              </div>
            ))}
            <button type="button" onClick={() => update('internalLinks', [...settings.internalLinks, blankInternalLink()])} className="inline-flex items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-4 py-2.5 text-xs font-bold text-blue-700 hover:bg-blue-100"><Plus size={15} /> Add Internal Link</button>
          </div>
        </Section>

        <Section title="5. Structured Data (JSON-LD)" description="Add a valid Schema.org JSON-LD object. The website uses a safe ProfessionalService default when this field is empty.">
          <TextArea label="Structured Data JSON" value={settings.structuredData} onChange={(value) => update('structuredData', value)} rows={10} placeholder={'{\n  "@context": "https://schema.org",\n  "@type": "ProfessionalService",\n  "name": "PECE Sign and Seal | pirma.elektronika"\n}'} helper="Enter one JSON object, not JavaScript. Avoid unverified addresses, ratings, prices, or professional credentials." />
        </Section>

        <Section title="6. XML Sitemap" description="The sitemap route includes core public pages, published service pages, configured indexable pages, and additional internal paths.">
          <div className="rounded-lg border border-blue-100 bg-blue-50 p-4">
            <p className="text-xs font-semibold text-blue-900">Sitemap URL</p>
            <p className="mt-1 break-all font-mono text-sm text-blue-800">{sitemapPreview}</p>
            <a href="/sitemap.xml" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-blue-700 hover:underline">Open sitemap <ExternalLink size={13} /></a>
          </div>
          <TextArea label="Additional Public Paths (one path per line)" value={sitemapPathText} onChange={setSitemapPathText} rows={4} placeholder={'/about\n/contact'} helper="Only add real public pages that return a successful page response. Do not add admin, API, or private URLs." />
        </Section>

        <Section title="7. Google Search Console" description="Verify the production site with the HTML meta-tag method. Search performance reporting requires a verified property and Google API authorization separately.">
          <Field label="Google Site Verification Token" value={settings.googleSiteVerification} onChange={(value) => update('googleSiteVerification', value)} placeholder="Paste only the token value from Google's HTML tag" helper="Paste the content value only, not the entire meta tag. Next.js will publish it as google-site-verification metadata." />
          <div className="flex flex-wrap items-center gap-3">
            <a href="https://search.google.com/search-console" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">Open Google Search Console <ExternalLink size={14} /></a>
            <a href="/robots.txt" target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50">View robots.txt <ExternalLink size={14} /></a>
          </div>
          <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-800">Search Console clicks, impressions, queries, and average position are not displayed by this token alone. Those reports require an authorized Google Search Console API connection. Your existing Visitor Analytics dashboard is separate first-party website traffic data.</p>
        </Section>

        <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:items-center">
          <p className="text-xs leading-5 text-slate-500">Review every page path and production domain before publishing. Changes to metadata can affect how search engines and social platforms display your pages.</p>
          <button type="button" onClick={handleSave} disabled={saving} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-xs font-bold text-white hover:bg-blue-800 disabled:opacity-50">
            {saving ? <LoaderCircle size={15} className="animate-spin" /> : <Save size={15} />}
            {saving ? 'Saving...' : 'Save SEO Settings'}
          </button>
        </div>
      </div>
    </main>
  );
}
