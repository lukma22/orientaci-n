import { crc32 } from 'node:zlib';

// Archivos de exportación del panel: CSV y XLSX mínimos, sin dependencias.

export type Cell = string | number | null;
export interface Table {
  headers: string[];
  rows: Cell[][];
}

/**
 * CSV (RFC 4180) en UTF-8 con BOM para que Excel lea bien las tildes.
 * Un texto escrito por un participante que empiece por = + - @ se ejecutaría como
 * fórmula al abrir el archivo: se antepone un apóstrofo.
 */
export function toCsv({ headers, rows }: Table): Buffer {
  const cell = (value: Cell) => {
    if (value === null) return '';
    if (typeof value === 'number') return String(value);
    const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[",\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  return Buffer.from(`﻿${[headers, ...rows].map((row) => row.map(cell).join(',')).join('\r\n')}\r\n`, 'utf8');
}

const xml = (value: string) =>
  value
    // Caracteres de control que XML no admite.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function columnName(index: number): string {
  let name = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  return name;
}

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml';

/** Libro de Excel con una hoja: cabecera fija en negrita y filtros. El texto nunca se interpreta como fórmula. */
export function toXlsx(table: Table, sheetName: string): Buffer {
  return toXlsxBook([{ name: sheetName, table }]);
}

/** Nombre de hoja válido: sin : \ / ? * [ ], 31 caracteres como máximo y sin repetirse. */
function sheetNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((raw) => {
    const base = raw.replace(/[:\\/?*[\]]/g, ' ').trim().slice(0, 31) || 'Hoja';
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base.slice(0, 27)} (${n})`;
    used.add(name.toLowerCase());
    return name;
  });
}

/** Libro con una hoja por tabla, cada una con su cabecera fija en negrita y filtros. */
export function toXlsxBook(sheets: { name: string; table: Table }[]): Buffer {
  const names = sheetNames(sheets.map((s) => s.name));
  const row = (cells: Cell[], r: number, style = '') =>
    `<row r="${r}">${cells.map((value, c) => {
      const ref = `r="${columnName(c)}${r}"${style}`;
      if (value === null || value === '') return '';
      return typeof value === 'number'
        ? `<c ${ref}><v>${value}</v></c>`
        : `<c ${ref} t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`;
    }).join('')}</row>`;
  const worksheet = ({ headers, rows }: Table) => {
    const cols = headers.map((h, c) => {
      const width = Math.min(60, Math.max(h.length, ...rows.slice(0, 200).map((r) => String(r[c] ?? '').length)) + 3);
      return `<col min="${c + 1}" max="${c + 1}" width="${width}" customWidth="1"/>`;
    });
    return `${HEAD}<worksheet ${MAIN}><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>`
      + `<cols>${cols.join('')}</cols><sheetData>${row(headers, 1, ' s="1"')}${rows.map((r, i) => row(r, i + 2)).join('')}</sheetData>`
      + `<autoFilter ref="A1:${columnName(headers.length - 1)}${rows.length + 1}"/></worksheet>`;
  };
  return zip([
    ['[Content_Types].xml', `${HEAD}<Types xmlns="${PACKAGE}/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
      + '<Default Extension="xml" ContentType="application/xml"/>'
      + `<Override PartName="/xl/workbook.xml" ContentType="${TYPE}.sheet.main+xml"/>`
      + sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${TYPE}.worksheet+xml"/>`).join('')
      + `<Override PartName="/xl/styles.xml" ContentType="${TYPE}.styles+xml"/></Types>`],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook ${MAIN} xmlns:r="${REL}"><sheets>`
      + names.map((name, i) => `<sheet name="${xml(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')
      + '</sheets></workbook>'],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="${PACKAGE}/relationships">`
      + sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`],
    ['xl/styles.xml', `${HEAD}<styleSheet ${MAIN}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>`
      + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border/></borders>'
      + '<cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
    ...sheets.map(({ table }, i): [string, string] => [`xl/worksheets/sheet${i + 1}.xml`, worksheet(table)]),
  ]);
}

/** ZIP sin compresión (método 0), suficiente para un XLSX. */
function zip(files: [string, string][]): Buffer {
  const parts: Buffer[] = [];
  const directory: Buffer[] = [];
  let offset = 0;
  for (const [path, content] of files) {
    const name = Buffer.from(path);
    const data = Buffer.from(content, 'utf8');
    const common = Buffer.alloc(26); // de «versión» a «longitud del campo extra»
    common.writeUInt16LE(20, 0);
    common.writeUInt16LE(0x21, 8); // fecha DOS fija: 1980-01-01
    common.writeUInt32LE(crc32(data), 10);
    common.writeUInt32LE(data.length, 14);
    common.writeUInt32LE(data.length, 18);
    common.writeUInt16LE(name.length, 22);
    const local = Buffer.concat([Buffer.from('PK\x03\x04', 'latin1'), common, name, data]);
    const tail = Buffer.alloc(14); // comentario, disco, atributos y posición
    tail.writeUInt32LE(offset, 10);
    directory.push(Buffer.concat([Buffer.from('PK\x01\x02\x14\x00', 'latin1'), common, tail, name]));
    parts.push(local);
    offset += local.length;
  }
  const central = Buffer.concat(directory);
  const end = Buffer.alloc(22);
  end.write('PK\x05\x06', 0, 'latin1');
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(central.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, central, end]);
}
