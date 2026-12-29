'use client';

import { useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard,
  Inbox,
  FileText,
  FolderKanban,
  MessageSquareQuote,
  BadgeCheck,
  FileCheck2,
  BriefcaseBusiness,
  Megaphone,
  Link2,
  Activity,
  CalendarDays,
  Target,
  Users,
  Settings,
  LogOut,
  ShieldCheck,
  LoaderCircle,
  Menu,
  X,
  CreditCard,
  CircleHelp,
  Mail,
  Search,
  History,
} from 'lucide-react';

import type { ReactNode } from 'react';
import AdminSessionHeartbeat from '@/components/admin/AdminSessionHeartbeat';

interface AdminLayoutProps {
  children: ReactNode;
}

const menuItems = [
  { label: 'Dashboard', icon: LayoutDashboard, href: '/admin/dashboard' },
  { label: 'Inquiries', icon: Inbox, href: '/admin/inquiries' },
  { label: 'Quotations', icon: FileText, href: '/admin/quotations' },

  // Payment Management
  {
    label: 'Payment Management',
    icon: CreditCard,
    href: '/admin/payment-transactions',
  },

  { label: 'Projects', icon: FolderKanban, href: '/admin/projects' },
  { label: 'Testimonials', icon: MessageSquareQuote, href: '/admin/testimonials' },
  { label: 'Transactions', icon: BadgeCheck, href: '/admin/transactions' },
  { label: 'Sample Documents', icon: FileCheck2, href: '/admin/sample-documents' },
  { label: 'Services', icon: BriefcaseBusiness, href: '/admin/services' },
  { label: 'Promotions', icon: Megaphone, href: '/admin/promotions' },
  { label: 'Partners & Backlinks', icon: Link2, href: '/admin/partners' },
  { label: 'Visitor Analytics', icon: Activity, href: '/admin/analytics' },
  { label: 'Appointments', icon: CalendarDays, href: '/admin/appointments' },
  { label: 'Audience & Marketing', icon: Target, href: '/admin/audience' },

  // FAQ Management
  { label: 'FAQs', icon: CircleHelp, href: '/admin/faqs' },

  // Editable Message Templates
  {
    label: 'Message Templates',
    icon: Mail,
    href: '/admin/message-templates',
  },

  // SEO and Keyword Management
  {
    label: 'SEO Management',
    icon: Search,
    href: '/admin/seo',
  },

  // Security and Compliance
  {
    label: 'Privacy & Consent Records',
    icon: ShieldCheck,
    href: '/admin/privacy-consents',
  },
  {
    label: 'Audit Logs',
    icon: History,
    href: '/admin/audit-logs',
  },

  { label: 'Users', icon: Users, href: '/admin/users' },
  { label: 'Settings', icon: Settings, href: '/admin/settings' },
];

export default function AdminLayout({ children }: AdminLayoutProps) {
  const router = useRouter();
  const pathname = usePathname();

  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutError, setLogoutError] = useState('');

  if (pathname === '/admin/login') {
    return <>{children}</>;
  }

  function isActive(href: string) {
    if (href === '/admin/dashboard') {
      return pathname === href;
    }

    return pathname.startsWith(href);
  }

  async function handleLogout() {
    try {
      setLoggingOut(true);
      setLogoutError('');

      const response = await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      });

      if (!response.ok) {
        throw new Error('Unable to sign out. Please try again.');
      }

      router.replace('/admin/login');
      router.refresh();
    } catch (error) {
      console.error('Logout error:', error);

      setLogoutError(
        error instanceof Error
          ? error.message
          : 'Something went wrong during logout.'
      );

      setLoggingOut(false);
    }
  }

  function NavigationMenu() {
    return (
      <>
        {menuItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href);

          return (
            <Link
              key={item.label}
              href={item.href}
              onClick={() => setMobileMenuOpen(false)}
              aria-current={active ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-lg p-3 text-xs font-semibold transition ${
                active
                  ? 'bg-blue-600 text-white shadow-lg shadow-blue-950/20'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Icon size={17} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </>
    );
  }

  function SignOutButton() {
    return (
      <button
        type="button"
        onClick={handleLogout}
        disabled={loggingOut}
        className="flex w-full items-center gap-3 rounded-lg p-3 text-sm text-slate-300 transition hover:bg-white/10 hover:text-white disabled:opacity-50"
      >
        {loggingOut ? (
          <LoaderCircle size={17} className="animate-spin" />
        ) : (
          <LogOut size={17} />
        )}

        {loggingOut ? 'Signing Out...' : 'Sign Out'}
      </button>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#f4f7fb]">
      <AdminSessionHeartbeat />

      {/* DESKTOP SIDEBAR */}
      <aside className="sticky top-0 hidden h-screen w-64 flex-shrink-0 flex-col bg-[#071327] text-white md:flex">
        <div className="border-b border-white/10 p-6">
          <div className="flex flex-col items-start gap-2">
            <Link
              href="/"
              aria-label="Pirma Elektronika - PECE Sign and Seal home"
              className="block w-full max-w-[210px] overflow-hidden rounded-lg bg-white p-2"
            >
              <img
                src="/pece-pirma-elektronika-logo.png"
                alt="Pirma Elektronika - PECE Sign and Seal"
                className="block h-auto w-full object-contain"
              />
            </Link>

            <span className="pl-1 text-[9px] font-bold tracking-[2px] text-slate-400">
              ADMIN PANEL
            </span>
          </div>
        </div>

        <nav className="flex-1 space-y-2 overflow-y-auto p-4">
          <p className="px-3 py-3 text-[9px] font-bold tracking-[2px] text-slate-500">
            MANAGEMENT
          </p>

          <NavigationMenu />
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="mb-3 flex items-center gap-2 px-3">
            <ShieldCheck size={16} className="text-blue-400" />
            <span className="text-[10px] text-slate-400">
              Protected Admin Portal
            </span>
          </div>

          {logoutError && (
            <p className="mb-2 px-3 text-[10px] text-red-400">
              {logoutError}
            </p>
          )}

          <SignOutButton />
        </div>
      </aside>

      {/* MAIN CONTENT AREA */}
      <div className="flex min-w-0 flex-1 flex-col">

        {/* MOBILE HEADER */}
        <header className="sticky top-0 z-40 border-b border-slate-200 bg-white md:hidden">
          <div className="flex items-center justify-between px-4 py-3">
            <Link
              href="/"
              aria-label="Pirma Elektronika home"
              className="flex min-w-0 items-center gap-2"
            >
              <img
                src="/pece-pirma-elektronika-logo.png"
                alt="Pirma Elektronika"
                className="block h-auto w-full max-w-[175px] object-contain"
              />

              <span className="sr-only">Admin Panel</span>
            </Link>

            <button
              type="button"
              onClick={() =>
                setMobileMenuOpen((current) => !current)
              }
              className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-lg border border-slate-200 text-slate-700"
              aria-label="Toggle admin menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? (
                <X size={20} />
              ) : (
                <Menu size={20} />
              )}
            </button>
          </div>

          {mobileMenuOpen && (
            <div className="border-t border-slate-200 bg-[#071327] p-4 text-white">
              <p className="mb-3 px-3 text-[9px] font-bold tracking-[2px] text-slate-500">
                MANAGEMENT
              </p>

              <nav className="space-y-2">
                <NavigationMenu />
              </nav>

              <div className="mt-4 border-t border-white/10 pt-4">
                {logoutError && (
                  <p className="mb-2 px-3 text-[10px] text-red-400">
                    {logoutError}
                  </p>
                )}

                <SignOutButton />
              </div>
            </div>
          )}
        </header>

        {/* PAGE CONTENT */}
        <div className="min-w-0 flex-1">
          {children}
        </div>

      </div>
    </div>
  );
}