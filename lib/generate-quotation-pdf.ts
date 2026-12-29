
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

interface QuotationPdfData {
  quotationNumber: string;
  inquiryReferenceNumber: string;

  customer: {
    fullName: string;
    companyName: string;
    email: string;
    contactNumber: string;
    projectLocation: string;
  };

  items: {
    description: string;
    quantity: number;
    unitPrice: number;
    amount: number;
  }[];

  subtotal: number;
  discountAmount: number;
  additionalCharges: number;
  totalAmount: number;

  currency: string;
  notes: string;
  termsAndConditions: string;
  validUntil: string | null;
  status: string;
  createdAt: string | null;
}

const NAVY: [number, number, number] = [7, 19, 39];
const BLUE: [number, number, number] = [37, 99, 235];
const GOLD: [number, number, number] = [202, 164, 75];
const GRAY: [number, number, number] = [100, 116, 139];
const LIGHT: [number, number, number] = [245, 247, 251];

function money(value: number) {
  return `PHP ${Number(value || 0).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function dateText(value: string | null) {
  if (!value) return 'Not specified';

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Not specified';
  }

  return date.toLocaleDateString('en-PH', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

function addTextSection(
  doc: jsPDF,
  title: string,
  content: string,
  startY: number
): number {
  const pageHeight = doc.internal.pageSize.getHeight();
  const left = 16;
  const contentWidth = 178;

  let y = startY;

  if (!content.trim()) return y;

  const lines = doc.splitTextToSize(content, contentWidth);
  const lineHeight = 5;

  if (y + 12 > pageHeight - 25) {
    doc.addPage();
    y = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...NAVY);
  doc.text(title, left, y);

  y += 8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(65, 75, 90);

  for (const line of lines as string[]) {
    if (y + lineHeight > pageHeight - 22) {
      doc.addPage();
      y = 20;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(65, 75, 90);
    }

    doc.text(line, left, y);
    y += lineHeight;
  }

  return y + 6;
}

export function generateQuotationPdf(
  quotation: QuotationPdfData
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // PDF metadata
  doc.setProperties({
    title: `Quotation ${quotation.quotationNumber}`,
    subject: 'PECE Sign and Seal Quotation',
    author: 'PECE Sign and Seal | pirma.elektronika',
    creator: 'PECE Sign and Seal Management System',
  });

  // =========================================
  // HEADER
  // =========================================

  doc.setFillColor(...NAVY);
  doc.rect(0, 0, pageWidth, 51, 'F');

  // PECE monogram
  doc.setFillColor(...BLUE);
  doc.roundedRect(16, 12, 21, 21, 3, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(255, 255, 255);
  doc.text('P', 26.5, 26.5, { align: 'center' });

  // Company branding
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text('PECE', 42, 19);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(190, 205, 225);
  doc.text('SIGN & SEAL | pirma.elektronika', 42, 25);

  doc.setFontSize(7);
  doc.setTextColor(...GOLD);
  doc.text(
    'PROFESSIONAL ELECTRONICS ENGINEERING SOLUTIONS',
    42,
    34
  );

  // Quotation title
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.setTextColor(255, 255, 255);
  doc.text('QUOTATION', pageWidth - 16, 20, {
    align: 'right',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);

  const isDraft = quotation.status === 'draft';

  if (isDraft) {
    doc.setTextColor(255, 205, 100);
    doc.text('DRAFT - NOT FOR CUSTOMER DISTRIBUTION', pageWidth - 16, 30, {
      align: 'right',
    });
  } else {
    doc.setTextColor(180, 215, 255);
    doc.text(
      quotation.status.toUpperCase(),
      pageWidth - 16,
      30,
      { align: 'right' }
    );
  }

  // Gold separator
  doc.setFillColor(...GOLD);
  doc.rect(0, 50, pageWidth, 1.2, 'F');

  // =========================================
  // QUOTATION INFORMATION
  // =========================================

  let y = 62;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...GRAY);
  doc.text('QUOTATION NUMBER', 16, y);
  doc.text('DATE ISSUED', 125, y);

  y += 6;

  doc.setFontSize(10);
  doc.setTextColor(...NAVY);
  doc.text(quotation.quotationNumber, 16, y);

  doc.text(dateText(quotation.createdAt), 125, y);

  y += 6;

  doc.setFontSize(7);
  doc.setTextColor(...GRAY);
  doc.text('RELATED INQUIRY REFERENCE', 16, y);
  doc.text('VALID UNTIL', 125, y);

  y += 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);
  doc.text(quotation.inquiryReferenceNumber, 16, y);
  doc.text(dateText(quotation.validUntil), 125, y);

  // =========================================
  // CUSTOMER INFORMATION
  // =========================================

  y += 12;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...NAVY);
  doc.text('CUSTOMER INFORMATION', 16, y);

  y += 5;

  doc.setFillColor(...LIGHT);
  doc.roundedRect(16, y, 178, 39, 2, 2, 'F');

  const leftX = 22;
  const rightX = 112;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.setTextColor(...GRAY);

  doc.text('CUSTOMER NAME', leftX, y + 8);
  doc.text('EMAIL ADDRESS', rightX, y + 8);

  doc.text('COMPANY', leftX, y + 19);
  doc.text('CONTACT NUMBER', rightX, y + 19);

  doc.text('PROJECT LOCATION', leftX, y + 30);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);

  doc.text(
    doc.splitTextToSize(quotation.customer.fullName || '—', 80)[0],
    leftX,
    y + 13
  );

  doc.text(
    doc.splitTextToSize(quotation.customer.email || '—', 75)[0],
    rightX,
    y + 13
  );

  doc.text(
    doc.splitTextToSize(
      quotation.customer.companyName || 'Not provided',
      80
    )[0],
    leftX,
    y + 24
  );

  doc.text(
    quotation.customer.contactNumber || '—',
    rightX,
    y + 24
  );

  doc.text(
    doc.splitTextToSize(
      quotation.customer.projectLocation || '—',
      160
    )[0],
    leftX,
    y + 35
  );

  // =========================================
  // QUOTATION ITEMS TABLE
  // =========================================

  y += 49;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(...NAVY);
  doc.text('QUOTATION BREAKDOWN', 16, y);

  y += 5;

  autoTable(doc, {
    startY: y,

    margin: {
      left: 16,
      right: 16,
      bottom: 20,
    },

    head: [
      [
        'DESCRIPTION',
        'QUANTITY',
        'UNIT PRICE',
        'AMOUNT',
      ],
    ],

    body: quotation.items.map((item) => [
      item.description,
      String(item.quantity),
      money(item.unitPrice),
      money(item.amount),
    ]),

    theme: 'grid',

    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 3,
      textColor: NAVY,
      lineColor: [225, 230, 238],
      lineWidth: 0.2,
      valign: 'middle',
    },

    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 7,
    },

    alternateRowStyles: {
      fillColor: [248, 250, 253],
    },

    columnStyles: {
      0: { cellWidth: 83 },
      1: { cellWidth: 23, halign: 'center' },
      2: { cellWidth: 34, halign: 'right' },
      3: { cellWidth: 38, halign: 'right' },
    },
  });

  const tableEndY =
    (
      doc as jsPDF & {
        lastAutoTable?: { finalY: number };
      }
    ).lastAutoTable?.finalY ?? y + 20;

  // =========================================
  // FINANCIAL SUMMARY
  // =========================================

  let summaryY = tableEndY + 9;

  if (summaryY + 41 > pageHeight - 22) {
    doc.addPage();
    summaryY = 20;
  }

  const summaryX = 105;
  const summaryWidth = 89;

  doc.setFillColor(...LIGHT);
  doc.roundedRect(
    summaryX,
    summaryY,
    summaryWidth,
    41,
    2,
    2,
    'F'
  );

  const textRight = summaryX + summaryWidth - 6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...GRAY);

  doc.text('Subtotal', summaryX + 6, summaryY + 9);
  doc.text(
    money(quotation.subtotal),
    textRight,
    summaryY + 9,
    { align: 'right' }
  );

  doc.text('Discount', summaryX + 6, summaryY + 16);
  doc.setTextColor(16, 130, 75);
  doc.text(
    `-${money(quotation.discountAmount)}`,
    textRight,
    summaryY + 16,
    { align: 'right' }
  );

  doc.setTextColor(...GRAY);
  doc.text(
    'Additional Charges',
    summaryX + 6,
    summaryY + 23
  );

  doc.text(
    money(quotation.additionalCharges),
    textRight,
    summaryY + 23,
    { align: 'right' }
  );

  doc.setDrawColor(210, 218, 230);
  doc.line(
    summaryX + 5,
    summaryY + 27,
    summaryX + summaryWidth - 5,
    summaryY + 27
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);
  doc.text('TOTAL AMOUNT', summaryX + 6, summaryY + 35);

  doc.setTextColor(...BLUE);
  doc.setFontSize(10);

  doc.text(
    money(quotation.totalAmount),
    textRight,
    summaryY + 35,
    { align: 'right' }
  );

  // =========================================
  // NOTES AND TERMS
  // =========================================

  let sectionY = summaryY + 51;

  if (quotation.notes) {
    sectionY = addTextSection(
      doc,
      'ADDITIONAL NOTES',
      quotation.notes,
      sectionY
    );
  }

  if (quotation.termsAndConditions) {
    sectionY = addTextSection(
      doc,
      'TERMS AND CONDITIONS',
      quotation.termsAndConditions,
      sectionY
    );
  }

  // =========================================
  // PROFESSIONAL REVIEW / AUTHORIZATION
  // =========================================

  if (sectionY + 43 > pageHeight - 22) {
    doc.addPage();
    sectionY = 22;
  }

  doc.setDrawColor(215, 222, 233);
  doc.line(16, sectionY, 194, sectionY);

  sectionY += 8;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...NAVY);

  doc.text(
    'PROFESSIONAL REVIEW AND AUTHORIZATION',
    16,
    sectionY
  );

  sectionY += 10;

  doc.setDrawColor(...GRAY);
  doc.line(16, sectionY + 8, 85, sectionY + 8);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...GRAY);

  doc.text('Authorized Professional', 16, sectionY + 13);

  doc.text(
    'To be completed by the responsible professional after review.',
    16,
    sectionY + 23
  );

  doc.text(
    'This quotation does not itself constitute an engineering sign-and-seal authorization.',
    16,
    sectionY + 29
  );

  // =========================================
  // PAGE FOOTERS
  // =========================================

  const pageCount = doc.getNumberOfPages();

  for (let page = 1; page <= pageCount; page++) {
    doc.setPage(page);

    doc.setDrawColor(220, 226, 235);
    doc.line(16, pageHeight - 16, 194, pageHeight - 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...GRAY);

    doc.text(
      'PECE Sign and Seal | pirma.elektronika',
      16,
      pageHeight - 10
    );

    doc.text(
      `Page ${page} of ${pageCount}`,
      194,
      pageHeight - 10,
      { align: 'right' }
    );
  }

  const safeFileName = quotation.quotationNumber.replace(
    /[^a-zA-Z0-9_-]/g,
    '_'
  );

  doc.save(`${safeFileName}.pdf`);
}
