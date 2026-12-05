# binr_y

[`binr_y.js`](js/binr_y.js) is a browser ES module that renders a binary matrix on a 2D canvas. It cycles through the UTF-8 bytes of a message, reading each byte from its most significant bit to its least significant bit. Each new cell pairs the next bit with a randomly chosen shade. On each tick, the module refreshes a random sample of cells or shifts the grid by one cell along each axis where the mouse has moved far enough.

## Run the demo

![binr_y demo with a red title over the binary matrix](docs/demo.png)

Open `index.html` directly in a browser to run the demo over `file://`. The demo uses a prebuilt classic script and needs no server or build step. You can also serve the project directory over HTTP.

```sh
python3 -m http.server 8000
```

Open <http://localhost:8000/>. Move the mouse to shift the matrix or press `d` to open the debug overlay. The demo loads JetBrains Mono from local files and uses it for the title, signature, matrix digits, and overlay.

| File | Role |
| --- | --- |
| [`index.html`](index.html) | Demo markup and matrix configuration. |
| [`css/base.css`](css/base.css) | Demo layout, typography, and matrix theme. |
| [`css/binr_y.css`](css/binr_y.css) | Default matrix colors for reuse. |
| [`js/binr_y.js`](js/binr_y.js) | Canvas renderer and debug controls. |
| [`js/binr_y.classic.js`](js/binr_y.classic.js) | Generated browser script used by the local demo. |

## Embed the matrix

Serve `binr_y.js` over HTTP(S) with a JavaScript MIME type and import `startBinry` from a module script. Pass an existing canvas element and an optional options object. Use `aria-hidden="true"` when the canvas is decorative.

```html
<link rel="stylesheet" href="./css/binr_y.css">
<canvas id="binr_y" class="binr_y" aria-hidden="true" hidden></canvas>

<script type="module">
  import { startBinry } from './js/binr_y.js';

  const canvas = document.getElementById('binr_y');
  const stop = startBinry(canvas);

  // Call stop() before removing or reinitializing the canvas.
</script>
```

By default, the matrix fills the viewport with as many whole cells as fit. To use a custom rectangle, replace `startBinry(canvas)` in the example above with the call below. In `sized` mode, `x` and `y` each accept a CSS length string with a `px` or `%` suffix (for example, `'32px'` or `'20%'`). `x` is measured from the left edge relative to the viewport width, and `y` from the top edge relative to the viewport height. Omitting either coordinate centers the canvas on that axis. Omit both to center it in the viewport. The same units apply to `width` and `height`.

```js
const stop = startBinry(canvas, {
  mode: 'sized',
  width: '60%',
  height: '50%',
  x: '20%',
  y: '32px',
  message: 'Hello, world!',
  cellSize: 20,
  shades: ['rgb(0 0 0 / 14%)', 'rgb(0 0 0 / 9%)'],
  scroll: false,
});
```

In `fullscreen` mode, `width`, `height`, `x`, and `y` do not affect the canvas, and invalid values are accepted. When switching to sized mode through the debug panel, valid values apply and invalid ones fall back to the default size or centering for that axis.

The optional `hidden` attribute keeps the canvas out of view until initialization. A `ResizeObserver` waits for the canvas to have dimensions. After drawing the first frame, the module adds `is-ready` and reveals the canvas with a 400 ms fade when the Web Animations API is available. The canvas appears immediately when the API is unavailable or reduced motion is enabled. With reduced motion, the matrix stays static.

The module supplies the canvas and overlay styles and gives the canvas parent its own stacking context, so the matrix sits above the parent's background and behind its content. Place the canvas inside the element whose content it should sit behind.

Copy [binr_y.js](js/binr_y.js) and [binr_y.css](css/binr_y.css) to reuse the matrix in another project. The example uses the ID to look up the canvas in JavaScript and the class to apply the default theme. Load your project stylesheet after `binr_y.css` and override the colors on the canvas.

```css
.binr_y {
  --binr-y-background: #f5f5f0;
  --binr-y-shades: rgb(0 0 0 / 20%) | rgb(0 0 0 / 10%);
}
```

Use one to eight CSS colors separated by `|` for the palette. The module reads the theme when it starts. Explicit `background` and `shades` options take precedence, and built-in defaults allow the module to run without the stylesheet.

`startBinry(canvas, options)` returns a cleanup function. Calling it cancels scheduled frames and animations, removes event listeners, disconnects the resize observer, clears the drawing buffers, restores the canvas's original inline styles and hidden state, and removes `is-ready`. The parent's original isolation style is restored when its last matrix stops.

### Use JetBrains Mono

1. Copy [JetBrains Mono Regular](fonts/JetBrainsMono-Regular.woff2), [JetBrains Mono Bold](fonts/JetBrainsMono-Bold.woff2), and the [font license](fonts/OFL.txt) into your `fonts/` directory.
2. Add the font declarations and canvas theme to your stylesheet. These URLs assume the stylesheet is in `css/` and are resolved relative to that stylesheet.

```css
@font-face {
  font-family: 'JetBrains Mono';
  src: url('../fonts/JetBrainsMono-Regular.woff2') format('woff2');
  font-weight: 400;
  font-display: swap;
}

@font-face {
  font-family: 'JetBrains Mono';
  src: url('../fonts/JetBrainsMono-Bold.woff2') format('woff2');
  font-weight: 700;
  font-display: swap;
}

:root {
  --page-font: 'JetBrains Mono', monospace;
  font-family: var(--page-font);
}

.binr_y {
  --binr-y-font-family: var(--page-font);
}
```

3. In the module script from the embedding example, load the regular font for `0` and `1` before initializing the canvas.

```js
await document.fonts.load('400 16px "JetBrains Mono"', '01').catch(() => {});
const stop = startBinry(canvas);
```

In the demo, the title uses weight 700 and the signature, matrix digits, and debug overlay use weight 400. The renderer reads `--binr-y-font-family` at startup and pre-renders the digits into tiles. Waiting for the font ensures those tiles use JetBrains Mono from the first draw. If the font fails to load or the canvas property is omitted, the renderer can use `monospace`.

#### Font license

JetBrains Mono Regular and Bold are copyright © 2020 The JetBrains Mono Project Authors and are distributed under the [SIL Open Font License 1.1](fonts/OFL.txt). The OFL permits embedding the fonts on websites and redistributing them with software, including commercial projects. When redistributing the font files, include their copyright notice and the full license. The fonts must remain under the OFL and may only be sold as part of a bundle. This notice covers the JetBrains Mono font files.

## Options

| Option | Default | Effect |
| --- | --- | --- |
| `mode` | `'fullscreen'` | Cover the viewport, or use `'sized'` for a custom rectangle. |
| `width` | `'640px'` | Positive width in CSS pixels or as a percentage of the viewport width. |
| `height` | `'480px'` | Positive height in CSS pixels or as a percentage of the viewport height. |
| `x` | Centered | Offset from the left in CSS pixels or as a percentage of the viewport width. |
| `y` | Centered | Offset from the top in CSS pixels or as a percentage of the viewport height. |
| `message` | `'This is binr_y by Pascal Walers (https://pascal.walers.net)'` | Optional text to encode. Omit it to use the default. An empty string uses `'0'`. |
| `cellSize` | `16` | Character size, cell side length, and mouse movement threshold in CSS pixels. Accepted range is 12 to 48. |
| `edgeRows` | `0` | Number of rows to dissolve at each edge, capped at half the grid height rounded down so the bands never overlap. Pass a non-negative integer. Zero disables the effect. |
| `shades` | Black at 40%, 30%, 20%, and 10% opacity | Pass one to eight CSS colors to replace the default palette. Translucent colors are blended onto the opaque background when the tiles are built. |
| `background` | `'#e4e4de'` | Opaque canvas background color. Pass the page's background color to blend the canvas into a themed page. |
| `scroll` | `true` | Allow mouse movement to shift the grid. Set to `false` to disable shifting while keeping random updates active. |

`followPointer` is accepted as an alias when `scroll` is omitted. The homepage requests full viewport width and 90% of viewport height in sized mode and centers the result. It uses 17 px cells, enables mouse scrolling, requests up to 15 rows of fade per edge, and defines its four shades in `css/base.css`. At each edge, fewer and fainter cells remain visible. Adjacent cells can trade places to animate the dissolve while keeping each row's density constant. With reduced motion enabled, the pattern stays still.

## Layout rules and limits

The viewport is the visible browser area measured in CSS pixels. In `sized` mode, `width` and `height` must be positive lengths. Percentages resolve against the viewport width and height, respectively. In `fullscreen` mode, the viewport itself supplies the requested dimensions and the matrix starts at the top-left corner.

On each axis, the requested length rounds **up** to a whole number of cells. If that would exceed the viewport, the largest whole-cell length that fits takes precedence. An axis becomes zero when the viewport is too small to fit one cell or when the debug controls shrink it to zero. The matrix draws only when both dimensions are positive.

For example, with a **1280 × 800 CSS-pixel viewport** and **17 CSS-pixel cells**, the homepage requests `100%` width and `90%` height. The width is capped at **1275 px** (75 cells), and the height rounds up from **720 px** to **731 px** (43 cells). The centered rectangle starts **2.5 px** from the left and **34.5 px** from the top.

Centering uses the final, rounded size on each axis with an omitted coordinate. An explicit `x` or `y` is applied from the corresponding viewport edge. Negative offsets and debug movement can place part of the matrix outside the viewport. The viewport cap applies to dimensions.

After the first render, viewport or keyboard size changes animate for 180 ms with an ease-out transform when the Web Animations API is available. The grid is laid out once at the final size in whole cells, and overlapping cells keep their values. A new resize during the transition starts from the currently displayed rectangle. Size changes apply immediately when the API is unavailable, when reduced motion is enabled, while the tab is hidden, or when either rectangle has a zero dimension.

## Debug mode

Press `d` to open the overlay in the upper-left corner. Press it again to close the overlay and restore the original mode, dimensions, position, scroll setting, edge effect, and character size.

| Key | Action while the overlay is open |
| --- | --- |
| `s` | Toggle mouse-driven scrolling. |
| `x` | Toggle the edge dissolve and fade together when a positive row count is selected. |
| `2` / `8` | Decrease or increase the fade by one row per edge. Zero turns it off. |
| `f` | Switch between fullscreen and sized mode using the configured rectangle. |
| `m` / `M` | Decrease or increase the character size by 1 CSS pixel, within 12–48 px. |
| `w` / `W` | Decrease or increase the canvas width by one cell in sized mode. |
| `h` / `H` | Decrease or increase the canvas height by one cell in sized mode. |
| Arrow keys | Move the canvas by 1 CSS pixel in sized mode. |
| Shift + arrow | Move the canvas by 10 CSS pixels in sized mode. |

Hold a movement, dimension, edge-row, or character-size key to repeat the action. The dimension shortcuts adjust the requested size in CSS pixels, one cell at a time. Percentage-based defaults still follow the viewport when it resizes. The grid rebuilds when the canvas dimensions or cell size change. Moving the canvas or toggling scrolling preserves the current grid.

For example, opening the overlay on the homepage in a focused 1280 × 800 CSS-pixel viewport displays:

```text
00 FPS · 00 u/s · 0.00 ms/u
Focus: 60 u/s

[S]   Scroll: ON

[X]   Edge fade: ON
[2/8] Rows per edge: 15

[F]   Mode: Sized
[w/W] Width: 1275px
[h/H] Height: 731px
[←/→] x=3px
[↑/↓] y=35px

[M]   Font: 17px
```

In fullscreen mode, the overlay shows width and height without their resize shortcuts and omits the position lines. The drawing buffer dimensions may be smaller than the displayed canvas because of the pixel budget. Position and character size are in CSS pixels.

The performance counters start at zero and show their first measured values after about one second. FPS and updates per second use at least two digits, with a leading zero for values below ten.

- `FPS` counts matrix updates that redraw at least one cell.
- `u/s` counts every matrix update per second, including passes that leave the canvas unchanged.
- `ms/u` is the average time in milliseconds spent in synchronous JavaScript and draw calls per update.

Only the open overlay records frame counts and update durations. While the tab is hidden, reduced motion is enabled, or the grid is empty, the overlay keeps its counters at zero and stops the sampling timer. Sampling starts fresh when animation resumes, focus changes, or the layout mode switches.

## Rendering and performance

The renderer pre-renders one tile for each digit and shade and redraws only the cells that change during animation. It packs two cells into each byte and shifts the grid in place. Each random update samples about 5% of the grid, with at least one cell. Mouse-driven scrolling shifts the grid one cell at a time, with at least 96 ms between shifts. Each shift visits the entire grid.

The edge effect stores one visibility bit per cell and one opacity value per affected row. It rebuilds the mask when the grid dimensions or fade width changes. During animation, it samples one adjacent pair per affected row at most every 120 ms and redraws only pairs whose visibility changes.

The drawing buffer is scaled down when the canvas exceeds a budget of 1.5 million pixels, or about 5.7 MiB at four bytes per pixel. This reduces the internal resolution while preserving the CSS dimensions and cell count. The browser may allocate additional buffers.

The animation loop uses `requestAnimationFrame` and targets 60 FPS while the page is focused and 30 FPS while it is visible but unfocused. It skips missed frames. When the browser reports the page hidden, the loop stops and releases the main canvas bitmap and glyph tiles. When the page becomes visible again, it rebuilds the tiles and redraws from the saved grid and edge mask. Reduced motion keeps the matrix static. The browser’s refresh rate and throttling can lower the achieved frame rate.

