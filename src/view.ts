import type { ClipResult } from './clip.ts';
import type { Dot } from './export.ts';
import type { Area, Point } from './geometry.ts';
import type { Step } from './raster.ts';
import { type Scene, type Shape, type Sketch, isLine, stepsOf } from './scene.ts';

/** Pixels from the centre to each edge of the drawing. */
const HALF_WIDTH = 48;
const HALF_HEIGHT = 36;
const CELL = 10;

export const VISIBLE: Area = {
  min: { x: -HALF_WIDTH, y: -HALF_HEIGHT },
  max: { x: HALF_WIDTH, y: HALF_HEIGHT },
};

/** The colours come from the style sheet, as --canvas-background and so on. */
const COLORS = ['background', 'grid', 'axis', 'shape', 'selected', 'clipped', 'accent'] as const;
type Colors = Record<(typeof COLORS)[number], string>;

export interface Frame {
  readonly scene: Scene;
  /** The shape being dragged, which is not in the scene yet. */
  readonly draft: Sketch | null;
  readonly draftArea: Area | null;
  /** How many steps of the selected shape to show, or null for the finished drawing. */
  readonly steps: number | null;
  readonly clip: (shape: Shape, area: Area) => ClipResult;
}

/** Draws the scene as big pixels on a canvas. */
export class View {
  readonly #canvas: HTMLCanvasElement;
  readonly #context: CanvasRenderingContext2D;
  #colors: Colors;

  constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser has no canvas');
    this.#canvas = canvas;
    this.#context = context;
    this.#colors = readColors(canvas);
  }

  get background(): string {
    return this.#colors.background;
  }

  /** For when the theme changes. */
  updateColors(): void {
    this.#colors = readColors(this.#canvas);
  }

  /** The pixel of the drawing under the pointer, kept inside the edges. */
  pointAt(event: PointerEvent): Point {
    const box = this.#canvas.getBoundingClientRect();
    const column = Math.floor(((event.clientX - box.left) / box.width) * (2 * HALF_WIDTH + 1));
    const row = Math.floor(((event.clientY - box.top) / box.height) * (2 * HALF_HEIGHT + 1));
    return {
      x: clamp(column - HALF_WIDTH, HALF_WIDTH),
      y: clamp(HALF_HEIGHT - row, HALF_HEIGHT),
    };
  }

  draw(frame: Frame): void {
    this.#drawGrid();
    const context = this.#context;
    for (const { x, y, color, strength } of this.dots(frame)) {
      context.fillStyle = color;
      context.globalAlpha = strength;
      const left = (x + HALF_WIDTH) * CELL;
      const top = (HALF_HEIGHT - y) * CELL;
      // The line of the grid stays visible between one pixel and the next.
      context.fillRect(left + 1, top + 1, CELL - 1, CELL - 1);
    }
    context.globalAlpha = 1;
    const area = frame.draftArea ?? frame.scene.clipArea;
    if (area) this.#outline(area);
  }

  /** The lit pixels, those in front last. */
  dots({ scene, draft, steps, clip }: Frame): Dot[] {
    const colors = this.#colors;
    const dots: Dot[] = [];
    const light = (lit: readonly Step[], color: string) => {
      for (const { pixels, strengths } of lit) {
        pixels.forEach((p, i) => dots.push({ ...p, color, strength: strengths?.[i] ?? 1 }));
      }
    };
    for (const shape of scene.shapes) {
      const selected = shape.id === scene.selectedId;
      const color = selected ? colors.selected : colors.shape;
      if (selected && steps !== null) {
        const shown = stepsOf(shape).slice(0, steps);
        light(shown.slice(0, -1), color);
        light(shown.slice(-1), colors.accent);
      } else if (scene.clipArea && isLine(shape)) {
        light(stepsOf(shape), colors.clipped);
        const { visible } = clip(shape, scene.clipArea);
        if (visible) light(stepsOf({ ...shape, a: visible[0], b: visible[1] }), color);
      } else {
        light(stepsOf(shape), color);
      }
    }
    if (draft) light(stepsOf(draft), colors.accent);
    return dots;
  }

  #drawGrid(): void {
    const { width, height } = this.#canvas;
    const context = this.#context;
    context.fillStyle = this.#colors.background;
    context.fillRect(0, 0, width, height);
    context.fillStyle = this.#colors.axis;
    context.fillRect(HALF_WIDTH * CELL, 0, CELL, height);
    context.fillRect(0, HALF_HEIGHT * CELL, width, CELL);
    context.fillStyle = this.#colors.grid;
    for (let x = 0; x < width; x += CELL) context.fillRect(x, 0, 1, height);
    for (let y = 0; y < height; y += CELL) context.fillRect(0, y, width, 1);
  }

  #outline({ min, max }: Area): void {
    this.#context.strokeStyle = this.#colors.accent;
    this.#context.lineWidth = 3;
    this.#context.strokeRect(
      (min.x + HALF_WIDTH) * CELL,
      (HALF_HEIGHT - max.y) * CELL,
      (max.x - min.x + 1) * CELL,
      (max.y - min.y + 1) * CELL,
    );
  }
}

function readColors(canvas: HTMLCanvasElement): Colors {
  const style = getComputedStyle(canvas);
  return Object.fromEntries(
    COLORS.map(name => [name, style.getPropertyValue(`--canvas-${name}`).trim()]),
  ) as Colors;
}

function clamp(value: number, limit: number): number {
  return Math.max(-limit, Math.min(limit, value));
}
