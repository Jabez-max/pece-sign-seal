
'use client';

import {
  useState,
  useEffect,
  useCallback,
  type FormEvent,
} from 'react';

import {
  CreditCard,
  Wallet,
  TrendingUp,
  AlertTriangle,
  Search,
  RefreshCw,
  Eye,
  Receipt,
  CalendarDays,
  FileText,
  Upload,
  ExternalLink,
  Clock,
  CheckCircle2,
  XCircle,
  LoaderCircle,
  Banknote,
  History,
  User,
  Building2,
  MapPin,
  X,
  Plus,
} from 'lucide-react';

import DownloadInvoiceButton from '@/components/admin/DownloadInvoiceButton';
import PaymentReportsPanel from '@/components/admin/PaymentReportsPanel';

// =====================================================
// TYPES
// =====================================================

type PaymentStatus =
  | 'Pending'
  | 'Awaiting Payment'
  | 'Partially Paid'
  | 'Fully Paid'
  | 'Overdue'
  | 'Cancelled';

type PaymentProof = {
  _id?: string;
  id?: string;
  originalFilename: string;
  format: string;
  bytes: number;
  uploadedAt: string;
};

type Payment = {
  id: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  referenceNumber: string;
  notes: string;
  proofs: PaymentProof[];
  createdAt?: string;
};

type TransactionHistory = {
  id: string;
  eventType: string;
  description: string;
  previousStatus?: string;
  newStatus?: string;
  amount?: number | null;
  occurredAt: string;
};

type PaymentTransaction = {
  id: string;
  transactionNumber: string;
  quotationNumber: string;
  inquiryReferenceNumber: string;

  customer: {
    fullName: string;
    companyName?: string;
    email: string;
    contactNumber: string;
    projectLocation: string;
  };

  invoiceNumber: string | null;
  invoiceIssuedAt: string | null;
  dueDate: string | null;

  totalAmount: number;
  paidAmount: number;
  outstandingBalance: number;

  currency: string;
  status: PaymentStatus;

  payments: Payment[];
  transactionHistory: TransactionHistory[];

  createdAt: string;
  updatedAt: string;
};

type PaymentStatistics = {
  totalTransactions: number;
  totalInvoiced: number;
  totalCollected: number;
  outstandingBalance: number;
  overdueTransactions: number;
};

const EMPTY_STATS: PaymentStatistics = {
  totalTransactions: 0,
  totalInvoiced: 0,
  totalCollected: 0,
  outstandingBalance: 0,
  overdueTransactions: 0,
};

// =====================================================
// HELPERS
// =====================================================

function money(amount: number, currency = 'PHP') {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency,
  }).format(amount || 0);
}

function dateText(value: string | null | undefined) {
  if (!value) return 'Not set';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'Invalid date';

  return new Intl.DateTimeFormat('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(date);
}

function displayStatus(
  transaction: PaymentTransaction
): PaymentStatus {
  if (
    transaction.status === 'Cancelled' ||
    transaction.status === 'Fully Paid'
  ) {
    return transaction.status;
  }

  const dueDate = transaction.dueDate
    ? new Date(transaction.dueDate).getTime()
    : null;

  if (
    transaction.invoiceIssuedAt &&
    dueDate !== null &&
    dueDate < Date.now() &&
    transaction.outstandingBalance > 0.005
  ) {
    return 'Overdue';
  }

  return transaction.status;
}

function statusStyle(status: PaymentStatus) {
  switch (status) {
    case 'Fully Paid':
      return 'bg-emerald-500/15 text-emerald-300';

    case 'Partially Paid':
      return 'bg-blue-500/15 text-blue-300';

    case 'Awaiting Payment':
      return 'bg-amber-400/15 text-amber-300';

    case 'Overdue':
      return 'bg-red-500/15 text-red-300';

    case 'Cancelled':
      return 'bg-slate-600/30 text-slate-300';

    default:
      return 'bg-[#172943] text-slate-300';
  }
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function PaymentManagementPage() {
  const [transactions, setTransactions] = useState<
    PaymentTransaction[]
  >([]);

  const [stats, setStats] = useState<PaymentStatistics>(
    EMPTY_STATS
  );

  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  const [search, setSearch] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  const [selectedId, setSelectedId] = useState('');

  const [dueDate, setDueDate] = useState('');

  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentDate, setPaymentDate] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('gcash');
  const [paymentReference, setPaymentReference] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');

  const [proofFiles, setProofFiles] = useState<
    Record<string, File | null>
  >({});

  // ===================================================
  // LOAD TRANSACTIONS
  // ===================================================

  const loadTransactions = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const params = new URLSearchParams({
        page: '1',
        limit: '50',
        status: 'all',
      });

      if (appliedSearch.trim()) {
        params.set('search', appliedSearch.trim());
      }

      const response = await fetch(
        `/api/admin/payment-transactions?${params.toString()}`,
        {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || 'Unable to load transactions.'
        );
      }

      setTransactions(result.transactions || []);
      setStats({
        ...EMPTY_STATS,
        ...(result.stats || {}),
      });

    } catch (err) {
      console.error('Payment dashboard error:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load payment records.'
      );
    } finally {
      setLoading(false);
    }
  }, [appliedSearch]);

  useEffect(() => {
    void loadTransactions();
  }, [loadTransactions]);

  // ===================================================
  // SELECTED TRANSACTION
  // ===================================================

  const selectedTransaction =
    transactions.find((item) => item.id === selectedId) || null;

  const visibleTransactions = transactions.filter((item) => {
    if (statusFilter === 'all') return true;
    return displayStatus(item) === statusFilter;
  });

  // ===================================================
  // GENERIC TRANSACTION ACTION
  // ===================================================

  async function submitAction(
    payload: Record<string, unknown>
  ): Promise<boolean> {
    try {
      setActionLoading(true);
      setError('');
      setMessage('');

      const response = await fetch(
        '/api/admin/payment-transactions',
        {
          method: 'PATCH',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || 'Unable to process transaction.'
        );
      }

      setMessage(result.message || 'Transaction updated successfully.');

      await loadTransactions();

      return true;

    } catch (err) {
      console.error('Payment action error:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'Unable to process payment transaction.'
      );

      return false;

    } finally {
      setActionLoading(false);
    }
  }

  // ===================================================
  // ISSUE INVOICE
  // ===================================================

  async function handleIssueInvoice(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!selectedTransaction || !dueDate) return;

    const confirmed = window.confirm(
      'Are you sure you want to issue an invoice for this transaction?'
    );

    if (!confirmed) return;

    const success = await submitAction({
      action: 'issue_invoice',
      transactionId: selectedTransaction.id,
      dueDate,
    });

    if (success) {
      setDueDate('');
    }
  }

  // ===================================================
  // RECORD PAYMENT
  // ===================================================

  async function handleRecordPayment(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!selectedTransaction) return;

    const amount = Number(paymentAmount);

    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      amount > selectedTransaction.outstandingBalance + 0.005
    ) {
      setError('Please enter a valid payment amount within the outstanding balance.');
      return;
    }

    const success = await submitAction({
      action: 'record_payment',
      transactionId: selectedTransaction.id,
      amount,
      paymentDate: paymentDate || undefined,
      paymentMethod,
      referenceNumber: paymentReference,
      notes: paymentNotes,
    });

    if (success) {
      setPaymentAmount('');
      setPaymentDate('');
      setPaymentReference('');
      setPaymentNotes('');
    }
  }

  // ===================================================
  // CANCEL TRANSACTION
  // ===================================================

  async function handleCancelTransaction() {
    if (!selectedTransaction) return;

    const confirmed = window.confirm(
      'Are you sure you want to cancel this transaction?'
    );

    if (!confirmed) return;

    const reason =
      window.prompt('Enter cancellation reason (optional):') ?? '';

    await submitAction({
      action: 'cancel_transaction',
      transactionId: selectedTransaction.id,
      reason,
    });
  }

  // ===================================================
  // UPLOAD PAYMENT PROOF
  // ===================================================

  async function handleProofUpload(
    payment: Payment
  ) {
    if (!selectedTransaction) return;

    const file = proofFiles[payment.id];

    if (!file) {
      setError('Please select a payment proof file first.');
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError('File size must not exceed 10 MB.');
      return;
    }

    try {
      setActionLoading(true);
      setError('');
      setMessage('');

      const formData = new FormData();

      formData.append('transactionId', selectedTransaction.id);
      formData.append('paymentId', payment.id);
      formData.append('file', file);

      const response = await fetch(
        '/api/admin/payment-transactions/proof',
        {
          method: 'POST',
          credentials: 'include',
          body: formData,
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || 'Unable to upload payment proof.'
        );
      }

      setMessage('Payment proof uploaded successfully.');

      setProofFiles((previous) => ({
        ...previous,
        [payment.id]: null,
      }));

      await loadTransactions();

    } catch (err) {
      console.error('Payment proof upload error:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'Unable to upload payment proof.'
      );

    } finally {
      setActionLoading(false);
    }
  }

  // ===================================================
  // VIEW / DOWNLOAD PRIVATE PAYMENT PROOF
  // ===================================================

  async function handleViewProof(
    payment: Payment,
    proof: PaymentProof,
    download = false
  ) {
    if (!selectedTransaction) return;

    const proofId = proof._id || proof.id;

    if (!proofId) {
      setError('Invalid payment proof reference.');
      return;
    }

    try {
      setError('');

      const params = new URLSearchParams({
        transactionId: selectedTransaction.id,
        paymentId: payment.id,
        proofId,
      });

      if (download) {
        params.set('download', 'true');
      }

      const response = await fetch(
        `/api/admin/payment-transactions/proof/view?${params.toString()}`,
        {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success || !result.url) {
        throw new Error(
          result.error || 'Unable to access payment proof.'
        );
      }

      const link = document.createElement('a');
      link.href = result.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';

      if (download) {
        link.download = result.filename || 'payment-proof';
      }

      document.body.appendChild(link);
      link.click();
      link.remove();

    } catch (err) {
      console.error('Payment proof viewing error:', err);

      setError(
        err instanceof Error
          ? err.message
          : 'Unable to access payment proof.'
      );
    }
  }

  // ===================================================
  // SEARCH
  // ===================================================

  function handleSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setAppliedSearch(search.trim());
  }

  // ===================================================
  // UI
  // ===================================================

  return (
    <main className="pece-payment-theme min-h-screen bg-[#070d18] p-4 text-slate-100 sm:p-6 lg:p-8">

      <div className="mx-auto max-w-7xl space-y-6">

        {/* HEADER */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="mb-1 text-xs font-bold uppercase tracking-[2px] text-[#d5b56e]">
              Financial Management
            </p>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Payment & Transactions
            </h1>

            <p className="mt-2 text-sm text-slate-400">
              Manage customer invoices, payment records, and outstanding balances.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadTransactions()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl border border-blue-400/30 bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:from-blue-500 hover:to-sky-400 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>
        </div>

        {/* ALERT MESSAGES */}
        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-red-400/25 bg-red-500/10 p-4 text-sm text-red-300">
            <AlertTriangle size={19} className="mt-0.5 shrink-0" />
            <span>{error}</span>

            <button
              type="button"
              onClick={() => setError('')}
              className="ml-auto"
              aria-label="Dismiss error"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {message && (
          <div className="flex items-start gap-3 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            <CheckCircle2 size={19} className="mt-0.5 shrink-0" />
            <span>{message}</span>

            <button
              type="button"
              onClick={() => setMessage('')}
              className="ml-auto"
              aria-label="Dismiss success message"
            >
              <X size={17} />
            </button>
          </div>
        )}

        {/* STATISTICS */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

          <StatCard
            title="Total Transactions"
            value={String(stats.totalTransactions)}
            icon={<Receipt size={21} />}
            description="Active financial records"
            color="blue"
          />

          <StatCard
            title="Total Collected"
            value={money(stats.totalCollected)}
            icon={<Wallet size={21} />}
            description="Payments recorded"
            color="green"
          />

          <StatCard
            title="Outstanding Balance"
            value={money(stats.outstandingBalance)}
            icon={<TrendingUp size={21} />}
            description="Remaining customer balances"
            color="amber"
          />

          <StatCard
            title="Overdue Payments"
            value={String(stats.overdueTransactions)}
            icon={<AlertTriangle size={21} />}
            description="Transactions past their due date"
            color="red"
          />

        </div>

        {/* DOWNLOADABLE PAYMENT REPORTS */}
        <div className="rounded-2xl border border-[#263a54] bg-[#0d1b2e] p-1 shadow-[0_18px_55px_rgba(0,0,0,0.22)]">
          <PaymentReportsPanel />
        </div>

        {/* TABLE CONTAINER */}
        <section className="overflow-hidden rounded-2xl border border-[#263a54] bg-[#0d1b2e] shadow-[0_18px_55px_rgba(0,0,0,0.22)]">

          <div className="border-b border-[#1d3048] p-5">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">

              <div>
                <h2 className="text-lg font-bold text-slate-50">
                  Customer Transactions
                </h2>

                <p className="mt-1 text-xs text-slate-400">
                  Review invoices, payments, and transaction details.
                  Showing up to 50 records.
                </p>
              </div>

              {/* SEARCH AND FILTER */}
              <div className="flex flex-col gap-2 sm:flex-row">

                <form
                  onSubmit={handleSearch}
                  className="flex"
                >
                  <div className="flex min-w-0 items-center rounded-xl border border-[#344b68] bg-[#091525] px-3">
                    <Search size={16} className="shrink-0 text-slate-400" />

                    <input
                      type="search"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder="Search transaction..."
                      className="w-full min-w-0 bg-transparent px-2 py-3 text-sm text-slate-100 outline-none placeholder:text-slate-500 sm:w-52"
                    />
                  </div>

                  <button
                    type="submit"
                    className="ml-2 rounded-xl bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-3 text-xs font-bold text-white shadow-md shadow-blue-950/30 transition hover:from-blue-500 hover:to-sky-400"
                  >
                    Search
                  </button>
                </form>

                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-xl border border-[#263a54] bg-[#0d1b2e] px-3 py-3 text-xs font-semibold text-slate-200 outline-none focus:border-blue-400"
                >
                  <option value="all">All Statuses</option>
                  <option value="Pending">Pending</option>
                  <option value="Awaiting Payment">Awaiting Payment</option>
                  <option value="Partially Paid">Partially Paid</option>
                  <option value="Fully Paid">Fully Paid</option>
                  <option value="Overdue">Overdue</option>
                  <option value="Cancelled">Cancelled</option>
                </select>

              </div>
            </div>
          </div>

          {/* TABLE */}
          <div className="overflow-x-auto">

            {loading ? (
              <div className="flex min-h-64 items-center justify-center gap-3 text-sm text-slate-400">
                <LoaderCircle size={22} className="animate-spin text-blue-300" />
                Loading payment transactions...
              </div>
            ) : visibleTransactions.length === 0 ? (
              <div className="flex min-h-64 flex-col items-center justify-center px-4 text-center">
                <Receipt size={42} className="mb-3 text-slate-300" />

                <h3 className="font-bold text-slate-200">
                  No payment transactions found
                </h3>

                <p className="mt-2 text-sm text-slate-400">
                  Accepted quotations will appear here when their payment transactions are created.
                </p>
              </div>
            ) : (
              <table className="w-full min-w-[950px] text-left">
                <thead className="bg-[#14243a] text-[10px] uppercase tracking-wider text-slate-300">
                  <tr>
                    <th className="px-5 py-4">Transaction</th>
                    <th className="px-5 py-4">Customer</th>
                    <th className="px-5 py-4">Invoice</th>
                    <th className="px-5 py-4 text-right">Total</th>
                    <th className="px-5 py-4 text-right">Paid</th>
                    <th className="px-5 py-4 text-right">Balance</th>
                    <th className="px-5 py-4">Status</th>
                    <th className="px-5 py-4 text-center">Action</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#1d3048]">

                  {visibleTransactions.map((transaction) => {
                    const status = displayStatus(transaction);

                    return (
                      <tr
                        key={transaction.id}
                        className={`transition hover:bg-blue-400/10 ${
                          selectedId === transaction.id
                            ? 'bg-blue-500/15'
                            : ''
                        }`}
                      >
                        <td className="px-5 py-4">
                          <p className="text-xs font-bold text-slate-100">
                            {transaction.transactionNumber}
                          </p>

                          <p className="mt-1 text-[10px] text-slate-400">
                            {transaction.quotationNumber}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <p className="text-xs font-semibold text-slate-100">
                            {transaction.customer.fullName}
                          </p>

                          <p className="mt-1 text-[10px] text-slate-400">
                            {transaction.customer.email}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <p className="text-xs font-semibold text-slate-200">
                            {transaction.invoiceNumber || 'Not issued'}
                          </p>

                          <p className="mt-1 text-[10px] text-slate-400">
                            Due: {dateText(transaction.dueDate)}
                          </p>
                        </td>

                        <td className="px-5 py-4 text-right text-xs font-semibold text-slate-100">
                          {money(transaction.totalAmount, transaction.currency)}
                        </td>

                        <td className="px-5 py-4 text-right text-xs font-semibold text-emerald-300">
                          {money(transaction.paidAmount, transaction.currency)}
                        </td>

                        <td className="px-5 py-4 text-right text-xs font-bold text-slate-100">
                          {money(transaction.outstandingBalance, transaction.currency)}
                        </td>

                        <td className="px-5 py-4">
                          <span className={`inline-flex rounded-full px-3 py-1 text-[10px] font-bold ${statusStyle(status)}`}>
                            {status}
                          </span>
                        </td>

                        <td className="px-5 py-4 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedId(transaction.id);
                              setMessage('');
                              setError('');
                            }}
                            className="inline-flex items-center gap-2 rounded-lg border border-blue-400/25 bg-blue-500/10 px-3 py-2 text-xs font-bold text-blue-200 transition hover:bg-blue-600 hover:text-white"
                          >
                            <Eye size={14} />
                            View
                          </button>
                        </td>
                      </tr>
                    );
                  })}

                </tbody>
              </table>
            )}
          </div>
        </section>

        {/* TRANSACTION DETAILS */}
        {selectedTransaction && (
          <section className="space-y-5 rounded-2xl border border-[#263a54] bg-[#0d1b2e] p-5 shadow-[0_18px_55px_rgba(0,0,0,0.22)] sm:p-6">

            <div className="flex flex-col justify-between gap-3 border-b border-[#1d3048] pb-5 sm:flex-row sm:items-start">

              <div>
                <p className="text-[10px] font-bold uppercase tracking-[2px] text-[#d5b56e]">
                  Transaction Details
                </p>

                <h2 className="mt-2 text-xl font-bold text-white">
                  {selectedTransaction.transactionNumber}
                </h2>

                <p className="mt-1 text-xs text-slate-400">
                  Quotation: {selectedTransaction.quotationNumber}
                </p>
              </div>

              <div className="flex items-center gap-3">
                <span className={`rounded-full px-3 py-2 text-xs font-bold ${statusStyle(displayStatus(selectedTransaction))}`}>
                  {displayStatus(selectedTransaction)}
                </span>

                <button
                  type="button"
                  onClick={() => setSelectedId('')}
                  className="rounded-lg border border-[#263a54] p-2 text-slate-400 hover:bg-white/5"
                  aria-label="Close transaction details"
                >
                  <X size={17} />
                </button>
              </div>
            </div>

            {/* CUSTOMER DETAILS */}
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">

              <div className="rounded-xl bg-[#101f33] p-4">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-100">
                  <User size={17} className="text-blue-300" />
                  Customer Information
                </h3>

                <div className="space-y-3 text-xs">
                  <DetailRow
                    label="Full Name"
                    value={selectedTransaction.customer.fullName}
                  />

                  <DetailRow
                    label="Company"
                    value={selectedTransaction.customer.companyName || 'N/A'}
                    icon={<Building2 size={13} />}
                  />

                  <DetailRow
                    label="Email"
                    value={selectedTransaction.customer.email}
                  />

                  <DetailRow
                    label="Contact Number"
                    value={selectedTransaction.customer.contactNumber}
                  />

                  <DetailRow
                    label="Project Location"
                    value={selectedTransaction.customer.projectLocation}
                    icon={<MapPin size={13} />}
                  />
                </div>
              </div>

              <div className="rounded-xl bg-[#101f33] p-4">
                <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-100">
                  <Receipt size={17} className="text-blue-300" />
                  Invoice Information
                </h3>

                <div className="space-y-3 text-xs">
                  <DetailRow
                    label="Invoice Number"
                    value={selectedTransaction.invoiceNumber || 'Not issued'}
                  />

                  <DetailRow
                    label="Invoice Date"
                    value={dateText(selectedTransaction.invoiceIssuedAt)}
                  />

                  <DetailRow
                    label="Due Date"
                    value={dateText(selectedTransaction.dueDate)}
                  />

                  <DetailRow
                    label="Quotation Reference"
                    value={selectedTransaction.quotationNumber}
                  />

                  <DetailRow
                    label="Inquiry Reference"
                    value={selectedTransaction.inquiryReferenceNumber}
                  />
                </div>

                {selectedTransaction.invoiceNumber && (
                  <div className="mt-5 border-t border-[#263a54] pt-4">
                    <DownloadInvoiceButton
                      transactionId={selectedTransaction.id}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* FINANCIAL SUMMARY */}
            <div className="rounded-xl border border-[#263a54] bg-[#0a1728] p-4">
              <h3 className="mb-4 text-sm font-bold text-slate-100">
                Financial Summary
              </h3>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <p className="text-xs text-slate-400">Total Amount</p>
                  <p className="mt-1 text-lg font-bold text-slate-50">
                    {money(selectedTransaction.totalAmount, selectedTransaction.currency)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400">Total Paid</p>
                  <p className="mt-1 text-lg font-bold text-emerald-300">
                    {money(selectedTransaction.paidAmount, selectedTransaction.currency)}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-slate-400">Outstanding Balance</p>
                  <p className="mt-1 text-lg font-bold text-amber-300">
                    {money(selectedTransaction.outstandingBalance, selectedTransaction.currency)}
                  </p>
                </div>
              </div>
            </div>

            {/* ISSUE INVOICE */}
            {!selectedTransaction.invoiceNumber &&
              displayStatus(selectedTransaction) !== 'Cancelled' && (
                <form
                  onSubmit={handleIssueInvoice}
                  className="rounded-xl border border-blue-400/25 bg-blue-500/10 p-5 shadow-inner shadow-blue-950/10"
                >
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100">
                    <FileText size={18} className="text-blue-300" />
                    Issue Invoice
                  </h3>

                  <p className="mt-1 text-xs text-slate-400">
                    Generate an invoice number and specify the payment due date.
                  </p>

                  <div className="mt-4 flex flex-col gap-3 sm:flex-row">
                    <input
                      type="date"
                      required
                      min={new Date().toISOString().slice(0, 10)}
                      value={dueDate}
                      onChange={(e) => setDueDate(e.target.value)}
                      className="rounded-lg border border-[#263a54] bg-[#0d1b2e] px-3 py-3 text-sm outline-none focus:border-blue-400"
                    />

                    <button
                      type="submit"
                      disabled={actionLoading || !dueDate}
                      className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-5 py-3 text-xs font-bold text-white shadow-md shadow-blue-950/30 transition hover:from-blue-500 hover:to-sky-400 disabled:opacity-50"
                    >
                      {actionLoading ? (
                        <LoaderCircle size={15} className="animate-spin" />
                      ) : (
                        <Plus size={15} />
                      )}
                      Issue Invoice
                    </button>
                  </div>
                </form>
              )}

            {/* RECORD PAYMENT */}
            {selectedTransaction.invoiceNumber &&
              selectedTransaction.outstandingBalance > 0.005 &&
              displayStatus(selectedTransaction) !== 'Cancelled' && (
                <form
                  onSubmit={handleRecordPayment}
                  className="rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-5 shadow-inner shadow-emerald-950/10"
                >
                  <h3 className="flex items-center gap-2 text-sm font-bold text-slate-100">
                    <Banknote size={18} className="text-emerald-300" />
                    Record Customer Payment
                  </h3>

                  <p className="mt-1 text-xs text-slate-400">
                    Outstanding balance:{' '}
                    <strong className="text-emerald-300">
                      {money(selectedTransaction.outstandingBalance, selectedTransaction.currency)}
                    </strong>
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Payment Amount
                      </label>

                      <input
                        type="number"
                        required
                        min="0.01"
                        step="0.01"
                        max={selectedTransaction.outstandingBalance}
                        value={paymentAmount}
                        onChange={(e) => setPaymentAmount(e.target.value)}
                        placeholder="Enter payment amount"
                        className="w-full rounded-lg border border-[#263a54] bg-[#0d1b2e] px-3 py-3 text-sm outline-none focus:border-emerald-400"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Payment Date
                      </label>

                      <input
                        type="date"
                        value={paymentDate}
                        onChange={(e) => setPaymentDate(e.target.value)}
                        className="w-full rounded-lg border border-[#263a54] bg-[#0d1b2e] px-3 py-3 text-sm outline-none focus:border-emerald-400"
                      />
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Payment Method
                      </label>

                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value)}
                        className="w-full rounded-lg border border-[#263a54] bg-[#0d1b2e] px-3 py-3 text-sm outline-none focus:border-emerald-400"
                      >
                        <option value="gcash">GCash</option>
                        <option value="maya">Maya</option>
                        <option value="bank_transfer">Bank Transfer</option>
                        <option value="cash">Cash</option>
                        <option value="check">Check</option>
                        <option value="other">Other</option>
                      </select>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Reference Number
                      </label>

                      <input
                        type="text"
                        maxLength={150}
                        value={paymentReference}
                        onChange={(e) => setPaymentReference(e.target.value)}
                        placeholder="Payment reference"
                        className="w-full rounded-lg border border-[#263a54] bg-[#0d1b2e] px-3 py-3 text-sm outline-none focus:border-emerald-400"
                      />
                    </div>

                    <div className="md:col-span-2">
                      <label className="mb-1 block text-xs font-semibold text-slate-300">
                        Notes
                      </label>

                      <textarea
                        maxLength={1000}
                        rows={2}
                        value={paymentNotes}
                        onChange={(e) => setPaymentNotes(e.target.value)}
                        placeholder="Optional payment notes..."
                        className="w-full rounded-lg border border-[#263a54] bg-[#0d1b2e] px-3 py-3 text-sm outline-none focus:border-emerald-400"
                      />
                    </div>

                  </div>

                  <button
                    type="submit"
                    disabled={actionLoading || !paymentAmount}
                    className="mt-4 inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-emerald-600 to-teal-500 px-5 py-3 text-xs font-bold text-white shadow-md shadow-emerald-950/30 transition hover:from-emerald-500 hover:to-teal-400 disabled:opacity-50"
                  >
                    {actionLoading ? (
                      <LoaderCircle size={15} className="animate-spin" />
                    ) : (
                      <Plus size={15} />
                    )}
                    Record Payment
                  </button>
                </form>
              )}

            {/* PAYMENT HISTORY */}
            <div className="rounded-xl border border-[#263a54] bg-[#0a1728] p-5">

              <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-100">
                <History size={18} className="text-blue-300" />
                Payment History
              </h3>

              {selectedTransaction.payments.length === 0 ? (
                <p className="rounded-lg bg-[#101f33] p-5 text-center text-xs text-slate-400">
                  No payment records yet.
                </p>
              ) : (
                <div className="space-y-5">
                  {selectedTransaction.payments.map((payment) => (
                    <div
                      key={payment.id}
                      className="rounded-xl border border-[#263a54] bg-[#101f33] p-4"
                    >
                      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">

                        <div>
                          <p className="text-lg font-bold text-emerald-300">
                            {money(payment.amount, selectedTransaction.currency)}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            {payment.paymentMethod.replaceAll('_', ' ').toUpperCase()}
                          </p>
                        </div>

                        <div className="text-xs text-slate-400 sm:text-right">
                          <p className="flex items-center gap-1 sm:justify-end">
                            <CalendarDays size={13} />
                            {dateText(payment.paymentDate)}
                          </p>

                          <p className="mt-1">
                            Reference: {payment.referenceNumber || 'N/A'}
                          </p>
                        </div>
                      </div>

                      {payment.notes && (
                        <p className="mt-3 text-xs text-slate-300">
                          Notes: {payment.notes}
                        </p>
                      )}

                      {/* PAYMENT PROOFS */}
                      <div className="mt-4 border-t border-[#263a54] pt-4">

                        <p className="mb-3 text-xs font-bold text-slate-200">
                          Proof of Payment ({payment.proofs.length})
                        </p>

                        {payment.proofs.length > 0 ? (
                          <div className="mb-4 space-y-2">
                            {payment.proofs.map((proof, index) => (
                              <div
                                key={proof._id || proof.id || index}
                                className="flex flex-col justify-between gap-2 rounded-lg border border-[#263a54] bg-[#0d1b2e] p-3 sm:flex-row sm:items-center"
                              >
                                <div className="flex min-w-0 items-center gap-2">
                                  <FileText
                                    size={17}
                                    className="shrink-0 text-blue-300"
                                  />

                                  <div className="min-w-0">
                                    <p className="truncate text-xs font-semibold text-slate-200">
                                      {proof.originalFilename}
                                    </p>

                                    <p className="text-[10px] text-slate-400">
                                      {proof.format.toUpperCase()} ·{' '}
                                      {(proof.bytes / 1024).toFixed(1)} KB
                                    </p>
                                  </div>
                                </div>

                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleViewProof(payment, proof)
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg bg-blue-500/10 px-3 py-2 text-[10px] font-bold text-blue-300 hover:bg-blue-400/15"
                                  >
                                    <Eye size={13} />
                                    View
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleViewProof(payment, proof, true)
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#172943] px-3 py-2 text-[10px] font-bold text-slate-200 hover:bg-slate-600/30"
                                  >
                                    <ExternalLink size={13} />
                                    Download
                                  </button>
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="mb-3 text-xs text-slate-400">
                            No proof uploaded for this payment.
                          </p>
                        )}

                        {/* UPLOAD CONTROL */}
                        {displayStatus(selectedTransaction) !== 'Cancelled' && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              void handleProofUpload(payment);
                            }}
                            className="flex flex-col gap-2 sm:flex-row"
                          >
                            <input
                              type="file"
                              accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
                              onChange={(e) =>
                                setProofFiles((previous) => ({
                                  ...previous,
                                  [payment.id]: e.target.files?.[0] || null,
                                }))
                              }
                              className="min-w-0 flex-1 rounded-lg border border-[#344b68] bg-[#091525] p-2 text-xs text-slate-200 file:mr-3 file:rounded-md file:border-0 file:bg-blue-500/15 file:px-3 file:py-2 file:text-xs file:font-semibold file:text-blue-200"
                            />

                            <button
                              type="submit"
                              disabled={
                                actionLoading ||
                                !proofFiles[payment.id]
                              }
                              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-sky-500 px-4 py-2 text-xs font-bold text-white shadow-md shadow-blue-950/30 transition hover:from-blue-500 hover:to-sky-400 disabled:opacity-50"
                            >
                              <Upload size={14} />
                              Upload Proof
                            </button>
                          </form>
                        )}

                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* TRANSACTION HISTORY */}
            <div className="rounded-xl border border-[#263a54] bg-[#0a1728] p-5">

              <h3 className="mb-4 flex items-center gap-2 text-sm font-bold text-slate-100">
                <Clock size={18} className="text-blue-300" />
                Transaction Activity
              </h3>

              {selectedTransaction.transactionHistory.length === 0 ? (
                <p className="text-xs text-slate-400">
                  No transaction history available.
                </p>
              ) : (
                <div className="space-y-4">
                  {selectedTransaction.transactionHistory.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex gap-3"
                    >
                      <div className="mt-1 shrink-0">
                        <CheckCircle2
                          size={16}
                          className="text-blue-300"
                        />
                      </div>

                      <div className="min-w-0 flex-1 border-b border-[#1d3048] pb-3">
                        <p className="text-xs font-semibold text-slate-100">
                          {entry.description}
                        </p>

                        <p className="mt-1 text-[10px] text-slate-400">
                          {dateText(entry.occurredAt)}
                          {entry.newStatus
                            ? ` · ${entry.newStatus}`
                            : ''}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* CANCEL TRANSACTION */}
            {displayStatus(selectedTransaction) !== 'Cancelled' &&
              selectedTransaction.paidAmount <= 0.005 && (
                <div className="flex flex-col justify-between gap-3 rounded-xl border border-red-400/20 bg-red-500/10 p-4 sm:flex-row sm:items-center">
                  <div>
                    <p className="text-xs font-bold text-red-200">
                      Cancel Transaction
                    </p>

                    <p className="mt-1 text-xs text-red-300">
                      This action will cancel this transaction. It cannot be used after payments have been recorded.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleCancelTransaction()}
                    disabled={actionLoading}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-red-400/25 bg-[#0d1b2e] px-4 py-2 text-xs font-bold text-red-300 hover:bg-red-400/15 disabled:opacity-50"
                  >
                    <XCircle size={14} />
                    Cancel Transaction
                  </button>
                </div>
              )}

          </section>
        )}

        {/* FOOTER */}
        <div className="flex flex-col justify-between gap-2 border-t border-[#263a54] pt-5 text-[10px] text-slate-400 sm:flex-row">
          <p>PECE Sign and Seal | pirma.elektronika</p>
          <p>Protected Financial Management Module</p>
        </div>

      </div>
    </main>
  );
}

// =====================================================
// REUSABLE STATISTICS CARD
// =====================================================

function StatCard({
  title,
  value,
  icon,
  description,
  color,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
  description: string;
  color: 'blue' | 'green' | 'amber' | 'red';
}) {
  const colors = {
    blue: 'bg-blue-500/10 text-blue-300',
    green: 'bg-emerald-500/10 text-emerald-300',
    amber: 'bg-amber-400/10 text-amber-300',
    red: 'bg-red-500/10 text-red-300',
  };

  return (
    <div className="rounded-2xl border border-[#263a54] bg-[#0d1b2e] p-5 shadow-[0_12px_35px_rgba(0,0,0,0.2)]">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-400">
          {title}
        </p>

        <div className={`rounded-xl p-3 ${colors[color]}`}>
          {icon}
        </div>
      </div>

      <h3 className="mt-4 break-words text-xl font-bold text-white sm:text-2xl">
        {value}
      </h3>

      <p className="mt-2 text-[10px] text-slate-400">
        {description}
      </p>
    </div>
  );
}

// =====================================================
// REUSABLE DETAIL ROW
// =====================================================

function DetailRow({
  label,
  value,
  icon,
}: {
  label: string;
  value: string;
  icon?: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-[#263a54] pb-2 last:border-0 last:pb-0">
      <span className="shrink-0 text-slate-400">
        {label}
      </span>

      <span className="flex min-w-0 items-center justify-end gap-1 text-right font-semibold text-slate-200">
        {icon}
        <span className="break-words">{value}</span>
      </span>
    </div>
  );
}
