'use client';

import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  Users, MapPin, Search, RefreshCw, LoaderCircle, Plus, Pencil, X,
  CheckCircle2, ShieldCheck, Megaphone, Target,
  Copy, MousePointerClick, Trash2, Save, Filter,
} from 'lucide-react';

const CATEGORIES = [
  { value: 'residential', label: 'Residential' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'contractor', label: 'Contractors' },
  { value: 'engineering-consultant', label: 'Engineering Consultants' },
  { value: 'industrial', label: 'Industrial' },
  { value: 'government-related', label: 'Government-related' },
] as const;

const CHANNELS = [
  'facebook', 'instagram', 'linkedin', 'youtube', 'messenger',
  'whatsapp', 'email', 'website', 'other',
] as const;

type Category = (typeof CATEGORIES)[number]['value'];
type AudienceRecord = {
  inquiryId: string;
  referenceNumber: string;
  fullName: string;
  companyName: string;
  serviceRequired: string;
  projectLocation: string;
  submittedAt: string | null;
  profile: null | {
    id: string;
    category: Category;
    region: string;
    province: string;
    city: string;
    marketingConsent: boolean;
  };
};

type Campaign = {
  id: string;
  name: string;
  description: string;
  objective: string;
  channels: string[];
  targetCategories: Category[];
  targetRegions: string[];
  destinationUrl: string;
  trackingSlug: string;
  startDate: string | null;
  endDate: string | null;
  status: 'draft' | 'scheduled' | 'active' | 'paused' | 'completed';
  budget: number;
  clickCount: number;
  eligibleAudience: number;
};

type Promotion = {
  id: string;
  title: string;
  status: string;
  clickCount: number;
  startDate: string | null;
  endDate: string | null;
};

type AudienceStats = {
  totalInquiries: number;
  classified: number;
  unclassified: number;
  marketingConsented: number;
  categoryCounts: Record<string, number>;
};

type CampaignDraft = {
  name: string;
  description: string;
  objective: string;
  channels: string[];
  targetCategories: Category[];
  targetRegionsText: string;
  destinationUrl: string;
  startDate: string;
  endDate: string;
  status: Campaign['status'];
  budget: string;
};

const emptyStats: AudienceStats = {
  totalInquiries: 0,
  classified: 0,
  unclassified: 0,
  marketingConsented: 0,
  categoryCounts: {},
};

const emptyCampaign: CampaignDraft = {
  name: '', description: '', objective: '', channels: ['facebook'],
  targetCategories: [], targetRegionsText: '', destinationUrl: '',
  startDate: '', endDate: '', status: 'draft', budget: '0',
};

function dateInputValue(value?: string | null) {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(parsed);
}

function displayDate(value?: string | null) {
  if (!value) return '—';
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? '—' : parsed.toLocaleDateString('en-PH', {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'Asia/Manila',
  });
}

function categoryLabel(value?: string | null) {
  return CATEGORIES.find((item) => item.value === value)?.label ?? 'Unclassified';
}

function statusClass(status: string) {
  switch (status) {
    case 'active': return 'bg-emerald-500/15 text-emerald-300';
    case 'scheduled': return 'bg-blue-500/15 text-blue-300';
    case 'paused': return 'bg-amber-500/15 text-amber-300';
    case 'completed': return 'bg-[#162d49] text-slate-200';
    default: return 'bg-[#162d49] text-slate-400';
  }
}

export default function AudienceMarketingPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'audience' | 'campaigns'>('audience');
  const [records, setRecords] = useState<AudienceRecord[]>([]);
  const [stats, setStats] = useState<AudienceStats>(emptyStats);
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [promotions, setPromotions] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [regionFilter, setRegionFilter] = useState('');
  const [audienceModal, setAudienceModal] = useState<AudienceRecord | null>(null);
  const [audienceCategory, setAudienceCategory] = useState<Category>('residential');
  const [region, setRegion] = useState('');
  const [province, setProvince] = useState('');
  const [city, setCity] = useState('');
  const [savingAudience, setSavingAudience] = useState(false);
  const [campaignModal, setCampaignModal] = useState(false);
  const [editingCampaign, setEditingCampaign] = useState<string | null>(null);
  const [campaignDraft, setCampaignDraft] = useState<CampaignDraft>(emptyCampaign);
  const [savingCampaign, setSavingCampaign] = useState(false);

  const loadData = useCallback(async (quiet = false) => {
    try {
      if (quiet) setRefreshing(true); else setLoading(true);
      setError('');
      const [audienceResponse, campaignResponse] = await Promise.all([
        fetch('/api/admin/audience', { cache: 'no-store', credentials: 'include' }),
        fetch('/api/admin/campaigns', { cache: 'no-store', credentials: 'include' }),
      ]);
      if (audienceResponse.status === 401 || campaignResponse.status === 401) {
        router.replace('/admin/login');
        return;
      }
      const [audienceResult, campaignResult] = await Promise.all([
        audienceResponse.json(), campaignResponse.json(),
      ]);
      if (!audienceResponse.ok || !audienceResult.success) {
        throw new Error(audienceResult.error || 'Unable to load audience data.');
      }
      if (!campaignResponse.ok || !campaignResult.success) {
        throw new Error(campaignResult.error || 'Unable to load campaign data.');
      }
      setRecords(audienceResult.records ?? []);
      setStats(audienceResult.stats ?? emptyStats);
      setCampaigns(campaignResult.campaigns ?? []);
      setPromotions(campaignResult.promotions ?? []);
    } catch (loadError) {
      console.error('Audience and marketing loading error:', loadError);
      setError(loadError instanceof Error ? loadError.message : 'Unable to load audience and marketing data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  useEffect(() => { void loadData(); }, [loadData]);

  const filteredRecords = useMemo(() => records.filter((record) => {
    if (categoryFilter !== 'all' && record.profile?.category !== categoryFilter) return false;
    if (regionFilter.trim()) {
      const place = [record.profile?.region, record.profile?.province, record.profile?.city]
        .filter(Boolean).join(' ').toLowerCase();
      if (!place.includes(regionFilter.trim().toLowerCase())) return false;
    }
    const term = search.trim().toLowerCase();
    if (!term) return true;
    return [record.referenceNumber, record.fullName, record.companyName, record.serviceRequired, record.projectLocation]
      .join(' ').toLowerCase().includes(term);
  }), [records, categoryFilter, regionFilter, search]);

  function openAudienceEditor(record: AudienceRecord) {
    setAudienceModal(record);
    setAudienceCategory(record.profile?.category ?? 'residential');
    setRegion(record.profile?.region ?? '');
    setProvince(record.profile?.province ?? '');
    setCity(record.profile?.city ?? '');
  }

  async function saveAudience(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!audienceModal) return;
    try {
      setSavingAudience(true);
      const response = await fetch('/api/admin/audience', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          inquiryId: audienceModal.inquiryId, category: audienceCategory,
          region, province, city,
        }),
      });
      const result = await response.json();
      if (response.status === 401) { router.replace('/admin/login'); return; }
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to save audience profile.');
      setAudienceModal(null);
      await loadData(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save audience profile.');
    } finally { setSavingAudience(false); }
  }

  async function removeAudience(record: AudienceRecord) {
    if (!record.profile) return;
    if (!window.confirm(`Remove the audience classification for ${record.referenceNumber}?`)) return;
    try {
      const response = await fetch(`/api/admin/audience?inquiryId=${encodeURIComponent(record.inquiryId)}`, {
        method: 'DELETE', credentials: 'include',
      });
      const result = await response.json();
      if (response.status === 401) { router.replace('/admin/login'); return; }
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to remove classification.');
      await loadData(true);
    } catch (removeError) {
      setError(removeError instanceof Error ? removeError.message : 'Unable to remove classification.');
    }
  }

  function openCampaignEditor(campaign?: Campaign) {
    if (campaign) {
      setEditingCampaign(campaign.id);
      setCampaignDraft({
        name: campaign.name, description: campaign.description, objective: campaign.objective,
        channels: campaign.channels, targetCategories: campaign.targetCategories,
        targetRegionsText: campaign.targetRegions.join(', '), destinationUrl: campaign.destinationUrl,
        startDate: dateInputValue(campaign.startDate), endDate: dateInputValue(campaign.endDate),
        status: campaign.status, budget: String(campaign.budget ?? 0),
      });
    } else {
      setEditingCampaign(null);
      setCampaignDraft(emptyCampaign);
    }
    setCampaignModal(true);
  }

  function toggleListValue<T extends string>(values: T[], value: T, setter: (next: T[]) => void) {
    setter(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]);
  }

  async function saveCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      setSavingCampaign(true);
      const payload = {
        ...campaignDraft,
        targetRegions: campaignDraft.targetRegionsText.split(',').map((item) => item.trim()).filter(Boolean),
        budget: Number(campaignDraft.budget || 0),
        startDate: campaignDraft.startDate,
        endDate: campaignDraft.endDate,
      } as Record<string, unknown>;
      delete payload.targetRegionsText;
      if (editingCampaign) payload.id = editingCampaign;
      const response = await fetch('/api/admin/campaigns', {
        method: editingCampaign ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (response.status === 401) { router.replace('/admin/login'); return; }
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to save campaign.');
      setCampaignModal(false);
      await loadData(true);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save campaign.');
    } finally { setSavingCampaign(false); }
  }

  async function deleteCampaign(campaign: Campaign) {
    if (!window.confirm(`Delete campaign "${campaign.name}"?`)) return;
    try {
      const response = await fetch(`/api/admin/campaigns?id=${encodeURIComponent(campaign.id)}`, {
        method: 'DELETE', credentials: 'include',
      });
      const result = await response.json();
      if (response.status === 401) { router.replace('/admin/login'); return; }
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to delete campaign.');
      await loadData(true);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete campaign.');
    }
  }

  async function copyTrackingLink(slug: string) {
    const link = `${window.location.origin}/api/public/campaigns/${slug}`;
    try {
      await navigator.clipboard.writeText(link);
      window.alert('Tracking link copied. Use this URL in your campaign materials.');
    } catch {
      window.prompt('Copy this campaign tracking URL:', link);
    }
  }

  if (loading) {
    return <main className="flex min-h-[70vh] items-center justify-center bg-[#061326]"><div className="text-center"><LoaderCircle className="mx-auto mb-3 animate-spin text-blue-300" size={30} /><p className="text-sm text-slate-400">Loading audience and marketing data...</p></div></main>;
  }

  return (
    <main className="min-h-screen bg-[#061326]">
      <header className="border-b border-amber-400/30 bg-[#0b1b32] px-5 py-5 shadow-[0_8px_30px_rgba(0,0,0,0.18)] md:px-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <p className="text-[10px] font-bold tracking-[2px] text-blue-300">ADMINISTRATION / GROWTH</p>
            <h1 className="mt-1 text-xl font-bold text-slate-50">Audience & Marketing Management</h1>
            <p className="mt-1 text-xs text-slate-400">Organize customer segments and monitor marketing campaign performance.</p>
          </div>
          <button type="button" onClick={() => loadData(true)} disabled={refreshing} className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#263e5d] bg-[#0b1b32] px-4 py-2.5 text-xs font-semibold text-slate-400 hover:bg-[#10233d] disabled:opacity-50">
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Refresh data
          </button>
        </div>
      </header>

      <div className="space-y-6 p-5 md:p-8">
        {error && <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-3 text-xs text-red-300">{error}</div>}

        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setActiveTab('audience')} className={`inline-flex items-center gap-2 rounded-lg px-4 py-3 text-xs font-bold ${activeTab === 'audience' ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-lg shadow-blue-950/30' : 'border border-[#263e5d] bg-[#0b1b32] text-slate-300 hover:bg-[#142b48]'}`}><Users size={16} /> Audience Segments</button>
          <button type="button" onClick={() => setActiveTab('campaigns')} className={`inline-flex items-center gap-2 rounded-lg px-4 py-3 text-xs font-bold ${activeTab === 'campaigns' ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-lg shadow-blue-950/30' : 'border border-[#263e5d] bg-[#0b1b32] text-slate-300 hover:bg-[#142b48]'}`}><Megaphone size={16} /> Campaigns & Promotions</button>
        </div>

        {activeTab === 'audience' ? (
          <>
            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {[
                { label: 'Total Inquiries', value: stats.totalInquiries, icon: Users, color: 'text-blue-300', bg: 'bg-blue-500/10' },
                { label: 'Classified Profiles', value: stats.classified, icon: Target, color: 'text-indigo-300', bg: 'bg-indigo-500/10' },
                { label: 'Unclassified', value: stats.unclassified, icon: Filter, color: 'text-amber-300', bg: 'bg-amber-500/10' },
                { label: 'Marketing Opt-ins', value: stats.marketingConsented, icon: ShieldCheck, color: 'text-emerald-300', bg: 'bg-emerald-500/10' },
              ].map((card) => {
                const Icon = card.icon;
                return <article key={card.label} className="rounded-xl border border-[#263e5d] bg-[#0b1b32] p-5 shadow-sm"><div className="flex items-center justify-between"><span className="text-xs text-slate-400">{card.label}</span><span className={`grid h-9 w-9 place-items-center rounded-lg ${card.bg} ${card.color}`}><Icon size={18} /></span></div><strong className="mt-3 block text-3xl font-bold tabular-nums text-slate-50">{card.value}</strong></article>;
              })}
            </section>

            <section className="rounded-xl border border-[#263e5d] bg-[#0b1b32] p-5 shadow-sm">
              <div className="mb-5 flex min-w-0 flex-col gap-4">
                <div className="min-w-0">
                  <h2 className="font-bold text-slate-50">Customer Audience</h2>
                  <p className="mt-1 text-xs text-slate-400">
                    Classify existing inquiries and assign an optional geographic segment.
                  </p>
                </div>

                <div className="grid w-full min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {/* Customer / inquiry search */}
                  <div className="relative min-w-0">
                    <Search
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      size={15}
                    />
                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Search customer or inquiry"
                      className="w-full min-w-0 rounded-lg border border-[#263e5d] bg-[#071a30] py-2.5 pl-9 pr-3 text-xs text-slate-100 outline-none placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>

                  {/* Category filter */}
                  <select
                    value={categoryFilter}
                    onChange={(event) => setCategoryFilter(event.target.value)}
                    className="w-full min-w-0 rounded-lg border border-[#263e5d] bg-[#071a30] px-3 py-2.5 text-xs text-slate-100 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option className="bg-[#0b1b32] text-slate-100" value="all">
                      All categories
                    </option>
                    <option className="bg-[#0b1b32] text-slate-100" value="unclassified">
                      Unclassified
                    </option>
                    {CATEGORIES.map((item) => (
                      <option
                        className="bg-[#0b1b32] text-slate-100"
                        value={item.value}
                        key={item.value}
                      >
                        {item.label}
                      </option>
                    ))}
                  </select>

                  {/* Geographic filter */}
                  <div className="relative min-w-0">
                    <MapPin
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                      size={14}
                    />
                    <input
                      value={regionFilter}
                      onChange={(event) => setRegionFilter(event.target.value)}
                      placeholder="Region / province / city"
                      className="w-full min-w-0 rounded-lg border border-[#263e5d] bg-[#071a30] py-2.5 pl-9 pr-3 text-xs text-slate-100 outline-none placeholder:text-slate-400 focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"
                    />
                  </div>
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 mb-5">
                {CATEGORIES.map((item) => <div key={item.value} className="flex items-center justify-between rounded-lg bg-[#10233d] px-4 py-3"><span className="text-xs font-medium text-slate-400">{item.label}</span><strong className="text-sm tabular-nums text-slate-50">{stats.categoryCounts[item.value] ?? 0}</strong></div>)}
              </div>

              {filteredRecords.length === 0 ? (
                <div className="rounded-lg border border-dashed border-[#304968] px-5 py-12 text-center"><Users className="mx-auto mb-3 text-slate-400" size={32} /><p className="text-sm font-semibold text-slate-200">No inquiry records found</p><p className="mt-1 text-xs text-slate-400">New customer inquiries will appear here.</p></div>
              ) : (
                <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left"><thead><tr className="border-b border-[#263e5d] text-[10px] uppercase tracking-wider text-slate-400"><th className="px-3 py-3">Inquiry / Customer</th><th className="px-3 py-3">Service</th><th className="px-3 py-3">Audience category</th><th className="px-3 py-3">Location segment</th><th className="px-3 py-3">Marketing consent</th><th className="px-3 py-3 text-right">Action</th></tr></thead><tbody>
                  {filteredRecords.map((record) => <tr key={record.inquiryId} className="border-b border-[#1d3452] last:border-0 hover:bg-[#102844]"><td className="px-3 py-4"><strong className="block text-xs text-slate-100">{record.fullName}</strong><span className="mt-1 block text-[10px] text-slate-400">{record.referenceNumber}{record.companyName ? ` · ${record.companyName}` : ''}</span></td><td className="px-3 py-4 text-xs text-slate-400">{record.serviceRequired || '—'}</td><td className="px-3 py-4"><span className="rounded-full bg-blue-500/10 px-2.5 py-1 text-[10px] font-semibold text-blue-300">{categoryLabel(record.profile?.category)}</span></td><td className="px-3 py-4 text-xs text-slate-400">{[record.profile?.city, record.profile?.province, record.profile?.region].filter(Boolean).join(', ') || record.projectLocation || '—'}</td><td className="px-3 py-4">{record.profile?.marketingConsent ? <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-300"><CheckCircle2 size={13} /> Opted in</span> : <span className="text-[10px] text-slate-400">Not opted in</span>}</td><td className="px-3 py-4 text-right"><div className="inline-flex items-center gap-1"><button type="button" onClick={() => openAudienceEditor(record)} className="inline-flex items-center gap-1 rounded-lg border border-[#263e5d] px-2.5 py-2 text-[10px] font-semibold text-slate-400 hover:bg-[#162d49]"><Pencil size={12} /> {record.profile ? 'Edit' : 'Classify'}</button>{record.profile && <button type="button" onClick={() => removeAudience(record)} className="grid h-8 w-8 place-items-center rounded-lg text-red-300 hover:bg-red-500/10" aria-label="Remove classification"><Trash2 size={14} /></button>}</div></td></tr>)}
                </tbody></table></div>
              )}
              <p className="mt-4 text-[10px] text-slate-400">Showing up to 1,000 recent inquiry records. Customer email and phone numbers are intentionally not displayed in this audience view.</p>
            </section>
          </>
        ) : (
          <>
            <section className="grid gap-4 sm:grid-cols-3">
              <article className="rounded-xl border border-[#263e5d] bg-[#0b1b32] p-5 shadow-sm"><p className="text-xs text-slate-400">Campaigns</p><strong className="mt-2 block text-3xl font-bold text-slate-50">{campaigns.length}</strong></article>
              <article className="rounded-xl border border-[#263e5d] bg-[#0b1b32] p-5 shadow-sm"><p className="text-xs text-slate-400">Tracked campaign clicks</p><strong className="mt-2 block text-3xl font-bold text-slate-50">{campaigns.reduce((total, item) => total + item.clickCount, 0)}</strong></article>
              <article className="rounded-xl border border-[#263e5d] bg-[#0b1b32] p-5 shadow-sm"><p className="text-xs text-slate-400">Existing promotions</p><strong className="mt-2 block text-3xl font-bold text-slate-50">{promotions.length}</strong></article>
            </section>

            <section className="rounded-xl border border-[#263e5d] bg-[#0b1b32] p-5 shadow-sm">
              <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-center"><div><h2 className="font-bold text-slate-50">Marketing Campaigns</h2><p className="mt-1 text-xs text-slate-400">Create trackable links and select consented audience segments.</p></div><button type="button" onClick={() => openCampaignEditor()} className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2.5 text-xs font-bold text-white hover:from-blue-500 hover:to-cyan-400"><Plus size={15} /> New Campaign</button></div>
              {campaigns.length === 0 ? <div className="rounded-lg border border-dashed border-[#304968] px-5 py-12 text-center"><Megaphone className="mx-auto mb-3 text-slate-400" size={32} /><p className="text-sm font-semibold text-slate-200">No campaigns created yet</p><p className="mt-1 text-xs text-slate-400">Create a campaign to generate a trackable URL.</p></div> : <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left"><thead><tr className="border-b border-[#263e5d] text-[10px] uppercase tracking-wider text-slate-400"><th className="px-3 py-3">Campaign</th><th className="px-3 py-3">Channels</th><th className="px-3 py-3">Audience estimate</th><th className="px-3 py-3">Schedule</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Clicks</th><th className="px-3 py-3 text-right">Actions</th></tr></thead><tbody>{campaigns.map((campaign) => <tr key={campaign.id} className="border-b border-[#1d3452] last:border-0"><td className="px-3 py-4"><strong className="block text-xs text-slate-100">{campaign.name}</strong><span className="mt-1 block max-w-[220px] truncate text-[10px] text-slate-400">{campaign.objective || campaign.description || 'No objective added'}</span></td><td className="px-3 py-4 text-[10px] text-slate-400">{campaign.channels.join(', ')}</td><td className="px-3 py-4"><strong className="text-xs text-slate-100">{campaign.eligibleAudience}</strong><span className="mt-1 block text-[10px] text-slate-400">consented profiles</span></td><td className="px-3 py-4 text-[10px] text-slate-400">{displayDate(campaign.startDate)} – {displayDate(campaign.endDate)}</td><td className="px-3 py-4"><span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold capitalize ${statusClass(campaign.status)}`}>{campaign.status}</span></td><td className="px-3 py-4"><span className="inline-flex items-center gap-1 text-xs font-bold tabular-nums text-slate-100"><MousePointerClick size={13} /> {campaign.clickCount}</span></td><td className="px-3 py-4"><div className="flex justify-end gap-1"><button type="button" onClick={() => copyTrackingLink(campaign.trackingSlug)} className="grid h-8 w-8 place-items-center rounded-lg text-blue-300 hover:bg-blue-500/10" title="Copy tracking URL"><Copy size={14} /></button><button type="button" onClick={() => openCampaignEditor(campaign)} className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-[#162d49]" title="Edit"><Pencil size={14} /></button><button type="button" onClick={() => deleteCampaign(campaign)} className="grid h-8 w-8 place-items-center rounded-lg text-red-300 hover:bg-red-500/10" title="Delete"><Trash2 size={14} /></button></div></td></tr>)}</tbody></table></div>}
              <div className="mt-4 rounded-lg border border-blue-400/25 bg-blue-500/10 p-4"><p className="text-xs font-bold text-blue-100">How campaign tracking works</p><p className="mt-1 text-[11px] leading-5 text-blue-200">Copy the tracking URL and use it in campaign posts, messages, or email. When a visitor opens an active campaign link, the click is recorded and the visitor is redirected to the destination. Clicks are raw events, not unique people or confirmed inquiries.</p></div>
            </section>

            <section className="rounded-xl border border-[#263e5d] bg-[#0b1b32] p-5 shadow-sm">
              <div className="mb-4"><h2 className="font-bold text-slate-50">Promotion Performance</h2><p className="mt-1 text-xs text-slate-400">Click counts from your existing Promotions module.</p></div>
              {promotions.length === 0 ? <p className="rounded-lg bg-[#10233d] p-5 text-center text-xs text-slate-400">No promotions available yet.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left"><thead><tr className="border-b border-[#263e5d] text-[10px] uppercase tracking-wider text-slate-400"><th className="px-3 py-3">Promotion</th><th className="px-3 py-3">Status</th><th className="px-3 py-3">Schedule</th><th className="px-3 py-3 text-right">Clicks</th></tr></thead><tbody>{promotions.map((promotion) => <tr key={promotion.id} className="border-b border-[#1d3452] last:border-0"><td className="px-3 py-3 text-xs font-semibold text-slate-100">{promotion.title}</td><td className="px-3 py-3 text-xs capitalize text-slate-400">{promotion.status}</td><td className="px-3 py-3 text-[10px] text-slate-400">{displayDate(promotion.startDate)} – {displayDate(promotion.endDate)}</td><td className="px-3 py-3 text-right text-xs font-bold tabular-nums text-slate-100">{promotion.clickCount}</td></tr>)}</tbody></table></div>}
            </section>
          </>
        )}
      </div>

      {audienceModal && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"><div className="my-8 w-full max-w-xl rounded-2xl bg-[#0b1b32] shadow-2xl"><div className="flex items-center justify-between border-b border-[#1d3452] p-5"><div><h2 className="font-bold text-slate-50">Classify Customer Audience</h2><p className="mt-1 text-xs text-slate-400">{audienceModal.referenceNumber} · {audienceModal.fullName}</p></div><button type="button" onClick={() => setAudienceModal(null)} className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-[#162d49]"><X size={18} /></button></div><form onSubmit={saveAudience} className="space-y-4 p-5"><div><label className="mb-1.5 block text-xs font-semibold text-slate-200">Customer category *</label><select value={audienceCategory} onChange={(event) => setAudienceCategory(event.target.value as Category)} className="w-full rounded-lg border border-[#263e5d] px-3 py-3 text-sm bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20">{CATEGORIES.map((item) => <option className="bg-[#0b1b32] text-slate-100" key={item.value} value={item.value}>{item.label}</option>)}</select></div><div className="grid gap-3 sm:grid-cols-3"><div><label className="mb-1.5 block text-xs font-semibold text-slate-200">Region</label><input value={region} onChange={(event) => setRegion(event.target.value)} maxLength={100} placeholder="e.g. CALABARZON" className="w-full rounded-lg border border-[#263e5d] px-3 py-2.5 text-xs bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" /></div><div><label className="mb-1.5 block text-xs font-semibold text-slate-200">Province</label><input value={province} onChange={(event) => setProvince(event.target.value)} maxLength={100} placeholder="e.g. Cavite" className="w-full rounded-lg border border-[#263e5d] px-3 py-2.5 text-xs bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" /></div><div><label className="mb-1.5 block text-xs font-semibold text-slate-200">City / Municipality</label><input value={city} onChange={(event) => setCity(event.target.value)} maxLength={100} placeholder="e.g. Bacoor" className="w-full rounded-lg border border-[#263e5d] px-3 py-2.5 text-xs bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" /></div></div><div className="flex items-start gap-3 rounded-xl border border-[#263e5d] bg-[#10233d] p-4">
  <ShieldCheck
    size={18}
    className={audienceModal.profile?.marketingConsent ? "mt-0.5 shrink-0 text-emerald-300" : "mt-0.5 shrink-0 text-slate-400"}
  />
  <div>
    <strong className="block text-xs text-slate-100">Marketing consent status</strong>
    <span className={`mt-1 block text-[11px] font-semibold ${audienceModal.profile?.marketingConsent ? "text-emerald-300" : "text-slate-400"}`}>
      {audienceModal.profile?.marketingConsent
        ? "Consented — verified from the customer's recorded consent."
        : "Not consented — no active marketing consent is recorded."}
    </span>
    <span className="mt-1 block text-[10px] leading-4 text-slate-400">
      This status is read-only. Customer consent must be recorded or withdrawn through the proper consent process, not edited from audience classification.
    </span>
  </div>
</div><div className="flex justify-end gap-2 border-t border-[#1d3452] pt-4"><button type="button" onClick={() => setAudienceModal(null)} className="rounded-lg border border-[#263e5d] px-4 py-2.5 text-xs font-semibold text-slate-400">Cancel</button><button type="submit" disabled={savingAudience} className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{savingAudience ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />} Save classification</button></div></form></div></div>}

      {campaignModal && <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/50 p-4"><div className="my-8 max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-[#0b1b32] shadow-2xl"><div className="sticky top-0 flex items-center justify-between border-b border-[#1d3452] bg-[#0b1b32] p-5"><div><h2 className="font-bold text-slate-50">{editingCampaign ? 'Edit Campaign' : 'Create Marketing Campaign'}</h2><p className="mt-1 text-xs text-slate-400">Set campaign dates, channels, audience and tracking destination.</p></div><button type="button" onClick={() => setCampaignModal(false)} className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-[#162d49]"><X size={18} /></button></div><form onSubmit={saveCampaign} className="space-y-5 p-5"><div className="grid gap-4 sm:grid-cols-2"><div className="sm:col-span-2"><label className="mb-1.5 block text-xs font-semibold text-slate-200">Campaign name *</label><input required minLength={3} maxLength={160} value={campaignDraft.name} onChange={(event) => setCampaignDraft({ ...campaignDraft, name: event.target.value })} className="w-full rounded-lg border border-[#263e5d] px-3 py-3 text-sm bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" placeholder="e.g. Q2 Engineering Services Awareness" /></div><div><label className="mb-1.5 block text-xs font-semibold text-slate-200">Objective</label><input value={campaignDraft.objective} onChange={(event) => setCampaignDraft({ ...campaignDraft, objective: event.target.value })} maxLength={300} className="w-full rounded-lg border border-[#263e5d] px-3 py-2.5 text-xs bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" placeholder="Generate qualified inquiries" /></div><div><label className="mb-1.5 block text-xs font-semibold text-slate-200">Budget (PHP)</label><input type="number" min="0" step="0.01" value={campaignDraft.budget} onChange={(event) => setCampaignDraft({ ...campaignDraft, budget: event.target.value })} className="w-full rounded-lg border border-[#263e5d] px-3 py-2.5 text-xs bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" /></div></div><div><label className="mb-1.5 block text-xs font-semibold text-slate-200">Description</label><textarea rows={3} maxLength={2000} value={campaignDraft.description} onChange={(event) => setCampaignDraft({ ...campaignDraft, description: event.target.value })} className="w-full rounded-lg border border-[#263e5d] px-3 py-2.5 text-xs bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" placeholder="Campaign notes and message summary..." /></div><div><label className="mb-2 block text-xs font-semibold text-slate-200">Channels *</label><div className="flex flex-wrap gap-2">{CHANNELS.map((channel) => <label key={channel} className={`cursor-pointer rounded-full border px-3 py-2 text-[10px] font-semibold capitalize ${campaignDraft.channels.includes(channel) ? 'border-blue-400 bg-blue-500/10 text-blue-300' : 'border-[#263e5d] text-slate-400'}`}><input type="checkbox" className="sr-only" checked={campaignDraft.channels.includes(channel)} onChange={() => toggleListValue(campaignDraft.channels, channel, (next) => setCampaignDraft({ ...campaignDraft, channels: next }))} />{channel}</label>)}</div></div><div><label className="mb-2 block text-xs font-semibold text-slate-200">Target customer categories</label><p className="mb-2 text-[10px] text-slate-400">Leave all unchecked to target all consented profiles.</p><div className="grid gap-2 sm:grid-cols-2">{CATEGORIES.map((item) => <label key={item.value} className="flex items-center gap-2 rounded-lg border border-[#1d3452] px-3 py-2 text-xs text-slate-400"><input type="checkbox" checked={campaignDraft.targetCategories.includes(item.value)} onChange={() => toggleListValue(campaignDraft.targetCategories, item.value, (next) => setCampaignDraft({ ...campaignDraft, targetCategories: next }))} className="h-4 w-4 accent-blue-600" />{item.label}</label>)}</div></div><div><label className="mb-1.5 block text-xs font-semibold text-slate-200">Target regions (optional)</label><input value={campaignDraft.targetRegionsText} onChange={(event) => setCampaignDraft({ ...campaignDraft, targetRegionsText: event.target.value })} className="w-full rounded-lg border border-[#263e5d] px-3 py-2.5 text-xs bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" placeholder="e.g. CALABARZON, NCR" /><p className="mt-1 text-[10px] text-slate-400">Separate region names with commas. Use the same region labels entered in audience profiles.</p></div><div><label className="mb-1.5 block text-xs font-semibold text-slate-200">Destination URL *</label><input required value={campaignDraft.destinationUrl} onChange={(event) => setCampaignDraft({ ...campaignDraft, destinationUrl: event.target.value })} className="w-full rounded-lg border border-[#263e5d] px-3 py-2.5 text-xs bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" placeholder="https://example.com or /quotation" /><p className="mt-1 text-[10px] text-slate-400">External destinations must use HTTPS. The tracking URL redirects to this destination.</p></div><div className="grid gap-3 sm:grid-cols-3"><div><label className="mb-1.5 block text-xs font-semibold text-slate-200">Start date *</label><input required type="date" value={campaignDraft.startDate} onChange={(event) => setCampaignDraft({ ...campaignDraft, startDate: event.target.value })} className="w-full rounded-lg border border-[#263e5d] px-3 py-2.5 text-xs bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" /></div><div><label className="mb-1.5 block text-xs font-semibold text-slate-200">End date *</label><input required type="date" value={campaignDraft.endDate} onChange={(event) => setCampaignDraft({ ...campaignDraft, endDate: event.target.value })} className="w-full rounded-lg border border-[#263e5d] px-3 py-2.5 text-xs bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20" /></div><div><label className="mb-1.5 block text-xs font-semibold text-slate-200">Status</label><select value={campaignDraft.status} onChange={(event) => setCampaignDraft({ ...campaignDraft, status: event.target.value as CampaignDraft['status'] })} className="w-full rounded-lg border border-[#263e5d] bg-[#0b1b32] px-3 py-2.5 text-xs bg-[#071a30] text-slate-100 placeholder:text-slate-400 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20"><option className="bg-[#0b1b32] text-slate-100" value="draft">Draft</option><option className="bg-[#0b1b32] text-slate-100" value="scheduled">Scheduled</option><option className="bg-[#0b1b32] text-slate-100" value="active">Active</option><option className="bg-[#0b1b32] text-slate-100" value="paused">Paused</option><option className="bg-[#0b1b32] text-slate-100" value="completed">Completed</option></select></div></div><div className="flex justify-end gap-2 border-t border-[#1d3452] pt-4"><button type="button" onClick={() => setCampaignModal(false)} className="rounded-lg border border-[#263e5d] px-4 py-2.5 text-xs font-semibold text-slate-400">Cancel</button><button type="submit" disabled={savingCampaign} className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50">{savingCampaign ? <LoaderCircle size={14} className="animate-spin" /> : <Save size={14} />} Save campaign</button></div></form></div></div>}
    </main>
  );
}
