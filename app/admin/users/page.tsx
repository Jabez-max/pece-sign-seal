
'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { FormEvent } from 'react';

import {
  UserRound,
  Mail,
  ShieldCheck,
  BadgeCheck,
  RefreshCw,
  LoaderCircle,
  Plus,
  X,
  CalendarDays,
  Pencil,
  Trash2,
  AlertTriangle,
  Clock3,
  CircleDot,
} from 'lucide-react';

// ===========================================
// TYPES
// ===========================================

interface AdminAccount {
  id: string;
  fullName: string;
  email: string;
  role: string;
  isActive: boolean;
  isOnline: boolean;
  lastSeenAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface AdminStats {
  total: number;
  active: number;
  inactive: number;
  online: number;
  offline: number;
}

interface AdminForm {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
}

// ===========================================
// CONSTANTS
// ===========================================

const emptyForm: AdminForm = {
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
};

const emptyStats: AdminStats = {
  total: 0,
  active: 0,
  inactive: 0,
  online: 0,
  offline: 0,
};

const inputClass =
  'w-full rounded-lg border border-[#294666] bg-[#07182d] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-sky-400 focus:ring-2 focus:ring-sky-400/20';

const ONLINE_REFRESH_INTERVAL = 30_000;

// ===========================================
// DATE FORMATTERS
// ===========================================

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

function formatDateTime(value: string | null) {
  if (!value) return 'No recent login';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return 'No recent login';

  return date.toLocaleString('en-PH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

// ===========================================
// MAIN PAGE
// ===========================================

export default function AdminUsersPage() {
  const router = useRouter();

  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [stats, setStats] = useState<AdminStats>(emptyStats);
  const [currentAdminId, setCurrentAdminId] = useState('');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  const [showForm, setShowForm] = useState(false);
  const [editingAdmin, setEditingAdmin] =
    useState<AdminAccount | null>(null);

  const [form, setForm] = useState<AdminForm>(emptyForm);

  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // ===========================================
  // LOAD ADMIN ACCOUNTS AND ONLINE STATUS
  // ===========================================

  const loadAdmins = useCallback(async (showLoader = true) => {
    if (showLoader) {
      setLoading(true);
    }

    try {
      const response = await fetch('/api/admin/users', {
        method: 'GET',
        cache: 'no-store',
        credentials: 'include',
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || 'Unable to load administrator accounts.'
        );
      }

      setAdmins(result.users ?? []);
      setStats({
        ...emptyStats,
        ...result.stats,
      });
      setCurrentAdminId(result.currentAdminId ?? '');
      setError('');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to load administrator accounts.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [router]);

  // ===========================================
  // INITIAL LOAD + AUTOMATIC REFRESH
  // ===========================================

  useEffect(() => {
    void loadAdmins();

    // Refresh online status every 30 seconds.
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void loadAdmins(false);
      }
    }, ONLINE_REFRESH_INTERVAL);

    // Refresh when the user returns to this page.
    const handleFocus = () => {
      void loadAdmins(false);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        void loadAdmins(false);
      }
    };

    window.addEventListener('focus', handleFocus);

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange
    );

    return () => {
      window.clearInterval(interval);
      window.removeEventListener('focus', handleFocus);

      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange
      );
    };
  }, [loadAdmins]);

  // ===========================================
  // FORM FIELD HANDLER
  // ===========================================

  function updateField<K extends keyof AdminForm>(
    field: K,
    value: AdminForm[K]
  ) {
    setForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  // ===========================================
  // OPEN CREATE FORM
  // ===========================================

  function openCreateForm() {
    setEditingAdmin(null);
    setForm(emptyForm);
    setError('');
    setSuccess('');
    setShowForm(true);
  }

  // ===========================================
  // OPEN EDIT FORM
  // ===========================================

  function openEditForm(admin: AdminAccount) {
    setEditingAdmin(admin);

    setForm({
      fullName: admin.fullName,
      email: admin.email,
      password: '',
      confirmPassword: '',
    });

    setError('');
    setSuccess('');
    setShowForm(true);
  }

  // ===========================================
  // CREATE OR UPDATE ADMIN
  // ===========================================

  async function handleSaveAdmin(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setError('');
    setSuccess('');

    const isEditing = Boolean(editingAdmin);
    const hasNewPassword = form.password.length > 0;

    // Password is required when creating a new admin.
    if (
      !isEditing &&
      (
        form.password.length < 8 ||
        form.password.length > 12
      )
    ) {
      setError(
        'Password must be between 8 and 12 characters.'
      );
      return;
    }

    // Password is optional when editing an existing admin.
    if (
      hasNewPassword &&
      (
        form.password.length < 8 ||
        form.password.length > 12
      )
    ) {
      setError(
        'Password must be between 8 and 12 characters.'
      );
      return;
    }

    if (
      hasNewPassword &&
      form.password !== form.confirmPassword
    ) {
      setError('Passwords do not match.');
      return;
    }

    if (
      !hasNewPassword &&
      form.confirmPassword.length > 0
    ) {
      setError(
        'Enter a new password before confirming it.'
      );
      return;
    }

    setSaving(true);

    try {
      const payload: {
        id?: string;
        fullName: string;
        email: string;
        password?: string;
      } = {
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
      };

      if (isEditing) {
        payload.id = editingAdmin!.id;
      }

      if (hasNewPassword) {
        payload.password = form.password;
      }

      const response = await fetch('/api/admin/users', {
        method: isEditing ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.error ||
          'Unable to save administrator account.'
        );
      }

      setShowForm(false);
      setEditingAdmin(null);
      setForm(emptyForm);

      // Changing your own email requires a new login.
      if (result.requiresLogin) {
        window.alert(
          'Your email address was updated successfully. Please sign in again using your new email address.'
        );

        router.replace('/admin/login');
        router.refresh();
        return;
      }

      setSuccess(
        isEditing
          ? 'Administrator account updated successfully.'
          : `Administrator account for ${result.user.fullName} created successfully.`
      );

      await loadAdmins(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save administrator account.'
      );
    } finally {
      setSaving(false);
    }
  }

  // ===========================================
  // DELETE ADMIN
  // ===========================================

  async function handleDeleteAdmin(admin: AdminAccount) {
    if (admin.id === currentAdminId) {
      setError('You cannot delete your own active account.');
      return;
    }

    if (stats.total <= 1) {
      setError(
        'The last administrator account cannot be deleted.'
      );
      return;
    }

    const confirmed = window.confirm(
      `PERMANENTLY DELETE ACCOUNT?\n\nName: ${admin.fullName}\nEmail: ${admin.email}\n\nThis account will no longer be able to sign in. This action cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingId(admin.id);
    setError('');
    setSuccess('');

    try {
      const response = await fetch(
        `/api/admin/users?id=${encodeURIComponent(admin.id)}`,
        {
          method: 'DELETE',
          credentials: 'include',
        }
      );

      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || 'Unable to delete administrator account.'
        );
      }

      setSuccess(
        `Administrator account "${admin.fullName}" was deleted successfully.`
      );

      await loadAdmins(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to delete administrator account.'
      );
    } finally {
      setDeletingId('');
    }
  }

  // ===========================================
  // MANUAL REFRESH
  // ===========================================

  function handleRefresh() {
    setRefreshing(true);
    setSuccess('');
    void loadAdmins(false);
  }

  // ===========================================
  // PASSWORD FORM STATE
  // ===========================================

  const hasNewPassword = form.password.length > 0;

  const passwordInvalid = editingAdmin
    ? (
        (
          hasNewPassword &&
          (
            form.password.length < 8 ||
            form.password.length > 12 ||
            form.password !== form.confirmPassword
          )
        ) ||
        (
          !hasNewPassword &&
          form.confirmPassword.length > 0
        )
      )
    : (
        form.password.length < 8 ||
        form.password.length > 12 ||
        form.password !== form.confirmPassword
      );

  // ===========================================
  // PAGE UI
  // ===========================================

  return (
    <main className="min-h-screen bg-[#061326] text-slate-100">

      {/* HEADER */}
      <header className="border-b border-[#274567] bg-[#0b1b32]/95 shadow-[0_8px_30px_rgba(0,0,0,0.16)]">
        <div className="mx-auto flex max-w-[1400px] flex-col justify-between gap-4 px-5 py-6 sm:flex-row sm:items-center sm:px-8">
          <div>
            <h1 className="text-2xl font-bold text-slate-100">
              Account Management
            </h1>

            <p className="mt-1 text-sm text-slate-400">
              Manage administrator accounts for PECE Sign and Seal.
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={handleRefresh}
              disabled={
                refreshing ||
                loading ||
                saving ||
                Boolean(deletingId)
              }
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-[#294666] bg-[#102541] px-4 py-3 text-sm font-semibold text-slate-200 hover:bg-[#173252] disabled:opacity-50"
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
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-3 text-sm font-semibold text-white transition hover:from-blue-500 hover:to-cyan-400"
            >
              <Plus size={17} />
              Add New Admin
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1400px] space-y-6 px-5 py-8 sm:px-8">

        {/* NOTICES */}
        {error && !showForm && (
          <div className="rounded-lg border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-200">
            {error}
          </div>
        )}

        {success && (
          <div className="rounded-lg border border-emerald-400/25 bg-emerald-400/10 px-4 py-3 text-sm text-emerald-300">
            {success}
          </div>
        )}

        {/* STATISTICS */}
        <section className="grid gap-4 sm:grid-cols-3">

          {/* TOTAL ADMINISTRATORS */}
          <article className="rounded-xl border border-[#294666] bg-gradient-to-br from-[#102541] to-[#0b1b32] p-5 shadow-[0_14px_35px_rgba(0,0,0,0.18)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-400">
                  Total Administrators
                </p>

                <h2 className="mt-3 text-3xl font-bold text-slate-100">
                  {loading ? '—' : stats.total}
                </h2>
              </div>

              <div className="grid h-11 w-11 place-items-center rounded-xl bg-sky-400/10 text-sky-300">
                <UserRound size={21} />
              </div>
            </div>
          </article>

          {/* ONLINE NOW */}
          <article className="rounded-xl border border-[#294666] bg-gradient-to-br from-[#102541] to-[#0b1b32] p-5 shadow-[0_14px_35px_rgba(0,0,0,0.18)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-400">
                  Online Now
                </p>

                <h2 className="mt-3 text-3xl font-bold text-emerald-300">
                  {loading ? '—' : stats.online}
                </h2>

                <p className="mt-1 text-[10px] text-slate-400">
                  Currently logged in
                </p>
              </div>

              <div className="grid h-11 w-11 place-items-center rounded-xl bg-emerald-400/10 text-emerald-300">
                <CircleDot size={21} />
              </div>
            </div>
          </article>

          {/* OFFLINE NOW */}
          <article className="rounded-xl border border-[#294666] bg-gradient-to-br from-[#102541] to-[#0b1b32] p-5 shadow-[0_14px_35px_rgba(0,0,0,0.18)]">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-slate-400">
                  Offline Now
                </p>

                <h2 className="mt-3 text-3xl font-bold text-slate-500">
                  {loading ? '—' : stats.offline}
                </h2>

                <p className="mt-1 text-[10px] text-slate-400">
                  Not currently logged in
                </p>
              </div>

              <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#172d49] text-slate-500">
                <Clock3 size={21} />
              </div>
            </div>
          </article>

        </section>

        {/* ADMIN TABLE */}
        <section className="overflow-hidden rounded-xl border border-[#294666] bg-[#0b1b32] shadow-[0_18px_45px_rgba(0,0,0,0.2)]">

          {/* TABLE HEADER */}
          <div className="flex flex-col justify-between gap-3 border-b border-[#263f60] px-6 py-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold text-slate-100">
                Administrator Accounts
              </h2>

              <p className="mt-1 text-xs text-slate-400">
                Manage administrator access, account details, credentials, and login status.
              </p>
            </div>

            <span className="w-fit rounded-full bg-sky-400/10 px-3 py-1.5 text-xs font-semibold text-sky-300">
              {stats.total} accounts
            </span>
          </div>

          {/* TABLE */}
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left">

              <thead className="bg-[#102541]">
                <tr className="border-b border-[#263f60] text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-6 py-4">Administrator</th>
                  <th className="px-6 py-4">Email Address</th>
                  <th className="px-6 py-4">Role</th>
                  <th className="px-6 py-4">Login Status</th>
                  <th className="px-6 py-4">Created</th>
                  <th className="px-6 py-4 text-right">Actions</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#1b3452]">

                {/* LOADING */}
                {loading ? (
                  <tr>
                    <td colSpan={6} className="px-6 py-16 text-center">
                      <LoaderCircle
                        size={28}
                        className="mx-auto animate-spin text-sky-300"
                      />

                      <p className="mt-3 text-sm text-slate-400">
                        Loading administrator accounts...
                      </p>
                    </td>
                  </tr>

                ) : admins.length === 0 ? (

                  /* EMPTY STATE */
                  <tr>
                    <td colSpan={6} className="px-6 py-16 text-center">
                      <UserRound
                        size={36}
                        className="mx-auto text-slate-500"
                      />

                      <p className="mt-3 font-semibold text-slate-300">
                        No administrator accounts found.
                      </p>
                    </td>
                  </tr>

                ) : (

                  /* ADMIN ROWS */
                  admins.map((admin) => {
                    const isCurrentAdmin =
                      admin.id === currentAdminId;

                    const isDeleting =
                      deletingId === admin.id;

                    return (
                      <tr
                        key={admin.id}
                        className="transition hover:bg-[#142b49]"
                      >

                        {/* ADMINISTRATOR */}
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 font-bold text-white">
                              {admin.fullName
                                ?.charAt(0)
                                .toUpperCase() || 'A'}
                            </div>

                            <div>
                              <strong className="block text-sm text-slate-200">
                                {admin.fullName}
                              </strong>

                              {isCurrentAdmin && (
                                <span className="mt-1 inline-block text-[10px] font-semibold text-sky-300">
                                  Current Account
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* EMAIL */}
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center gap-2 text-xs text-slate-400">
                            <Mail
                              size={14}
                              className="text-slate-500"
                            />
                            {admin.email}
                          </span>
                        </td>

                        {/* ROLE */}
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center gap-1 rounded-full bg-indigo-400/10 px-3 py-1 text-[10px] font-bold uppercase text-indigo-200">
                            <BadgeCheck size={13} />
                            Administrator
                          </span>
                        </td>

                        {/* LOGIN STATUS */}
                        <td className="px-6 py-4">

                          {!admin.isActive ? (
                            <div>
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-300">
                                <span className="h-2 w-2 rounded-full bg-red-400" />
                                Disabled
                              </span>

                              <p className="mt-1 text-[10px] text-slate-400">
                                Account access disabled
                              </p>
                            </div>

                          ) : admin.isOnline ? (

                            <div>
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                                <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
                                Online
                              </span>

                              <p className="mt-1 text-[10px] text-slate-400">
                                Currently logged in
                              </p>
                            </div>

                          ) : (

                            <div>
                              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300">
                                <span className="h-2 w-2 rounded-full bg-slate-400" />
                                Offline
                              </span>

                              <p
                                className="mt-1 text-[10px] text-slate-400"
                                title={formatDateTime(admin.lastSeenAt)}
                              >
                                Last seen: {formatDateTime(admin.lastSeenAt)}
                              </p>
                            </div>
                          )}

                        </td>

                        {/* CREATED */}
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center gap-2 text-xs text-slate-400">
                            <CalendarDays size={14} />
                            {formatDate(admin.createdAt)}
                          </span>
                        </td>

                        {/* ACTIONS */}
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-2">

                            {/* EDIT */}
                            <button
                              type="button"
                              onClick={() => openEditForm(admin)}
                              disabled={
                                saving ||
                                Boolean(deletingId)
                              }
                              title="Edit Administrator"
                              className="grid h-9 w-9 place-items-center rounded-lg border border-[#294666] text-slate-300 transition hover:border-sky-400/60 hover:bg-sky-400/10 hover:text-sky-300 disabled:opacity-50"
                            >
                              <Pencil size={15} />
                            </button>

                            {/* DELETE */}
                            <button
                              type="button"
                              onClick={() => handleDeleteAdmin(admin)}
                              disabled={
                                isCurrentAdmin ||
                                stats.total <= 1 ||
                                Boolean(deletingId) ||
                                saving
                              }
                              title={
                                isCurrentAdmin
                                  ? 'You cannot delete your own account.'
                                  : stats.total <= 1
                                    ? 'The last administrator cannot be deleted.'
                                    : 'Permanently delete account'
                              }
                              className="grid h-9 w-9 place-items-center rounded-lg border border-[#263f60] text-red-300 transition hover:border-red-400/60 hover:bg-red-400/10 disabled:cursor-not-allowed disabled:opacity-30"
                            >
                              {isDeleting ? (
                                <LoaderCircle
                                  size={15}
                                  className="animate-spin"
                                />
                              ) : (
                                <Trash2 size={15} />
                              )}
                            </button>

                          </div>
                        </td>

                      </tr>
                    );
                  })
                )}

              </tbody>
            </table>
          </div>

          {/* TABLE FOOTER */}
          <div className="border-t border-[#263f60] bg-[#09192d] px-6 py-4">
            <p className="text-xs text-slate-400">
              Login status refreshes automatically every 30 seconds.
              An administrator is considered offline after 90 seconds
              without a heartbeat. Passwords are securely hashed and
              are never displayed.
            </p>
          </div>

        </section>

        {/* SECURITY INFORMATION */}
        <section className="rounded-xl border border-sky-400/25 bg-gradient-to-r from-[#102a49] to-[#0d2039] p-5">
          <div className="flex items-start gap-3">
            <ShieldCheck
              size={21}
              className="mt-0.5 shrink-0 text-sky-300"
            />

            <div>
              <h3 className="text-sm font-bold text-sky-200">
                Administrator Access Control
              </h3>

              <p className="mt-1 text-xs leading-6 text-sky-100">
                Only authenticated administrators can manage administrator
                accounts. You cannot delete your own account or the last
                remaining administrator. Online status is based on active
                login sessions, not merely account activation.
              </p>
            </div>
          </div>
        </section>

      </div>

      {/* =======================================
          CREATE / EDIT ADMIN MODAL
      ======================================= */}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071327]/70 p-3 backdrop-blur-sm">

          <div className="max-h-[94vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#294666] bg-[#0b1b32] shadow-[0_25px_80px_rgba(0,0,0,0.55)]">

            {/* MODAL HEADER */}
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#274567] bg-[#0b1b32]/95 shadow-[0_8px_30px_rgba(0,0,0,0.16)] px-6 py-5">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-sky-300">
                  PECE ADMINISTRATION
                </p>

                <h2 className="mt-1 text-lg font-bold text-slate-100">
                  {editingAdmin
                    ? 'Edit Administrator'
                    : 'Add New Administrator'}
                </h2>

                <p className="mt-1 text-xs text-slate-400">
                  {editingAdmin
                    ? 'Update administrator information and credentials.'
                    : 'Create an administrator account for the portal.'}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setError('');
                }}
                disabled={saving}
                className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-[#172d49] disabled:opacity-50"
                aria-label="Close form"
              >
                <X size={20} />
              </button>
            </div>

            {/* FORM */}
            <form
              onSubmit={handleSaveAdmin}
              className="space-y-5 p-6"
            >

              {/* FULL NAME */}
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-300">
                  Full Name *
                </label>

                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  autoComplete="name"
                  value={form.fullName}
                  onChange={(event) =>
                    updateField('fullName', event.target.value)
                  }
                  placeholder="Enter administrator name"
                  className={inputClass}
                />
              </div>

              {/* EMAIL */}
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-300">
                  Email Address *
                </label>

                <input
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  value={form.email}
                  onChange={(event) =>
                    updateField('email', event.target.value)
                  }
                  placeholder="admin@example.com"
                  className={inputClass}
                />

                {editingAdmin?.id === currentAdminId && (
                  <p className="mt-1 text-[10px] text-amber-300">
                    Changing your own email will require you to sign in again.
                  </p>
                )}
              </div>

              {/* PASSWORD */}
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-300">
                  {editingAdmin
                    ? 'New Password (Optional)'
                    : 'Password *'}
                </label>

                <input
                  type="password"
                  required={!editingAdmin}
                  minLength={8}
                  maxLength={12}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(event) =>
                    updateField('password', event.target.value)
                  }
                  placeholder={
                    editingAdmin
                      ? 'Leave blank to keep current password'
                      : 'Create a password'
                  }
                  className={inputClass}
                />

                <p className="mt-1 text-[10px] text-slate-400">
                  Use 8–12 characters. Letters, numbers, and symbols are allowed.
                  {editingAdmin
                    ? ' Leave blank if you do not want to change the password.'
                    : ''}
                </p>
              </div>

              {/* CONFIRM PASSWORD */}
              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-300">
                  {editingAdmin
                    ? 'Confirm New Password'
                    : 'Confirm Password *'}
                </label>

                <input
                  type="password"
                  required={!editingAdmin || hasNewPassword}
                  minLength={8}
                  maxLength={12}
                  autoComplete="new-password"
                  value={form.confirmPassword}
                  onChange={(event) =>
                    updateField(
                      'confirmPassword',
                      event.target.value
                    )
                  }
                  placeholder="Confirm the password"
                  className={inputClass}
                />

                {form.confirmPassword.length > 0 && (
                  <p
                    className={`mt-1 text-[10px] ${
                      form.password === form.confirmPassword
                        ? 'text-emerald-300'
                        : 'text-red-300'
                    }`}
                  >
                    {form.password === form.confirmPassword
                      ? 'Passwords match.'
                      : 'Passwords do not match.'}
                  </p>
                )}
              </div>

              {/* ROLE NOTICE */}
              <div className="rounded-xl border border-sky-400/25 bg-[#102541] p-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck
                    size={20}
                    className="mt-0.5 shrink-0 text-sky-300"
                  />

                  <div>
                    <p className="text-xs font-bold text-sky-200">
                      Administrator Role
                    </p>

                    <p className="mt-1 text-[10px] leading-5 text-sky-100">
                      This account has administrator access. Its role
                      cannot be changed from this form.
                    </p>
                  </div>
                </div>
              </div>

              {/* EDIT WARNING */}
              {editingAdmin && (
                <div className="rounded-xl border border-amber-400/25 bg-amber-400/10 p-4">
                  <div className="flex items-start gap-3">
                    <AlertTriangle
                      size={19}
                      className="mt-0.5 shrink-0 text-amber-300"
                    />

                    <p className="text-[10px] leading-5 text-amber-100">
                      Account changes take effect immediately.
                      Changing an email address revokes the account's
                      existing login sessions. The account holder must
                      sign in again using the updated email address.
                    </p>
                  </div>
                </div>
              )}

              {/* FORM ERROR */}
              {error && (
                <div className="rounded-lg border border-red-400/25 bg-red-400/10 px-4 py-3 text-sm text-red-200">
                  {error}
                </div>
              )}

              {/* FORM ACTIONS */}
              <div className="flex flex-col-reverse justify-end gap-3 border-t border-[#263f60] pt-5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    setShowForm(false);
                    setError('');
                  }}
                  disabled={saving}
                  className="rounded-lg border border-[#294666] bg-[#102541] px-5 py-3 text-sm font-semibold text-slate-200 hover:bg-[#173252] disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving || passwordInvalid}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-6 py-3 text-sm font-bold text-white transition hover:from-blue-500 hover:to-cyan-400 disabled:opacity-50"
                >
                  {saving ? (
                    <>
                      <LoaderCircle
                        size={17}
                        className="animate-spin"
                      />
                      Saving Account...
                    </>
                  ) : (
                    <>
                      {editingAdmin ? (
                        <Pencil size={16} />
                      ) : (
                        <Plus size={17} />
                      )}

                      {editingAdmin
                        ? 'Save Changes'
                        : 'Create Administrator'}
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
