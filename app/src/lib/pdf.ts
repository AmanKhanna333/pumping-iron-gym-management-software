import type { DB, Payment } from '../data/types';
import { fmtDate, fmtTime } from './dates';
import { fmtPhone } from './format';

const MODE: Record<Payment['mode'], string> = { cash: 'Cash', upi: 'UPI', card: 'Card' };
const rs = (n: number) => `Rs. ${Math.round(n).toLocaleString('en-IN')}`;

/** A small receipt PDF (100 x 150 mm), ready to share on WhatsApp. */
export async function receiptPdf(d: DB, p: Payment, balance: number): Promise<Blob> {
  const { jsPDF } = await import('jspdf');
  const doc = new jsPDF({ unit: 'mm', format: [100, 150] });
  const s = d.settings;
  let y = 14;
  doc.setFillColor(17, 17, 17);
  doc.rect(0, 0, 100, 26, 'F');
  doc.setTextColor(245, 183, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(s.gymName.toUpperCase(), 8, y);
  doc.setTextColor(230, 225, 215);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`${s.address}  |  ${fmtPhone(s.phone)}`, 8, y + 6);
  y = 38;
  doc.setTextColor(17, 17, 17);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Payment receipt', 8, y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(p.receiptNo, 92, y, { align: 'right' });
  y += 10;
  const line = (label: string, value: string) => {
    doc.setTextColor(95, 90, 82);
    doc.text(label, 8, y);
    doc.setTextColor(17, 17, 17);
    doc.text(value, 40, y, { maxWidth: 52 });
    y += 7.5;
  };
  line('Date', `${fmtDate(p.date)}, ${fmtTime(p.at)}`);
  line('Received from', p.payerName);
  if (p.payerPhone) line('Phone', fmtPhone(p.payerPhone));
  line('For', p.for.label);
  line('Paid by', MODE[p.mode]);
  if (p.note) line('Note', p.note);
  y += 2;
  doc.setDrawColor(185, 177, 164);
  doc.setLineDashPattern([1, 1], 0);
  doc.line(8, y, 92, y);
  y += 10;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Amount paid', 8, y);
  doc.text(rs(p.amount), 92, y, { align: 'right' });
  y += 9;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Balance left', 8, y);
  doc.text(rs(balance), 92, y, { align: 'right' });
  y += 14;
  doc.setFontSize(8.5);
  doc.setTextColor(95, 90, 82);
  doc.text(`Received by ${p.by}. Thank you for training with us.`, 8, y);
  return doc.output('blob');
}

/** Opens the phone's share sheet (WhatsApp etc.) with the file; on computers, downloads it instead. */
/** iPhone and iPad: Safari drops the file when text goes with it, so there the text is copied instead. */
const isIos = () => /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/**
 * Share a file (to WhatsApp and others) from the phone's share menu, or save it where sharing isn't possible.
 * On Android the text goes with the file as its caption. On iPhone the text is copied, ready to paste
 * as the caption ('copied'). Call it straight from a tap: phones only allow sharing right after one.
 */
export async function shareFile(blob: Blob, filename: string, text: string): Promise<'shared' | 'copied' | 'downloaded' | 'cancelled'> {
  const file = new File([blob], filename, { type: blob.type });
  const nav = navigator as Navigator & { canShare?: (data: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    const ios = isIos();
    // Start copying in the same tap, before the share menu opens.
    const copied = ios && text ? navigator.clipboard?.writeText(text).then(() => true, () => false) ?? Promise.resolve(false) : Promise.resolve(false);
    try {
      await nav.share(ios ? { files: [file] } : { files: [file], text });
      return (await copied) ? 'copied' : 'shared';
    } catch {
      return 'cancelled';
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return 'downloaded';
}
