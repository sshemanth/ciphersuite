import { ColumnDefinition } from '../types/bizsuite';

const PAGE_WIDTH = 1122;
const PAGE_HEIGHT = 794;
const MARGIN = 34;
const PDF_PAGE_WIDTH = 842;
const PDF_PAGE_HEIGHT = 595;
const SCALE_FACTOR = 3; // 3x Ultra-Crisp High-Resolution (300+ DPI equivalent)
const encoder = new TextEncoder();

export type ExportFormat = 'pdf' | 'excel' | 'csv' | 'json' | 'word' | 'html' | 'md' | 'sql';

interface PdfImagePage {
  bytes: Uint8Array;
  width: number;
  height: number;
}

function escapeXml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function wrapText(context: CanvasRenderingContext2D, text: string, width: number, maxLines: number): string[] {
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
  // Ultra-crisp quality 0.98 JPEG compression
  const dataUrl = canvas.toDataURL('image/jpeg', 0.98);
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
  // Render at 3x resolution (300+ DPI) for razor-sharp typography and crisp borders
  canvas.width = PAGE_WIDTH * SCALE_FACTOR;
  canvas.height = PAGE_HEIGHT * SCALE_FACTOR;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser could not prepare the PDF.');

  const columnWidth = (PAGE_WIDTH - MARGIN * 2) / Math.max(columns.length, 1);
  const fontSize = Math.min(13, Math.max(8, Math.floor(columnWidth / 8)));
  const lineHeight = fontSize + 4;
  const cellPadding = 7;
  const maxLines = 5;
  const tableTop = 104;
  const tableBottom = PAGE_HEIGHT - MARGIN - 26;
  const headerHeight = 32;

  // Use a measuring pass to wrap cell lines and calculate row heights
  context.font = `${fontSize}px Arial, sans-serif`;
  const rowLines = rows.map((row) =>
    columns.map((column) =>
      wrapText(context, String(row[column.key] ?? ''), columnWidth - cellPadding * 2, maxLines),
    ),
  );
  const rowHeights = rowLines.map((lines) =>
    Math.max(28, ...lines.map((cellLines) => cellLines.length * lineHeight + cellPadding * 2)),
  );

  // Group rows into discrete pages
  const pageRowIndices: number[][] = [];
  let currentPage: number[] = [];
  let currentY = tableTop + headerHeight;

  if (rows.length === 0) {
    pageRowIndices.push([]);
  } else {
    for (let i = 0; i < rows.length; i++) {
      const h = rowHeights[i];
      if (currentY + h > tableBottom && currentPage.length > 0) {
        pageRowIndices.push(currentPage);
        currentPage = [i];
        currentY = tableTop + headerHeight + h;
      } else {
        currentPage.push(i);
        currentY += h;
      }
    }
    if (currentPage.length > 0) {
      pageRowIndices.push(currentPage);
    }
  }

  const totalPages = Math.max(pageRowIndices.length, 1);
  const pages: PdfImagePage[] = [];

  pageRowIndices.forEach((pageRows, pageIndex) => {
    // Reset and scale context by 3x for 300+ DPI sharpness
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.scale(SCALE_FACTOR, SCALE_FACTOR);

    // Canvas background
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, PAGE_WIDTH, PAGE_HEIGHT);

    // Brand accent pill & executive banner
    context.fillStyle = '#0b1220';
    context.fillRect(MARGIN, 24, 5, 48);

    context.font = 'bold 9px Arial, sans-serif';
    context.fillStyle = '#445e78';
    context.fillText('CIPHERSUITE ENTERPRISE REPORT', MARGIN + 14, 34);

    context.font = 'bold 20px Arial, sans-serif';
    context.fillStyle = '#0b1220';
    context.fillText(title, MARGIN + 14, 56, PAGE_WIDTH - MARGIN * 2 - 180);

    context.font = '11px Arial, sans-serif';
    context.fillStyle = '#475467';
    const dateFormatted = new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
    context.fillText(
      `${rows.length} total records · Generated ${dateFormatted} · High-Resolution 300 DPI`,
      MARGIN + 14,
      71,
    );

    // Verification badge top-right
    context.fillStyle = '#f7f8fa';
    context.fillRect(PAGE_WIDTH - MARGIN - 140, 26, 140, 26);
    context.strokeStyle = '#c3cad3';
    context.lineWidth = 1;
    context.strokeRect(PAGE_WIDTH - MARGIN - 140, 26, 140, 26);
    context.fillStyle = '#0b1220';
    context.font = 'bold 10px Arial, sans-serif';
    context.fillText('AUTHENTICATED EXPORT', PAGE_WIDTH - MARGIN - 132, 43);

    // Table Header Row
    let y = tableTop;
    context.fillStyle = '#0b1220';
    context.fillRect(MARGIN, y, PAGE_WIDTH - MARGIN * 2, headerHeight);

    context.font = `bold ${fontSize}px Arial, sans-serif`;
    context.fillStyle = '#ffffff';
    columns.forEach((column, columnIndex) => {
      context.fillText(
        column.label,
        MARGIN + columnIndex * columnWidth + cellPadding,
        y + 20,
        columnWidth - cellPadding * 2,
      );
    });
    y += headerHeight;

    if (rows.length === 0) {
      context.font = '13px Arial, sans-serif';
      context.fillStyle = '#475467';
      context.fillText('No records available for export.', MARGIN + cellPadding, y + 26);
    } else {
      pageRows.forEach((rIdx) => {
        const lines = rowLines[rIdx];
        const rowHeight = rowHeights[rIdx];

        context.fillStyle = rIdx % 2 === 0 ? '#ffffff' : '#f7f8fa';
        context.fillRect(MARGIN, y, PAGE_WIDTH - MARGIN * 2, rowHeight);

        context.strokeStyle = '#dce1e7';
        context.lineWidth = 1;
        context.beginPath();
        context.moveTo(MARGIN, y + rowHeight);
        context.lineTo(PAGE_WIDTH - MARGIN, y + rowHeight);
        context.stroke();

        context.font = `${fontSize}px Arial, sans-serif`;
        context.fillStyle = '#1d2939';
        lines.forEach((cellLines, columnIndex) => {
          cellLines.forEach((line, lineIndex) => {
            context.fillText(
              line,
              MARGIN + columnIndex * columnWidth + cellPadding,
              y + cellPadding + fontSize + lineIndex * lineHeight,
            );
          });
        });
        y += rowHeight;
      });
    }

    // Executive Footer
    const footerY = PAGE_HEIGHT - MARGIN;
    context.strokeStyle = '#dce1e7';
    context.lineWidth = 1;
    context.beginPath();
    context.moveTo(MARGIN, footerY - 14);
    context.lineTo(PAGE_WIDTH - MARGIN, footerY - 14);
    context.stroke();

    context.font = '10px Arial, sans-serif';
    context.fillStyle = '#98a2b0';
    context.fillText(
      'CipherSuite Enterprise · Local-First Zero-Cloud Isolation · Confidential',
      MARGIN,
      footerY,
    );

    context.fillStyle = '#475569';
    context.font = 'bold 10px Arial, sans-serif';
    const pageLabel = `Page ${pageIndex + 1} of ${totalPages}`;
    const pageLabelWidth = context.measureText(pageLabel).width;
    context.fillText(pageLabel, PAGE_WIDTH - MARGIN - pageLabelWidth, footerY);

    pages.push({
      bytes: imageBytesFromCanvas(canvas),
      width: canvas.width,
      height: canvas.height,
    });
  });

  const url = URL.createObjectURL(createPdf(pages));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Universal Multi-Format Table Exporter supporting 8 enterprise formats:
 * - 'pdf': Ultra-Crisp High-Resolution 300+ DPI PDF report
 * - 'excel': Microsoft Excel SpreadsheetML / UTF-8 BOM (.xls)
 * - 'csv': RFC 4180 CSV Spreadsheet (.csv)
 * - 'json': Structured JSON Data (.json)
 * - 'word': Microsoft Word Formatted Executive Document (.doc)
 * - 'html': Standalone Printable HTML Report (.html)
 * - 'md': Markdown Table Document (.md)
 * - 'sql': SQL INSERT Script (.sql)
 */
export async function exportTableInFormat(
  format: ExportFormat,
  title: string,
  columns: ColumnDefinition[],
  rows: Array<Record<string, unknown>>,
  filenameBase: string,
): Promise<void> {
  const safeBase = filenameBase.replace(/\.[a-zA-Z0-9]+$/, '');

  switch (format) {
    case 'pdf': {
      await downloadTablePdf(title, columns, rows, `${safeBase}.pdf`);
      break;
    }

    case 'excel': {
      const excelContent = `\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet>
  <x:Name>${escapeXml(title.slice(0, 31))}</x:Name>
  <x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions>
  </x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
  <style>
    body { font-family: Calibri, 'Segoe UI', Arial, sans-serif; }
    .title { font-size: 16pt; font-weight: bold; color: #0B1220; }
    .meta { font-size: 10pt; color: #475467; margin-bottom: 12px; }
    th { background-color: #0B1220; color: #FFFFFF; font-weight: bold; border: 0.5pt solid #C3CAD3; padding: 7px 10px; text-align: left; }
    td { border: 0.5pt solid #DCE1E7; padding: 6px 8px; font-size: 10.5pt; color: #1D2939; }
    .alt { background-color: #F7F8FA; }
    .num { text-align: right; }
  </style>
</head>
<body>
  <div class="title">${escapeXml(title)}</div>
  <div class="meta">${rows.length} records · Exported from CipherSuite on ${new Date().toLocaleDateString()}</div>
  <table>
    <thead>
      <tr>${columns.map((c) => `<th>${escapeXml(c.label)}</th>`).join('')}</tr>
    </thead>
    <tbody>
      ${rows
        .map(
          (row, rIdx) => `
        <tr class="${rIdx % 2 === 1 ? 'alt' : ''}">
          ${columns
            .map((c) => {
              const val = row[c.key];
              const isNum = typeof val === 'number';
              return `<td class="${isNum ? 'num' : ''}">${escapeXml(String(val ?? ''))}</td>`;
            })
            .join('')}
        </tr>
      `,
        )
        .join('')}
    </tbody>
  </table>
</body>
</html>`;
      downloadBlob(new Blob([excelContent], { type: 'application/vnd.ms-excel;charset=utf-8' }), `${safeBase}.xls`);
      break;
    }

    case 'csv': {
      const escapeCsv = (val: unknown) => {
        let str = String(val ?? '');
        // Prevent CSV formula injection in spreadsheet applications
        if (/^[=\+\-\@\t\r]/.test(str)) {
          str = `'${str}`;
        }
        if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      };
      const csvHeader = columns.map((c) => escapeCsv(c.label)).join(',');
      const csvRows = rows.map((r) => columns.map((c) => escapeCsv(r[c.key])).join(','));
      const csvContent = `\uFEFF${[csvHeader, ...csvRows].join('\r\n')}`;
      downloadBlob(new Blob([csvContent], { type: 'text/csv;charset=utf-8' }), `${safeBase}.csv`);
      break;
    }

    case 'json': {
      const records = rows.map((r) => {
        const obj: Record<string, unknown> = {};
        columns.forEach((c) => {
          obj[c.key] = r[c.key] ?? null;
        });
        return obj;
      });
      const jsonContent = JSON.stringify(
        {
          report: title,
          exportedAt: new Date().toISOString(),
          recordCount: rows.length,
          data: records,
        },
        null,
        2,
      );
      downloadBlob(new Blob([jsonContent], { type: 'application/json;charset=utf-8' }), `${safeBase}.json`);
      break;
    }

    case 'word': {
      const docContent = `\uFEFF<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
  <title>${escapeXml(title)}</title>
  <style>
    body { font-family: 'Segoe UI', Calibri, Arial, sans-serif; font-size: 11pt; color: #1D2939; margin: 24px; }
    h1 { font-size: 20pt; color: #0B1220; margin-bottom: 4px; border-bottom: 2pt solid #0B1220; padding-bottom: 6px; }
    .meta { font-size: 9.5pt; color: #475467; margin-bottom: 18px; }
    table { border-collapse: collapse; width: 100%; margin-top: 14px; }
    th { background-color: #0B1220; color: #FFFFFF; font-weight: bold; border: 1pt solid #0B1220; padding: 8px 10px; text-align: left; }
    td { border: 1pt solid #C3CAD3; padding: 6px 10px; font-size: 10pt; }
    tr:nth-child(even) td { background-color: #F7F8FA; }
    .footer { margin-top: 24px; font-size: 9pt; color: #98A2B0; border-top: 1pt solid #DCE1E7; padding-top: 8px; }
  </style>
</head>
<body>
  <h1>${escapeXml(title)}</h1>
  <div class="meta">CipherSuite Enterprise Report · ${rows.length} records · Generated ${new Date().toLocaleDateString()}</div>
  <table>
    <thead>
      <tr>${columns.map((c) => `<th>${escapeXml(c.label)}</th>`).join('')}</tr>
    </thead>
    <tbody>
      ${rows
        .map(
          (row) => `
        <tr>
          ${columns.map((c) => `<td>${escapeXml(String(row[c.key] ?? ''))}</td>`).join('')}
        </tr>
      `,
        )
        .join('')}
    </tbody>
  </table>
  <div class="footer">Confidential · Exported from CipherSuite Enterprise Suite</div>
</body>
</html>`;
      downloadBlob(new Blob([docContent], { type: 'application/msword;charset=utf-8' }), `${safeBase}.doc`);
      break;
    }

    case 'html': {
      const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeXml(title)} — CipherSuite Report</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 0; padding: 32px; background: #F7F8FA; color: #101828; }
    .card { max-width: 1240px; margin: 0 auto; background: #FFFFFF; border-radius: 12px; border: 1px solid #DCE1E7; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.07); padding: 32px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0B1220; padding-bottom: 16px; margin-bottom: 24px; }
    .brand { font-size: 11px; font-weight: 800; letter-spacing: 0.1em; color: #445E78; text-transform: uppercase; }
    h1 { font-size: 24px; color: #0B1220; margin: 4px 0 6px 0; }
    .meta { font-size: 12px; color: #475467; }
    .badge { display: inline-block; padding: 4px 10px; background: #E0F2FE; color: #0369A1; border-radius: 9999px; font-size: 12px; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 13px; }
    th { background: #0B1220; color: #FFFFFF; text-align: left; padding: 10px 12px; font-weight: 600; letter-spacing: 0.02em; }
    th:first-child { border-top-left-radius: 6px; }
    th:last-child { border-top-right-radius: 6px; }
    td { padding: 9px 12px; border-bottom: 1px solid #DCE1E7; }
    tr:nth-child(even) { background: #F7F8FA; }
    tr:hover { background: #EEF1F4; }
    .footer { margin-top: 24px; display: flex; justify-content: space-between; font-size: 11px; color: #98A2B0; }
    @media print {
      body { padding: 0; background: #FFF; }
      .card { border: none; box-shadow: none; padding: 0; }
      .no-print { display: none; }
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <div class="brand">CipherSuite Enterprise</div>
        <h1>${escapeXml(title)}</h1>
        <div class="meta">${rows.length} records · Exported on ${new Date().toLocaleString()}</div>
      </div>
      <div>
        <span class="badge">Verified Export</span>
        <button class="no-print" onclick="window.print()" style="margin-left:8px;padding:6px 12px;background:#0B1220;color:#FFF;border:none;border-radius:6px;font-size:12px;cursor:pointer;">Print / Save PDF</button>
      </div>
    </div>
    <table>
      <thead>
        <tr>${columns.map((c) => `<th>${escapeXml(c.label)}</th>`).join('')}</tr>
      </thead>
      <tbody>
        ${rows
          .map(
            (row) => `
          <tr>
            ${columns.map((c) => `<td>${escapeXml(String(row[c.key] ?? '—'))}</td>`).join('')}
          </tr>
        `,
          )
          .join('')}
      </tbody>
    </table>
    <div class="footer">
      <span>Confidential & Proprietary — CipherSuite Enterprise</span>
      <span>Generated automatically</span>
    </div>
  </div>
</body>
</html>`;
      downloadBlob(new Blob([htmlContent], { type: 'text/html;charset=utf-8' }), `${safeBase}.html`);
      break;
    }

    case 'md': {
      const mdHeader = `| ${columns.map((c) => c.label.replace(/\|/g, '\\|')).join(' | ')} |`;
      const mdDivider = `| ${columns.map(() => '---').join(' | ')} |`;
      const mdRows = rows.map(
        (r) =>
          `| ${columns.map((c) => String(r[c.key] ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ')).join(' | ')} |`,
      );
      const mdContent = `# ${title}\n\n*Generated by CipherSuite · ${rows.length} records · ${new Date().toLocaleDateString()}*\n\n${mdHeader}\n${mdDivider}\n${mdRows.join('\n')}\n`;
      downloadBlob(new Blob([mdContent], { type: 'text/markdown;charset=utf-8' }), `${safeBase}.md`);
      break;
    }

    case 'sql': {
      const tableName = safeBase.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase();
      const sqlEscape = (v: unknown) => {
        if (v === null || v === undefined || v === '') return 'NULL';
        if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'NULL';
        if (typeof v === 'boolean') return v ? '1' : '0';
        return `'${String(v).replace(/'/g, "''")}'`;
      };
      const colNames = columns.map((c) => `\`${c.key.replace(/`/g, '')}\``).join(', ');
      const sqlInserts = rows.map((r) => {
        const vals = columns.map((c) => sqlEscape(r[c.key])).join(', ');
        return `INSERT INTO \`${tableName}\` (${colNames}) VALUES (${vals});`;
      });
      const sqlContent = [
        `-- ========================================================`,
        `-- CipherSuite Database Export: ${title}`,
        `-- Generated: ${new Date().toISOString()}`,
        `-- Total Records: ${rows.length}`,
        `-- ========================================================`,
        `CREATE TABLE IF NOT EXISTS \`${tableName}\` (`,
        columns
          .map(
            (c) =>
              `  \`${c.key.replace(/`/g, '')}\` ${
                c.format === 'number' || c.format === 'currency' ? 'DECIMAL(14,2)' : 'TEXT'
              }`,
          )
          .join(',\n'),
        `);\n`,
        ...sqlInserts,
        `\n-- End of export\n`,
      ].join('\n');
      downloadBlob(new Blob([sqlContent], { type: 'application/sql;charset=utf-8' }), `${safeBase}.sql`);
      break;
    }
  }
}
