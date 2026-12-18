# binr_y

binr_y is a browser script that turns a text message into an animated binary matrix on a 2D canvas. It cycles through the message's UTF-8 bytes from the most significant bit to the least significant bit. The animation refreshes cells at random and can shift the grid in response to mouse movement.

![Red binr_y title over an animated grid of binary digits fading at the top and bottom](docs/demo.gif)

## Preview and embed

Open [index.html](index.html) directly in a browser or serve the project over HTTP(S).

The single [renderer script](js/binr_y.js) includes the debug controls. Press `d` to adjust the layout. Record your settings before closing the overlay, which restores the original values. Use the width and height beside the resize shortcuts for sized mode.

Replace named ES module imports with the script tag below and call `Binry.startBinry`. If you used the classic bundle, only the script filename changes. The debug shortcut is available in embedded pages too.

Copy [`binr_y.js`](js/binr_y.js) and [`binr_y.css`](css/binr_y.css) into your project. Place the canvas inside the element whose content should appear in front of it. Use `aria-hidden="true"` for a decorative canvas.

```html
<link rel="stylesheet" href="./css/binr_y.css">
<canvas id="binr_y" class="binr_y" aria-hidden="true" hidden></canvas>

<script src="./js/binr_y.js"></script>
<script>
  const canvas = document.getElementById('binr_y');
  const stop = Binry.startBinry(canvas, {
    mode: 'sized',
    width: '60%',
    height: '50%',
    cellSize: 17,
    edgeRows: 8,
    scroll: false,
  });

  // Call stop() before removing or reinitializing the canvas.
</script>
```

The example centers the matrix on both axes. With no options, the renderer fills the viewport with whole cells. The returned function stops the renderer, disconnects its observer and listeners, clears the drawing buffers, and restores the canvas's original inline styles and hidden state.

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
| `edgeRows` | `0` | Omit `edgeRows` to skip fade setup, mask calculations and edge animation. Pass one depth for all four sides or set each side separately, for example `edgeRows: { top: 8, right: 4, bottom: 16, left: -1 }`. Omitted sides and sides set to `undefined` stay off until individually enabled. Use `-1` to follow the full grid height for top and bottom or width for left and right as the window resizes. Numeric depths are capped separately on each axis. Overlaps use the nearest selected edge. Zero skips mask generation and animation for that edge. Adjusting all edges leaves zero-depth sides off. |
| `shades` | Black at 24%, 16%, 12%, and 6% opacity | Pass one to eight CSS colors to replace the default palette. Translucent colors are blended onto the opaque background when the tiles are built. |
| `background` | `'#e4e4de'` | Opaque canvas background color. Pass the page's background color to blend the canvas into a themed page. |
| `scroll` | `true` | Allow mouse movement to shift the grid. Set to `false` to disable shifting while keeping random updates active. |

`followPointer` is an alias for `scroll` when `scroll` is omitted.

In sized mode, percentages use the viewport width or height. Each dimension rounds up to a whole cell, capped at the largest whole-cell size that fits. An omitted `x` or `y` centers the rounded rectangle on that axis. Explicit offsets are measured from the left or top and may extend outside the viewport. In fullscreen mode, the rounded grid starts at the top-left and the sized layout settings are ignored. If either viewport dimension is too small for one cell, the matrix stops drawing.

The demo requests 100% width and 90% height with 17 px cells. The demo starts with a 16-cell fade and dissolve along the top and bottom only. At a 1280 × 800 CSS-pixel viewport, the centered canvas measures 1275 × 731 px and starts at x=2.5 px, y=34.5 px.

## Theme and fonts

Load `binr_y.css` and apply `.binr_y` to each canvas for fixed positioning, stacking and pointer handling. JavaScript controls dimensions, coordinates and visibility during startup. The former demo palette is now the default. To retain the previous contrast, set `--binr-y-shades: rgb(0 0 0 / 40%) | rgb(0 0 0 / 30%) | rgb(0 0 0 / 20%) | rgb(0 0 0 / 10%);` on the canvas.

The demo uses the browser's generic `monospace` family for page text, matrix digits, and the debug overlay. You can open it offline with the fonts already available on your system.

To customize an embedded matrix, load your stylesheet after `binr_y.css`. Set `--binr-y-background` to an opaque color and `--binr-y-shades` to one to eight CSS colors separated by `|`. Explicit `background` and `shades` options take precedence. The renderer reads the canvas’s computed `font-family` when building the digit tiles. Set it in `css/binr_y.css` (default `monospace`). The cell size determines the digit size. Use `--binr-y-font-family` for the debug overlay only.

## Debug controls

Press `d` to open the overlay. Press it again to close the overlay and restore the original settings.

| Key | Action while the overlay is open |
| --- | --- |
| `s` | Toggle mouse-driven scrolling. |
| `t` / `b` / `l` / `r` | Toggle the top, bottom, left or right edge independently. |
| `x` | Toggle the fade and dissolve for all selected edges without losing the selection. With no depth set, the effect starts at 16 cells. |
| `e` | Cycle the adjustment target through all enabled edges, top, right, bottom and left. |
| `2` / `8` | Decrease or increase the target depth by one cell. Adjusting an individual edge enables it at a positive depth. Zero turns it off. |
| `f` | Switch between fullscreen and sized mode using the configured rectangle. |
| `m` / `M` | Decrease or increase the character size by 1 CSS pixel, within 12–48 px. |
| `w` / `W` | Decrease or increase the canvas width by one cell in sized mode. |
| `h` / `H` | Decrease or increase the canvas height by one cell in sized mode. |
| Arrow keys | Move the canvas by 1 CSS pixel in sized mode. |
| Shift + arrow | Move the canvas by 10 CSS pixels in sized mode. |

Hold a movement, dimension, edge depth, or character-size key to repeat it. Width and height show CSS layout pixels. A separate bitmap line appears when the backing dimensions differ.

The renderer refreshes counters about once per second while the overlay is open, using the existing animation loop. `FPS` counts updates that draw, `u/s` counts all updates, and `ms/u` measures average synchronous update time. Sampling pauses when the tab is hidden, reduced motion is enabled, or the grid is empty.

## Rendering and lifecycle

- The canvas fades in over 400 ms after its first draw. Resize transitions take 180 ms, preserve overlapping cells, and start from the currently displayed rectangle if interrupted. Transitions skip animation when the Web Animations API is unavailable or reduced motion is enabled.
- The renderer caches digit tiles and packs two cells into each byte. A random update samples about 5% of the grid. Mouse-driven shifts are spaced at least 96 ms apart, and animated edge swaps at least 120 ms apart.
- The main bitmap is capped at 1.5 million pixels. The animation targets 60 updates per second when focused and 30 when visible but unfocused. A hidden tab suspends updates and releases the canvas and atlas bitmaps. Reduced motion keeps the matrix static.

## Project files

| File | Role |
| --- | --- |
| [`index.html`](index.html) | Demo markup and matrix configuration. |
| [`css/base.css`](css/base.css) | Demo layout and page typography. |
| [`css/binr_y.css`](css/binr_y.css) | Canvas layout, matrix font and default colors. |
| [`js/binr_y.js`](js/binr_y.js) | Renderer with interactive layout controls and performance counters. |

