'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Inbox,
  FileText,
  ShieldCheck,
  FolderKanban,
  ArrowRight,
  ArrowUpRight,
  LoaderCircle,
  RefreshCw,
  CreditCard,
  CircleCheck,
  Clock3,
  Activity,
  Sparkles,
} from 'lucide-react';

interface AdminUser {
  fullName: string;
  email: string;
  role: string;
}

interface AuthResponse {
  authenticated: boolean;
  user?: AdminUser;
}

interface InquiryStats {
  total: number;
  pending: number;
  reviewing: number;
  quoted: number;
  closed: number;
}

interface StatsResponse {
  success: boolean;
  stats?: InquiryStats;
  error?: string;
}

const quickLinks = [
  {
    title: 'Customer Inquiries',
    description: 'Review customer requests, attachments, and inquiry status.',
    href: '/admin/inquiries',
    icon: Inbox,
    accent: 'text-sky-300',
    iconBg: 'bg-sky-400/10',
  },
  {
    title: 'Quotation Management',
    description: 'Prepare, review, and send project quotations.',
    href: '/admin/quotations',
    icon: FileText,
    accent: 'text-amber-300',
    iconBg: 'bg-amber-300/10',
  },
  {
    title: 'Payment Management',
    description: 'Monitor invoices, customer payments, and balances.',
    href: '/admin/payment-transactions',
    icon: CreditCard,
    accent: 'text-cyan-300',
    iconBg: 'bg-cyan-300/10',
  },
  {
    title: 'Project Portfolio',
    description: 'Manage approved projects and public portfolio content.',
    href: '/admin/projects',
    icon: FolderKanban,
    accent: 'text-emerald-300',
    iconBg: 'bg-emerald-300/10',
  },
];

export default function AdminDashboardPage() {
  const router = useRouter();

  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [stats, setStats] = useState<InquiryStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Verify the existing administrator session and load real inquiry statistics.
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadDashboard() {
      try {
        const response = await fetch('/api/auth/me', {
          method: 'GET',
          cache: 'no-store',
          credentials: 'include',
          signal: controller.signal,
        });

        const result: AuthResponse = await response.json();
        if (!active) return;

        if (
          !response.ok ||
          !result.authenticated ||
          !result.user ||
          result.user.role !== 'admin'
        ) {
          router.replace('/admin/login');
          return;
        }

        setAdmin(result.user);

        const statsResponse = await fetch('/api/admin/inquiries?limit=1', {
          method: 'GET',
          cache: 'no-store',
          credentials: 'include',
          signal: controller.signal,
        });

        if (!active) return;

        if (statsResponse.status === 401) {
          router.replace('/admin/login');
          return;
        }

        const statsResult: StatsResponse = await statsResponse.json();
        if (!active) return;

        if (statsResponse.ok && statsResult.success && statsResult.stats) {
          setStats(statsResult.stats);
        } else {
          setError(statsResult.error || 'Unable to load inquiry statistics.');
        }
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        console.error('Dashboard loading error:', err);
        setError('Unable to load dashboard information. Please refresh.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDashboard();

    return () => {
      active = false;
      controller.abort();
    };
  }, [router]);

  async function refreshStatistics() {
    try {
      setRefreshing(true);
      setError('');

      const response = await fetch('/api/admin/inquiries?limit=1', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
      });

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      const result: StatsResponse = await response.json();
      if (!response.ok || !result.success || !result.stats) {
        throw new Error(result.error || 'Unable to refresh statistics.');
      }

      setStats(result.stats);
    } catch (err) {
      console.error('Statistics refresh error:', err);
      setError(err instanceof Error ? err.message : 'Unable to refresh statistics.');
    } finally {
      setRefreshing(false);
    }
  }

  if (loading || !admin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#050912] px-5 text-white">
        <div className="text-center">
          <LoaderCircle size={32} className="mx-auto mb-4 animate-spin text-sky-400" />
          <p className="text-sm text-slate-400">Loading administrator dashboard...</p>
        </div>
      </main>
    );
  }

  const statisticCards = [
    {
      title: 'Total Inquiries',
      value: stats?.total ?? '—',
      description: 'All customer submissions',
      icon: Inbox,
      accent: 'text-sky-300',
      iconBg: 'bg-sky-400/10',
      topLine: 'from-sky-400 to-blue-500',
    },
    {
      title: 'Pending Inquiries',
      value: stats?.pending ?? '—',
      description: 'Waiting for initial review',
      icon: Clock3,
      accent: 'text-amber-300',
      iconBg: 'bg-amber-300/10',
      topLine: 'from-amber-300 to-orange-400',
    },
    {
      title: 'Under Review',
      value: stats?.reviewing ?? '—',
      description: 'Currently being reviewed',
      icon: Activity,
      accent: 'text-violet-300',
      iconBg: 'bg-violet-300/10',
      topLine: 'from-violet-400 to-blue-500',
    },
    {
      title: 'Quoted Inquiries',
      value: stats?.quoted ?? '—',
      description: 'Quotation prepared',
      icon: FileText,
      accent: 'text-cyan-300',
      iconBg: 'bg-cyan-300/10',
      topLine: 'from-cyan-300 to-sky-500',
    },
    {
      title: 'Closed Inquiries',
      value: stats?.closed ?? '—',
      description: 'Completed or closed records',
      icon: CircleCheck,
      accent: 'text-emerald-300',
      iconBg: 'bg-emerald-300/10',
      topLine: 'from-emerald-300 to-teal-500',
    },
  ];

  return (
    <main className="min-h-screen bg-[#050912] text-white">
      {/* TOP HEADER */}
      <header className="sticky top-0 z-30 border-b border-white/[0.07] bg-[#080D17]/95 px-5 py-4 backdrop-blur-xl md:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[9px] font-extrabold uppercase tracking-[0.28em] text-[#D6B36A]">
              PECE Sign and Seal · Administration
            </p>
            <h1 className="mt-1 text-xl font-bold tracking-tight text-white sm:text-2xl">
              Dashboard Overview
            </h1>
          </div>

          <div className="flex items-center justify-between gap-4 sm:justify-end">
            <div className="text-left sm:text-right">
              <strong className="block text-xs font-semibold text-white">
                {admin.fullName}
              </strong>
              <span className="text-[10px] capitalize text-slate-400">
                {admin.role || 'Administrator'}
              </span>
            </div>
            <div className="grid h-10 w-10 place-items-center rounded-xl border border-sky-300/20 bg-sky-400/10 text-sky-300">
              <ShieldCheck size={19} />
            </div>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1500px] space-y-7 p-5 md:p-8">
        {/* WELCOME BANNER */}
        <section className="relative isolate overflow-hidden rounded-2xl border border-sky-300/15 bg-[#0A1424] p-6 shadow-[0_24px_80px_rgba(0,0,0,0.25)] md:p-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 -z-10 opacity-80"
            style={{
              background:
                'radial-gradient(circle at 82% 18%, rgba(37,125,235,0.30), transparent 34%), radial-gradient(circle at 18% 110%, rgba(201,164,92,0.12), transparent 38%)',
            }}
          />
          <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-20 -z-10 h-72 w-72 rounded-full border border-sky-300/10" />
          <div aria-hidden="true" className="pointer-events-none absolute -right-2 -top-12 -z-10 h-56 w-56 rounded-full border border-sky-300/10" />

          <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
            <div className="max-w-3xl">
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[#D6B36A]/25 bg-[#D6B36A]/10 px-3 py-1.5 text-[9px] font-bold uppercase tracking-[0.2em] text-[#E4C786]">
                <Sparkles size={12} /> Administrator Portal
              </div>
              <h2 className="text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl">
                Welcome back, <span className="text-sky-300">{admin.fullName}</span>.
              </h2>
              <p className="mt-4 max-w-2xl text-sm leading-7 text-slate-300">
                Your administrator session is active. Manage customer inquiries, quotations,
                payments, and approved website content from one workspace.
              </p>
            </div>

            <Link
              href="/admin/inquiries"
              className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#1677E8] to-[#78C8FF] px-6 py-3 text-xs font-extrabold uppercase tracking-wide text-[#06101E] shadow-[0_10px_30px_rgba(38,137,240,0.22)] transition hover:-translate-y-0.5 hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-300"
            >
              Manage Inquiries <ArrowUpRight size={16} />
            </Link>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-white/10 pt-5 text-[9px] font-bold uppercase tracking-[0.18em] text-slate-400">
            <span className="inline-flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.8)]" /> Authenticated session</span>
            <span>Precision</span>
            <span className="text-[#D6B36A]">Integrity</span>
            <span>Service</span>
          </div>
        </section>

        {/* INQUIRY STATISTICS */}
        <section>
          <div className="mb-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
            <div>
              <p className="text-[9px] font-extrabold uppercase tracking-[0.25em] text-[#D6B36A]">Live database overview</p>
              <h3 className="mt-2 text-lg font-bold text-white">Inquiry Statistics</h3>
              <p className="mt-1 text-xs text-slate-400">Current inquiry counts retrieved from your MongoDB database.</p>
            </div>

            <button
              type="button"
              onClick={refreshStatistics}
              disabled={refreshing}
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/10 bg-[#101B2C] px-4 py-2.5 text-xs font-semibold text-slate-200 transition hover:border-sky-300/30 hover:bg-[#14243A] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
              {refreshing ? 'Refreshing...' : 'Refresh statistics'}
            </button>
          </div>

          {error && (
            <div role="alert" className="mb-4 rounded-xl border border-amber-300/20 bg-amber-300/10 px-4 py-3 text-xs text-amber-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
            {statisticCards.map((card) => {
              const Icon = card.icon;
              return (
                <article
                  key={card.title}
                  className="group relative overflow-hidden rounded-2xl border border-white/[0.08] bg-[#0B1422] p-5 shadow-[0_12px_36px_rgba(0,0,0,0.16)] transition duration-200 hover:-translate-y-1 hover:border-sky-300/25 hover:bg-[#0E1A2C]"
                >
                  <div className={`absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r ${card.topLine}`} />
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-400">{card.title}</p>
                      <strong className="mt-3 block text-3xl font-extrabold tabular-nums tracking-tight text-white">
                        {card.value}
                      </strong>
                      <p className="mt-2 text-[10px] leading-5 text-slate-500">{card.description}</p>
                    </div>
                    <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/[0.06] ${card.iconBg} ${card.accent}`}>
                      <Icon size={21} strokeWidth={1.8} />
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* MANAGEMENT WORKSPACE */}
        <section>
          <div className="mb-4">
            <p className="text-[9px] font-extrabold uppercase tracking-[0.25em] text-[#D6B36A]">Workspace shortcuts</p>
            <h3 className="mt-2 text-lg font-bold text-white">Management Workspace</h3>
            <p className="mt-1 text-xs text-slate-400">Open a module to manage the corresponding part of the PECE website.</p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {quickLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group flex min-h-[126px] items-center gap-4 rounded-2xl border border-white/[0.08] bg-[#0B1422] p-5 transition duration-200 hover:-translate-y-0.5 hover:border-sky-300/25 hover:bg-[#0E1A2C] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-300"
                >
                  <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-white/[0.06] ${item.iconBg} ${item.accent}`}>
                    <Icon size={22} strokeWidth={1.8} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <strong className="text-sm font-bold text-white">{item.title}</strong>
                    <p className="mt-1.5 text-xs leading-5 text-slate-400">{item.description}</p>
                  </div>
                  <ArrowRight size={18} className="shrink-0 text-slate-500 transition group-hover:translate-x-1 group-hover:text-sky-300" />
                </Link>
              );
            })}
          </div>
        </section>

        {/* SECURITY NOTE */}
        <section className="flex flex-col gap-3 rounded-2xl border border-[#D6B36A]/15 bg-[#0A111D] p-5 sm:flex-row sm:items-center">
          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#D6B36A]/10 text-[#D6B36A]">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h4 className="text-xs font-bold text-slate-200">Protected Administrator Workspace</h4>
            <p className="mt-1 text-[11px] leading-5 text-slate-400">
              Dashboard data is loaded through authenticated administrator endpoints. Keep your account credentials and API secrets private.
            </p>
          </div>
        </section>

        <footer className="flex flex-col justify-between gap-2 border-t border-white/[0.07] pb-4 pt-5 text-[9px] uppercase tracking-[0.12em] text-slate-500 sm:flex-row">
          <span>PECE Sign and Seal · pirma.elektronika</span>
          <span className="text-[#B99A5B]">Precision · Integrity · Service</span>
        </footer>
      </div>
    </main>
  );
}
