export const EMAIL_TEMPLATE_KEYS = [
  'inquiry_acknowledgment',
  'quotation_confirmation',
  'appointment_request_received',
  'appointment_confirmation',
  'appointment_rescheduled',
] as const;

export type EmailTemplateKey = (typeof EMAIL_TEMPLATE_KEYS)[number];

export interface EmailTemplateDefault {
  key: EmailTemplateKey;
  label: string;
  description: string;
  subject: string;
  body: string;
  allowedVariables: string[];
}

export const EMAIL_TEMPLATE_DEFAULTS: EmailTemplateDefault[] = [
  {
    key: 'inquiry_acknowledgment',
    label: 'Inquiry Acknowledgment',
    description: 'Sent automatically after a customer submits an inquiry.',
    subject: 'We Received Your Inquiry - PECE Sign and Seal',
    body: `Dear {{customerName}},\n\nThank you for contacting PECE Sign and Seal | pirma.elektronika. We have received your inquiry. Our team will review your request and contact you regarding the next steps.\n\nInquiry Reference: {{referenceNumber}}\n\nPlease keep your inquiry reference number for future communication with our team.\n\nThank you for trusting PECE Sign and Seal.\n\nBest regards,\nPECE Sign and Seal | pirma.elektronika`,
    allowedVariables: ['customerName', 'referenceNumber'],
  },
  {
    key: 'quotation_confirmation',
    label: 'Quotation Confirmation',
    description: 'Sent when an administrator issues a quotation to a customer.',
    subject: 'Your Quotation {{quotationNumber}} - PECE Sign and Seal',
    body: `Dear {{customerName}},\n\nThank you for choosing PECE Sign and Seal | pirma.elektronika. Your quotation has been prepared. Please review the quotation summary and details included below this message.\n\nQuotation Reference: {{quotationNumber}}\nInquiry Reference: {{inquiryReferenceNumber}}\nValid Until: {{validUntil}}\n\nContact our team if you have questions or need clarification.\n\nBest regards,\nPECE Sign and Seal | pirma.elektronika`,
    allowedVariables: ['customerName', 'quotationNumber', 'inquiryReferenceNumber', 'validUntil'],
  },
  {
    key: 'appointment_request_received',
    label: 'Appointment Request Received',
    description: 'Sent after a customer submits an appointment request. It does not confirm the appointment.',
    subject: 'Appointment Request Received - PECE Sign and Seal',
    body: `Dear {{customerName}},\n\nThank you for contacting PECE Sign and Seal | pirma.elektronika. We have received your appointment request. Our team will review your preferred schedule and contact you with confirmation or any necessary schedule adjustments.\n\nSTATUS: PENDING CONFIRMATION\nYour requested date and time are preferences only. The appointment is not confirmed until our team contacts you.\n\nAppointment Reference: {{referenceNumber}}\nRequested Date: {{requestedDate}}\nPreferred Time: {{preferredTime}}\n\nBest regards,\nPECE Sign and Seal | pirma.elektronika`,
    allowedVariables: ['customerName', 'referenceNumber', 'requestedDate', 'preferredTime'],
  },
  {
    key: 'appointment_confirmation',
    label: 'Appointment Confirmation',
    description: 'Sent only after an administrator confirms the appointment schedule.',
    subject: 'Appointment Confirmed - PECE Sign and Seal',
    body: `Dear {{customerName}},\n\nYour appointment with PECE Sign and Seal | pirma.elektronika has been confirmed. Please review the confirmed schedule and appointment details included below this message.\n\nSTATUS: CONFIRMED\nAppointment Reference: {{referenceNumber}}\nConfirmed Date: {{scheduledDate}}\nConfirmed Time: {{scheduledTime}}\n\nPlease keep this email and your appointment reference number for future communication.\n\nBest regards,\nPECE Sign and Seal | pirma.elektronika`,
    allowedVariables: ['customerName', 'referenceNumber', 'scheduledDate', 'scheduledTime'],
  },
  {
    key: 'appointment_rescheduled',
    label: 'Appointment Rescheduled',
    description: 'Sent when an administrator changes a confirmed appointment schedule.',
    subject: 'Appointment Rescheduled - PECE Sign and Seal',
    body: `Dear {{customerName}},\n\nThe schedule for your appointment with PECE Sign and Seal | pirma.elektronika has been updated. Please refer to the updated schedule included below this message.\n\nSTATUS: RESCHEDULED\nAppointment Reference: {{referenceNumber}}\nPrevious Date: {{previousScheduledDate}}\nPrevious Time: {{previousScheduledTime}}\nNew Date: {{scheduledDate}}\nNew Time: {{scheduledTime}}\n\nPlease keep this email for your records. Contact our team if the updated schedule requires further coordination.\n\nBest regards,\nPECE Sign and Seal | pirma.elektronika`,
    allowedVariables: ['customerName', 'referenceNumber', 'previousScheduledDate', 'previousScheduledTime', 'scheduledDate', 'scheduledTime'],
  },
];

export function getEmailTemplateDefault(key: EmailTemplateKey) {
  return EMAIL_TEMPLATE_DEFAULTS.find((template) => template.key === key)!;
}
