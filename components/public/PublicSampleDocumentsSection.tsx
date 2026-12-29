'use client';

import { useEffect, useState } from 'react';
import {
  Download,
  FileCheck2,
  FileText,
  LoaderCircle,
  ShieldCheck,
} from 'lucide-react';

type PublicSampleDocument = {
  id: string;
  title: string;
  category: string;
  description: string;
  fileFormat: 'pdf';
  fileSizeBytes: number;
  downloadUrl: string;
  publishedAt: string | null;
};

function formatFileSize(bytes: number) {
  if (!Number.isFinite(bytes) || bytes <= 0) return 'PDF';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB PDF`;
}

export default function PublicSampleDocumentsSection() {
  const [documents, setDocuments] = useState<PublicSampleDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function loadDocuments() {
      setLoading(true);
      setError('');

      try {
        const response = await fetch('/api/public/sample-documents', {
          method: 'GET',
          cache: 'no-store',
          signal: controller.signal,
        });

        const result = await response.json().catch(() => null);

        if (!response.ok || !result?.success) {
          throw new Error(result?.error || 'Unable to load sample documents.');
        }

        setDocuments(Array.isArray(result.documents) ? result.documents : []);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(
          err instanceof Error ? err.message : 'Unable to load sample documents.'
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadDocuments();

    return () => controller.abort();
  }, []);

  return (
    <section
      id="sample-documents"
      className="relative overflow-hidden bg-[#071327] px-5 py-20 text-white sm:px-8 lg:py-24"
    >
      <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full border border-blue-300/10" />
      <div className="pointer-events-none absolute -right-12 -top-12 h-56 w-56 rounded-full border border-blue-300/10" />

      <div className="relative mx-auto max-w-7xl">
        <div className="mb-10 max-w-3xl">
          <div className="mb-5 flex items-center gap-3 text-[10px] font-bold tracking-[0.22em] text-blue-300">
            <span className="h-px w-9 bg-blue-400" />
            06 / REDACTED SAMPLE DOCUMENTS
          </div>

          <h2 className="text-3xl font-bold leading-tight sm:text-4xl">
            Clear documentation.
            <br />
            <span className="text-blue-300">Protected information.</span>
          </h2>

          <p className="mt-5 max-w-2xl text-sm leading-7 text-slate-300">
            Browse selected sample documents prepared for public reference. Only
            administrator-approved, permanently redacted PDF copies are made available.
          </p>
        </div>

        <div className="mb-8 flex items-start gap-3 rounded-xl border border-blue-300/15 bg-white/[0.04] p-4 sm:p-5">
          <ShieldCheck className="mt-0.5 shrink-0 text-blue-300" size={21} />
          <p className="text-xs leading-6 text-slate-300">
            Personal details, customer identities, payment information,
            signatures, access credentials, and confidential engineering details
            must be removed from sample copies before publication.
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-5 py-14 text-sm text-slate-300">
            <LoaderCircle className="animate-spin" size={20} />
            Loading approved sample documents...
          </div>
        ) : error ? (
          <div className="rounded-xl border border-red-400/20 bg-red-400/10 px-5 py-6 text-sm text-red-200">
            {error}
          </div>
        ) : documents.length === 0 ? (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] px-5 py-12 text-center">
            <FileText className="mx-auto text-blue-300" size={34} />
            <h3 className="mt-4 text-lg font-bold">No public sample documents yet</h3>
            <p className="mx-auto mt-2 max-w-xl text-sm leading-6 text-slate-400">
              Approved sample PDFs will appear here after the administrator
              confirms redaction and publication approval.
            </p>
          </div>
        ) : (
          <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
            {documents.map((document) => (
              <article
                key={document.id}
                className="flex h-full flex-col rounded-xl border border-white/10 bg-white/[0.04] p-5 transition hover:-translate-y-1 hover:border-blue-300/30 hover:bg-white/[0.06]"
              >
                <div className="mb-5 flex items-center justify-between">
                  <div className="grid h-12 w-12 place-items-center rounded-xl bg-blue-500/15 text-blue-300">
                    <FileCheck2 size={23} />
                  </div>
                  <span className="rounded-full border border-emerald-400/20 bg-emerald-400/10 px-3 py-1 text-[9px] font-bold tracking-wider text-emerald-300">
                    APPROVED SAMPLE
                  </span>
                </div>

                <p className="text-[10px] font-bold uppercase tracking-[0.15em] text-blue-300">
                  {document.category}
                </p>

                <h3 className="mt-2 text-lg font-bold text-white">
                  {document.title}
                </h3>

                <p className="mt-3 flex-1 text-sm leading-6 text-slate-400">
                  {document.description}
                </p>

                <div className="mt-6 flex items-center justify-between gap-3 border-t border-white/10 pt-4">
                  <span className="text-[10px] text-slate-500">
                    {formatFileSize(document.fileSizeBytes)}
                  </span>

                  <a
                    href={document.downloadUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-blue-500 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-300"
                  >
                    <Download size={14} />
                    View Sample PDF
                  </a>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
