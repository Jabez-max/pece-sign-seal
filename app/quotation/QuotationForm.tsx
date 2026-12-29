'use client';

import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  FileUp,
  LoaderCircle,
  Upload,
} from 'lucide-react';

interface QuotationFormProps {
  preselectedService?: string;
}

const standardServices = [
  'PECE Sign and Seal',
  'Electronics Engineering Plans',
  'FDAS Engineering',
  'CCTV Engineering Plans',
  'Telecommunications Engineering',
  'LAN Network Design',
  'Fiber Optic Engineering',
  'Other / Not Sure',
];

const fieldClassName =
  'w-full rounded-xl border border-[#294563] bg-[#071a30] px-4 py-3 text-sm text-slate-100 shadow-inner outline-none transition placeholder:text-slate-500 hover:border-[#3b6288] focus:border-cyan-400 focus:ring-2 focus:ring-cyan-400/20';

const labelClassName =
  'mb-2 block text-xs font-semibold tracking-wide text-slate-200';

const helperClassName =
  'mt-2 block text-[11px] leading-5 text-slate-400';

export default function QuotationForm({
  preselectedService = '',
}: QuotationFormProps) {
  const normalizedPreselection = preselectedService.trim().slice(0, 120);

  const [loading, setLoading] = useState(false);
  const [selectedService, setSelectedService] = useState(
    normalizedPreselection
  );
  const [errorMessage, setErrorMessage] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [fileName, setFileName] = useState('');

  // Keep the selected service in sync when navigation changes the URL query.
  useEffect(() => {
    setSelectedService(normalizedPreselection);
  }, [normalizedPreselection]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setLoading(true);
    setErrorMessage('');
    setReferenceNumber('');

    const form = event.currentTarget;
    const formData = new FormData(form);

    try {
      const response = await fetch('/api/inquiries', {
        method: 'POST',
        body: formData,
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || 'Unable to submit your inquiry.'
        );
      }

      setReferenceNumber(result.referenceNumber);
      form.reset();
      setFileName('');

      // Restore the service selected from the service detail page.
      setSelectedService(normalizedPreselection);
    } catch (error) {
      setErrorMessage(
        error instanceof Error
          ? error.message
          : 'Something went wrong. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  }

  function handleSubmitAnotherInquiry() {
    setErrorMessage('');
    setFileName('');
    setSelectedService(normalizedPreselection);
    setReferenceNumber('');
  }

  const hasCustomService =
    selectedService.length > 0 &&
    !standardServices.includes(selectedService);

  return (
    <form
      className="space-y-7 rounded-2xl border border-[#1d3a59] bg-[#0b1b32] p-5 shadow-[0_18px_55px_rgba(2,10,24,0.28)] sm:p-7"
      onSubmit={handleSubmit}
    >
      {referenceNumber ? (
        <div
          className="rounded-2xl border border-emerald-400/30 bg-[#0d2635] px-5 py-10 text-center shadow-inner sm:px-8"
          role="status"
        >
          <div className="mx-auto grid h-16 w-16 place-items-center rounded-full border border-emerald-400/30 bg-emerald-400/10 text-emerald-300">
            <CheckCircle2 size={38} />
          </div>

          <h3 className="mt-5 text-xl font-bold text-white sm:text-2xl">
            Inquiry Submitted Successfully!
          </h3>

          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-slate-300">
            Thank you for contacting PECE Sign and Seal.
            Your project inquiry has been recorded.
          </p>

          <span className="mt-7 block text-[10px] font-bold uppercase tracking-[0.18em] text-cyan-300">
            Your Inquiry Reference Number
          </span>

          <strong className="mt-2 inline-block break-all rounded-xl border border-[#315574] bg-[#071a30] px-5 py-3 text-lg font-bold tracking-wide text-white shadow-inner sm:text-xl">
            {referenceNumber}
          </strong>

          <p className="mx-auto mt-4 max-w-md text-xs leading-6 text-slate-400">
            Please save this reference number for your future communications with the team.
          </p>

          <button
            type="button"
            className="mt-7 inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-blue-950/30 transition hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-cyan-300 focus:ring-offset-2 focus:ring-offset-[#0d2635]"
            onClick={handleSubmitAnotherInquiry}
          >
            Submit Another Inquiry
            <ArrowRight size={17} />
          </button>
        </div>
      ) : (
        <>
          {/* Honeypot anti-spam field */}
          <div
            className="honeypot absolute left-[-10000px] top-auto h-px w-px overflow-hidden"
            aria-hidden="true"
          >
            <label>
              Website
              <input
                type="text"
                name="website"
                tabIndex={-1}
                autoComplete="off"
              />
            </label>
          </div>

          <div className="space-y-5">
            <div className="flex items-center gap-3 border-b border-[#294563] pb-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-cyan-400/20 bg-cyan-400/10 text-xs font-bold text-cyan-300">
                01
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">Customer Information</h3>
                <p className="mt-1 text-[11px] text-slate-400">Tell us how we can contact you.</p>
              </div>
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div>
                <label htmlFor="fullName" className={labelClassName}>
                  Full Name <span className="text-amber-300">*</span>
                </label>
                <input
                  id="fullName"
                  name="fullName"
                  type="text"
                  placeholder="Enter your full name"
                  autoComplete="name"
                  maxLength={100}
                  required
                  className={fieldClassName}
                />
              </div>

              <div>
                <label htmlFor="companyName" className={labelClassName}>
                  Company Name
                </label>
                <input
                  id="companyName"
                  name="companyName"
                  type="text"
                  placeholder="Company or organization (optional)"
                  maxLength={120}
                  className={fieldClassName}
                />
              </div>

              <div>
                <label htmlFor="email" className={labelClassName}>
                  Email Address <span className="text-amber-300">*</span>
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  placeholder="name@example.com"
                  autoComplete="email"
                  maxLength={160}
                  required
                  className={fieldClassName}
                />
              </div>

              <div>
                <label htmlFor="contactNumber" className={labelClassName}>
                  Contact Number <span className="text-amber-300">*</span>
                </label>
                <input
                  id="contactNumber"
                  name="contactNumber"
                  type="tel"
                  placeholder="+63 9XX XXX XXXX"
                  autoComplete="tel"
                  maxLength={30}
                  required
                  className={fieldClassName}
                />
              </div>
            </div>
          </div>

          <div className="space-y-5 border-t border-[#294563] pt-7">
            <div className="flex items-center gap-3 border-b border-[#294563] pb-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-cyan-400/20 bg-cyan-400/10 text-xs font-bold text-cyan-300">
                02
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">Project Requirements</h3>
                <p className="mt-1 text-[11px] text-slate-400">Share the details of your engineering project.</p>
              </div>
            </div>

            <div className="grid gap-5">
              <div>
                <label htmlFor="serviceRequired" className={labelClassName}>
                  Service Required <span className="text-amber-300">*</span>
                </label>

                <select
                  id="serviceRequired"
                  name="serviceRequired"
                  value={selectedService}
                  onChange={(event) => setSelectedService(event.target.value)}
                  required
                  className={`${fieldClassName} appearance-none`}
                >
                  <option value="" disabled className="bg-[#071a30] text-slate-400">
                    Select a service
                  </option>

                  {hasCustomService && (
                    <option value={selectedService} className="bg-[#071a30] text-slate-100">
                      {selectedService}
                    </option>
                  )}

                  {standardServices.map((service) => (
                    <option key={service} value={service} className="bg-[#071a30] text-slate-100">
                      {service}
                    </option>
                  ))}
                </select>

                <small className={helperClassName}>
                  {normalizedPreselection
                    ? 'The service was preselected from the service page. You may change it if needed.'
                    : 'Final service availability and project scope will be confirmed by the team.'}
                </small>
              </div>

              <div>
                <label htmlFor="projectLocation" className={labelClassName}>
                  Project Location <span className="text-amber-300">*</span>
                </label>
                <input
                  id="projectLocation"
                  name="projectLocation"
                  type="text"
                  placeholder="City, Province or complete project location"
                  maxLength={180}
                  required
                  className={fieldClassName}
                />
              </div>

              <div>
                <label htmlFor="projectDescription" className={labelClassName}>
                  Project Description <span className="text-amber-300">*</span>
                </label>
                <textarea
                  id="projectDescription"
                  name="projectDescription"
                  rows={6}
                  placeholder="Describe your project, technical requirements, scope, and other important details..."
                  maxLength={4000}
                  minLength={10}
                  required
                  className={`${fieldClassName} min-h-[150px] resize-y leading-6`}
                />
                <small className={helperClassName}>
                  Minimum 10 characters. Maximum 4,000 characters.
                </small>
              </div>

              <div>
                <label htmlFor="preferredSchedule" className={labelClassName}>
                  Preferred Schedule
                </label>
                <input
                  id="preferredSchedule"
                  name="preferredSchedule"
                  type="datetime-local"
                  className={`${fieldClassName} [color-scheme:dark]`}
                />
                <small className={helperClassName}>
                  Optional. Your preferred consultation or project coordination schedule.
                </small>
              </div>
            </div>
          </div>

          <div className="space-y-5 border-t border-[#294563] pt-7">
            <div className="flex items-center gap-3 border-b border-[#294563] pb-4">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-cyan-400/20 bg-cyan-400/10 text-xs font-bold text-cyan-300">
                03
              </span>
              <div>
                <h3 className="text-sm font-bold text-white">Supporting Documents</h3>
                <p className="mt-1 text-[11px] text-slate-400">Attach relevant project files, when available.</p>
              </div>
            </div>

            <div className="rounded-2xl border border-dashed border-[#3a6287] bg-[#071a30]/80 p-5 text-center transition hover:border-cyan-400/70 hover:bg-[#0d2743] sm:p-7">
              <input
                id="attachment"
                name="attachment"
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                className="sr-only"
                onChange={(event) =>
                  setFileName(event.target.files?.[0]?.name ?? '')
                }
              />

              <label htmlFor="attachment" className="flex cursor-pointer flex-col items-center">
                <div className="grid h-14 w-14 place-items-center rounded-2xl border border-cyan-400/20 bg-cyan-400/10 text-cyan-300">
                  <FileUp size={25} />
                </div>

                <strong className="mt-4 max-w-full break-all text-sm font-semibold text-white">
                  {fileName || 'Upload Project Documents'}
                </strong>

                <span className="mt-3 inline-flex items-center gap-2 rounded-lg border border-[#355b7d] bg-[#102b48] px-4 py-2 text-xs font-semibold text-cyan-200 transition hover:border-cyan-400/60 hover:text-white">
                  <Upload size={13} />
                  Choose a file
                </span>

                <small className="mt-3 text-[10px] text-slate-400">
                  PDF, JPG, or PNG · Maximum 10 MB
                </small>
              </label>
            </div>

            <p className="text-[11px] leading-5 text-slate-400">
              Only upload files that you are authorized to share. Avoid sending unnecessary personal or confidential information.
            </p>
          </div>

          {errorMessage && (
            <div
              className="rounded-xl border border-red-400/30 bg-red-950/40 px-4 py-3 text-sm leading-6 text-red-200"
              role="alert"
            >
              {errorMessage}
            </div>
          )}

          <div className="space-y-4 border-t border-[#294563] pt-6">
            <label className="flex items-start gap-3 text-[11px] leading-5 text-slate-300">
              <input
                type="checkbox"
                name="privacyNoticeAcknowledged"
                value="true"
                required
                className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-500"
              />
              <span>
                I acknowledge that I have read the{' '}
                <a href="/privacy-policy" target="_blank" rel="noreferrer" className="font-semibold text-cyan-300 underline underline-offset-2">Privacy Policy</a>
                {' '}and understand how my information will be used to handle this inquiry and related service communications.
              </span>
            </label>

            <label className="flex items-start gap-3 text-[11px] leading-5 text-slate-400">
              <input
                type="checkbox"
                name="marketingConsent"
                value="true"
                className="mt-0.5 h-4 w-4 shrink-0 accent-cyan-500"
              />
              <span>
                I would also like to receive occasional promotional updates and service announcements from PECE Sign and Seal. This is optional and I may withdraw this choice later.
              </span>
            </label>

            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="max-w-md text-[11px] leading-5 text-slate-400">
                The marketing choice is optional and is not required to submit your inquiry.
              </p>
              <button
                type="submit"
                className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 px-7 py-3.5 text-sm font-bold text-white shadow-lg shadow-blue-950/40 transition hover:-translate-y-0.5 hover:brightness-110 focus:outline-none focus:ring-2 focus:ring-cyan-300 focus:ring-offset-2 focus:ring-offset-[#0b1b32] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
                disabled={loading}
              >
                {loading ? (
                  <>
                    <LoaderCircle size={18} className="animate-spin" />
                    Submitting...
                  </>
                ) : (
                  <>
                    Submit Inquiry
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
            </div>
          </div>
        </>
      )}
    </form>
  );
}
