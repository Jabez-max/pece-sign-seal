
'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  Inbox,
  LoaderCircle,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';

type InquiryStatus = 'pending' | 'reviewing' | 'quoted' | 'closed';

interface InquiryRecord {
  id: string;
  referenceNumber: string;
  fullName: string;
  companyName: string;
  email: string;
  contactNumber: string;
  serviceRequired: string;
  projectLocation: string;
  projectDescription: string;
  preferredSchedule: string;
  status: InquiryStatus;
  attachment: {
    originalName: string;
    mimeType: string;
    size: number;
  } | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface InquiryStats {
  total: number;
  pending: number;
  reviewing: number;
  quoted: number;
  closed: number;
}

const emptyStats: InquiryStats = {
  total: 0,
  pending: 0,
  reviewing: 0,
  quoted: 0,
  closed: 0,
};

const statusOptions: InquiryStatus[] = [
  'pending',
  'reviewing',
  'quoted',
  'closed',
];

function statusStyle(status: InquiryStatus) {
  switch (status) {
    case 'pending':
      return 'bg-amber-400/15 text-amber-200 ring-1 ring-amber-300/20';

    case 'reviewing':
      return 'bg-sky-400/15 text-sky-200 ring-1 ring-sky-300/20';

    case 'quoted':
      return 'bg-violet-400/15 text-violet-200 ring-1 ring-violet-300/20';

    case 'closed':
      return 'bg-emerald-400/15 text-emerald-200 ring-1 ring-emerald-300/20';

    default:
      return 'bg-slate-400/15 text-slate-200 ring-1 ring-slate-300/20';
  }
}

function formatDate(value: string | null) {
  if (!value) return '—';

  return new Date(value).toLocaleString('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`;
  }

  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function StatusBadge({ status }: { status: InquiryStatus }) {
  return (
    <span
      className={`inline-flex rounded-full px-3 py-1 text-[10px] font-bold uppercase tracking-wide ${statusStyle(status)}`}
    >
      {status}
    </span>
  );
}

export default function AdminInquiriesPage() {
  const router = useRouter();

  const [inquiries, setInquiries] = useState<InquiryRecord[]>([]);
  const [selected, setSelected] = useState<InquiryRecord | null>(null);

  const [stats, setStats] = useState<InquiryStats>(emptyStats);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);

  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [attachmentAction, setAttachmentAction] = useState<'view' | 'download' | null>(null);

  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Load inquiries from the protected administrator API.
  useEffect(() => {
    const controller = new AbortController();

    async function loadInquiries() {
      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: '10',
          status,
        });

        if (search.trim()) {
          params.set('search', search.trim());
        }

        const response = await fetch(
          `/api/admin/inquiries?${params.toString()}`,
          {
            method: 'GET',
            cache: 'no-store',
            credentials: 'include',
            signal: controller.signal,
          }
        );

        const result = await response.json();

        if (response.status === 401) {
          router.replace('/admin/login');
          return;
        }

        if (!response.ok || !result.success) {
          throw new Error(
            result.error || 'Unable to load inquiries.'
          );
        }

        setInquiries(result.inquiries ?? []);
        setStats(result.stats ?? emptyStats);
        setTotalPages(result.pagination?.totalPages ?? 0);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err instanceof Error
              ? err.message
              : 'Something went wrong.'
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadInquiries();

    return () => {
      controller.abort();
    };
  }, [router, page, search, status, refreshKey]);

  function handleStatusFilter(value: string) {
    setStatus(value);
    setPage(1);
    setSelected(null);
    setNotice('');
  }

  async function handleStatusUpdate(newStatus: InquiryStatus) {
    if (!selected || selected.status === newStatus) return;

    setUpdating(true);
    setError('');
    setNotice('');

    try {
      const response = await fetch('/api/admin/inquiries', {
        method: 'PATCH',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: selected.id,
          status: newStatus,
        }),
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || 'Unable to update inquiry status.'
        );
      }

      setSelected(result.inquiry);

      setNotice(
        `Inquiry ${result.inquiry.referenceNumber} was updated successfully.`
      );

      setRefreshKey((current) => current + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update inquiry.'
      );
    } finally {
      setUpdating(false);
    }
  }

  async function openInquiryAttachment(mode: 'view' | 'download') {
    if (!selected?.attachment) return;

    // Open synchronously from the click handler so popup blockers do not
    // prevent the browser from opening the signed Cloudinary URL later.
    const popup = window.open('about:blank', '_blank');

    if (!popup) {
      setError('Please allow pop-ups for this website to view or download the attachment.');
      return;
    }

    popup.opener = null;
    setAttachmentAction(mode);
    setError('');
    setNotice('');

    try {
      const params = new URLSearchParams({
        inquiryId: selected.id,
        download: mode === 'download' ? 'true' : 'false',
      });

      const response = await fetch(
        `/api/admin/inquiries/attachment?${params.toString()}`,
        {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        }
      );

      const result: {
        success?: boolean;
        error?: string;
        url?: string;
      } = await response.json().catch(() => ({}));

      if (response.status === 401) {
        popup.close();
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success || !result.url) {
        throw new Error(result.error || 'Unable to access inquiry attachment.');
      }

      popup.location.replace(result.url);
    } catch (err) {
      popup.close();
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to access inquiry attachment.'
      );
    } finally {
      setAttachmentAction(null);
    }
  }

  const statisticCards = [
    {
      title: 'Total Inquiries',
      value: stats.total,
      icon: Inbox,
      color: 'text-[#83bdff]',
      bg: 'bg-[#142d4d]',
    },
    {
      title: 'Pending',
      value: stats.pending,
      icon: CalendarDays,
      color: 'text-[#f2c56b]',
      bg: 'bg-[#382d19]',
    },
    {
      title: 'Reviewing',
      value: stats.reviewing,
      icon: ShieldCheck,
      color: 'text-[#b1b2ff]',
      bg: 'bg-[#29294a]',
    },
    {
      title: 'Quoted / Closed',
      value: stats.quoted + stats.closed,
      icon: FileText,
      color: 'text-[#6de0b5]',
      bg: 'bg-[#15382f]',
    },
  ];

  return (
    <main className="min-h-screen bg-[#070d18] text-slate-100 selection:bg-[#237bd5]/30">
      {/* HEADER */}
      <header className="border-b border-[#24354c] bg-[#0a1423]">
        <div className="mx-auto flex max-w-[1500px] flex-col justify-between gap-4 px-5 py-5 sm:flex-row sm:items-center sm:px-8">
          <div>
            <Link
              href="/admin/dashboard"
              className="mb-3 inline-flex items-center gap-2 text-xs font-semibold text-slate-400 transition hover:text-[#83bdff]"
            >
              <ArrowLeft size={15} />
              Back to Dashboard
            </Link>

            <p className="mb-2 text-[10px] font-bold uppercase tracking-[0.24em] text-[#d5b36a]">
              PECE SIGN AND SEAL / CUSTOMER MANAGEMENT
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Customer Inquiries
            </h1>

            <p className="mt-1 text-sm text-slate-400">
              View and manage customer quotation requests.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setRefreshKey((value) => value + 1)}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-full border border-[#426b9d] bg-gradient-to-r from-[#176ed0] to-[#72c5ff] px-5 py-3 text-sm font-bold text-[#06101f] shadow-lg shadow-blue-950/30 transition hover:-translate-y-0.5 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>
        </div>
      </header>
      <div className="h-px bg-gradient-to-r from-transparent via-[#c9a45c]/70 to-transparent" />

      <div className="mx-auto max-w-[1500px] space-y-7 px-5 py-8 sm:px-8">
        {/* STATISTICS */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statisticCards.map((card) => {
            const Icon = card.icon;

            return (
              <article
                key={card.title}
                className="rounded-2xl border border-[#263850] bg-gradient-to-br from-[#0e1b2e] to-[#0b1626] p-5 shadow-xl shadow-black/10"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-xs font-medium text-slate-400">
                      {card.title}
                    </p>

                    <h2 className="mt-3 text-3xl font-bold tabular-nums tracking-tight text-white">
                      {card.value}
                    </h2>
                  </div>

                  <div
                    className={`grid h-11 w-11 place-items-center rounded-xl ${card.bg} ${card.color}`}
                  >
                    <Icon size={21} />
                  </div>
                </div>
              </article>
            );
          })}
        </section>

        {/* FILTERS */}
        <section className="rounded-2xl border border-[#263850] bg-gradient-to-br from-[#0e1b2e] to-[#0b1626] p-5 shadow-xl shadow-black/10">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="font-bold text-white">
                Inquiry Records
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Search customer details or filter by inquiry status.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative min-w-0 sm:w-80">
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
                  placeholder="Search name, email, reference..."
                  className="w-full rounded-lg border border-[#24354c] bg-[#0d192b] py-3 pl-10 pr-4 text-sm text-slate-100 outline-none transition focus:border-[#58a5ff] focus:ring-2 focus:ring-[#287bd8]/20"
                />
              </div>

              <select
                value={status}
                onChange={(event) =>
                  handleStatusFilter(event.target.value)
                }
                className="rounded-lg border border-[#24354c] bg-[#0d192b] px-4 py-3 text-sm text-slate-200 outline-none focus:border-[#58a5ff]"
              >
                <option value="all">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="reviewing">Reviewing</option>
                <option value="quoted">Quoted</option>
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>
        </section>

        {/* NOTICES */}
        {error && (
          <div className="rounded-lg border border-[#713247] bg-[#351d29] px-4 py-3 text-sm text-[#ff9aa9]">
            {error}
          </div>
        )}

        {notice && (
          <div className="rounded-lg border border-[#28614f] bg-[#14372f] px-4 py-3 text-sm text-[#83e4bd]">
            {notice}
          </div>
        )}

        {/* INQUIRY TABLE */}
        <section className="overflow-hidden rounded-2xl border border-[#263850] bg-[#0b1728] shadow-xl shadow-black/20">
          <div className="flex items-center justify-between border-b border-[#263850] px-5 py-4">
            <div>
              <h2 className="font-bold text-white">
                Submitted Inquiries
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Latest customer submissions appear first.
              </p>
            </div>

            <span className="rounded-full bg-[#142d4d] px-3 py-1 text-xs font-semibold text-[#91c5ff]">
              {stats.total} records
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[850px] text-left">
              <thead className="bg-[#111f33]">
                <tr className="border-b border-[#263850] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-4">Reference Number</th>
                  <th className="px-5 py-4">Customer</th>
                  <th className="px-5 py-4">Service Required</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Date Submitted</th>
                  <th className="px-5 py-4 text-right">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#1c2b40]">
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-16 text-center">
                      <LoaderCircle
                        size={27}
                        className="mx-auto animate-spin text-[#83bdff]"
                      />

                      <p className="mt-3 text-sm text-slate-400">
                        Loading inquiry records...
                      </p>
                    </td>
                  </tr>
                ) : inquiries.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-16 text-center">
                      <Inbox
                        size={34}
                        className="mx-auto text-slate-300"
                      />

                      <p className="mt-3 font-semibold text-slate-200">
                        No inquiries found.
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        Try changing your search or status filter.
                      </p>
                    </td>
                  </tr>
                ) : (
                  inquiries.map((inquiry) => (
                    <tr
                      key={inquiry.id}
                      className="transition hover:bg-[#111f33]"
                    >
                      <td className="px-5 py-4">
                        <span className="text-xs font-bold text-[#91c5ff]">
                          {inquiry.referenceNumber}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <strong className="block text-sm text-slate-100">
                          {inquiry.fullName}
                        </strong>

                        <span className="mt-1 block text-xs text-slate-400">
                          {inquiry.email}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="text-xs font-medium text-slate-200">
                          {inquiry.serviceRequired}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={inquiry.status} />
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-400">
                        {formatDate(inquiry.createdAt)}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(inquiry);
                            setError('');
                            setNotice('');
                          }}
                          className="inline-flex items-center gap-2 rounded-full border border-[#31557b] bg-[#122945] px-4 py-2 text-xs font-bold text-[#b9dcff] transition hover:border-[#68b6ff] hover:bg-[#1a3c63] hover:text-white"
                        >
                          <Eye size={15} />
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* PAGINATION */}
          <div className="flex flex-col gap-3 border-t border-[#263850] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-slate-400">
              Page {page} of {Math.max(1, totalPages)}
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => current - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#263850] px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-[#111f33] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft size={15} />
                Previous
              </button>

              <button
                type="button"
                disabled={
                  page >= totalPages ||
                  totalPages === 0 ||
                  loading
                }
                onClick={() => setPage((current) => current + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#263850] px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-[#111f33] disabled:cursor-not-allowed disabled:opacity-40"
              >
                Next
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* INQUIRY DETAILS MODAL */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#02060d]/85 p-4 backdrop-blur-sm"
          onClick={() => setSelected(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="inquiry-dialog-title"
            className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-[#2a405c] bg-[#0b1728] shadow-2xl shadow-black/50"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#24354c] bg-[#0a1423] px-6 py-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#83bdff]">
                  Customer Inquiry
                </p>

                <h2
                  id="inquiry-dialog-title"
                  className="mt-1 text-lg font-bold text-white"
                >
                  Inquiry Details
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelected(null)}
                className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-[#1a2c45]"
                aria-label="Close details"
              >
                <X size={20} />
              </button>
            </div>

            <div className="space-y-6 p-6">
              {/* Reference and status */}
              <div className="flex flex-col justify-between gap-4 rounded-xl bg-gradient-to-br from-[#0b1a2e] via-[#102947] to-[#173d68] p-5 sm:flex-row sm:items-center">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-blue-200">
                    Reference Number
                  </p>

                  <p className="mt-2 text-lg font-bold text-white">
                    {selected.referenceNumber}
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    Submitted: {formatDate(selected.createdAt)}
                  </p>
                </div>

                <StatusBadge status={selected.status} />
              </div>

              {/* Customer information */}
              <div>
                <h3 className="mb-4 font-bold text-white">
                  Customer Information
                </h3>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="flex gap-3">
                    <Building2
                      size={18}
                      className="mt-0.5 text-[#83bdff]"
                    />
                    <div>
                      <p className="text-[10px] text-slate-400">
                        Full Name
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-100">
                        {selected.fullName}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <Building2
                      size={18}
                      className="mt-0.5 text-[#83bdff]"
                    />
                    <div>
                      <p className="text-[10px] text-slate-400">
                        Company
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-100">
                        {selected.companyName || 'Not provided'}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <Mail
                      size={18}
                      className="mt-0.5 text-[#83bdff]"
                    />
                    <div>
                      <p className="text-[10px] text-slate-400">
                        Email Address
                      </p>
                      <p className="mt-1 break-all text-sm font-semibold text-slate-100">
                        {selected.email}
                      </p>
                    </div>
                  </div>

                  <div className="flex gap-3">
                    <Phone
                      size={18}
                      className="mt-0.5 text-[#83bdff]"
                    />
                    <div>
                      <p className="text-[10px] text-slate-400">
                        Contact Number
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-100">
                        {selected.contactNumber}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-[#1c2b40]" />

              {/* Project information */}
              <div>
                <h3 className="mb-4 font-bold text-white">
                  Project Information
                </h3>

                <div className="space-y-4">
                  <div>
                    <p className="text-[10px] text-slate-400">
                      Service Required
                    </p>
                    <p className="mt-1 text-sm font-semibold text-slate-100">
                      {selected.serviceRequired}
                    </p>
                  </div>

                  <div className="flex gap-3">
                    <MapPin
                      size={18}
                      className="mt-0.5 text-[#83bdff]"
                    />
                    <div>
                      <p className="text-[10px] text-slate-400">
                        Project Location
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-100">
                        {selected.projectLocation}
                      </p>
                    </div>
                  </div>

                  <div>
                    <p className="text-[10px] text-slate-400">
                      Project Description
                    </p>
                    <p className="mt-2 whitespace-pre-wrap rounded-lg bg-[#111f33] p-4 text-sm leading-6 text-slate-200">
                      {selected.projectDescription}
                    </p>
                  </div>

                  <div className="flex gap-3">
                    <CalendarDays
                      size={18}
                      className="mt-0.5 text-[#83bdff]"
                    />
                    <div>
                      <p className="text-[10px] text-slate-400">
                        Preferred Schedule
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-100">
                        {selected.preferredSchedule || 'Not specified'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Attachment information */}
              <div className="border-t border-[#1c2b40] pt-5">
                <h3 className="mb-3 font-bold text-white">
                  Supporting Document
                </h3>

                {selected.attachment ? (
                  <div className="flex flex-col gap-4 rounded-xl border border-[#24354c] bg-[#111f33] p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="grid h-11 w-11 flex-shrink-0 place-items-center rounded-lg bg-[#183a61] text-[#91c5ff]">
                        <FileText size={21} />
                      </div>

                      <div className="min-w-0">
                        <p className="break-all text-sm font-semibold text-slate-100">
                          {selected.attachment.originalName}
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          {selected.attachment.mimeType} ·{' '}
                          {formatBytes(selected.attachment.size)}
                        </p>

                        <p className="mt-2 text-[10px] text-slate-400">
                          Private document. Access is limited to authenticated administrators.
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => void openInquiryAttachment('view')}
                        disabled={attachmentAction !== null}
                        className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#426b9d] bg-[#142d4d] px-4 py-2.5 text-xs font-bold text-[#b9dcff] transition hover:bg-[#1a3c63] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {attachmentAction === 'view' ? (
                          <LoaderCircle size={14} className="animate-spin" />
                        ) : (
                          <Eye size={14} />
                        )}
                        View
                      </button>

                      <button
                        type="button"
                        onClick={() => void openInquiryAttachment('download')}
                        disabled={attachmentAction !== null}
                        className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {attachmentAction === 'download' ? (
                          <LoaderCircle size={14} className="animate-spin" />
                        ) : (
                          <Download size={14} />
                        )}
                        Download
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="rounded-lg bg-[#111f33] p-4 text-sm text-slate-400">
                    No attachment submitted.
                  </p>
                )}
              </div>

              {/* Update status */}
              <div className="border-t border-[#1c2b40] pt-5">
                <h3 className="mb-3 font-bold text-white">
                  Update Inquiry Status
                </h3>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <select
                    value={selected.status}
                    disabled={updating}
                    onChange={(event) =>
                      handleStatusUpdate(
                        event.target.value as InquiryStatus
                      )
                    }
                    className="flex-1 rounded-lg border border-[#24354c] bg-[#0d192b] px-4 py-3 text-sm font-medium text-slate-200 outline-none focus:border-[#58a5ff] disabled:opacity-50"
                  >
                    {statusOptions.map((option) => (
                      <option key={option} value={option}>
                        {option.charAt(0).toUpperCase() + option.slice(1)}
                      </option>
                    ))}
                  </select>

                  {updating && (
                    <div className="flex items-center gap-2 text-xs text-[#83bdff]">
                      <LoaderCircle
                        size={16}
                        className="animate-spin"
                      />
                      Updating...
                    </div>
                  )}
                </div>

                <p className="mt-2 text-[10px] text-slate-400">
                  Changes are saved directly to the database.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
