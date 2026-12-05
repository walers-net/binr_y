# binr_y

binr_y is a browser JavaScript module that turns a text message into an animated binary matrix on a 2D canvas. It cycles through the message's UTF-8 bytes from the most significant bit to the least significant bit. The animation refreshes cells at random and can shift the grid in response to mouse movement.

![binr_y demo with a red title over the binary matrix](docs/demo.png)

## Embed the matrix

Copy [binr_y.js](js/binr_y.js) and [binr_y.css](css/binr_y.css) into your project. Serve the module over HTTP(S) with a JavaScript MIME type. Place the canvas inside the element whose content should appear in front of it. Use `aria-hidden="true"` for a decorative canvas.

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

The default mode fills the viewport with whole cells. For a smaller centered matrix, call `startBinry(canvas, { mode: 'sized', width: '60%', height: '50%' })`. The returned function stops the renderer, disconnects its observer and listeners, clears the drawing buffers, and restores the canvas's original inline styles and hidden state.

## Options and layout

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

`followPointer` is an alias for `scroll` when `scroll` is omitted.

In sized mode, percentages use the viewport width or height. Each dimension rounds up to a whole cell, capped at the largest whole-cell size that fits. An omitted `x` or `y` centers the rounded rectangle on that axis. Explicit offsets are measured from the left or top and may extend outside the viewport. In fullscreen mode, the rounded grid starts at the top-left and the sized layout settings are ignored. If either viewport dimension is too small for one cell, the matrix stops drawing.

The demo requests 100% width and 90% height with 17 px cells. At a 1280 × 800 CSS-pixel viewport, the centered canvas measures 1275 × 731 px and starts at x=2.5 px, y=34.5 px.

## Theme and fonts

Load your stylesheet after `binr_y.css`. Set `--binr-y-background` to an opaque color and `--binr-y-shades` to one to eight CSS colors separated by `|`. Explicit `background` and `shades` options take precedence. Set `--binr-y-font-family` on the canvas to style the digits and debug overlay. Its default is `monospace`.

### JetBrains Mono

Copy [Regular](fonts/JetBrainsMono-Regular.woff2), [Bold](fonts/JetBrainsMono-Bold.woff2), and the [license](fonts/OFL.txt) to `fonts/`. The following URLs are relative to a stylesheet in `css/`. The root declaration applies the font to page text, and the canvas property applies it to the matrix and overlay.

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

The renderer pre-renders the digits into tiles. Load the regular font before calling `startBinry` so the first draw uses JetBrains Mono. The generic monospace fallback is available if loading fails.

### Font license

JetBrains Mono Regular and Bold are copyright © 2020 The JetBrains Mono Project Authors and are distributed under the [SIL Open Font License 1.1](fonts/OFL.txt). The license permits embedding and redistribution with software, including commercial projects. Keep the copyright notice and full license with redistributed font files. The fonts remain under the OFL and may only be sold as part of a bundle.

## Debug controls

Press `d` to open the overlay. Press it again to close the overlay and restore the original settings.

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

Hold a movement, dimension, edge-row, or character-size key to repeat it. The overlay displays the bitmap dimensions, which can be smaller than the CSS layout dimensions when the pixel budget applies.

The counters sample once per second while the overlay is open. `FPS` counts updates that draw, `u/s` counts all updates, and `ms/u` measures average synchronous update time. Sampling pauses when the tab is hidden, reduced motion is enabled, or the grid is empty.

## Rendering and lifecycle

- The canvas fades in over 400 ms after its first draw. Resize transitions take 180 ms, preserve overlapping cells, and start from the currently displayed rectangle if interrupted. Transitions skip animation when the Web Animations API is unavailable or reduced motion is enabled.
- The renderer caches digit tiles and packs two cells into each byte. A random update samples about 5% of the grid. Mouse-driven shifts are spaced at least 96 ms apart, and animated edge swaps at least 120 ms apart.
- The main bitmap is capped at 1.5 million pixels. The animation targets 60 updates per second when focused and 30 when visible but unfocused. A hidden tab suspends updates and releases the canvas and atlas bitmaps. Reduced motion keeps the matrix static.

## Project files

| File | Role |
| --- | --- |
| [`index.html`](index.html) | Demo markup and matrix configuration. |
| [`css/base.css`](css/base.css) | Demo layout, typography, and matrix theme. |
| [`css/binr_y.css`](css/binr_y.css) | Default matrix colors for reuse. |
| [`js/binr_y.js`](js/binr_y.js) | Canvas renderer and debug controls. |
| [`js/binr_y.classic.js`](js/binr_y.classic.js) | Generated browser script used by the local demo. |

The demo uses the classic bundle so `index.html` works from a local file. After editing `js/binr_y.js`, regenerate that bundle with `node scripts/build-classic.mjs`. Update the version and build number in the module header using the Luxembourg date in `YY.MMDD` format.
