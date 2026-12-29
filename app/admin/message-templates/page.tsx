'use client';

import { useCallback, useEffect, useMemo, useState, useRef, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Info,
  LoaderCircle,
  Mail,
  RefreshCw,
  Save,
  Send,
} from 'lucide-react';

type EmailTemplate = {
  id: string;
  key: string;
  label: string;
  description: string;
  subject: string;
  body: string;
  allowedVariables: string[];
  updatedAt: string | null;
};

const SAMPLE_VALUES: Record<string, string> = {
  customerName: 'Alex Customer',
  referenceNumber: 'PECE-20261226-ABC123',
  quotationNumber: 'PECE-Q-20261226-ABC123',
  inquiryReferenceNumber: 'PECE-20261226-ABC123',
  validUntil: 'January 15, 2027',
  requestedDate: 'January 10, 2027',
  preferredTime: '10:00 AM - 11:00 AM',
  scheduledDate: 'January 10, 2027',
  scheduledTime: '10:00 AM',
  previousScheduledDate: 'January 9, 2027',
  previousScheduledTime: '9:00 AM',
};

function previewTemplate(value: string) {
  return value.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, key: string) =>
    SAMPLE_VALUES[key] ?? `[${key}]`
  );
}

export default function AdminMessageTemplatesPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [selectedKey, setSelectedKey] = useState('inquiry_acknowledgment');
  const selectedKeyRef = useRef('inquiry_acknowledgment');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const selectedTemplate = useMemo(
    () => templates.find((template) => template.key === selectedKey) ?? null,
    [templates, selectedKey]
  );

  const loadTemplates = useCallback(async () => {
    setLoading(true);
    setError('');

    try {
      const response = await fetch('/api/admin/email-templates', {
        method: 'GET',
        credentials: 'include',
        cache: 'no-store',
      });
      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to load message templates.');
      }

      const records = Array.isArray(result.templates) ? result.templates : [];
      setTemplates(records);

      const active = records.find((item: EmailTemplate) => item.key === selectedKeyRef.current) ?? records[0];
      if (active) {
        selectedKeyRef.current = active.key;
        setSelectedKey(active.key);
        setSubject(active.subject);
        setBody(active.body);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'Unable to load message templates.');
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    void loadTemplates();
  }, [loadTemplates]);

  function selectTemplate(template: EmailTemplate) {
    selectedKeyRef.current = template.key;
    setSelectedKey(template.key);
    setSubject(template.subject);
    setBody(template.body);
    setNotice('');
    setError('');
  }

  function restoreCurrentTemplate() {
    if (!selectedTemplate) return;
    setSubject(selectedTemplate.subject);
    setBody(selectedTemplate.body);
    setNotice('');
    setError('');
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedTemplate) return;

    setSaving(true);
    setError('');
    setNotice('');

    try {
      const response = await fetch('/api/admin/email-templates', {
        method: 'PATCH',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key: selectedKey, subject, body }),
      });
      const result = await response.json();

      if (response.status === 401) {
        router.replace('/admin/login');
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to save message template.');
      }

      setNotice('Message template saved successfully.');
      await loadTemplates();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Unable to save message template.');
    } finally {
      setSaving(false);
    }
  }

  const previewSubject = previewTemplate(subject);
  const previewBody = previewTemplate(body);

  return (
    <main className="min-h-screen bg-gradient-to-br from-[#dce7f3] via-[#e8eef6] to-[#d5e2f0] p-5 md:p-8">
      <div className="mx-auto max-w-[1500px] space-y-6">
        <header className="flex flex-col gap-4 rounded-2xl border border-[#17365d]/15 bg-gradient-to-r from-[#071327] to-[#12345a] p-6 text-white shadow-lg md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2 text-blue-200">
              <Mail size={18} />
              <span className="text-[10px] font-extrabold uppercase tracking-[0.22em]">Automated Customer Responses</span>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold">Editable Message Templates</h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-300">
              Update the subject and message wording used by automated customer emails.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadTemplates()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </header>

        {(error || notice) && (
          <div className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${error ? 'border-red-200 bg-red-50 text-red-700' : 'border-emerald-200 bg-emerald-50 text-emerald-800'}`}>
            {notice && <CheckCircle2 size={17} className="mt-0.5 shrink-0" />}
            <span>{error || notice}</span>
          </div>
        )}

        <div className="grid items-start gap-6 xl:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="rounded-2xl border border-slate-300/80 bg-[#d4e1ef] p-4 shadow-sm">
            <h2 className="px-2 pb-3 text-xs font-extrabold uppercase tracking-[0.16em] text-[#17365d]">Available Templates</h2>
            {loading ? (
              <div className="flex min-h-40 items-center justify-center gap-2 text-sm text-slate-600">
                <LoaderCircle size={18} className="animate-spin" /> Loading templates...
              </div>
            ) : (
              <nav className="space-y-2">
                {templates.map((template) => (
                  <button
                    key={template.key}
                    type="button"
                    onClick={() => selectTemplate(template)}
                    className={`w-full rounded-xl border p-3 text-left transition ${selectedKey === template.key ? 'border-blue-700 bg-blue-700 text-white shadow-md' : 'border-slate-300 bg-[#edf3f9] text-slate-800 hover:border-blue-400 hover:bg-white'}`}
                  >
                    <span className="block text-sm font-bold">{template.label}</span>
                    <span className={`mt-1 block text-[11px] leading-5 ${selectedKey === template.key ? 'text-blue-100' : 'text-slate-500'}`}>
                      {template.description}
                    </span>
                  </button>
                ))}
              </nav>
            )}
          </aside>

          <div className="space-y-6">
            {selectedTemplate && (
              <form onSubmit={handleSave} className="rounded-2xl border border-slate-300 bg-[#eaf1f8] p-5 shadow-sm md:p-6">
                <div className="mb-5 flex flex-col gap-2 border-b border-slate-300 pb-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <h2 className="text-lg font-extrabold text-[#102a48]">{selectedTemplate.label}</h2>
                    <p className="mt-1 text-xs leading-5 text-slate-600">{selectedTemplate.description}</p>
                  </div>
                  <span className="w-fit rounded-full border border-blue-200 bg-blue-100 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wide text-blue-800">Email template</span>
                </div>

                <label className="mb-5 block">
                  <span className="mb-2 block text-xs font-bold text-slate-700">Email Subject</span>
                  <input
                    required
                    maxLength={180}
                    value={subject}
                    onChange={(event) => setSubject(event.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="Enter email subject..."
                  />
                </label>

                <label className="mb-4 block">
                  <span className="mb-2 block text-xs font-bold text-slate-700">Message Body</span>
                  <textarea
                    required
                    minLength={10}
                    maxLength={8000}
                    rows={12}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                    className="w-full resize-y rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm leading-7 text-slate-900 outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                    placeholder="Write the email message..."
                  />
                </label>

                <div className="mb-5 rounded-xl border border-blue-200 bg-blue-50 p-4">
                  <div className="flex items-start gap-2">
                    <Info size={16} className="mt-0.5 shrink-0 text-blue-700" />
                    <div>
                      <p className="text-xs font-extrabold text-blue-900">Available placeholders</p>
                      <p className="mt-1 text-[11px] leading-5 text-blue-800">
                        Copy these exactly, including the double curly braces. They are replaced with actual customer or transaction information when the email is generated.
                      </p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {selectedTemplate.allowedVariables.map((variable) => (
                          <code key={variable} className="rounded-md border border-blue-200 bg-white px-2 py-1 text-[11px] font-semibold text-blue-800">{'{{' + variable + '}}'}</code>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <button
                    type="submit"
                    disabled={saving || loading}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-blue-700 px-5 py-3 text-sm font-bold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving ? <LoaderCircle size={17} className="animate-spin" /> : <Save size={17} />}
                    {saving ? 'Saving...' : 'Save Template'}
                  </button>
                  <button
                    type="button"
                    onClick={restoreCurrentTemplate}
                    disabled={saving}
                    className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                  >
                    Restore Saved Version
                  </button>
                </div>
              </form>
            )}

            {selectedTemplate && (
              <section className="overflow-hidden rounded-2xl border border-slate-300 bg-white shadow-sm">
                <div className="flex items-center gap-2 border-b border-slate-200 bg-[#dbe7f3] px-5 py-4">
                  <Send size={16} className="text-blue-700" />
                  <div>
                    <h2 className="text-sm font-extrabold text-[#102a48]">Preview</h2>
                    <p className="mt-0.5 text-[11px] text-slate-600">Sample values only. This preview does not send an email.</p>
                  </div>
                </div>
                <div className="space-y-4 p-5">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Subject</p>
                    <p className="mt-1 text-sm font-bold text-slate-900">{previewSubject}</p>
                  </div>
                  <div className="border-t border-slate-100 pt-4">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Message</p>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-slate-700">{previewBody}</p>
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs leading-6 text-amber-950">
          <strong>Important:</strong> This page edits the saved subject and message text. The automated email functions must be connected to these saved records before changes affect outgoing messages. The structured quotation and appointment details remain generated by the application.
        </div>
      </div>
    </main>
  );
}
