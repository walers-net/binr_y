# binr_y

binr_y is a browser script that turns a text message into an animated binary matrix on a 2D canvas. It cycles through the message's UTF-8 bytes from the most significant bit to the least significant bit. The animation refreshes cells at random and can shift the grid in response to mouse movement.

![Red binr_y title over an animated grid of binary digits fading at the top and bottom](docs/demo.gif)

## Preview and embed

Open [index.html](index.html) directly in a browser or serve it over HTTP(S). Press `d` to try the [debug controls](#debug-controls). Closing the overlay resets your changes, so copy any settings you want to keep into the startup options.

To embed the demo, copy [`css/binr_y.css`](css/binr_y.css) and [`js/binr_y.js`](js/binr_y.js) into your project. Load the stylesheet in the document head. Place the decorative canvas inside the element whose content should appear in front of it, then load the script after the canvas.

```html
<link rel="stylesheet" href="./css/binr_y.css">
<canvas id="binr_y" class="binr_y" aria-hidden="true" hidden></canvas>

<script src="./js/binr_y.js"></script>
<script>
  const canvas = document.getElementById('binr_y');
  const stop = Binry.startBinry(canvas, {
    mode: 'sized',
    width: '100%',
    height: '90%',
    message: 'binr_y by Pascal Walers',
    cellSize: 17,
    edgeRows: { top: 16, bottom: 16 },
  });

  // Call stop() before removing or reinitializing the canvas.
</script>
```

The example centers the matrix and fades only the top and bottom edges. The `id` lets the example find the canvas. You can use any unique ID or pass a canvas reference directly. Keep `class="binr_y"` on each canvas so the stylesheet applies.

With no options, the renderer fills the viewport with whole cells. The returned function stops the renderer, disconnects its observer and listeners, clears the drawing buffers, and restores the canvas's original inline styles and hidden state.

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

At a 1280 × 800 CSS-pixel viewport, the example above produces a 1275 × 731 px canvas starting at x=2.5 px, y=34.5 px.

## Canvas styling and layout

### Properties controlled by CSS

The renderer leaves these properties to [`css/binr_y.css`](css/binr_y.css). Override them in a stylesheet loaded afterward. The `.binr_y` class applies to every matrix. Use an ID such as `#binr_y` to target one canvas.

| Property | Default | Effect |
| --- | --- | --- |
| `position` | `fixed` | Anchors the canvas to the viewport, which the renderer uses for layout calculations. |
| `z-index` | `-1` | Places the canvas behind the parent’s content. JavaScript isolates the parent’s stacking context while the renderer runs. |
| `right`, `bottom` | `auto` | Leaves placement to the top and left coordinates calculated by the renderer. |
| `display` | `block` | Removes the inline baseline gap. The `.binr_y[hidden]` rule switches it to `none` while the HTML `hidden` attribute is present. |
| `pointer-events` | `none` | Lets clicks and taps reach the page beneath the canvas. |

### Properties controlled by JavaScript

| Property or behavior | How to control it |
| --- | --- |
| Inline `width`, `height`, `left` and `top` | Use the [layout options](#options-and-layout) or debug controls. The renderer recalculates the rectangle on resize. |
| `hidden` attribute and inline `visibility` | Startup removes `hidden` for measurement and keeps the canvas invisible until the first draw. Calling `stop()` restores the original state. |
| Bitmap resolution and digit size | The renderer sets the canvas pixel dimensions. Use `cellSize` to change the grid and digit size. |
| Fade-in and resize transitions | The renderer animates these changes when supported and respects reduced motion. |

## Theme and fonts

JavaScript reads the following CSS values to draw the matrix and style the debug overlay. Standard CSS `color` and `background-color` do not recolor the pixels drawn inside the canvas.

Load your overrides after `binr_y.css` and before starting the renderer. For example, this restores the darker palette used before build 44.

```css
.binr_y {
  --binr-y-shades: rgb(0 0 0 / 40%) | rgb(0 0 0 / 30%) | rgb(0 0 0 / 20%) | rgb(0 0 0 / 10%);
}
```

| CSS property | What it controls |
| --- | --- |
| `--binr-y-background` | Opaque canvas color. Match the page background to blend the edges into the page. |
| `--binr-y-shades` | One to eight digit colors separated by `\|`. |
| `font-family` | Matrix digits. Defaults to `monospace`. The `cellSize` option sets the digit size. |
| `--binr-y-font-family` | Debug overlay only. Defaults to `monospace`. |

Explicit `background` and `shades` options override the CSS colors. Restart the renderer to pick up new color values.

### Upgrading to build 44

- Load the updated stylesheet alongside the script. Fixed positioning, stacking and pointer handling moved from JavaScript to `.binr_y`.
- Remove `data-demo` from the canvas. The lighter demo palette is now the default. If your page uses a different background, set `--binr-y-background` explicitly.
- For older module or classic bundle integrations, use the single script and `Binry.startBinry` call shown above. The script includes the debug controls.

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

