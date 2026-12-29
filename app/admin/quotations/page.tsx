
'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import type { FormEvent } from 'react';

import {
  ArrowLeft,
  Plus,
  Search,
  RefreshCw,
  FileText,
  Eye,
  X,
  Trash2,
  PlusCircle,
  LoaderCircle,
  ClipboardList,
  CheckCircle,
  Clock,
  Send,
  ChevronLeft,
  ChevronRight,
  Download,
} from 'lucide-react';

import { generateQuotationPdf } from '@/lib/generate-quotation-pdf';

type QuotationStatus =
  | 'draft'
  | 'sent'
  | 'accepted'
  | 'rejected'
  | 'expired';

interface InquiryOption {
  id: string;
  referenceNumber: string;
  fullName: string;
  companyName: string;
  email: string;
  contactNumber: string;
  projectLocation: string;
  serviceRequired: string;
  status: string;
}

interface QuotationItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

interface Quotation {
  id: string;
  quotationNumber: string;
  inquiryId: string;
  inquiryReferenceNumber: string;
  customer: {
    fullName: string;
    companyName: string;
    email: string;
    contactNumber: string;
    projectLocation: string;
  };
  items: QuotationItem[];
  subtotal: number;
  discountAmount: number;
  additionalCharges: number;
  totalAmount: number;
  currency: string;
  notes: string;
  termsAndConditions: string;
  validUntil: string | null;
  status: QuotationStatus;
  createdAt: string | null;
}

interface QuotationStats {
  total: number;
  draft: number;
  sent: number;
  accepted: number;
  rejected: number;
  expired: number;
}

interface FormItem {
  description: string;
  quantity: number;
  unitPrice: number;
}

interface QuotationListResponse {
  success: boolean;
  quotations?: Quotation[];
  stats?: QuotationStats;
  pagination?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  error?: string;
}

interface InquiryListResponse {
  success: boolean;
  inquiries?: InquiryOption[];
  error?: string;
}

const emptyStats: QuotationStats = {
  total: 0,
  draft: 0,
  sent: 0,
  accepted: 0,
  rejected: 0,
  expired: 0,
};

const statuses: QuotationStatus[] = [
  'draft',
  'sent',
  'accepted',
  'rejected',
  'expired',
];

const defaultTerms =
  'This quotation is subject to confirmation of project scope and requirements. Work will proceed upon agreement between the customer and the service provider.';

function peso(value: number) {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
  }).format(value);
}

function formatDate(value: string | null) {
  if (!value) return '—';

  return new Date(value).toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getStatusStyle(status: QuotationStatus) {
  switch (status) {
    case 'draft':
      return 'border border-white/10 bg-white/5 text-slate-300';
    case 'sent':
      return 'border border-sky-400/20 bg-sky-400/10 text-sky-300';
    case 'accepted':
      return 'border border-emerald-400/20 bg-emerald-400/10 text-emerald-300';
    case 'rejected':
      return 'border border-red-400/20 bg-red-400/10 text-red-300';
    case 'expired':
      return 'border border-amber-400/20 bg-amber-400/10 text-amber-200';
  }
}

function StatusBadge({ status }: { status: QuotationStatus }) {
  return (
    <span
      className={`rounded-full px-3 py-1 text-[10px] font-bold uppercase ${getStatusStyle(status)}`}
    >
      {status}
    </span>
  );
}

export default function AdminQuotationsPage() {
  const router = useRouter();

  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [inquiries, setInquiries] = useState<InquiryOption[]>([]);
  const [stats, setStats] = useState<QuotationStats>(emptyStats);

  const [selected, setSelected] = useState<Quotation | null>(null);

  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');

  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [creating, setCreating] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const [showCreate, setShowCreate] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // CREATE QUOTATION FORM
  const [inquiryId, setInquiryId] = useState('');

  const [items, setItems] = useState<FormItem[]>([
    {
      description: '',
      quantity: 1,
      unitPrice: 0,
    },
  ]);

  const [discountAmount, setDiscountAmount] = useState(0);
  const [additionalCharges, setAdditionalCharges] = useState(0);
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState(defaultTerms);
  const [validUntil, setValidUntil] = useState('');
  const [todayDate, setTodayDate] = useState('');

  // Compute today's date after mount to keep Next.js prerender deterministic.
  useEffect(() => {
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Manila',
    }).format(new Date());
    setTodayDate(today);
  }, []);

  const selectedInquiry = useMemo(
    () => inquiries.find((item) => item.id === inquiryId) ?? null,
    [inquiries, inquiryId]
  );

  // AUTOMATIC SUBTOTAL
  const subtotal = useMemo(
    () =>
      items.reduce(
        (sum, item) =>
          sum +
          Math.max(0, item.quantity) *
            Math.max(0, item.unitPrice),
        0
      ),
    [items]
  );

  // AUTOMATIC TOTAL
  const totalAmount = useMemo(
    () =>
      Math.max(
        0,
        subtotal - discountAmount + additionalCharges
      ),
    [subtotal, discountAmount, additionalCharges]
  );

  // LOAD QUOTATIONS
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadQuotations() {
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
          `/api/admin/quotations?${params.toString()}`,
          {
            method: 'GET',
            cache: 'no-store',
            credentials: 'include',
            signal: controller.signal,
          }
        );

        const result =
          (await response.json()) as QuotationListResponse;

        if (!active) return;

        if (response.status === 401) {
          router.replace('/admin/login');
          return;
        }

        if (!response.ok || !result.success) {
          throw new Error(
            result.error || 'Unable to load quotations.'
          );
        }

        setQuotations(result.quotations ?? []);
        setStats(result.stats ?? emptyStats);
        setTotalPages(result.pagination?.totalPages ?? 1);
      } catch (err) {
        if (!active || controller.signal.aborted) return;

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load quotations.'
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    loadQuotations();

    return () => {
      active = false;
      controller.abort();
    };
  }, [router, page, status, search, refreshKey]);

  // LOAD CUSTOMER INQUIRIES
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadInquiries() {
      try {
        const response = await fetch(
          '/api/admin/inquiries?page=1&limit=50&status=all',
          {
            cache: 'no-store',
            credentials: 'include',
            signal: controller.signal,
          }
        );

        if (response.status === 401) {
          router.replace('/admin/login');
          return;
        }

        const result =
          (await response.json()) as InquiryListResponse;

        if (!active) return;

        if (!response.ok || !result.success) {
          throw new Error(
            result.error || 'Unable to load customer inquiries.'
          );
        }

        setInquiries(result.inquiries ?? []);
      } catch (err) {
        if (!active || controller.signal.aborted) return;

        console.error('Inquiry selection error:', err);

        setError(
          'Unable to load customer inquiries for quotation creation.'
        );
      }
    }

    loadInquiries();

    return () => {
      active = false;
      controller.abort();
    };
  }, [router, refreshKey]);

  // REFRESH DATA
  async function refreshData() {
    setRefreshing(true);
    setSuccess('');
    setRefreshKey((current) => current + 1);
    setRefreshing(false);
  }

  // UPDATE FORM ITEM
  function updateItem(
    index: number,
    field: keyof FormItem,
    value: string | number
  ) {
    setItems((current) =>
      current.map((item, itemIndex) =>
        itemIndex === index
          ? { ...item, [field]: value }
          : item
      )
    );
  }

  // ADD ITEM
  function addItem() {
    setItems((current) => [
      ...current,
      {
        description: '',
        quantity: 1,
        unitPrice: 0,
      },
    ]);
  }

  // REMOVE ITEM
  function removeItem(index: number) {
    setItems((current) =>
      current.filter((_, itemIndex) => itemIndex !== index)
    );
  }

  // RESET FORM
  function resetForm() {
    setInquiryId('');

    setItems([
      {
        description: '',
        quantity: 1,
        unitPrice: 0,
      },
    ]);

    setDiscountAmount(0);
    setAdditionalCharges(0);
    setNotes('');
    setTerms(defaultTerms);
    setValidUntil('');
  }

  // CREATE QUOTATION
  async function handleCreateQuotation(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError('');
    setSuccess('');

    if (!inquiryId) {
      setError('Please select a customer inquiry.');
      return;
    }

    if (items.some((item) => !item.description.trim())) {
      setError(
        'Please provide a description for every quotation item.'
      );
      return;
    }

    if (items.some((item) => item.quantity <= 0)) {
      setError('Item quantities must be greater than zero.');
      return;
    }

    if (items.some((item) => item.unitPrice < 0)) {
      setError('Unit prices cannot be negative.');
      return;
    }

    if (discountAmount > subtotal) {
      setError('Discount cannot exceed the subtotal.');
      return;
    }

    if (
      !Number.isFinite(discountAmount) ||
      !Number.isFinite(additionalCharges) ||
      additionalCharges < 0
    ) {
      setError('Please enter valid financial amounts.');
      return;
    }

    setCreating(true);

    try {
      const response = await fetch('/api/admin/quotations', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          inquiryId,
          items,
          discountAmount,
          additionalCharges,
          notes,
          termsAndConditions: terms,
          validUntil,
        }),
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || 'Unable to create quotation.'
        );
      }

      setShowCreate(false);
      resetForm();

      setSuccess(
        `Quotation ${result.quotation.quotationNumber} created successfully.`
      );

      setPage(1);
      setStatus('all');
      setSearch('');
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to create quotation.'
      );
    } finally {
      setCreating(false);
    }
  }

  // UPDATE QUOTATION STATUS
  async function handleStatusUpdate(newStatus: QuotationStatus) {
    if (!selected || selected.status === newStatus) return;

    setUpdating(true);
    setError('');
    setSuccess('');

    try {
      const response = await fetch('/api/admin/quotations', {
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
          result.error || 'Unable to update quotation.'
        );
      }

      setSelected(result.quotation);

      setSuccess(
        `Quotation ${result.quotation.quotationNumber} updated successfully.`
      );

      setRefreshKey((current) => current + 1);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to update quotation.'
      );
    } finally {
      setUpdating(false);
    }
  }

  // DOWNLOAD QUOTATION PDF
  function handleDownloadPdf(quotation: Quotation) {
    try {
      setDownloading(true);
      setError('');
      setSuccess('');

      generateQuotationPdf(quotation);

      setSuccess(
        `Quotation ${quotation.quotationNumber} PDF generated successfully.`
      );
    } catch (err) {
      console.error('PDF generation error:', err);

      setError(
        'Unable to generate quotation PDF. Please try again.'
      );
    } finally {
      setDownloading(false);
    }
  }

  // STATISTICS
  const statisticCards = [
    {
      title: 'Total Quotations',
      value: stats.total,
      icon: ClipboardList,
      color: 'text-sky-300',
      background: 'bg-sky-400/10',
    },
    {
      title: 'Draft',
      value: stats.draft,
      icon: FileText,
      color: 'text-slate-300',
      background: 'bg-[#17263D]',
    },
    {
      title: 'Sent',
      value: stats.sent,
      icon: Send,
      color: 'text-indigo-300',
      background: 'bg-indigo-400/10',
    },
    {
      title: 'Accepted',
      value: stats.accepted,
      icon: CheckCircle,
      color: 'text-emerald-300',
      background: 'bg-emerald-400/10',
    },
  ];

  return (
    <main className="min-h-screen bg-[#060B14]">

      {/* HEADER */}
      <header className="border-b border-white/10 bg-[#0D1727]">
        <div className="mx-auto flex max-w-[1500px] flex-col justify-between gap-4 px-5 py-5 sm:flex-row sm:items-center sm:px-8">

          <div>
            <Link
              href="/admin/dashboard"
              className="mb-3 inline-flex items-center gap-2 text-xs font-semibold text-slate-400 hover:text-sky-300"
            >
              <ArrowLeft size={15} />
              Back to Dashboard
            </Link>

            <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.24em] text-[#D7B46A]">
              PECE SIGN AND SEAL / FINANCIAL MANAGEMENT
            </p>
            <h1 className="text-2xl font-bold text-white">
              Quotation Management
            </h1>

            <p className="mt-1 text-sm text-slate-400">
              Prepare, review, and manage customer quotations.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={refreshData}
              disabled={refreshing}
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/10 bg-[#0D1727] px-4 py-3 text-sm font-semibold text-slate-200 hover:bg-white/5 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={refreshing ? 'animate-spin' : ''}
              />
              Refresh
            </button>

            <button
              type="button"
              onClick={() => {
                setError('');
                setSuccess('');
                resetForm();
                setShowCreate(true);
              }}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-sky-400 px-5 py-3 text-sm font-extrabold text-[#06101F] shadow-lg shadow-blue-950/30 transition hover:-translate-y-0.5 hover:from-blue-500 hover:to-sky-300"
            >
              <Plus size={17} />
              Create Quotation
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-7 px-5 py-8 sm:px-8">

        {/* NOTIFICATIONS */}
        {error && (
          <div className="rounded-lg border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-300">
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
                className="rounded-xl border border-white/10 bg-[#0D1727] p-5 shadow-sm"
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

        {/* SEARCH AND FILTER */}
        <section className="rounded-xl border border-white/10 bg-[#0D1727] p-5 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">

            <div>
              <h2 className="font-bold text-white">
                Quotation Records
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Search by quotation number, customer, or inquiry reference.
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative sm:w-80">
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
                  placeholder="Search quotations..."
                  className="w-full rounded-lg border border-white/10 bg-[#0A1424] py-3 pl-10 pr-4 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20"
                />
              </div>

              <select
                value={status}
                onChange={(event) => {
                  setStatus(event.target.value);
                  setPage(1);
                }}
                className="rounded-lg border border-white/10 bg-[#0D1727] px-4 py-3 text-sm text-slate-200 outline-none focus:border-sky-400 [&>option]:bg-[#0D1727] [&>option]:text-slate-100"
              >
                <option value="all">All Statuses</option>

                {statuses.map((item) => (
                  <option key={item} value={item}>
                    {item.charAt(0).toUpperCase() + item.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* QUOTATION TABLE */}
        <section className="overflow-hidden rounded-xl border border-white/10 bg-[#0D1727] shadow-sm">

          <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
            <div>
              <h2 className="font-bold text-white">
                All Quotations
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Latest quotations appear first.
              </p>
            </div>

            <span className="rounded-full bg-sky-400/10 px-3 py-1 text-xs font-semibold text-sky-300">
              {stats.total} records
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left">
              <thead className="bg-[#101D30]">
                <tr className="border-b border-white/10 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-4">
                    Quotation Number
                  </th>

                  <th className="px-5 py-4">
                    Customer
                  </th>

                  <th className="px-5 py-4">
                    Inquiry Reference
                  </th>

                  <th className="px-5 py-4">
                    Total Amount
                  </th>

                  <th className="px-5 py-4">
                    Status
                  </th>

                  <th className="px-5 py-4">
                    Date Created
                  </th>

                  <th className="px-5 py-4 text-right">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-white/10">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <LoaderCircle
                        size={28}
                        className="mx-auto animate-spin text-sky-300"
                      />

                      <p className="mt-3 text-sm text-slate-400">
                        Loading quotation records...
                      </p>
                    </td>
                  </tr>
                ) : quotations.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-16 text-center">
                      <FileText
                        size={35}
                        className="mx-auto text-slate-300"
                      />

                      <p className="mt-3 font-semibold text-slate-200">
                        No quotations found.
                      </p>

                      <p className="mt-1 text-xs text-slate-400">
                        Create a quotation from an existing customer inquiry.
                      </p>
                    </td>
                  </tr>
                ) : (
                  quotations.map((quotation) => (
                    <tr
                      key={quotation.id}
                      className="transition hover:bg-white/5"
                    >
                      <td className="px-5 py-4">
                        <span className="text-xs font-bold text-sky-300">
                          {quotation.quotationNumber}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <strong className="block text-sm text-slate-100">
                          {quotation.customer.fullName}
                        </strong>

                        <span className="mt-1 block text-xs text-slate-400">
                          {quotation.customer.email}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span className="text-xs font-medium text-slate-300">
                          {quotation.inquiryReferenceNumber}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <strong className="text-sm text-white">
                          {peso(quotation.totalAmount)}
                        </strong>
                      </td>

                      <td className="px-5 py-4">
                        <StatusBadge status={quotation.status} />
                      </td>

                      <td className="px-5 py-4 text-xs text-slate-400">
                        {formatDate(quotation.createdAt)}
                      </td>

                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelected(quotation);
                            setError('');
                            setSuccess('');
                          }}
                          className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-sky-400/40 hover:bg-sky-400/10 hover:text-sky-200"
                        >
                          <Eye size={15} />
                          View
                        </button>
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
              Page {page} of {Math.max(1, totalPages)}
            </p>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((current) => current - 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-40"
              >
                <ChevronLeft size={15} />
                Previous
              </button>

              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((current) => current + 1)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-3 py-2 text-xs font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-40"
              >
                Next
                <ChevronRight size={15} />
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* CREATE QUOTATION MODAL */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071327]/70 p-3 backdrop-blur-sm">
          <div className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-[#0D1727] shadow-2xl">

            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#0D1727] px-6 py-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300">
                  Quotation Management
                </p>

                <h2 className="mt-1 text-lg font-bold text-white">
                  Create New Quotation
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="grid h-9 w-9 place-items-center rounded-full text-slate-400 hover:bg-white/10"
                aria-label="Close"
              >
                <X size={20} />
              </button>
            </div>

            <form
              onSubmit={handleCreateQuotation}
              className="space-y-6 p-6"
            >

              {/* SELECT INQUIRY */}
              <div>
                <label className="mb-2 block text-xs font-bold text-slate-200">
                  Select Customer Inquiry *
                </label>

                <select
                  required
                  value={inquiryId}
                  onChange={(event) =>
                    setInquiryId(event.target.value)
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0D1727] px-4 py-3 text-sm text-slate-100 outline-none focus:border-sky-400 [&>option]:bg-[#0D1727] [&>option]:text-slate-100"
                >
                  <option value="">
                    Select an existing customer inquiry
                  </option>

                  {inquiries.map((inquiry) => (
                    <option key={inquiry.id} value={inquiry.id}>
                      {inquiry.referenceNumber} — {inquiry.fullName} — {inquiry.serviceRequired}
                    </option>
                  ))}
                </select>

                {inquiries.length === 0 && (
                  <p className="mt-2 text-xs text-amber-300">
                    No inquiries are available. A customer must submit an inquiry first.
                  </p>
                )}
              </div>

              {/* CUSTOMER PREVIEW */}
              {selectedInquiry && (
                <div className="rounded-xl border border-sky-400/20 bg-sky-400/10 p-5">
                  <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-sky-200">
                    Customer Information
                  </h3>

                  <div className="grid gap-4 text-sm sm:grid-cols-2">
                    <div>
                      <p className="text-[10px] text-slate-400">
                        Customer Name
                      </p>
                      <strong className="text-slate-100">
                        {selectedInquiry.fullName}
                      </strong>
                    </div>

                    <div>
                      <p className="text-[10px] text-slate-400">
                        Company
                      </p>
                      <strong className="text-slate-100">
                        {selectedInquiry.companyName || 'Not provided'}
                      </strong>
                    </div>

                    <div>
                      <p className="text-[10px] text-slate-400">
                        Email
                      </p>
                      <strong className="break-all text-slate-100">
                        {selectedInquiry.email}
                      </strong>
                    </div>

                    <div>
                      <p className="text-[10px] text-slate-400">
                        Contact Number
                      </p>
                      <strong className="text-slate-100">
                        {selectedInquiry.contactNumber}
                      </strong>
                    </div>

                    <div>
                      <p className="text-[10px] text-slate-400">
                        Project Location
                      </p>
                      <strong className="text-slate-100">
                        {selectedInquiry.projectLocation}
                      </strong>
                    </div>

                    <div>
                      <p className="text-[10px] text-slate-400">
                        Service Required
                      </p>
                      <strong className="text-slate-100">
                        {selectedInquiry.serviceRequired}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {/* QUOTATION ITEMS */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="font-bold text-white">
                      Quotation Items
                    </h3>

                    <p className="mt-1 text-xs text-slate-400">
                      Add the professional services and corresponding charges.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={addItem}
                    className="inline-flex items-center gap-2 rounded-lg border border-sky-400/25 px-3 py-2 text-xs font-semibold text-sky-300 hover:bg-sky-400/10"
                  >
                    <PlusCircle size={15} />
                    Add Item
                  </button>
                </div>

                <div className="space-y-3">
                  {items.map((item, index) => (
                    <div
                      key={index}
                      className="rounded-xl border border-white/10 p-4"
                    >
                      <div className="mb-3 flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-200">
                          Item {index + 1}
                        </span>

                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeItem(index)}
                            className="text-red-300 hover:text-red-300"
                            aria-label={`Remove item ${index + 1}`}
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                        <div className="md:col-span-6">
                          <label className="mb-1 block text-[10px] font-semibold text-slate-400">
                            Description *
                          </label>

                          <input
                            required
                            value={item.description}
                            onChange={(event) =>
                              updateItem(
                                index,
                                'description',
                                event.target.value
                              )
                            }
                            placeholder="Engineering service or item"
                            className="w-full rounded-lg border border-white/10 bg-[#0A1424] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/10"
                          />
                        </div>

                        <div className="md:col-span-2">
                          <label className="mb-1 block text-[10px] font-semibold text-slate-400">
                            Quantity
                          </label>

                          <input
                            required
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={item.quantity}
                            onChange={(event) =>
                              updateItem(
                                index,
                                'quantity',
                                Number(event.target.value)
                              )
                            }
                            className="w-full rounded-lg border border-white/10 bg-[#0A1424] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/10"
                          />
                        </div>

                        <div className="md:col-span-4">
                          <label className="mb-1 block text-[10px] font-semibold text-slate-400">
                            Unit Price (PHP)
                          </label>

                          <input
                            required
                            type="number"
                            min="0"
                            step="0.01"
                            value={item.unitPrice}
                            onChange={(event) =>
                              updateItem(
                                index,
                                'unitPrice',
                                Number(event.target.value)
                              )
                            }
                            className="w-full rounded-lg border border-white/10 bg-[#0A1424] px-3 py-2.5 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/10"
                          />
                        </div>
                      </div>

                      <div className="mt-3 text-right">
                        <span className="text-xs text-slate-400">
                          Item Total:{' '}
                        </span>

                        <strong className="text-sm text-white">
                          {peso(item.quantity * item.unitPrice)}
                        </strong>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* FINANCIAL SUMMARY */}
              <div className="rounded-xl bg-[#071327] p-5 text-white">
                <h3 className="mb-4 text-sm font-bold">
                  Quotation Summary
                </h3>

                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-300">
                      Subtotal
                    </span>

                    <strong>{peso(subtotal)}</strong>
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[10px] text-slate-300">
                        Discount (PHP)
                      </label>

                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={discountAmount}
                        onChange={(event) =>
                          setDiscountAmount(Number(event.target.value))
                        }
                        className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white outline-none focus:border-blue-300"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-[10px] text-slate-300">
                        Additional Charges (PHP)
                      </label>

                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={additionalCharges}
                        onChange={(event) =>
                          setAdditionalCharges(Number(event.target.value))
                        }
                        className="w-full rounded-lg border border-white/20 bg-white/10 px-3 py-2.5 text-sm text-white outline-none focus:border-blue-300"
                      />
                    </div>
                  </div>

                  <div className="border-t border-white/15 pt-4">
                    <div className="flex items-center justify-between">
                      <span className="font-bold">
                        Total Amount
                      </span>

                      <strong className="text-2xl font-bold text-blue-300">
                        {peso(totalAmount)}
                      </strong>
                    </div>
                  </div>

                  {discountAmount > subtotal && (
                    <p className="text-xs text-red-300">
                      Discount cannot exceed the subtotal.
                    </p>
                  )}
                </div>
              </div>

              {/* VALIDITY */}
              <div>
                <label className="mb-2 block text-xs font-bold text-slate-200">
                  Quotation Valid Until
                </label>

                <input
                  type="date"
                  value={validUntil}
                  onChange={(event) =>
                    setValidUntil(event.target.value)
                  }
                  min={todayDate || undefined}
                  className="w-full rounded-lg border border-white/10 bg-[#0A1424] px-4 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/10 sm:max-w-xs"
                />
              </div>

              {/* NOTES */}
              <div>
                <label className="mb-2 block text-xs font-bold text-slate-200">
                  Internal / Customer Notes
                </label>

                <textarea
                  rows={3}
                  value={notes}
                  onChange={(event) =>
                    setNotes(event.target.value)
                  }
                  maxLength={2000}
                  placeholder="Additional quotation notes..."
                  className="w-full rounded-lg border border-white/10 bg-[#0A1424] px-4 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/10"
                />
              </div>

              {/* TERMS */}
              <div>
                <label className="mb-2 block text-xs font-bold text-slate-200">
                  Terms and Conditions
                </label>

                <textarea
                  rows={4}
                  value={terms}
                  onChange={(event) =>
                    setTerms(event.target.value)
                  }
                  maxLength={4000}
                  className="w-full rounded-lg border border-white/10 bg-[#0A1424] px-4 py-3 text-sm leading-6 text-slate-100 outline-none placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-400/10"
                />
              </div>

              {/* FORM ERROR */}
              {error && (
                <div className="rounded-lg border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              {/* ACTIONS */}
              <div className="flex flex-col-reverse justify-end gap-3 border-t border-white/10 pt-5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setShowCreate(false)}
                  disabled={creating}
                  className="rounded-lg border border-white/10 px-5 py-3 text-sm font-semibold text-slate-300 hover:bg-white/5 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    creating ||
                    !selectedInquiry ||
                    discountAmount > subtotal
                  }
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-blue-600 to-sky-400 px-6 py-3 text-sm font-extrabold text-[#06101F] shadow-lg shadow-blue-950/30 transition hover:-translate-y-0.5 hover:from-blue-500 hover:to-sky-300 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {creating ? (
                    <>
                      <LoaderCircle
                        size={17}
                        className="animate-spin"
                      />
                      Saving Quotation...
                    </>
                  ) : (
                    <>
                      <Plus size={17} />
                      Save as Draft
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* QUOTATION DETAILS MODAL */}
      {selected && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#071327]/70 p-3 backdrop-blur-sm"
          onClick={() => setSelected(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="quotation-detail-title"
            className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-[#0D1727] shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >

            {/* MODAL HEADER */}
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b border-white/10 bg-[#0D1727] px-6 py-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300">
                  Quotation Details
                </p>

                <h2
                  id="quotation-detail-title"
                  className="mt-1 text-lg font-bold text-white"
                >
                  {selected.quotationNumber}
                </h2>
              </div>

              <div className="flex items-center gap-2">

                {/* DOWNLOAD PDF BUTTON */}
                <button
                  type="button"
                  onClick={() => handleDownloadPdf(selected)}
                  disabled={downloading}
                  className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-400 px-3 py-2.5 text-xs font-semibold text-white transition hover:from-blue-500 hover:to-sky-300 disabled:opacity-50 sm:px-4"
                >
                  {downloading ? (
                    <LoaderCircle
                      size={15}
                      className="animate-spin"
                    />
                  ) : (
                    <Download size={15} />
                  )}

                  <span className="hidden sm:inline">
                    {downloading
                      ? 'Generating...'
                      : 'Download PDF'}
                  </span>

                  <span className="sm:hidden">
                    PDF
                  </span>
                </button>

                {/* CLOSE BUTTON */}
                <button
                  type="button"
                  onClick={() => setSelected(null)}
                  className="grid h-9 w-9 flex-shrink-0 place-items-center rounded-full text-slate-400 hover:bg-white/10"
                  aria-label="Close quotation details"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="space-y-6 p-6">

              {/* CUSTOMER INFORMATION */}
              <div className="rounded-xl bg-[#071327] p-5 text-white">
                <div className="flex flex-col justify-between gap-3 sm:flex-row">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-wider text-blue-200">
                      Customer
                    </p>

                    <h3 className="mt-2 font-bold">
                      {selected.customer.fullName}
                    </h3>

                    <p className="mt-1 text-xs text-slate-300">
                      {selected.customer.companyName ||
                        'Individual Customer'}
                    </p>

                    <p className="mt-1 text-xs text-slate-300">
                      {selected.customer.email}
                    </p>

                    <p className="mt-1 text-xs text-slate-300">
                      {selected.customer.contactNumber}
                    </p>
                  </div>

                  <div className="sm:text-right">
                    <p className="text-[10px] text-slate-400">
                      Inquiry Reference
                    </p>

                    <strong className="mt-1 block text-sm">
                      {selected.inquiryReferenceNumber}
                    </strong>

                    <div className="mt-3">
                      <StatusBadge status={selected.status} />
                    </div>
                  </div>
                </div>
              </div>

              {/* PROJECT LOCATION */}
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Project Location
                </p>

                <p className="mt-1 text-sm font-medium text-slate-100">
                  {selected.customer.projectLocation}
                </p>
              </div>

              {/* QUOTATION BREAKDOWN */}
              <div>
                <h3 className="mb-3 font-bold text-white">
                  Quotation Breakdown
                </h3>

                <div className="overflow-x-auto rounded-xl border border-white/10">
                  <table className="w-full min-w-[500px] text-left">
                    <thead className="bg-[#101D30]">
                      <tr className="text-[10px] font-bold uppercase text-slate-400">
                        <th className="px-4 py-3">
                          Description
                        </th>

                        <th className="px-4 py-3 text-right">
                          Qty
                        </th>

                        <th className="px-4 py-3 text-right">
                          Price
                        </th>

                        <th className="px-4 py-3 text-right">
                          Amount
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-white/10">
                      {selected.items.map((item, index) => (
                        <tr key={index}>
                          <td className="px-4 py-3 text-sm text-slate-200">
                            {item.description}
                          </td>

                          <td className="px-4 py-3 text-right text-sm text-slate-300">
                            {item.quantity}
                          </td>

                          <td className="px-4 py-3 text-right text-sm text-slate-300">
                            {peso(item.unitPrice)}
                          </td>

                          <td className="px-4 py-3 text-right text-sm font-semibold text-slate-100">
                            {peso(item.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* FINANCIAL SUMMARY */}
              <div className="ml-auto w-full space-y-3 rounded-xl bg-[#101D30] p-5 sm:max-w-sm">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">
                    Subtotal
                  </span>

                  <strong>
                    {peso(selected.subtotal)}
                  </strong>
                </div>

                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">
                    Discount
                  </span>

                  <strong className="text-emerald-300">
                    -{peso(selected.discountAmount)}
                  </strong>
                </div>

                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">
                    Additional Charges
                  </span>

                  <strong>
                    {peso(selected.additionalCharges)}
                  </strong>
                </div>

                <div className="border-t border-white/10 pt-3">
                  <div className="flex items-center justify-between">
                    <strong className="text-sm">
                      Total Amount
                    </strong>

                    <strong className="text-xl text-sky-300">
                      {peso(selected.totalAmount)}
                    </strong>
                  </div>
                </div>
              </div>

              {/* NOTES */}
              {selected.notes && (
                <div>
                  <h3 className="mb-2 text-sm font-bold text-white">
                    Notes
                  </h3>

                  <p className="whitespace-pre-wrap rounded-lg bg-[#101D30] p-4 text-sm leading-6 text-slate-300">
                    {selected.notes}
                  </p>
                </div>
              )}

              {/* TERMS */}
              {selected.termsAndConditions && (
                <div>
                  <h3 className="mb-2 text-sm font-bold text-white">
                    Terms and Conditions
                  </h3>

                  <p className="whitespace-pre-wrap rounded-lg bg-[#101D30] p-4 text-xs leading-6 text-slate-300">
                    {selected.termsAndConditions}
                  </p>
                </div>
              )}

              {/* VALIDITY */}
              <div className="flex items-center gap-2 text-xs text-slate-400">
                <Clock size={15} />
                Valid Until: {selected.validUntil || 'Not specified'}
              </div>

              {/* QUOTATION STATUS */}
              <div className="border-t border-white/10 pt-5">
                <h3 className="mb-3 text-sm font-bold text-white">
                  Manage Quotation Status
                </h3>

                <select
                  value={selected.status}
                  disabled={updating}
                  onChange={(event) =>
                    handleStatusUpdate(
                      event.target.value as QuotationStatus
                    )
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#0D1727] px-4 py-3 text-sm text-slate-200 outline-none focus:border-sky-400 sm:max-w-xs disabled:opacity-50 [&>option]:bg-[#0D1727] [&>option]:text-slate-100"
                >
                  {statuses.map((item) => (
                    <option key={item} value={item}>
                      {item.charAt(0).toUpperCase() + item.slice(1)}
                    </option>
                  ))}
                </select>

                {updating && (
                  <p className="mt-2 flex items-center gap-2 text-xs text-sky-300">
                    <LoaderCircle
                      size={14}
                      className="animate-spin"
                    />
                    Updating quotation...
                  </p>
                )}

                <p className="mt-2 text-[10px] text-slate-400">
                  Changing the status saves it to MongoDB.
                  It does not send an email yet.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
