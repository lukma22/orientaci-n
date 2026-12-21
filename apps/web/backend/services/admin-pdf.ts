import fontkit from '@pdf-lib/fontkit';
import { PDFDocument, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import type { Cell, Table } from './admin-export';
import { readPdfFont } from './pdf-font';

// Reportes del panel en PDF: título, datos del reporte y tablas que continúan en
// las páginas siguientes repitiendo su cabecera. Fondo claro, para imprimir.

export interface PdfSection {
  heading: string;
  /** Texto breve bajo el título de la sección. */
  note?: string;
  table: Table;
  /** Peso relativo del ancho de cada columna (por defecto, según su contenido). */
  widths?: number[];
  /** Columnas alineadas a la derecha (números). */
  numeric?: number[];
}

export interface PdfReport {
  title: string;
  /** Líneas bajo el título: filtros, fecha de generación… */
  meta: string[];
  sections: PdfSection[];
  landscape?: boolean;
}

const A4: [number, number] = [595.28, 841.89];
const MARGIN = 40;
const SIZE = { title: 18, meta: 9, heading: 12, note: 8.5, cell: 8, footer: 7.5 };
const PAD = 4;
const LINE = 1.25;
const INK = rgb(0.1, 0.12, 0.14);
const MUTED = rgb(0.4, 0.44, 0.48);
const RULE = rgb(0.82, 0.85, 0.87);
const HEAD_BG = rgb(0.93, 0.95, 0.88);
const ACCENT = rgb(0.52, 0.6, 0.12);

const NUMBER = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 2 });

/** Texto de una celda: números con formato de Ecuador (50,5) y sin caracteres de control. */
const clean = (value: Cell) =>
  (value === null ? '' : typeof value === 'number' ? NUMBER.format(value) : value).replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, ' ');

/** Parte el texto en líneas que caben en `width`; corta también palabras más largas que la columna. */
export function wrapText(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const paragraph of clean(text).split(/\r?\n/)) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= width) { line = candidate; continue; }
      if (line) lines.push(line);
      line = '';
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > width && rest.length > 1) {
        let cut = rest.length - 1;
        while (cut > 1 && font.widthOfTextAtSize(rest.slice(0, cut), size) > width) cut--;
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines.length ? lines : [''];
}

export async function toPdf(report: PdfReport): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const font = await pdf.embedFont(new Uint8Array(await readPdfFont()), { subset: true });
  pdf.setTitle(report.title);
  pdf.setCreator('Brújula');

  const [pageW, pageH] = report.landscape ? [A4[1], A4[0]] : A4;
  const usable = pageW - MARGIN * 2;
  let page: PDFPage = pdf.addPage([pageW, pageH]);
  let y = pageH - MARGIN;

  const text = (value: string, x: number, size: number, color = INK) => page.drawText(value, { x, y, size, font, color });
  const newPage = () => { page = pdf.addPage([pageW, pageH]); y = pageH - MARGIN; };
  const ensure = (height: number) => { if (y - height < MARGIN + 16) newPage(); };

  // Título y datos del reporte
  y -= SIZE.title;
  text(report.title, MARGIN, SIZE.title);
  y -= 8;
  page.drawRectangle({ x: MARGIN, y, width: 36, height: 2.5, color: ACCENT });
  y -= 6;
  for (const line of report.meta) {
    for (const part of wrapText(line, font, SIZE.meta, usable)) { y -= SIZE.meta * 1.5; text(part, MARGIN, SIZE.meta, MUTED); }
  }
  y -= 10;

  for (const section of report.sections) {
    const { headers, rows } = section.table;
    const weights = section.widths ?? headers.map((h, c) =>
      Math.min(40, Math.max(4, h.length, ...rows.slice(0, 300).map((r) => clean(r[c]).length))));
    const total = weights.reduce((a, b) => a + b, 0);
    const widths = weights.map((w) => (w / total) * usable);
    const right = new Set(section.numeric ?? []);
    const lineH = SIZE.cell * LINE;

    const layout = (cells: Cell[]) => cells.map((value, c) => wrapText(clean(value), font, SIZE.cell, widths[c] - PAD * 2));
    const heightOf = (lines: string[][]) => Math.max(...lines.map((l) => l.length)) * lineH + PAD * 2;
    const drawRow = (lines: string[][], header: boolean) => {
      const h = heightOf(lines);
      if (header) page.drawRectangle({ x: MARGIN, y: y - h, width: usable, height: h, color: HEAD_BG });
      let x = MARGIN;
      lines.forEach((cellLines, c) => {
        cellLines.forEach((line, i) => {
          const w = font.widthOfTextAtSize(line, SIZE.cell);
          const tx = right.has(c) ? x + widths[c] - PAD - w : x + PAD;
          page.drawText(line, { x: tx, y: y - PAD - SIZE.cell - i * lineH + 1.5, size: SIZE.cell, font, color: INK });
        });
        x += widths[c];
      });
      y -= h;
      page.drawLine({ start: { x: MARGIN, y }, end: { x: MARGIN + usable, y }, thickness: 0.5, color: RULE });
    };

    const headerLines = layout(headers);
    const noteLines = section.note ? wrapText(section.note, font, SIZE.note, usable) : [];
    // Título, nota, cabecera y al menos una fila en la misma página.
    const firstRow = rows[0] ? heightOf(layout(rows[0])) : lineH;
    ensure(SIZE.heading + 10 + noteLines.length * SIZE.note * 1.5 + heightOf(headerLines) + firstRow);
    y -= SIZE.heading;
    text(section.heading, MARGIN, SIZE.heading);
    y -= 4;
    for (const line of noteLines) { y -= SIZE.note * 1.5; text(line, MARGIN, SIZE.note, MUTED); }
    y -= 6;
    drawRow(headerLines, true);
    if (!rows.length) {
      y -= lineH + PAD;
      text('Sin datos.', MARGIN + PAD, SIZE.cell, MUTED);
      y -= PAD;
    }
    for (const row of rows) {
      const lines = layout(row);
      if (y - heightOf(lines) < MARGIN + 16) { newPage(); drawRow(headerLines, true); }
      drawRow(lines, false);
    }
    y -= 22;
  }

  // Pie: título y número de página
  const pages = pdf.getPages();
  pages.forEach((p, i) => {
    const label = `Página ${i + 1} de ${pages.length}`;
    p.drawText(report.title, { x: MARGIN, y: MARGIN - 18, size: SIZE.footer, font, color: MUTED });
    p.drawText(label, { x: pageW - MARGIN - font.widthOfTextAtSize(label, SIZE.footer), y: MARGIN - 18, size: SIZE.footer, font, color: MUTED });
  });
  return Buffer.from(await pdf.save());
}
