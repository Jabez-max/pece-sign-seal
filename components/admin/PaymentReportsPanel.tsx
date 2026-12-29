'use client';

import { useEffect, useState } from 'react';
import {
  CalendarDays,
  Download,
  FileSpreadsheet,
  FileText,
  LoaderCircle,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

type ReportPayment = {
  id: string;
  amount: number;
  paymentDate: string | null;
  paymentMethod: string;
  referenceNumber: string;
};

type ReportTransaction = {
  transactionNumber: string;
  invoiceNumber: string;
  quotationNumber: string;
  inquiryReferenceNumber: string;
  customerName: string;
  companyName: string;
  createdAt: string | null;
  invoiceIssuedAt: string | null;
  dueDate: string | null;
  totalAmount: number;
  paidAmount: number;
  collectedInPeriod: number;
  outstandingBalance: number;
  currency: string;
  status: string;
  payments: ReportPayment[];
  invoiceIssuedInPeriod: boolean;
};

type ReportData = {
  success: boolean;
  generatedAt: string;
  filters: {
    from: string | null;
    to: string | null;
    status: string;
    dateBasis: string;
  };
  summary: {
    totalTransactions: number;
    invoicesIssued: number;
    totalInvoiced: number;
    totalCollectedInPeriod: number;
    totalCollectedLifetime: number;
    outstandingBalance: number;
    overdueTransactions: number;
    partiallyPaidTransactions: number;
    fullyPaidTransactions: number;
  };
  transactions: ReportTransaction[];
};

const STATUS_OPTIONS = [
  'Pending',
  'Awaiting Payment',
  'Partially Paid',
  'Fully Paid',
  'Overdue',
  'Cancelled',
];

function manilaDateParts(date: Date) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);

  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}


function money(value: number, currency = 'PHP') {
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function formatDate(value: string | null | undefined) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';

  return new Intl.DateTimeFormat('en-PH', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    timeZone: 'Asia/Manila',
  }).format(date);
}

function csvCell(value: string | number | null | undefined) {
  let text = value === null || value === undefined ? '' : String(value);

  // Prevent spreadsheet formula injection for text fields.
  if (/^[\s]*[=+@\-]/.test(text)) {
    text = `'${text}`;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function loadLogoData(): Promise<string | null> {
  try {
    const response = await fetch('/pece-pirma-elektronika-logo.png', {
      cache: 'force-cache',
    });
    if (!response.ok) return null;

    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function buildCsv(report: ReportData) {
  const rows: Array<Array<string | number | null | undefined>> = [];
  const { summary, filters, transactions } = report;

  rows.push(['PECE SIGN AND SEAL | PAYMENT AND TRANSACTION REPORT']);
  rows.push(['Generated At', formatDate(report.generatedAt)]);
  rows.push(['Report From', filters.from || 'All dates']);
  rows.push(['Report To', filters.to || 'All dates']);
  rows.push(['Status Filter', filters.status]);
  rows.push([]);
  rows.push(['REPORT SUMMARY']);
  rows.push(['Total Transactions', summary.totalTransactions]);
  rows.push(['Invoices Issued In Period', summary.invoicesIssued]);
  rows.push(['Total Invoiced In Period', summary.totalInvoiced]);
  rows.push(['Payments Collected In Period', summary.totalCollectedInPeriod]);
  rows.push(['Total Payments Recorded For Included Transactions', summary.totalCollectedLifetime]);
  rows.push(['Current Outstanding Balance', summary.outstandingBalance]);
  rows.push(['Overdue Transactions', summary.overdueTransactions]);
  rows.push(['Partially Paid Transactions', summary.partiallyPaidTransactions]);
  rows.push(['Fully Paid Transactions', summary.fullyPaidTransactions]);
  rows.push([]);
  rows.push(['TRANSACTION DETAILS']);
  rows.push([
    'Transaction Number',
    'Invoice Number',
    'Quotation Number',
    'Inquiry Reference',
    'Customer',
    'Company',
    'Created Date',
    'Invoice Date',
    'Due Date',
    'Total Amount',
    'Total Paid (Lifetime)',
    'Collected In Period',
    'Outstanding Balance',
    'Status',
    'Payments Recorded In Period',
  ]);

  for (const transaction of transactions) {
    const paymentSummary = transaction.payments.map((payment) =>
      `${formatDate(payment.paymentDate)} / ${payment.paymentMethod} / ${payment.referenceNumber || 'No reference'} / ${money(payment.amount, transaction.currency)}`
    ).join(' | ');

    rows.push([
      transaction.transactionNumber,
      transaction.invoiceNumber,
      transaction.quotationNumber,
      transaction.inquiryReferenceNumber,
      transaction.customerName,
      transaction.companyName,
      formatDate(transaction.createdAt),
      formatDate(transaction.invoiceIssuedAt),
      formatDate(transaction.dueDate),
      transaction.totalAmount,
      transaction.paidAmount,
      transaction.collectedInPeriod,
      transaction.outstandingBalance,
      transaction.status,
      paymentSummary,
    ]);
  }

  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

async function buildPdf(report: ReportData) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 12;
  const { summary, filters, transactions } = report;

  // Branded header.
  doc.setFillColor(7, 19, 39);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setFillColor(213, 170, 75);
  doc.rect(0, 30, pageWidth, 1.5, 'F');

  const logo = await loadLogoData();
  if (logo) {
    try {
      doc.addImage(logo, 'PNG', margin, 6, 42, 17, undefined, 'FAST');
    } catch {
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('PECE SIGN AND SEAL', margin, 16);
    }
  } else {
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.text('PECE SIGN AND SEAL', margin, 16);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text('pirma.elektronika', margin, 22);
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('PAYMENT REPORT', pageWidth - margin, 13, { align: 'right' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(
    `${filters.from || 'All dates'} to ${filters.to || 'All dates'} | Status: ${filters.status}`,
    pageWidth - margin,
    21,
    { align: 'right' }
  );

  doc.setTextColor(51, 65, 85);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(`Generated: ${formatDate(report.generatedAt)}`, margin, 38);
  doc.text(
    'Date range includes transactions created, invoices issued, or payments recorded within the selected dates (Philippine time).',
    margin,
    43
  );

  autoTable(doc, {
    startY: 48,
    head: [['Transactions', 'Invoices Issued', 'Invoiced In Period', 'Collected In Period', 'Lifetime Paid', 'Outstanding', 'Overdue']],
    body: [[
      String(summary.totalTransactions),
      String(summary.invoicesIssued),
      money(summary.totalInvoiced),
      money(summary.totalCollectedInPeriod),
      money(summary.totalCollectedLifetime),
      money(summary.outstandingBalance),
      String(summary.overdueTransactions),
    ]],
    theme: 'grid',
    margin: { left: margin, right: margin },
    styles: { font: 'helvetica', fontSize: 7, cellPadding: 3, halign: 'center' },
    headStyles: { fillColor: [7, 19, 39], textColor: [255, 255, 255], fontStyle: 'bold' },
    bodyStyles: { textColor: [30, 41, 59] },
  });

  let y = ((doc as any).lastAutoTable?.finalY ?? 70) + 7;

  doc.setTextColor(7, 19, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('TRANSACTION DETAILS', margin, y);

  autoTable(doc, {
    startY: y + 3,
    head: [[
      'Transaction',
      'Invoice',
      'Customer',
      'Due Date',
      'Total',
      'Paid (Lifetime)',
      'Collected (Period)',
      'Balance',
      'Status',
    ]],
    body: transactions.map((transaction) => [
      transaction.transactionNumber,
      transaction.invoiceNumber || 'Not issued',
      [transaction.customerName, transaction.companyName].filter(Boolean).join('\n'),
      formatDate(transaction.dueDate),
      money(transaction.totalAmount, transaction.currency),
      money(transaction.paidAmount, transaction.currency),
      money(transaction.collectedInPeriod, transaction.currency),
      money(transaction.outstandingBalance, transaction.currency),
      transaction.status,
    ]),
    theme: 'grid',
    margin: { left: margin, right: margin },
    styles: { font: 'helvetica', fontSize: 6.5, cellPadding: 2.2, overflow: 'linebreak' },
    headStyles: { fillColor: [7, 19, 39], textColor: [255, 255, 255], fontSize: 6.5 },
    columnStyles: {
      0: { cellWidth: 34 },
      1: { cellWidth: 34 },
      2: { cellWidth: 42 },
      3: { cellWidth: 22 },
      4: { halign: 'right' },
      5: { halign: 'right' },
      6: { halign: 'right' },
      7: { halign: 'right' },
      8: { cellWidth: 24 },
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 8) {
        const status = String(data.cell.raw || '');
        if (status === 'Overdue') data.cell.styles.textColor = [185, 28, 28];
        if (status === 'Fully Paid') data.cell.styles.textColor = [21, 128, 61];
      }
    },
  });

  const paymentRows = transactions.flatMap((transaction) =>
    transaction.payments.map((payment) => [
      formatDate(payment.paymentDate),
      transaction.transactionNumber,
      transaction.invoiceNumber || 'Not issued',
      transaction.customerName,
      payment.paymentMethod.replaceAll('_', ' ').toUpperCase(),
      payment.referenceNumber || '—',
      money(payment.amount, transaction.currency),
    ])
  );

  doc.addPage('a4', 'landscape');
  doc.setTextColor(7, 19, 39);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('PAYMENTS RECORDED IN SELECTED PERIOD', margin, 17);

  autoTable(doc, {
    startY: 23,
    head: [['Payment Date', 'Transaction', 'Invoice', 'Customer', 'Method', 'Reference', 'Amount']],
    body: paymentRows.length ? paymentRows : [['No payments recorded in the selected period.', '', '', '', '', '', '']],
    theme: 'grid',
    margin: { left: margin, right: margin },
    styles: { font: 'helvetica', fontSize: 7, cellPadding: 3, overflow: 'linebreak' },
    headStyles: { fillColor: [7, 19, 39], textColor: [255, 255, 255] },
    columnStyles: {
      0: { cellWidth: 27 },
      1: { cellWidth: 38 },
      2: { cellWidth: 38 },
      3: { cellWidth: 48 },
      4: { cellWidth: 30 },
      5: { cellWidth: 'auto' },
      6: { halign: 'right', cellWidth: 32 },
    },
  });

  // Add page number footer on every page.
  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(213, 170, 75);
    doc.setLineWidth(0.4);
    doc.line(margin, pageHeight - 12, pageWidth - margin, pageHeight - 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(100, 116, 139);
    doc.text('PECE Sign and Seal | pirma.elektronika', margin, pageHeight - 7);
    doc.text(`Page ${page} of ${pageCount}`, pageWidth - margin, pageHeight - 7, { align: 'right' });
  }

  return doc;
}

export default function PaymentReportsPanel() {
  // Keep date state deterministic during server prerender and hydration.
  // The current Philippine date is calculated only after the component mounts.
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [status, setStatus] = useState('all');
  const [loadingFormat, setLoadingFormat] = useState<'csv' | 'pdf' | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    const today = manilaDateParts(new Date());
    setFrom(`${today.slice(0, 7)}-01`);
    setTo(today);
  }, []);

  async function downloadReport(format: 'csv' | 'pdf') {
    if (from && to && from > to) {
      setError('The start date must not be after the end date.');
      setSuccess('');
      return;
    }

    try {
      setLoadingFormat(format);
      setError('');
      setSuccess('');

      const params = new URLSearchParams({ status });
      if (from) params.set('from', from);
      if (to) params.set('to', to);

      const response = await fetch(
        `/api/admin/payment-transactions/reports?${params.toString()}`,
        {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.error || 'Unable to generate payment report.');
      }

      const report = result as ReportData;
      const fromLabel = from || 'all';
      const toLabel = to || 'all';
      const filename = `PECE-Payment-Report-${fromLabel}-to-${toLabel}`;

      if (format === 'csv') {
        const csv = buildCsv(report);
        const blob = new Blob(['\uFEFF', csv], {
          type: 'text/csv;charset=utf-8',
        });
        downloadBlob(blob, `${filename}.csv`);
      } else {
        const doc = await buildPdf(report);
        doc.save(`${filename}.pdf`);
      }

      setSuccess(
        `${format.toUpperCase()} report downloaded. ${report.summary.totalTransactions} transaction(s) included.`
      );
    } catch (err) {
      console.error('Payment report download error:', err);
      setError(err instanceof Error ? err.message : 'Unable to download report.');
    } finally {
      setLoadingFormat(null);
    }
  }

  return (
    <section className="rounded-2xl border border-slate-700/80 bg-[#0c1b30] p-5 text-slate-100 shadow-[0_18px_50px_rgba(0,0,0,0.22)] sm:p-6">
      <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-start">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[2px] text-blue-400">
            Financial Exports
          </p>
          <h2 className="mt-1 text-lg font-bold text-white">
            Download Payment Reports
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">
            Export transaction summaries, collected payments, outstanding balances, and overdue records. Date filters include transactions created, invoices issued, or payments recorded during the selected period, using Philippine time.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#10233b] px-3 py-2 text-[10px] font-semibold text-slate-300">
          <CalendarDays size={14} />
          Philippine time (UTC+8)
        </div>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
        <div>
          <label htmlFor="payment-report-from" className="mb-1 block text-xs font-semibold text-slate-300">
            From
          </label>
          <input
            id="payment-report-from"
            type="date"
            value={from}
            max={to || undefined}
            onChange={(event) => setFrom(event.target.value)}
            className="w-full rounded-lg border border-slate-600 bg-[#091629] px-3 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 [color-scheme:dark] hover:border-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <div>
          <label htmlFor="payment-report-to" className="mb-1 block text-xs font-semibold text-slate-300">
            To
          </label>
          <input
            id="payment-report-to"
            type="date"
            value={to}
            min={from || undefined}
            onChange={(event) => setTo(event.target.value)}
            className="w-full rounded-lg border border-slate-600 bg-[#091629] px-3 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 [color-scheme:dark] hover:border-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          />
        </div>
        <div>
          <label htmlFor="payment-report-status" className="mb-1 block text-xs font-semibold text-slate-300">
            Payment Status
          </label>
          <select
            id="payment-report-status"
            value={status}
            onChange={(event) => setStatus(event.target.value)}
            className="w-full rounded-lg border border-slate-600 bg-[#091629] px-3 py-3 text-sm text-slate-100 outline-none transition placeholder:text-slate-500 [color-scheme:dark] hover:border-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
          >
            <option value="all" className="bg-[#0c1b30] text-slate-100">All Statuses</option>
            {STATUS_OPTIONS.map((item) => (
              <option key={item} value={item} className="bg-[#0c1b30] text-slate-100">{item}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <button
          type="button"
          onClick={() => void downloadReport('pdf')}
          disabled={loadingFormat !== null}
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-500 px-5 py-3 text-xs font-bold text-white shadow-lg shadow-blue-950/30 transition hover:from-blue-500 hover:to-cyan-400 focus:outline-none focus:ring-2 focus:ring-blue-400/50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loadingFormat === 'pdf' ? <LoaderCircle size={15} className="animate-spin" /> : <FileText size={15} />}
          {loadingFormat === 'pdf' ? 'Generating PDF...' : 'Download PDF Report'}
        </button>

        <button
          type="button"
          onClick={() => void downloadReport('csv')}
          disabled={loadingFormat !== null}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-600 bg-[#13243a] px-5 py-3 text-xs font-bold text-slate-100 transition hover:border-slate-500 hover:bg-[#192e49] focus:outline-none focus:ring-2 focus:ring-blue-400/40 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {loadingFormat === 'csv' ? <LoaderCircle size={15} className="animate-spin" /> : <FileSpreadsheet size={15} />}
          {loadingFormat === 'csv' ? 'Generating CSV...' : 'Download CSV Report'}
        </button>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300" role="alert">
          <AlertCircle size={15} className="mt-0.5 shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div className="mt-4 flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-300" role="status">
          <CheckCircle2 size={15} className="mt-0.5 shrink-0" />
          {success}
        </div>
      )}
    </section>
  );
}
