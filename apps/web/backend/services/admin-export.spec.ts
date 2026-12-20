import { describe, expect, it } from 'vitest';
import { toCsv, toXlsx } from './admin-export';

const table = { headers: ['Nombre', 'R'], rows: [['Ana "la" Muñoz, hija', 4], ['=HYPERLINK("http://x")', null]] as (string | number | null)[][] };

describe('exportación del panel', () => {
  it('CSV: BOM, comillas y fórmulas neutralizadas', () => {
    expect(toCsv(table).toString('utf8')).toBe(
      '﻿Nombre,R\r\n"Ana ""la"" Muñoz, hija",4\r\n"\'=HYPERLINK(""http://x"")",\r\n',
    );
  });

  it('XLSX: el texto va como cadena, nunca como fórmula, y se escapa', () => {
    const file = toXlsx({ headers: ['a'], rows: [['=1+1'], ['<b>&\u0001'], [7]] }, 'Hoja');
    const content = file.toString('utf8');
    expect(file.subarray(0, 2).toString()).toBe('PK');
    expect(content).toContain('<c r="A2" t="inlineStr"><is><t xml:space="preserve">=1+1</t></is></c>');
    expect(content).toContain('&lt;b&gt;&amp;</t>');
    expect(content).toContain('<c r="A4"><v>7</v></c>');
    expect(content).not.toContain('<f>');
  });

  it('nombra las columnas después de la Z', () => {
    const headers = Array.from({ length: 28 }, (_, i) => `c${i}`);
    expect(toXlsx({ headers, rows: [] }, 'Hoja').toString('utf8')).toContain('<c r="AB1" s="1" t="inlineStr">');
  });
});
