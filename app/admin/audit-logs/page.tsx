'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Clock3,
  RefreshCw,
  Search,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { useRouter } from 'next/navigation';

type AuditChange = {
  field: string;
  previousValue?: unknown;
  newValue?: unknown;
  changed?: boolean;
};

type AuditEntry = {
  id: string;
  actorId: string;
  actorRole: string;
  action: string;
  module: string;
  entityType: string;
  entityId: string;
  entityReference: string;
  description: string;
  changes: AuditChange[];
  createdAt: string | null;
};

type AuditLogsResponse = {
  success: boolean;
  error?: string;
  logs?: AuditEntry[];
  entries?: AuditEntry[];
  totalEvents?: number;
  stats?: { totalEvents?: number };
  total?: number;
  pagination?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
};

const ENTITY_OPTIONS = [
  { value: 'all', label: 'All modules' },
  { value: 'quotation', label: 'Quotations' },
  { value: 'payment_transaction', label: 'Payment transactions' },
  { value: 'transaction_record', label: 'Transaction records' },
  { value: 'appointment', label: 'Appointments' },
];

// The API applies exact action matching, so these values must match the
// action names written by the audited server routes.
const ACTION_OPTIONS = [
  { value: 'all', label: 'All actions' },
  { value: 'quotation_created', label: 'Quotation created' },
  { value: 'quotation_updated', label: 'Quotation updated' },
  { value: 'quotation_status_changed', label: 'Quotation status changed' },
  { value: 'invoice_issued', label: 'Invoice issued' },
  { value: 'payment_recorded', label: 'Payment recorded' },
  { value: 'transaction_cancelled', label: 'Payment transaction cancelled' },
  { value: 'transaction_record_created', label: 'Transaction record created' },
  { value: 'transaction_record_updated', label: 'Transaction record updated' },
  { value: 'transaction_record_verification_changed', label: 'Verification changed' },
  { value: 'transaction_record_approval_changed', label: 'Public approval changed' },
  { value: 'transaction_record_status_changed', label: 'Publication status changed' },
  { value: 'transaction_record_deleted', label: 'Transaction record deleted' },
];

function formatDate(value: string | null) {
  if (!value) return 'Unknown date';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Unknown date';

  return new Intl.DateTimeFormat('en-PH', {
    dateStyle: 'medium',
    timeStyle: 'medium',
    timeZone: 'Asia/Manila',
  }).format(date);
}

function displayValue(value: unknown) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return '[Value]';
    }
  }
  return String(value);
}

function labelize(value: string) {
  return value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export default function AuditLogsPage() {
  const router = useRouter();
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [page, setPage] = useState(1);
  const [totalEvents, setTotalEvents] = useState(0);
  const [filteredTotal, setFilteredTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [entityType, setEntityType] = useState('all');
  const [action, setAction] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadLogs = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: '25',
        search,
        entityType,
        action,
      });

      const response = await fetch(`/api/admin/audit-logs?${params.toString()}`, {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.toLowerCase().includes('application/json')) {
        throw new Error(
          `The Audit Logs API returned a non-JSON response (HTTP ${response.status}). Check app/api/admin/audit-logs/route.ts.`
        );
      }

      const result = (await response.json()) as AuditLogsResponse;
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to load audit logs.');
      }

      const returnedLogs = result.logs ?? result.entries ?? [];
      setLogs(returnedLogs);

      // Global event count is intentionally separate from the filtered
      // result count shown above the activity list.
      const globalCount =
        result.totalEvents ??
        result.stats?.totalEvents ??
        result.pagination?.total ??
        result.total ??
        returnedLogs.length;
      const currentFilteredTotal =
        result.pagination?.total ?? result.total ?? returnedLogs.length;

      const safeGlobalCount = Number(globalCount) || 0;
      const safeFilteredTotal = Number(currentFilteredTotal) || 0;
      // A filtered result cannot logically exceed the collection-wide total.
      // Use the larger value if an older API response omits/stales totalEvents.
      setTotalEvents(Math.max(safeGlobalCount, safeFilteredTotal));
      setFilteredTotal(safeFilteredTotal);
      setTotalPages(Math.max(1, Number(result.pagination?.totalPages) || 1));
    } catch (err) {
      console.error('Audit logs loading error:', err);
      setError(err instanceof Error ? err.message : 'Unable to load audit logs.');
      setLogs([]);
      setFilteredTotal(0);
      setTotalPages(1);
    } finally {
      setLoading(false);
    }
  }, [action, entityType, page, router, search]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs]);

  function applySearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPage(1);
    setSearch(searchInput.trim());
  }

  return (
    <main className="min-h-screen w-full min-w-0 overflow-x-hidden bg-slate-50 px-3 py-5 text-slate-900 sm:px-5 sm:py-6 lg:px-8">
      <div className="mx-auto w-full min-w-0 max-w-7xl space-y-5 sm:space-y-6">
        <header className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-blue-700">
              <ShieldCheck size={17} /> Security and Compliance
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Audit Logs</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              Review administrator actions and changes made to important records.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadLogs()}
            disabled={loading}
            className="inline-flex shrink-0 items-center justify-center gap-2 self-start rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold shadow-sm transition hover:bg-slate-100 disabled:opacity-60 sm:self-center"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </header>

        <section className="grid min-w-0 grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3 text-sm text-slate-500">
              <span>Total recorded events</span>
              <Activity size={18} className="shrink-0" />
            </div>
            <p className="mt-3 text-3xl font-bold tabular-nums">
              {totalEvents.toLocaleString('en-PH')}
            </p>
            <p className="mt-1 text-xs text-slate-400">Across all modules and filters</p>
          </div>

          <div className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-2">
            <p className="text-sm font-semibold text-slate-700">Audit trail coverage</p>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Entries are created by authenticated server routes after successful record changes. Viewing this page does not create an audit event.
            </p>
          </div>
        </section>

        <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
          <form
            onSubmit={applySearch}
            className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_190px_190px_auto]"
          >
            <label className="relative block min-w-0">
              <span className="sr-only">Search audit logs</span>
              <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search reference, action, or admin ID..."
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-white py-2.5 pl-10 pr-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
              />
            </label>

            <label className="block min-w-0">
              <span className="sr-only">Filter module</span>
              <select
                value={entityType}
                onChange={(event) => {
                  setPage(1);
                  setEntityType(event.target.value);
                }}
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                {ENTITY_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block min-w-0">
              <span className="sr-only">Filter action</span>
              <select
                value={action}
                onChange={(event) => {
                  setPage(1);
                  setAction(event.target.value);
                }}
                className="w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                {ACTION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="submit"
              className="w-full min-w-0 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-700 xl:w-auto"
            >
              Search
            </button>
          </form>
        </section>

        {error && (
          <div className="break-words rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        <section className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex min-w-0 flex-col gap-1 border-b border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <div className="min-w-0">
              <h2 className="font-semibold">Activity history</h2>
              <p className="mt-0.5 text-xs text-slate-500">Newest activity appears first.</p>
            </div>
            <span className="shrink-0 text-xs font-medium text-slate-500">
              {filteredTotal.toLocaleString('en-PH')} {filteredTotal === 1 ? 'entry' : 'entries'}
            </span>
          </div>

          {loading ? (
            <div className="px-5 py-16 text-center text-sm text-slate-500">
              Loading audit history...
            </div>
          ) : logs.length === 0 ? (
            <div className="px-5 py-16 text-center">
              <Activity className="mx-auto text-slate-300" size={30} />
              <p className="mt-3 font-medium text-slate-700">No audit entries found</p>
              <p className="mt-1 text-sm text-slate-500">
                New entries will appear after an instrumented admin action succeeds.
              </p>
            </div>
          ) : (
            <div className="min-w-0 divide-y divide-slate-100">
              {logs.map((log) => {
                const visibleChanges = (log.changes ?? []).filter(
                  (change) => change.changed !== false
                );

                return (
                  <article
                    key={log.id}
                    className="grid min-w-0 gap-4 px-4 py-5 sm:px-5 lg:grid-cols-[200px_minmax(0,1fr)]"
                  >
                    <div className="min-w-0 space-y-2">
                      <div className="inline-flex max-w-full items-center rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                        <span className="break-words">{labelize(log.action)}</span>
                      </div>

                      <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-slate-800">
                        <UserRound size={15} className="shrink-0 text-slate-400" />
                        <span>Administrator</span>
                      </p>
                      {log.actorId && (
                        <p className="break-all text-xs text-slate-500">
                          Admin ID: {log.actorId}
                        </p>
                      )}
                      <p className="flex min-w-0 items-start gap-2 text-xs text-slate-500">
                        <Clock3 size={14} className="mt-0.5 shrink-0" />
                        <span>{formatDate(log.createdAt)}</span>
                      </p>
                    </div>

                    <div className="min-w-0">
                      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                        <span className="max-w-full break-words rounded-lg bg-slate-100 px-2.5 py-1 font-semibold text-slate-700">
                          {labelize(log.entityType)}
                        </span>
                        {log.entityReference && (
                          <span className="break-all font-mono text-slate-500">
                            {log.entityReference}
                          </span>
                        )}
                      </div>

                      <p className="mt-2 break-words text-sm leading-6 text-slate-700">
                        {log.description || 'Action recorded by an authenticated administrator.'}
                      </p>

                      {visibleChanges.length > 0 && (
                        <div className="mt-3 min-w-0 overflow-hidden rounded-xl border border-slate-200">
                          <div className="bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
                            Changed fields
                          </div>
                          <div className="divide-y divide-slate-100">
                            {visibleChanges.map((change, index) => (
                              <div
                                key={`${change.field}-${index}`}
                                className="grid min-w-0 grid-cols-1 gap-1 px-3 py-2 text-xs sm:grid-cols-2 lg:grid-cols-[130px_minmax(0,1fr)_minmax(0,1fr)] lg:items-start"
                              >
                                <span className="min-w-0 break-words font-semibold text-slate-600">
                                  {labelize(change.field)}
                                </span>
                                <span className="min-w-0 break-words text-slate-500">
                                  <span className="mr-1 text-slate-400">Before:</span>
                                  {displayValue(change.previousValue)}
                                </span>
                                <span className="min-w-0 break-words text-slate-700">
                                  <span className="mr-1 text-slate-400">After:</span>
                                  {displayValue(change.newValue)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <footer className="flex min-w-0 flex-col gap-3 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
            <p className="text-xs text-slate-500">
              Page {page} of {totalPages}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1 || loading}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <ChevronLeft size={15} /> Previous
              </button>
              <button
                type="button"
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                disabled={page >= totalPages || loading}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                Next <ChevronRight size={15} />
              </button>
            </div>
          </footer>
        </section>
      </div>
    </main>
  );
}
