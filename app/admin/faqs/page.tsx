'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CircleHelp,
  Eye,
  EyeOff,
  LoaderCircle,
  Pencil,
  RefreshCw,
  Save,
  Trash2,
  X,
} from 'lucide-react';

type FAQStatus = 'draft' | 'published';
type FAQItem = {
  id: string;
  question: string;
  answer: string;
  category: string;
  status: FAQStatus;
  sortOrder: number;
  createdAt: string | null;
  updatedAt: string | null;
};
type FAQForm = {
  question: string;
  answer: string;
  category: string;
  status: FAQStatus;
  sortOrder: string;
};

const EMPTY_FORM: FAQForm = {
  question: '',
  answer: '',
  category: 'General',
  status: 'draft',
  sortOrder: '0',
};

export default function AdminFAQsPage() {
  const [faqs, setFaqs] = useState<FAQItem[]>([]);
  const [form, setForm] = useState<FAQForm>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const loadFAQs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/faqs', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });
      const result = await response.json();
      if (response.status === 401) throw new Error('Administrator session required. Please sign in again.');
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to load FAQs.');
      setFaqs(Array.isArray(result.faqs) ? result.faqs : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load FAQs.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadFAQs();
  }, [loadFAQs]);

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setError('');
  }

  function startEdit(faq: FAQItem) {
    setEditingId(faq.id);
    setForm({
      question: faq.question,
      answer: faq.answer,
      category: faq.category,
      status: faq.status,
      sortOrder: String(faq.sortOrder),
    });
    setNotice('');
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');

    const payload = {
      question: form.question.trim(),
      answer: form.answer.trim(),
      category: form.category.trim() || 'General',
      status: form.status,
      sortOrder: Number(form.sortOrder || 0),
    };

    try {
      const response = await fetch('/api/admin/faqs', {
        method: editingId ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editingId ? { id: editingId, ...payload } : payload),
      });
      const result = await response.json();
      if (response.status === 401) throw new Error('Administrator session required. Please sign in again.');
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to save FAQ.');
      setNotice(editingId ? 'FAQ updated successfully.' : 'FAQ created successfully.');
      resetForm();
      await loadFAQs();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save FAQ.');
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(faq: FAQItem) {
    const confirmed = window.confirm(`Delete this FAQ?\n\n${faq.question}`);
    if (!confirmed) return;

    setDeletingId(faq.id);
    setError('');
    setNotice('');
    try {
      const response = await fetch(`/api/admin/faqs?id=${encodeURIComponent(faq.id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      const result = await response.json();
      if (response.status === 401) throw new Error('Administrator session required. Please sign in again.');
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to delete FAQ.');
      setNotice('FAQ deleted successfully.');
      if (editingId === faq.id) resetForm();
      await loadFAQs();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Unable to delete FAQ.');
    } finally {
      setDeletingId(null);
    }
  }

  const publishedCount = faqs.filter((faq) => faq.status === 'published').length;
  const draftCount = faqs.length - publishedCount;

  return (
    <main className="min-h-screen space-y-6 bg-gradient-to-br from-[#D7E5F5] via-[#E5EEF8] to-[#C9D9EC] p-5 md:p-8">
      <div className="flex flex-col gap-4 rounded-2xl border border-[#1D3C65] bg-gradient-to-r from-[#071327] via-[#10284A] to-[#174477] p-5 shadow-lg shadow-blue-950/15 sm:flex-row sm:items-center sm:justify-between md:p-6">
        <div>
          <div className="flex items-center gap-2 text-blue-200">
            <CircleHelp size={19} />
            <span className="text-[10px] font-extrabold uppercase tracking-[0.2em]">Customer Responses</span>
          </div>
          <h1 className="mt-2 text-2xl font-extrabold text-white">Frequently Asked Questions</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-300">Create, edit, publish, and organize the questions shown on the public FAQ page.</p>
        </div>
        <button type="button" onClick={() => void loadFAQs()} disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-white/20 disabled:opacity-50">
          <RefreshCw size={15} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-[#F0F6FF] to-[#DCEBFA] p-4 shadow-sm"><p className="text-xs font-bold text-[#315477]">Total FAQs</p><p className="mt-2 text-2xl font-extrabold text-[#10284A]">{faqs.length}</p></div>
        <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-[#ECF9F1] to-[#D5F0E0] p-4 shadow-sm"><p className="text-xs font-bold text-emerald-800">Published</p><p className="mt-2 text-2xl font-extrabold text-emerald-800">{publishedCount}</p></div>
        <div className="rounded-xl border border-amber-200 bg-gradient-to-br from-[#FFF7E8] to-[#FBE8C5] p-4 shadow-sm"><p className="text-xs font-bold text-amber-800">Drafts</p><p className="mt-2 text-2xl font-extrabold text-amber-800">{draftCount}</p></div>
      </div>

      {(error || notice) && (
        <div className={`rounded-lg border px-4 py-3 text-sm ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-700'}`}>
          {error || notice}
        </div>
      )}

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section className="rounded-xl border border-[#BDD1E8] bg-gradient-to-br from-[#E4EEF9] to-[#D5E3F2] p-5 shadow-md shadow-blue-950/5 md:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">{editingId ? 'Edit FAQ' : 'Add a FAQ'}</h2>
              <p className="mt-1 text-xs text-slate-500">Only Published questions appear on the public website.</p>
            </div>
            {editingId && <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 text-xs font-bold text-slate-500 hover:text-slate-900"><X size={14} /> Cancel edit</button>}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-700">Question</span>
              <input required minLength={8} maxLength={240} value={form.question} onChange={(event) => setForm((current) => ({ ...current, question: event.target.value }))} placeholder="e.g. How can I request a quotation?" className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-700">Answer</span>
              <textarea required minLength={8} maxLength={5000} rows={7} value={form.answer} onChange={(event) => setForm((current) => ({ ...current, answer: event.target.value }))} placeholder="Write a clear answer for customers..." className="w-full resize-y rounded-lg border border-slate-300 px-3 py-3 text-sm leading-6 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-700">Category</span>
                <input required maxLength={60} value={form.category} onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))} placeholder="General, Services, Quotations..." className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-bold text-slate-700">Display Order</span>
                <input type="number" min="0" max="9999" step="1" value={form.sortOrder} onChange={(event) => setForm((current) => ({ ...current, sortOrder: event.target.value }))} className="w-full rounded-lg border border-slate-300 px-3 py-3 text-sm outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100" />
              </label>
            </div>
            <label className="block">
              <span className="mb-1.5 block text-xs font-bold text-slate-700">Publication Status</span>
              <select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as FAQStatus }))} className="w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100">
                <option value="draft">Draft — hidden from public</option>
                <option value="published">Published — visible to public</option>
              </select>
            </label>
            <button type="submit" disabled={saving} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60">
              {saving ? <LoaderCircle size={17} className="animate-spin" /> : <Save size={17} />}
              {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add FAQ'}
            </button>
          </form>
        </section>

        <section className="rounded-xl border border-[#B5CAE2] bg-gradient-to-br from-[#E3EDF8] to-[#D2E1F1] p-5 shadow-md shadow-blue-950/5 md:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">FAQ Entries</h2>
              <p className="mt-1 text-xs text-slate-500">Sorted by display order, then most recently updated.</p>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-600">{faqs.length} total</span>
          </div>

          {loading ? (
            <div className="flex min-h-48 items-center justify-center gap-2 text-sm text-slate-500"><LoaderCircle size={18} className="animate-spin" /> Loading FAQs...</div>
          ) : faqs.length === 0 ? (
            <div className="mt-5 rounded-lg border border-dashed border-[#AFC4DC] bg-white/55 px-5 py-12 text-center">
              <CircleHelp size={30} className="mx-auto text-slate-300" />
              <p className="mt-3 text-sm font-bold text-slate-700">No FAQs have been added yet.</p>
              <p className="mt-1 text-xs text-slate-500">Use the form to create the first question and answer.</p>
            </div>
          ) : (
            <div className="mt-5 space-y-3">
              {faqs.map((faq) => (
                <article key={faq.id} className="rounded-lg border border-[#D4E0ED] bg-white/90 p-4 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wide ${faq.status === 'published' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}`}>
                          {faq.status === 'published' ? <Eye size={12} /> : <EyeOff size={12} />}{faq.status}
                        </span>
                        <span className="text-[10px] font-semibold text-slate-400">{faq.category} · Order {faq.sortOrder}</span>
                      </div>
                      <h3 className="mt-2 text-sm font-bold leading-6 text-slate-900">{faq.question}</h3>
                      <p className="mt-2 line-clamp-3 whitespace-pre-line text-xs leading-6 text-slate-500">{faq.answer}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <button type="button" onClick={() => startEdit(faq)} aria-label="Edit FAQ" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-600 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"><Pencil size={15} /></button>
                      <button type="button" onClick={() => void handleDelete(faq)} disabled={deletingId === faq.id} aria-label="Delete FAQ" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-200 text-slate-500 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600 disabled:opacity-50">{deletingId === faq.id ? <LoaderCircle size={15} className="animate-spin" /> : <Trash2 size={15} />}</button>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

      <div className="rounded-xl border border-[#D6B66A] bg-gradient-to-r from-[#FFF5DC] to-[#F8E9C7] p-4 text-xs leading-6 text-[#5C4518] shadow-sm">
        <strong>Publishing reminder:</strong> Verify service scope, document requirements, fees, and processing statements with the responsible PECE personnel before publishing. Do not state that sign-and-seal work is automatic; it remains subject to review and authorization by the responsible professional.
      </div>
    </main>
  );
}
