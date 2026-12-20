import type { Area, Point, Segment } from './geometry.ts';

/** The part of the line inside the window, or null, and how the algorithm got there. */
export interface ClipResult {
  readonly visible: Segment | null;
  readonly trace: readonly string[];
}

const LEFT = 1;
const RIGHT = 2;
const BOTTOM = 4;
const TOP = 8;

/** Which sides of the window the point is beyond, one bit for each. */
export function regionCode(p: Point, area: Area): number {
  let code = 0;
  if (p.x < area.min.x) code |= LEFT;
  else if (p.x > area.max.x) code |= RIGHT;
  if (p.y < area.min.y) code |= BOTTOM;
  else if (p.y > area.max.y) code |= TOP;
  return code;
}

/** Gives each end a region code, and cuts the line at one side of the window at a time. */
export function cohenSutherland(from: Point, to: Point, area: Area): ClipResult {
  let a = from;
  let b = to;
  const trace: string[] = [];
  while (true) {
    const codeA = regionCode(a, area);
    const codeB = regionCode(b, area);
    trace.push(`Codes ${bits(codeA)} and ${bits(codeB)}`);
    if ((codeA | codeB) === 0) {
      trace.push('Both ends are inside: accept');
      return { visible: [a, b], trace };
    }
    if ((codeA & codeB) !== 0) {
      trace.push('Both ends are beyond the same side: reject');
      return { visible: null, trace };
    }
    const side = codeA !== 0 ? codeA : codeB;
    const cut = crossing(a, b, area, side);
    trace.push(`Cut ${cut.name}, at ${show(cut.point)}`);
    if (codeA !== 0) a = cut.point;
    else b = cut.point;
  }
}

/** Where the line meets the first side that the code names. The exact side ends the loop. */
function crossing(a: Point, b: Point, area: Area, code: number): { name: string; point: Point } {
  const atY = (y: number): Point => ({ x: a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y), y });
  const atX = (x: number): Point => ({ x, y: a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x) });
  if (code & TOP) return { name: 'at the top', point: atY(area.max.y) };
  if (code & BOTTOM) return { name: 'at the bottom', point: atY(area.min.y) };
  if (code & RIGHT) return { name: 'on the right', point: atX(area.max.x) };
  return { name: 'on the left', point: atX(area.min.x) };
}

/**
 * Writes the line as a + u(b - a), with u from 0 to 1, and narrows that range with each side of
 * the window. Points are worked out only once, at the end.
 */
export function liangBarsky(a: Point, b: Point, area: Area): ClipResult {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const sides = [
    ['Left', -dx, a.x - area.min.x],
    ['Right', dx, area.max.x - a.x],
    ['Bottom', -dy, a.y - area.min.y],
    ['Top', dy, area.max.y - a.y],
  ] as const;
  let enter = 0;
  let leave = 1;
  const trace: string[] = [];
  for (const [name, p, q] of sides) {
    if (p === 0) {
      // Parallel to this side, so it never crosses it.
      if (q < 0) {
        trace.push(`${name}: parallel and outside: reject`);
        return { visible: null, trace };
      }
      trace.push(`${name}: parallel and inside`);
      continue;
    }
    if (p < 0) enter = Math.max(enter, q / p);
    else leave = Math.min(leave, q / p);
    trace.push(`${name}: u from ${short(enter)} to ${short(leave)}`);
    if (enter > leave) {
      trace.push('Nothing is left: reject');
      return { visible: null, trace };
    }
  }
  const at = (u: number): Point => ({ x: a.x + u * dx, y: a.y + u * dy });
  trace.push(`Visible from ${show(at(enter))} to ${show(at(leave))}`);
  return { visible: [at(enter), at(leave)], trace };
}

function bits(code: number): string {
  return code.toString(2).padStart(4, '0');
}

function short(value: number): string {
  return String(Number(value.toFixed(2)) + 0);
}

function show(p: Point): string {
  return `(${short(p.x)}, ${short(p.y)})`;
}
