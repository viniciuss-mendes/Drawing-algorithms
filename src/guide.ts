import type { ShapeKind } from './scene.ts';
import type { TraceLine } from './trace.ts';

export interface Guide {
  readonly name: string;
  /** What the idea is, and when it is worth using. */
  readonly text: string;
  /**
   * The algorithm, written to be read. It really works: the tests run it and compare it with the
   * code that draws. Each line is run as a whole, so that it can be marked.
   */
  readonly code: string;
}

export const GUIDES: Record<ShapeKind, Guide> = {
  dda: {
    name: 'DDA line',
    text:
      'Walks the longer axis one pixel at a time, finds the exact place on the other one and ' +
      'rounds it. Easy to follow, but every pixel needs fractions and rounding. Many books add ' +
      'the slope each time instead of multiplying, which is cheaper but piles up small errors.',
    code: `const dx = x1 - x0, dy = y1 - y0;
const n = Math.max(Math.abs(dx), Math.abs(dy));
const stepX = dx / (n || 1);
const stepY = dy / (n || 1);
let i = 0;
while (i <= n) {
  const x = x0 + i * stepX;
  const y = y0 + i * stepY;
  plot(Math.round(x), Math.round(y));
  i++;
}`,
  },
  bresenham: {
    name: 'Bresenham line',
    text:
      'Keeps the distance to the ideal line in an integer, and moves along each axis only when ' +
      'that brings it closer. With nothing but sums, doubling and comparisons, it suits simple ' +
      'hardware.',
    code: `const dx = Math.abs(x1 - x0);
const dy = Math.abs(y1 - y0);
const stepX = x0 < x1 ? 1 : -1;
const stepY = y0 < y1 ? 1 : -1;
let x = x0, y = y0;
let error = dx - dy;
while (true) {
  plot(x, y);
  if (x === x1 && y === y1) break;
  const doubled = 2 * error;
  if (doubled > -dy) {
    error -= dy; x += stepX;
  }
  if (doubled < dx) {
    error += dx; y += stepY;
  }
}`,
  },
  wu: {
    name: 'Anti-aliased line',
    text:
      'Xiaolin Wu’s idea: light the two pixels around the ideal line, each as strongly as the ' +
      'line is close to it. The eye sees a smooth edge, at the price of two pixels for each step.',
    code: `// Wider than tall. The others swap x and y.
const n = Math.abs(x1 - x0);
const stepX = (x1 - x0) / (n || 1);
const stepY = (y1 - y0) / (n || 1);
let i = 0;
while (i <= n) {
  const x = x0 + i * stepX;
  const y = y0 + i * stepY;
  const below = Math.floor(y);
  const fraction = y - below;
  plot(x, below, 1 - fraction);
  plot(x, below + 1, fraction);
  i++;
}`,
  },
  circle: {
    name: 'Bresenham circle',
    text:
      'Works out one eighth of the circle, from the top to the diagonal, and mirrors each pixel ' +
      'seven times. An integer tells when it is time to go down one row.',
    code: `let x = 0, y = r;
let decision = 3 - 2 * r;
while (x <= y) {
  plotEightTimes(x, y);
  if (decision < 0) {
    decision += 4 * x + 6;
  } else {
    decision += 4 * (x - y) + 10;
    y--;
  }
  x++;
}`,
  },
  ellipse: {
    name: 'Bresenham ellipse',
    text:
      'The same idea with two radii, so only four parts are equal. The change on each axis grows ' +
      'at its own pace, and the error chooses between going right, up or both.',
    code: `let x = -a, y = 0;
let changeX = (1 + 2 * x) * b * b;
let changeY = a * a;
let error = changeX + changeY;
while (x <= 0) {
  plotFourTimes(x, y);
  const doubled = 2 * error;
  if (doubled >= changeX) {
    x++; changeX += 2 * b * b;
    error += changeX;
  }
  if (doubled <= changeY) {
    y++; changeY += 2 * a * a;
    error += changeY;
  }
}
// Very thin: there is still a way to the top.
while (y < b) {
  y++;
  plotFourTimes(0, y);
}`,
  },
  bezier: {
    name: 'Bézier curve',
    text:
      'Two ends and two control points that pull the curve. De Casteljau’s algorithm cuts each ' +
      'line between them at the same fraction t, then the lines between the cuts, until one point ' +
      'is left. Fonts and drawing programs are made of these curves.',
    code: `let from = p0, i = 0;
while (i < n) {
  i++;
  const t = i / n;
  const a = mix(p0, p1, t); // p0 + t(p1 - p0)
  const b = mix(p1, p2, t);
  const c = mix(p2, p3, t);
  const d = mix(a, b, t);
  const e = mix(b, c, t);
  const to = round(mix(d, e, t));
  drawLine(from, to);
  from = to;
}`,
  },
  polygon: {
    name: 'Filled polygon',
    text:
      'Scanline fill: for each row, find where the edges cross it, sort the crossings and light ' +
      'what is between each pair. Pixels on the right and upper edges are left out, so polygons ' +
      'that share an edge never overlap.',
    code: `let y = bottom;
while (y < top) {
  const xs = [];
  for (const [a, b] of edges) {
    if ((a.y <= y) !== (b.y <= y)) {
      const run = b.x - a.x, rise = b.y - a.y;
      xs.push(a.x + (y - a.y) * run / rise);
    }
  }
  xs.sort((p, q) => p - q);
  while (xs.length > 0) {
    const [from, to] = xs.splice(0, 2).map(Math.ceil);
    plotRow(from, to, y);
  }
  y++;
}`,
  },
};

/** The values behind a step in words, such as "doubled > -dy is 6 > -4: yes". */
export function explain(kind: ShapeKind, trace: readonly TraceLine[]): string {
  const lines = GUIDES[kind].code.split('\n');
  return trace
    .flatMap(({ line, note, taken }) => {
      const text = lines[line - 1]!.trim();
      const condition = /^if \((.*)\) \{$/.exec(text)?.[1];
      if (condition && taken !== undefined) return `${condition} is ${note}: ${taken ? 'yes' : 'no'}.`;
      const name = /^const (\w+) =/.exec(text)?.[1];
      return name && note ? `${name} is ${note}.` : [];
    })
    .join(' ');
}
