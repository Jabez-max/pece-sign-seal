'use client';

import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  Building2,
  CheckCircle2,
  ExternalLink,
  Globe,
  Handshake,
  Link2,
  LoaderCircle,
  MousePointerClick,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Tag,
  Trash2,
  Users,
  X,
} from 'lucide-react';

// ===========================================
// TYPES
// ===========================================

type PartnerCategory = 'supplier' | 'business-partner' | 'industry-resource';
type PartnerStatus = 'active' | 'inactive';

interface PartnerRecord {
  id: string;
  name: string;
  description: string;
  category: PartnerCategory;
  websiteUrl: string;
  facebookUrl: string;
  status: PartnerStatus;
  sortOrder: number;
  clickCount: number;
  createdAt: string | null;
  updatedAt: string | null;
}

interface PartnerStats {
  total: number;
  active: number;
  inactive: number;
  suppliers: number;
  businessPartners: number;
  industryResources: number;
}

interface PartnerForm {
  name: string;
  description: string;
  category: PartnerCategory;
  websiteUrl: string;
  facebookUrl: string;
  status: PartnerStatus;
  sortOrder: number;
}

interface PartnerApiResponse {
  success?: boolean;
  error?: string;
  message?: string;
  partners?: PartnerRecord[];
  partner?: PartnerRecord;
  stats?: Partial<PartnerStats>;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

// ===========================================
// CONSTANTS AND HELPERS
// ===========================================

const PAGE_SIZE = 10;

const EMPTY_STATS: PartnerStats = {
  total: 0,
  active: 0,
  inactive: 0,
  suppliers: 0,
  businessPartners: 0,
  industryResources: 0,
};

function blankForm(): PartnerForm {
  return {
    name: '',
    description: '',
    category: 'business-partner',
    websiteUrl: '',
    facebookUrl: '',
    status: 'inactive',
    sortOrder: 0,
  };
}

function isSafeExternalUrl(value: string) {
  if (!value.trim()) return true;

  try {
    return new URL(value.trim()).protocol === 'https:';
  } catch {
    return false;
  }
}

function categoryLabel(category: PartnerCategory) {
  switch (category) {
    case 'supplier':
      return 'Supplier';
    case 'industry-resource':
      return 'Industry Resource';
    default:
      return 'Business Partner';
  }
}

function categoryClass(category: PartnerCategory) {
  switch (category) {
    case 'supplier':
      return 'bg-blue-500/15 text-blue-300';
    case 'industry-resource':
      return 'bg-violet-500/15 text-violet-300';
    default:
      return 'bg-cyan-500/15 text-cyan-300';
  }
}

function statusClass(status: PartnerStatus) {
  return status === 'active'
    ? 'bg-emerald-500/15 text-emerald-300'
    : 'bg-white/10 text-slate-200';
}

function formatDate(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function normalizeUrl(value: string) {
  return value.trim().replace(/\/+$/, '');
}

// ===========================================
// MAIN PAGE
// ===========================================

export default function AdminPartnersPage() {
  const router = useRouter();

  const [partners, setPartners] = useState<PartnerRecord[]>([]);
  const [stats, setStats] = useState<PartnerStats>(EMPTY_STATS);
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingPartner, setEditingPartner] = useState<PartnerRecord | null>(null);
  const [form, setForm] = useState<PartnerForm>(blankForm);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // ===========================================
  // LOAD PARTNERS
  // ===========================================

  const loadPartners = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        status: statusFilter,
        category: categoryFilter,
      });

      if (search.trim()) params.set('search', search.trim());

      const response = await fetch(`/api/admin/partners?${params.toString()}`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });

      const result: PartnerApiResponse = await response.json().catch(() => ({}));

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to load partners.');
      }

      const nextTotalPages = result.pagination?.totalPages ?? 1;
      setPartners(Array.isArray(result.partners) ? result.partners : []);
      setStats({ ...EMPTY_STATS, ...result.stats });
      setTotalPages(nextTotalPages);
      setError('');

      if (page > nextTotalPages) setPage(nextTotalPages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load partners.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [categoryFilter, page, router, search, statusFilter]);

  useEffect(() => {
    void loadPartners();
  }, [loadPartners]);

  useEffect(() => {
    setPage(1);
  }, [categoryFilter, search, statusFilter]);

  // ===========================================
  // FORM HELPERS
  // ===========================================

  function updateField<K extends keyof PartnerForm>(field: K, value: PartnerForm[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function openCreateForm() {
    setEditingPartner(null);
    setForm(blankForm());
    setError('');
    setSuccess('');
    setShowForm(true);
  }

  function openEditForm(partner: PartnerRecord) {
    setEditingPartner(partner);
    setForm({
      name: partner.name,
      description: partner.description ?? '',
      category: partner.category,
      websiteUrl: partner.websiteUrl ?? '',
      facebookUrl: partner.facebookUrl ?? '',
      status: partner.status,
      sortOrder: partner.sortOrder ?? 0,
    });
    setError('');
    setSuccess('');
    setShowForm(true);
  }

  function closeForm() {
    if (saving) return;
    setShowForm(false);
    setEditingPartner(null);
    setForm(blankForm());
    setError('');
  }

  // ===========================================
  // SAVE PARTNER
  // ===========================================

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');

    const websiteUrl = normalizeUrl(form.websiteUrl);
    const facebookUrl = normalizeUrl(form.facebookUrl);

    if (!websiteUrl && !facebookUrl) {
      setError('Add at least one link: Website URL or Facebook URL.');
      return;
    }

    if (!isSafeExternalUrl(websiteUrl)) {
      setError('Website URL must be a valid HTTPS link.');
      return;
    }

    if (!isSafeExternalUrl(facebookUrl)) {
      setError('Facebook URL must be a valid HTTPS link.');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        category: form.category,
        websiteUrl,
        facebookUrl,
        status: form.status,
        sortOrder: Number(form.sortOrder) || 0,
      };

      const isEditing = Boolean(editingPartner);
      const response = await fetch('/api/admin/partners', {
        method: isEditing ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEditing ? { id: editingPartner!.id, ...payload } : payload
        ),
      });

      const result: PartnerApiResponse = await response.json().catch(() => ({}));

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to save partner.');
      }

      setShowForm(false);
      setEditingPartner(null);
      setForm(blankForm());
      setPage(1);
      setSuccess(isEditing ? 'Partner updated successfully.' : 'Partner created successfully.');
      await loadPartners(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save partner.');
    } finally {
      setSaving(false);
    }
  }

  // ===========================================
  // DELETE PARTNER
  // ===========================================

  async function handleDelete(partner: PartnerRecord) {
    const confirmed = window.confirm(
      `Permanently delete "${partner.name}"?\n\nThis action cannot be undone.`
    );
    if (!confirmed) return;

    setDeletingId(partner.id);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(
        `/api/admin/partners?id=${encodeURIComponent(partner.id)}`,
        {
          method: 'DELETE',
          credentials: 'include',
        }
      );

      const result: PartnerApiResponse = await response.json().catch(() => ({}));

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to delete partner.');
      }

      setSuccess('Partner deleted successfully.');
      await loadPartners(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete partner.');
    } finally {
      setDeletingId('');
    }
  }

  function handleRefresh() {
    setRefreshing(true);
    setSuccess('');
    void loadPartners(false);
  }

  const statCards = [
    {
      label: 'Total Partners',
      value: stats.total,
      icon: Handshake,
      color: 'text-blue-400',
      background: 'bg-blue-50',
    },
    {
      label: 'Active',
      value: stats.active,
      icon: CheckCircle2,
      color: 'text-emerald-600',
      background: 'bg-emerald-50',
    },
    {
      label: 'Suppliers',
      value: stats.suppliers,
      icon: Building2,
      color: 'text-cyan-700',
      background: 'bg-cyan-50',
    },
    {
      label: 'Business / Industry',
      value: stats.businessPartners + stats.industryResources,
      icon: Users,
      color: 'text-violet-600',
      background: 'bg-violet-50',
    },
  ];

  // ===========================================
  // PAGE UI
  // ===========================================

  return (
    <main className="min-h-screen bg-[#071327]">
      <header className="border-b border-white/10 bg-[#0b1a30]/95 shadow-lg shadow-black/10 backdrop-blur-xl">
        <div className="h-px bg-gradient-to-r from-transparent via-amber-400/70 to-transparent" />
        <div className="mx-auto flex max-w-[1500px] flex-col justify-between gap-4 px-5 py-6 sm:flex-row sm:items-center sm:px-8">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-400">
              PECE WEBSITE MANAGEMENT
            </p>
            <h1 className="mt-1 text-2xl font-bold text-white">
              Partners &amp; Backlinks
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Manage suppliers, business partners, and useful industry resources.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || refreshing}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-white/5 px-4 py-3 text-sm font-semibold text-slate-200 transition hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:brightness-110"
            >
              <Plus size={17} />
              Add Partner
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-6 px-5 py-7 sm:px-8">
        {error && !showForm && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {success && !showForm && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
            {success}
          </div>
        )}

        {/* STATISTICS */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.label}
                className="rounded-xl border border-white/10 bg-[#0b1a30] p-5 shadow-sm"
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-slate-400">{item.label}</p>
                    <p className="mt-2 text-2xl font-bold tabular-nums text-white">
                      {item.value}
                    </p>
                  </div>
                  <div className={`grid h-11 w-11 place-items-center rounded-xl ${item.background}`}>
                    <Icon size={20} className={item.color} />
                  </div>
                </div>
              </div>
            );
          })}
        </section>

        {/* FILTERS */}
        <section className="rounded-xl border border-white/10 bg-[#0b1a30] p-4 shadow-sm sm:p-5">
          <div className="grid gap-3 lg:grid-cols-[minmax(220px,1fr)_220px_200px]">
            <div className="relative">
              <Search
                size={17}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search name, description, or link..."
                className="w-full rounded-lg border border-white/10 py-3 pl-10 pr-4 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-400"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
              className="rounded-lg border border-white/10 bg-[#071327] px-3 py-3 text-sm text-slate-200 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 placeholder:text-slate-400"
            >
              <option value="all">All Categories</option>
              <option value="supplier">Suppliers</option>
              <option value="business-partner">Business Partners</option>
              <option value="industry-resource">Industry Resources</option>
            </select>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-lg border border-white/10 bg-[#071327] px-3 py-3 text-sm text-slate-200 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 placeholder:text-slate-400"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </div>
        </section>

        {/* PARTNERS TABLE */}
        <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0b1a30] shadow-sm">
          <div className="flex flex-col justify-between gap-2 border-b border-white/10 px-5 py-4 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-white">Partner Directory</h2>
              <p className="mt-1 text-xs text-slate-400">
                Review partner details, status, external links, and link clicks.
              </p>
            </div>
            <span className="text-xs font-medium text-slate-400">
              {stats.active} active · {stats.inactive} inactive
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] border-collapse text-left">
              <thead className="bg-[#10233d]">
                <tr className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-4">Partner</th>
                  <th className="px-4 py-4">Category</th>
                  <th className="px-4 py-4">Links</th>
                  <th className="px-4 py-4">Status</th>
                  <th className="px-4 py-4">Clicks</th>
                  <th className="px-4 py-4">Updated</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <LoaderCircle size={24} className="mx-auto animate-spin text-blue-400" />
                      <p className="mt-3 text-sm text-slate-400">Loading partners...</p>
                    </td>
                  </tr>
                ) : partners.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <div className="mx-auto grid h-12 w-12 place-items-center rounded-xl bg-white/10 text-slate-400">
                        <Link2 size={22} />
                      </div>
                      <p className="mt-3 text-sm font-semibold text-slate-200">No partners found</p>
                      <p className="mt-1 text-xs text-slate-400">
                        Add a partner or change your search and filters.
                      </p>
                    </td>
                  </tr>
                ) : (
                  partners.map((partner) => (
                    <tr key={partner.id} className="align-middle transition hover:bg-white/5">
                      <td className="max-w-[360px] px-5 py-4">
                        <p className="truncate text-sm font-bold text-slate-100">{partner.name}</p>
                        <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-400">
                          {partner.description || 'No description provided.'}
                        </p>
                        <p className="mt-1 text-[10px] text-slate-400">
                          Display order: {partner.sortOrder}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold ${categoryClass(partner.category)}`}>
                          {categoryLabel(partner.category)}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-col items-start gap-2">
                          {partner.websiteUrl ? (
                            <a
                              href={partner.websiteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 hover:underline"
                            >
                              <Globe size={13} /> Website <ExternalLink size={11} />
                            </a>
                          ) : null}
                          {partner.facebookUrl ? (
                            <a
                              href={partner.facebookUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-300 hover:underline"
                            >
                              <Link2 size={13} /> Facebook <ExternalLink size={11} />
                            </a>
                          ) : null}
                          {!partner.websiteUrl && !partner.facebookUrl && (
                            <span className="text-xs text-slate-400">No links</span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4">
                        <span className={`inline-flex rounded-full px-2.5 py-1 text-[10px] font-bold capitalize ${statusClass(partner.status)}`}>
                          {partner.status}
                        </span>
                      </td>
                      <td className="px-4 py-4">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold tabular-nums text-slate-200">
                          <MousePointerClick size={14} className="text-slate-400" />
                          {partner.clickCount.toLocaleString('en-PH')}
                        </span>
                      </td>
                      <td className="px-4 py-4 text-xs text-slate-400">
                        {formatDate(partner.updatedAt)}
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEditForm(partner)}
                            title="Edit Partner"
                            aria-label={`Edit ${partner.name}`}
                            className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-white/[0.02] text-slate-300 transition hover:border-blue-400/50 hover:bg-blue-500/10 hover:text-blue-300"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(partner)}
                            disabled={Boolean(deletingId)}
                            title="Delete Partner"
                            aria-label={`Delete ${partner.name}`}
                            className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 bg-white/[0.02] text-red-400 transition hover:border-red-400/50 hover:bg-red-500/10 disabled:opacity-50"
                          >
                            {deletingId === partner.id ? (
                              <LoaderCircle size={15} className="animate-spin" />
                            ) : (
                              <Trash2 size={15} />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex flex-col gap-3 border-t border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-400">
              Showing {partners.length} record(s) · Page {page} of {totalPages}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || loading}
                className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                disabled={page >= totalPages || loading}
                className="rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </section>

        <p className="text-center text-[10px] leading-5 text-slate-400">
          Active partners are eligible for public display when the public Partners section is connected. Inactive partners remain in the admin directory only.
        </p>
      </div>

      {/* =====================================
          ADD / EDIT PARTNER MODAL
      ====================================== */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071327]/70 p-3 backdrop-blur-sm">
          <div className="max-h-[95vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#0b1a30] shadow-2xl shadow-black/50">
            <div className="sticky top-0 z-20 flex items-center justify-between border-b border-white/10 bg-[#0b1a30]/95 px-6 py-5 backdrop-blur-xl">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-400">
                  PECE PARTNER MANAGEMENT
                </p>
                <h2 className="mt-1 text-lg font-bold text-white">
                  {editingPartner ? 'Edit Partner' : 'Add Partner'}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Enter partner information and at least one external link.
                </p>
              </div>
              <button
                type="button"
                onClick={closeForm}
                disabled={saving}
                aria-label="Close form"
                className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-white/10 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-6 p-6">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              {/* BASIC INFORMATION */}
              <section className="space-y-4">
                <div>
                  <label htmlFor="partner-name" className="mb-2 block text-xs font-semibold text-slate-200">
                    Partner / Organization Name *
                  </label>
                  <input
                    id="partner-name"
                    required
                    minLength={2}
                    maxLength={140}
                    value={form.name}
                    onChange={(event) => updateField('name', event.target.value)}
                    placeholder="e.g. ABC Electrical Supplies"
                    className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-400"
                  />
                </div>

                <div>
                  <label htmlFor="partner-description" className="mb-2 block text-xs font-semibold text-slate-200">
                    Description
                  </label>
                  <textarea
                    id="partner-description"
                    rows={4}
                    maxLength={1000}
                    value={form.description}
                    onChange={(event) => updateField('description', event.target.value)}
                    placeholder="Briefly describe the organization, partnership, or resource."
                    className="w-full resize-y rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-400"
                  />
                  <p className="mt-1 text-right text-[10px] text-slate-400">
                    {form.description.length}/1000 characters
                  </p>
                </div>
              </section>

              {/* CATEGORY */}
              <section>
                <label htmlFor="partner-category" className="mb-2 block text-xs font-semibold text-slate-200">
                  Partner Category *
                </label>
                <select
                  id="partner-category"
                  required
                  value={form.category}
                  onChange={(event) => updateField('category', event.target.value as PartnerCategory)}
                  className="w-full rounded-lg border border-white/10 bg-[#071327] px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-400"
                >
                  <option value="supplier">Supplier</option>
                  <option value="business-partner">Business Partner</option>
                  <option value="industry-resource">Industry Resource</option>
                </select>
                <p className="mt-2 text-[11px] leading-5 text-slate-400">
                  Choose the category that best describes this organization or resource.
                </p>
              </section>

              {/* LINKS */}
              <section className="space-y-4 rounded-xl border border-white/10 p-4">
                <div>
                  <h3 className="text-xs font-bold text-slate-100">External Links</h3>
                  <p className="mt-1 text-[11px] text-slate-400">
                    At least one link is required. Use a complete HTTPS URL.
                  </p>
                </div>

                <div>
                  <label htmlFor="partner-website" className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <Globe size={14} className="text-slate-400" /> Website URL
                  </label>
                  <input
                    id="partner-website"
                    type="url"
                    inputMode="url"
                    value={form.websiteUrl}
                    onChange={(event) => updateField('websiteUrl', event.target.value)}
                    placeholder="https://www.example.com"
                    className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-400"
                  />
                </div>

                <div>
                  <label htmlFor="partner-facebook" className="mb-2 flex items-center gap-2 text-xs font-semibold text-slate-200">
                    <Link2 size={14} className="text-slate-400" /> Facebook URL
                  </label>
                  <input
                    id="partner-facebook"
                    type="url"
                    inputMode="url"
                    value={form.facebookUrl}
                    onChange={(event) => updateField('facebookUrl', event.target.value)}
                    placeholder="https://www.facebook.com/example"
                    className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-400"
                  />
                </div>
              </section>

              {/* DISPLAY OPTIONS */}
              <section className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="partner-status" className="mb-2 block text-xs font-semibold text-slate-200">
                    Status
                  </label>
                  <select
                    id="partner-status"
                    value={form.status}
                    onChange={(event) => updateField('status', event.target.value as PartnerStatus)}
                    className="w-full rounded-lg border border-white/10 bg-[#071327] px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-400"
                  >
                    <option value="inactive">Inactive</option>
                    <option value="active">Active</option>
                  </select>
                  <p className="mt-1 text-[10px] text-slate-400">
                    Keep inactive until the listing is ready to publish.
                  </p>
                </div>

                <div>
                  <label htmlFor="partner-sort-order" className="mb-2 block text-xs font-semibold text-slate-200">
                    Display Order
                  </label>
                  <input
                    id="partner-sort-order"
                    type="number"
                    min={0}
                    max={100000}
                    step={1}
                    value={form.sortOrder}
                    onChange={(event) => updateField('sortOrder', Number(event.target.value))}
                    className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-400"
                  />
                  <p className="mt-1 text-[10px] text-slate-400">
                    Lower numbers appear earlier in the list.
                  </p>
                </div>
              </section>

              <div className="flex flex-col-reverse gap-2 border-t border-white/10 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving}
                  className="rounded-lg border border-white/10 px-5 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-blue-700 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <LoaderCircle size={16} className="animate-spin" /> Saving...
                    </>
                  ) : (
                    <>
                      <Tag size={16} /> {editingPartner ? 'Save Changes' : 'Create Partner'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
