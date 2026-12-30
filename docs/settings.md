# binr_y settings

[Quick start and full canvas example](../README.md#options-and-layout) · [CSS layout](../README.md#canvas-styling-and-layout) · [Debug shortcuts](../README.md#debug-controls)

Except for the debug motion and pause options, these settings apply to both [production](../js/binr_y.js) and [debug](../js/binr_y.dbg.js) scripts from build 56 onward. See [browser compatibility](../README.md#browser-compatibility). Load one script with `defer`. The script reads each marked canvas once when it runs. The presence of `data-binry` enables automatic startup, even if its value is `"false"`. Remove the attribute for manual startup.

## All settings

Defaults apply when a setting is missing or invalid. The demo overrides several defaults. Each canvas has its own settings.

| Canvas attribute | JavaScript option | Accepted values | Default |
| --- | --- | --- | --- |
| `data-mode` | `mode` | `fullscreen` or `sized` | `fullscreen` |
| `data-width` | `width` | Positive length in `px` or `%` of viewport width | `640px` in sized mode |
| `data-height` | `height` | Positive length in `px` or `%` of viewport height | `480px` in sized mode |
| `data-x` | `x` | `auto` or signed length from the left in `px` or `%` | Center horizontally |
| `data-y` | `y` | `auto` or signed length from the top in `px` or `%` | Center vertically |
| `data-random-string` | `message` | Plain text, including Unicode | Random 16-bit seed per startup |
| `data-cell-size` | `cellSize` | Finite number from 12 to 48 inclusive, in CSS pixels | `16` |
| `data-edge-rows` | `edgeRows` | `-1`, `0`, a positive safe integer or a per-side object | `0` on all sides |
| `data-background` | `background` | Canvas-compatible CSS color. Choose an opaque color matching the page. | CSS theme, then `#e4e4de` |
| `data-shades` | `shades` | Array of 1–8 CSS color strings | CSS theme, then black at 24%, 16%, 12% and 6% opacity |
| `data-scroll` | `scroll` | Boolean `true` or `false` | `true` |
| `data-pause-button` | `pauseButton` | Button ID, debug build 58 or later | No button |
| `data-reduced-motion` | `animateWithReducedMotion` | Boolean, debug build 57 or later | `false` |

### Attribute syntax and fallbacks

Use plain text for mode, lengths, message and background. The script parses `data-cell-size`, `data-edge-rows`, `data-shades`, `data-scroll` and `data-reduced-motion` as JSON. Use lowercase booleans, numbers without units, double quotes around JSON keys and strings, and single quotes around static HTML attributes that contain JSON double quotes.

- `data-cell-size="17"` selects 17 px cells. `data-cell-size="17px"` falls back to 16.
- `data-scroll="false"` disables mouse shifts. An empty attribute or `"off"` falls back to true.
- Malformed JSON resets only that setting. Valid settings on the same canvas still apply.

## Escaping dynamic canvas attributes

When a server template builds the canvas, keep the attribute names fixed and quote every value. Use the template’s HTML attribute encoder once, at the point where it writes each value. If your template already escapes quoted attributes, pass it the unescaped text or serialized JSON.

- For `data-random-string`, escape the original text directly.
- For `data-shades` and other JSON settings, serialize the value first, then escape the entire JSON string for the surrounding HTML attribute. JSON serialization alone leaves characters that can end the attribute. A backslash before a quote has no special meaning to the HTML parser.

This PHP example uses both quote styles. Replace the sample values with your application’s settings.

```php
<?php
$seed = 'Ada\'s "A & B" <demo>';
$shades = ['#112233', 'rgba(0, 0, 0, 0.25)'];
$palette = json_encode($shades, JSON_THROW_ON_ERROR);
?>
<canvas class="binr_y" data-binry aria-hidden="true" hidden
	data-random-string="<?= htmlspecialchars($seed, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') ?>"
	data-shades='<?= htmlspecialchars($palette, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8') ?>'></canvas>
```

The browser decodes HTML character references before the renderer reads the attributes. The seed arrives as `Ada's "A & B" <demo>` and the palette parses as two colors. See [OWASP’s guidance on HTML attribute encoding](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html#output-encoding-for-html-attribute-contexts) and [PHP’s htmlspecialchars reference](https://www.php.net/manual/en/function.htmlspecialchars.php).

If the values already exist in JavaScript, omit `data-binry` and use the [manual API](#manual-start-and-cleanup). Pass native values directly, for example `Binry.startBinry(canvas, { message: seed, shades })`. This avoids building an HTML string.

## Input limits

Both scripts check JavaScript string length in UTF-16 code units. The limits are inclusive. For example, `A` counts as one unit and `🌙` counts as two. Attribute values are measured after HTML decoding, including JSON whitespace and punctuation.

| Input | Maximum | Result when exceeded |
| --- | ---: | --- |
| `data-random-string` or manual `message` | 4,096 | Generate a random 16-bit seed before either UTF-8 encoder runs. |
| `data-cell-size` | 32 | Use 16 CSS pixels. |
| `data-scroll` | 32 | Enable mouse scrolling. |
| `data-reduced-motion` | 32 | Respect reduced motion. |
| `data-edge-rows` | 256 | Disable all fades. |
| `data-shades` | 2,048 | Use the CSS palette, then built-in shades. |

The renderer skips JSON parsing for each oversized attribute and keeps the remaining settings. Manual options already contain native values, so only the seed length limit applies to them. These checks bound renderer work after the browser has read the HTML.

## Size and position

`fullscreen` starts at the top left and ignores width, height, x and y. `sized` rounds each requested dimension up to a whole cell and caps it at the largest grid that fits the viewport. Drawing stops when either viewport dimension cannot fit one cell.

Lengths accept decimals such as `62.5%`. Include the unit even for zero. Use `0px` to align an axis to the origin and `auto` to center it. In JavaScript, omit the corresponding option to center it. Negative offsets are allowed and can move the canvas partly offscreen. A percentage offset positions the upper-left corner of the canvas.

```html
<canvas class="binr_y" data-binry aria-hidden="true" hidden
	data-mode="sized" data-width="75%" data-height="320px"
	data-x="auto" data-y="24px"></canvas>
```

## Pause control

Set `data-pause-button="matrix-pause"` on the canvas or pass `pauseButton: 'matrix-pause'` at startup. Provide a dedicated plain-text button whose `aria-controls` matches the canvas ID.

```html
<button id="matrix-pause" type="button" aria-controls="binr_y" hidden>Pause matrix</button>
```

Debug build 58 reveals the button when the renderer starts. A missing or mismatched button leaves the canvas running without a control. Production build 56 ignores this setting. Pause stops random updates, edge swaps and scrolling until the visitor resumes. Visibility and motion preference changes preserve this choice, even with the reduced-motion override. Cleanup restores the original button state.

## Text input and motion

`data-random-string="Hello"` seeds the digit generator with the UTF-8 bytes of `Hello`. Missing, empty or oversized text generates a random 16-bit seed once per startup. The initial grid, new cells exposed by scrolling and random updates all draw from one continuous sequence. The generator keeps going across row boundaries, so short inputs do not tile the grid. Natural runs of identical digits can still occur.

The same seed gives the same initial digits at the same grid size. Shades and update positions vary independently. The manual option remains `message` and uses the same fallback for missing, empty or non-string values.

When upgrading from production build 51, replace `data-message` with `data-random-string`. The manual option is still `message`. The matrix no longer repeats the literal input bits.

Cell size controls digit size, grid spacing and the mouse movement threshold. Setting `scroll` to false keeps random updates and edge animation active. System reduced motion keeps the matrix static by default. Hidden tabs suspend updates.

In debug build 57 or later, use `data-reduced-motion="true"` or start an unmarked canvas manually after the visitor explicitly chooses motion.

```js
const stop = Binry.startBinry(canvas, { animateWithReducedMotion: true });
```

Only boolean `true` enables the override. Missing, invalid and false values follow the system preference at startup and whenever it changes. The override applies only to that canvas’s grid updates. Entrance and resize transitions still respect reduced motion. Production build 56 ignores the option.

Motion can cause discomfort for people who request reduced motion. Keep the default unless the visitor opts in, and provide a way to stop the animation. Call `stop()` to dispose of the renderer before restarting it with different settings.

## Edge fades

One number sets all four sides. An object sets `top`, `right`, `bottom` and `left` independently.

| Value | Result |
| --- | --- |
| `0` | Disable that edge. With all edges disabled, the renderer skips the mask and edge animation. |
| Positive integer | Fade over that many rows for top and bottom, or columns for left and right. Depth is capped at the grid size. |
| `-1` | Use the full height or width and follow the grid on resize. |

Omitted and invalid sides use zero. Unknown keys are ignored. The nearest enabled edge controls overlaps. Use numeric `-1` for full depth. The string `"full"` is invalid.

```html
<canvas class="binr_y" data-binry aria-hidden="true" hidden
	data-edge-rows='{"top":8,"right":0,"bottom":16,"left":-1}'></canvas>
```

## Colors and fonts

The renderer checks explicit attributes or manual options first, then the canvas CSS theme, then built-in colors. A palette with zero or more than eight entries falls back as a whole. A rejected color within a valid-length palette uses the corresponding fallback entry, wrapping around a shorter palette. Translucent shades blend into the background.

```html
<canvas class="binr_y" data-binry aria-hidden="true" hidden
	data-background="#101820"
	data-shades='["#ffffff66","#ffffff33","#ffffff1a"]'></canvas>
```

To share colors across canvases, omit both color attributes and load your overrides after [binr_y.css](../css/binr_y.css). CSS uses a vertical bar between shades.

```css
.binr_y {
	--binr-y-background: #101820;
	--binr-y-shades: #ffffff66 | #ffffff33 | #ffffff1a;
	font-family: monospace;
	--binr-y-font-family: monospace;
}
```

`font-family` controls the digits. `--binr-y-font-family` controls only the debug overlay. Both default to monospace. Restart the renderer to apply new startup colors.

## Manual start and cleanup

Omit `data-binry` and pass native JavaScript values to `Binry.startBinry`. Manual calls read the supplied options and CSS. They do not merge in canvas data attributes. With a deferred script in the head, wait for `DOMContentLoaded` before calling the API from an inline script.

```html
<canvas id="matrix" class="binr_y" aria-hidden="true" hidden></canvas>
<script>
	document.addEventListener('DOMContentLoaded', () => {
		const canvas = document.getElementById('matrix');
		const stop = Binry.startBinry(canvas, {
			mode: 'sized',
			width: '75%',
			height: '320px',
			y: '24px',
			message: 'Hello',
			cellSize: 18,
			edgeRows: { top: 8, bottom: 8 },
			scroll: false,
		});

		// Call stop() before removing or restarting this canvas.
	});
</script>
```

Omitting the options object or passing `null` uses defaults. The legacy JavaScript option `followPointer` supplies a boolean fallback only when `scroll` is missing or invalid. Use `scroll` for new integrations.

The returned `stop()` function disconnects listeners and the resize observer, cancels animation, clears drawing buffers and restores the original inline layout and hidden state. Automatic startup does not expose a stop handle. Choose manual startup for canvases that will be replaced or reconfigured.
