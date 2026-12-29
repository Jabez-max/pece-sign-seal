'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { CalendarDays, CheckCircle2, Clock3, LoaderCircle, MapPin, Send } from 'lucide-react';

const appointmentTypes = [
  { value: 'consultation', label: 'Project Consultation' },
  { value: 'site-inspection', label: 'Site Inspection' },
  { value: 'document-deadline', label: 'Engineering Document Submission Deadline' },
] as const;

function todayInManila() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date());
}

export default function AppointmentRequestForm() {
  const [today, setToday] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [reference, setReference] = useState('');

  useEffect(() => setToday(todayInManila()), []);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setError('');

    const form = event.currentTarget;
    const raw = new FormData(form);
    const payload = {
      ...Object.fromEntries(raw.entries()),
      privacyNoticeAcknowledged: raw.get('privacyNoticeAcknowledged') === 'true',
      marketingConsent: raw.get('marketingConsent') === 'true',
    };

    try {
      const response = await fetch('/api/public/appointments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to submit your appointment request.');
      }
      setReference(result.referenceNumber || 'Received');
      form.reset();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  if (reference) {
    return (
      <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center">
        <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-600" />
        <h2 className="mt-4 text-2xl font-bold text-slate-900">Request received!</h2>
        <p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600">
          Your appointment request is now pending review. Our team will contact you to confirm the schedule. Your preferred date and time are not confirmed until you receive confirmation.
        </p>
        <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-slate-500">Appointment reference</p>
        <p className="mt-1 text-xl font-bold tracking-wide text-blue-800">{reference}</p>
        <button type="button" onClick={() => setReference('')} className="mt-6 rounded-lg bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-700">
          Submit another request
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block text-sm font-medium text-slate-700">Full name *
          <input name="customerName" required minLength={2} maxLength={120} autoComplete="name" className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Company name
          <input name="companyName" maxLength={160} autoComplete="organization" className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Email address *
          <input name="email" type="email" required maxLength={254} autoComplete="email" className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Contact number *
          <input name="contactNumber" type="tel" required minLength={7} maxLength={30} autoComplete="tel" className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="block text-sm font-medium text-slate-700 sm:col-span-2">Appointment type *
          <select name="appointmentType" required defaultValue="consultation" className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100">
            {appointmentTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
          </select>
        </label>
        <label className="block text-sm font-medium text-slate-700 sm:col-span-2">Subject / project title *
          <input name="subject" required minLength={4} maxLength={160} placeholder="e.g. CCTV system project consultation" className="mt-2 w-full rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" />
        </label>
        <label className="block text-sm font-medium text-slate-700">Preferred date *
          <span className="relative mt-2 block">
            <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input name="preferredDate" type="date" required min={today || undefined} className="w-full rounded-lg border border-slate-300 py-3 pl-10 pr-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" />
          </span>
        </label>
        <label className="block text-sm font-medium text-slate-700">Preferred time *
          <span className="relative mt-2 block">
            <Clock3 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input name="preferredTime" type="time" required className="w-full rounded-lg border border-slate-300 py-3 pl-10 pr-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" />
          </span>
        </label>
        <label className="block text-sm font-medium text-slate-700 sm:col-span-2">Project location
          <span className="relative mt-2 block">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input name="projectLocation" maxLength={240} placeholder="City / project site address" className="w-full rounded-lg border border-slate-300 py-3 pl-10 pr-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" />
          </span>
        </label>
        <label className="block text-sm font-medium text-slate-700 sm:col-span-2">Project details / reason for appointment *
          <textarea name="description" required minLength={10} maxLength={3000} rows={5} placeholder="Briefly describe what you would like to discuss or inspect." className="mt-2 w-full resize-y rounded-lg border border-slate-300 px-4 py-3 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" />
        </label>
      </div>

      {/* Honeypot spam field */}
      <div aria-hidden="true" className="absolute -left-[10000px] top-auto h-px w-px overflow-hidden">
        <label>Leave this field empty<input name="website" tabIndex={-1} autoComplete="off" /></label>
      </div>

      {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      <div className="space-y-4 border-t border-slate-200 pt-5">
        <label className="flex items-start gap-3 text-xs leading-5 text-slate-600">
          <input type="checkbox" name="privacyNoticeAcknowledged" value="true" required className="mt-0.5 h-4 w-4 shrink-0 accent-blue-700" />
          <span>
            I acknowledge that I have read the{' '}
            <a href="/privacy-policy" target="_blank" rel="noreferrer" className="font-semibold text-blue-700 underline underline-offset-2">Privacy Policy</a>
            {' '}and understand how my information will be used to handle this appointment request.
          </span>
        </label>

        <label className="flex items-start gap-3 text-xs leading-5 text-slate-500">
          <input type="checkbox" name="marketingConsent" value="true" className="mt-0.5 h-4 w-4 shrink-0 accent-blue-700" />
          <span>I would also like to receive occasional promotional updates and service announcements from PECE Sign and Seal. This is optional and I may withdraw this choice later.</span>
        </label>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-xl text-xs leading-5 text-slate-500">Submitting this form sends an appointment request only. The schedule becomes confirmed after PECE Sign and Seal contacts you. Marketing consent is optional.</p>
          <button type="submit" disabled={loading || !today} className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-blue-700 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">
            {loading ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {loading ? 'Submitting...' : 'Submit Appointment Request'}
          </button>
        </div>
      </div>
    </form>
  );
}
