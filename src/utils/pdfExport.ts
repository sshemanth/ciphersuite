import { ColumnDefinition } from '../types/bizsuite';

const PAGE_WIDTH = 1122;
const PAGE_HEIGHT = 794;
const MARGIN = 34;
const PDF_PAGE_WIDTH = 842;
const PDF_PAGE_HEIGHT = 595;
const encoder = new TextEncoder();

interface PdfImagePage {
  bytes: Uint8Array;
  width: number;
  height: number;
}

function wrapText(context: CanvasRenderingContext2D, text: string, width: number, maxLines: number) {
  const words = text
    .split(/\s+/)
    .filter(Boolean)
    .flatMap((word) => {
      if (context.measureText(word).width <= width) return [word];
      const parts: string[] = [];
      let part = '';
      for (const character of word) {
        if (part && context.measureText(part + character).width > width) {
          parts.push(part);
          part = character;
        } else {
          part += character;
        }
      }
      if (part) parts.push(part);
      return parts;
    });
  const lines: string[] = [];
  let line = '';

  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (context.measureText(candidate).width <= width || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);

  if (lines.length > maxLines) {
    const visible = lines.slice(0, maxLines);
    let last = visible[maxLines - 1];
    while (last && context.measureText(`${last}…`).width > width) {
      last = last.slice(0, -1);
    }
    visible[maxLines - 1] = `${last}…`;
    return visible;
  }
  return lines.length ? lines : [''];
}

function imageBytesFromCanvas(canvas: HTMLCanvasElement): Uint8Array {
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

function createPdf(pages: PdfImagePage[]): Blob {
  const objects: Array<string | { prefix: string; bytes: Uint8Array; suffix: string }> = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    `<< /Type /Pages /Kids [${pages.map((_, index) => `${3 + index * 3} 0 R`).join(' ')}] /Count ${pages.length} >>`,
  ];

  pages.forEach((page, index) => {
    const pageObject = 3 + index * 3;
    const imageObject = pageObject + 1;
    const contentObject = pageObject + 2;
    const content = `q\n${PDF_PAGE_WIDTH} 0 0 ${PDF_PAGE_HEIGHT} 0 0 cm\n/Im0 Do\nQ\n`;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_PAGE_WIDTH} ${PDF_PAGE_HEIGHT}] /Resources << /XObject << /Im0 ${imageObject} 0 R >> >> /Contents ${contentObject} 0 R >>`,
      {
        prefix: `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`,
        bytes: page.bytes,
        suffix: '\nendstream',
      },
      `<< /Length ${encoder.encode(content).length} >>\nstream\n${content}endstream`,
    );
  });

  const chunks: Uint8Array[] = [new Uint8Array([37, 80, 68, 70, 45, 49, 46, 52, 10, 37, 226, 227, 207, 211, 10])];
  const offsets = [0];
  let byteLength = chunks[0].length;

  objects.forEach((object, index) => {
    offsets.push(byteLength);
    const id = `${index + 1} 0 obj\n`;
    const prefix = typeof object === 'string' ? `${id}${object}\nendobj\n` : `${id}${object.prefix}`;
    const prefixBytes = encoder.encode(prefix);
    chunks.push(prefixBytes);
    byteLength += prefixBytes.length;
    if (typeof object !== 'string') {
      chunks.push(object.bytes);
      byteLength += object.bytes.length;
      const suffixBytes = encoder.encode(`${object.suffix}\nendobj\n`);
      chunks.push(suffixBytes);
      byteLength += suffixBytes.length;
    }
  });

  const xrefOffset = byteLength;
  const xref = [
    `xref\n0 ${objects.length + 1}\n`,
    '0000000000 65535 f \n',
    ...offsets.slice(1).map((offset) => `${String(offset).padStart(10, '0')} 00000 n \n`),
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  ].join('');
  chunks.push(encoder.encode(xref));
  const parts: ArrayBuffer[] = chunks.map((chunk) => {
    const copy = new ArrayBuffer(chunk.byteLength);
    new Uint8Array(copy).set(chunk);
    return copy;
  });
  return new Blob(parts, { type: 'application/pdf' });
}

export async function downloadTablePdf(
  title: string,
  columns: ColumnDefinition[],
  rows: Array<Record<string, unknown>>,
  filename: string,
): Promise<void> {
  const canvas = document.createElement('canvas');
  canvas.width = PAGE_WIDTH;
  canvas.height = PAGE_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser could not prepare the PDF.');

  const columnWidth = (PAGE_WIDTH - MARGIN * 2) / Math.max(columns.length, 1);
  const fontSize = Math.min(13, Math.max(8, Math.floor(columnWidth / 8)));
  const lineHeight = fontSize + 4;
  const cellPadding = 7;
  const maxLines = 5;
  const tableTop = 118;
  const tableBottom = PAGE_HEIGHT - MARGIN;
  const rowLines = rows.map((row) =>
    columns.map((column) => {
      context.font = `${fontSize}px Arial, sans-serif`;
      return wrapText(context, String(row[column.key] ?? ''), columnWidth - cellPadding * 2, maxLines);
    }),
  );
  const pages: PdfImagePage[] = [];
  let rowIndex = 0;

  do {
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);
    context.fillStyle = '#0f2a4a';
    context.font = 'bold 24px Arial, sans-serif';
    context.fillText(title, MARGIN, 42, PAGE_WIDTH - MARGIN * 2);
    context.fillStyle = '#475569';
    context.font = '12px Arial, sans-serif';
    context.fillText(`${rows.length} records · ${new Date().toLocaleDateString()}`, MARGIN, 64);

    let y = tableTop;
    context.fillStyle = '#eaf0f6';
    context.fillRect(MARGIN, y, PAGE_WIDTH - MARGIN * 2, 34);
    context.font = `bold ${fontSize}px Arial, sans-serif`;
    context.fillStyle = '#0f2a4a';
    columns.forEach((column, columnIndex) => {
      context.fillText(column.label, MARGIN + columnIndex * columnWidth + cellPadding, y + 22, columnWidth - cellPadding * 2);
    });
    y += 34;

    if (rows.length === 0) {
      context.font = '14px Arial, sans-serif';
      context.fillStyle = '#475569';
      context.fillText('No records to export.', MARGIN + cellPadding, y + 24);
    }

    while (rowIndex < rows.length) {
      const lines = rowLines[rowIndex];
      const rowHeight = Math.max(30, ...lines.map((cellLines) => cellLines.length * lineHeight + cellPadding * 2));
      if (y + rowHeight > tableBottom && y > tableTop + 34) break;

      context.fillStyle = rowIndex % 2 === 0 ? '#ffffff' : '#f8fafc';
      context.fillRect(MARGIN, y, PAGE_WIDTH - MARGIN * 2, rowHeight);
      context.strokeStyle = '#dbe3ec';
      context.beginPath();
      context.moveTo(MARGIN, y + rowHeight);
      context.lineTo(PAGE_WIDTH - MARGIN, y + rowHeight);
      context.stroke();
      context.font = `${fontSize}px Arial, sans-serif`;
      context.fillStyle = '#1e293b';
      lines.forEach((cellLines, columnIndex) => {
        cellLines.forEach((line, lineIndex) => {
          context.fillText(line, MARGIN + columnIndex * columnWidth + cellPadding, y + cellPadding + fontSize + lineIndex * lineHeight);
        });
      });
      y += rowHeight;
      rowIndex += 1;
    }
    pages.push({ bytes: imageBytesFromCanvas(canvas), width: canvas.width, height: canvas.height });
  } while (rowIndex < rows.length);

  const url = URL.createObjectURL(createPdf(pages));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
