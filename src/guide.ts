import type { ShapeKind } from './scene.ts';

export interface Guide {
  readonly name: string;
  /** What the idea is, and when it is worth using. */
  readonly text: string;
  readonly code: string;
}

/** The heart of each algorithm, shorter than the real code in raster.ts. */
export const GUIDES: Record<ShapeKind, Guide> = {
  dda: {
    name: 'DDA line',
    text:
      'Walks the longer axis one pixel at a time and adds the slope to the other one. Easy to ' +
      'follow, but every pixel needs fractions and rounding.',
    code: `const n = Math.max(
  Math.abs(dx), Math.abs(dy));
for (let i = 0; i <= n; i++) {
  plot(Math.round(x0 + i * dx / n),
       Math.round(y0 + i * dy / n));
}`,
  },
  bresenham: {
    name: 'Bresenham line',
    text:
      'Keeps the distance to the ideal line in an integer, and moves along each axis only when ' +
      'that brings it closer. With nothing but sums and comparisons, it suits simple hardware.',
    code: `let error = dx - dy; // both positive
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
    code: `// for a line that is wider than tall
for (let x = x0; x <= x1; x++) {
  const y = y0 + (x - x0) * slope;
  const fraction = y - Math.floor(y);
  plot(x, Math.floor(y), 1 - fraction);
  plot(x, Math.floor(y) + 1, fraction);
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
    decision += 4 * (x - y) + 10; y--;
  }
  x++;
}`,
  },
  ellipse: {
    name: 'Bresenham ellipse',
    text:
      'The same idea with two radii, so only four parts are equal. The change on each axis grows ' +
      'at its own pace, and the error chooses between going right, up or both.',
    code: `// from the left end to the top
while (x <= 0) {
  plotFourTimes(x, y);
  const doubled = 2 * error;
  if (doubled >= changeX) {
    x++;
    changeX += 2 * b * b;
    error += changeX;
  }
  if (doubled <= changeY) {
    y++;
    changeY += 2 * a * a;
    error += changeY;
  }
}`,
  },
};
