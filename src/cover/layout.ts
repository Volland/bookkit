// Where the text of a cover goes. The same numbers place it and measure its contrast.
import { font, wrap, type FontName } from '../diagrams/fonts.js';
import { rules, spineHasText, spineWidth, wrapSize } from './kdp.js';

export type Format = 'wrap' | 'kindle' | 'leanpub';

export interface Colors {
  background: string;
  text: string;
  accent: string;
}

export interface Words {
  title: string;
  subtitle: string;
  author: string;
  back: string;
}

export interface Item {
  kind: 'image' | 'rect' | 'text';
  x: number;
  y: number;
  width: number;
  height: number;
  path?: string;
  fill?: string;
  text?: string;
  size?: number;
  font?: string;
  bold?: boolean;
  color?: string;
  align?: 'left' | 'center';
  rotate?: boolean;
  /** Which part of the cover the words are, for messages. */
  part?: string;
}

export interface Page {
  width: number;
  height: number;
  background: string;
  items: Item[];
  /** What does not fit, found while laying out. */
  problems: string[];
  spine: number;
}

const LEADING = 1.18;

export interface LayoutInput {
  format: Format;
  trim: [number, number];
  pages: number;
  paper: 'white' | 'cream';
  interior: 'bw' | 'color';
  art: string | null;
  colors: Colors;
  words: Words;
}

interface Block {
  part: string;
  text: string;
  face: FontName;
  max: number;
  min: number;
  maxLines: number;
  color: string;
  align: 'left' | 'center';
}

/** The largest size at which the words fit their room, or the smallest with a problem. */
function fit(b: Block, width: number, room: number, problems: string[]): { lines: string[]; size: number } {
  const f = font(b.face);
  for (let size = b.max; size >= b.min; size -= 1) {
    const lines = wrap(b.text, f, size / 72, width);
    if (lines.length <= b.maxLines && (lines.length * size * LEADING) / 72 <= room && lines.every((l) => f.width(l, size / 72) <= width)) return { lines, size };
  }
  problems.push(`the ${b.part} does not fit inside the safe margins even at ${b.min} pt; shorten it`);
  return { lines: wrap(b.text, f, b.min / 72, width).slice(0, b.maxLines), size: b.min };
}

// @tg: implements:: [[openspec:covers#Text set by the tool]]
export function layout(o: LayoutInput): Page {
  const r = rules();
  const items: Item[] = [];
  const problems: string[] = [];
  const wrapped = o.format === 'wrap';
  const spine = wrapped ? spineWidth(o.pages, o.paper, o.interior) : 0;
  const [w, h] = o.format === 'kindle' ? [6, 9.6] : o.format === 'leanpub' ? [6, 9] : o.trim;
  const size = wrapped ? wrapSize(o.trim, spine) : { width: w, height: h };
  const bleed = wrapped ? r.bleed_in : 0;
  const front = { x: wrapped ? bleed + w + spine : 0, y: bleed, width: w, height: h };

  if (o.art) items.push({ kind: 'image', x: front.x, y: 0, width: front.width + bleed, height: size.height, path: o.art });

  const put = (b: Block, x: number, y: number, width: number, room: number, bottom = false): void => {
    if (!b.text.trim()) return;
    const { lines, size: pt } = fit(b, width, room, problems);
    const line = (pt * LEADING) / 72;
    const top = bottom ? y + room - lines.length * line : y;
    const f = font(b.face);
    lines.forEach((text, i) => {
      const used = Math.min(width, f.width(text, pt / 72) + 0.04);
      items.push({ kind: 'text', part: b.part, x: b.align === 'center' ? x + (width - used) / 2 : x, y: top + i * line, width: used, height: line, text, size: pt, font: f.family, bold: b.face === 'bold', color: b.color, align: b.align, rotate: false });
    });
  };

  const safe = Math.max(r.safe_in, 0.375);
  const inner = { x: front.x + safe, width: front.width - 2 * safe };
  const title: Block = { part: 'title', text: o.words.title, face: 'bold', max: 58, min: 24, maxLines: 4, color: o.colors.text, align: 'left' };
  put(title, inner.x, front.y + 0.8, inner.width, front.height * 0.38);
  put({ part: 'subtitle', text: o.words.subtitle, face: 'sans', max: 22, min: 12, maxLines: 3, color: o.colors.text, align: 'left' }, inner.x, front.y + 0.8 + front.height * 0.4, inner.width, 1.1);
  put({ part: 'author', text: o.words.author, face: 'sans', max: 20, min: 12, maxLines: 2, color: o.colors.text, align: 'left' }, inner.x, front.y + front.height - safe - 1, inner.width, 1, true);

  if (wrapped) {
    const barcodeTop = bleed + h - safe - r.barcode_in.height;
    const room = barcodeTop - (bleed + 0.8) - 0.2;
    put({ part: 'back text', text: o.words.back, face: 'sans', max: 14, min: 10, maxLines: 40, color: o.colors.text, align: 'left' }, bleed + safe, bleed + 0.8, w - 2 * safe, room);
    if (spineHasText(o.pages)) {
      const across = spine - 2 * r.spine_text_margin_in;
      const pt = Math.min(18, Math.floor((across * 72) / LEADING));
      const text = `${o.words.title}  •  ${o.words.author}`;
      const along = font('bold').width(text, pt / 72);
      // A spine too narrow for readable words stays plain.
      if (pt >= 5 && along <= h - 2 * safe) {
        items.push({ kind: 'text', part: 'spine', x: bleed + w + r.spine_text_margin_in, y: bleed + (h - along) / 2, width: across, height: along + 0.05, text, size: pt, font: font('bold').family, bold: true, color: o.colors.text, align: 'center', rotate: true });
      } else if (pt >= 5) problems.push('the spine text does not fit the spine; shorten the title');
    }
  }
  return { ...size, background: o.colors.background, items, problems, spine };
}
