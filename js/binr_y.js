/**
 * @file binr_y — Real-time Canvas 2D animation of a binary matrix encoded from UTF-8 text.
 *
 * @author Pascal Walers
 * @see https://pascal.walers.net
 * @version v26.1218 (43)
 */

const Binry = (() => {
'use strict';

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
const STRIP_ROWS = 4;
const EDGE_NAMES = ['top', 'right', 'bottom', 'left'];
const ALL_EDGES = new Set(EDGE_NAMES);
const NO_FADE = Object.freeze({ top: 0, right: 0, bottom: 0, left: 0 });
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

function layoutLength(value, name, minimum, fallback) {
	const valid = typeof value === 'string' && /^-?(?:\d+(?:\.\d+)?|\.\d+)(?:px|%)$/.test(value);
	const amount = valid ? Number.parseFloat(value) : NaN;
	if (!Number.isFinite(amount) || amount <= minimum) {
		if (fallback !== undefined) return fallback;
		throw new RangeError(`${name} must be a ${minimum === 0 ? 'positive ' : ''}length with a px or % suffix`);
	}

	return value;
}

function moveLength(length, offset) {
	return offset ? `calc(${length} ${offset < 0 ? '-' : '+'} ${Math.abs(offset)}px)` : length;
}

function viewportLength(length, limit) {
	const value = Number.parseFloat(length);
	return Math.min(limit, length.endsWith('%') ? limit * value / 100 : value);
}

function gridLength(requested, limit, cellSize) {
	const requestedCells = Math.ceil(Math.max(0, requested) / cellSize);
	const fittingCells = Math.floor(limit / cellSize);
	return Math.min(requestedCells, fittingCells) * cellSize;
}

function resizeOffset(length, offset, limit, step, cellSize) {
	const base = viewportLength(length, limit);
	const current = gridLength(base + offset, limit, cellSize);
	const next = gridLength(current + step, limit, cellSize);
	return next === current ? offset : next - base;
}

function parseEdgeDepths(edgeRows) {
	const perEdge = edgeRows !== null && typeof edgeRows === 'object' && !Array.isArray(edgeRows);
	if (perEdge && Object.keys(edgeRows).some(name => !EDGE_NAMES.includes(name))) {
		throw new RangeError('Unknown edge in edgeRows');
	}
	const values = {};
	for (const name of EDGE_NAMES) {
		if (perEdge && (!Object.hasOwn(edgeRows, name) || edgeRows[name] === undefined)) {
			values[name] = 0;
			continue;
		}
		const value = perEdge ? edgeRows[name] : edgeRows;
		if (!Number.isSafeInteger(value) || value < -1) {
			throw new RangeError('Edge depths must be -1 or non-negative integers');
		}
		values[name] = value === -1 ? Infinity : value;
	}
	return EDGE_NAMES.some(name => values[name]) ? values : NO_FADE;
}

// Start an independent renderer and return its cleanup function.
function startBinry(canvas, {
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

	const initialSized = mode === 'sized';
	const initialScroll = scroll;
	const initialCellSize = cellSize;
	let sized = initialSized;
	const initialDepths = edgeRows === 0 ? NO_FADE : parseEdgeDepths(edgeRows);
	let depths = initialDepths;
	let muted = false;
	let editEdge = 'all';
	// Keep the debug selection separate so toggling a side preserves its depth.
	const initialEdges = typeof edgeRows === 'object'
		? new Set(EDGE_NAMES.filter(name => initialDepths[name] > 0))
		: ALL_EDGES;
	let enabledEdges = initialEdges;
	let edgeMask;
	let nextEdgeUpdate = 0;
	// Keep valid options for the debug layout switch. Fullscreen can use defaults for invalid options.
	const sizedWidth = layoutLength(displayWidth, 'width', 0, initialSized ? undefined : DEFAULT_WIDTH);
	const sizedHeight = layoutLength(displayHeight, 'height', 0, initialSized ? undefined : DEFAULT_HEIGHT);
	const sizedLeft = x === undefined ? null : layoutLength(x, 'x', -Infinity, initialSized ? undefined : null);
	const sizedTop = y === undefined ? null : layoutLength(y, 'y', -Infinity, initialSized ? undefined : null);
	let offsetX = 0;
	let offsetY = 0;
	let widthOffset = 0;
	let heightOffset = 0;

	const theme = getComputedStyle(canvas);
	const fontFamily = theme.getPropertyValue('--binr-y-font-family').trim() || 'monospace';

	// Explicit colors take precedence over the canvas theme and built-in defaults.
	if (shades === undefined) {
		const palette = theme.getPropertyValue('--binr-y-shades').trim();
		shades = palette ? palette.split('|').map(color => color.trim()) : DEFAULT_SHADES;
	}
	if (background === undefined) {
		background = theme.getPropertyValue('--binr-y-background').trim() || DEFAULT_BACKGROUND;
	}

	if (!Array.isArray(shades) || shades.length < 1 || shades.length > 8) {
		throw new RangeError('shades must contain one to eight colors');
	}
	if (!Number.isFinite(cellSize) || cellSize < MIN_CELL_SIZE || cellSize > MAX_CELL_SIZE) {
		throw new RangeError(`cellSize must be between ${MIN_CELL_SIZE} and ${MAX_CELL_SIZE} CSS pixels`);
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
	let pixelCellHeight = 0;
	let tileWidth = 0;
	let tileHeight = 0;
	let columns = 0;
	let rows = 0;
	let columnEdges;
	let rowEdges;
	let cells = new Uint8Array();
	let origin = 0;
	let strip;
	let cellCount = 0;
	let updatesPerTick = 0;
	let bitIndex = 0;

	let animationFrame;
	let focused = document.hasFocus();
	let nextFrameAt;
	let rebuildFrame;

	let pointerX;
	let pointerY;
	let originX;
	let originY;
	let nextScrollAt = 0;

	let debug;
	let awaitingFirstTile = false;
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
		atlas.width = tileWidth * shades.length * 2;
		atlas.height = tileHeight;

		atlasContext.fillStyle = background;
		atlasContext.fillRect(0, 0, atlas.width, atlas.height);
		atlasContext.font = `${pixelCellHeight}px ${theme.fontFamily}`;
		atlasContext.textAlign = 'center';
		atlasContext.textBaseline = 'top';

		// Rasterize each digit and shade once per resize, with an opaque background.
		for (let shade = 0; shade < shades.length; shade++) {
			atlasContext.fillStyle = shades[shade];
			atlasContext.fillText('0', (shade * 2 + 0.5) * tileWidth, 0, tileWidth);
			atlasContext.fillText('1', (shade * 2 + 1.5) * tileWidth, 0, tileWidth);
		}
	}

	function edgeLimit(name) {
		return name === 'top' || name === 'bottom' ? rows : columns;
	}

	function visibleDepths() {
		if (depths === NO_FADE || muted) return NO_FADE;
		const values = {};
		for (const name of EDGE_NAMES) {
			values[name] = depths[name] && enabledEdges.has(name) ? Math.min(depths[name], edgeLimit(name)) : 0;
		}
		return values;
	}

	function updateEdgeMask() {
		const depth = visibleDepths();
		debug?.setEdges(depth, editEdge);
		if (!EDGE_NAMES.some(name => depth[name])) {
			edgeMask = undefined;
			return;
		}
		if (edgeMask?.columns === columns && edgeMask.rows === rows
			&& EDGE_NAMES.every(name => edgeMask.depth[name] === depth[name])) return;

		// Start with a repeatable pattern whose density increases inward.
		const horizontal = depth.top || depth.bottom ? [] : null;
		const vertical = depth.left || depth.right ? [] : null;
		const swaps = [];
		function addBand(bands, index, length, distance, id, depth) {
			// Bands are built from both ends inward, so the nearest edge wins.
			if (bands[index]) return;
			const coverage = (distance + 0.5) / depth;
			const cutoff = coverage * 0x100000000;
			const salt = Math.imul(id, 0x85ebca6b);
			const visible = new Uint8Array(Math.ceil(length / 8));
			for (let i = 0; i < length; i++) {
				const seed = Math.imul(i + 1, 0x9e3779b1) ^ salt;
				if ((Math.imul(seed ^ (seed >>> 16), 0x7feb352d) >>> 0) < cutoff) {
					visible[i >>> 3] |= 1 << (i & 7);
				}
			}
			bands[index] = { visible, distance, opacity: 0.65 + 0.35 * coverage };
		}

		for (let d = 0; d < Math.max(depth.top, depth.bottom); d++) {
			if (d < depth.top) addBand(horizontal, d, columns, d, 2 * d + 1, depth.top);
			if (d < depth.bottom) addBand(horizontal, rows - 1 - d, columns, d, 2 * d + 2, depth.bottom);
		}
		for (let d = 0; d < Math.max(depth.left, depth.right); d++) {
			if (d < depth.left) addBand(vertical, d, rows, d, -2 * d - 1, depth.left);
			if (d < depth.right) addBand(vertical, columns - 1 - d, rows, d, -2 * d - 2, depth.right);
		}
		// Cache only swappable spans. Horizontal bands own ties at corners.
		function addSwap({ visible, distance }, index, side) {
			const inset = distance + (side ? 1 : 0);
			const start = Math.min(inset, side ? depth.top : depth.left);
			const end = Math.min(inset, side ? depth.bottom : depth.right);
			const length = (side ? rows : columns) - start - end;
			if (length >= 2) swaps.push({ visible, index, side, start, length });
		}
		horizontal?.forEach((band, row) => addSwap(band, row, false));
		vertical?.forEach((band, column) => addSwap(band, column, true));
		edgeMask = { depth, columns, rows, horizontal, vertical, swaps };
		nextEdgeUpdate = 0;
	}

	function isEdgeCellVisible(visible, i) {
		return (visible[i >>> 3] & (1 << (i & 7))) !== 0;
	}

	function animateEdges() {
		const now = performance.now();
		if (now < nextEdgeUpdate) return;
		nextEdgeUpdate = now + EDGE_UPDATE_INTERVAL;

		for (const { visible, index, side, start, length } of edgeMask.swaps) {
			const first = start + Math.floor(Math.random() * (length - 1));
			if (isEdgeCellVisible(visible, first) === isEdgeCellVisible(visible, first + 1)) continue;

			for (let i = first; i <= first + 1; i++) {
				visible[i >>> 3] ^= 1 << (i & 7);
				const column = side ? index : i;
				const row = side ? i : index;
				if (!drawCell(column, row, readCell(row * columns + column))) clearCell(column, row);
			}
		}
	}

	function clearCell(column, row) {
		const left = columnEdges[column];
		const top = rowEdges[row];
		context.fillRect(left, top, columnEdges[column + 1] - left, rowEdges[row + 1] - top);
	}

	function drawTile(column, row, value) {
		// Only the first tile drawn in a sampled update changes the FPS count.
		if (awaitingFirstTile) awaitingFirstTile = false;
		const left = columnEdges[column];
		const top = rowEdges[row];
		const width = columnEdges[column + 1] - left;
		const height = rowEdges[row + 1] - top;

		context.drawImage(
			atlas, value * tileWidth, 0, tileWidth, tileHeight,
			left, top, width, height
		);
	}

	function drawCell(column, row, value, cleared = false) {
		const horizontal = edgeMask?.horizontal?.[row];
		const vertical = edgeMask?.vertical?.[column];
		const side = vertical && (!horizontal || vertical.distance < horizontal.distance);
		const band = side ? vertical : horizontal;
		if (band) {
			if (!isEdgeCellVisible(band.visible, side ? row : column)) return false;
			if (!cleared) clearCell(column, row);
			context.globalAlpha = band.opacity;
		}
		drawTile(column, row, value);
		if (band) context.globalAlpha = 1;
		return true;
	}

	function drawGrid() {
		context.fillStyle = background;
		context.fillRect(0, 0, canvas.width, canvas.height);

		for (let row = 0; row < rows; row++) {
			const rowStart = row * columns;
			for (let column = 0; column < columns; column++) {
				const value = readCell(rowStart + column);
				if (edgeMask) drawCell(column, row, value, true);
				else drawTile(column, row, value);
			}
		}
	}

	// Each nibble stores a digit in its low bit and a shade in the next three bits.
	// One circular offset suffices: every wrapped boundary cell is replaced.
	function physicalIndex(index) {
		const slot = index + origin;
		return slot < cellCount ? slot : slot - cellCount;
	}

	function unpack(buffer, index) {
		return (buffer[index >>> 1] >>> ((index & 1) << 2)) & 15;
	}

	function readCell(index) {
		return unpack(cells, physicalIndex(index));
	}

	function writeCell(index, value) {
		index = physicalIndex(index);
		const byte = index >>> 1;
		const shift = (index & 1) << 2;

		cells[byte] = (cells[byte] & ~(15 << shift)) | (value << shift);
	}

	function resize({ width: nextWidth, height: nextHeight }) {
		if (nextWidth === layoutWidth && nextHeight === layoutHeight) return;

		layoutWidth = nextWidth;
		layoutHeight = nextHeight;
		cancelGridRebuild();
		rebuildGrid(true);
	}

	function rebuildGrid(preserveCells = false) {
		strip = undefined;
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

		const previousOrigin = origin;
		const previousCount = cellCount;
		origin = 0;
		const previousCells = cells;
		const previousColumns = columns;
		const previousRows = preserveCells ? rows : 0;
		// Layout snaps both axes to whole cells. Account for fractional CSS pixel rounding.
		columns = Math.round(layoutWidth / cellSize);
		rows = Math.round(layoutHeight / cellSize);
		const pixelCellWidth = cellSize * bitmapWidth / layoutWidth;
		pixelCellHeight = cellSize * bitmapHeight / layoutHeight;
		tileWidth = Math.ceil(pixelCellWidth);
		tileHeight = Math.ceil(pixelCellHeight);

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
					? unpack(previousCells, (previousOrigin + previousRowStart + column) % previousCount)
					: nextCell();
				writeCell(rowStart + column, value);
			}
		}

		syncVisibility(true);
	}

	function queueGridRebuild() {
		if (rebuildFrame !== undefined || !layoutWidth || !layoutHeight) return;

		// A cell-size change can leave the snapped canvas dimensions unchanged.
		rebuildFrame = requestAnimationFrame(() => {
			rebuildFrame = undefined;
			rebuildGrid();
		});
	}

	function cancelGridRebuild() {
		if (rebuildFrame === undefined) return;

		cancelAnimationFrame(rebuildFrame);
		rebuildFrame = undefined;
	}

	function setCellSize(size) {
		if (cellSize === size) return;

		cellSize = size;
		applyLayout();
		debug?.setFontSize(size);
		queueGridRebuild();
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

		origin = (origin - shiftY * columns - shiftX + 2 * cellCount) % cellCount;

		// Preserve the original traversal order for UTF-8 bits and random shades.
		const newRow = shiftY > 0 ? 0 : rows - 1;
		const newColumn = shiftX > 0 ? 0 : columns - 1;
		if (shiftX) {
			for (let i = 0; i < rows; i++) {
				const row = shiftY > 0 ? rows - 1 - i : i;
				if (!shiftY || row !== newRow) writeCell(row * columns + newColumn, nextCell());
			}
		}
		if (shiftY) {
			for (let i = 0; i < columns; i++) {
				const column = shiftX > 0 ? columns - 1 - i : i;
				writeCell(newRow * columns + column, nextCell());
			}
		}

		paintShift(shiftX, shiftY);
		return true;
	}

	// Scaled grids alternate between two pixel widths and heights. Copying their
	// canvas would accumulate rounding errors, so batch exact tiles into strips.
	function createStrip() {
		const image = context.createImageData(bitmapWidth, tileHeight * STRIP_ROWS);
		const pixels = new Uint32Array(image.data.buffer);
		const surface = document.createElement('canvas');
		surface.width = atlas.width;
		surface.height = tileHeight;
		const paint = surface.getContext('2d', { alpha: false, willReadFrequently: true });
		if (!paint) return null;
		const variants = [];
		function tiles(width, height) {
			const key = (tileWidth - width) * 2 + tileHeight - height;
			if (!variants[key]) {
				for (let i = 0; i < shades.length * 2; i++) {
					paint.drawImage(atlas, i * tileWidth, 0, tileWidth, tileHeight, i * width, 0, width, height);
				}
				const data = new Uint32Array(paint.getImageData(0, 0, surface.width, height).data.buffer);
				variants[key] = Array.from({ length: shades.length * 2 }, (_, value) =>
					Array.from({ length: height }, (_, y) => {
						const start = y * surface.width + value * width;
						return data.subarray(start, start + width);
					}));
			}
			return variants[key];
		}
		return { image, pixels, tiles };
	}

	function paintShift(dx, dy) {
		// The mask stays fixed on screen. Only copy overlapping opaque cells.
		const { top, bottom, left, right } = edgeMask?.depth ?? NO_FADE;
		const uniform = (!dx || bitmapWidth % columns === 0) && (!dy || bitmapHeight % rows === 0);
		const x0 = left + (uniform && dx > 0 ? 1 : 0);
		const x1 = columns - right - (uniform && dx < 0 ? 1 : 0);
		const y0 = top + (uniform && dy > 0 ? 1 : 0);
		const y1 = rows - bottom - (uniform && dy < 0 ? 1 : 0);
		if (x0 >= x1 || y0 >= y1 || bitmapWidth < columns || bitmapHeight < rows) {
			drawGrid();
			return;
		}
		if (uniform) {
			const w = columnEdges[x1] - columnEdges[x0];
			const h = rowEdges[y1] - rowEdges[y0];
			context.drawImage(canvas, columnEdges[x0 - dx], rowEdges[y0 - dy], w, h,
				columnEdges[x0], rowEdges[y0], w, h);
		} else {
			if (strip === undefined) strip = createStrip();
			if (!strip) {
				drawGrid();
				return;
			}
			paintStrips(x0, y0, x1, y1);
		}
		awaitingFirstTile = false;
		for (let row = 0; row < rows; row++) {
			if (row < y0 || row >= y1) {
				paintSpan(row, 0, columns);
			} else {
				paintSpan(row, 0, x0);
				paintSpan(row, x1, columns);
			}
		}
	}

	function paintSpan(row, start, end) {
		for (let col = start; col < end; col++) {
			drawCell(col, row, readCell(row * columns + col));
		}
	}

	function paintStrips(x0, y0, x1, y1) {
		const { pixels, image, tiles } = strip;
		let startY = rowEdges[y0];
		for (let row = y0; row < y1; row++) {
			const height = rowEdges[row + 1] - rowEdges[row];
			for (let col = x0; col < x1; col++) {
				const width = columnEdges[col + 1] - columnEdges[col];
				const lines = tiles(width, height)[readCell(row * columns + col)];
				let dst = (rowEdges[row] - startY) * bitmapWidth + columnEdges[col];
				for (let y = 0; y < height; y++) {
					pixels.set(lines[y], dst);
					dst += bitmapWidth;
				}
			}
			if ((row - y0 + 1) % STRIP_ROWS === 0 || row + 1 === y1) {
				context.putImageData(image, 0, startY, columnEdges[x0], 0,
					columnEdges[x1] - columnEdges[x0], rowEdges[row + 1] - startY);
				startY = rowEdges[row + 1];
			}
		}
	}

	function updateCell(index, column, row, value) {
		index = physicalIndex(index);
		const byteIndex = index >>> 1;
		const shift = (index & 1) << 2;
		const packed = cells[byteIndex];
		if (((packed >>> shift) & 15) === value) return;

		cells[byteIndex] = (packed & ~(15 << shift)) | (value << shift);
		if (!edgeMask) drawTile(column, row, value);
		else drawCell(column, row, value);
	}

	function updateGrid() {
		if (edgeMask?.swaps.length) animateEdges();
		if (scrollBinry()) return;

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
		// Focus can return before visibilitychange restores the drawing buffers.
		return !document.hidden && !motion.matches && cellCount > 0
			&& atlas.width > 0 && atlas.height > 0;
	}

	function stopAnimation() {
		if (animationFrame !== undefined) cancelAnimationFrame(animationFrame);
		animationFrame = nextFrameAt = undefined;
		resetPointer();
	}

	function syncAnimation() {
		const active = canAnimate();
		debug?.setSampling(active);
		if (!active) {
			stopAnimation();
		} else if (animationFrame === undefined) {
			animationFrame = requestAnimationFrame(renderFrame);
		}
	}

	function renderFrame(now) {
		animationFrame = undefined;
		if (!canAnimate()) {
			debug?.setSampling(false);
			stopAnimation();
			return;
		}

		nextFrameAt ??= now;
		const frameTime = now + FRAME_TOLERANCE;
		if (frameTime >= nextFrameAt) {
			const period = focused ? FOCUSED_PERIOD : UNFOCUSED_PERIOD;
			// Keep the cadence anchored and skip missed frames without catching up.
			nextFrameAt += (Math.floor((frameTime - nextFrameAt) / period) + 1) * period;
			if (debug) {
				awaitingFirstTile = true;
				const start = performance.now();
				updateGrid();
				debug.recordUpdate(start, !awaitingFirstTile);
			} else {
				updateGrid();
			}
		}

		animationFrame = requestAnimationFrame(renderFrame);
	}

	function syncVisibility(redraw = false) {
		if (depths === NO_FADE || muted) {
			edgeMask = undefined;
			debug?.setEdges(NO_FADE, editEdge);
		} else if (redraw || !cellCount) {
			updateEdgeMask();
		}

		// Free both drawing surfaces while hidden. Keep the grid and edge mask.
		if (document.hidden) {
			strip = undefined;
			appearAnimation?.cancel();
			resizeAnimation?.cancel();
			if (canvas.width || canvas.height) canvas.width = canvas.height = 0;
			if (atlas.width || atlas.height) atlas.width = atlas.height = 0;
		} else if (cellCount && (redraw || !canvas.width || !canvas.height || !atlas.width || !atlas.height)) {
			if (!atlas.width || !atlas.height) buildAtlas();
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

		debug?.syncDimensions(layoutWidth, layoutHeight);
		syncAnimation();
	}

	function trackPointer({ pointerType, clientX, clientY }) {
		if (pointerType !== 'mouse' || animationFrame === undefined) return;

		pointerX = clientX;
		pointerY = clientY;
		originX ??= clientX;
		originY ??= clientY;
	}

	function syncPointerListeners() {
		if (scroll) {
			window.addEventListener('pointermove', trackPointer, { passive: true, signal });
			document.documentElement.addEventListener('pointerleave', resetPointer, { signal });
		} else {
			window.removeEventListener('pointermove', trackPointer);
			document.documentElement.removeEventListener('pointerleave', resetPointer);
			resetPointer();
		}
	}

	function toggleDebug() {
		if (!debug) {
			debug = openDebugPanel(canvas, {
				fontFamily, layoutWidth, layoutHeight,
				sized, scroll, cellSize, editEdge, depth: visibleDepths(), sampling: canAnimate(),
			});
			return;
		}

		debug.close();
		debug = undefined;

		// Debug settings are temporary. Restore the caller's layout and options.
		if (sized !== initialSized || offsetX || offsetY || widthOffset || heightOffset) {
			sized = initialSized;
			offsetX = offsetY = 0;
			widthOffset = heightOffset = 0;
			applyLayout();
			resetPointer();
		}
		if (scroll !== initialScroll) {
			scroll = initialScroll;
			syncPointerListeners();
		}
		setCellSize(initialCellSize);
		editEdge = 'all';
		if (depths !== initialDepths || enabledEdges !== initialEdges || muted) {
			enabledEdges = initialEdges;
			depths = initialDepths;
			muted = false;
			syncVisibility(true);
		}
	}

	function handleDebugKey(event) {
		const key = event.key.toLowerCase();
		if ((!debug && key !== 'd') || (event.repeat && key === 'd')) return;
		if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey
			|| event.target?.isContentEditable || event.target?.closest?.('input, textarea, select')) return;

		if (key === 'd') {
			toggleDebug();
			return;
		}

		const horizontalMove = key === 'arrowleft' || key === 'arrowright';
		const moveKey = horizontalMove || key === 'arrowup' || key === 'arrowdown';
		const resizeKey = key === 'w' || key === 'h';
		const edgeKey = key === '8' || key === '2';
		if (event.repeat && !moveKey && !resizeKey && !edgeKey && key !== 'm') return;

		if (key === 'm') {
			const step = event.key === 'm' ? -1 : 1;
			setCellSize(Math.min(MAX_CELL_SIZE, Math.max(MIN_CELL_SIZE, cellSize + step)));
			return;
		}

		if (key === 's') {
			scroll = !scroll;
			syncPointerListeners();
			debug.setScroll(scroll);
			return;
		}

		if (key === 'e') {
			editEdge = EDGE_NAMES[EDGE_NAMES.indexOf(editEdge) + 1] ?? 'all';
			debug.setEdges(visibleDepths(), editEdge);
			return;
		}

		const edge = EDGE_NAMES.find(name => name[0] === key);
		if (edge) {
			enabledEdges = new Set(enabledEdges);
			if (enabledEdges.has(edge) && depths[edge]) enabledEdges.delete(edge);
			else {
				enabledEdges.add(edge);
				if (!depths[edge]) depths = { ...depths, [edge]: 16 };
			}
			syncVisibility(true);
			return;
		}

		if (key === 'x') {
			if (![...enabledEdges].some(name => depths[name])) {
				depths = { ...depths };
				for (const name of enabledEdges) depths[name] = 16;
				muted = false;
			} else {
				muted = !muted;
			}
			syncVisibility(true);
			return;
		}

		if (edgeKey) {
			const step = key === '8' ? 1 : -1;
			const next = { ...depths };
			for (const name of editEdge === 'all' ? enabledEdges : [editEdge]) {
				if (editEdge === 'all' && !depths[name]) continue;
				const limit = edgeLimit(name);
				const current = Math.min(depths[name], limit);
				const value = Math.max(0, Math.min(limit, current + step));
				if (value !== current) next[name] = value;
			}
			if (editEdge === 'all' && ![...enabledEdges].some(name => next[name] !== depths[name])) return;
			if (editEdge !== 'all' && next[editEdge] && !enabledEdges.has(editEdge)) {
				enabledEdges = new Set(enabledEdges).add(editEdge);
			}
			depths = EDGE_NAMES.some(name => next[name]) ? next : NO_FADE;
			muted = false;
			syncVisibility(true);
			return;
		}

		if (key === 'f') {
			sized = !sized;
			applyLayout();
			resetPointer();
			debug.setLayout(sized);
			return;
		}

		if (resizeKey && sized) {
			event.preventDefault();
			const step = event.key === key ? -cellSize : cellSize;
			const { clientWidth, clientHeight } = document.documentElement;

			if (key === 'w') {
				const next = resizeOffset(sizedWidth, widthOffset, clientWidth, step, cellSize);
				if (next === widthOffset) return;
				widthOffset = next;
			} else {
				const next = resizeOffset(sizedHeight, heightOffset, clientHeight, step, cellSize);
				if (next === heightOffset) return;
				heightOffset = next;
			}

			applyLayout();
			resetPointer();
			debug.queuePosition();
			return;
		}

		if (moveKey && sized) {
			event.preventDefault();
			const step = event.shiftKey ? 10 : 1;
			if (horizontalMove) {
				offsetX += key === 'arrowleft' ? -step : step;
			} else {
				offsetY += key === 'arrowup' ? -step : step;
			}

			applyPosition(canvas.style.getPropertyValue('width'), canvas.style.getPropertyValue('height'));
			debug.queuePosition();
		}
	}

	const observer = new ResizeObserver(([entry]) => resize(entry.contentRect));
	const previousLayout = CANVAS_STYLE_PROPERTIES.map(property => [
		property,
		canvas.style.getPropertyValue(property),
		canvas.style.getPropertyPriority(property),
	]);
	const restoreParent = isolateParent(canvas.parentElement);

	function applyPosition(width, height) {
		const left = sizedLeft ?? `calc((100% - ${width}) / 2)`;
		const top = sizedTop ?? `calc((100% - ${height}) / 2)`;
		canvas.style.setProperty('top', sized ? moveLength(top, offsetY) : '0px');
		canvas.style.setProperty('left', sized ? moveLength(left, offsetX) : '0px');
	}

	function applyLayout() {
		const { clientWidth, clientHeight } = document.documentElement;
		const requestedWidth = sized ? viewportLength(sizedWidth, clientWidth) + widthOffset : clientWidth;
		const requestedHeight = sized ? viewportLength(sizedHeight, clientHeight) + heightOffset : clientHeight;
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
		resizeAnimation.onfinish = () => {
			if (sized) debug?.queuePosition();
		};
	}

	// Attach instance listeners and reveal the canvas through its first draw.
	document.addEventListener('keydown', handleDebugKey, { signal });
	document.addEventListener('visibilitychange', () => {
		focused = document.hasFocus();
		syncVisibility();
		if (sized) debug?.queuePosition();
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
		debug?.restartSampling();
	};
	window.addEventListener('focus', syncFocus, { signal });
	window.addEventListener('blur', syncFocus, { signal });
	window.addEventListener('resize', () => {
		applyLayout();
		if (sized) debug?.queuePosition();
	}, { signal });

	syncPointerListeners();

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
		cancelGridRebuild();
		appearAnimation?.cancel();
		resizeAnimation?.cancel();
		debug?.close();
		debug = undefined;
		strip = undefined;
		canvas.hidden = initiallyHidden;
		canvas.classList.remove('is-ready');
		canvas.width = canvas.height = atlas.width = atlas.height = 0;
		for (const [property, value, priority] of previousLayout) {
			canvas.style.setProperty(property, value, priority);
		}
		restoreParent();
	};
}

function openDebugPanel(canvas, { fontFamily, layoutWidth, layoutHeight, sized, scroll, cellSize, editEdge, depth, sampling }) {
	const panel = document.createElement('pre');
	Object.assign(panel.style, {
		position: 'fixed',
		top: 'max(8px, env(safe-area-inset-top))',
		left: 'max(8px, env(safe-area-inset-left))',
		zIndex: '2147483647',
		boxSizing: 'border-box',
		width: 'max-content',
		transformOrigin: 'top left',
		margin: '0',
		padding: '8px',
		borderRadius: '5px',
		background: 'rgb(0 0 0 / 80%)',
		color: '#fff',
		font: `13px/18px ${fontFamily}`,
		textShadow: 'none',
		whiteSpace: 'pre',
		fontVariantNumeric: 'tabular-nums',
		pointerEvents: 'none',
	});
	const metricsLine = document.createTextNode('');
	const targetLine = document.createTextNode('');
	const scrollLine = document.createTextNode('');
	const edgesLine = document.createTextNode('');
	const modeLine = document.createTextNode('');
	const positionLines = document.createTextNode('');
	const dimensionsLine = document.createTextNode('');
	const fontLine = document.createTextNode('');
	const keyColumnWidth = 6;
	const labelIndent = ' '.repeat(keyColumnWidth);
	const controlLine = (key, label) => `[${key}]`.padEnd(keyColumnWidth) + label;
	const zeroMetrics = formatMetrics(0, 0, '0.00');
	let positionFrame;
	let previousDepth;
	let previousTarget;
	let previousDimensions;
	let sampleStart;
	let frames;
	let updates;
	let updateTime;
	restartSampling();
	setScroll(scroll);
	setEdges(depth, editEdge);
	setFontSize(cellSize);
	setLayout(sized);
	panel.append(
		metricsLine,
		'\n',
		targetLine,
		'\n\n',
		scrollLine,
		'\n',
		edgesLine,
		'\n\n',
		modeLine,
		'\n',
		dimensionsLine,
		positionLines,
		'\n',
		fontLine,
		'\n\n',
		controlLine('D', 'Close debug menu'),
	);
	document.body.append(panel);

	// Keep the menu width stable as values change and fit small viewports.
	let widest = 0;
	let fitFrame;
	function queueFit() {
		if (fitFrame === undefined) fitFrame = requestAnimationFrame(fitPanel);
	}
	function fitPanel() {
		if (fitFrame !== undefined) cancelAnimationFrame(fitFrame);
		fitFrame = undefined;
		const { clientWidth, clientHeight } = document.documentElement;
		const { left, top } = panel.getBoundingClientRect();
		const width = panel.offsetWidth;
		const height = panel.offsetHeight;
		if (width > widest) {
			widest = width;
			panel.style.minWidth = `${width}px`;
		}
		const scale = Math.min(1, (clientWidth - left - 8) / width, (clientHeight - top - 8) / height);
		const transform = `scale(${Math.max(0, scale)})`;
		if (panel.style.transform !== transform) panel.style.transform = transform;
	}
	const panelObserver = new ResizeObserver(fitPanel);
	panelObserver.observe(panel);
	window.addEventListener('resize', queueFit);
	fitPanel();

	// Sample on the renderer's clock so a paused grid needs no timer.
	function resetSample(now) {
		sampleStart = now;
		frames = updates = updateTime = 0;
	}

	function recordUpdate(start, drew) {
		const now = performance.now();
		if (drew) frames++;
		updates++;
		updateTime += now - start;
		const elapsed = now - sampleStart;
		if (elapsed < 1000) return;

		const fps = Math.round(frames * 1000 / elapsed);
		const rate = Math.round(updates * 1000 / elapsed);
		const metrics = formatMetrics(fps, rate, (updateTime / updates).toFixed(2));
		if (metricsLine.data !== metrics) metricsLine.data = metrics;
		resetSample(now);
	}

	function formatMetrics(fps, updatesPerSecond, average) {
		return `${String(fps).padStart(2, '0')} FPS · ${String(updatesPerSecond).padStart(2, '0')} u/s · ${average} ms/u`;
	}

	function setScroll(enabled) {
		scrollLine.data = controlLine('S', `Scroll: ${enabled ? 'On' : 'Off'}`);
	}

	function setEdges(values, target) {
		if (target === previousTarget && previousDepth
			&& EDGE_NAMES.every(name => previousDepth[name] === values[name])) return;
		previousDepth = values;
		previousTarget = target;
		const active = EDGE_NAMES.some(name => values[name]);
		edgesLine.data = controlLine('X', `Edge fade: ${active ? 'On' : 'Off'}`)
			+ '\n' + controlLine('E', `Adjust: ${target}`)
			+ '\n' + controlLine('2/8', 'Cells −/+')
			+ '\n' + controlLine('T/B', `Top: ${values.top || 'Off'}  Bottom: ${values.bottom || 'Off'}`)
			+ '\n' + controlLine('L/R', `Left: ${values.left || 'Off'}  Right: ${values.right || 'Off'}`);
	}

	function setFontSize(size) {
		fontLine.data = controlLine('m/M', `Font: ${size} px`);
	}

	function setLayout(isSized) {
		cancelPositionUpdate();
		sized = isSized;
		modeLine.data = controlLine('F', `Mode: ${isSized ? 'Sized' : 'Fullscreen'}`);
		previousDimensions = undefined;
		syncDimensions(layoutWidth, layoutHeight);
		syncPosition(isSized);
	}

	function syncPosition(isSized) {
		if (!isSized) {
			if (positionLines.data) positionLines.data = '';
			return;
		}

		const { left, top } = canvas.getBoundingClientRect();
		const position = '\n' + controlLine('←/→', `x=${Math.round(left)}px`)
			+ '\n' + controlLine('↑/↓', `y=${Math.round(top)}px`);
		if (positionLines.data !== position) positionLines.data = position;
	}

	function queuePosition() {
		if (!sized || positionFrame !== undefined || document.hidden) return;

		positionFrame = requestAnimationFrame(() => {
			positionFrame = undefined;
			syncPosition(true);
		});
	}

	function cancelPositionUpdate() {
		if (positionFrame === undefined) return;

		cancelAnimationFrame(positionFrame);
		positionFrame = undefined;
	}

	function syncDimensions(width, height) {
		const bitmapWidth = canvas.width;
		const bitmapHeight = canvas.height;
		if (previousDimensions && width === layoutWidth && height === layoutHeight
			&& previousDimensions.width === bitmapWidth && previousDimensions.height === bitmapHeight) return;
		layoutWidth = width;
		layoutHeight = height;
		previousDimensions = { width: bitmapWidth, height: bitmapHeight };
		const widthText = `Width: ${width} px`;
		const heightText = `Height: ${height} px`;
		let dimensions = sized
			? controlLine('w/W', widthText) + '\n' + controlLine('h/H', heightText)
			: labelIndent + widthText + '\n' + labelIndent + heightText;
		if (bitmapWidth !== width || bitmapHeight !== height) {
			dimensions += `\n${labelIndent}Bitmap: ${bitmapWidth} × ${bitmapHeight} px`;
		}
		if (dimensionsLine.data !== dimensions) dimensionsLine.data = dimensions;
	}

	function restartSampling() {
		if (metricsLine.data !== zeroMetrics) metricsLine.data = zeroMetrics;
		const focused = document.hasFocus();
		const rate = focused ? FOCUSED_RATE : UNFOCUSED_RATE;
		const target = sampling ? `Target    ${rate} u/s (${focused ? 'focused' : 'unfocused'})` : 'Target    Paused';
		if (targetLine.data !== target) targetLine.data = target;
		resetSample(performance.now());
		if (document.hidden) cancelPositionUpdate();
	}

	return {
		setScroll,
		setEdges,
		setFontSize,
		setLayout,
		queuePosition,
		syncDimensions,
		restartSampling,
		setSampling(enabled) {
			if (enabled === sampling) return;
			sampling = enabled;
			restartSampling();
		},
		recordUpdate,
		close() {
			if (fitFrame !== undefined) cancelAnimationFrame(fitFrame);
			cancelPositionUpdate();
			panelObserver.disconnect();
			window.removeEventListener('resize', queueFit);
			panel.remove();
		},
	};
}

return { startBinry };
})();
