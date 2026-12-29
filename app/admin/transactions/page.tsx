
'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { useRouter } from 'next/navigation';

import {
  Plus,
  Search,
  RefreshCw,
  BadgeCheck,
  Clock3,
  FileCheck2,
  Pencil,
  Trash2,
  X,
  LoaderCircle,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';

type VerificationStatus =
  | 'pending'
  | 'verified'
  | 'rejected';

type RecordStatus =
  | 'draft'
  | 'published'
  | 'archived';

interface Transaction {
  id: string;
  referenceNumber: string;
  title: string;
  serviceCategory: string;
  publicSummary: string;
  completionDate: string | null;
  relatedProjectNumber: string;
  privateCustomerName: string;
  internalNotes: string;
  verificationNotes: string;
  verificationStatus: VerificationStatus;
  verifiedAt: string | null;
  approvedForPublicDisplay: boolean;
  approvedAt: string | null;
  status: RecordStatus;
  sortOrder: number;
  publishedAt: string | null;
  createdAt: string | null;
}

interface TransactionStats {
  total: number;
  verified: number;
  published: number;
  pending: number;
  drafts: number;
}

interface TransactionForm {
  title: string;
  serviceCategory: string;
  publicSummary: string;
  completionDate: string;
  relatedProjectNumber: string;
  privateCustomerName: string;
  internalNotes: string;
  verificationNotes: string;
  verificationStatus: VerificationStatus;
  approvedForPublicDisplay: boolean;
  status: RecordStatus;
  sortOrder: number;
}

const emptyStats: TransactionStats = {
  total: 0,
  verified: 0,
  published: 0,
  pending: 0,
  drafts: 0,
};

function blankForm(): TransactionForm {
  return {
    title: '',
    serviceCategory: '',
    publicSummary: '',
    completionDate: '',
    relatedProjectNumber: '',
    privateCustomerName: '',
    internalNotes: '',
    verificationNotes: '',
    verificationStatus: 'pending',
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

function verificationStyle(status: VerificationStatus) {
  switch (status) {
    case 'verified':
      return 'bg-emerald-500/100/15 text-emerald-300';

    case 'pending':
      return 'bg-amber-500/100/15 text-amber-300';

    case 'rejected':
      return 'bg-red-500/100/15 text-red-300';
  }
}

function statusStyle(status: RecordStatus) {
  switch (status) {
    case 'draft':
      return 'bg-amber-500/100/15 text-amber-300';

    case 'published':
      return 'bg-emerald-500/100/15 text-emerald-300';

    case 'archived':
      return 'bg-white/10 text-slate-300';
  }
}

function StatusBadge({
  status,
}: {
  status: RecordStatus;
}) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-[10px] font-bold uppercase ${statusStyle(status)}`}
    >
      {status}
    </span>
  );
}

export default function AdminTransactionsPage() {
  const router = useRouter();

  const [transactions, setTransactions] =
    useState<Transaction[]>([]);

  const [stats, setStats] =
    useState<TransactionStats>(emptyStats);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [verificationFilter, setVerificationFilter] =
    useState('all');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [refreshKey, setRefreshKey] = useState(0);

  const [showForm, setShowForm] = useState(false);
  const [editingTransaction, setEditingTransaction] =
    useState<Transaction | null>(null);

  const [form, setForm] = useState<TransactionForm>(
    blankForm
  );

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // ===========================================
  // LOAD TRANSACTION RECORDS
  // ===========================================

  useEffect(() => {
    let active = true;

    const controller = new AbortController();

    async function loadTransactions() {
      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: '10',
          status: statusFilter,
          verification: verificationFilter,
        });

        if (search.trim()) {
          params.set('search', search.trim());
        }

        const response = await fetch(
          `/api/admin/transactions?${params.toString()}`,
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
            result?.error || 'Unable to load transaction records.'
          );
        }

        setTransactions(
          Array.isArray(result.transactions)
            ? result.transactions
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
            : 'Unable to load transaction records.'
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadTransactions();

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    router,
    page,
    statusFilter,
    verificationFilter,
    search,
    refreshKey,
  ]);

  // ===========================================
  // UPDATE FORM FIELD
  // ===========================================

  function updateField<K extends keyof TransactionForm>(
    field: K,
    value: TransactionForm[K]
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // ===========================================
  // CREATE FORM
  // ===========================================

  function openCreateForm() {
    setEditingTransaction(null);
    setForm(blankForm());

    setError('');
    setSuccess('');

    setShowForm(true);
  }

  // ===========================================
  // EDIT FORM
  // ===========================================

  function openEditForm(item: Transaction) {
    setEditingTransaction(item);

    setForm({
      title: item.title,
      serviceCategory: item.serviceCategory,
      publicSummary: item.publicSummary,
      completionDate: item.completionDate ?? '',
      relatedProjectNumber: item.relatedProjectNumber ?? '',
      privateCustomerName: item.privateCustomerName ?? '',
      internalNotes: item.internalNotes ?? '',
      verificationNotes: item.verificationNotes ?? '',
      verificationStatus: item.verificationStatus,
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
  // SAVE TRANSACTION
  // ===========================================

  async function handleSave(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError('');
    setSuccess('');

    if (
      form.approvedForPublicDisplay &&
      form.verificationStatus !== 'verified'
    ) {
      setError(
        'Verify the transaction before approving it for public display.'
      );
      return;
    }

    if (
      form.status === 'published' &&
      (
        form.verificationStatus !== 'verified' ||
        !form.approvedForPublicDisplay
      )
    ) {
      setError(
        'A verified transaction and administrator approval are required before publishing.'
      );
      return;
    }

    setSaving(true);

    const payload = {
      title: form.title.trim(),
      serviceCategory: form.serviceCategory.trim(),
      publicSummary: form.publicSummary.trim(),
      completionDate: form.completionDate,
      relatedProjectNumber: form.relatedProjectNumber.trim(),
      privateCustomerName: form.privateCustomerName.trim(),
      internalNotes: form.internalNotes.trim(),
      verificationNotes: form.verificationNotes.trim(),
      verificationStatus: form.verificationStatus,
      approvedForPublicDisplay:
        form.approvedForPublicDisplay,
      status: form.status,
      sortOrder: Number(form.sortOrder),
    };

    try {
      const isEditing = Boolean(editingTransaction);

      const response = await fetch(
        '/api/admin/transactions',
        {
          method: isEditing ? 'PATCH' : 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(
            isEditing
              ? {
                  id: editingTransaction!.id,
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
          result?.error || 'Unable to save transaction record.'
        );
      }

      setShowForm(false);
      setEditingTransaction(null);
      setForm(blankForm());

      setSuccess(
        isEditing
          ? 'Transaction record updated successfully.'
          : `Transaction record ${result.transaction.referenceNumber} created successfully.`
      );

      setPage(1);
      setStatusFilter('all');
      setVerificationFilter('all');
      setSearch('');

      setRefreshKey((current) => current + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save transaction record.'
      );
    } finally {
      setSaving(false);
    }
  }

  // ===========================================
  // DELETE TRANSACTION
  // ===========================================

  async function handleDelete(item: Transaction) {
    const confirmed = window.confirm(
      `Permanently delete transaction "${item.referenceNumber}"?`
    );

    if (!confirmed) return;

    setDeleting(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(
        `/api/admin/transactions?id=${encodeURIComponent(item.id)}`,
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
          result?.error || 'Unable to delete transaction record.'
        );
      }

      setSuccess('Transaction record deleted successfully.');

      setRefreshKey((current) => current + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to delete transaction record.'
      );
    } finally {
      setDeleting(false);
    }
  }

  // ===========================================
  // REFRESH
  // ===========================================

  function refreshTransactions() {
    setRefreshing(true);
    setSuccess('');

    setRefreshKey((current) => current + 1);

    window.setTimeout(() => {
      setRefreshing(false);
    }, 500);
  }

  // ===========================================
  // STATISTICS
  // ===========================================

  const statisticCards = [
    {
      title: 'Total Records',
      value: stats.total,
      icon: FileCheck2,
      color: 'text-blue-300',
      background: 'bg-blue-500/10',
    },
    {
      title: 'Verified',
      value: stats.verified,
      icon: BadgeCheck,
      color: 'text-emerald-600',
      background: 'bg-emerald-500/10',
    },
    {
      title: 'Pending Verification',
      value: stats.pending,
      icon: Clock3,
      color: 'text-amber-600',
      background: 'bg-amber-500/10',
    },
    {
      title: 'Published',
      value: stats.published,
      icon: ShieldCheck,
      color: 'text-indigo-600',
      background: 'bg-indigo-500/10',
    },
  ];

  // ===========================================
  // PAGE UI
  // ===========================================

  return (
    <main className="min-h-screen bg-[#050b17] text-slate-100">

      {/* HEADER */}
      <header className="border-b border-white/10 bg-[#0b1b30]">
        <div className="mx-auto flex max-w-[1500px] flex-col justify-between gap-4 px-5 py-5 sm:flex-row sm:items-center sm:px-8">

          <div>
            <h1 className="text-2xl font-bold text-white">
              Verified Transaction Records
            </h1>

            <p className="mt-1 text-sm text-slate-400">
              Manage transaction references, verification, and public approvals.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">

            <button
              type="button"
              onClick={refreshTransactions}
              disabled={refreshing || loading}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#0b1b30] px-4 py-3 text-sm font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-50"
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
              Add Transaction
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
                    <p className="text-xs text-slate-400">
                      {card.title}
                    </p>

                    <h2 className="mt-3 text-3xl font-bold text-white tabular-nums">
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
                <h2 className="font-bold text-white">
                  {editingTransaction
                    ? 'Edit Transaction Record'
                    : 'Create Transaction Record'}
                </h2>

                <p className="mt-1 text-xs text-slate-400">
                  Enter accurate transaction details and verification information.
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setEditingTransaction(null);
                  setForm(blankForm());
                  setError('');
                }}
                aria-label="Close form"
                className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-400 hover:bg-white/5"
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

              {/* PUBLIC INFORMATION */}
              <section>
                <h3 className="mb-4 font-bold text-white">
                  Public Transaction Information
                </h3>

                <div className="grid gap-4 sm:grid-cols-2">

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-200">
                      Project / Transaction Title *
                    </label>

                    <input
                      required
                      minLength={3}
                      maxLength={160}
                      value={form.title}
                      onChange={(event) =>
                        updateField('title', event.target.value)
                      }
                      placeholder="Enter project title"
                      className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-200">
                      Service Category *
                    </label>

                    <input
                      required
                      minLength={2}
                      maxLength={100}
                      value={form.serviceCategory}
                      onChange={(event) =>
                        updateField('serviceCategory', event.target.value)
                      }
                      placeholder="e.g. FDAS, CCTV, Solar PV"
                      className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-200">
                      Completion Date *
                    </label>

                    <input
                      type="date"
                      required
                      value={form.completionDate}
                      onChange={(event) =>
                        updateField('completionDate', event.target.value)
                      }
                      className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-200">
                      Related Project Number
                    </label>

                    <input
                      maxLength={60}
                      value={form.relatedProjectNumber}
                      onChange={(event) =>
                        updateField(
                          'relatedProjectNumber',
                          event.target.value
                        )
                      }
                      placeholder="Optional project reference"
                      className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                    />
                  </div>

                </div>

                <div className="mt-4">
                  <label className="mb-2 block text-xs font-semibold text-slate-200">
                    Public Summary *
                  </label>

                  <textarea
                    required
                    minLength={10}
                    maxLength={600}
                    rows={4}
                    value={form.publicSummary}
                    onChange={(event) =>
                      updateField('publicSummary', event.target.value)
                    }
                    placeholder="Write a short summary safe for public display. Do not include customer identities, payment details, signatures, or confidential project information."
                    className="w-full resize-y rounded-lg border border-white/10 px-4 py-3 text-sm leading-6 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                  />

                  <p className="mt-1 text-right text-[10px] text-slate-400">
                    {form.publicSummary.length}/600 characters
                  </p>
                </div>
              </section>

              <div className="border-t border-white/10" />

              {/* PRIVATE INFORMATION */}
              <section className="space-y-4 rounded-xl border border-amber-400/20 bg-amber-500/10 p-4">

                <div>
                  <h3 className="font-bold text-white">
                    Private Internal Information
                  </h3>

                  <p className="mt-1 text-xs leading-5 text-slate-300">
                    These fields are for authorized administrators only and are never returned by the public transaction API.
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-200">
                    Private Customer Name
                  </label>

                  <input
                    maxLength={160}
                    value={form.privateCustomerName}
                    onChange={(event) =>
                      updateField(
                        'privateCustomerName',
                        event.target.value
                      )
                    }
                    placeholder="Internal record only"
                    className="w-full rounded-lg border border-amber-400/20 bg-[#071327] px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-200">
                    Internal Notes
                  </label>

                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={form.internalNotes}
                    onChange={(event) =>
                      updateField('internalNotes', event.target.value)
                    }
                    placeholder="Private notes for administrators."
                    className="w-full resize-y rounded-lg border border-amber-400/20 bg-[#071327] px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                  />
                </div>

              </section>

              <div className="border-t border-white/10" />

              {/* VERIFICATION */}
              <section className="space-y-4 rounded-xl border border-blue-400/20 bg-blue-500/10 p-4">

                <div>
                  <h3 className="font-bold text-white">
                    Transaction Verification
                  </h3>

                  <p className="mt-1 text-xs leading-5 text-slate-300">
                    Verify the completed work using genuine project records before marking it verified.
                  </p>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-200">
                    Verification Status *
                  </label>

                  <select
                    value={form.verificationStatus}
                    onChange={(event) =>
                      updateField(
                        'verificationStatus',
                        event.target.value as VerificationStatus
                      )
                    }
                    className="w-full rounded-lg border border-blue-400/20 bg-[#071327] px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                  >
                    <option value="pending">Pending</option>
                    <option value="verified">Verified</option>
                    <option value="rejected">Rejected</option>
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-200">
                    Private Verification Notes
                  </label>

                  <textarea
                    rows={3}
                    maxLength={2000}
                    value={form.verificationNotes}
                    onChange={(event) =>
                      updateField(
                        'verificationNotes',
                        event.target.value
                      )
                    }
                    placeholder="Internal verification notes. Do not include sensitive details in the public summary."
                    className="w-full resize-y rounded-lg border border-blue-400/20 bg-[#071327] px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                  />
                </div>

              </section>

              {/* ADMIN APPROVAL */}
              <section className="space-y-3 rounded-xl border border-indigo-400/20 bg-indigo-500/10 p-4">

                <h3 className="font-bold text-white">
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
                    className="mt-1 h-4 w-4 accent-blue-600 bg-[#071327] text-slate-100 placeholder:text-slate-500 focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 [color-scheme:dark]"
                  />

                  <span className="text-xs leading-5 text-slate-200">
                    I have reviewed the public title, category, summary, completion date, and reference information and approve them for public display.
                  </span>
                </label>

                <p className="text-[10px] leading-5 text-indigo-300">
                  Changing public-facing information will invalidate the existing approval unless it is explicitly approved again.
                </p>

              </section>

              {/* PUBLICATION */}
              <section>
                <h3 className="mb-4 font-bold text-white">
                  Publication Settings
                </h3>

                <div className="grid gap-4 sm:grid-cols-2">

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-200">
                      Publication Status
                    </label>

                    <select
                      value={form.status}
                      onChange={(event) =>
                        updateField(
                          'status',
                          event.target.value as RecordStatus
                        )
                      }
                      className="w-full rounded-lg border border-white/10 bg-[#071327] px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                    >
                      <option value="draft">Draft</option>
                      <option value="published">Published</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-slate-200">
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
                      className="w-full rounded-lg border border-white/10 px-4 py-3 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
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
                    setEditingTransaction(null);
                    setForm(blankForm());
                    setError('');
                  }}
                  disabled={saving}
                  className="rounded-lg border border-white/10 px-5 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-50"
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
                      Save Transaction
                    </>
                  )}
                </button>

              </div>
            </form>
          </section>
        )}

        {/* SEARCH AND FILTERS */}
        <section className="rounded-xl border border-white/10 bg-[#0b1b30] p-5 shadow-sm">

          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">

            <div>
              <h2 className="font-bold text-white">
                Transaction Records
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Search and manage transaction reference records.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">

              <div className="relative sm:w-72">
                <Search
                  size={17}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                />

                <input
                  type="search"
                  value={search}
                  onChange={(event) => {
                    setSearch(event.target.value);
                    setPage(1);
                  }}
                  placeholder="Search reference or project..."
                  className="w-full rounded-lg border border-white/10 py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 bg-[#071327] text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
                />
              </div>

              <select
                value={verificationFilter}
                onChange={(event) => {
                  setVerificationFilter(event.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-white/10 bg-[#071327] px-4 py-3 text-sm text-slate-200 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
              >
                <option value="all">All Verification</option>
                <option value="pending">Pending</option>
                <option value="verified">Verified</option>
                <option value="rejected">Rejected</option>
              </select>

              <select
                value={statusFilter}
                onChange={(event) => {
                  setStatusFilter(event.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-white/10 bg-[#071327] px-4 py-3 text-sm text-slate-200 outline-none focus:border-blue-400 focus:ring-2 focus:ring-blue-500/20 text-slate-100 placeholder:text-slate-500 [color-scheme:dark]"
              >
                <option value="all">All Publication Status</option>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>

            </div>
          </div>
        </section>

        {/* TRANSACTION TABLE */}
        <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0b1b30] shadow-sm">

          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div>
              <h2 className="font-bold text-white">
                All Transactions
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Verification records and publication approval.
              </p>
            </div>

            <span className="rounded-full bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-300">
              {stats.total} records
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">

              <thead className="bg-white/5">
                <tr className="border-b border-white/10 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-4">Reference</th>
                  <th className="px-5 py-4">Project</th>
                  <th className="px-5 py-4">Completion</th>
                  <th className="px-5 py-4">Verification</th>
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
                        className="mx-auto animate-spin text-blue-300"
                      />

                      <p className="mt-3 text-sm text-slate-400">
                        Loading transaction records...
                      </p>
                    </td>
                  </tr>
                ) : transactions.length === 0 ? (
                  <tr>
                    <td
                      colSpan={7}
                      className="px-5 py-16 text-center"
                    >
                      <FileCheck2
                        size={36}
                        className="mx-auto text-slate-300"
                      />

                      <p className="mt-3 font-semibold text-slate-200">
                        No transaction records found.
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        Add your first transaction record to begin.
                      </p>
                    </td>
                  </tr>
                ) : (
                  transactions.map((item) => (
                    <tr
                      key={item.id}
                      className="transition hover:bg-white/5"
                    >

                      <td className="px-5 py-4">
                        <strong className="block text-xs text-blue-300">
                          {item.referenceNumber}
                        </strong>
                      </td>

                      <td className="px-5 py-4">
                        <strong className="block text-sm text-slate-100">
                          {item.title}
                        </strong>

                        <span className="mt-1 block text-xs text-slate-400">
                          {item.serviceCategory}
                        </span>

                        {item.relatedProjectNumber && (
                          <span className="mt-1 block text-[10px] text-slate-400">
                            Project: {item.relatedProjectNumber}
                          </span>
                        )}
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-300">
                        {formatDate(item.completionDate)}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full px-3 py-1 text-[10px] font-bold uppercase ${verificationStyle(item.verificationStatus)}`}
                        >
                          {item.verificationStatus}
                        </span>

                        {item.verifiedAt && (
                          <span className="mt-1 block text-[10px] text-slate-400">
                            {formatDate(item.verifiedAt)}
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
                            title="Edit Transaction"
                            className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-slate-300 transition hover:border-blue-300 hover:bg-blue-500/10 hover:text-blue-300"
                          >
                            <Pencil size={15} />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDelete(item)}
                            disabled={deleting}
                            title="Delete Transaction"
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

            <p className="text-xs text-slate-400">
              Page {page} of {totalPages}
            </p>

            <div className="flex items-center gap-2">

              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => current - 1)}
                className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-40"
              >
                Previous
              </button>

              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((current) => current + 1)}
                className="rounded-lg border border-white/10 px-4 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-40"
              >
                Next
              </button>

            </div>
          </div>

        </section>

        {/* PRIVACY NOTICE */}
        <p className="text-xs leading-6 text-slate-400">
          Only verified and administrator-approved transaction
          information can appear on the public website. Private
          customer information and internal notes are excluded
          from public responses.
        </p>

      </div>
    </main>
  );
}
