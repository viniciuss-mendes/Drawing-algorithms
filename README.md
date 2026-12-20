# Drawing Algorithms

[![CI](https://github.com/viniciuss-mendes/Drawing-algorithms/actions/workflows/ci.yml/badge.svg)](https://github.com/viniciuss-mendes/Drawing-algorithms/actions/workflows/ci.yml)

See how a screen decides which pixels to light: the classic algorithms of computer graphics, **one step
at a time, next to the code that runs**, side by side, and as an exercise where you guess the next pixel.
Made for those who study or teach the subject. In TypeScript, without runtime dependencies.

**[Try it in the browser](https://viniciuss-mendes.github.io/Drawing-algorithms/)**

![A Bézier curve halfway through, with the lines of de Casteljau's algorithm and the code that ran in this step](docs/curve.png)

## Three ways to use it

**Follow the code.** Each step marks the lines that ran, with the values that decided it, such as
`40 > -16: yes`. The drawing shows the exact shape over the pixels, and a table keeps every variable.

**Compare two algorithms.** The same line by DDA and by Bresenham: which pixels differ, and how many
sums, multiplications, comparisons and roundings each one needed.

![A line of slope one half, where DDA and Bresenham disagree in every other pixel](docs/compare.png)

**Guess the next pixel.** You are the algorithm. A wrong answer shows the values that decide it, so you
can try again. A teacher can draw a line and send it as an exercise in a link, such as
[this one](https://viniciuss-mendes.github.io/Drawing-algorithms/#practice=bresenham_-7_-3_7_3).

![An exercise with a wrong answer, and the values that explain it](docs/practice.png)

## What it does

| | Algorithms |
| --- | --- |
| Lines | DDA, Bresenham, anti-aliased (Xiaolin Wu) |
| Curves | Bresenham circle and ellipse, cubic Bézier (de Casteljau) |
| Filling | Polygons by scanline, including those that cross themselves |
| Clipping | Cohen-Sutherland, Liang-Barsky, with the reason for each decision |
| Transformations | Translation, rotation, scale, reflection over X, Y and both |

- Draw with the mouse, by touch or by typing the coordinates, zoom in, and drag the points of curves and polygons
- **Share a drawing as a link,** with the step and the comparison on display, such as
  [a star being filled](https://viniciuss-mendes.github.io/Drawing-algorithms/#shapes=polygon_0_17_10_-14_-16_5_16_5_-10_-14&step=18).
  It is all in the address, and nothing is sent to a server
- **Take it with you:** the drawing as PNG or SVG, and the steps as CSV, to compare with your own code
- Use the keyboard alone: the page lists the keys, and exercises can be solved with the arrows and Enter
- Choose the light or the dark theme, which starts as the one of your system

### What the comparison counts

The operations are those written in the code on display, for each time that a line ran. `Math.abs` and
`Math.max` count as one comparison, and multiplying by 2 or 4 is counted apart, as for a whole number it
only moves its bits. It is a way to see how the algorithms differ, not a measure of speed in a modern
processor.

## Running it

You need Node.js 24 or later.

```bash
npm install
npm run dev
```

Then open the address it shows, usually <http://localhost:5173>.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the tests |
| `npm run build` | Checks the types and writes the site to `dist` |
| `npm run test:page` | Tests what was built in a real browser: the Chrome or, on Windows, the Edge already installed |
| `npm run preview` | Serves what was built |

Every change on `master` that passes the tests is published to GitHub Pages.

## How it is built

```text
src/geometry.ts    points and areas
src/trace.ts       records the steps of an algorithm, and the lines of code that each one ran
src/raster.ts      lines, circles and ellipses to pixels
src/curve.ts       Bézier curves
src/fill.ts        polygons
src/clip.ts        the part of a line inside a window, and how it was found
src/transform.ts   functions that move a point
src/scene.ts       the shapes, the selection and undo
src/guide.ts       the code and the explanations on display
src/compare.ts     two algorithms side by side
src/practice.ts    the exercises
src/share.ts       a drawing or an exercise to a link and back
src/export.ts      SVG and CSV
src/view.ts        draws a scene on the canvas
src/panel.ts       shows the code, the variables and the comparison
src/main.ts        connects the page to the rest
```

- **The algorithms know nothing about the page.** They receive points and return pixels or lines,
  with a record of each step. The page only shows that record.
- **The code on display cannot lie.** It is a shorter version of the code that draws, written to be read.
  The tests run it, and fail if it lights other pixels or runs other lines than the page marks.
- **Clipping does not change the shapes.** The window can be moved or removed, and the line is whole
  again.
- **Shapes keep exact coordinates,** which are rounded only to light pixels. Turning a line one degree
  360 times gives the same line.

### Tests

Both line algorithms are checked in every direction: right ends, no gaps, and never more than half a
pixel from the ideal line. The two pixels of each step of the anti-aliased line must add up to one,
centred on the ideal line. Circles must be symmetric and close to their radius, and ellipses of every
size up to 30 by 30 must be closed. Curves are measured against their formula. Filled polygons must have
exactly the pixels that are inside, and two that share an edge can neither overlap nor leave a gap. The
two clipping algorithms, which work in different ways, must agree on 20,000 random lines. Links are tested
with broken and hostile addresses, as anyone can write one.

In a real browser, the tests draw, compare, open links, and solve exercises with the mouse, with the
keyboard alone and by touch on a small screen.

### Known limits

- The exercises are for the lines of Bresenham and DDA and for the circle, where each step is one pixel
- Curves and polygons are not compared, as there is only one algorithm for each
- Only lines are clipped

## History and credits

By [Vinicius Silva Mendes](https://github.com/viniciuss-mendes). It started in 2022 as an assignment for
a computer graphics course, in JavaScript with jQuery, and was rewritten in 2026. The original is in the
[first commit](https://github.com/viniciuss-mendes/Drawing-algorithms/tree/906b097).

The algorithms are the work of Jack Bresenham, Danny Cohen and Ivan Sutherland, You-Dong Liang and
Brian Barsky, Xiaolin Wu, and Pierre Bézier and Paul de Casteljau. The ellipse follows the form given by Alois Zingl.

The rewrite fixed, among others, these problems of the original:

| Original | Now |
| --- | --- |
| The page only worked inside JSFiddle, because jQuery was loaded too late | It runs anywhere |
| Clipping a line outside the window with Liang-Barsky could freeze the page | The line is hidden |
| The clipping window had to be dragged in one direction | Any two opposite corners work |
| Scale changed only one axis | It changes both |
| A DDA line missed its first pixel and drew one too many at the end | It has exactly the right pixels |

## License

[MIT](LICENSE)
