'use client';

import { useCallback, useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { useRouter } from 'next/navigation';

import {
  Megaphone,
  Plus,
  Search,
  RefreshCw,
  Pencil,
  Trash2,
  X,
  ImagePlus,
  Upload,
  CheckCircle2,
  Clock3,
  Archive,
  LoaderCircle,
  ExternalLink,
  CalendarDays,
  MousePointerClick,
} from 'lucide-react';

// ===========================================
// TYPES
// ===========================================

type PromotionStatus = 'draft' | 'active' | 'inactive' | 'archived';
type PromotionPlacement = 'banner' | 'announcement' | 'both';

interface PromotionImage {
  url: string;
  publicId: string;
  altText: string;
}

interface PromotionRecord {
  id: string;
  title: string;
  description: string;
  image: PromotionImage | null;
  placement: PromotionPlacement;
  promotionalLink: string;
  buttonText: string;
  startDate: string | null;
  endDate: string | null;
  status: PromotionStatus;
  sortOrder: number;
  clickCount: number;
  publishedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface PromotionStats {
  total: number;
  draft: number;
  active: number;
  inactive: number;
  archived: number;
}

interface PromotionForm {
  title: string;
  description: string;
  image: PromotionImage | null;
  placement: PromotionPlacement;
  promotionalLink: string;
  buttonText: string;
  startDate: string;
  endDate: string;
  status: PromotionStatus;
  sortOrder: number;
}

interface PromotionApiResponse {
  success?: boolean;
  error?: string;
  message?: string;
  promotions?: PromotionRecord[];
  promotion?: PromotionRecord;
  image?: PromotionImage;
  stats?: Partial<PromotionStats>;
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

const emptyStats: PromotionStats = {
  total: 0,
  draft: 0,
  active: 0,
  inactive: 0,
  archived: 0,
};

function localDateInput(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateInputFromApi(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return localDateInput(date);
}

function dateInputToStartIso(value: string) {
  return new Date(`${value}T00:00:00`).toISOString();
}

function dateInputToEndIso(value: string) {
  return new Date(`${value}T23:59:59.999`).toISOString();
}

function blankForm(): PromotionForm {
  // Keep initial state deterministic during Next.js prerendering.
  // Dates are populated when the administrator opens the create form.
  return {
    title: '',
    description: '',
    image: null,
    placement: 'banner',
    promotionalLink: '',
    buttonText: 'Learn More',
    startDate: '',
    endDate: '',
    status: 'draft',
    sortOrder: 0,
  };
}

function newPromotionForm(): PromotionForm {
  // This function is called from the Add Promotion event handler,
  // not during render or prerendering.
  const today = new Date();
  const end = new Date(today);
  end.setDate(end.getDate() + 30);

  return {
    ...blankForm(),
    startDate: localDateInput(today),
    endDate: localDateInput(end),
  };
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

function statusClass(status: PromotionStatus) {
  switch (status) {
    case 'active':
      return 'border border-emerald-400/25 bg-emerald-500/15 text-emerald-300';
    case 'inactive':
      return 'border border-white/10 bg-white/10 text-slate-400';
    case 'archived':
      return 'border border-purple-400/25 bg-purple-500/15 text-purple-300';
    default:
      return 'border border-amber-400/25 bg-amber-500/15 text-amber-300';
  }
}

function placementLabel(placement: PromotionPlacement) {
  switch (placement) {
    case 'banner':
      return 'Banner';
    case 'announcement':
      return 'Announcement';
    case 'both':
      return 'Banner + Announcement';
  }
}

function isSafeLink(value: string) {
  if (!value.trim()) return true;
  if (value.startsWith('/') && !value.startsWith('//')) return true;

  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

// ===========================================
// MAIN PAGE
// ===========================================

export default function AdminPromotionsPage() {
  const router = useRouter();

  const [promotions, setPromotions] = useState<PromotionRecord[]>([]);
  const [stats, setStats] = useState<PromotionStats>(emptyStats);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingPromotion, setEditingPromotion] =
    useState<PromotionRecord | null>(null);
  const [form, setForm] = useState<PromotionForm>(blankForm);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // ===========================================
  // LOAD PROMOTIONS
  // ===========================================

  const loadPromotions = useCallback(async (showLoader = true) => {
    if (showLoader) setLoading(true);

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_SIZE),
        status: filter,
      });

      if (search.trim()) params.set('search', search.trim());

      const response = await fetch(
        `/api/admin/promotions?${params.toString()}`,
        {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        }
      );

      const result: PromotionApiResponse = await response.json().catch(() => ({}));

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to load promotions.');
      }

      setPromotions(Array.isArray(result.promotions) ? result.promotions : []);
      setStats({ ...emptyStats, ...result.stats });
      setTotalPages(result.pagination?.totalPages ?? 1);
      setError('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load promotions.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [filter, page, router, search]);

  useEffect(() => {
    void loadPromotions();
  }, [loadPromotions]);

  // Reset to the first page when filters change.
  useEffect(() => {
    setPage(1);
  }, [filter, search]);

  // ===========================================
  // FORM HELPERS
  // ===========================================

  function updateField<K extends keyof PromotionForm>(
    field: K,
    value: PromotionForm[K]
  ) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  function openCreateForm() {
    setEditingPromotion(null);
    setForm(newPromotionForm());
    setError('');
    setSuccess('');
    setShowForm(true);
  }

  function openEditForm(promotion: PromotionRecord) {
    setEditingPromotion(promotion);
    setForm({
      title: promotion.title,
      description: promotion.description,
      image: promotion.image,
      placement: promotion.placement,
      promotionalLink: promotion.promotionalLink ?? '',
      buttonText: promotion.buttonText || 'Learn More',
      startDate: dateInputFromApi(promotion.startDate),
      endDate: dateInputFromApi(promotion.endDate),
      status: promotion.status,
      sortOrder: promotion.sortOrder ?? 0,
    });
    setError('');
    setSuccess('');
    setShowForm(true);
  }

  function closeForm() {
    if (saving || uploading) return;
    setShowForm(false);
    setEditingPromotion(null);
    setForm(blankForm());
    setError('');
  }

  // ===========================================
  // UPLOAD PROMOTION IMAGE
  // ===========================================

  async function handleImageUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type.toLowerCase())) {
      setError('Only JPG, PNG, and WEBP images are allowed.');
      return;
    }

    if (file.size === 0 || file.size > 5 * 1024 * 1024) {
      setError('Image must be larger than 0 bytes and no larger than 5 MB.');
      return;
    }

    setUploading(true);
    setError('');
    setSuccess('');

    try {
      const uploadData = new FormData();
      uploadData.append('file', file);

      const response = await fetch('/api/admin/promotions/upload', {
        method: 'POST',
        credentials: 'include',
        body: uploadData,
      });

      const result: PromotionApiResponse = await response.json().catch(() => ({}));

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success || !result.image?.url || !result.image?.publicId) {
        throw new Error(result.error || 'Promotion image upload failed.');
      }

      setForm((current) => ({
        ...current,
        image: result.image ?? null,
      }));
      setSuccess('Promotion image uploaded to Cloudinary. Save the promotion to link the image.');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to upload promotion image.'
      );
    } finally {
      setUploading(false);
    }
  }

  // ===========================================
  // SAVE PROMOTION
  // ===========================================

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!form.startDate || !form.endDate) {
      setError('Please provide both the start date and end date.');
      return;
    }

    if (form.endDate <= form.startDate) {
      setError('The end date must be later than the start date.');
      return;
    }

    if (
      (form.placement === 'banner' || form.placement === 'both') &&
      !form.image
    ) {
      setError('Upload an image for banner promotions.');
      return;
    }

    if (!isSafeLink(form.promotionalLink.trim())) {
      setError('Promotional links must use HTTPS or a valid internal path.');
      return;
    }

    setSaving(true);

    try {
      const payload = {
        title: form.title.trim(),
        description: form.description.trim(),
        image: form.image,
        placement: form.placement,
        promotionalLink: form.promotionalLink.trim(),
        buttonText: form.buttonText.trim() || 'Learn More',
        startDate: dateInputToStartIso(form.startDate),
        endDate: dateInputToEndIso(form.endDate),
        status: form.status,
        sortOrder: Number(form.sortOrder) || 0,
      };

      const isEditing = Boolean(editingPromotion);
      const response = await fetch('/api/admin/promotions', {
        method: isEditing ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEditing
            ? { id: editingPromotion!.id, ...payload }
            : payload
        ),
      });

      const result: PromotionApiResponse = await response.json().catch(() => ({}));

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to save promotion.');
      }

      setShowForm(false);
      setEditingPromotion(null);
      setForm(blankForm());
      setSuccess(
        isEditing
          ? 'Promotion updated successfully.'
          : 'Promotion created successfully.'
      );
      setPage(1);
      await loadPromotions(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save promotion.');
    } finally {
      setSaving(false);
    }
  }

  // ===========================================
  // DELETE PROMOTION
  // ===========================================

  async function handleDelete(promotion: PromotionRecord) {
    const confirmed = window.confirm(
      `Permanently delete "${promotion.title}"?\n\nIts associated image will also be removed from the Promotions Cloudinary folder.`
    );
    if (!confirmed) return;

    setDeletingId(promotion.id);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(
        `/api/admin/promotions?id=${encodeURIComponent(promotion.id)}`,
        {
          method: 'DELETE',
          credentials: 'include',
        }
      );

      const result: PromotionApiResponse = await response.json().catch(() => ({}));

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to delete promotion.');
      }

      setSuccess('Promotion deleted successfully.');
      await loadPromotions(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete promotion.');
    } finally {
      setDeletingId('');
    }
  }

  // ===========================================
  // REFRESH AND STATISTICS
  // ===========================================

  function handleRefresh() {
    setRefreshing(true);
    setSuccess('');
    void loadPromotions(false);
  }

  const statCards = [
    {
      label: 'Total Promotions',
      value: stats.total,
      icon: Megaphone,
      color: 'text-blue-300',
      background: 'bg-blue-500/10',
    },
    {
      label: 'Active',
      value: stats.active,
      icon: CheckCircle2,
      color: 'text-emerald-300',
      background: 'bg-emerald-500/10',
    },
    {
      label: 'Draft',
      value: stats.draft,
      icon: Clock3,
      color: 'text-amber-300',
      background: 'bg-amber-500/10',
    },
    {
      label: 'Inactive / Archived',
      value: stats.inactive + stats.archived,
      icon: Archive,
      color: 'text-slate-300',
      background: 'bg-white/10',
    },
  ];

  // ===========================================
  // PAGE UI
  // ===========================================

  return (
    <main className="min-h-screen bg-[#071327] text-slate-100 [color-scheme:dark] [&_input]:bg-[#091a2e] [&_input]:text-slate-100 [&_input]:placeholder:text-slate-500 [&_textarea]:bg-[#091a2e] [&_textarea]:text-slate-100 [&_textarea]:placeholder:text-slate-500 [&_select]:bg-[#091a2e] [&_select]:text-slate-100">
      <header className="border-b border-white/10 bg-[#091a2e]">
        <div className="mx-auto flex max-w-[1500px] flex-col justify-between gap-4 px-5 py-6 sm:flex-row sm:items-center sm:px-8">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-300">
              PECE WEBSITE MANAGEMENT
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-100">
              Promotions Management
            </h1>
            <p className="mt-1 text-sm text-slate-400">
              Create and schedule website banners and promotional announcements.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={loading || refreshing}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#0b1d33] px-4 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-50"
            >
              <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} />
              Refresh
            </button>
            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110"
            >
              <Plus size={17} />
              Add Promotion
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-6 px-5 py-8 sm:px-8">
        {error && !showForm && (
          <div className="rounded-lg border border-red-400/25 bg-red-500/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
            {success}
          </div>
        )}

        {/* STATISTICS */}
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return (
              <article
                key={card.label}
                className="rounded-xl border border-white/10 bg-[#0c2038] p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-slate-400">{card.label}</p>
                    <h2 className="mt-3 text-3xl font-bold text-slate-100 tabular-nums">
                      {loading ? '—' : card.value}
                    </h2>
                  </div>
                  <div className={`grid h-11 w-11 place-items-center rounded-xl ${card.background} ${card.color}`}>
                    <Icon size={21} />
                  </div>
                </div>
              </article>
            );
          })}
        </section>

        {/* FILTERS AND PROMOTION LIST */}
        <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0c2038] shadow-sm">
          <div className="flex flex-col gap-4 border-b border-white/10 p-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-bold text-slate-100">Promotion Records</h2>
              <p className="mt-1 text-xs text-slate-400">
                Search, review, edit, and remove promotional content.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative sm:w-80">
                <Search size={17} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                <input
                  type="search"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search promotions..."
                  className="w-full rounded-lg border border-white/10 py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-400"
                />
              </div>
              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                className="rounded-lg border border-white/10 bg-[#091a2e] px-4 py-3 text-sm text-slate-100 outline-none focus:border-blue-400"
              >
                <option value="all">All statuses</option>
                <option value="draft">Draft</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          {error && showForm && (
            <div className="mx-5 mt-5 rounded-lg border border-red-400/25 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          )}

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead className="bg-[#10243d] text-[10px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="px-5 py-4 font-bold">Promotion</th>
                  <th className="px-5 py-4 font-bold">Placement</th>
                  <th className="px-5 py-4 font-bold">Schedule</th>
                  <th className="px-5 py-4 font-bold">Clicks</th>
                  <th className="px-5 py-4 font-bold">Status</th>
                  <th className="px-5 py-4 text-right font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-16 text-center text-sm text-slate-400">
                      <LoaderCircle size={22} className="mx-auto mb-3 animate-spin text-blue-300" />
                      Loading promotions...
                    </td>
                  </tr>
                ) : promotions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-16 text-center">
                      <Megaphone size={30} className="mx-auto mb-3 text-slate-400" />
                      <p className="text-sm font-semibold text-slate-300">No promotions found.</p>
                      <p className="mt-1 text-xs text-slate-500">Create your first banner or announcement.</p>
                    </td>
                  </tr>
                ) : (
                  promotions.map((promotion) => (
                    <tr key={promotion.id} className="align-middle transition hover:bg-white/5">
                      <td className="px-5 py-4">
                        <div className="flex min-w-[260px] items-center gap-3">
                          {promotion.image?.url ? (
                            <img
                              src={promotion.image.url}
                              alt={promotion.image.altText || promotion.title}
                              className="h-14 w-20 rounded-lg border border-white/10 object-cover"
                            />
                          ) : (
                            <div className="grid h-14 w-20 place-items-center rounded-lg border border-dashed border-white/15 bg-[#10243d] text-slate-500">
                              <Megaphone size={20} />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="max-w-[280px] truncate text-sm font-semibold text-slate-100">
                              {promotion.title}
                            </p>
                            <p className="mt-1 max-w-[280px] truncate text-xs text-slate-400">
                              {promotion.description}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-300">
                        {placementLabel(promotion.placement)}
                      </td>
                      <td className="px-5 py-4 text-xs text-slate-300">
                        <div className="flex items-center gap-1.5">
                          <CalendarDays size={13} className="text-slate-500" />
                          {formatDate(promotion.startDate)} – {formatDate(promotion.endDate)}
                        </div>
                      </td>
                      <td className="px-5 py-4">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                          <MousePointerClick size={14} className="text-slate-500" />
                          {promotion.clickCount ?? 0}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <span className={`inline-flex rounded-full px-3 py-1 text-[10px] font-bold uppercase ${statusClass(promotion.status)}`}>
                          {promotion.status}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">
                          {promotion.promotionalLink && (
                            <a
                              href={promotion.promotionalLink}
                              target={promotion.promotionalLink.startsWith('/') ? undefined : '_blank'}
                              rel={promotion.promotionalLink.startsWith('/') ? undefined : 'noopener noreferrer'}
                              title="Open promotion link"
                              className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:border-blue-400/40 hover:bg-blue-500/10 hover:text-blue-200"
                            >
                              <ExternalLink size={15} />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEditForm(promotion)}
                            disabled={Boolean(deletingId)}
                            title="Edit Promotion"
                            className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-300 transition hover:border-blue-400/40 hover:bg-blue-500/10 hover:text-blue-200 disabled:opacity-50"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(promotion)}
                            disabled={Boolean(deletingId)}
                            title="Delete Promotion"
                            className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-red-300 transition hover:border-red-400/35 hover:bg-red-500/15 disabled:opacity-50"
                          >
                            {deletingId === promotion.id ? (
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
            <p className="text-xs text-slate-500">
              Showing {promotions.length} record(s) · Page {page} of {totalPages}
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

        <p className="text-center text-[10px] leading-5 text-slate-500">
          Promotion images are stored in the Cloudinary Promotions folder. Draft, inactive, and archived records should remain hidden from public visitors.
        </p>
      </div>

      {/* =====================================
          ADD / EDIT PROMOTION MODAL
      ====================================== */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071327]/70 p-3 backdrop-blur-sm">
          <div className="max-h-[95vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-[#0b1d33] shadow-2xl">
            <div className="sticky top-0 z-20 flex items-center justify-between border-b border-white/10 bg-[#091a2e] px-6 py-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-300">
                  PECE PROMOTION MANAGEMENT
                </p>
                <h2 className="mt-1 text-lg font-bold text-slate-100">
                  {editingPromotion ? 'Edit Promotion' : 'Create Promotion'}
                </h2>
                <p className="mt-1 text-xs text-slate-400">
                  Configure promotional content, placement, and schedule.
                </p>
              </div>
              <button
                type="button"
                onClick={closeForm}
                disabled={saving || uploading}
                aria-label="Close form"
                className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-white/10 disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-6 p-6">
              {error && (
                <div className="rounded-lg border border-red-400/25 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                  {error}
                </div>
              )}

              {/* CONTENT */}
              <section className="space-y-4">
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-300">
                    Promotion Title *
                  </label>
                  <input
                    required
                    minLength={3}
                    maxLength={160}
                    value={form.title}
                    onChange={(event) => updateField('title', event.target.value)}
                    placeholder="e.g. Special Engineering Consultation Offer"
                    className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-300">
                    Description *
                  </label>
                  <textarea
                    required
                    rows={4}
                    maxLength={2000}
                    value={form.description}
                    onChange={(event) => updateField('description', event.target.value)}
                    placeholder="Write the promotional message that visitors will see."
                    className="w-full resize-y rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-400/20"
                  />
                  <p className="mt-1 text-right text-[10px] text-slate-500">
                    {form.description.length}/2000 characters
                  </p>
                </div>
              </section>

              {/* PLACEMENT */}
              <section className="rounded-xl border border-white/10 bg-[#0c2038] p-4">
                <label className="mb-3 block text-xs font-semibold text-slate-300">
                  Promotion Placement *
                </label>
                <div className="grid gap-3 sm:grid-cols-3">
                  {([
                    ['banner', 'Website Banner', 'Display as a promotional banner.'],
                    ['announcement', 'Announcement', 'Text-based announcement.'],
                    ['both', 'Both', 'Show in both placements.'],
                  ] as const).map(([value, title, description]) => (
                    <label
                      key={value}
                      className={`cursor-pointer rounded-lg border p-3 transition ${form.placement === value ? 'border-blue-400/60 bg-blue-500/15 ring-1 ring-blue-400/30' : 'border-white/10 hover:bg-white/5'}`}
                    >
                      <input
                        type="radio"
                        name="placement"
                        value={value}
                        checked={form.placement === value}
                        onChange={() => updateField('placement', value)}
                        className="sr-only"
                      />
                      <span className="block text-xs font-bold text-slate-200">{title}</span>
                      <span className="mt-1 block text-[10px] leading-4 text-slate-400">{description}</span>
                    </label>
                  ))}
                </div>
              </section>

              {/* IMAGE UPLOAD */}
              <section>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-slate-300">
                    Promotion Banner Image
                    {(form.placement === 'banner' || form.placement === 'both') && ' *'}
                  </label>
                  <span className="text-[10px] text-slate-500">JPG, PNG, WEBP · Max 5 MB</span>
                </div>

                {form.image?.url ? (
                  <div className="overflow-hidden rounded-xl border border-white/10">
                    <img
                      src={form.image.url}
                      alt={form.image.altText || form.title || 'Promotion preview'}
                      className="max-h-64 w-full bg-[#071327] object-contain"
                    />
                    <div className="flex flex-col gap-2 border-t border-white/10 bg-[#091a2e] p-3 sm:flex-row sm:items-center sm:justify-between">
                      <p className="truncate text-xs text-slate-400">
                        Image uploaded · {form.image.publicId}
                      </p>
                      <div className="flex gap-2">
                        <label className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#0b1d33] px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/10">
                          <Upload size={14} />
                          Replace
                          <input
                            type="file"
                            accept="image/jpeg,image/png,image/webp"
                            onChange={handleImageUpload}
                            disabled={uploading || saving}
                            className="sr-only"
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => updateField('image', null)}
                          disabled={uploading || saving}
                          className="rounded-lg border border-red-400/25 bg-[#0b1d33] px-3 py-2 text-xs font-semibold text-red-300 hover:bg-red-500/15 disabled:opacity-50"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-white/15 bg-[#10243d] px-5 py-9 text-center transition hover:border-blue-400/50 hover:bg-blue-500/10">
                    {uploading ? (
                      <LoaderCircle size={28} className="mb-3 animate-spin text-blue-300" />
                    ) : (
                      <ImagePlus size={28} className="mb-3 text-slate-500" />
                    )}
                    <span className="text-sm font-semibold text-slate-300">
                      {uploading ? 'Uploading image...' : 'Choose a promotion image'}
                    </span>
                    <span className="mt-1 text-xs text-slate-500">
                      Click to select a JPG, PNG, or WEBP image.
                    </span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={handleImageUpload}
                      disabled={uploading || saving}
                      className="sr-only"
                    />
                  </label>
                )}

                {form.image && (
                  <div className="mt-4">
                    <label
                      htmlFor="promotion-image-alt-text"
                      className="mb-2 block text-xs font-semibold text-slate-300"
                    >
                      Promotion Image Alternative Text
                    </label>
                    <input
                      id="promotion-image-alt-text"
                      type="text"
                      maxLength={200}
                      value={form.image.altText ?? ''}
                      onChange={(event) => {
                        const value = event.target.value;
                        setForm((current) =>
                          current.image
                            ? {
                                ...current,
                                image: {
                                  ...current.image,
                                  altText: value,
                                },
                              }
                            : current
                        );
                      }}
                      placeholder="Describe what appears in the promotion image"
                      aria-describedby="promotion-image-alt-help"
                      className="w-full rounded-lg border border-white/10 bg-[#091a2e] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none focus:border-blue-400"
                    />
                    <p
                      id="promotion-image-alt-help"
                      className="mt-1 text-[10px] text-slate-500"
                    >
                      {form.image.altText.length}/200 characters. Describe the image clearly for screen readers and search engines.
                    </p>
                  </div>
                )}

                <p className="mt-2 text-[10px] leading-5 text-slate-500">
                  An image is required for Banner and Both placements. Announcement-only promotions may be saved without an image.
                </p>
              </section>

              {/* LINK AND BUTTON */}
              <section className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-300">
                    Promotional Link
                  </label>
                  <input
                    type="text"
                    maxLength={2000}
                    value={form.promotionalLink}
                    onChange={(event) => updateField('promotionalLink', event.target.value)}
                    placeholder="/quotation or https://example.com"
                    className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-400"
                  />
                  <p className="mt-1 text-[10px] text-slate-500">Use an internal path or an HTTPS URL.</p>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-300">
                    Button Text
                  </label>
                  <input
                    type="text"
                    maxLength={50}
                    value={form.buttonText}
                    onChange={(event) => updateField('buttonText', event.target.value)}
                    placeholder="Learn More"
                    className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-400"
                  />
                </div>
              </section>

              {/* SCHEDULE */}
              <section className="rounded-xl border border-blue-400/20 bg-blue-500/10 p-4">
                <div className="mb-4 flex items-center gap-2">
                  <CalendarDays size={17} className="text-blue-300" />
                  <h3 className="text-sm font-bold text-slate-100">Promotion Schedule</h3>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      Start Date *
                    </label>
                    <input
                      type="date"
                      required
                      value={form.startDate}
                      onChange={(event) => updateField('startDate', event.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0b1d33] px-4 py-3 text-sm outline-none focus:border-blue-400"
                    />
                  </div>
                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-300">
                      End Date *
                    </label>
                    <input
                      type="date"
                      required
                      min={form.startDate || undefined}
                      value={form.endDate}
                      onChange={(event) => updateField('endDate', event.target.value)}
                      className="w-full rounded-lg border border-white/10 bg-[#0b1d33] px-4 py-3 text-sm outline-none focus:border-blue-400"
                    />
                  </div>
                </div>
                <p className="mt-3 text-[10px] leading-5 text-slate-400">
                  The selected end date is treated as inclusive through the end of that day in your browser's local time zone.
                </p>
              </section>

              {/* PUBLISHING */}
              <section className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-300">
                    Status
                  </label>
                  <select
                    value={form.status}
                    onChange={(event) => updateField('status', event.target.value as PromotionStatus)}
                    className="w-full rounded-lg border border-white/10 bg-[#0b1d33] px-4 py-3 text-sm outline-none focus:border-blue-400"
                  >
                    <option value="draft">Draft</option>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                    <option value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-300">
                    Display Order
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100000}
                    value={form.sortOrder}
                    onChange={(event) => updateField('sortOrder', Number(event.target.value))}
                    className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-400"
                  />
                </div>
              </section>

              <div className="flex flex-col-reverse gap-3 border-t border-white/10 pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeForm}
                  disabled={saving || uploading}
                  className="rounded-lg border border-white/10 px-5 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-6 py-3 text-sm font-bold text-white transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <LoaderCircle size={16} className="animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} />
                      {editingPromotion ? 'Save Changes' : 'Create Promotion'}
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
