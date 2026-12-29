import { Resend } from 'resend';
import {
  emailTemplateBodyToHtml,
  getRenderedEmailTemplate,
} from '@/lib/email-template-renderer';

// =====================================================
// PECE SIGN AND SEAL EMAIL SERVICE
// =====================================================

let resendClient: Resend | null = null;

function getResendClient(): Resend {
  const apiKey = process.env.RESEND_API_KEY;

  if (!apiKey) {
    throw new Error('RESEND_API_KEY_NOT_CONFIGURED');
  }

  if (!resendClient) {
    resendClient = new Resend(apiKey);
  }

  return resendClient;
}

// =====================================================
// SHARED TYPES AND HELPERS
// =====================================================

interface SendEmailOptions {
  to: string | string[];
  subject: string;
  html: string;
  text?: string;
  replyTo?: string;
  idempotencyKey?: string;
}

export function escapeEmailHtml(value: string): string {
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

function formatEmailMoney(amount: number, currency = 'PHP') {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(amount) ? amount : 0);
}

// =====================================================
// SEND EMAIL
// =====================================================

export async function sendEmail(
  options: SendEmailOptions
): Promise<{ id: string | null }> {
  const from = process.env.RESEND_FROM_EMAIL;

  if (!from) {
    throw new Error('RESEND_FROM_EMAIL_NOT_CONFIGURED');
  }

  if (
    !options.to ||
    !options.subject.trim() ||
    !options.html.trim()
  ) {
    throw new Error('INVALID_EMAIL_INFORMATION');
  }

  const resend = getResendClient();

  const emailOptions = {
    from,
    to: options.to,
    subject: options.subject,
    html: options.html,
    ...(options.text ? { text: options.text } : {}),
    ...(options.replyTo ? { replyTo: options.replyTo } : {}),
  };

  const { data, error } = options.idempotencyKey
    ? await resend.emails.send(emailOptions, {
        idempotencyKey: options.idempotencyKey,
      })
    : await resend.emails.send(emailOptions);

  if (error) {
    console.error('Resend email error:', error);
    throw new Error(`EMAIL_SEND_FAILED: ${error.message}`);
  }

  return {
    id: data?.id ?? null,
  };
}

// =====================================================
// INQUIRY ACKNOWLEDGMENT EMAIL
// =====================================================

export async function sendInquiryAcknowledgment(input: {
  email: string;
  customerName: string;
  referenceNumber: string;
}) {
  const template = await getRenderedEmailTemplate('inquiry_acknowledgment', {
    customerName: input.customerName,
    referenceNumber: input.referenceNumber,
  });

  const html = `
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:30px 15px;background:#f4f7fb;font-family:Arial,Helvetica,sans-serif;color:#071327;">
        <div style="max-width:600px;margin:auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
          <div style="background:#071327;padding:28px;text-align:center;">
            <h1 style="color:#ffffff;font-size:23px;margin:0;">PECE Sign and Seal</h1>
            <p style="color:#cbd5e1;font-size:12px;margin:10px 0 0;">pirma.elektronika</p>
          </div>
          <div style="padding:32px 28px;">
            ${emailTemplateBodyToHtml(template.bodyText)}
          </div>
          <div style="padding:18px;text-align:center;background:#f8fafc;border-top:1px solid #e2e8f0;">
            <p style="font-size:11px;color:#94a3b8;margin:0;">Professional Electronics Engineering Solutions | Sign, Seal &amp; Technical Services</p>
          </div>
        </div>
      </body>
    </html>
  `;

  return sendEmail({
    to: input.email,
    subject: template.subject,
    html,
    text: template.bodyText,
    idempotencyKey: `inquiry-ack/${input.referenceNumber}`,
  });
}

// =====================================================
// QUOTATION CONFIRMATION EMAIL
// =====================================================

export interface QuotationEmailItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export async function sendQuotationConfirmation(input: {
  email: string;
  customerName: string;
  quotationNumber: string;
  inquiryReferenceNumber: string;
  items: QuotationEmailItem[];
  subtotal: number;
  discountAmount: number;
  additionalCharges: number;
  totalAmount: number;
  currency?: string;
  validUntil?: string | null;
  notes?: string;
  termsAndConditions?: string;
}) {
  const currency = input.currency || 'PHP';
  const template = await getRenderedEmailTemplate('quotation_confirmation', {
    customerName: input.customerName,
    quotationNumber: input.quotationNumber,
    inquiryReferenceNumber: input.inquiryReferenceNumber,
    validUntil: input.validUntil || 'Not specified',
  });

  const itemRows = input.items.map((item) => `
    <tr>
      <td style="padding:10px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#334155;">${escapeEmailHtml(item.description)}</td>
      <td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:center;font-size:13px;color:#334155;">${Number(item.quantity).toLocaleString('en-PH')}</td>
      <td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:13px;color:#334155;">${formatEmailMoney(item.unitPrice, currency)}</td>
      <td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:right;font-size:13px;color:#334155;">${formatEmailMoney(item.amount, currency)}</td>
    </tr>
  `).join('');

  const notesHtml = input.notes?.trim()
    ? `<div style="margin-top:20px;"><h3 style="font-size:14px;color:#071327;">Notes</h3><p style="font-size:13px;line-height:1.7;color:#475569;white-space:pre-wrap;">${escapeEmailHtml(input.notes)}</p></div>`
    : '';

  const termsHtml = input.termsAndConditions?.trim()
    ? `<div style="margin-top:20px;"><h3 style="font-size:14px;color:#071327;">Terms and Conditions</h3><p style="font-size:13px;line-height:1.7;color:#475569;white-space:pre-wrap;">${escapeEmailHtml(input.termsAndConditions)}</p></div>`
    : '';

  const html = `
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:30px 15px;background:#f4f7fb;font-family:Arial,Helvetica,sans-serif;color:#071327;">
        <div style="max-width:680px;margin:auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <div style="background:#071327;padding:28px;text-align:center;">
            <h1 style="margin:0;color:#ffffff;font-size:23px;">PECE Sign and Seal</h1>
            <p style="margin:9px 0 0;color:#cbd5e1;font-size:12px;">pirma.elektronika</p>
            <p style="margin:9px 0 0;color:#cbd5e1;font-size:11px;">Professional Electronics Engineering Solutions</p>
          </div>
          <div style="padding:30px 24px;">
            ${emailTemplateBodyToHtml(template.bodyText)}
            <h3 style="margin:22px 0 10px;font-size:15px;color:#071327;">Quotation Summary</h3>
            <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;">
              <thead>
                <tr style="background:#071327;color:#ffffff;">
                  <th style="padding:10px;text-align:left;font-size:11px;">Description</th>
                  <th style="padding:10px;text-align:center;font-size:11px;">Qty</th>
                  <th style="padding:10px;text-align:right;font-size:11px;">Unit Price</th>
                  <th style="padding:10px;text-align:right;font-size:11px;">Amount</th>
                </tr>
              </thead>
              <tbody>${itemRows}</tbody>
            </table>
            <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;margin-top:15px;border-collapse:collapse;">
              <tr><td style="padding:6px;font-size:13px;color:#475569;">Subtotal</td><td style="padding:6px;text-align:right;font-size:13px;color:#334155;">${formatEmailMoney(input.subtotal, currency)}</td></tr>
              <tr><td style="padding:6px;font-size:13px;color:#475569;">Discount</td><td style="padding:6px;text-align:right;font-size:13px;color:#334155;">- ${formatEmailMoney(input.discountAmount, currency)}</td></tr>
              <tr><td style="padding:6px;font-size:13px;color:#475569;">Additional Charges</td><td style="padding:6px;text-align:right;font-size:13px;color:#334155;">${formatEmailMoney(input.additionalCharges, currency)}</td></tr>
              <tr><td style="padding:12px 6px;border-top:2px solid #071327;font-size:15px;font-weight:bold;color:#071327;">TOTAL</td><td style="padding:12px 6px;border-top:2px solid #071327;text-align:right;font-size:15px;font-weight:bold;color:#071327;">${formatEmailMoney(input.totalAmount, currency)}</td></tr>
            </table>
            ${notesHtml}
            ${termsHtml}
            <p style="margin-top:26px;font-size:13px;line-height:1.7;color:#475569;">
              This email contains the quotation summary; it does not include a separate PDF attachment.
            </p>
          </div>
          <div style="padding:17px;text-align:center;background:#f8fafc;border-top:1px solid #e2e8f0;">
            <p style="margin:0;font-size:11px;color:#94a3b8;">Professional Electronics Engineering Solutions | Sign, Seal &amp; Technical Services</p>
          </div>
        </div>
      </body>
    </html>
  `;

  const itemText = input.items.map((item) =>
    `${item.description} | Qty: ${item.quantity} | Unit: ${formatEmailMoney(item.unitPrice, currency)} | Amount: ${formatEmailMoney(item.amount, currency)}`
  ).join('\n');

  const text = [
    template.bodyText,
    '',
    'QUOTATION SUMMARY',
    itemText,
    '',
    `Subtotal: ${formatEmailMoney(input.subtotal, currency)}`,
    `Discount: ${formatEmailMoney(input.discountAmount, currency)}`,
    `Additional Charges: ${formatEmailMoney(input.additionalCharges, currency)}`,
    `Total: ${formatEmailMoney(input.totalAmount, currency)}`,
    ...(input.notes?.trim() ? ['', `Notes: ${input.notes}`] : []),
    ...(input.termsAndConditions?.trim() ? ['', `Terms and Conditions: ${input.termsAndConditions}`] : []),
    '',
    'This email contains the quotation summary and does not include a separate PDF attachment.',
  ].join('\n');

  return sendEmail({
    to: input.email,
    subject: template.subject,
    html,
    text,
    idempotencyKey: `quotation-confirmation/${input.quotationNumber}`,
  });
}

// =====================================================
// APPOINTMENT EMAIL TYPES AND HELPERS
// =====================================================

interface AppointmentEmailBase {
  email: string;
  customerName: string;
  referenceNumber: string;
  appointmentType: string;
  subject: string;
  projectLocation?: string;
}

function appointmentContextHtml(input: {
  appointmentType: string;
  subject: string;
  projectLocation?: string;
}) {
  const rows: Array<[string, string]> = [
    ['Appointment Type', input.appointmentType],
    ['Subject', input.subject],
    ...(input.projectLocation?.trim()
      ? [['Project Location', input.projectLocation] as [string, string]]
      : []),
  ];

  return `
    <table role="presentation" cellspacing="0" cellpadding="0" style="width:100%;border-collapse:collapse;margin:20px 0;">
      <tbody>
        ${rows.map(([label, value]) => `
          <tr>
            <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;width:38%;font-size:12px;color:#64748b;vertical-align:top;">${escapeEmailHtml(label)}</td>
            <td style="padding:10px 8px;border-bottom:1px solid #e2e8f0;font-size:13px;color:#1e293b;font-weight:600;vertical-align:top;">${escapeEmailHtml(value)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
}

function appointmentContextText(input: {
  appointmentType: string;
  subject: string;
  projectLocation?: string;
}) {
  return [
    'APPOINTMENT DETAILS',
    `Appointment Type: ${input.appointmentType}`,
    `Subject: ${input.subject}`,
    ...(input.projectLocation?.trim() ? [`Project Location: ${input.projectLocation}`] : []),
  ].join('\n');
}

function appointmentEmailShell(title: string, content: string) {
  return `
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:30px 15px;background:#f4f7fb;font-family:Arial,Helvetica,sans-serif;color:#071327;">
        <div style="max-width:620px;margin:auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">
          <div style="background:#071327;padding:28px;text-align:center;">
            <h1 style="margin:0;color:#ffffff;font-size:23px;">PECE Sign and Seal</h1>
            <p style="margin:9px 0 0;color:#cbd5e1;font-size:12px;">pirma.elektronika</p>
            <p style="margin:9px 0 0;color:#cbd5e1;font-size:11px;">Professional Electronics Engineering Solutions</p>
          </div>
          <div style="padding:30px 26px;">
            <h2 style="margin:0 0 18px;color:#071327;font-size:21px;">${escapeEmailHtml(title)}</h2>
            ${content}
          </div>
          <div style="padding:17px;text-align:center;background:#f8fafc;border-top:1px solid #e2e8f0;">
            <p style="margin:0;font-size:11px;color:#94a3b8;">Professional Electronics Engineering Solutions | Sign, Seal &amp; Technical Services</p>
          </div>
        </div>
      </body>
    </html>
  `;
}

// =====================================================
// APPOINTMENT REQUEST RECEIVED EMAIL
// Sent after a customer submits a public appointment request.
// This message does not imply that the appointment is confirmed.
// =====================================================

export async function sendAppointmentRequestReceived(
  input: AppointmentEmailBase & {
    requestedDate: string;
    preferredTime: string;
  }
) {
  const template = await getRenderedEmailTemplate('appointment_request_received', {
    customerName: input.customerName,
    referenceNumber: input.referenceNumber,
    requestedDate: input.requestedDate,
    preferredTime: input.preferredTime,
  });

  const contextHtml = appointmentContextHtml(input);
  const contextText = appointmentContextText(input);

  const html = appointmentEmailShell(
    'Your Appointment Request Has Been Received',
    `${emailTemplateBodyToHtml(template.bodyText)}${contextHtml}`
  );

  const text = [template.bodyText, '', contextText].join('\n\n');

  return sendEmail({
    to: input.email,
    subject: template.subject,
    html,
    text,
    idempotencyKey: `appointment-request/${input.referenceNumber}`,
  });
}

// =====================================================
// APPOINTMENT CONFIRMATION EMAIL
// Sent when an administrator confirms an appointment.
// =====================================================

export async function sendAppointmentConfirmation(
  input: AppointmentEmailBase & {
    scheduledDate: string;
    scheduledTime: string;
    adminNotes?: string;
  }
) {
  const template = await getRenderedEmailTemplate('appointment_confirmation', {
    customerName: input.customerName,
    referenceNumber: input.referenceNumber,
    scheduledDate: input.scheduledDate,
    scheduledTime: input.scheduledTime,
  });

  const contextHtml = appointmentContextHtml(input);
  const contextText = appointmentContextText(input);
  const notesHtml = input.adminNotes?.trim()
    ? `<div style="margin-top:18px;"><h3 style="font-size:13px;color:#071327;">Additional Information</h3><p style="font-size:13px;line-height:1.7;color:#475569;white-space:pre-wrap;">${escapeEmailHtml(input.adminNotes)}</p></div>`
    : '';
  const notesText = input.adminNotes?.trim()
    ? `\n\nAdditional Information: ${input.adminNotes}`
    : '';

  const html = appointmentEmailShell(
    'Your Appointment Is Confirmed',
    `${emailTemplateBodyToHtml(template.bodyText)}${contextHtml}${notesHtml}`
  );

  const text = [template.bodyText, '', contextText, notesText]
    .filter(Boolean)
    .join('\n\n');

  return sendEmail({
    to: input.email,
    subject: template.subject,
    html,
    text,
    idempotencyKey: `appointment-confirmation/${input.referenceNumber}/${input.scheduledDate}/${input.scheduledTime}`,
  });
}

// =====================================================
// APPOINTMENT RESCHEDULED EMAIL
// Sent when an administrator changes a confirmed schedule.
// =====================================================

export async function sendAppointmentRescheduled(
  input: AppointmentEmailBase & {
    previousScheduledDate?: string;
    previousScheduledTime?: string;
    scheduledDate: string;
    scheduledTime: string;
    adminNotes?: string;
  }
) {
  const template = await getRenderedEmailTemplate('appointment_rescheduled', {
    customerName: input.customerName,
    referenceNumber: input.referenceNumber,
    previousScheduledDate: input.previousScheduledDate || 'Not specified',
    previousScheduledTime: input.previousScheduledTime || 'Not specified',
    scheduledDate: input.scheduledDate,
    scheduledTime: input.scheduledTime,
  });

  const contextHtml = appointmentContextHtml(input);
  const contextText = appointmentContextText(input);
  const notesHtml = input.adminNotes?.trim()
    ? `<div style="margin-top:18px;"><h3 style="font-size:13px;color:#071327;">Additional Information</h3><p style="font-size:13px;line-height:1.7;color:#475569;white-space:pre-wrap;">${escapeEmailHtml(input.adminNotes)}</p></div>`
    : '';
  const notesText = input.adminNotes?.trim()
    ? `\n\nAdditional Information: ${input.adminNotes}`
    : '';

  const html = appointmentEmailShell(
    'Your Appointment Has Been Rescheduled',
    `${emailTemplateBodyToHtml(template.bodyText)}${contextHtml}${notesHtml}`
  );

  const text = [template.bodyText, '', contextText, notesText]
    .filter(Boolean)
    .join('\n\n');

  return sendEmail({
    to: input.email,
    subject: template.subject,
    html,
    text,
    idempotencyKey: `appointment-rescheduled/${input.referenceNumber}/${input.scheduledDate}/${input.scheduledTime}`,
  });
}

// =====================================================
// AUTOMATED PAYMENT REMINDER EMAIL
// =====================================================

export type PaymentReminderType =
  | 'before_due'
  | 'due_today'
  | 'overdue';

export interface PaymentReminderEmailInput {
  email: string;
  customerName: string;
  transactionNumber: string;
  invoiceNumber: string;
  quotationNumber?: string;
  dueDate: string;
  totalAmount: number;
  paidAmount: number;
  outstandingBalance: number;
  currency?: string;
  reminderType: PaymentReminderType;
  daysOverdue?: number;
}

export async function sendPaymentReminder(
  input: PaymentReminderEmailInput
): Promise<{ id: string | null }> {
  const currency = input.currency || 'PHP';

  const copy: Record<
    PaymentReminderType,
    {
      subject: string;
      title: string;
      status: string;
      message: string;
    }
  > = {
    before_due: {
      subject: `Payment Reminder - Invoice ${input.invoiceNumber} - PECE Sign and Seal`,
      title: 'Upcoming Payment Due Date',
      status: 'PAYMENT DUE SOON',
      message:
        'This is a friendly reminder that the payment deadline for your invoice is approaching. Please review the invoice details below and arrange payment on or before the due date.',
    },
    due_today: {
      subject: `Payment Due Today - Invoice ${input.invoiceNumber} - PECE Sign and Seal`,
      title: 'Your Payment Is Due Today',
      status: 'PAYMENT DUE TODAY',
      message:
        'This is a reminder that payment for your invoice is due today. Please review the outstanding balance below and arrange payment.',
    },
    overdue: {
      subject: `Overdue Payment Reminder - Invoice ${input.invoiceNumber} - PECE Sign and Seal`,
      title: 'Payment Overdue',
      status: 'PAYMENT OVERDUE',
      message:
        'Our records indicate that your invoice still has an outstanding balance after its due date. Please review the details below and contact our team if payment has already been made or if you need assistance.',
    },
  };

  const reminder = copy[input.reminderType];

  const customerName = escapeEmailHtml(input.customerName);
  const transactionNumber = escapeEmailHtml(input.transactionNumber);
  const invoiceNumber = escapeEmailHtml(input.invoiceNumber);
  const quotationNumber = input.quotationNumber
    ? escapeEmailHtml(input.quotationNumber)
    : '';

  const dueDate = escapeEmailHtml(input.dueDate);

  const totalAmount = formatEmailMoney(input.totalAmount, currency);
  const paidAmount = formatEmailMoney(input.paidAmount, currency);
  const outstandingBalance = formatEmailMoney(
    input.outstandingBalance,
    currency
  );

  const overdueHtml =
    input.reminderType === 'overdue' &&
    Number.isFinite(input.daysOverdue)
      ? `<p style="color:#b91c1c;font-weight:bold;">Days overdue: ${Math.max(
          0,
          Math.floor(input.daysOverdue ?? 0)
        )}</p>`
      : '';

  const overdueText =
    input.reminderType === 'overdue' &&
    Number.isFinite(input.daysOverdue)
      ? `Days overdue: ${Math.max(
          0,
          Math.floor(input.daysOverdue ?? 0)
        )}`
      : '';

  const html = `
    <!DOCTYPE html>
    <html>
      <body style="margin:0;padding:30px 15px;background:#f4f7fb;font-family:Arial,Helvetica,sans-serif;color:#071327;">
        <div style="max-width:620px;margin:auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:12px;overflow:hidden;">

          <div style="background:#071327;padding:28px;text-align:center;">
            <h1 style="margin:0;color:#ffffff;font-size:23px;">
              PECE Sign and Seal
            </h1>
            <p style="margin:9px 0 0;color:#cbd5e1;font-size:12px;">
              pirma.elektronika
            </p>
            <p style="margin:9px 0 0;color:#cbd5e1;font-size:11px;">
              Professional Electronics Engineering Solutions
            </p>
          </div>

          <div style="padding:30px 26px;">
            <h2 style="color:#071327;font-size:21px;">
              ${escapeEmailHtml(reminder.title)}
            </h2>

            <p>Dear ${customerName},</p>

            <p style="font-size:14px;line-height:1.7;color:#475569;">
              ${escapeEmailHtml(reminder.message)}
            </p>

            <div style="padding:13px;background:#fef2f2;border-radius:8px;color:#991b1b;font-weight:bold;text-align:center;">
              ${escapeEmailHtml(reminder.status)}
            </div>

            ${overdueHtml}

            <h3 style="margin-top:25px;color:#071327;">
              Invoice Details
            </h3>

            <table style="width:100%;border-collapse:collapse;">
              <tbody>
                <tr>
                  <td style="padding:10px;border-bottom:1px solid #e2e8f0;color:#64748b;">
                    Invoice Number
                  </td>
                  <td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:bold;">
                    ${invoiceNumber}
                  </td>
                </tr>

                <tr>
                  <td style="padding:10px;border-bottom:1px solid #e2e8f0;color:#64748b;">
                    Transaction Number
                  </td>
                  <td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:right;">
                    ${transactionNumber}
                  </td>
                </tr>

                ${
                  quotationNumber
                    ? `<tr>
                        <td style="padding:10px;border-bottom:1px solid #e2e8f0;color:#64748b;">
                          Quotation Number
                        </td>
                        <td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:right;">
                          ${quotationNumber}
                        </td>
                      </tr>`
                    : ''
                }

                <tr>
                  <td style="padding:10px;border-bottom:1px solid #e2e8f0;color:#64748b;">
                    Due Date
                  </td>
                  <td style="padding:10px;border-bottom:1px solid #e2e8f0;text-align:right;">
                    ${dueDate}
                  </td>
                </tr>
              </tbody>
            </table>

            <h3 style="margin-top:25px;color:#071327;">
              Payment Summary
            </h3>

            <table style="width:100%;border-collapse:collapse;">
              <tbody>
                <tr>
                  <td style="padding:10px;color:#64748b;">Invoice Total</td>
                  <td style="padding:10px;text-align:right;">
                    ${totalAmount}
                  </td>
                </tr>
                <tr>
                  <td style="padding:10px;color:#64748b;">Amount Paid</td>
                  <td style="padding:10px;text-align:right;">
                    ${paidAmount}
                  </td>
                </tr>
                <tr>
                  <td style="padding:14px 10px;border-top:2px solid #071327;font-weight:bold;">
                    Outstanding Balance
                  </td>
                  <td style="padding:14px 10px;border-top:2px solid #071327;text-align:right;font-weight:bold;color:#b91c1c;">
                    ${outstandingBalance}
                  </td>
                </tr>
              </tbody>
            </table>

            <p style="margin-top:25px;font-size:13px;line-height:1.7;color:#475569;">
              If you have already completed your payment, please disregard
              this reminder and contact our team so we can verify and update
              our records. For questions or assistance, please reply to this email.
            </p>

            <p style="margin-top:25px;">
              Best regards,<br/>
              <strong>PECE Sign and Seal | pirma.elektronika</strong>
            </p>
          </div>

          <div style="padding:17px;text-align:center;background:#f8fafc;border-top:1px solid #e2e8f0;">
            <p style="margin:0;font-size:11px;color:#94a3b8;">
              Professional Electronics Engineering Solutions |
              Sign, Seal &amp; Technical Services
            </p>
          </div>
        </div>
      </body>
    </html>
  `;

  const text = [
    `Dear ${input.customerName},`,
    '',
    reminder.message,
    '',
    reminder.status,
    overdueText,
    '',
    `Invoice Number: ${input.invoiceNumber}`,
    `Transaction Number: ${input.transactionNumber}`,
    ...(input.quotationNumber
      ? [`Quotation Number: ${input.quotationNumber}`]
      : []),
    `Due Date: ${input.dueDate}`,
    '',
    'PAYMENT SUMMARY',
    `Invoice Total: ${totalAmount}`,
    `Amount Paid: ${paidAmount}`,
    `Outstanding Balance: ${outstandingBalance}`,
    '',
    'If you have already completed your payment, please disregard this reminder and contact our team so we can verify and update our records.',
    '',
    'Best regards,',
    'PECE Sign and Seal | pirma.elektronika',
  ]
    .filter(Boolean)
    .join('\n');

  return sendEmail({
    to: input.email,
    subject: reminder.subject,
    html,
    text,
    idempotencyKey: `payment-reminder/${input.transactionNumber}/${input.reminderType}/${input.dueDate}`,
  });
}