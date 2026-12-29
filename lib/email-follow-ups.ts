import { escapeEmailHtml, sendEmail } from '@/lib/email';

function escapeText(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}

function emailShell(title: string, body: string): string {
  return `<!doctype html>
<html lang="en">
  <body style="margin:0;padding:28px 14px;background:#f3f6fb;font-family:Arial,Helvetica,sans-serif;color:#172033;">
    <main style="max-width:620px;margin:0 auto;background:#ffffff;border:1px solid #e3e9f2;border-radius:12px;overflow:hidden;">
      <header style="padding:24px;background:#071327;color:#ffffff;">
        <h1 style="margin:0;font-size:21px;">PECE Sign and Seal</h1>
        <p style="margin:7px 0 0;color:#cbd5e1;font-size:12px;">pirma.elektronika</p>
      </header>
      <section style="padding:28px;line-height:1.7;">
        <h2 style="margin:0 0 18px;font-size:20px;color:#071327;">${title}</h2>
        ${body}
        <p style="margin:26px 0 0;">Best regards,<br><strong>PECE Sign and Seal | pirma.elektronika</strong></p>
      </section>
      <footer style="padding:16px 24px;background:#f8fafc;color:#64748b;font-size:11px;text-align:center;">
        Professional Electronics Engineering Solutions | Sign, Seal &amp; Technical Services
      </footer>
    </main>
  </body>
</html>`;
}

export async function sendInquiryFollowUp(input: {
  email: string;
  customerName: string;
  referenceNumber: string;
  serviceRequired?: string;
}) {
  const name = escapeEmailHtml(input.customerName);
  const reference = escapeEmailHtml(input.referenceNumber);
  const service = input.serviceRequired?.trim()
    ? `<p><strong>Service requested:</strong> ${escapeEmailHtml(input.serviceRequired)}</p>`
    : '';

  const html = emailShell(
    'An Update About Your Inquiry',
    `<p>Dear ${name},</p>
     <p>We are following up regarding your inquiry with PECE Sign and Seal | pirma.elektronika. Our team is reviewing your request and will contact you with the next steps.</p>
     ${service}
     <p><strong>Inquiry reference:</strong> ${reference}</p>
     <p>If you have already discussed this request with our team, please disregard this update. You may reply to this email if you have additional information.</p>`,
  );

  const text = [
    `Dear ${input.customerName},`,
    '',
    'We are following up regarding your inquiry with PECE Sign and Seal | pirma.elektronika. Our team is reviewing your request and will contact you with the next steps.',
    ...(input.serviceRequired?.trim() ? [`Service requested: ${input.serviceRequired}`] : []),
    `Inquiry reference: ${input.referenceNumber}`,
    '',
    'If you have already discussed this request with our team, please disregard this update. You may reply to this email if you have additional information.',
    '',
    'Best regards,',
    'PECE Sign and Seal | pirma.elektronika',
  ].join('\n');

  return sendEmail({
    to: input.email,
    subject: `Follow-up on Inquiry ${input.referenceNumber} - PECE Sign and Seal`,
    html,
    text,
    idempotencyKey: `customer-follow-up/inquiry/${input.referenceNumber}/day-2`,
  });
}

export async function sendQuotationFollowUp(input: {
  email: string;
  customerName: string;
  quotationNumber: string;
  inquiryReferenceNumber: string;
  totalAmount: number;
  currency?: string;
  validUntil?: Date | string | null;
}) {
  const currency = input.currency || 'PHP';
  const total = new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(input.totalAmount) ? input.totalAmount : 0);

  const validUntil = input.validUntil
    ? new Intl.DateTimeFormat('en-PH', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        timeZone: 'Asia/Manila',
      }).format(new Date(input.validUntil))
    : 'Not specified';

  const name = escapeEmailHtml(input.customerName);
  const quotation = escapeEmailHtml(input.quotationNumber);
  const inquiry = escapeEmailHtml(input.inquiryReferenceNumber);
  const safeTotal = escapeText(total);
  const safeValidUntil = escapeEmailHtml(validUntil);

  const html = emailShell(
    'Following Up on Your Quotation',
    `<p>Dear ${name},</p>
     <p>We would like to follow up on the quotation we sent you. Please let us know if you have had a chance to review it or if you need any clarification from our team.</p>
     <div style="margin:20px 0;padding:16px;background:#f1f5f9;border-radius:8px;">
       <p style="margin:4px 0;"><strong>Quotation reference:</strong> ${quotation}</p>
       <p style="margin:4px 0;"><strong>Inquiry reference:</strong> ${inquiry}</p>
       <p style="margin:4px 0;"><strong>Quotation total:</strong> ${safeTotal}</p>
       <p style="margin:4px 0;"><strong>Valid until:</strong> ${safeValidUntil}</p>
     </div>
     <p>If you have already responded to our quotation, please disregard this follow-up. You may reply to this email if you have questions or would like to discuss the proposal.</p>`,
  );

  const text = [
    `Dear ${input.customerName},`,
    '',
    'We would like to follow up on the quotation we sent you. Please let us know if you have had a chance to review it or if you need any clarification from our team.',
    '',
    `Quotation reference: ${input.quotationNumber}`,
    `Inquiry reference: ${input.inquiryReferenceNumber}`,
    `Quotation total: ${total}`,
    `Valid until: ${validUntil}`,
    '',
    'If you have already responded to our quotation, please disregard this follow-up. You may reply to this email if you have questions or would like to discuss the proposal.',
    '',
    'Best regards,',
    'PECE Sign and Seal | pirma.elektronika',
  ].join('\n');

  return sendEmail({
    to: input.email,
    subject: `Follow-up on Quotation ${input.quotationNumber} - PECE Sign and Seal`,
    html,
    text,
    idempotencyKey: `customer-follow-up/quotation/${input.quotationNumber}/day-3`,
  });
}
