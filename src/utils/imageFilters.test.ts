import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustCropRectByHandle,
  applyFilterToPixelData,
  classifyPaperSize,
  detectDocumentBounds,
  displayCropToSourceCrop,
  normalizeCropRect,
  sourceCropToDisplayCrop,
} from './imageFilters';

test('grayscale filter equalizes RGB channels using luminance', () => {
  const input = new Uint8ClampedArray([200, 100, 50, 255]);
  const out = applyFilterToPixelData(input, 1, 1, {
    mode: 'grayscale',
    brightness: 0,
    contrast: 0,
  });
  assert.equal(out[0], out[1]);
  assert.equal(out[1], out[2]);
  assert.equal(out[3], 255);
  assert.ok(out[0] > 110 && out[0] < 145);
});

test('notes mode cleans pale warm paper to white while keeping dark ink crisp', () => {
  const input = new Uint8ClampedArray([
    225, 218, 200, 255, // warm paper
    35, 40, 55, 255,    // dark pen ink
  ]);
  const out = applyFilterToPixelData(input, 2, 1, {
    mode: 'notes',
    brightness: 0,
    contrast: 4,
  });
  assert.equal(out[0], 255);
  assert.equal(out[1], 255);
  assert.equal(out[2], 255);
  assert.ok(out[4] < 45);
});

test('magic color boosts colored ink vividness and whitens warm paper background', () => {
  const input = new Uint8ClampedArray([
    228, 222, 208, 255, // warm paper
    190, 120, 95, 255,  // colored highlight/ink
  ]);
  const out = applyFilterToPixelData(input, 2, 1, {
    mode: 'magic',
    brightness: 0,
    contrast: 0,
  });
  assert.ok(out[0] >= 245 && out[1] >= 245 && out[2] >= 245);
  assert.ok(out[4] - out[6] > input[4] - input[6]);
});

test('bw filter produces high contrast white paper and near-black ink', () => {
  const input = new Uint8ClampedArray([
    220, 218, 210, 255,
    40, 40, 40, 255,
  ]);
  const out = applyFilterToPixelData(input, 2, 1, {
    mode: 'bw',
    brightness: 0,
    contrast: 0,
  });
  assert.equal(out[0], 255);
  assert.ok(out[4] < 25);
});

test('lighten mode lifts dark shadowed pixels cleanly', () => {
  const input = new Uint8ClampedArray([90, 88, 84, 255]);
  const out = applyFilterToPixelData(input, 1, 1, {
    mode: 'lighten',
    brightness: 0,
    contrast: 0,
  });
  assert.ok(out[0] > input[0] + 25);
});

test('detectDocumentBounds trims dark desk margins around bright A4 sheet automatically', () => {
  const w = 100;
  const h = 140;
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const onPaper = x >= 15 && x < 85 && y >= 15 && y < 120;
      buf[idx] = onPaper ? 242 : 45;
      buf[idx + 1] = onPaper ? 238 : 35;
      buf[idx + 2] = onPaper ? 225 : 28;
      buf[idx + 3] = 255;
    }
  }
  const detected = detectDocumentBounds(buf, w, h);
  assert.equal(detected.autoCropped, true);
  assert.ok(detected.crop.x > 0.1 && detected.crop.x < 0.2);
  assert.ok(detected.crop.y > 0.08 && detected.crop.y < 0.16);
  assert.ok(detected.crop.w > 0.65 && detected.crop.w < 0.78);
  assert.equal(detected.paperFormat, 'A4 Portrait');
});

test('classifyPaperSize identifies ID cards and A4 sheets correctly', () => {
  assert.equal(classifyPaperSize(860, 540).paperFormat, 'ID Card');
  assert.equal(classifyPaperSize(900, 1270).paperFormat, 'A4 Portrait');
});

test('normalizeCropRect clamps bounds inside [0, 1]', () => {
  const clamped = normalizeCropRect({ x: -0.2, y: 0.85, w: 0.9, h: 0.5 });
  assert.equal(clamped.x, 0);
  assert.equal(clamped.y, 0.85);
  assert.ok(clamped.w <= 1);
  assert.ok(clamped.h <= 0.16);
});

test('sourceCropToDisplayCrop and displayCropToSourceCrop round-trip cleanly across rotations', () => {
  const orig = { x: 0.1, y: 0.2, w: 0.55, h: 0.45 };
  for (const rot of [0, 90, 180, 270]) {
    const disp = sourceCropToDisplayCrop(orig, rot);
    const back = displayCropToSourceCrop(disp, rot);
    assert.ok(Math.abs(back.x - orig.x) < 1e-6);
    assert.ok(Math.abs(back.y - orig.y) < 1e-6);
    assert.ok(Math.abs(back.w - orig.w) < 1e-6);
    assert.ok(Math.abs(back.h - orig.h) < 1e-6);
  }
});

test('adjustCropRectByHandle resizes corners and moves crop box within [0, 1] bounds', () => {
  const start = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
  const shrunk = adjustCropRectByHandle(start, 'se', -0.25, -0.3);
  assert.ok(Math.abs(shrunk.x - 0.1) < 1e-6);
  assert.ok(Math.abs(shrunk.y - 0.1) < 1e-6);
  assert.ok(Math.abs(shrunk.w - 0.55) < 1e-6);
  assert.ok(Math.abs(shrunk.h - 0.5) < 1e-6);

  const moved = adjustCropRectByHandle(shrunk, 'move', 0.6, 0.7);
  assert.ok(Math.abs(moved.x + moved.w - 1) < 1e-6);
  assert.ok(Math.abs(moved.y + moved.h - 1) < 1e-6);

  const minClamped = adjustCropRectByHandle(start, 'nw', 0.95, 0.95, 0.15);
  assert.ok(minClamped.w >= 0.149);
  assert.ok(minClamped.h >= 0.149);
});
