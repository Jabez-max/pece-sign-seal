
'use client';

import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';

import {
  BadgeCheck,
  Search,
  ShieldCheck,
  FileCheck2,
  LoaderCircle,
  AlertCircle,
} from 'lucide-react';

interface PublicTransaction {
  id: string;
  referenceNumber: string;
  title: string;
  serviceCategory: string;
  publicSummary: string;
  completionDate: string | null;
  verificationStatus: 'verified';
  verifiedAt: string | null;
}

function formatDate(value: string | null) {
  if (!value) return '—';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return '—';

  return date.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

export default function PublicTransactionsSection() {
  const [transactions, setTransactions] =
    useState<PublicTransaction[]>([]);

  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);

  const [reference, setReference] = useState('');

  const [verifiedRecord, setVerifiedRecord] =
    useState<PublicTransaction | null>(null);

  const [verificationMessage, setVerificationMessage] =
    useState('');

  const [error, setError] = useState('');

  // ===========================================
  // LOAD PUBLISHED RECORDS
  // ===========================================

  useEffect(() => {
    let active = true;

    async function loadTransactions() {
      setLoading(true);
      setError('');

      try {
        const response = await fetch(
          '/api/public/transactions?limit=8',
          {
            method: 'GET',
            cache: 'no-store',
          }
        );

        const result = await response.json();

        if (!active) return;

        if (!response.ok || !result?.success) {
          throw new Error(
            result?.error || 'Unable to load transaction records.'
          );
        }

        setTransactions(
          Array.isArray(result.transactions)
            ? result.transactions
            : []
        );
      } catch (err) {
        if (!active) return;

        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load transaction records.'
        );
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadTransactions();

    return () => {
      active = false;
    };
  }, []);

  // ===========================================
  // VERIFY PUBLIC REFERENCE NUMBER
  // ===========================================

  async function handleVerify(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setSearching(true);
    setVerifiedRecord(null);
    setVerificationMessage('');

    try {
      const normalizedReference = reference
        .trim()
        .toUpperCase();

      if (!normalizedReference) {
        throw new Error('Enter a transaction reference number.');
      }

      const response = await fetch(
        `/api/public/transactions?reference=${encodeURIComponent(normalizedReference)}`,
        {
          method: 'GET',
          cache: 'no-store',
        }
      );

      const result = await response.json();

      if (!response.ok || !result?.success) {
        throw new Error(
          result?.error || 'Unable to verify this reference number.'
        );
      }

      setVerifiedRecord(result.transaction);

      setVerificationMessage(
        'This transaction reference has a verified public record.'
      );
    } catch (err) {
      setVerificationMessage(
        err instanceof Error
          ? err.message
          : 'Unable to verify transaction.'
      );
    } finally {
      setSearching(false);
    }
  }

  // ===========================================
  // PUBLIC UI
  // ===========================================

  return (
    <section
      id="transactions"
      className="relative overflow-hidden bg-[#071327] py-20 text-white sm:py-24"
    >
      <div className="pointer-events-none absolute inset-0 opacity-[0.08]">
        <div className="absolute -right-20 -top-20 h-80 w-80 rounded-full border border-blue-300" />
        <div className="absolute -right-10 -top-10 h-60 w-60 rounded-full border border-blue-300" />
        <div className="absolute -bottom-24 -left-20 h-96 w-96 rounded-full border border-blue-300" />
      </div>

      <div className="relative mx-auto max-w-7xl space-y-12 px-6 md:px-8">

        {/* HEADER */}
        <div className="max-w-3xl">

          <div className="mb-5 flex items-center gap-3">
            <span className="h-px w-10 bg-blue-400" />

            <span className="text-[10px] font-bold uppercase tracking-[0.22em] text-blue-300">
              05 / PROOF OF TRANSACTIONS
            </span>
          </div>

          <h2 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
            Verified work.
            <span className="block text-blue-300">
              Accountable service.
            </span>
          </h2>

          <p className="mt-5 max-w-2xl text-sm leading-7 text-slate-300">
            Review selected transaction references that have
            been verified and approved for public display.
            Each published record contains only authorized
            project information.
          </p>

        </div>

        {/* REFERENCE VERIFICATION */}
        <div className="grid gap-7 lg:grid-cols-[1fr_0.9fr]">

          <div className="rounded-2xl border border-white/10 bg-white/[0.05] p-6 sm:p-8">

            <div className="flex items-center gap-3">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-blue-500/15 text-blue-300">
                <ShieldCheck size={23} />
              </div>

              <div>
                <h3 className="font-bold text-white">
                  Transaction Verification
                </h3>

                <p className="mt-1 text-xs text-slate-400">
                  Check a PECE transaction reference.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleVerify}
              className="mt-6 space-y-3"
            >

              <label
                htmlFor="transaction-reference"
                className="block text-xs font-semibold text-slate-300"
              >
                Transaction Reference Number
              </label>

              <input
                id="transaction-reference"
                type="text"
                value={reference}
                onChange={(event) => {
                  setReference(event.target.value);
                  setVerifiedRecord(null);
                  setVerificationMessage('');
                }}
                placeholder="PECE-TX-YYYYMMDD-XXXXXX"
                maxLength={60}
                className="w-full rounded-lg border border-white/15 bg-[#0b1b34] px-4 py-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-blue-400"
              />

              <button
                type="submit"
                disabled={searching || !reference.trim()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                {searching ? (
                  <>
                    <LoaderCircle
                      size={16}
                      className="animate-spin"
                    />
                    Checking...
                  </>
                ) : (
                  <>
                    <Search size={16} />
                    Verify Reference
                  </>
                )}
              </button>
            </form>

            {verificationMessage && (
              <div
                className={`mt-5 rounded-lg border p-4 ${
                  verifiedRecord
                    ? 'border-emerald-400/30 bg-emerald-500/10'
                    : 'border-red-400/30 bg-red-500/10'
                }`}
                aria-live="polite"
              >
                <div className="flex items-start gap-2">
                  {verifiedRecord ? (
                    <BadgeCheck
                      size={18}
                      className="mt-0.5 shrink-0 text-emerald-300"
                    />
                  ) : (
                    <AlertCircle
                      size={18}
                      className="mt-0.5 shrink-0 text-red-300"
                    />
                  )}

                  <div>
                    <p
                      className={`text-xs font-semibold ${
                        verifiedRecord
                          ? 'text-emerald-300'
                          : 'text-red-300'
                      }`}
                    >
                      {verificationMessage}
                    </p>

                    {verifiedRecord && (
                      <div className="mt-3 space-y-2 text-xs text-slate-200">
                        <p>
                          **Reference:** {verifiedRecord.referenceNumber}
                        </p>

                        <p>
                          **Project:** {verifiedRecord.title}
                        </p>

                        <p>
                          **Service:** {verifiedRecord.serviceCategory}
                        </p>

                        <p>
                          **Completion:** {formatDate(verifiedRecord.completionDate)}
                        </p>

                        <span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-3 py-1 font-bold text-emerald-300">
                          <BadgeCheck size={13} />
                          VERIFIED
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}

          </div>

          {/* TRUST INFORMATION */}
          <div className="flex flex-col justify-center rounded-2xl border border-blue-400/20 bg-gradient-to-br from-blue-500/10 to-transparent p-6 sm:p-8">

            <div className="grid h-12 w-12 place-items-center rounded-xl bg-blue-400/15 text-blue-300">
              <FileCheck2 size={24} />
            </div>

            <h3 className="mt-5 text-xl font-bold">
              Public Record Integrity
            </h3>

            <p className="mt-3 text-sm leading-7 text-slate-300">
              Published records are subject to administrator
              verification and approval. Reference numbers
              identify selected public records and do not
              provide access to confidential transaction files.
            </p>

            <div className="mt-6 flex items-start gap-3 border-t border-white/10 pt-5">
              <ShieldCheck
                size={19}
                className="mt-0.5 shrink-0 text-blue-300"
              />

              <p className="text-xs leading-6 text-slate-400">
                Customer identities, payment details, signatures,
                and confidential engineering information are
                excluded from public transaction records.
              </p>
            </div>

          </div>
        </div>

        {/* PUBLIC RECORD LIST */}
        <div>

          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-end">

            <div>
              <h3 className="text-xl font-bold">
                Selected Verified Records
              </h3>

              <p className="mt-2 text-xs text-slate-400">
                Only records approved for public display are shown.
              </p>
            </div>

            <span className="text-xs font-semibold tracking-wide text-blue-300">
              {transactions.length} PUBLIC RECORDS
            </span>

          </div>

          {error && (
            <div className="rounded-lg border border-red-400/20 bg-red-500/10 px-4 py-3 text-sm text-red-200">
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] py-14 text-sm text-slate-400">
              <LoaderCircle size={19} className="animate-spin" />
              Loading verified records...
            </div>
          ) : transactions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] px-5 py-12 text-center">
              <FileCheck2
                size={32}
                className="mx-auto text-slate-500"
              />

              <h4 className="mt-4 font-semibold text-white">
                No public transaction records yet.
              </h4>

              <p className="mt-2 text-xs text-slate-400">
                Approved records will appear here once published by an administrator.
              </p>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">

              {transactions.map((item) => (
                <article
                  key={item.id}
                  className="group rounded-xl border border-white/10 bg-white/[0.04] p-5 transition duration-300 hover:-translate-y-1 hover:border-blue-400/40 hover:bg-white/[0.07]"
                >

                  <div className="flex items-start justify-between gap-3">

                    <span className="text-[10px] font-bold tracking-wide text-blue-300">
                      {item.referenceNumber}
                    </span>

                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/10 px-2.5 py-1 text-[9px] font-bold uppercase text-emerald-300">
                      <BadgeCheck size={12} />
                      Verified
                    </span>

                  </div>

                  <h4 className="mt-5 text-lg font-bold text-white">
                    {item.title}
                  </h4>

                  <p className="mt-2 text-xs font-semibold uppercase tracking-wider text-blue-300">
                    {item.serviceCategory}
                  </p>

                  <p className="mt-4 text-sm leading-6 text-slate-300">
                    {item.publicSummary}
                  </p>

                  <div className="mt-6 border-t border-white/10 pt-4">
                    <p className="text-[10px] uppercase tracking-wider text-slate-500">
                      Completion Date
                    </p>

                    <p className="mt-1 text-xs font-semibold text-slate-200">
                      {formatDate(item.completionDate)}
                    </p>
                  </div>

                </article>
              ))}

            </div>
          )}

        </div>

      </div>
    </section>
  );
}
