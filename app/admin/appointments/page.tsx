'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarDays, ChevronLeft, ChevronRight, Clock3, MapPin, Search,
  ClipboardList, CheckCircle2, AlertCircle, LoaderCircle,
  RefreshCw, X, Save, Copy,
} from 'lucide-react';

type Status = 'pending' | 'confirmed' | 'rescheduled' | 'completed' | 'cancelled';
type AppointmentType = 'consultation' | 'site-inspection' | 'document-deadline';

interface AppointmentItem {
  _id: string;
  referenceNumber: string;
  customerName: string;
  companyName?: string;
  email: string;
  contactNumber: string;
  appointmentType: AppointmentType;
  subject: string;
  description: string;
  projectLocation?: string;
  requestedDate: string;
  preferredTime: string;
  scheduledDate?: string | null;
  scheduledTime?: string;
  status: Status;
  adminNotes?: string;
  assignedTo?: string;
  createdAt: string;
}

interface Stats {
  total: number;
  pending: number;
  confirmed: number;
  rescheduled: number;
  completed: number;
  cancelled: number;
}

const statusLabels: Record<Status, string> = {
  pending: 'Pending', confirmed: 'Confirmed', rescheduled: 'Rescheduled',
  completed: 'Completed', cancelled: 'Cancelled',
};
const typeLabels: Record<AppointmentType, string> = {
  consultation: 'Project Consultation',
  'site-inspection': 'Site Inspection',
  'document-deadline': 'Document Deadline',
};
const statusStyles: Record<Status, string> = {
  pending: 'bg-amber-500/15 text-amber-300',
  confirmed: 'bg-blue-500/15 text-blue-300',
  rescheduled: 'bg-violet-500/15 text-violet-300',
  completed: 'bg-emerald-500/15 text-emerald-300',
  cancelled: 'bg-slate-700/80 text-slate-200',
};

function todayKey() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
}
function dateKey(value?: string | null) {
  if (!value) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(value));
}
function formatDate(value?: string | null) {
  if (!value) return 'Not scheduled';
  return new Intl.DateTimeFormat('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium' }).format(new Date(value));
}
function monthLabel(value: string) {
  const [year, month] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('en-PH', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
}
function shiftMonth(value: string, amount: number) {
  const [year, month] = value.split('-').map(Number);
  const date = new Date(year, month - 1 + amount, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export default function AdminAppointmentsPage() {
  const [appointments, setAppointments] = useState<AppointmentItem[]>([]);
  const [stats, setStats] = useState<Stats>({ total: 0, pending: 0, confirmed: 0, rescheduled: 0, completed: 0, cancelled: 0 });
  // Initialize Manila's current date after hydration. Calling new Date()
  // during Client Component prerender is blocked by Next.js cacheComponents.
  const [today, setToday] = useState('');
  const [month, setMonth] = useState('');
  const [selectedDay, setSelectedDay] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<AppointmentItem | null>(null);
  const [editStatus, setEditStatus] = useState<Status>('pending');
  const [scheduledDate, setScheduledDate] = useState('');
  const [scheduledTime, setScheduledTime] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [saving, setSaving] = useState(false);
  const [bookingLinkCopied, setBookingLinkCopied] = useState(false);

  const loadAppointments = useCallback(async (quiet = false) => {
    if (!month) return;
    if (quiet) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ month, limit: '100' });
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search.trim()) params.set('search', search.trim());
      const response = await fetch(`/api/admin/appointments?${params.toString()}`, { cache: 'no-store', credentials: 'include' });
      if (response.status === 401) {
        window.location.assign('/admin/login');
        return;
      }
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to load appointments.');
      setAppointments(result.appointments || []);
      setStats(result.stats || { total: 0, pending: 0, confirmed: 0, rescheduled: 0, completed: 0, cancelled: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load appointments.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [month, statusFilter, search]);

  // Read the current date only in an effect, after the component hydrates.
  useEffect(() => {
    const current = todayKey();
    setToday(current);
    setMonth(current.slice(0, 7));
    setSelectedDay(current);
  }, []);

  useEffect(() => { void loadAppointments(); }, [loadAppointments]);

  const appointmentsByDay = useMemo(() => {
    const map = new Map<string, AppointmentItem[]>();
    for (const appointment of appointments) {
      const key = dateKey(appointment.scheduledDate || appointment.requestedDate);
      const current = map.get(key) || [];
      current.push(appointment);
      map.set(key, current);
    }
    return map;
  }, [appointments]);

  const calendarDays = useMemo(() => {
    if (!/^\d{4}-\d{2}$/.test(month)) return [];
    const [year, monthNumber] = month.split('-').map(Number);
    const firstDay = new Date(year, monthNumber - 1, 1).getDay();
    const count = new Date(year, monthNumber, 0).getDate();
    return [...Array(firstDay).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)];
  }, [month]);

  const dayAppointments = useMemo(() => {
    if (selectedDay) return appointmentsByDay.get(selectedDay) || [];
    return appointments;
  }, [appointments, appointmentsByDay, selectedDay]);

  function openEditor(item: AppointmentItem) {
    setEditing(item);
    setEditStatus(item.status);
    setScheduledDate(dateKey(item.scheduledDate || item.requestedDate));
    setScheduledTime(item.scheduledTime || item.preferredTime || '');
    setAdminNotes(item.adminNotes || '');
    setAssignedTo(item.assignedTo || '');
  }

  async function copyPublicBookingLink() {
    const bookingUrl = `${window.location.origin}/appointment`;

    try {
      if (navigator.clipboard?.writeText && window.isSecureContext) {
        await navigator.clipboard.writeText(bookingUrl);
      } else {
        // Fallback for browsers/environments without the Clipboard API.
        const temporaryInput = document.createElement('textarea');
        temporaryInput.value = bookingUrl;
        temporaryInput.setAttribute('readonly', '');
        temporaryInput.style.position = 'fixed';
        temporaryInput.style.opacity = '0';
        document.body.appendChild(temporaryInput);
        temporaryInput.select();
        const copied = document.execCommand('copy');
        temporaryInput.remove();

        if (!copied) {
          throw new Error('The browser could not copy the booking link.');
        }
      }

      setBookingLinkCopied(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Unable to copy the booking link. You can copy it manually: ${bookingUrl}`
          : 'Unable to copy the public booking link.'
      );
    }
  }

  useEffect(() => {
    if (!bookingLinkCopied) return;
    const timeoutId = window.setTimeout(() => setBookingLinkCopied(false), 2500);
    return () => window.clearTimeout(timeoutId);
  }, [bookingLinkCopied]);

  async function saveAppointment() {
    if (!editing) return;
    setSaving(true);
    setError('');
    try {
      const response = await fetch('/api/admin/appointments', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          id: editing._id,
          status: editStatus,
          scheduledDate: scheduledDate || null,
          scheduledTime,
          adminNotes,
          assignedTo,
        }),
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to save appointment.');
      setEditing(null);
      await loadAppointments(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save appointment.');
    } finally {
      setSaving(false);
    }
  }

  const statCards = [
    { label: 'Total requests', value: stats.total, icon: ClipboardList, tone: 'text-blue-300 bg-blue-500/10' },
    { label: 'Pending', value: stats.pending, icon: AlertCircle, tone: 'text-amber-300 bg-amber-500/10' },
    { label: 'Confirmed', value: stats.confirmed, icon: CheckCircle2, tone: 'text-emerald-300 bg-emerald-500/10' },
    { label: 'Rescheduled', value: stats.rescheduled, icon: CalendarDays, tone: 'text-violet-300 bg-violet-500/10' },
  ];

  return (
    <main className="min-h-screen bg-[#071327] p-4 text-slate-100 [color-scheme:dark] [&_input]:bg-[#0a1729] [&_input]:text-slate-100 [&_input]:placeholder:text-slate-500 [&_select]:bg-[#0a1729] [&_select]:text-slate-100 [&_textarea]:bg-[#0a1729] [&_textarea]:text-slate-100 [&_textarea]:placeholder:text-slate-500 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-300">F / Scheduling & tracking</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-50 sm:text-3xl">Appointments</h1>
            <p className="mt-2 text-sm text-slate-400">Review customer requests, confirm schedules, and track project appointments.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void copyPublicBookingLink()}
              className="inline-flex items-center gap-2 rounded-lg border border-blue-400/30 bg-[#0d1b2f] px-4 py-2.5 text-sm font-semibold text-blue-200 transition hover:border-blue-300/60 hover:bg-blue-500/10"
              title="Copy the public appointment booking link without leaving the admin dashboard"
            >
              {bookingLinkCopied ? <CheckCircle2 className="h-4 w-4 text-emerald-300" /> : <Copy className="h-4 w-4" />}
              {bookingLinkCopied ? 'Booking link copied!' : 'Copy Public Booking Link'}
            </button>
            <button type="button" onClick={() => void loadAppointments(true)} disabled={refreshing} className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-blue-500 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 hover:from-blue-500 hover:to-blue-400 disabled:opacity-60">
              <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </header>

        <section className="rounded-xl border border-blue-400/25 bg-gradient-to-r from-[#102746] to-[#0d1b2f] p-4 sm:p-5">
          <div className="flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg border border-blue-400/20 bg-blue-500/10 text-blue-300">
              <ClipboardList className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-100">Client submits. Admin reviews and confirms.</h2>
              <p className="mt-1 text-xs leading-6 text-slate-300">
                Customers submit appointment requests through the public website. Use this page to review each request, check availability, assign staff, and set the confirmed date and time. The system sends the customer an acknowledgment first, then a confirmation or rescheduling email when you update the appointment.
              </p>
              <p className="mt-2 text-[11px] leading-5 text-blue-200/80">
                For phone or walk-in bookings, an administrator may create an appointment on the customer’s behalf.
              </p>
            </div>
          </div>
        </section>

        {error && <div role="alert" className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}

        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {statCards.map((card) => {
            const Icon = card.icon;
            return <div key={card.label} className="rounded-xl border border-slate-700/80 bg-[#0d1b2f] p-4 shadow-sm">
              <div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-400">{card.label}</span><span className={`grid h-9 w-9 place-items-center rounded-lg ${card.tone}`}><Icon className="h-4 w-4" /></span></div>
              <p className="mt-3 text-2xl font-bold tabular-nums text-slate-50">{card.value}</p>
            </div>;
          })}
        </section>

        <section className="grid gap-5 xl:grid-cols-[1.05fr_0.95fr]">
          <div className="overflow-hidden rounded-xl border border-slate-700/80 bg-[#0d1b2f] shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-700/80 p-4 sm:p-5">
              <div><h2 className="font-bold text-slate-50">Calendar view</h2><p className="mt-1 text-xs text-slate-400">Dates use Philippine time (Asia/Manila).</p></div>
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => { if (!month) return; setMonth(shiftMonth(month, -1)); setSelectedDay(''); }} disabled={!month} aria-label="Previous month" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-700/80 hover:bg-slate-800/70 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
                <span className="min-w-32 text-center text-sm font-bold text-slate-100">{month ? monthLabel(month) : 'Loading calendar...'}</span>
                <button type="button" onClick={() => { if (!month) return; setMonth(shiftMonth(month, 1)); setSelectedDay(''); }} disabled={!month} aria-label="Next month" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-700/80 hover:bg-slate-800/70 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
                <button type="button" onClick={() => { const current = today || todayKey(); setToday(current); setMonth(current.slice(0, 7)); setSelectedDay(current); }} disabled={!today} className="rounded-lg border border-slate-700/80 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800/70 disabled:opacity-40">Today</button>
              </div>
            </div>
            <div className="grid grid-cols-7 border-b border-slate-800 bg-[#10223b] text-center text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => <div key={day} className="py-3">{day}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {calendarDays.map((day, index) => {
                if (!day) return <div key={`empty-${index}`} className="min-h-20 border-b border-r border-slate-800 bg-[#10223b]/55 sm:min-h-24" />;
                const key = `${month}-${String(day).padStart(2, '0')}`;
                const events = appointmentsByDay.get(key) || [];
                const active = selectedDay === key;
                return <button type="button" key={key} onClick={() => setSelectedDay(active ? '' : key)} className={`min-h-20 border-b border-r border-slate-800 p-1.5 text-left transition hover:bg-blue-500/10 sm:min-h-24 sm:p-2 ${active ? 'bg-blue-500/10 ring-2 ring-inset ring-blue-500' : 'bg-[#0d1b2f]'}`}>
                  <span className={`inline-grid h-6 w-6 place-items-center rounded-full text-xs font-semibold ${key === today ? 'bg-blue-600 text-white' : 'text-slate-200'}`}>{day}</span>
                  <div className="mt-1 space-y-1">
                    {events.slice(0, 2).map((event) => <span key={event._id} className={`block truncate rounded px-1 py-0.5 text-[9px] font-semibold ${statusStyles[event.status]}`}>{event.customerName}</span>)}
                    {events.length > 2 && <span className="block px-1 text-[9px] text-slate-400">+{events.length - 2} more</span>}
                  </div>
                </button>;
              })}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-2 border-t border-slate-800 px-4 py-3 text-[10px] text-slate-400">
              {(['pending', 'confirmed', 'rescheduled', 'completed', 'cancelled'] as Status[]).map((status) => <span key={status} className="inline-flex items-center gap-1.5"><i className={`h-2 w-2 rounded-full ${status === 'pending' ? 'bg-amber-500' : status === 'confirmed' ? 'bg-blue-500' : status === 'rescheduled' ? 'bg-violet-500' : status === 'completed' ? 'bg-emerald-500' : 'bg-slate-400'}`} />{statusLabels[status]}</span>)}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-700/80 bg-[#0d1b2f] shadow-sm">
            <div className="border-b border-slate-700/80 p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2"><div><h2 className="font-bold text-slate-50">{selectedDay ? formatDate(`${selectedDay}T04:00:00.000Z`) : 'Appointment requests'}</h2><p className="mt-1 text-xs text-slate-400">{selectedDay ? 'Selected calendar date' : 'All requests in the selected month'}</p></div>{selectedDay && <button type="button" onClick={() => setSelectedDay('')} className="text-xs font-semibold text-blue-300 hover:text-blue-200">Show all</button>}</div>
              <div className="mt-4 grid gap-2 sm:grid-cols-[1fr_140px]">
                <label className="relative block"><Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, reference, email..." className="w-full rounded-lg border border-slate-600 py-2.5 pl-9 pr-3 text-xs outline-none focus:border-blue-500" /></label>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-slate-600 bg-[#0d1b2f] px-3 py-2.5 text-xs outline-none focus:border-blue-500"><option value="all">All statuses</option>{(['pending', 'confirmed', 'rescheduled', 'completed', 'cancelled'] as Status[]).map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select>
              </div>
            </div>
            <div className="max-h-[520px] divide-y divide-slate-800 overflow-y-auto">
              {loading ? <div className="flex items-center justify-center gap-2 p-10 text-sm text-slate-400"><LoaderCircle className="h-4 w-4 animate-spin" /> Loading appointments...</div> : dayAppointments.length === 0 ? <div className="p-10 text-center"><CalendarDays className="mx-auto h-9 w-9 text-slate-300" /><p className="mt-3 text-sm font-semibold text-slate-200">No appointments found</p><p className="mt-1 text-xs text-slate-400">Requests will appear here when customers submit the appointment form.</p></div> : dayAppointments.map((item) => <button type="button" key={item._id} onClick={() => openEditor(item)} className="block w-full p-4 text-left transition hover:bg-slate-800/70 sm:p-5">
                <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-bold text-slate-50">{item.customerName}</p><p className="mt-0.5 truncate text-xs text-slate-400">{item.referenceNumber} · {typeLabels[item.appointmentType]}</p></div><span className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold ${statusStyles[item.status]}`}>{statusLabels[item.status]}</span></div>
                <p className="mt-2 line-clamp-1 text-xs font-semibold text-slate-200">{item.subject}</p>
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-400"><span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" />{formatDate(item.scheduledDate || item.requestedDate)}</span><span className="inline-flex items-center gap-1"><Clock3 className="h-3 w-3" />{item.scheduledTime || item.preferredTime}</span>{item.projectLocation && <span className="inline-flex items-center gap-1"><MapPin className="h-3 w-3" />{item.projectLocation}</span>}</div>
              </button>)}
            </div>
          </div>
        </section>
      </div>

      {editing && <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4" role="dialog" aria-modal="true" aria-labelledby="appointment-edit-title">
        <div className="my-8 w-full max-w-2xl rounded-2xl bg-[#0d1b2f] shadow-2xl">
          <div className="flex items-start justify-between border-b border-slate-700/80 p-5 sm:p-6"><div><p className="text-[10px] font-bold uppercase tracking-wider text-blue-300">{editing.referenceNumber}</p><h2 id="appointment-edit-title" className="mt-1 text-xl font-bold text-slate-50">Appointment details</h2></div><button type="button" onClick={() => setEditing(null)} aria-label="Close appointment details" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-700/80 text-slate-400 hover:bg-slate-800/70"><X className="h-4 w-4" /></button></div>
          <div className="grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
            <div className="sm:col-span-2"><p className="font-semibold text-slate-50">{editing.customerName}{editing.companyName ? ` · ${editing.companyName}` : ''}</p><p className="mt-1 text-xs text-slate-400">{editing.email} · {editing.contactNumber}</p><p className="mt-2 text-sm text-slate-200">{editing.subject}</p><p className="mt-1 whitespace-pre-wrap text-xs leading-5 text-slate-400">{editing.description}</p></div>
            <div className="sm:col-span-2 rounded-lg bg-[#10223b] p-3 text-xs text-slate-300"><p><strong>Type:</strong> {typeLabels[editing.appointmentType]}</p><p className="mt-1"><strong>Requested:</strong> {formatDate(editing.requestedDate)} at {editing.preferredTime}</p>{editing.projectLocation && <p className="mt-1"><strong>Location:</strong> {editing.projectLocation}</p>}</div>
            <label className="block text-sm font-medium text-slate-200">Status<select value={editStatus} onChange={(e) => setEditStatus(e.target.value as Status)} className="mt-2 w-full rounded-lg border border-slate-600 bg-[#0d1b2f] px-3 py-2.5 text-sm">{(['pending', 'confirmed', 'rescheduled', 'completed', 'cancelled'] as Status[]).map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}</select></label>
            <label className="block text-sm font-medium text-slate-200">Confirmed / updated date<input type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-600 px-3 py-2.5 text-sm" /></label>
            <label className="block text-sm font-medium text-slate-200">Confirmed / updated time<input type="time" value={scheduledTime} onChange={(e) => setScheduledTime(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-600 px-3 py-2.5 text-sm" /></label>
            <label className="block text-sm font-medium text-slate-200">Assigned staff<input value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} maxLength={120} placeholder="Staff / engineer name" className="mt-2 w-full rounded-lg border border-slate-600 px-3 py-2.5 text-sm" /></label>
            <label className="block text-sm font-medium text-slate-200 sm:col-span-2">Internal admin notes<textarea value={adminNotes} onChange={(e) => setAdminNotes(e.target.value)} rows={3} maxLength={3000} placeholder="Notes visible only in the admin dashboard" className="mt-2 w-full rounded-lg border border-slate-600 px-3 py-2.5 text-sm" /></label>
            <div className="flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end"><button type="button" onClick={() => setEditing(null)} className="rounded-lg border border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-200 hover:bg-slate-800/70">Close</button><button type="button" onClick={() => void saveAppointment()} disabled={saving} className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-blue-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 hover:from-blue-500 hover:to-blue-400 disabled:opacity-60">{saving ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}{saving ? 'Saving...' : 'Save changes'}</button></div>
          </div>
        </div>
      </div>}
    </main>
  );
}
