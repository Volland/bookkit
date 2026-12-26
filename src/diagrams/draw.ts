// A figure proposed by an agent as boxes and arrows, written as an editable source.
import { runStage } from '../agents/runner.js';
import { requireConfig } from '../config.js';
import { BookError, EXIT, type Io } from '../io.js';
import { withLock } from '../lock.js';
import { newBudget } from '../spend.js';
import { font } from './fonts.js';
import { saveSource, setFigureOrigin, sourceOf } from './figures.js';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const SIZE = 18;

interface Part {
  kind: 'box' | 'ellipse' | 'diamond' | 'arrow' | 'text';
  id?: string;
  label?: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  from?: string;
  to?: string;
  dashed?: boolean;
}

const SCHEMA = {
  type: 'object',
  required: ['elements'],
  properties: {
    elements: {
      type: 'array',
      items: {
        type: 'object', required: ['kind'],
        properties: {
          kind: { enum: ['box', 'ellipse', 'diamond', 'arrow', 'text'] }, id: { type: 'string' }, label: { type: 'string' },
          x: { type: 'number' }, y: { type: 'number' }, width: { type: 'number' }, height: { type: 'number' },
          from: { type: 'string' }, to: { type: 'string' }, dashed: { type: 'boolean' },
        },
      },
    },
  },
};

const SHAPES = { box: 'rectangle', ellipse: 'ellipse', diamond: 'diamond' } as const;

function elementsOf(parts: Part[]): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const shapes = new Map<string, Required<Pick<Part, 'x' | 'y' | 'width' | 'height'>>>();
  const text = (label: string, cx: number, cy: number, containerId?: string) => {
    const width = font('sans').width(label, SIZE);
    out.push({ type: 'text', text: label, fontSize: SIZE, x: cx - width / 2, y: cy - SIZE * 0.625, width, height: SIZE * 1.25, textAlign: 'center', strokeWidth: 1, containerId: containerId ?? null });
  };
  for (const [i, p] of parts.entries()) {
    if (p.kind === 'arrow' || p.kind === 'text') continue;
    const box = { x: p.x ?? 0, y: p.y ?? 0, width: p.width ?? 160, height: p.height ?? 64 };
    const id = p.id ?? `b${i}`;
    shapes.set(id, box);
    out.push({ id, type: SHAPES[p.kind], ...box, roundness: p.kind === 'box' ? { type: 3 } : null, strokeStyle: p.dashed ? 'dashed' : 'solid' });
    if (p.label) text(p.label, box.x + box.width / 2, box.y + box.height / 2, id);
  }
  for (const p of parts) {
    if (p.kind === 'text' && p.label) text(p.label, p.x ?? 0, p.y ?? 0);
    if (p.kind !== 'arrow') continue;
    const [a, b] = [shapes.get(p.from ?? ''), shapes.get(p.to ?? '')];
    if (!a || !b) continue;
    const edge = (s: typeof a, t: typeof a): [number, number] => {
      const [cx, cy] = [s.x + s.width / 2, s.y + s.height / 2];
      const [dx, dy] = [t.x + t.width / 2 - cx, t.y + t.height / 2 - cy];
      const k = Math.min(dx ? s.width / 2 / Math.abs(dx) : Infinity, dy ? s.height / 2 / Math.abs(dy) : Infinity, 1);
      return [cx + dx * k, cy + dy * k];
    };
    const [from, to] = [edge(a, b), edge(b, a)];
    out.push({ type: 'arrow', x: from[0], y: from[1], points: [[0, 0], [to[0] - from[0], to[1] - from[1]]], strokeStyle: p.dashed ? 'dashed' : 'solid', endArrowhead: 'arrow' });
    if (p.label) text(p.label, (from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - SIZE);
  }
  return out;
}

export function drawFigure(root: string, io: Io, name: string, about: string, force?: boolean): string {
  const config = requireConfig(root);
  if (existsSync(join(root, sourceOf(name))) && !force) throw new BookError(`${sourceOf(name)} exists; --force replaces it, losing any edit made there`, EXIT.problem);
  const ran = runStage<{ elements: Part[] }>(root, io, config, newBudget(), {
    role: 'figure',
    task: `Draw the figure \`${name}\`.`,
    inputs: [{ name: 'about.md', text: about }],
    schema: SCHEMA,
    chapters: [],
  });
  return withLock(root, io, 'book figure draw', () => {
    const { path } = saveSource(root, name, elementsOf(ran.data.elements ?? []), 'drawn by an agent', force);
    // @tg: implements:: [[openspec:figures#Figure notes]]
    setFigureOrigin(root, name, 'ai-generated');
    return path;
  });
}
