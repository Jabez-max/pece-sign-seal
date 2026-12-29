'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  Monitor,
  MousePointerClick,
  RefreshCw,
  Smartphone,
  Tablet,
  Users,
  WalletCards,
} from 'lucide-react';

interface AnalyticsSummary {
  visits: number;
  uniqueVisitors: number;
  quoteClicks: number;
  inquiries: number;
  conversionRate: number;
}

interface DailyMetric {
  date: string;
  visits: number;
  uniqueVisitors: number;
}

interface PathMetric {
  path: string;
  views: number;
}

interface SourceMetric {
  source: string;
  views: number;
}

interface DeviceMetric {
  device: string;
  views: number;
}

interface AnalyticsResponse {
  success: boolean;
  error?: string;
  range: string;
  summary: AnalyticsSummary;
  daily: DailyMetric[];
  topPages: PathMetric[];
  topServices: PathMetric[];
  sources: SourceMetric[];
  devices: DeviceMetric[];
  generatedAt: string;
}

const numberFormat = new Intl.NumberFormat('en-PH');

function formatNumber(value: number): string {
  return numberFormat.format(value || 0);
}

function formatDate(value: string): string {
  const date = new Date(`${value}T00:00:00+08:00`);
  return date.toLocaleDateString('en-PH', {
    timeZone: 'Asia/Manila',
    month: 'short',
    day: 'numeric',
  });
}

function readableLabel(value: string): string {
  if (!value) return 'Unknown';
  return value
    .split(/[-_]/g)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export default function VisitorAnalyticsPage() {
  const [range, setRange] = useState<'7d' | '30d' | '90d'>('30d');
  const [data, setData] = useState<AnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadAnalytics = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');

    try {
      const response = await fetch(`/api/admin/analytics?range=${range}`, {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
      });

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error('The analytics API did not return JSON. Check the route installation.');
      }

      const result = (await response.json()) as AnalyticsResponse;
      if (response.status === 401) {
        throw new Error('Your admin session has expired. Please sign in again.');
      }
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to load visitor analytics.');
      }

      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load visitor analytics.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [range]);

  useEffect(() => {
    void loadAnalytics();
  }, [loadAnalytics]);

  const maxDailyVisits = useMemo(
    () => Math.max(1, ...(data?.daily.map((item) => item.visits) || [1])),
    [data]
  );

  const maxPageViews = useMemo(
    () => Math.max(1, ...(data?.topPages.map((item) => item.views) || [1])),
    [data]
  );

  const summaryCards = [
    {
      label: 'Total Visits',
      value: data?.summary.visits,
      description: `Page views in the selected ${range === '7d' ? '7 days' : range === '90d' ? '90 days' : '30 days'}`,
      icon: Activity,
      iconClass: 'bg-blue-500/10 text-blue-300',
    },
    {
      label: 'Unique Visitors',
      value: data?.summary.uniqueVisitors,
      description: 'Distinct anonymous browser IDs',
      icon: Users,
      iconClass: 'bg-violet-500/10 text-violet-300',
    },
    {
      label: 'Quotation Clicks',
      value: data?.summary.quoteClicks,
      description: 'Clicks on quotation calls to action',
      icon: MousePointerClick,
      iconClass: 'bg-amber-500/10 text-amber-300',
    },
    {
      label: 'Successful Inquiries',
      value: data?.summary.inquiries,
      description: 'Successful inquiry confirmations',
      icon: WalletCards,
      iconClass: 'bg-emerald-500/10 text-emerald-300',
    },
  ];

  return (
    <main className="min-h-screen bg-[#071327] text-slate-100">
      <header className="flex flex-col gap-4 border-b border-[#c9a04a]/35 bg-[#0d1b31] px-5 py-5 sm:flex-row sm:items-center sm:justify-between md:px-8">
        <div>
          <p className="text-[10px] font-bold tracking-[2px] text-blue-300">WEBSITE PERFORMANCE</p>
          <h1 className="mt-1 text-xl font-bold text-slate-100">Visitor Analytics</h1>
          <p className="mt-1 text-xs text-slate-400">Monitor public website traffic and inquiry activity.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-lg border border-[#233b5b] bg-[#10213a] p-1">
            {(['7d', '30d', '90d'] as const).map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setRange(item)}
                className={`rounded-md px-3 py-2 text-xs font-semibold transition ${range === item ? 'bg-[#102447] text-white shadow-lg shadow-black/10' : 'text-slate-300 hover:bg-[#1a3152]'}`}
              >
                {item === '7d' ? '7 Days' : item === '30d' ? '30 Days' : '90 Days'}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void loadAnalytics(true)}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 rounded-lg border border-[#233b5b] bg-[#0d1b31] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-[#10213a] disabled:opacity-50"
          >
            <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>
      </header>

      <div className="space-y-6 p-5 md:p-8">
        {error && (
          <div className="rounded-xl border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            {error}
          </div>
        )}

        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {summaryCards.map((card) => {
            const Icon = card.icon;
            return (
              <article key={card.label} className="rounded-xl border border-[#233b5b] bg-[#0d1b31] p-5 shadow-lg shadow-black/10">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-slate-400">{card.label}</p>
                    <p className="mt-3 text-2xl font-bold tabular-nums text-slate-100">
                      {loading ? '—' : formatNumber(card.value || 0)}
                    </p>
                  </div>
                  <span className={`grid h-10 w-10 place-items-center rounded-xl ${card.iconClass}`}>
                    <Icon size={19} />
                  </span>
                </div>
                <p className="mt-3 text-[11px] text-slate-400">{card.description}</p>
              </article>
            );
          })}
        </section>

        <section className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
          <article className="rounded-xl border border-[#233b5b] bg-[#0d1b31] p-5 shadow-lg shadow-black/10 md:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-100">Traffic Overview</h2>
                <p className="mt-1 text-xs text-slate-400">Daily page views and unique visitors, Philippine time.</p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#172b49] px-2.5 py-1 text-[10px] font-semibold text-slate-300">
                <CalendarDays size={12} /> {range.toUpperCase()}
              </span>
            </div>

            <div className="mt-6 flex h-52 items-end gap-1.5 border-b border-[#294365] pb-2 sm:gap-2">
              {(data?.daily || []).map((item) => {
                const height = Math.max(3, (item.visits / maxDailyVisits) * 100);
                return (
                  <div key={item.date} className="group relative flex h-full min-w-0 flex-1 flex-col justify-end">
                    <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-md bg-slate-900 px-2 py-1 text-[10px] text-white shadow-lg group-hover:block">
                      {formatDate(item.date)}: {formatNumber(item.visits)} visits · {formatNumber(item.uniqueVisitors)} visitors
                    </div>
                    <div
                      className="w-full rounded-t-sm bg-blue-500/85 transition hover:bg-blue-700"
                      style={{ height: `${height}%` }}
                      aria-label={`${formatDate(item.date)}: ${item.visits} visits`}
                    />
                  </div>
                );
              })}
              {!loading && (!data?.daily.length || data.daily.every((item) => item.visits === 0)) && (
                <div className="flex w-full items-center justify-center text-xs text-slate-400">No visits recorded in this period yet.</div>
              )}
              {loading && <div className="flex w-full items-center justify-center text-xs text-slate-400">Loading traffic data…</div>}
            </div>
            <div className="mt-3 flex items-center justify-between text-[10px] text-slate-400">
              <span>{data?.daily[0] ? formatDate(data.daily[0].date) : '—'}</span>
              <span>{data?.daily[data.daily.length - 1] ? formatDate(data.daily[data.daily.length - 1].date) : '—'}</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-sm bg-blue-500" /> Page views</span>
              <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-violet-500" /> Unique visitors shown in tooltip</span>
            </div>
          </article>

          <article className="rounded-xl border border-[#233b5b] bg-[#0d1b31] p-5 shadow-lg shadow-black/10 md:p-6">
            <div className="flex items-center gap-2">
              <BarChart3 size={18} className="text-blue-300" />
              <h2 className="font-bold text-slate-100">Inquiry Conversion</h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">Share of unique visitors who successfully submitted an inquiry.</p>
            <p className="mt-7 text-4xl font-bold tabular-nums text-slate-100">
              {loading ? '—' : `${data?.summary.conversionRate ?? 0}%`}
            </p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#172b49]">
              <div
                className="h-full rounded-full bg-emerald-500 transition-all"
                style={{ width: `${Math.min(100, data?.summary.conversionRate ?? 0)}%` }}
              />
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div className="rounded-lg bg-[#10213a] p-3">
                <p className="text-[10px] font-semibold text-slate-400">Quotation clicks</p>
                <p className="mt-1 text-lg font-bold text-slate-100">{loading ? '—' : formatNumber(data?.summary.quoteClicks || 0)}</p>
              </div>
              <div className="rounded-lg bg-[#10213a] p-3">
                <p className="text-[10px] font-semibold text-slate-400">Inquiry submissions</p>
                <p className="mt-1 text-lg font-bold text-slate-100">{loading ? '—' : formatNumber(data?.summary.inquiries || 0)}</p>
              </div>
            </div>
          </article>
        </section>

        <section className="grid gap-4 xl:grid-cols-2">
          <article className="rounded-xl border border-[#233b5b] bg-[#0d1b31] p-5 shadow-lg shadow-black/10 md:p-6">
            <div className="flex items-center gap-2">
              <BarChart3 size={18} className="text-blue-300" />
              <h2 className="font-bold text-slate-100">Most Visited Pages</h2>
            </div>
            <div className="mt-5 space-y-4">
              {(data?.topPages || []).map((item) => (
                <div key={item.path}>
                  <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                    <span className="min-w-0 truncate font-medium text-slate-200">{item.path}</span>
                    <span className="shrink-0 font-bold tabular-nums text-slate-100">{formatNumber(item.views)}</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-[#172b49]">
                    <div className="h-full rounded-full bg-blue-500" style={{ width: `${(item.views / maxPageViews) * 100}%` }} />
                  </div>
                </div>
              ))}
              {!loading && !data?.topPages.length && <p className="text-xs text-slate-400">No page-view data yet.</p>}
              {loading && <p className="text-xs text-slate-400">Loading…</p>}
            </div>
          </article>

          <article className="rounded-xl border border-[#233b5b] bg-[#0d1b31] p-5 shadow-lg shadow-black/10 md:p-6">
            <div className="flex items-center gap-2">
              <Activity size={18} className="text-blue-300" />
              <h2 className="font-bold text-slate-100">Most Viewed Services</h2>
            </div>
            <div className="mt-5 space-y-3">
              {(data?.topServices || []).map((item) => (
                <div key={item.path} className="flex items-center justify-between gap-3 rounded-lg bg-[#10213a] px-3 py-3">
                  <span className="min-w-0 truncate text-xs font-medium text-slate-200">{item.path.replace('/services/', '')}</span>
                  <span className="shrink-0 rounded-full bg-[#0d1b31] px-2.5 py-1 text-[10px] font-bold text-slate-200">{formatNumber(item.views)} views</span>
                </div>
              ))}
              {!loading && !data?.topServices.length && <p className="text-xs text-slate-400">No service-page views recorded yet.</p>}
              {loading && <p className="text-xs text-slate-400">Loading…</p>}
            </div>
          </article>
        </section>

        <section className="grid gap-4 xl:grid-cols-2">
          <article className="rounded-xl border border-[#233b5b] bg-[#0d1b31] p-5 shadow-lg shadow-black/10 md:p-6">
            <div className="flex items-center gap-2">
              <ArrowUpRight size={18} className="text-blue-300" />
              <h2 className="font-bold text-slate-100">Traffic Sources</h2>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {(data?.sources || []).map((item) => (
                <div key={item.source} className="rounded-lg border border-[#1b3150] p-3">
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{readableLabel(item.source)}</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-slate-100">{formatNumber(item.views)}</p>
                  <p className="mt-1 text-[10px] text-slate-400">Page views</p>
                </div>
              ))}
              {!loading && !data?.sources.length && <p className="text-xs text-slate-400">No source data yet.</p>}
            </div>
          </article>

          <article className="rounded-xl border border-[#233b5b] bg-[#0d1b31] p-5 shadow-lg shadow-black/10 md:p-6">
            <div className="flex items-center gap-2">
              <Monitor size={18} className="text-blue-300" />
              <h2 className="font-bold text-slate-100">Device Categories</h2>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              {(data?.devices || []).map((item) => {
                const Icon = item.device === 'mobile' ? Smartphone : item.device === 'tablet' ? Tablet : Monitor;
                return (
                  <div key={item.device} className="flex items-center gap-3 rounded-lg bg-[#10213a] p-3">
                    <span className="grid h-9 w-9 place-items-center rounded-lg bg-[#0d1b31] text-slate-300"><Icon size={17} /></span>
                    <div>
                      <p className="text-[10px] font-semibold text-slate-400">{readableLabel(item.device)}</p>
                      <p className="text-lg font-bold tabular-nums text-slate-100">{formatNumber(item.views)}</p>
                    </div>
                  </div>
                );
              })}
              {!loading && !data?.devices.length && <p className="text-xs text-slate-400">No device data yet.</p>}
            </div>
          </article>
        </section>

        <p className="text-[10px] leading-5 text-slate-400">
          {data?.generatedAt ? `Last updated ${new Date(data.generatedAt).toLocaleString('en-PH', { timeZone: 'Asia/Manila' })}. ` : ''}
          Analytics begin collecting data after the tracker is installed. Unique visitors use a random browser identifier; historical visits are not imported.
        </p>
      </div>
    </main>
  );
}
