// Writes SVG from a scene with straight lines, the book's palette and fonts. The same layout
// is what the checks measure.
import type { Element, Scene } from './excalidraw.js';
import { font, FONTS } from './fonts.js';
import { colors, PRINT, roleOf, type Role } from './palette.js';

export const PADDING = 16;
const BOX_PADDING = 8;
const LINE_HEIGHT = 1.25;

export interface Label {
  element: Element;
  lines: string[];
  size: number;
  /** Left edge of the widest line and top of the block. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** The shape the label sits in, when there is one. */
  box: Element | null;
}

const isBox = (e: Element) => e.type === 'rectangle' || e.type === 'ellipse' || e.type === 'diamond';

/** The part of a shape that text can use. */
export function inner(box: Element): { x: number; y: number; width: number; height: number } {
  const factor = box.type === 'ellipse' ? 0.75 : box.type === 'diamond' ? 0.55 : 1;
  const width = box.width * factor - (factor === 1 ? BOX_PADDING * 2 : 0);
  const height = box.height * factor - (factor === 1 ? BOX_PADDING : 0);
  return { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
}

/** Where every text goes. Text in a shape is centered in it; free text stays where it was drawn. */
export function labels(scene: Scene): Label[] {
  const boxes = scene.elements.filter(isBox);
  return scene.elements
    .filter((e) => e.type === 'text' && e.text.trim())
    .map((element) => {
      const f = font(element.mono ? 'mono' : 'sans');
      const lines = element.text.replace(/\n+$/, '').split('\n');
      const size = element.fontSize;
      const width = Math.max(...lines.map((l) => f.width(l, size)));
      const height = lines.length * size * LINE_HEIGHT;
      const cx = element.x + element.width / 2;
      const cy = element.y + element.height / 2;
      const holders = boxes.filter((b) => cx > b.x && cx < b.x + b.width && cy > b.y && cy < b.y + b.height);
      const box = boxes.find((b) => b.id === element.containerId) ?? holders.sort((a, b) => a.width * a.height - b.width * b.height)[0] ?? null;
      const bound = box !== null && element.containerId === box.id;
      const anchor = element.align === 'center' ? cx - width / 2 : element.align === 'right' ? element.x + element.width - width : element.x;
      return {
        element, lines, size, width, height, box,
        x: bound ? box.x + (box.width - width) / 2 : anchor,
        y: bound ? box.y + (box.height - height) / 2 : element.y,
      };
    });
}

export function bounds(scene: Scene): { x: number; y: number; width: number; height: number } {
  const xs: number[] = [];
  const ys: number[] = [];
  const add = (x: number, y: number) => (xs.push(x), ys.push(y));
  for (const e of scene.elements) {
    if (e.type === 'text') continue;
    if (e.points.length) for (const [px, py] of e.points) add(e.x + px, e.y + py);
    else {
      add(e.x, e.y);
      add(e.x + e.width, e.y + e.height);
    }
  }
  for (const l of labels(scene)) {
    add(l.x, l.y);
    add(l.x + l.width, l.y + l.height);
  }
  const x = Math.floor(Math.min(...xs)) - PADDING;
  const y = Math.floor(Math.min(...ys)) - PADDING;
  return { x, y, width: Math.ceil(Math.max(...xs)) + PADDING - x, height: Math.ceil(Math.max(...ys)) + PADDING - y };
}

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const n = (v: number): string => String(Math.round(v * 100) / 100);

export interface Look {
  variant: 'screen' | 'print';
  accent?: string;
}

export function toSvg(scene: Scene, look: Look): string {
  const table = look.variant === 'print' ? PRINT : colors(look.accent);
  const paint = (role: Role | null) => (role ? table[role] : 'none');
  const box = bounds(scene);
  const out: string[] = [`<rect x="${box.x}" y="${box.y}" width="${box.width}" height="${box.height}" fill="${table.paper}"/>`];

  const stroke = (e: Element) => {
    const width = e.strokeWidth >= 4 ? 3 : e.strokeWidth >= 2 ? 2 : 1.5;
    const dash = e.strokeStyle === 'dashed' ? ` stroke-dasharray="${width * 4} ${width * 3}"` : e.strokeStyle === 'dotted' ? ` stroke-dasharray="${width} ${width * 2}"` : '';
    return `stroke="${paint(roleOf(e.strokeColor, 'line', look.accent))}" stroke-width="${width}"${dash}`;
  };
  const fill = (e: Element) => `fill="${paint(roleOf(e.backgroundColor, 'fill', look.accent))}"`;
  const turn = (e: Element) => (e.angle ? ` transform="rotate(${n((e.angle * 180) / Math.PI)} ${n(e.x + e.width / 2)} ${n(e.y + e.height / 2)})"` : '');

  for (const e of scene.elements) {
    if (e.type === 'rectangle' || e.type === 'frame') {
      const frame = e.type === 'frame';
      out.push(`<rect x="${n(e.x)}" y="${n(e.y)}" width="${n(e.width)}" height="${n(e.height)}"${e.round ? ' rx="8"' : ''} ${frame ? `fill="none" stroke="${table.muted}" stroke-width="1.5"` : `${fill(e)} ${stroke(e)}`}${turn(e)}/>`);
      if (frame && e.name) out.push(`<text x="${n(e.x)}" y="${n(e.y - 6)}" font-family="'${FONTS.sans.family}'" font-size="14" fill="${table.muted}">${esc(e.name)}</text>`);
    } else if (e.type === 'ellipse') {
      out.push(`<ellipse cx="${n(e.x + e.width / 2)}" cy="${n(e.y + e.height / 2)}" rx="${n(e.width / 2)}" ry="${n(e.height / 2)}" ${fill(e)} ${stroke(e)}${turn(e)}/>`);
    } else if (e.type === 'diamond') {
      const [cx, cy] = [e.x + e.width / 2, e.y + e.height / 2];
      out.push(`<polygon points="${n(cx)},${n(e.y)} ${n(e.x + e.width)},${n(cy)} ${n(cx)},${n(e.y + e.height)} ${n(e.x)},${n(cy)}" ${fill(e)} ${stroke(e)}${turn(e)}/>`);
    } else if (e.type === 'line' || e.type === 'arrow') {
      const pts = e.points.map(([x, y]) => [e.x + x, e.y + y] as [number, number]);
      if (pts.length < 2) continue;
      out.push(`<polyline points="${pts.map((p) => `${n(p[0])},${n(p[1])}`).join(' ')}" fill="none" ${stroke(e)}/>`);
      const color = paint(roleOf(e.strokeColor, 'line', look.accent) ?? 'ink');
      // Heads are drawn as shapes, so every renderer shows the same ones.
      const head = (tip: [number, number], from: [number, number]) => {
        const a = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
        const at = (d: number) => `${n(tip[0] - 11 * Math.cos(a + d))},${n(tip[1] - 11 * Math.sin(a + d))}`;
        out.push(`<polygon points="${n(tip[0])},${n(tip[1])} ${at(0.45)} ${at(-0.45)}" fill="${color}" stroke="none"/>`);
      };
      if (e.endArrowhead) head(pts[pts.length - 1]!, pts[pts.length - 2]!);
      if (e.startArrowhead) head(pts[0]!, pts[1]!);
    }
  }
  for (const l of labels(scene)) {
    const e = l.element;
    const anchor = e.align === 'center' || (l.box && e.containerId) ? 'middle' : e.align === 'right' ? 'end' : 'start';
    const x = anchor === 'middle' ? l.x + l.width / 2 : anchor === 'end' ? l.x + l.width : l.x;
    const color = paint(roleOf(e.strokeColor, 'line', look.accent) ?? 'ink');
    l.lines.forEach((line, i) => {
      out.push(`<text x="${n(x)}" y="${n(l.y + l.size * (0.95 + i * LINE_HEIGHT))}" font-family="'${e.mono ? FONTS.mono.family : FONTS.sans.family}'" font-size="${n(l.size)}" text-anchor="${anchor}" fill="${color}">${esc(line)}</text>`);
    });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${box.width}" height="${box.height}" viewBox="${box.x} ${box.y} ${box.width} ${box.height}">\n${out.join('\n')}\n</svg>\n`;
}

