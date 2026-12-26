// An SVG drawing as a starting point for an Excalidraw source. Ported from the author's
// svg2excalidraw.py: the small vocabulary of hand-written figures maps onto Excalidraw elements.
import { BookError, EXIT } from '../io.js';
import { font } from './fonts.js';
import { parseXml, type Node } from './xml.js';

export interface Imported {
  elements: Record<string, unknown>[];
  /** What the import could not carry over. */
  left: string[];
}

const INHERITED = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'font-size', 'text-anchor', 'marker-start', 'marker-end'];
type Style = Record<string, string>;
type Point = [number, number];

const num = (v: string | undefined, d = 0): number => {
  const n = parseFloat(v ?? '');
  return Number.isFinite(n) ? n : d;
};

const NAMES: Record<string, string> = { black: '#000000', white: '#ffffff', red: '#e03131', blue: '#1971c2', green: '#2f9e44', gray: '#868e96', grey: '#868e96', orange: '#f08c00' };
const paint = (v: string | undefined, d = 'transparent'): string => {
  if (!v || v === 'none') return d;
  if (v.startsWith('url(')) return '#e9ecef';
  return NAMES[v.toLowerCase()] ?? v;
};

const strokeStyle = (s: Style): string => {
  const dash = s['stroke-dasharray'];
  if (!dash || dash === 'none') return 'solid';
  return num(dash) <= 2.5 ? 'dotted' : 'dashed';
};

const cubic = (p: Point[], steps = 8): Point[] =>
  Array.from({ length: steps }, (_, i) => {
    const t = (i + 1) / steps;
    const u = 1 - t;
    const k = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
    return [0, 1].map((d) => p.reduce((sum, point, j) => sum + k[j]! * point[d]!, 0)) as Point;
  });

/** M, L, H, V, C and Z, absolute or relative; curves become short straight pieces. */
function pathPoints(d: string, left: string[]): Point[] {
  const tokens = d.match(/[A-Za-z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const out: Point[] = [];
  let cur: Point = [0, 0];
  let op = '';
  let i = 0;
  const next = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[A-Za-z]/.test(tokens[i]!)) op = tokens[i++]!;
    const rel = op === op.toLowerCase();
    const point = (): Point => {
      const [x, y] = [next(), next()];
      return rel ? [cur[0] + x, cur[1] + y] : [x, y];
    };
    const o = op.toUpperCase();
    if (o === 'Z') {
      if (out.length) out.push(out[0]!);
      continue;
    }
    if (o === 'M' || o === 'L') {
      cur = point();
      out.push(cur);
      if (o === 'M') op = rel ? 'l' : 'L';
    } else if (o === 'H' || o === 'V') {
      const v = next();
      cur = o === 'H' ? [rel ? cur[0] + v : v, cur[1]] : [cur[0], rel ? cur[1] + v : v];
      out.push(cur);
    } else if (o === 'C') {
      const [a, b, c] = [point(), point(), point()];
      out.push(...cubic([cur, a, b, c]));
      cur = c;
    } else {
      left.push(`path command ${op}`);
      break;
    }
  }
  return out;
}

export function fromSvg(source: string, name: string): Imported {
  const root = parseXml(source);
  if (!root) throw new BookError(`${name} is not an SVG drawing`, EXIT.problem);
  const elements: Record<string, unknown>[] = [];
  const left: string[] = [];

  const poly = (points: Point[], s: Style) => {
    if (points.length < 2) return;
    const [x, y] = points[0]!;
    const start = Boolean(s['marker-start']);
    const end = Boolean(s['marker-end']);
    const rel = points.map(([px, py]) => [px - x, py - y]);
    elements.push({
      type: start || end ? 'arrow' : 'line', x, y, points: rel,
      width: Math.max(...rel.map((p) => p[0]!)) - Math.min(...rel.map((p) => p[0]!)), height: Math.max(...rel.map((p) => p[1]!)) - Math.min(...rel.map((p) => p[1]!)),
      strokeColor: paint(s.stroke, '#1e1e1e'), strokeWidth: num(s['stroke-width'], 1), strokeStyle: strokeStyle(s),
      startArrowhead: start ? 'arrow' : null, endArrowhead: end ? 'arrow' : null,
    });
  };
  const shape = (type: string, x: number, y: number, width: number, height: number, s: Style, more: object = {}) =>
    elements.push({ type, x, y, width, height, strokeColor: paint(s.stroke), backgroundColor: paint(s.fill), strokeWidth: num(s['stroke-width'], 1), strokeStyle: strokeStyle(s), ...more });

  const text = (node: Node, s: Style) => {
    const place = (content: string, x: number, y: number, size: number) => {
      const value = content.replace(/\s+/g, ' ').trim();
      if (!value) return;
      const width = font('sans').width(value, size);
      const anchor = s['text-anchor'] ?? 'start';
      elements.push({
        type: 'text', text: value, fontSize: size, x: anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x,
        // SVG gives the baseline; Excalidraw the top of the line.
        y: y - size * 0.95, width, height: size * 1.25, strokeColor: paint(s.fill, '#1e1e1e'), strokeWidth: 1,
        textAlign: anchor === 'middle' ? 'center' : anchor === 'end' ? 'right' : 'left',
      });
    };
    const size = num(s['font-size'], 16);
    const spans = node.children.filter((c) => c.tag === 'tspan');
    const [x, y] = [num(node.attrs.x), num(node.attrs.y)];
    // A span with its own position starts a line; one without is emphasis inside a line.
    if (!spans.some((c) => c.attrs.x || c.attrs.y || c.attrs.dy)) return place(node.text + spans.map((c) => c.text + c.tail).join(''), x, y, size);
    place(node.text, x, y, size);
    let cursor = y;
    for (const span of spans) {
      cursor = num(span.attrs.y, cursor + num(span.attrs.dy));
      place(span.text + span.tail, num(span.attrs.x, x), cursor, num(span.attrs['font-size'], size));
    }
  };

  const walk = (node: Node, inherited: Style) => {
    const s: Style = { ...inherited };
    for (const k of INHERITED) if (node.attrs[k] !== undefined) s[k] = node.attrs[k]!;
    const a = node.attrs;
    if (a.transform) left.push(`transform on <${node.tag}>`);
    switch (node.tag) {
      case 'defs': case 'title': case 'desc': case 'style': case 'marker': return;
      case 'svg': case 'g': break;
      case 'rect': {
        const [w, h] = [num(a.width), num(a.height)];
        const background = a.x === undefined && a.y === undefined && paint(s.fill) === '#ffffff';
        if (w > 0 && h > 0 && !background) shape('rectangle', num(a.x), num(a.y), w, h, s, { roundness: num(a.rx) ? { type: 3 } : null });
        break;
      }
      case 'circle': case 'ellipse': {
        const rx = num(a.rx ?? a.r);
        const ry = num(a.ry ?? a.r);
        shape('ellipse', num(a.cx) - rx, num(a.cy) - ry, rx * 2, ry * 2, s);
        break;
      }
      case 'line': poly([[num(a.x1), num(a.y1)], [num(a.x2), num(a.y2)]], s); break;
      case 'polyline': case 'polygon': {
        const v = (a.points ?? '').trim().split(/[\s,]+/).map(Number);
        const points = Array.from({ length: Math.floor(v.length / 2) }, (_, i) => [v[i * 2]!, v[i * 2 + 1]!] as Point);
        poly(node.tag === 'polygon' && points.length ? [...points, points[0]!] : points, s);
        break;
      }
      case 'path': poly(pathPoints(a.d ?? '', left), s); break;
      case 'text': text(node, s); return;
      default: left.push(`<${node.tag}>`);
    }
    for (const child of node.children) walk(child, s);
  };
  walk(root, { fill: '#1e1e1e', 'font-size': '16', 'stroke-width': '1' });
  mergeHeads(elements);
  return { elements, left: [...new Set(left)] };
}

/** An arrowhead drawn as its own little V becomes the head of the line it sits on. */
function mergeHeads(elements: Record<string, unknown>[]): void {
  const absolute = (e: Record<string, unknown>) => (e.points as number[][]).map(([x, y]) => [(e.x as number) + x!, (e.y as number) + y!] as Point);
  const isLine = (e: Record<string, unknown>) => e.type === 'line' || e.type === 'arrow';
  const heads = elements.filter((e) => {
    if (!isLine(e) || (e.points as unknown[]).length !== 3) return false;
    const p = absolute(e);
    const span = (d: 0 | 1) => Math.max(...p.map((q) => q[d])) - Math.min(...p.map((q) => q[d]));
    return span(0) <= 26 && span(1) <= 26;
  });
  const used = new Set<Record<string, unknown>>();
  for (const head of heads) {
    const tip = absolute(head)[1]!;
    for (const line of elements) {
      if (!isLine(line) || heads.includes(line)) continue;
      const p = absolute(line);
      const at = [p[0]!, p[p.length - 1]!].findIndex((q) => Math.hypot(q[0] - tip[0], q[1] - tip[1]) <= 15);
      if (at < 0) continue;
      line.type = 'arrow';
      line[at === 0 ? 'startArrowhead' : 'endArrowhead'] = 'arrow';
      used.add(head);
      break;
    }
  }
  for (const head of used) elements.splice(elements.indexOf(head), 1);
}
