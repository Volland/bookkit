// Real measures from the font files the book embeds, so a label size and its check agree.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PKG_ROOT } from '../io.js';

export interface Font {
  family: string;
  /** Width of a text in the same unit as the size. */
  width(text: string, size: number): number;
  /** Characters the font has no glyph for. */
  missing(text: string): string[];
}

const cache = new Map<string, Font>();

/** The character map and advance widths of a TrueType or OpenType file. */
function parse(file: string, family: string): Font {
  const b = readFileSync(file);
  const tables = new Map<string, number>();
  for (let i = 0; i < b.readUInt16BE(4); i++) {
    const at = 12 + i * 16;
    tables.set(b.toString('latin1', at, at + 4), b.readUInt32BE(at + 8));
  }
  const unitsPerEm = b.readUInt16BE(tables.get('head')! + 18);
  const metrics = b.readUInt16BE(tables.get('hhea')! + 34);
  const hmtx = tables.get('hmtx')!;
  const advance = (glyph: number) => b.readUInt16BE(hmtx + 4 * Math.min(glyph, metrics - 1));

  const cmap = tables.get('cmap')!;
  const glyphs = new Map<number, number>();
  const subtables = Array.from({ length: b.readUInt16BE(cmap + 2) }, (_, i) => cmap + b.readUInt32BE(cmap + 8 + i * 8));
  // Format 12 covers all of Unicode and wins over format 4.
  for (const sub of subtables.sort((x, y) => b.readUInt16BE(x) - b.readUInt16BE(y))) {
    const format = b.readUInt16BE(sub);
    if (format === 4) {
      const n = b.readUInt16BE(sub + 6) / 2;
      for (let s = 0; s < n; s++) {
        const end = b.readUInt16BE(sub + 14 + s * 2);
        const start = b.readUInt16BE(sub + 16 + n * 2 + s * 2);
        const delta = b.readInt16BE(sub + 16 + n * 4 + s * 2);
        const offsetAt = sub + 16 + n * 6 + s * 2;
        const offset = b.readUInt16BE(offsetAt);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let g = offset ? b.readUInt16BE(offsetAt + offset + (c - start) * 2) : c;
          if (g) g = (g + delta) & 0xffff;
          if (g) glyphs.set(c, g);
        }
      }
    } else if (format === 12) {
      for (let s = 0; s < b.readUInt32BE(sub + 12); s++) {
        const at = sub + 16 + s * 12;
        const start = b.readUInt32BE(at);
        for (let c = start; c <= b.readUInt32BE(at + 4); c++) glyphs.set(c, b.readUInt32BE(at + 8) + (c - start));
      }
    }
  }
  return {
    family,
    width: (text, size) => ([...text].reduce((n, c) => n + advance(glyphs.get(c.codePointAt(0)!) ?? 0), 0) * size) / unitsPerEm,
    missing: (text) => [...new Set([...text].filter((c) => !/\s/.test(c) && !glyphs.has(c.codePointAt(0)!)))],
  };
}

export const FONTS = {
  sans: { file: 'SourceSans3-Regular.ttf', family: 'Source Sans 3' },
  bold: { file: 'SourceSans3-Bold.ttf', family: 'Source Sans 3' },
  mono: { file: 'JuliaMono-Regular.ttf', family: 'JuliaMono' },
  serif: { file: 'LibertinusSerif-Regular.otf', family: 'Libertinus Serif' },
} as const;

export type FontName = keyof typeof FONTS;

export function font(name: FontName): Font {
  let f = cache.get(name);
  if (!f) {
    f = parse(join(PKG_ROOT, 'typst', 'fonts', FONTS[name].file), FONTS[name].family);
    cache.set(name, f);
  }
  return f;
}

/** Break text into lines no wider than the box; a single long word keeps its own line. */
export function wrap(text: string, f: Font, size: number, width: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const next = line ? `${line} ${word}` : word;
      if (line && f.width(next, size) > width) {
        out.push(line);
        line = word;
      } else line = next;
    }
    out.push(line);
  }
  return out;
}
