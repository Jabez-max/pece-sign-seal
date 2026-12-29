'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { ChangeEvent, FormEvent } from 'react';
import {
  Archive,
  CheckCircle2,
  FileCheck2,
  FileText,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
  X,
} from 'lucide-react';

type DocumentStatus = 'draft' | 'published' | 'archived';

type SampleDocument = {
  id: string;
  title: string;
  category: string;
  description: string;
  cloudinaryPublicId: string;
  fileFormat: 'pdf';
  fileSizeBytes: number;
  redactionConfirmed: boolean;
  redactionConfirmedAt: string | null;
  approvedForPublicDisplay: boolean;
  approvedAt: string | null;
  status: DocumentStatus;
  sortOrder: number;
  publishedAt: string | null;
  createdAt: string | null;
};

type FormState = {
  title: string;
  category: string;
  description: string;
  cloudinaryPublicId: string;
  fileSizeBytes: number;
  redactionConfirmed: boolean;
  approvedForPublicDisplay: boolean;
  status: DocumentStatus;
  sortOrder: number;
};

const emptyForm = (): FormState => ({
  title: '',
  category: '',
  description: '',
  cloudinaryPublicId: '',
  fileSizeBytes: 0,
  redactionConfirmed: false,
  approvedForPublicDisplay: false,
  status: 'draft',
  sortOrder: 0,
});

const statusClass: Record<DocumentStatus, string> = {
  draft: 'bg-amber-500/15 text-amber-300 ring-1 ring-inset ring-amber-400/25',
  published: 'bg-emerald-500/15 text-emerald-300 ring-1 ring-inset ring-emerald-400/25',
  archived: 'bg-slate-700/70 text-slate-200 ring-1 ring-inset ring-slate-600/70',
};

function formatFileSize(bytes: number) {
  if (!bytes) return 'Not uploaded';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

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

export default function AdminSampleDocumentsPage() {
  const router = useRouter();

  const [documents, setDocuments] = useState<SampleDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingDocument, setEditingDocument] = useState<SampleDocument | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    async function loadDocuments() {
      setLoading(true);
      setError('');

      try {
        const params = new URLSearchParams({ status: statusFilter });
        if (search.trim()) params.set('search', search.trim());

        const response = await fetch(
          `/api/admin/sample-documents?${params.toString()}`,
          {
            method: 'GET',
            credentials: 'include',
            cache: 'no-store',
            signal: controller.signal,
          }
        );

        const result = await response.json().catch(() => null);
        if (!active) return;

        if (response.status === 401) {
          router.replace('/admin/login');
          return;
        }

        if (!response.ok || !result?.success) {
          throw new Error(result?.error || 'Unable to load sample documents.');
        }

        setDocuments(Array.isArray(result.documents) ? result.documents : []);
      } catch (err) {
        if (!active || controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'Unable to load sample documents.');
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadDocuments();
    return () => {
      active = false;
      controller.abort();
    };
  }, [router, statusFilter, search, refreshKey]);

  function openCreateForm() {
    setEditingDocument(null);
    setForm(emptyForm());
    setError('');
    setSuccess('');
    setShowForm(true);
  }

  function openEditForm(document: SampleDocument) {
    setEditingDocument(document);
    setForm({
      title: document.title,
      category: document.category,
      description: document.description,
      cloudinaryPublicId: document.cloudinaryPublicId,
      fileSizeBytes: document.fileSizeBytes,
      redactionConfirmed: document.redactionConfirmed,
      approvedForPublicDisplay: document.approvedForPublicDisplay,
      status: document.status,
      sortOrder: document.sortOrder ?? 0,
    });
    setError('');
    setSuccess('');
    setShowForm(true);
  }

  function updateField<K extends keyof FormState>(field: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function handlePdfUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!form.redactionConfirmed) {
      setError('Confirm permanent redaction before uploading the sample PDF.');
      return;
    }

    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setError('Only PDF files are allowed.');
      return;
    }

    if (file.size < 1 || file.size > 10 * 1024 * 1024) {
      setError('The PDF must be no larger than 10 MB.');
      return;
    }

    setUploading(true);
    setError('');
    setSuccess('');

    try {
      const uploadData = new FormData();
      uploadData.append('file', file);
      uploadData.append('redactionConfirmed', 'true');

      const response = await fetch('/api/admin/sample-documents/upload', {
        method: 'POST',
        credentials: 'include',
        body: uploadData,
      });

      const result = await response.json().catch(() => null);

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result?.success || !result.asset?.publicId) {
        throw new Error(result?.error || 'PDF upload failed.');
      }

      setForm((current) => ({
        ...current,
        cloudinaryPublicId: result.asset.publicId,
        fileSizeBytes: Number(result.asset.fileSizeBytes ?? file.size),
        redactionConfirmed: true,
      }));

      setSuccess('PDF uploaded to protected Cloudinary storage. Save the record to finish.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to upload PDF.');
    } finally {
      setUploading(false);
    }
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError('');
    setSuccess('');

    if (!form.cloudinaryPublicId) {
      setError('Upload the sanitized PDF before saving the record.');
      return;
    }

    if (!form.redactionConfirmed) {
      setError('Confirm that the uploaded PDF is permanently redacted.');
      return;
    }

    if (form.status === 'published' && !form.approvedForPublicDisplay) {
      setError('Approve the sample document for public display before publishing.');
      return;
    }

    setSaving(true);

    const payload = {
      title: form.title.trim(),
      category: form.category.trim(),
      description: form.description.trim(),
      cloudinaryPublicId: form.cloudinaryPublicId,
      fileSizeBytes: Number(form.fileSizeBytes),
      redactionConfirmed: true,
      approvedForPublicDisplay: form.approvedForPublicDisplay,
      status: form.status,
      sortOrder: Number(form.sortOrder),
    };

    try {
      const isEditing = Boolean(editingDocument);
      const response = await fetch('/api/admin/sample-documents', {
        method: isEditing ? 'PATCH' : 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          isEditing ? { id: editingDocument!.id, ...payload } : payload
        ),
      });

      const result = await response.json().catch(() => null);

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result?.success) {
        throw new Error(result?.error || 'Unable to save sample document.');
      }

      setShowForm(false);
      setEditingDocument(null);
      setForm(emptyForm());
      setSuccess(isEditing ? 'Sample document updated successfully.' : 'Sample document created successfully.');
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save sample document.');
    } finally {
      setSaving(false);
    }
  }

  async function archiveDocument(document: SampleDocument) {
    const confirmed = window.confirm(`Archive "${document.title}"? It will no longer appear on the public homepage.`);
    if (!confirmed) return;

    setError('');
    setSuccess('');

    try {
      const response = await fetch('/api/admin/sample-documents', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: document.id, status: 'archived' }),
      });
      const result = await response.json().catch(() => null);

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result?.success) {
        throw new Error(result?.error || 'Unable to archive sample document.');
      }

      setSuccess('Sample document archived.');
      setRefreshKey((current) => current + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to archive sample document.');
    }
  }

  function refreshDocuments() {
    setRefreshing(true);
    setRefreshKey((current) => current + 1);
    window.setTimeout(() => setRefreshing(false), 500);
  }

  return (
    <main className="min-h-screen bg-[#050B16]">
      <header className="border-b border-t-2 border-slate-700/70 border-t-amber-400/60 bg-[#0B1729]">
        <div className="mx-auto flex max-w-[1450px] flex-col justify-between gap-4 px-5 py-5 sm:flex-row sm:items-center sm:px-8">
          <div>
            <h1 className="text-2xl font-bold text-white">Redacted Sample Documents</h1>
            <p className="mt-1 text-sm text-slate-400">Upload sanitized PDF copies and approve them before public release.</p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={refreshDocuments} disabled={refreshing || loading} className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-700/70 bg-[#0B1729] px-4 py-3 text-sm font-semibold text-slate-200 hover:bg-[#111F33] disabled:opacity-50">
              <RefreshCw size={16} className={refreshing ? 'animate-spin' : ''} /> Refresh
            </button>
            <button type="button" onClick={openCreateForm} className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-blue-500 px-5 py-3 text-sm font-semibold text-white hover:from-blue-500 hover:to-blue-400">
              <Plus size={17} /> Add Sample Document
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-[1450px] space-y-6 px-5 py-8 sm:px-8">
        {error && !showForm && <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}
        {success && <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">{success}</div>}

        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-4 text-xs leading-6 text-amber-200">
          <strong>Privacy reminder:</strong> Upload only a separate, sanitized copy. Do not upload original customer documents, IDs, payment records, signatures, passwords, access credentials, or confidential engineering plans. The confirmation is an administrator attestation; the system cannot inspect a PDF and guarantee that sensitive details have been removed.
        </div>

        <section className="rounded-xl border border-slate-700/70 bg-gradient-to-br from-[#0D1B30] to-[#091426] p-5 shadow-[0_18px_50px_rgba(0,0,0,0.22)]">
          <div className="flex flex-col gap-3 sm:flex-row">
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, category, or description..." className="w-full rounded-lg border border-slate-700/70 bg-[#0F1D31] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15" />
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="rounded-lg border border-slate-700/70 bg-[#0F1D31] px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15">
              <option className="bg-[#0F1D31] text-slate-100" value="all">All Statuses</option>
              <option className="bg-[#0F1D31] text-slate-100" value="draft">Draft</option>
              <option className="bg-[#0F1D31] text-slate-100" value="published">Published</option>
              <option className="bg-[#0F1D31] text-slate-100" value="archived">Archived</option>
            </select>
          </div>
        </section>

        {showForm && (
          <section className="rounded-xl border border-slate-700/70 bg-gradient-to-br from-[#0D1B30] to-[#091426] shadow-[0_18px_50px_rgba(0,0,0,0.22)]">
            <div className="flex items-center justify-between border-b border-slate-700/70 px-5 py-4">
              <div>
                <h2 className="font-bold text-white">{editingDocument ? 'Edit Sample Document' : 'Add Sample Document'}</h2>
                <p className="mt-1 text-xs text-slate-400">Only a permanently sanitized PDF copy may be uploaded.</p>
              </div>
              <button type="button" onClick={() => setShowForm(false)} className="grid h-9 w-9 place-items-center rounded-lg border border-slate-700/70 text-slate-400 hover:bg-[#111F33]" aria-label="Close form"><X size={17} /></button>
            </div>

            <form onSubmit={handleSave} className="space-y-6 p-5">
              {error && <div className="rounded-lg border border-red-400/30 bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</div>}
              {success && <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">{success}</div>}

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-200">Public Document Title *</label>
                  <input required minLength={3} maxLength={160} value={form.title} onChange={(event) => updateField('title', event.target.value)} placeholder="e.g. Sample Technical Specification" className="w-full rounded-lg border border-slate-700/70 bg-[#0F1D31] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15" />
                </div>
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-200">Document Category *</label>
                  <input required minLength={2} maxLength={100} value={form.category} onChange={(event) => updateField('category', event.target.value)} placeholder="e.g. Engineering Documentation" className="w-full rounded-lg border border-slate-700/70 bg-[#0F1D31] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15" />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-xs font-semibold text-slate-200">Public Description *</label>
                <textarea required minLength={10} maxLength={600} rows={3} value={form.description} onChange={(event) => updateField('description', event.target.value)} placeholder="Describe what this sample demonstrates. Do not include client or confidential project details." className="w-full rounded-lg border border-slate-700/70 bg-[#0F1D31] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15" />
              </div>

              <div className="rounded-xl border border-slate-700/70 p-4">
                <div className="flex items-start gap-3">
                  <FileText size={22} className="mt-0.5 text-blue-600" />
                  <div className="flex-1">
                    <h3 className="text-sm font-bold text-white">Sanitized PDF File</h3>
                    <p className="mt-1 text-xs leading-5 text-slate-400">PDF only, maximum 10 MB. Files are stored as authenticated Cloudinary assets, not public uploads.</p>
                  </div>
                </div>

                <div className="mt-4 rounded-lg border border-amber-400/30 bg-amber-500/10 p-4">
                  <label className="flex items-start gap-3">
                    <input type="checkbox" checked={form.redactionConfirmed} onChange={(event) => updateField('redactionConfirmed', event.target.checked)} className="mt-1 h-4 w-4 accent-blue-600" />
                    <span className="text-xs leading-5 text-slate-100">
                      <strong>Permanent redaction confirmed.</strong> I confirm that this exact PDF copy has been permanently redacted and does not contain personal information, customer identities, payment details, signatures, credentials, or confidential engineering information. The hidden information cannot be recovered by selecting text, copying content, removing an overlay, or inspecting PDF layers.
                    </span>
                  </label>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <label className={`inline-flex cursor-pointer items-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-blue-500 px-4 py-2.5 text-xs font-semibold text-white hover:from-blue-500 hover:to-blue-400 ${uploading || saving || !form.redactionConfirmed ? 'pointer-events-none opacity-50' : ''}`}>
                    {uploading ? <LoaderCircle size={15} className="animate-spin" /> : <UploadCloud size={15} />}
                    {uploading ? 'Uploading PDF...' : form.cloudinaryPublicId ? 'Replace PDF' : 'Choose PDF'}
                    <input type="file" accept="application/pdf,.pdf" className="sr-only" onChange={handlePdfUpload} disabled={uploading || saving || !form.redactionConfirmed} />
                  </label>
                  {form.cloudinaryPublicId ? (
                    <span className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-300"><CheckCircle2 size={15} /> Protected PDF uploaded · {formatFileSize(form.fileSizeBytes)}</span>
                  ) : (
                    <span className="text-xs text-slate-400">No PDF uploaded yet.</span>
                  )}
                </div>
              </div>

              <div className="rounded-xl border border-blue-400/30 bg-blue-500/10 p-4">
                <h3 className="text-sm font-bold text-white">Administrator Approval</h3>
                <label className="mt-3 flex items-start gap-3">
                  <input type="checkbox" checked={form.approvedForPublicDisplay} onChange={(event) => updateField('approvedForPublicDisplay', event.target.checked)} className="mt-1 h-4 w-4 accent-blue-600" />
                  <span className="text-xs leading-5 text-slate-200">I reviewed the public title, category, description, and uploaded redacted PDF, and approve this exact version for public display.</span>
                </label>
                <p className="mt-2 text-[10px] leading-5 text-blue-200">Changing public details or replacing the PDF will invalidate the previous approval unless the updated version is approved again.</p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-200">Publication Status</label>
                  <select value={form.status} onChange={(event) => updateField('status', event.target.value as DocumentStatus)} className="w-full rounded-lg border border-slate-700/70 bg-[#0F1D31] px-4 py-3 text-sm text-slate-100 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15">
                    <option className="bg-[#0F1D31] text-slate-100" value="draft">Draft</option>
                    <option className="bg-[#0F1D31] text-slate-100" value="published">Published</option>
                    <option className="bg-[#0F1D31] text-slate-100" value="archived">Archived</option>
                  </select>
                </div>
                <div>
                  <label className="mb-2 block text-xs font-semibold text-slate-200">Display Order</label>
                  <input type="number" min={0} max={100000} value={form.sortOrder} onChange={(event) => updateField('sortOrder', Number(event.target.value))} className="w-full rounded-lg border border-slate-700/70 bg-[#0F1D31] px-4 py-3 text-sm text-slate-100 placeholder:text-slate-500 outline-none transition focus:border-blue-400 focus:ring-2 focus:ring-blue-500/15" />
                </div>
              </div>

              <div className="flex flex-col-reverse justify-end gap-3 border-t border-slate-700/50 pt-5 sm:flex-row">
                <button type="button" onClick={() => setShowForm(false)} className="rounded-lg border border-slate-700/70 px-5 py-3 text-sm font-semibold text-slate-300 hover:bg-[#111F33]">Cancel</button>
                <button type="submit" disabled={saving || uploading} className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-blue-500 px-6 py-3 text-sm font-semibold text-white hover:from-blue-500 hover:to-blue-400 disabled:opacity-50">
                  {saving ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                  {saving ? 'Saving...' : 'Save Sample Document'}
                </button>
              </div>
            </form>
          </section>
        )}

        <section className="overflow-hidden rounded-xl border border-slate-700/70 bg-gradient-to-br from-[#0D1B30] to-[#091426] shadow-[0_18px_50px_rgba(0,0,0,0.22)]">
          <div className="flex items-center justify-between border-b border-slate-700/70 px-5 py-4">
            <div>
              <h2 className="font-bold text-white">Sample Document Records</h2>
              <p className="mt-1 text-xs text-slate-400">Manage approval and publication of sanitized PDFs.</p>
            </div>
            <span className="rounded-full bg-blue-500/10 px-3 py-1 text-xs font-semibold text-blue-300">{documents.length} shown</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left">
              <thead className="bg-[#111F33]">
                <tr className="border-b border-slate-700/70 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <th className="px-5 py-4">Document</th>
                  <th className="px-5 py-4">File</th>
                  <th className="px-5 py-4">Redaction</th>
                  <th className="px-5 py-4">Approval</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Updated</th>
                  <th className="px-5 py-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/60">
                {loading ? (
                  <tr><td colSpan={7} className="px-5 py-14 text-center"><LoaderCircle size={26} className="mx-auto animate-spin text-blue-600" /><p className="mt-3 text-sm text-slate-400">Loading sample documents...</p></td></tr>
                ) : documents.length === 0 ? (
                  <tr><td colSpan={7} className="px-5 py-14 text-center"><FileText size={34} className="mx-auto text-slate-300" /><p className="mt-3 font-semibold text-slate-200">No sample documents found.</p><p className="mt-1 text-xs text-slate-400">Upload your first sanitized sample PDF.</p></td></tr>
                ) : documents.map((document) => (
                  <tr key={document.id} className="hover:bg-[#111F33]">
                    <td className="px-5 py-4">
                      <strong className="block text-sm text-slate-100">{document.title}</strong>
                      <span className="mt-1 block text-[10px] text-slate-400">{document.category}</span>
                    </td>
                    <td className="px-5 py-4 text-xs text-slate-300">PDF · {formatFileSize(document.fileSizeBytes)}</td>
                    <td className="px-5 py-4">{document.redactionConfirmed ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300"><ShieldCheck size={14} /> Confirmed</span> : <span className="text-xs text-red-600">Not confirmed</span>}</td>
                    <td className="px-5 py-4">{document.approvedForPublicDisplay ? <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-300"><CheckCircle2 size={14} /> Approved</span> : <span className="text-xs text-amber-300">Awaiting approval</span>}</td>
                    <td className="px-5 py-4"><span className={`inline-flex rounded-full px-3 py-1 text-[10px] font-bold uppercase ${statusClass[document.status]}`}>{document.status}</span></td>
                    <td className="px-5 py-4 text-xs text-slate-400">{formatDate(document.createdAt)}</td>
                    <td className="px-5 py-4">
                      <div className="flex items-center justify-end gap-2">
                        <button type="button" onClick={() => openEditForm(document)} title="Edit Sample Document" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-700/70 text-slate-300 hover:border-blue-400/50 hover:bg-blue-500/10 hover:text-blue-300"><Pencil size={15} /></button>
                        {document.status !== 'archived' && <button type="button" onClick={() => archiveDocument(document)} title="Archive Sample Document" className="grid h-9 w-9 place-items-center rounded-lg border border-slate-700/70 text-amber-600 hover:border-amber-400/50 hover:bg-amber-500/10"><Archive size={15} /></button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
