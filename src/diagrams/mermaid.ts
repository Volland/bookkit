// A Mermaid flowchart or sequence diagram as a starting point. The layout is simple on purpose:
// the source is then moved by hand in Excalidraw.
import { BookError, EXIT } from '../io.js';
import { font } from './fonts.js';
import type { Imported } from './importsvg.js';

const SIZE = 18;
const HEIGHT = 56;
const GAP = 64;

interface Box {
  id: string;
  label: string;
  shape: 'rectangle' | 'ellipse' | 'diamond';
  x: number;
  y: number;
  width: number;
  height: number;
}

const widthOf = (label: string, shape: Box['shape']) => Math.ceil(Math.max(96, font('sans').width(label, SIZE) + 40) * (shape === 'rectangle' ? 1 : shape === 'ellipse' ? 1.35 : 1.8));

const textEl = (label: string, x: number, y: number, containerId?: string) => ({
  type: 'text', text: label, fontSize: SIZE, x, y, width: font('sans').width(label, SIZE), height: SIZE * 1.25, textAlign: 'center', strokeWidth: 1, containerId: containerId ?? null,
});

const boxElements = (b: Box) => [
  { id: b.id, type: b.shape, x: b.x, y: b.y, width: b.width, height: b.height, roundness: b.shape === 'rectangle' ? { type: 3 } : null, backgroundColor: '#ffffff' },
  textEl(b.label, b.x + (b.width - font('sans').width(b.label, SIZE)) / 2, b.y + (b.height - SIZE * 1.25) / 2, b.id),
];

const arrow = (from: [number, number], to: [number, number], style: string, head: boolean) => ({
  type: head ? 'arrow' : 'line', x: from[0], y: from[1], width: Math.abs(to[0] - from[0]), height: Math.abs(to[1] - from[1]),
  points: [[0, 0], [to[0] - from[0], to[1] - from[1]]], strokeStyle: style, endArrowhead: head ? 'arrow' : null, startArrowhead: null,
});

type Shape = Pick<Box, 'x' | 'y' | 'width' | 'height' | 'shape'>;

/** Where the line from one shape to another leaves the first one. */
export function edge(b: Shape, to: Shape): [number, number] {
  const [cx, cy] = [b.x + b.width / 2, b.y + b.height / 2];
  const [dx, dy] = [to.x + to.width / 2 - cx, to.y + to.height / 2 - cy];
  if (!dx && !dy) return [cx, cy];
  const [u, v] = [Math.abs(dx) / (b.width / 2), Math.abs(dy) / (b.height / 2)];
  const t = b.shape === 'ellipse' ? 1 / Math.hypot(u, v) : b.shape === 'diamond' ? 1 / (u + v) : 1 / Math.max(u, v);
  return [cx + dx * t, cy + dy * t];
}

const NODE = /^([\w-]+)\s*(\(\((.*?)\)\)|\(\[(.*?)\]\)|\[\((.*?)\)\]|\[\[(.*?)\]\]|\[(.*?)\]|\{(.*?)\}|\((.*?)\))?/;
const LINK = /^\s*(-\.->|-\.-|==>|===|-->|---)\s*(?:\|([^|]*)\|)?\s*/;
const clean = (s: string) => s.replace(/^"|"$/g, '').replace(/<br\s*\/?>/gi, ' ').trim();

function flowchart(lines: string[], direction: string, left: string[]): Record<string, unknown>[] {
  const boxes = new Map<string, Box>();
  const links: { from: string; to: string; style: string; head: boolean; label: string }[] = [];
  const node = (text: string): { id: string; rest: string } | null => {
    const m = NODE.exec(text);
    if (!m) return null;
    const id = m[1]!;
    const label = m[3] ?? m[4] ?? m[5] ?? m[6] ?? m[7] ?? m[8] ?? m[9];
    const shape: Box['shape'] = m[8] !== undefined ? 'diamond' : m[3] !== undefined || m[4] !== undefined ? 'ellipse' : 'rectangle';
    const known = boxes.get(id);
    if (!known) boxes.set(id, { id, label: clean(label ?? id), shape, x: 0, y: 0, width: 0, height: HEIGHT });
    else if (label !== undefined) Object.assign(known, { label: clean(label), shape });
    return { id, rest: text.slice(m[0].length) };
  };
  for (const line of lines) {
    if (/^(subgraph|end|classDef|class|style|linkStyle|click|direction)\b/.test(line)) {
      left.push(line);
      continue;
    }
    const first = node(line);
    if (!first) {
      left.push(line);
      continue;
    }
    let from: { id: string; rest: string } = first;
    while (from.rest.trim()) {
      const link: RegExpExecArray | null = LINK.exec(from.rest);
      const to: { id: string; rest: string } | null = link && node(from.rest.slice(link[0].length));
      if (!link || !to) {
        left.push(line);
        break;
      }
      links.push({ from: from.id, to: to.id, style: link[1]!.includes('.') ? 'dashed' : 'solid', head: link[1]!.endsWith('>'), label: clean(link[2] ?? '') });
      from = to;
    }
  }

  // A link back to a node that leads here closes a loop and does not push anything further.
  const back = new Set<object>();
  const state = new Map<string, 'open' | 'done'>();
  const visit = (id: string) => {
    state.set(id, 'open');
    for (const l of links.filter((l) => l.from === id)) {
      if (state.get(l.to) === 'open') back.add(l);
      else if (!state.has(l.to)) visit(l.to);
    }
    state.set(id, 'done');
  };
  for (const id of boxes.keys()) if (!state.has(id)) visit(id);
  // A node sits one rank after its furthest predecessor.
  const rank = new Map([...boxes.keys()].map((id) => [id, 0]));
  for (let round = 0; round < boxes.size; round++) {
    for (const l of links) if (!back.has(l) && l.from !== l.to && rank.get(l.to)! <= rank.get(l.from)!) rank.set(l.to, rank.get(l.from)! + 1);
  }
  const across = direction === 'LR' || direction === 'RL';
  const ranks = [...new Set(rank.values())].sort((a, b) => a - b).map((r) => [...boxes.values()].filter((b) => rank.get(b.id) === r));
  if (direction === 'RL' || direction === 'BT') ranks.reverse();
  for (const b of boxes.values()) {
    b.width = widthOf(b.label, b.shape);
    b.height = b.shape === 'diamond' ? HEIGHT * 1.6 : HEIGHT;
  }
  const extent = (row: Box[]) => row.reduce((n, b) => n + (across ? b.height : b.width) + GAP, -GAP);
  const widest = Math.max(...ranks.map(extent));
  // A sideways chart needs room between its ranks for the words on the links.
  const between = across ? Math.max(GAP * 1.5, ...links.map((l) => (l.label ? font('sans').width(l.label, SIZE) + 40 : 0))) : GAP;
  let along = 0;
  for (const row of ranks) {
    let cross = (widest - extent(row)) / 2;
    for (const b of row) {
      [b.x, b.y] = across ? [along, cross] : [cross, along];
      cross += (across ? b.height : b.width) + GAP;
    }
    along += Math.max(...row.map((b) => (across ? b.width : b.height))) + between;
  }

  const out: Record<string, unknown>[] = [...boxes.values()].flatMap(boxElements);
  for (const l of links) {
    const [a, b] = [boxes.get(l.from)!, boxes.get(l.to)!];
    if (a === b) {
      left.push(`link from ${l.from} to itself`);
      continue;
    }
    let [from, to] = [edge(a, b), edge(b, a)];
    // Two links between the same shapes run side by side.
    if (links.some((o) => o.from === l.to && o.to === l.from)) {
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]) || 1;
      const [ox, oy] = [(-(to[1] - from[1]) / length) * 12, ((to[0] - from[0]) / length) * 12];
      [from, to] = [[from[0] + ox, from[1] + oy], [to[0] + ox, to[1] + oy]];
    }
    out.push(arrow(from, to, l.style, l.head));
    if (l.label) {
      const flat = Math.abs(to[0] - from[0]) > Math.abs(to[1] - from[1]);
      out.push(textEl(l.label, (from[0] + to[0]) / 2 + (flat ? -font('sans').width(l.label, SIZE) / 2 : 8), (from[1] + to[1]) / 2 - (flat ? SIZE * 1.4 : SIZE * 0.6)));
    }
  }
  return out;
}

function sequence(lines: string[], left: string[]): Record<string, unknown>[] {
  const names = new Map<string, string>();
  const messages: { from: string; to: string; text: string; dashed: boolean }[] = [];
  const actor = (id: string, label = id) => {
    if (!names.has(id)) names.set(id, label);
  };
  for (const line of lines) {
    const who = /^(?:participant|actor)\s+([\w-]+)(?:\s+as\s+(.+))?$/.exec(line);
    const msg = /^([\w-]+?)\s*(--?>>?|--?x|--?\))\s*[+-]?([\w-]+)\s*:\s*(.*)$/.exec(line);
    if (who) actor(who[1]!, clean(who[2] ?? who[1]!));
    else if (msg) {
      actor(msg[1]!);
      actor(msg[3]!);
      messages.push({ from: msg[1]!, to: msg[3]!, text: clean(msg[4]!), dashed: msg[2]!.startsWith('--') });
    } else left.push(line);
  }
  const longest = Math.max(160, ...messages.map((m) => font('sans').width(m.text, SIZE) + 60));
  const out: Record<string, unknown>[] = [];
  const centre = new Map<string, number>();
  let x = 0;
  for (const [id, label] of names) {
    const width = widthOf(label, 'rectangle');
    centre.set(id, x + width / 2);
    out.push(...boxElements({ id, label, shape: 'rectangle', x, y: 0, width, height: HEIGHT }));
    x += Math.max(width + GAP, longest);
  }
  const bottom = HEIGHT + (messages.length + 1) * GAP;
  for (const c of centre.values()) out.push({ ...arrow([c, HEIGHT], [c, bottom], 'dotted', false), strokeColor: '#868e96' });
  messages.forEach((m, i) => {
    const y = HEIGHT + (i + 1) * GAP;
    const [a, b] = [centre.get(m.from)!, centre.get(m.to)!];
    if (a === b) {
      left.push(`message of ${m.from} to itself`);
      return;
    }
    out.push(arrow([a, y], [b, y], m.dashed ? 'dashed' : 'solid', true));
    out.push(textEl(m.text, (a + b) / 2 - font('sans').width(m.text, SIZE) / 2, y - SIZE * 1.5));
  });
  return out;
}

export function fromMermaid(source: string, name: string): Imported {
  const lines = source
    .replace(/^---\n[\s\S]*?\n---\n/, '')
    .split(/\n|;\s*$/m)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('%%') && !/^```/.test(l));
  const head = lines.shift() ?? '';
  const left: string[] = [];
  const flow = /^(?:flowchart|graph)\s*(TD|TB|BT|LR|RL)?\s*$/.exec(head);
  if (flow) return { elements: flowchart(lines, flow[1] ?? 'TD', left), left };
  if (head === 'sequenceDiagram') return { elements: sequence(lines, left), left };
  throw new BookError(`${name}: only flowcharts and sequence diagrams can be imported, not \`${head}\``, EXIT.problem);
}
