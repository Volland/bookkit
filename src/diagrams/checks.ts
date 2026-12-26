// What makes a figure unreadable on the printed page.
import type { Scene } from './excalidraw.js';
import { font } from './fonts.js';
import { PRINT, roleOf, type Role } from './palette.js';
import { bounds, inner, labels, type Label } from './svg.js';

export const MIN_POINTS = 7;
/** Two grays closer than this in luminance look alike on paper. */
const APART = 0.06;

export interface Check {
  /** Width of the text block of the page, in points. */
  textWidth: number;
  accent?: string;
}

const short = (s: string) => JSON.stringify(s.length > 40 ? `${s.slice(0, 37)}...` : s).replace(/\\n/g, ' ');

const gray = (hex: string) => parseInt(hex.slice(1, 3), 16) / 255;

const overlap = (a: Label, b: Label) => {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 2 && h > 4;
};

// @tg: implements:: [[openspec:figures#Readable at page size]]
export function checkScene(scene: Scene, o: Check): string[] {
  const out: string[] = [];
  const all = labels(scene);
  // The layout stretches a figure to the text width, so this is the printed size of one unit.
  const scale = o.textWidth / bounds(scene).width;
  for (const l of all) {
    const points = l.size * scale;
    if (points < MIN_POINTS) out.push(`text ${short(l.element.text)} prints at ${points.toFixed(1)} pt, under ${MIN_POINTS} pt; make the drawing narrower or its text larger`);
    if (l.box) {
      const room = inner(l.box);
      if (l.width > room.width + 1 || l.height > room.height + 2) out.push(`label ${short(l.element.text)} is larger than its box`);
    }
    const missing = font(l.element.mono ? 'mono' : 'sans').missing(l.element.text);
    if (missing.length) out.push(`label ${short(l.element.text)} has characters the font lacks: ${missing.join(' ')}`);
  }
  all.forEach((a, i) => {
    for (const b of all.slice(i + 1)) if (overlap(a, b)) out.push(`labels ${short(a.element.text)} and ${short(b.element.text)} overlap`);
  });
  return [...out, ...colorOnly(scene, o.accent)];
}

/** Things that differ in color must differ in a second way, or in grays that stay apart. */
// @tg: implements:: [[openspec:figures#Print version]]
function colorOnly(scene: Scene, accent?: string): string[] {
  const out = new Set<string>();
  const lines = new Map<string, Set<Role>>();
  const fills = new Map<string, Set<Role>>();
  const add = (map: Map<string, Set<Role>>, key: string, role: Role) => map.set(key, (map.get(key) ?? new Set()).add(role));
  for (const e of scene.elements) {
    if (e.type === 'text' || e.type === 'frame') continue;
    const line = e.type === 'line' || e.type === 'arrow';
    const stroke = roleOf(e.strokeColor, 'line', accent);
    if (line && stroke) add(lines, `${e.strokeStyle}/${e.strokeWidth >= 4 ? 'thick' : 'thin'}/${e.startArrowhead}/${e.endArrowhead}`, stroke);
    const fill = roleOf(e.backgroundColor, 'fill', accent);
    if (!line && fill) add(fills, `${e.type}/${e.strokeStyle}`, fill);
  }
  for (const roles of lines.values()) {
    if (roles.size > 1) out.add(`lines differ only in color (${[...roles].join(' and ')}); give them a second difference such as a dashed line`);
  }
  for (const roles of fills.values()) {
    const list = [...roles];
    list.forEach((a, i) => {
      for (const b of list.slice(i + 1)) {
        if (Math.abs(gray(PRINT[a]) - gray(PRINT[b])) < APART) out.add(`fills ${a} and ${b} look alike in print; change one color or the outline style`);
      }
    });
  }
  return [...out];
}
