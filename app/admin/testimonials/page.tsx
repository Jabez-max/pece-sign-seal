
'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';

import {
  Plus,
  Search,
  RefreshCw,
  MessageSquareQuote,
  Star,
  Pencil,
  Trash2,
  X,
  LoaderCircle,
  CheckCircle2,
  Clock3,
  Eye,
} from 'lucide-react';

type TestimonialStatus =
  | 'draft'
  | 'published'
  | 'archived';

interface Testimonial {
  id: string;
  customerName: string;
  customerRole: string;
  message: string;
  rating: number;
  serviceCategory: string;
  consentConfirmed: boolean;
  consentDate: string | null;
  approvedForPublicDisplay: boolean;
  approvedAt: string | null;
  status: TestimonialStatus;
  sortOrder: number;
  publishedAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface TestimonialStats {
  total: number;
  draft: number;
  published: number;
  archived: number;
  approved: number;
}

interface TestimonialForm {
  customerName: string;
  customerRole: string;
  message: string;
  rating: number;
  serviceCategory: string;
  consentConfirmed: boolean;
  consentDate: string;
  approvedForPublicDisplay: boolean;
  status: TestimonialStatus;
  sortOrder: number;
}

const emptyStats: TestimonialStats = {
  total: 0,
  draft: 0,
  published: 0,
  archived: 0,
  approved: 0,
};

function blankForm(): TestimonialForm {
  return {
    customerName: '',
    customerRole: '',
    message: '',
    rating: 5,
    serviceCategory: '',
    consentConfirmed: false,
    consentDate: '',
    approvedForPublicDisplay: false,
    status: 'draft',
    sortOrder: 0,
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

function getStatusStyle(status: TestimonialStatus) {
  switch (status) {
    case 'draft':
      return 'bg-amber-500/15 text-amber-300 ring-1 ring-inset ring-amber-400/20';

    case 'published':
      return 'bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-400/20';

    case 'archived':
      return 'bg-white/10 text-slate-300 ring-1 ring-inset ring-white/10';
  }
}

function StatusBadge({
  status,
}: {
  status: TestimonialStatus;
}) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-[10px] font-bold uppercase ${getStatusStyle(status)}`}
    >
      {status}
    </span>
  );
}

export default function AdminTestimonialsPage() {
  const router = useRouter();

  const [testimonials, setTestimonials] = useState<Testimonial[]>([]);
  const [stats, setStats] = useState<TestimonialStats>(emptyStats);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [refreshKey, setRefreshKey] = useState(0);

  const [showForm, setShowForm] = useState(false);
  const [editingTestimonial, setEditingTestimonial] =
    useState<Testimonial | null>(null);

  const [form, setForm] = useState<TestimonialForm>(
    blankForm
  );

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // ===========================================
  // LOAD TESTIMONIALS
  // ===========================================

  useEffect(() => {
    let active = true;

    const controller = new AbortController();

    async function loadTestimonials() {
      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: '10',
          status: statusFilter,
        });

        if (search.trim()) {
          params.set('search', search.trim());
        }

        const response = await fetch(
          `/api/admin/testimonials?${params.toString()}`,
          {
            method: 'GET',
            credentials: 'include',
            cache: 'no-store',
            signal: controller.signal,
          }
        );

        const result = await response.json().catch(() => null);

        if (!active) return;

        if (response.status === 401) {
          router.replace('/admin/login');
          return;
        }

        if (!response.ok || !result?.success) {
          throw new Error(
            result?.error || 'Unable to load testimonials.'
          );
        }

        setTestimonials(
          Array.isArray(result.testimonials)
            ? result.testimonials
            : []
        );

        setStats(result.stats ?? emptyStats);

        setTotalPages(
          result.pagination?.totalPages ?? 1
        );
      } catch (err) {
        if (!active || controller.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load testimonials.'
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadTestimonials();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    router,
    page,
    statusFilter,
    search,
    refreshKey,
  ]);

  // ===========================================
  // OPEN CREATE FORM
  // ===========================================

  function openCreateForm() {
    setEditingTestimonial(null);
    setForm(blankForm());

    setError('');
    setSuccess('');

    setShowForm(true);
  }

  // ===========================================
  // OPEN EDIT FORM
  // ===========================================

  function openEditForm(item: Testimonial) {
    setEditingTestimonial(item);

    setForm({
      customerName: item.customerName,
      customerRole: item.customerRole ?? '',
      message: item.message,
      rating: item.rating,
      serviceCategory: item.serviceCategory ?? '',
      consentConfirmed: item.consentConfirmed,
      consentDate: item.consentDate ?? '',
      approvedForPublicDisplay:
        item.approvedForPublicDisplay,
      status: item.status,
      sortOrder: item.sortOrder ?? 0,
    });

    setError('');
    setSuccess('');

    setShowForm(true);
  }

  // ===========================================
  // UPDATE FORM FIELD
  // ===========================================

  function updateField<K extends keyof TestimonialForm>(
    field: K,
    value: TestimonialForm[K]
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // ===========================================
  // SAVE TESTIMONIAL
  // ===========================================

  async function handleSave(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError('');
    setSuccess('');

    if (
      form.status === 'published' &&
      !form.consentConfirmed
    ) {
      setError(
        'Customer permission is required before publishing.'
      );
      return;
    }

    if (
      form.consentConfirmed &&
      !form.consentDate
    ) {
      setError(
        'Enter the date when customer permission was received.'
      );
      return;
    }

    if (
      form.status === 'published' &&
      !form.approvedForPublicDisplay
    ) {
      setError(
        'Approve the testimonial for public display before publishing.'
      );
      return;
    }

    setSaving(true);

    const payload = {
      customerName: form.customerName.trim(),
      customerRole: form.customerRole.trim(),
      message: form.message.trim(),
      rating: Number(form.rating),
      serviceCategory: form.serviceCategory.trim(),
      consentConfirmed: form.consentConfirmed,
      consentDate: form.consentConfirmed
        ? form.consentDate
        : null,
      approvedForPublicDisplay:
        form.approvedForPublicDisplay,
      status: form.status,
      sortOrder: Number(form.sortOrder),
    };

    try {
      const isEditing = Boolean(editingTestimonial);

      const response = await fetch(
        '/api/admin/testimonials',
        {
          method: isEditing ? 'PATCH' : 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(
            isEditing
              ? {
                  id: editingTestimonial!.id,
                  ...payload,
                }
              : payload
          ),
        }
      );

      const result = await response.json().catch(() => null);

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result?.success) {
        throw new Error(
          result?.error || 'Unable to save testimonial.'
        );
      }

      setShowForm(false);
      setEditingTestimonial(null);
      setForm(blankForm());

      setSuccess(
        isEditing
          ? 'Testimonial updated successfully.'
          : 'Testimonial created successfully.'
      );

      setPage(1);
      setStatusFilter('all');
      setSearch('');

      setRefreshKey((current) => current + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save testimonial.'
      );
    } finally {
      setSaving(false);
    }
  }

  // ===========================================
  // DELETE TESTIMONIAL
  // ===========================================

  async function handleDelete(item: Testimonial) {
    const confirmed = window.confirm(
      `Permanently delete the testimonial from "${item.customerName}"?`
    );

    if (!confirmed) return;

    setDeleting(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(
        `/api/admin/testimonials?id=${encodeURIComponent(item.id)}`,
        {
          method: 'DELETE',
          credentials: 'include',
        }
      );

      const result = await response.json().catch(() => null);

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result?.success) {
        throw new Error(
          result?.error || 'Unable to delete testimonial.'
        );
      }

      setSuccess('Testimonial deleted successfully.');

      setRefreshKey((current) => current + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to delete testimonial.'
      );
    } finally {
      setDeleting(false);
    }
  }

  // ===========================================
  // REFRESH
  // ===========================================

  function refreshTestimonials() {
    setRefreshing(true);
    setSuccess('');

    setRefreshKey((current) => current + 1);

    window.setTimeout(() => {
      setRefreshing(false);
    }, 500);
  }

  const statisticCards = [
    {
      title: 'Total Testimonials',
      value: stats.total,
      icon: MessageSquareQuote,
      color: 'text-blue-400',
      background: 'bg-blue-500/10',
    },
    {
      title: 'Draft',
      value: stats.draft,
      icon: Clock3,
      color: 'text-amber-300',
      background: 'bg-amber-500/10',
    },
    {
      title: 'Published',
      value: stats.published,
      icon: CheckCircle2,
      color: 'text-emerald-300',
      background: 'bg-emerald-500/10',
    },
    {
      title: 'Approved',
      value: stats.approved,
      icon: Eye,
      color: 'text-indigo-300',
      background: 'bg-indigo-500/10',
    },
  ];

  // ===========================================
  // PAGE UI
  // ===========================================

  return (
    <main className="min-h-screen bg-[#050b17]">

      {/* HEADER */}
      <header className="border-b border-white/10 bg-[#0b1b30]">
        <div className="mx-auto flex max-w-[1500px] flex-col justify-between gap-4 px-5 py-5 sm:flex-row sm:items-center sm:px-8">

          <div>
            <h1 className="text-2xl font-bold text-slate-100">
              Testimonials Management
            </h1>

            <p className="mt-1 text-sm text-slate-500">
              Manage customer feedback and public display approvals.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">

            <button
              type="button"
              onClick={refreshTestimonials}
              disabled={refreshing || loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#0b1b30] px-4 py-3 text-sm font-semibold text-slate-400 hover:bg-white/5 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={refreshing ? 'animate-spin' : ''}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={openCreateForm}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-5 py-3 text-sm font-semibold text-white transition hover:brightness-110"
            >
              <Plus size={17} />
              Add Testimonial
            </button>

          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-7 px-5 py-8 sm:px-8">

        {/* NOTICES */}
        {error && !showForm && (
          <div className="rounded-lg border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-lg border border-emerald-400/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
            {success}
          </div>
        )}

        {/* STATISTICS */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statisticCards.map((card) => {
            const Icon = card.icon;

            return (
              <article
                key={card.title}
                className="rounded-xl border border-white/10 bg-[#0b1b30] p-5 shadow-sm"
              >
                <div className="flex items-center justify-between">

                  <div>
                    <p className="text-xs text-slate-500">
                      {card.title}
                    </p>

                    <h2 className="mt-3 text-3xl font-bold text-slate-100 tabular-nums">
                      {card.value}
                    </h2>
                  </div>

                  <div
                    className={`grid h-11 w-11 place-items-center rounded-xl ${card.background} ${card.color}`}
                  >
                    <Icon size={21} />
                  </div>

                </div>
              </article>
            );
          })}
        </section>

        {/* CREATE / EDIT FORM */}
        {showForm && (
          <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0b1b30] shadow-sm">

            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div>
                <h2 className="font-bold text-slate-100">
                  {editingTestimonial
                    ? 'Edit Testimonial'
                    : 'Create Testimonial'}
                </h2>

                <p className="mt-1 text-xs text-slate-500">
                  Add genuine customer feedback and document public-display permission.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingTestimonial(null);
                  setForm(blankForm());
                  setError('');
                }}
                aria-label="Close form"
                className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-500 hover:bg-white/5"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-6 p-5">

              {error && (
                <div className="rounded-lg border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              {/* CUSTOMER INFORMATION */}
              <section>
                <h3 className="mb-4 font-bold text-slate-100">
                  Customer Information
                </h3>

                <div className="grid gap-4 sm:grid-cols-2">

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-400">
                      Public Display Name *
                    </label>

                    <input
                      required
                      minLength={2}
                      maxLength={120}
                      value={form.customerName}
                      onChange={(event) =>
                        updateField('customerName', event.target.value)
                      }
                      placeholder="Name authorized for public display"
                      className="w-full rounded-lg border border-white/10 bg-[#071327] px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                    />

                    <p className="mt-1 text-[10px] text-slate-500">
                      Use only a name or attribution approved by the customer.
                    </p>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-400">
                      Public Role / Company
                    </label>

                    <input
                      maxLength={160}
                      value={form.customerRole}
                      onChange={(event) =>
                        updateField('customerRole', event.target.value)
                      }
                      placeholder="Optional, if authorized"
                      className="w-full rounded-lg border border-white/10 bg-[#071327] px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-400">
                      Service Category
                    </label>

                    <input
                      maxLength={100}
                      value={form.serviceCategory}
                      onChange={(event) =>
                        updateField('serviceCategory', event.target.value)
                      }
                      placeholder="e.g. FDAS, CCTV, Solar PV"
                      className="w-full rounded-lg border border-white/10 bg-[#071327] px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-400">
                      Customer Rating *
                    </label>

                    <select
                      value={form.rating}
                      onChange={(event) =>
                        updateField('rating', Number(event.target.value))
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#0b1b30] px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                    >
                      {[5, 4, 3, 2, 1].map((rating) => (
                        <option key={rating} value={rating}>
                          {rating} out of 5 stars
                        </option>
                      ))}
                    </select>
                  </div>

                </div>
              </section>

              <div className="border-t border-white/10" />

              {/* CUSTOMER FEEDBACK */}
              <section>
                <h3 className="mb-3 font-bold text-slate-100">
                  Customer Feedback
                </h3>

                <label className="mb-2 block text-xs font-semibold text-slate-400">
                  Testimonial Message *
                </label>

                <textarea
                  required
                  minLength={20}
                  maxLength={1500}
                  rows={5}
                  value={form.message}
                  onChange={(event) =>
                    updateField('message', event.target.value)
                  }
                  placeholder="Enter the customer's actual feedback. Do not create or rewrite a review as if it came from a customer."
                  className="w-full resize-y rounded-lg border border-white/10 bg-[#071327] px-4 py-3 text-sm leading-6 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                />

                <p className="mt-1 text-right text-[10px] text-slate-500">
                  {form.message.length}/1500 characters
                </p>
              </section>

              <div className="border-t border-white/10" />

              {/* CUSTOMER CONSENT */}
              <section className="space-y-4 rounded-xl border border-amber-400/20 bg-amber-500/10 p-4">

                <div>
                  <h3 className="font-bold text-slate-100">
                    Customer Consent
                  </h3>

                  <p className="mt-1 text-xs leading-5 text-slate-400">
                    Confirm that the customer has authorized the public use of this feedback and its displayed name or attribution.
                  </p>
                </div>

                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={form.consentConfirmed}
                    onChange={(event) => {
                      updateField(
                        'consentConfirmed',
                        event.target.checked
                      );

                      if (!event.target.checked) {
                        updateField('consentDate', '');
                      }
                    }}
                    className="mt-1 h-4 w-4 accent-blue-600"
                  />

                  <span className="text-xs leading-5 text-slate-400">
                    I confirm that the customer's permission for public display has been received.
                  </span>
                </label>

                {form.consentConfirmed && (
                  <div className="max-w-sm">
                    <label className="mb-2 block text-xs font-semibold text-slate-400">
                      Date Consent Was Received *
                    </label>

                    <input
                      type="date"
                      required
                      value={form.consentDate}
                      onChange={(event) =>
                        updateField('consentDate', event.target.value)
                      }
                      className="w-full rounded-lg border border-amber-400/20 bg-[#0b1b30] px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                    />
                  </div>
                )}

              </section>

              {/* ADMIN APPROVAL */}
              <section className="space-y-3 rounded-xl border border-blue-400/20 bg-blue-500/10 p-4">

                <h3 className="font-bold text-slate-100">
                  Administrator Approval
                </h3>

                <label className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={form.approvedForPublicDisplay}
                    onChange={(event) =>
                      updateField(
                        'approvedForPublicDisplay',
                        event.target.checked
                      )
                    }
                    className="mt-1 h-4 w-4 accent-blue-600"
                  />

                  <span className="text-xs leading-5 text-slate-400">
                    I have reviewed this testimonial and approve it for public display.
                  </span>
                </label>

                <p className="text-[10px] leading-5 text-blue-200">
                  A testimonial cannot be published unless customer consent and administrator approval are both confirmed.
                </p>

              </section>

              {/* PUBLICATION SETTINGS */}
              <section>
                <h3 className="mb-4 font-bold text-slate-100">
                  Publication Settings
                </h3>

                <div className="grid gap-4 sm:grid-cols-2">

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-400">
                      Publication Status
                    </label>

                    <select
                      value={form.status}
                      onChange={(event) =>
                        updateField(
                          'status',
                          event.target.value as TestimonialStatus
                        )
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#0b1b30] px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-400">
                      Display Order
                    </label>

                    <input
                      type="number"
                      min={0}
                      max={100000}
                      value={form.sortOrder}
                      onChange={(event) =>
                        updateField(
                          'sortOrder',
                          Number(event.target.value)
                        )
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#071327] px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                    />
                  </div>

                </div>
              </section>

              {/* FORM ACTIONS */}
              <div className="flex flex-col-reverse gap-3 border-t border-white/10 pt-5 sm:flex-row sm:justify-end">

                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setEditingTestimonial(null);
                    setForm(blankForm());
                    setError('');
                  }}
                  disabled={saving}
                  className="rounded-lg border border-white/10 px-5 py-3 text-sm font-semibold text-slate-400 hover:bg-white/5 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-6 py-3 text-sm font-semibold text-white transition hover:brightness-110 disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <LoaderCircle
                        size={16}
                        className="animate-spin"
                      />
                      Saving...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={16} />
                      Save Testimonial
                    </>
                  )}
                </button>

              </div>
            </form>
          </section>
        )}

        {/* SEARCH AND FILTER */}
        <section className="rounded-xl border border-white/10 bg-[#0b1b30] p-5 shadow-sm">

          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

            <div>
              <h2 className="font-bold text-slate-100">
                Customer Feedback Records
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Review, approve, and manage customer testimonials.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">

              <div className="relative sm:w-80">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                />

                <input
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search testimonials..."
                  className="w-full rounded-lg border border-white/10 bg-[#071327] py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-white/10 bg-[#071327] px-4 py-3 text-sm text-slate-100 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 [color-scheme:dark]"
              >
                <option value="all">All Statuses</option>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>

            </div>
          </div>
        </section>

        {/* TESTIMONIAL TABLE */}
        <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0b1b30] shadow-sm">

          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div>
              <h2 className="font-bold text-slate-100">
                All Testimonials
              </h2>

              <p className="mt-1 text-xs text-slate-500">
                Customer feedback records and their publication status.
              </p>
            </div>

            <span className="rounded-full bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-300">
              {stats.total} records
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1000px] text-left">

              <thead className="bg-[#10243d]">
                <tr className="border-b border-white/10 text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-5 py-4">Customer</th>
                  <th className="px-5 py-4">Feedback</th>
                  <th className="px-5 py-4">Rating</th>
                  <th className="px-5 py-4">Consent</th>
                  <th className="px-5 py-4">Approval</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-white/10">

                {loading ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-16 text-center"
                    >
                      <LoaderCircle
                        size={28}
                        className="mx-auto animate-spin text-blue-400"
                      />

                      <p className="mt-3 text-sm text-slate-500">
                        Loading testimonials...
                      </p>
                    </td>
                  </tr>
                ) : testimonials.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-16 text-center"
                    >
                      <MessageSquareQuote
                        size={36}
                        className="mx-auto text-slate-400"
                      />

                      <p className="mt-3 font-semibold text-slate-400">
                        No testimonials found.
                      </p>

                      <p className="mt-1 text-xs text-slate-500">
                        Add genuine customer feedback to start building your testimonials section.
                      </p>
                    </td>
                  </tr>
                ) : (
                  testimonials.map((item) => (
                    <tr
                      key={item.id}
                      className="transition hover:bg-white/5"
                    >

                      <td className="px-5 py-4">
                        <strong className="block text-sm text-slate-100">
                          {item.customerName}
                        </strong>

                        {item.customerRole && (
                          <span className="mt-1 block text-xs text-slate-500">
                            {item.customerRole}
                          </span>
                        )}

                        {item.serviceCategory && (
                          <span className="mt-1 block text-[10px] text-blue-400">
                            {item.serviceCategory}
                          </span>
                        )}
                      </td>

                      <td className="max-w-sm px-5 py-4">
                        <p className="text-xs leading-5 text-slate-400">
                          {item.message.length > 110
                            ? `${item.message.slice(0, 110)}...`
                            : item.message}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center gap-1 text-amber-500">
                          <Star
                            size={14}
                            fill="currentColor"
                          />

                          <span className="text-xs font-bold text-slate-400">
                            {item.rating}/5
                          </span>
                        </div>
                      </td>

                      <td className="px-5 py-4">
                        {item.consentConfirmed ? (
                          <div>
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                              <CheckCircle2 size={14} />
                              Confirmed
                            </span>

                            <span className="mt-1 block text-[10px] text-slate-500">
                              {formatDate(item.consentDate)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-xs text-amber-300">
                            Not confirmed
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        {item.approvedForPublicDisplay ? (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300">
                            <CheckCircle2 size={14} />
                            Approved
                          </span>
                        ) : (
                          <span className="text-xs text-amber-300">
                            Awaiting approval
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={item.status} />
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex items-center justify-end gap-2">

                          <button
                            type="button"
                            onClick={() => openEditForm(item)}
                            title="Edit Testimonial"
                            className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-400 transition hover:border-blue-400/40 hover:bg-blue-500/10 hover:text-blue-300"
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            disabled={deleting}
                            title="Delete Testimonial"
                            className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-red-500 transition hover:border-red-300 hover:bg-red-500/10 disabled:opacity-50"
                          >
                            <Trash2 size={15} />
                          </button>

                        </div>
                      </td>

                    </tr>
                  ))
                )}

              </tbody>
            </table>
          </div>

          {/* PAGINATION */}
          <div className="flex flex-col gap-3 border-t border-white/10 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">

            <p className="text-xs text-slate-500">
              Page {page} of {totalPages}
            </p>

            <div className="flex items-center gap-2">

              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => current - 1)}
                className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold text-slate-400 hover:bg-white/5 disabled:opacity-40"
              >
                Previous
              </button>

              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((current) => current + 1)}
                className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold text-slate-400 hover:bg-white/5 disabled:opacity-40"
              >
                Next
              </button>

            </div>
          </div>

        </section>

        {/* PRIVACY NOTICE */}
        <p className="text-xs leading-6 text-slate-500">
          Only genuine customer feedback with documented permission
          and administrator approval can appear on the public website.
        </p>

      </div>
    </main>
  );
}
