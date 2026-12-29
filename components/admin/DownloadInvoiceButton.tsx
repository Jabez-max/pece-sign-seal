'use client';

import { useState } from 'react';
import { Download, LoaderCircle } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { autoTable } from 'jspdf-autotable';

interface InvoiceData {
  transactionNumber: string;
  quotationNumber: string;
  inquiryReferenceNumber: string;
  invoiceNumber: string;
  invoiceIssuedAt: string;
  dueDate: string | null;
  customer: {
    fullName: string;
    companyName?: string;
    email: string;
    contactNumber: string;
    projectLocation: string;
  };
  items: Array<{
    description: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }>;
  subtotal: number;
  discountAmount: number;
  additionalCharges: number;
  totalAmount: number;
  paidAmount: number;
  outstandingBalance: number;
  currency: string;
  status: string;
  payments: Array<{
    id?: string;
    amount: number;
    paymentDate: string;
    paymentMethod: string;
    referenceNumber: string;
    notes: string;
  }>;
  notes: string;
  termsAndConditions: string;
}

interface Props {
  transactionId: string;
}

function formatDate(value: string | null | undefined) {
  if (!value) return 'Not specified';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not specified';

  return new Intl.DateTimeFormat('en-PH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Manila',
  }).format(date);
}

function formatMoney(amount: number, currency: string) {
  return `${currency} ${Number(amount || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

async function loadLogoData(): Promise<{
  dataUrl: string;
  width: number;
  height: number;
}> {
  const response = await fetch('/pece-pirma-elektronika-logo.png', {
    cache: 'force-cache',
  });

  if (!response.ok) {
    throw new Error(
      'Unable to load the PECE logo. Check public/pece-pirma-elektronika-logo.png.'
    );
  }

  const blob = await response.blob();

  if (blob.type && blob.type !== 'image/png') {
    throw new Error('The PECE logo asset must be a PNG image.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to read the PECE logo image.'));
      }
    };
    reader.onerror = () => reject(new Error('Unable to read the PECE logo image.'));
    reader.readAsDataURL(blob);
  });

  const image = new Image();
  image.src = dataUrl;
  await image.decode();

  return {
    dataUrl,
    width: image.naturalWidth,
    height: image.naturalHeight,
  };
}

function addSection(
  doc: jsPDF,
  title: string,
  body: string,
  startY: number
) {
  if (!body.trim()) return startY;

  autoTable(doc, {
    startY,
    head: [[title]],
    body: [[body]],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 3,
      overflow: 'linebreak',
      textColor: [55, 65, 81],
    },
    headStyles: {
      fillColor: [7, 19, 39],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    margin: {
      left: 15,
      right: 15,
    },
  });

  return ((doc as any).lastAutoTable?.finalY ?? startY + 15) + 7;
}

export default function DownloadInvoiceButton({
  transactionId,
}: Props) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleDownload() {
    try {
      setLoading(true);
      setError('');

      const response = await fetch(
        `/api/admin/payment-transactions/invoice?transactionId=${encodeURIComponent(transactionId)}`,
        {
          method: 'GET',
          credentials: 'include',
          cache: 'no-store',
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success || !result.invoice) {
        throw new Error(result.error || 'Unable to generate invoice.');
      }

      const invoice: InvoiceData = result.invoice;
      const logo = await loadLogoData();

      const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
      });

      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 15;
      const currency = invoice.currency || 'PHP';

      // =================================================
      // BRAND HEADER WITH THE EXISTING PECE LOGO
      // =================================================

      doc.setFillColor(7, 19, 39);
      doc.rect(0, 0, pageWidth, 41, 'F');

      doc.setFillColor(213, 170, 75);
      doc.rect(0, 41, pageWidth, 2, 'F');

      // White logo panel, matching the existing admin sidebar branding.
      const logoPanelX = margin;
      const logoPanelY = 7;
      const logoPanelWidth = 55;
      const logoPanelHeight = 27;

      doc.setFillColor(255, 255, 255);
      doc.roundedRect(
        logoPanelX,
        logoPanelY,
        logoPanelWidth,
        logoPanelHeight,
        2,
        2,
        'F'
      );

      // Keep the logo's original aspect ratio.
      const maxLogoWidth = logoPanelWidth - 6;
      const maxLogoHeight = logoPanelHeight - 5;
      const logoScale = Math.min(
        maxLogoWidth / logo.width,
        maxLogoHeight / logo.height
      );
      const renderedLogoWidth = logo.width * logoScale;
      const renderedLogoHeight = logo.height * logoScale;
      const logoX = logoPanelX + (logoPanelWidth - renderedLogoWidth) / 2;
      const logoY = logoPanelY + (logoPanelHeight - renderedLogoHeight) / 2;

      doc.addImage(
        logo.dataUrl,
        'PNG',
        logoX,
        logoY,
        renderedLogoWidth,
        renderedLogoHeight,
        'PECE_BRAND_LOGO',
        'FAST'
      );

      // Keep the service tagline below the logo.
      doc.setTextColor(235, 240, 248);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.8);
      doc.text(
        'Professional Electronics Engineering Solutions | Sign, Seal & Technical Services',
        margin,
        38
      );

      // Invoice title on the right side of the header.
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.text('INVOICE', pageWidth - margin, 19, {
        align: 'right',
      });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text(
        'CUSTOMER BILLING STATEMENT',
        pageWidth - margin,
        27,
        { align: 'right' }
      );

      // =================================================
      // INVOICE REFERENCE DETAILS
      // =================================================

      let y = 53;

      doc.setTextColor(7, 19, 39);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);

      doc.text('INVOICE NUMBER', margin, y);
      doc.text('TRANSACTION NUMBER', 110, y);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(invoice.invoiceNumber, margin, y + 6);
      doc.text(invoice.transactionNumber, 110, y + 6);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.text('ISSUE DATE', margin, y + 17);
      doc.text('PAYMENT DUE DATE', 110, y + 17);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.text(formatDate(invoice.invoiceIssuedAt), margin, y + 23);
      doc.text(formatDate(invoice.dueDate), 110, y + 23);

      // =================================================
      // CUSTOMER INFORMATION
      // =================================================

      y += 36;

      doc.setFillColor(245, 247, 250);
      doc.roundedRect(
        margin,
        y,
        pageWidth - margin * 2,
        35,
        2,
        2,
        'F'
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(37, 99, 235);
      doc.text('BILL TO', margin + 4, y + 7);

      doc.setTextColor(7, 19, 39);
      doc.setFontSize(10);
      doc.text(invoice.customer.fullName || 'Customer', margin + 4, y + 14);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);

      const customerLines = [
        invoice.customer.companyName || '',
        invoice.customer.email || '',
        invoice.customer.contactNumber || '',
        invoice.customer.projectLocation || '',
      ].filter(Boolean);

      doc.text(customerLines, margin + 4, y + 20);

      y += 44;

      // =================================================
      // QUOTATION REFERENCES
      // =================================================

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(7, 19, 39);
      doc.text('QUOTATION REFERENCE', margin, y);
      doc.text('INQUIRY REFERENCE', 110, y);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(invoice.quotationNumber, margin, y + 5);
      doc.text(invoice.inquiryReferenceNumber, 110, y + 5);

      y += 13;

      // =================================================
      // ITEMIZED SERVICES
      // =================================================

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(7, 19, 39);
      doc.text('ITEMIZED SERVICES', margin, y);

      const itemRows = invoice.items.map((item) => [
        item.description,
        Number(item.quantity).toLocaleString('en-PH'),
        formatMoney(item.unitPrice, currency),
        formatMoney(item.amount, currency),
      ]);

      autoTable(doc, {
        startY: y + 4,
        head: [['DESCRIPTION', 'QTY', 'UNIT PRICE', 'AMOUNT']],
        body: itemRows.length
          ? itemRows
          : [['No itemized services', '-', '-', '-']],
        theme: 'grid',
        margin: {
          left: margin,
          right: margin,
        },
        styles: {
          font: 'helvetica',
          fontSize: 8,
          cellPadding: 3,
          textColor: [51, 65, 85],
          lineColor: [226, 232, 240],
          lineWidth: 0.2,
        },
        headStyles: {
          fillColor: [7, 19, 39],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
        },
        columnStyles: {
          0: { cellWidth: 'auto' },
          1: { halign: 'center', cellWidth: 17 },
          2: { halign: 'right', cellWidth: 35 },
          3: { halign: 'right', cellWidth: 35 },
        },
      });

      y = ((doc as any).lastAutoTable?.finalY ?? y + 20) + 8;

      // =================================================
      // FINANCIAL BREAKDOWN
      // =================================================

      const totalsRows = [
        ['Subtotal', formatMoney(invoice.subtotal, currency)],
        ['Discount', `- ${formatMoney(invoice.discountAmount, currency)}`],
        ['Additional Charges', formatMoney(invoice.additionalCharges, currency)],
        ['TOTAL AMOUNT', formatMoney(invoice.totalAmount, currency)],
        ['TOTAL PAID', formatMoney(invoice.paidAmount, currency)],
        ['OUTSTANDING BALANCE', formatMoney(invoice.outstandingBalance, currency)],
      ];

      autoTable(doc, {
        startY: y,
        body: totalsRows,
        theme: 'plain',
        margin: {
          left: 85,
          right: margin,
        },
        styles: {
          font: 'helvetica',
          fontSize: 8,
          cellPadding: 2.5,
          textColor: [51, 65, 85],
        },
        columnStyles: {
          0: {
            cellWidth: 52,
            fontStyle: 'bold',
          },
          1: {
            cellWidth: 'auto',
            halign: 'right',
          },
        },
        didParseCell(data) {
          if (data.section === 'body' && data.row.index === 3) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.fontSize = 10;
            data.cell.styles.textColor = [7, 19, 39];
          }

          if (data.section === 'body' && data.row.index === 5) {
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.textColor = [180, 83, 9];
          }
        },
      });

      y = ((doc as any).lastAutoTable?.finalY ?? y + 35) + 8;

      // =================================================
      // PAYMENT STATUS
      // =================================================

      autoTable(doc, {
        startY: y,
        head: [['PAYMENT STATUS', 'CURRENT STATUS']],
        body: [['Invoice Payment Status', invoice.status]],
        theme: 'grid',
        margin: {
          left: margin,
          right: margin,
        },
        styles: {
          font: 'helvetica',
          fontSize: 8,
          cellPadding: 3,
        },
        headStyles: {
          fillColor: [7, 19, 39],
          textColor: [255, 255, 255],
        },
        columnStyles: {
          0: { cellWidth: 75 },
          1: { fontStyle: 'bold' },
        },
      });

      y = ((doc as any).lastAutoTable?.finalY ?? y + 18) + 8;

      // =================================================
      // PAYMENT HISTORY
      // =================================================

      if (invoice.payments.length > 0) {
        if (y > pageHeight - 45) {
          doc.addPage();
          y = 20;
        }

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(7, 19, 39);
        doc.text('PAYMENT HISTORY', margin, y);

        const paymentRows = invoice.payments.map((payment) => [
          formatDate(payment.paymentDate),
          payment.paymentMethod.replaceAll('_', ' ').toUpperCase(),
          payment.referenceNumber || 'N/A',
          formatMoney(payment.amount, currency),
        ]);

        autoTable(doc, {
          startY: y + 4,
          head: [['DATE', 'METHOD', 'REFERENCE', 'AMOUNT PAID']],
          body: paymentRows,
          theme: 'grid',
          margin: {
            left: margin,
            right: margin,
          },
          styles: {
            font: 'helvetica',
            fontSize: 7,
            cellPadding: 3,
            textColor: [51, 65, 85],
          },
          headStyles: {
            fillColor: [7, 19, 39],
            textColor: [255, 255, 255],
          },
          columnStyles: {
            0: { cellWidth: 35 },
            1: { cellWidth: 35 },
            2: { cellWidth: 'auto' },
            3: { halign: 'right', cellWidth: 38 },
          },
        });

        y = ((doc as any).lastAutoTable?.finalY ?? y + 20) + 8;
      } else {
        if (y > pageHeight - 35) {
          doc.addPage();
          y = 20;
        }

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(100, 116, 139);
        doc.text(
          'No payments have been recorded for this invoice.',
          margin,
          y + 3
        );
        y += 12;
      }

      // =================================================
      // NOTES AND TERMS
      // =================================================

      if (invoice.notes) {
        if (y > pageHeight - 35) {
          doc.addPage();
          y = 20;
        }
        y = addSection(doc, 'NOTES', invoice.notes, y);
      }

      if (invoice.termsAndConditions) {
        if (y > pageHeight - 35) {
          doc.addPage();
          y = 20;
        }
        y = addSection(
          doc,
          'TERMS AND CONDITIONS',
          invoice.termsAndConditions,
          y
        );
      }

      // =================================================
      // FOOTER ON EVERY PAGE
      // =================================================

      const totalPages = doc.getNumberOfPages();

      for (let page = 1; page <= totalPages; page++) {
        doc.setPage(page);
        doc.setDrawColor(213, 170, 75);
        doc.setLineWidth(0.5);
        doc.line(
          margin,
          pageHeight - 15,
          pageWidth - margin,
          pageHeight - 15
        );

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(
          'PECE Sign and Seal | pirma.elektronika',
          margin,
          pageHeight - 9
        );
        doc.text(
          `Page ${page} of ${totalPages}`,
          pageWidth - margin,
          pageHeight - 9,
          { align: 'right' }
        );
      }

      // =================================================
      // DOWNLOAD PDF
      // =================================================

      const safeFilename = invoice.invoiceNumber.replace(
        /[^a-zA-Z0-9_-]/g,
        '_'
      );

      doc.save(`${safeFilename}.pdf`);
    } catch (err) {
      console.error('Invoice PDF generation error:', err);
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to generate invoice PDF.'
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={handleDownload}
        disabled={loading}
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#071327] px-4 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {loading ? (
          <LoaderCircle size={15} className="animate-spin" />
        ) : (
          <Download size={15} />
        )}
        {loading ? 'Generating Invoice...' : 'Download Invoice PDF'}
      </button>

      {error && (
        <p className="text-xs text-red-600" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
