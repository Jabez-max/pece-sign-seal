'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw, ShieldCheck, LoaderCircle, Ban, CheckCircle2, CalendarClock } from 'lucide-react';

type ConsentRecord = {
  id: string;
  formType: 'inquiry' | 'appointment';
  referenceNumber: string;
  privacyNoticeVersion: string;
  privacyNoticeAcknowledgedAt: string | null;
  marketingConsent: boolean;
  marketingConsentAt: string | null;
  marketingConsentWithdrawnAt: string | null;
  createdAt: string | null;
};

function displayDate(value: string | null) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-PH', { timeZone: 'Asia/Manila', dateStyle: 'medium', timeStyle: 'short' });
}

export default function PrivacyConsentsPage() {
  const router = useRouter();
  const [records, setRecords] = useState<ConsentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadRecords = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/privacy-consents', { cache: 'no-store', credentials: 'include' });
      if (response.status === 401) { router.replace('/admin/login'); return; }
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to load records.');
      setRecords(result.records ?? []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load privacy records.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => { void loadRecords(); }, [loadRecords]);

  async function withdraw(record: ConsentRecord) {
    const confirmed = window.confirm(`Withdraw marketing consent for the customer linked to ${record.referenceNumber}? This will turn off matching consent records for the same email address.`);
    if (!confirmed) return;

    setBusyId(record.id);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/admin/privacy-consents', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ id: record.id, action: 'withdraw_marketing' }),
      });
      if (response.status === 401) { router.replace('/admin/login'); return; }
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to withdraw consent.');
      setNotice(result.message || 'Consent withdrawn.');
      await loadRecords();
    } catch (withdrawError) {
      setError(withdrawError instanceof Error ? withdrawError.message : 'Unable to withdraw consent.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-5 text-slate-800 md:p-8">
      <div className="mx-auto max-w-6xl space-y-6">
        <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-700">Administration / Security & Compliance</p>
            <h1 className="mt-1 text-2xl font-bold text-slate-950">Privacy & Consent Records</h1>
            <p className="mt-1 text-sm text-slate-500">Review privacy notice acknowledgments and optional marketing choices submitted through public forms.</p>
          </div>
          <button type="button" onClick={() => void loadRecords()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-slate-100 disabled:opacity-50">
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </header>

        <div className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm leading-6 text-blue-950">
          These records document the privacy notice version shown at submission and the customer's optional marketing choice. An acknowledgment is not a blanket consent to every kind of processing. Use the withdrawal action when a customer asks to stop consent-based marketing.
        </div>

        {error && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {notice && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-200 p-4">
            <div className="flex items-center gap-2"><ShieldCheck className="text-blue-700" size={18} /><h2 className="font-bold text-slate-900">Latest submissions</h2></div>
            <span className="text-xs text-slate-500">Showing up to 500 records</span>
          </div>
          {loading ? (
            <div className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500"><LoaderCircle className="animate-spin" size={18} /> Loading privacy records…</div>
          ) : records.length === 0 ? (
            <div className="p-12 text-center"><CalendarClock className="mx-auto mb-3 text-slate-300" size={30} /><p className="font-semibold text-slate-700">No privacy records yet</p><p className="mt-1 text-xs text-slate-500">New records appear when an inquiry or appointment is submitted with the privacy notice acknowledgment.</p></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500"><tr><th className="px-4 py-3">Reference</th><th className="px-4 py-3">Form</th><th className="px-4 py-3">Notice</th><th className="px-4 py-3">Acknowledged</th><th className="px-4 py-3">Marketing</th><th className="px-4 py-3 text-right">Action</th></tr></thead>
                <tbody>
                  {records.map((record) => (
                    <tr key={record.id} className="border-t border-slate-100">
                      <td className="px-4 py-4 font-semibold text-slate-800">{record.referenceNumber}</td>
                      <td className="px-4 py-4 capitalize text-slate-600">{record.formType}</td>
                      <td className="px-4 py-4 text-slate-600">v{record.privacyNoticeVersion}</td>
                      <td className="px-4 py-4 text-xs text-slate-500">{displayDate(record.privacyNoticeAcknowledgedAt)}</td>
                      <td className="px-4 py-4">
                        {record.marketingConsent ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"><CheckCircle2 size={13} /> Opted in</span> : <span className="text-xs text-slate-500">Not opted in</span>}
                        {record.marketingConsentWithdrawnAt && <span className="mt-1 block text-[10px] text-amber-700">Withdrawn {displayDate(record.marketingConsentWithdrawnAt)}</span>}
                      </td>
                      <td className="px-4 py-4 text-right">
                        {record.marketingConsent ? <button type="button" onClick={() => void withdraw(record)} disabled={busyId === record.id} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">{busyId === record.id ? <LoaderCircle className="animate-spin" size={13} /> : <Ban size={13} />} Withdraw</button> : <span className="text-xs text-slate-400">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <p className="text-xs leading-5 text-slate-500">For customer requests, verify the requester and the relevant records before making changes. This page does not replace the business's privacy request-handling procedure or approved retention schedule.</p>
      </div>
    </main>
  );
}
