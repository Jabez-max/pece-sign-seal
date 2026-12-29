import Link from 'next/link';

const sections = [
  {
    title: '1. Who is responsible for your personal data?',
    body: [
      'This website is operated under the name PECE Sign and Seal | pirma.elektronika. The personal information controller is [INSERT THE REGISTERED LEGAL NAME OF THE BUSINESS OR RESPONSIBLE PERSON].',
      'For privacy questions or requests, contact [INSERT THE APPROVED PRIVACY CONTACT EMAIL] or [INSERT THE APPROVED BUSINESS ADDRESS / CONTACT DETAILS]. These details must be completed and verified by the business before the website is launched publicly.',
    ],
  },
  {
    title: '2. What information may be collected?',
    body: [
      'Depending on the service you request, we may collect your name, company or organization, email address, contact number, project location, service requirements, project description, preferred appointment schedule, quotation details, transaction and invoice records, payment status, and files you choose to upload.',
      'We may also process technical and security information needed to operate the website, prevent spam, protect accounts, and investigate misuse. This may include request metadata and a protected or hashed network identifier used by rate-limiting controls.',
    ],
  },
  {
    title: '3. Why do we use the information?',
    body: [
      'We use submitted information to respond to inquiries, assess project requirements, prepare quotations, arrange and manage appointments, coordinate engineering services, maintain transaction and payment records, provide requested customer communications, protect the website, and meet applicable legal or record-keeping obligations.',
      'We send marketing or promotional communications only where the business has an appropriate lawful basis. Where consent is used, the optional marketing checkbox is separate from the inquiry or appointment request and is not pre-selected.',
    ],
  },
  {
    title: '4. How is information stored and protected?',
    body: [
      'Customer records are stored in the business database. Supporting inquiry and payment documents are intended to be stored in restricted, authenticated cloud storage and made available only to authorized administrators. Administrative access is protected by authentication and access controls.',
      'The website uses service providers to support database hosting, private file storage, email delivery, and website hosting. Current integrations include MongoDB Atlas, Cloudinary, and Resend. The production hosting provider and the configured data-region locations must be confirmed by the business before publication.',
      'No website can guarantee absolute security. The business should maintain access controls, backups, retention procedures, and an incident-response process appropriate to the information it handles.',
    ],
  },
  {
    title: '5. Who may receive the information?',
    body: [
      'Information may be accessed by authorized personnel who need it to handle your request. It may also be processed by service providers acting on the business’s instructions, such as database, cloud-storage, email-delivery, and website-hosting providers. Information may be disclosed where required by law or to establish, exercise, or defend legal claims.',
      'The business should confirm the applicable provider contracts, locations, and any cross-border processing before this notice is approved. Personal information is not intended to be sold.',
    ],
  },
  {
    title: '6. How long is information kept?',
    body: [
      '[THE BUSINESS MUST INSERT ITS APPROVED RETENTION PERIODS OR A CLEAR RETENTION SCHEDULE FOR INQUIRIES, APPOINTMENTS, QUOTATIONS, CONTRACTS, INVOICES, PAYMENT RECORDS, AND UPLOADED DOCUMENTS.]',
      'Records should be kept only for as long as necessary for the stated purpose, applicable legal or regulatory requirements, legitimate business needs, or the establishment, exercise, or defense of legal claims. When no longer needed, records should be securely deleted or anonymized according to the approved retention schedule.',
    ],
  },
  {
    title: '7. Marketing choices and withdrawal',
    body: [
      'You may submit an inquiry or appointment request without opting in to marketing. The optional marketing checkbox is unchecked by default. If you choose it, the system records the form reference, notice version, and time of the recorded choice.',
      'You may ask the business to stop using your information for consent-based marketing by contacting [INSERT THE APPROVED PRIVACY CONTACT EMAIL]. The business should act on a valid withdrawal request and update its marketing records. Withdrawal does not affect processing already carried out before the request, nor processing that may continue under another lawful basis where permitted by law.',
    ],
  },
  {
    title: '8. Your privacy rights',
    body: [
      'Subject to the Data Privacy Act of 2012 and applicable rules, you may have rights to be informed, access your personal data, object to certain processing, request correction, request erasure or blocking where applicable, seek damages, data portability where applicable, and lodge a complaint with the National Privacy Commission.',
      'To make a request, contact [INSERT THE APPROVED PRIVACY CONTACT EMAIL]. The business may need to verify your identity and the relevant inquiry, appointment, or transaction reference before acting on the request.',
    ],
  },
  {
    title: '9. Cookies and website operation',
    body: [
      'The website may use necessary session or security technologies to support administrator sign-in, protect forms, maintain website functionality, and prevent misuse. If optional analytics or advertising technologies are activated, the business should update this notice to identify them and explain the choices available to visitors.',
    ],
  },
  {
    title: '10. Updates to this notice',
    body: [
      'We may update this notice when website features, service providers, or data-processing practices change. The current notice version is 1.0. Material changes should be reviewed and communicated before the updated processing begins, as applicable.',
    ],
  },
];

export default function PrivacyPolicyPage() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-12 text-slate-800 sm:px-6 lg:py-16">
      <article className="mx-auto max-w-4xl rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
        <Link href="/" className="text-sm font-semibold text-blue-700 hover:underline">← Back to PECE Sign and Seal</Link>
        <p className="mt-8 text-xs font-bold uppercase tracking-[0.2em] text-blue-700">PECE Sign and Seal | pirma.elektronika</p>
        <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">Privacy Policy and Privacy Notice</h1>
        <p className="mt-3 text-sm text-slate-500">Version 1.0 · Effective date: [INSERT APPROVED EFFECTIVE DATE]</p>

        <div className="mt-7 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-6 text-amber-950">
          <strong>Business review required before public launch.</strong> This draft contains clearly marked business details and retention information that must be completed and verified by the responsible business owner or privacy officer. Do not publish it as a finalized policy while these placeholders remain.
        </div>

        <p className="mt-8 text-sm leading-7 text-slate-600">
          This notice explains how PECE Sign and Seal | pirma.elektronika may collect, use, store, and disclose personal information when you browse the website, submit an inquiry or appointment request, request a quotation, coordinate a project, or make a payment. It is intended to be read together with the choices shown on the forms.
        </p>

        <div className="mt-8 space-y-8">
          {sections.map((section) => (
            <section key={section.title}>
              <h2 className="text-lg font-bold text-slate-900">{section.title}</h2>
              <div className="mt-2 space-y-3">
                {section.body.map((paragraph) => (
                  <p key={paragraph} className="text-sm leading-7 text-slate-600">{paragraph}</p>
                ))}
              </div>
            </section>
          ))}
        </div>

        <div className="mt-10 border-t border-slate-200 pt-6 text-sm text-slate-500">
          For information about your rights, you may also visit the <a className="font-semibold text-blue-700 hover:underline" href="https://privacy.gov.ph/" target="_blank" rel="noreferrer">National Privacy Commission</a> website. This website notice should be checked against the business’s actual practices and approved by its responsible privacy contact before production use.
        </div>
      </article>
    </main>
  );
}
