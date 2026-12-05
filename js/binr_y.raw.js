/*!
 * binr_y (raw)
 * Version: 26.1205 (37)
 *
 * Author: Pascal Walers
 * website: https://pascal.walers.net/
 *
 * License: Not specified
 */

const DEFAULT_SHADES = [
	'rgb(0 0 0 / 40%)',
	'rgb(0 0 0 / 30%)',
	'rgb(0 0 0 / 20%)',
	'rgb(0 0 0 / 10%)',
];
const FOCUSED_RATE = 60;
const UNFOCUSED_RATE = 30;
const FOCUSED_PERIOD = 1000 / FOCUSED_RATE;
const UNFOCUSED_PERIOD = 1000 / UNFOCUSED_RATE;
const FRAME_TOLERANCE = 0.5;
const MAX_PIXELS = 1_500_000;
const UPDATE_RATIO = 0.05;
const SCROLL_INTERVAL = 96;
const EDGE_UPDATE_INTERVAL = 120;
const MIN_CELL_SIZE = 12;
const MAX_CELL_SIZE = 48;
const DEFAULT_WIDTH = '640px';
const DEFAULT_HEIGHT = '480px';
const DEFAULT_BACKGROUND = '#e4e4de';
const CANVAS_STYLES = {
	position: 'fixed',
	'z-index': '-1',
	right: 'auto',
	bottom: 'auto',
	visibility: 'hidden',
	'pointer-events': 'none',
};
const CANVAS_STYLE_PROPERTIES = [...Object.keys(CANVAS_STYLES), 'top', 'left', 'width', 'height'];
const stackingParents = new WeakMap();

function isolateParent(parent) {
	if (!parent) return () => {};

	let state = stackingParents.get(parent);
	if (!state) {
		const { style } = parent;
		state = {
			users: 0,
			value: style.getPropertyValue('isolation'),
			priority: style.getPropertyPriority('isolation'),
		};
		// Keep the canvas above the parent's background and below its content.
		style.setProperty('isolation', 'isolate');
		stackingParents.set(parent, state);
	}
	state.users++;

	return () => {
		if (--state.users) return;
		parent.style.setProperty('isolation', state.value, state.priority);
		stackingParents.delete(parent);
	};
}

function parseLayoutLength(value, name, minimum) {
	const valid = typeof value === 'string' && /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|%)$/.test(value);
	const amount = valid ? Number.parseFloat(value) : NaN;
	if (!Number.isFinite(amount) || amount <= minimum) {
		throw new RangeError(`${name} must be a ${minimum === 0 ? 'positive ' : ''}length with a px or % suffix`);
	}

	return amount;
}

function viewportLength(amount, percent, limit) {
	return Math.min(limit, percent ? limit * amount / 100 : amount);
}

function gridLength(requested, limit, cellSize) {
	const requestedCells = Math.ceil(Math.max(0, requested) / cellSize);
	const fittingCells = Math.floor(limit / cellSize);
	return Math.min(requestedCells, fittingCells) * cellSize;
}

// Start an independent renderer and return its cleanup function.
export function startBinry(canvas, {
	mode = 'fullscreen',
	width: displayWidth = DEFAULT_WIDTH,
	height: displayHeight = DEFAULT_HEIGHT,
	x,
	y,
	message = 'This is binr_y by Pascal Walers (https://pascal.walers.net)',
	cellSize = 16,
	edgeRows = 0,
	shades,
	background,
	followPointer = true,
	scroll = followPointer,
} = {}) {
	if (mode !== 'fullscreen' && mode !== 'sized') {
		throw new RangeError('mode must be fullscreen or sized');
	}
	const sized = mode === 'sized';
	const sizedWidth = sized ? parseLayoutLength(displayWidth, 'width', 0) : 0;
	const sizedHeight = sized ? parseLayoutLength(displayHeight, 'height', 0) : 0;
	const widthIsPercent = sized && displayWidth.endsWith('%');
	const heightIsPercent = sized && displayHeight.endsWith('%');
	if (sized && x !== undefined) parseLayoutLength(x, 'x', -Infinity);
	if (sized && y !== undefined) parseLayoutLength(y, 'y', -Infinity);
	let edgeMask;
	let nextEdgeUpdate = 0;

	const theme = getComputedStyle(canvas);
	const fontFamily = theme.getPropertyValue('--binr-y-font-family').trim() || 'monospace';

	// Explicit colors take precedence over the canvas theme and built-in defaults.
	if (shades === undefined || background === undefined) {
		if (shades === undefined) {
			const palette = theme.getPropertyValue('--binr-y-shades').trim();
			shades = palette ? palette.split('|').map(color => color.trim()) : DEFAULT_SHADES;
		}
		if (background === undefined) {
			background = theme.getPropertyValue('--binr-y-background').trim() || DEFAULT_BACKGROUND;
		}
	}

	if (!Array.isArray(shades) || shades.length < 1 || shades.length > 8) {
		throw new RangeError('shades must contain one to eight colors');
	}
	if (!Number.isFinite(cellSize) || cellSize < MIN_CELL_SIZE || cellSize > MAX_CELL_SIZE) {
		throw new RangeError(`cellSize must be between ${MIN_CELL_SIZE} and ${MAX_CELL_SIZE} CSS pixels`);
	}
	if (!Number.isSafeInteger(edgeRows) || edgeRows < 0) {
		throw new RangeError('edgeRows must be a non-negative integer');
	}

	shades = [...shades];

	const context = canvas.getContext('2d', { alpha: false });
	const atlas = document.createElement('canvas');
	const atlasContext = atlas.getContext('2d', { alpha: false });

	if (!context || !atlasContext) {
		canvas.hidden = true;
		return () => {};
	}

	const motion = matchMedia('(prefers-reduced-motion: reduce)');
	const initiallyHidden = canvas.hidden;
	const listeners = new AbortController();
	const { signal } = listeners;

	// Stream the message's UTF-8 bits most significant first.
	const source = new TextEncoder().encode(message || '0');
	const bitCount = source.length * 8;

	// CSS dimensions determine the grid; bitmap dimensions can be smaller.
	let layoutWidth = 0;
	let layoutHeight = 0;
	let bitmapWidth = 0;
	let bitmapHeight = 0;
	let tileWidth = 0;
	let tileHeight = 0;
	let columns = 0;
	let rows = 0;
	let columnEdges;
	let rowEdges;
	let cells = new Uint8Array();
	let cellCount = 0;
	let updatesPerTick = 0;
	let bitIndex = 0;

	let animationFrame;
	let focused = document.hasFocus();
	let nextFrameAt;

	let pointerX;
	let pointerY;
	let originX;
	let originY;
	let nextScrollAt = 0;

	let ready = false;
	let appearAnimation;
	let resizeAnimation;

	function nextCell() {
		const byte = source[bitIndex >>> 3];
		const bit = (byte >>> (7 - (bitIndex & 7))) & 1;

		if (++bitIndex === bitCount) bitIndex = 0;

		return (Math.floor(Math.random() * shades.length) << 1) | bit;
	}

	function buildAtlas() {
		const pixelCellWidth = cellSize * bitmapWidth / layoutWidth;
		const pixelCellHeight = cellSize * bitmapHeight / layoutHeight;
		tileWidth = Math.ceil(pixelCellWidth);
		tileHeight = Math.ceil(pixelCellHeight);
		atlas.width = tileWidth * shades.length * 2;
		atlas.height = tileHeight;

		atlasContext.fillStyle = background;
		atlasContext.fillRect(0, 0, atlas.width, atlas.height);
		atlasContext.font = `${pixelCellHeight}px ${fontFamily}`;
		atlasContext.textAlign = 'center';
		atlasContext.textBaseline = 'top';

		// Rasterize each digit and shade once per resize, with an opaque background.
		for (let shade = 0; shade < shades.length; shade++) {
			atlasContext.fillStyle = shades[shade];
			atlasContext.fillText('0', (shade * 2 + 0.5) * tileWidth, 0, tileWidth);
			atlasContext.fillText('1', (shade * 2 + 1.5) * tileWidth, 0, tileWidth);
		}
	}

	function updateEdgeMask() {
		const count = Math.min(edgeRows, Math.floor(rows / 2));
		if (!count) {
			edgeMask = undefined;
			return;
		}
		if (edgeMask?.count === count && edgeMask.columns === columns && edgeMask.rows === rows) return;

		// Start with a repeatable pattern whose density increases inward.
		const bands = [];
		for (let distance = 0; distance < count; distance++) {
			const coverage = (distance + 0.5) / count;
			const cutoff = coverage * 0x100000000;
			const opacity = 0.65 + 0.35 * coverage;
			for (const edge of [1, 2]) {
				const salt = Math.imul(distance * 2 + edge, 0x85ebca6b);
				// One visibility bit per cell. Opacity is shared across the row.
				const visible = new Uint8Array(Math.ceil(columns / 8));
				for (let column = 0; column < columns; column++) {
					const seed = Math.imul(column + 1, 0x9e3779b1) ^ salt;
					if ((Math.imul(seed ^ (seed >>> 16), 0x7feb352d) >>> 0) < cutoff) {
						visible[column >>> 3] |= 1 << (column & 7);
					}
				}
				const row = edge === 1 ? distance : rows - 1 - distance;
				bands[row] = { visible, opacity };
			}
		}
		edgeMask = { count, columns, rows, bands };
		nextEdgeUpdate = 0;
	}

	function isEdgeCellVisible(visible, column) {
		return (visible[column >>> 3] & (1 << (column & 7))) !== 0;
	}

	function animateEdges() {
		if (!edgeMask || columns < 2) return;

		const now = performance.now();
		if (now < nextEdgeUpdate) return;
		nextEdgeUpdate = now + EDGE_UPDATE_INTERVAL;

		// Swap adjacent visible and hidden cells to keep each row's density constant.
		edgeMask.bands.forEach(({ visible }, row) => {
			const left = Math.floor(Math.random() * (columns - 1));
			const right = left + 1;
			const leftVisible = isEdgeCellVisible(visible, left);
			if (leftVisible === isEdgeCellVisible(visible, right)) return;

			const disappearing = leftVisible ? left : right;
			const appearing = leftVisible ? right : left;
			visible[left >>> 3] ^= 1 << (left & 7);
			visible[right >>> 3] ^= 1 << (right & 7);

			clearCell(disappearing, row);
			drawCell(appearing, row, readCell(row * columns + appearing));
		});
	}

	function clearCell(column, row) {
		const left = columnEdges[column];
		const top = rowEdges[row];
		context.fillRect(left, top, columnEdges[column + 1] - left, rowEdges[row + 1] - top);
	}

	function drawTile(column, row, value) {
		const left = columnEdges[column];
		const top = rowEdges[row];
		const width = columnEdges[column + 1] - left;
		const height = rowEdges[row + 1] - top;

		context.drawImage(
			atlas, value * tileWidth, 0, tileWidth, tileHeight,
			left, top, width, height
		);
	}

	function drawCell(column, row, value, clearTile = false) {
		const band = edgeMask?.bands[row];
		if (band) {
			if (!isEdgeCellVisible(band.visible, column)) return;
			if (clearTile) clearCell(column, row);
			context.globalAlpha = band.opacity;
		}
		drawTile(column, row, value);
		if (band) context.globalAlpha = 1;
	}

	function drawGrid() {
		context.fillStyle = background;
		context.fillRect(0, 0, canvas.width, canvas.height);

		for (let row = 0; row < rows; row++) {
			const band = edgeMask?.bands[row];
			const rowStart = row * columns;
			// A full redraw clears the canvas once and shares opacity across each edge row.
			if (band) context.globalAlpha = band.opacity;
			for (let column = 0; column < columns; column++) {
				if (!band || isEdgeCellVisible(band.visible, column)) {
					drawTile(column, row, readCell(rowStart + column));
				}
			}
			if (band) context.globalAlpha = 1;
		}
	}

	// Each nibble stores a digit in its low bit and a shade in the next three bits.
	function readCell(index, buffer = cells) {
		return (buffer[index >>> 1] >>> ((index & 1) << 2)) & 15;
	}

	function writeCell(index, value) {
		const byte = index >>> 1;
		const shift = (index & 1) << 2;

		cells[byte] = (cells[byte] & ~(15 << shift)) | (value << shift);
	}

	function resize({ width: nextWidth, height: nextHeight }) {
		if (nextWidth === layoutWidth && nextHeight === layoutHeight) return;

		layoutWidth = nextWidth;
		layoutHeight = nextHeight;
		if (!layoutWidth || !layoutHeight) {
			canvas.width = 0;
			canvas.height = 0;
			columns = rows = cellCount = 0;
			cells = new Uint8Array();
			columnEdges = rowEdges = undefined;
			atlas.width = atlas.height = 0;
			syncVisibility();
			return;
		}

		// Cap the backing bitmap resolution on large displays.
		const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (layoutWidth * layoutHeight)));
		bitmapWidth = Math.max(1, Math.floor(layoutWidth * scale));
		bitmapHeight = Math.max(1, Math.floor(layoutHeight * scale));

		const previousCells = cells;
		const previousColumns = columns;
		const previousRows = rows;
		// Layout snaps both axes to whole cells. Account for fractional CSS pixel rounding.
		columns = Math.round(layoutWidth / cellSize);
		rows = Math.round(layoutHeight / cellSize);
		const pixelCellWidth = cellSize * bitmapWidth / layoutWidth;
		const pixelCellHeight = cellSize * bitmapHeight / layoutHeight;

		// Cache shared bitmap boundaries so drawing never rounds each cell separately.
		columnEdges = Uint32Array.from(
			{ length: columns + 1 },
			(_, column) => Math.round(column * pixelCellWidth),
		);
		rowEdges = Uint32Array.from(
			{ length: rows + 1 },
			(_, row) => Math.round(row * pixelCellHeight),
		);

		// Invalidate the tiles so hidden resizes never allocate a drawing bitmap.
		if (atlas.width) atlas.width = atlas.height = 0;

		cellCount = columns * rows;
		updatesPerTick = Math.max(1, Math.floor(cellCount * UPDATE_RATIO));
		cells = new Uint8Array(Math.ceil(cellCount / 2));

		for (let row = 0; row < rows; row++) {
			const rowStart = row * columns;
			const previousRowStart = row * previousColumns;
			for (let column = 0; column < columns; column++) {
				const value = row < previousRows && column < previousColumns
					? readCell(previousRowStart + column, previousCells)
					: nextCell();
				writeCell(rowStart + column, value);
			}
		}

		syncVisibility(true);
	}

	function scrollBinry() {
		if (pointerX === undefined) return false;

		const now = performance.now();
		if (now < nextScrollAt) return false;

		const x = pointerX;
		const y = pointerY;
		pointerX = undefined;
		const dx = x - originX;
		const dy = y - originY;
		const shiftX = Math.abs(dx) >= cellSize ? Math.sign(dx) : 0;
		const shiftY = Math.abs(dy) >= cellSize ? Math.sign(dy) : 0;

		if (!shiftX && !shiftY) return false;

		nextScrollAt = now + SCROLL_INTERVAL;
		if (shiftX) originX = x;
		if (shiftY) originY = y;

		// Walk backwards on moving axes so the source cells are still intact.
		const rowStep = shiftY > 0 ? -1 : 1;
		const columnStep = shiftX > 0 ? -1 : 1;
		const rowStart = shiftY > 0 ? rows - 1 : 0;
		const columnStart = shiftX > 0 ? columns - 1 : 0;

		for (let row = rowStart; row >= 0 && row < rows; row += rowStep) {
			const sourceRow = row - shiftY;
			const targetRowStart = row * columns;
			const sourceRowStart = sourceRow * columns;
			const sourceRowInside = sourceRow >= 0 && sourceRow < rows;

			for (let column = columnStart; column >= 0 && column < columns; column += columnStep) {
				const sourceColumn = column - shiftX;
				const inside = sourceRowInside && sourceColumn >= 0 && sourceColumn < columns;
				const value = inside ? readCell(sourceRowStart + sourceColumn) : nextCell();
				updateCell(targetRowStart + column, column, row, value);
			}
		}

		return true;
	}

	function updateCell(index, column, row, value) {
		const byteIndex = index >>> 1;
		const shift = (index & 1) << 2;
		const packed = cells[byteIndex];
		if (((packed >>> shift) & 15) === value) return;

		cells[byteIndex] = (packed & ~(15 << shift)) | (value << shift);
		drawCell(column, row, value, true);
	}

	function updateGrid() {
		animateEdges();
		if (scroll && scrollBinry()) return;

		// Update a small sample instead of repainting the entire background.
		for (let count = 0; count < updatesPerTick; count++) {
			const index = Math.floor(Math.random() * cellCount);
			updateCell(index, index % columns, Math.floor(index / columns), nextCell());
		}
	}

	function resetPointer() {
		pointerX = undefined;
		originX = undefined;
		originY = undefined;
	}

	function canAnimate() {
		return !document.hidden && !motion.matches && cellCount > 0;
	}

	function stopAnimation() {
		if (animationFrame !== undefined) cancelAnimationFrame(animationFrame);
		animationFrame = nextFrameAt = undefined;
		resetPointer();
	}

	function syncAnimation() {
		if (!canAnimate()) {
			stopAnimation();
		} else if (animationFrame === undefined) {
			animationFrame = requestAnimationFrame(renderFrame);
		}
	}

	function renderFrame(now) {
		animationFrame = undefined;
		if (!canAnimate()) {
			stopAnimation();
			return;
		}

		nextFrameAt ??= now;
		const frameTime = now + FRAME_TOLERANCE;
		if (frameTime >= nextFrameAt) {
			const period = focused ? FOCUSED_PERIOD : UNFOCUSED_PERIOD;
			// Keep the cadence anchored and skip missed frames without catching up.
			nextFrameAt += (Math.floor((frameTime - nextFrameAt) / period) + 1) * period;
			updateGrid();
		}

		animationFrame = requestAnimationFrame(renderFrame);
	}

	function syncVisibility(redraw = false) {
		updateEdgeMask();

		// Free both drawing surfaces while hidden. Keep the grid and edge mask.
		if (document.hidden) {
			appearAnimation?.cancel();
			resizeAnimation?.cancel();
			if (canvas.width || canvas.height) canvas.width = canvas.height = 0;
			if (atlas.width || atlas.height) atlas.width = atlas.height = 0;
		} else if (cellCount && (redraw || !canvas.width)) {
			if (!atlas.width) buildAtlas();
			if (canvas.width !== bitmapWidth) canvas.width = bitmapWidth;
			if (canvas.height !== bitmapHeight) canvas.height = bitmapHeight;
			drawGrid();

			if (!ready) {
				ready = true;
				canvas.style.setProperty('visibility', 'visible');
				canvas.classList.add('is-ready');
				if (!motion.matches) {
					appearAnimation = canvas.animate?.([{ opacity: 0 }, { opacity: 1 }], {
						duration: 400,
						easing: 'ease-out',
					});
				}
			}
		}

		syncAnimation();
	}

	function trackPointer({ pointerType, clientX, clientY }) {
		if (pointerType !== 'mouse' || animationFrame === undefined) return;

		pointerX = clientX;
		pointerY = clientY;
		originX ??= clientX;
		originY ??= clientY;
	}

	const observer = new ResizeObserver(([entry]) => resize(entry.contentRect));
	const previousLayout = CANVAS_STYLE_PROPERTIES.map(property => [
		property,
		canvas.style.getPropertyValue(property),
		canvas.style.getPropertyPriority(property),
	]);
	const restoreParent = isolateParent(canvas.parentElement);

	function applyPosition(width, height) {
		canvas.style.setProperty('top', sized ? y ?? `calc((100% - ${height}) / 2)` : '0px');
		canvas.style.setProperty('left', sized ? x ?? `calc((100% - ${width}) / 2)` : '0px');
	}

	function applyLayout() {
		const { clientWidth, clientHeight } = document.documentElement;
		const requestedWidth = sized ? viewportLength(sizedWidth, widthIsPercent, clientWidth) : clientWidth;
		const requestedHeight = sized ? viewportLength(sizedHeight, heightIsPercent, clientHeight) : clientHeight;
		const width = `${gridLength(requestedWidth, clientWidth, cellSize)}px`;
		const height = `${gridLength(requestedHeight, clientHeight, cellSize)}px`;
		const sizeChanged = canvas.style.getPropertyValue('width') !== width
			|| canvas.style.getPropertyValue('height') !== height;
		const before = sizeChanged && ready && !document.hidden && !motion.matches && canvas.animate
			? canvas.getBoundingClientRect()
			: null;

		applyPosition(width, height);
		if (!sizeChanged) return;

		resizeAnimation?.cancel();
		canvas.style.setProperty('width', width);
		canvas.style.setProperty('height', height);

		if (!before?.width || !before.height) return;
		const after = canvas.getBoundingClientRect();
		if (!after.width || !after.height) return;

		// Animate the painted canvas without changing the layout dimensions on each frame.
		const x = before.left - after.left;
		const y = before.top - after.top;
		resizeAnimation = canvas.animate([
			{ transformOrigin: 'top left', transform: `translate(${x}px, ${y}px) scale(${before.width / after.width}, ${before.height / after.height})` },
			{ transformOrigin: 'top left', transform: 'none' },
		], { duration: 180, easing: 'ease-out' });
	}

	// Attach instance listeners and reveal the canvas through its first draw.
	document.addEventListener('visibilitychange', () => {
		focused = document.hasFocus();
		syncVisibility();
	}, { signal });
	motion.addEventListener('change', () => {
		if (motion.matches) {
			appearAnimation?.cancel();
			resizeAnimation?.cancel();
		}
		syncAnimation();
	}, { signal });
	const syncFocus = () => {
		const hasFocus = document.hasFocus();
		if (focused === hasFocus) return;
		focused = hasFocus;
		nextFrameAt = undefined;
		syncAnimation();
	};
	window.addEventListener('focus', syncFocus, { signal });
	window.addEventListener('blur', syncFocus, { signal });
	window.addEventListener('resize', applyLayout, { signal });
	if (scroll) {
		window.addEventListener('pointermove', trackPointer, { passive: true, signal });
		document.documentElement.addEventListener('pointerleave', resetPointer, { signal });
	}

	for (const [property, value] of Object.entries(CANVAS_STYLES)) {
		canvas.style.setProperty(property, value);
	}

	applyLayout();
	canvas.hidden = false;
	observer.observe(canvas);

	return () => {
		if (signal.aborted) return;

		listeners.abort();
		observer.disconnect();
		stopAnimation();
		appearAnimation?.cancel();
		resizeAnimation?.cancel();
		canvas.hidden = initiallyHidden;
		canvas.classList.remove('is-ready');
		canvas.width = canvas.height = atlas.width = atlas.height = 0;
		for (const [property, value, priority] of previousLayout) {
			canvas.style.setProperty(property, value, priority);
		}
		restoreParent();
	};
}
