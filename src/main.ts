import { type ClipResult, cohenSutherland, liangBarsky } from './clip.ts';
import { EXAMPLES } from './examples.ts';
import { toCsv, toSvg } from './export.ts';
import { type Area, type Point, areaBetween, distance, pixelAt } from './geometry.ts';
import { GUIDES } from './guide.ts';
import { Drawing, LIMIT, type Shape, type ShapeKind, isLine, stepsOf } from './scene.ts';
import { type Clipper, decode, encode } from './share.ts';
import {
  type Mirror,
  type Transform,
  reflection,
  rotation,
  scaling,
  translation,
} from './transform.ts';
import { type Frame, VISIBLE, View } from './view.ts';

type Tool = ShapeKind | 'clip';

const LINE_HINT = 'Drag from one end of the line to the other. Click a shape to select it.';
const HINTS: Record<Tool, string> = {
  dda: LINE_HINT,
  bresenham: LINE_HINT,
  wu: LINE_HINT,
  circle: 'Drag from the centre to the edge of the circle. Click a shape to select it.',
  ellipse: 'Drag from the centre to a corner around the ellipse. Click a shape to select it.',
  clip: 'Drag a window. Only the part of the lines inside it keeps its colour.',
};
const TOO_FAR = `That would go beyond ${LIMIT} pixels from the centre.`;
const PLAY_MILLIS = 60;

function find<T extends HTMLElement>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) throw new Error(`Missing ${selector}`);
  return element;
}

const drawing = new Drawing();
const canvas = find<HTMLCanvasElement>('#canvas');
const view = new View(canvas);
const slider = find<HTMLInputElement>('#step');
const play = find<HTMLButtonElement>('#play');

let tool: Tool = 'bresenham';
let dragStart: Point | null = null;
let dragEnd: Point | null = null;
/** Steps on display, or null for all of them. */
let steps: number | null = null;
let timer = 0;

function clipper(): Clipper {
  return find<HTMLInputElement>('[name=clipper]:checked').value as Clipper;
}

function clip(shape: Shape, area: Area): ClipResult {
  // Lines are drawn between whole pixels, so those are what is clipped.
  const ends = [pixelAt(shape.a), pixelAt(shape.b)] as const;
  return (clipper() === 'cohen' ? cohenSutherland : liangBarsky)(...ends, area);
}

function say(message: string, good = false): void {
  find('#message').textContent = message;
  find('#message').classList.toggle('good', good);
}

/** Runs a change that may be refused, and shows the finished drawing again. */
function change(action: () => boolean | void): void {
  stop();
  steps = null;
  say(action() === false ? TOO_FAR : '');
  refresh();
}

function refresh(): void {
  const shape = drawing.selected;
  const { scene } = drawing;

  find<HTMLButtonElement>('#undo').disabled = !drawing.canUndo;
  find<HTMLButtonElement>('#remove').disabled = !shape;
  find<HTMLButtonElement>('#clear').disabled = !scene.shapes.length && !scene.clipArea;
  find<HTMLButtonElement>('#remove-clip').disabled = !scene.clipArea;
  for (const control of find('#transformations').querySelectorAll<
    HTMLInputElement | HTMLButtonElement
  >('input, button')) {
    control.disabled = !shape;
  }
  for (const control of find('#rotate').querySelectorAll<HTMLInputElement>('input, button')) {
    control.disabled = !shape || shape.kind === 'ellipse';
  }
  // Stretched on one axis only, a circle would no longer be one.
  const scaleY = find<HTMLInputElement>('#scale [name=y]');
  scaleY.disabled = !shape || shape.kind === 'circle';
  find('#pivot').textContent =
    shape?.kind === 'circle'
      ? 'A circle turns and grows around its centre, the same on both axes.'
      : shape?.kind === 'ellipse'
        ? 'This algorithm only draws ellipses along the axes, so they cannot be rotated.'
        : 'Rotation and scale keep the first point in place.';

  find('#hint').textContent = HINTS[tool];
  listShapes();
  showSteps(shape);
  showClipping(shape);
  showGuide(shape);
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-export]')) {
    button.disabled = !scene.shapes.length;
  }
  paint();
}

function paint(): void {
  view.draw(frame());
}

function frame(): Frame {
  const dragging = dragStart && dragEnd;
  return {
    scene: drawing.scene,
    draft: dragging && tool !== 'clip' ? { kind: tool, a: dragStart!, b: dragEnd! } : null,
    draftArea: dragging && tool === 'clip' ? areaBetween(dragStart!, dragEnd!) : null,
    steps,
    clip,
  };
}

function showGuide(shape: Shape | null): void {
  const { name, text, code } = GUIDES[shape?.kind ?? (tool === 'clip' ? 'bresenham' : tool)];
  find('#guide-name').textContent = name;
  find('#guide-text').textContent = text;
  find('#guide-code').textContent = code;
}

function listShapes(): void {
  const { shapes, selectedId } = drawing.scene;
  const list = find('#shapes');
  const hadFocus = list.contains(document.activeElement);
  list.replaceChildren(
    ...shapes.map((shape, i) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = `${i + 1}. ${describe(shape)}`;
      button.ariaPressed = String(shape.id === selectedId);
      button.onclick = () => change(() => drawing.select(shape.id));
      const item = document.createElement('li');
      item.append(button);
      return item;
    }),
  );
  if (!shapes.length) list.textContent = 'None yet.';
  if (hadFocus) list.querySelector<HTMLElement>('[aria-pressed=true]')?.focus();
}

function describe({ kind, a, b }: Shape): string {
  const show = (p: Point) => `(${pixelAt(p).x}, ${pixelAt(p).y})`;
  const title = GUIDES[kind].name;
  if (kind === 'circle') {
    return `${title}, centre ${show(a)}, radius ${Math.round(distance(a, b))}`;
  }
  if (kind === 'ellipse') {
    const radii = [b.x - a.x, b.y - a.y].map(r => Math.round(Math.abs(r))).join(' and ');
    return `${title}, centre ${show(a)}, radii ${radii}`;
  }
  return `${title}, ${show(a)} to ${show(b)}`;
}

function showSteps(shape: Shape | null): void {
  find('#steps').hidden = !shape;
  find('#steps-empty').hidden = Boolean(shape);
  if (!shape) return;
  const all = stepsOf(shape);
  slider.max = String(all.length);
  slider.value = String(steps ?? all.length);

  const names = Object.keys(all[0]!.values);
  find('#values-head').replaceChildren(row('th', ['step', ...names]));
  find('#values').replaceChildren(
    ...all.map((step, i) =>
      row('td', [i + 1, ...Object.values(step.values).map(v => Number(v.toFixed(2)) + 0)]),
    ),
  );
  markStep();
}

function row(tag: 'th' | 'td', cells: (string | number)[]): HTMLTableRowElement {
  const line = document.createElement('tr');
  for (const cell of cells) {
    const element = document.createElement(tag);
    if (element instanceof HTMLTableCellElement && tag === 'th') element.scope = 'col';
    element.textContent = String(cell);
    line.append(element);
  }
  return line;
}

/** Shows which step is on display, without building the table again. */
function markStep(): void {
  const rows = find('#values').children;
  find('#step-count').textContent = `Step ${steps ?? rows.length} of ${rows.length}`;
  find('#values').querySelector('.current')?.classList.remove('current');
  if (steps === null) return;
  const current = rows[steps - 1];
  if (!(current instanceof HTMLElement)) return;
  current.classList.add('current');
  // Scrolls the table only. scrollIntoView would move the whole page too.
  const table = find('.table');
  table.scrollTop = current.offsetTop - table.clientHeight / 2;
}

function showClipping(shape: Shape | null): void {
  const { clipArea } = drawing.scene;
  const visible = Boolean(clipArea && shape && isLine(shape));
  find('#clipping').hidden = !visible;
  if (!visible) return;
  find('#trace').replaceChildren(
    ...clip(shape!, clipArea!).trace.map(text => {
      const item = document.createElement('li');
      item.textContent = text;
      return item;
    }),
  );
}

function showStep(step: number | null): void {
  steps = step;
  slider.value = String(step ?? slider.max);
  markStep();
  paint();
}

function stop(): void {
  clearInterval(timer);
  timer = 0;
  play.textContent = 'Play';
}

play.onclick = () => {
  if (timer) {
    stop();
    return;
  }
  const last = Number(slider.max);
  let step = steps === null || steps >= last ? 0 : steps;
  play.textContent = 'Pause';
  timer = window.setInterval(() => {
    step++;
    showStep(step);
    if (step >= last) stop();
  }, PLAY_MILLIS);
};

slider.oninput = () => {
  stop();
  showStep(Number(slider.value));
};

canvas.onpointerdown = event => {
  if (event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  stop();
  steps = null;
  dragStart = dragEnd = view.pointAt(event);
  refresh();
};

canvas.onpointermove = event => {
  const point = view.pointAt(event);
  find('#position').textContent = `x ${point.x}, y ${point.y}`;
  if (!dragStart) return;
  dragEnd = point;
  paint();
};

canvas.onpointerup = () => {
  if (!dragStart || !dragEnd) return;
  const [a, b] = [dragStart, dragEnd];
  dragStart = dragEnd = null;
  if (a.x === b.x && a.y === b.y) {
    const shape = shapeAt(a);
    change(() => shape && drawing.select(shape.id));
    return;
  }
  change(() => (tool === 'clip' ? drawing.setClipArea(areaBetween(a, b)) : drawing.add(tool, a, b)));
};

/** The shape under a click, or the nearest pixel around it, as they are small to aim at. */
function shapeAt(point: Point): Shape | undefined {
  const near = (reach: number) =>
    drawing.scene.shapes.findLast(shape =>
      stepsOf(shape).some(step =>
        step.pixels.some(p => Math.max(Math.abs(p.x - point.x), Math.abs(p.y - point.y)) <= reach),
      ),
    );
  return near(0) ?? near(1);
}

canvas.onpointercancel = () => {
  dragStart = dragEnd = null;
  paint();
};

canvas.onpointerleave = () => {
  find('#position').textContent = '';
};

for (const input of document.querySelectorAll<HTMLInputElement>('[name=tool]')) {
  input.onchange = () => {
    tool = input.value as Tool;
    refresh();
  };
  // A browser may keep the choice from before the page was reloaded.
  if (input.checked) tool = input.value as Tool;
}

for (const input of document.querySelectorAll<HTMLInputElement>('[name=clipper]')) {
  input.onchange = refresh;
}

/** Calls the action with the numbers of the form, instead of sending it. */
function onSubmit(selector: string, action: (number: (name: string) => number) => void): void {
  const form = find<HTMLFormElement>(selector);
  form.onsubmit = event => {
    event.preventDefault();
    action(name => form.querySelector<HTMLInputElement>(`[name=${name}]`)!.valueAsNumber);
  };
}

const transform = (make: (shape: Shape) => Transform) =>
  change(() => drawing.transform(make(drawing.selected!)));

onSubmit('#coordinates', number => {
  const a = { x: number('x1'), y: number('y1') };
  const b = { x: number('x2'), y: number('y2') };
  change(() => (tool === 'clip' ? drawing.setClipArea(areaBetween(a, b)) : drawing.add(tool, a, b)));
});
onSubmit('#translate', number => transform(() => translation(number('x'), number('y'))));
onSubmit('#rotate', number => transform(shape => rotation(number('degrees'), shape.a)));
onSubmit('#scale', number =>
  transform(shape =>
    scaling(number('x'), number(shape.kind === 'circle' ? 'x' : 'y'), shape.a)),
);
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-mirror]')) {
  button.onclick = () => transform(() => reflection(button.dataset.mirror as Mirror));
}

find('#undo').onclick = () => change(() => drawing.undo());
find('#remove').onclick = () => change(() => drawing.removeSelected());
find('#clear').onclick = () => change(() => drawing.clear());
find('#remove-clip').onclick = () => change(() => drawing.setClipArea(null));

for (const { name, link } of EXAMPLES) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = name;
  button.onclick = () => open(link);
  find('#examples').append(button);
}

/** Opens a drawing written as a link. Returns false when it makes no sense. */
function open(link: string): boolean {
  const shared = decode(link);
  if (!shared) return false;
  find<HTMLInputElement>(`[name=clipper][value=${shared.clipper}]`).checked = true;
  change(() => drawing.load(shared.shapes, shared.clipArea));
  return true;
}

function openAddress(): void {
  const link = location.hash.slice(1);
  if (link && !open(link)) say('This link does not have a valid drawing.');
}

find('#share').onclick = async () => {
  history.replaceState(null, '', `#${encode(drawing.scene, clipper())}`);
  try {
    await navigator.clipboard.writeText(location.href);
    say('Link copied.', true);
  } catch {
    say('The link to this drawing is now in the address bar.', true);
  }
};

function download(name: string, content: Blob): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(content);
  link.download = name;
  link.click();
  // Only after the browser has started to read it.
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

find('#png').onclick = () =>
  canvas.toBlob(image => image && download('drawing.png', image), 'image/png');
find('#svg').onclick = () => {
  const svg = toSvg(view.dots(frame()), VISIBLE, view.background);
  download('drawing.svg', new Blob([svg], { type: 'image/svg+xml' }));
};
find('#csv').onclick = () => {
  const shape = drawing.selected;
  if (shape) download(`${shape.kind}-steps.csv`, new Blob([toCsv(stepsOf(shape))], { type: 'text/csv' }));
};

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: 1 },
  ArrowDown: { x: 0, y: -1 },
};

document.onkeydown = event => {
  // Inside a field, the keys belong to the text.
  if (event.target instanceof HTMLInputElement && event.target.type === 'number') return;
  if ((event.ctrlKey || event.metaKey) && !event.shiftKey && event.key.toLowerCase() === 'z') {
    event.preventDefault();
    if (drawing.canUndo) change(() => drawing.undo());
    return;
  }
  const onDrawing = event.target === canvas || find('#shapes').contains(event.target as Node);
  if (!onDrawing || !drawing.selected || event.ctrlKey || event.metaKey || event.altKey) return;
  const arrow = ARROWS[event.key];
  if (arrow) {
    event.preventDefault();
    const distance = event.shiftKey ? 10 : 1;
    transform(() => translation(arrow.x * distance, arrow.y * distance));
  } else if (event.key === 'Delete' || event.key === 'Backspace') {
    event.preventDefault();
    change(() => drawing.removeSelected());
  }
};

const themeButton = find<HTMLButtonElement>('#theme');
const systemTheme = matchMedia('(prefers-color-scheme: dark)');

/** The page already starts with the right theme, set by the script in index.html. */
function setTheme(theme: string): void {
  document.documentElement.dataset.theme = theme;
  themeButton.ariaPressed = String(theme === 'dark');
  view.updateColors();
  paint();
}

themeButton.onclick = () => {
  const theme = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(theme);
  try {
    localStorage.setItem('theme', theme);
  } catch {
    // Without storage, the choice lasts until the page closes.
  }
};

/** Follows the system until someone chooses a theme here. */
systemTheme.onchange = () => {
  try {
    if (localStorage.getItem('theme')) return;
  } catch {
    // Nothing was chosen.
  }
  setTheme(systemTheme.matches ? 'dark' : 'light');
};

window.onhashchange = openAddress;

refresh();
openAddress();
setTheme(document.documentElement.dataset.theme ?? 'light');
