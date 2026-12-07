import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adjustCropRectByHandle,
  applyFilterToPixelData,
  classifyPaperSize,
  detectDocumentBounds,
  displayCropToSourceCrop,
  displayQuadToSourceQuad,
  insetQuad,
  isQuadStable,
  isReasonableDocumentQuad,
  normalizeCropRect,
  quadMaxCornerDisplacement,
  quadToBoundingCrop,
  rectToQuad,
  remapVideoQuadToPhoto,
  smoothDocumentQuad,
  sourceCropToDisplayCrop,
  sourceQuadToDisplayQuad,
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

test('sourceQuadToDisplayQuad and displayQuadToSourceQuad round-trip cleanly across rotations', () => {
  const quad = [
    { x: 0.12, y: 0.08 },
    { x: 0.86, y: 0.14 },
    { x: 0.92, y: 0.91 },
    { x: 0.07, y: 0.85 },
  ] as const;

  for (const rot of [0, 90, 180, 270]) {
    const disp = sourceQuadToDisplayQuad([...quad], rot);
    const back = displayQuadToSourceQuad(disp, rot);
    for (let i = 0; i < 4; i++) {
      assert.ok(Math.abs(back[i].x - quad[i].x) < 1e-6);
      assert.ok(Math.abs(back[i].y - quad[i].y) < 1e-6);
    }
  }

  const bbox = quadToBoundingCrop([...quad]);
  assert.ok(Math.abs(bbox.x - 0.07) < 1e-6);
  assert.ok(Math.abs(bbox.y - 0.08) < 1e-6);
  assert.ok(Math.abs(bbox.w - 0.85) < 1e-6);
  assert.ok(Math.abs(bbox.h - 0.83) < 1e-6);

  const rQuad = rectToQuad({ x: 0.1, y: 0.2, w: 0.5, h: 0.6 });
  const movedQuad = [
    rQuad[0],
    { x: rQuad[1].x + 0.02, y: rQuad[1].y },
    rQuad[2],
    rQuad[3],
  ] as [typeof rQuad[0], typeof rQuad[1], typeof rQuad[2], typeof rQuad[3]];
  assert.ok(Math.abs(quadMaxCornerDisplacement(rQuad, movedQuad) - 0.02) < 1e-6);
});

test('khataPro suppresses pastel light-blue & pink ruled lines and shadow onto #FFFFFF while keeping dark ink crisp', () => {
  const w = 28;
  const h = 28;
  const buf = new Uint8ClampedArray(w * h * 4);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      // Simulate smartphone shadow across bottom-right half
      const inShadow = x > 14 && y > 10;
      let r = inShadow ? 172 : 228;
      let g = inShadow ? 168 : 224;
      let b = inShadow ? 158 : 212;

      // Pastel cyan horizontal notebook rule at y === 8
      if (y === 8) {
        r = 165;
        g = 216;
        b = 246;
      }
      // Pastel pink vertical margin line at x === 5
      if (x === 5) {
        r = 242;
        g = 172;
        b = 194;
      }
      // Handwritten dark blue pen stroke block at (10..12, 14..17)
      if (x >= 10 && x <= 12 && y >= 14 && y <= 17) {
        r = 24;
        g = 38;
        b = 98;
      }

      buf[idx] = r;
      buf[idx + 1] = g;
      buf[idx + 2] = b;
      buf[idx + 3] = 255;
    }
  }

  const out = applyFilterToPixelData(buf, w, h, {
    mode: 'khataPro',
    brightness: 0,
    contrast: 8,
    sharpness: 14,
  });

  // Lit paper background & shadowed paper background become pure white
  const litBgIdx = (4 * w + 12) * 4;
  assert.equal(out[litBgIdx], 255);
  assert.equal(out[litBgIdx + 1], 255);
  assert.equal(out[litBgIdx + 2], 255);

  const shadowBgIdx = (22 * w + 22) * 4;
  assert.equal(out[shadowBgIdx], 255);
  assert.equal(out[shadowBgIdx + 1], 255);
  assert.equal(out[shadowBgIdx + 2], 255);

  // Pastel cyan ruled line & pink margin line are washed out to paper white (>= 245)
  const cyanLineIdx = (8 * w + 12) * 4;
  assert.ok(out[cyanLineIdx] >= 245 && out[cyanLineIdx + 1] >= 245 && out[cyanLineIdx + 2] >= 245);

  const pinkMarginIdx = (15 * w + 5) * 4;
  assert.ok(out[pinkMarginIdx] >= 245 && out[pinkMarginIdx + 1] >= 245 && out[pinkMarginIdx + 2] >= 245);

  // Dark blue pen ink stays crisp and dark
  const inkIdx = (15 * w + 11) * 4;
  assert.ok(out[inkIdx] < 80 && out[inkIdx + 1] < 95);
});

test('vivid mode boosts highlighter saturation while keeping white paper neutral', () => {
  const input = new Uint8ClampedArray([
    225, 222, 210, 255, // pale warm paper
    230, 210, 120, 255, // yellow highlighter stroke
  ]);
  const out = applyFilterToPixelData(input, 2, 1, {
    mode: 'vivid',
    intensity: 100,
    brightness: 0,
    contrast: 0,
  });
  assert.ok(out[0] >= 245 && out[1] >= 245 && out[2] >= 245);
  assert.ok(out[4] - out[6] > input[4] - input[6]);
});

test('bw morphological despeckle removes isolated 1px dust while keeping solid text black', () => {
  const w = 16;
  const h = 16;
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = 232;
    buf[i + 1] = 232;
    buf[i + 2] = 232;
    buf[i + 3] = 255;
  }
  // Isolated 1-pixel dust speck at (3, 3)
  const dust = (3 * w + 3) * 4;
  buf[dust] = 55;
  buf[dust + 1] = 55;
  buf[dust + 2] = 55;

  // Solid 3x3 text block at (10..12, 10..12)
  for (let y = 10; y <= 12; y++) {
    for (let x = 10; x <= 12; x++) {
      const idx = (y * w + x) * 4;
      buf[idx] = 25;
      buf[idx + 1] = 25;
      buf[idx + 2] = 25;
    }
  }

  const out = applyFilterToPixelData(buf, w, h, {
    mode: 'bw',
    intensity: 100,
    brightness: 0,
    contrast: 0,
  });
  // Isolated dust speck is erased to #FFFFFF
  assert.equal(out[dust], 255);
  // Solid stroke center stays pure black (0)
  const centerIdx = (11 * w + 11) * 4;
  assert.equal(out[centerIdx], 0);
});

test('bookShadow flattens steep spine shadows while preserving dark ink contrast', () => {
  const w = 32;
  const h = 24;
  const buf = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      // Left gutter is heavily shadowed (paper ~115), right side is well lit (~235)
      const paper = x < 10 ? 115 : 235;
      const isInk = x >= 4 && x <= 6 && y >= 8 && y <= 15;
      const val = isInk ? 26 : paper;
      buf[idx] = val;
      buf[idx + 1] = val;
      buf[idx + 2] = val;
      buf[idx + 3] = 255;
    }
  }

  const out = applyFilterToPixelData(buf, w, h, {
    mode: 'bookShadow',
    intensity: 100,
    brightness: 0,
    contrast: 6,
  });
  const gutterPaperIdx = (4 * w + 2) * 4;
  const litPaperIdx = (4 * w + 25) * 4;
  const gutterInkIdx = (11 * w + 5) * 4;
  assert.ok(out[gutterPaperIdx] >= 240);
  assert.ok(out[litPaperIdx] >= 250);
  assert.ok(out[gutterInkIdx] < 70);
});

test('intensity parameter smoothly blends filtered pixels from 0% to 100%', () => {
  const input = new Uint8ClampedArray([
    220, 210, 190, 255,
    40, 45, 50, 255,
  ]);
  const atZero = applyFilterToPixelData(input, 2, 1, {
    mode: 'magic',
    intensity: 0,
    brightness: 0,
    contrast: 0,
  });
  assert.equal(atZero[0], input[0]);
  assert.equal(atZero[1], input[1]);
  assert.equal(atZero[2], input[2]);

  const atHalf = applyFilterToPixelData(input, 2, 1, {
    mode: 'bw',
    intensity: 50,
    brightness: 0,
    contrast: 0,
  });
  assert.ok(atHalf[0] > input[0] && atHalf[0] < 255);
});

test('documentDetector smoothing, 2% stability lock, inset, validation, and 16:9->4:3 remap work accurately', () => {
  const q1 = rectToQuad({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  const q2 = rectToQuad({ x: 0.11, y: 0.11, w: 0.8, h: 0.8 });
  const smoothed = smoothDocumentQuad(q1, q2, 0.5);
  assert.ok(Math.abs(smoothed[0].x - 0.105) < 1e-6);

  assert.equal(isQuadStable(q1, q2, 0.02), true);
  const qFar = rectToQuad({ x: 0.15, y: 0.1, w: 0.8, h: 0.8 });
  assert.equal(isQuadStable(q1, qFar, 0.02), false);

  const tightened = insetQuad(q1, 0.01);
  assert.ok(tightened[0].x > q1[0].x);
  assert.ok(tightened[2].x < q1[2].x);

  assert.equal(isReasonableDocumentQuad(q1), true);
  const tinyQuad = rectToQuad({ x: 0.4, y: 0.4, w: 0.05, h: 0.05 });
  assert.equal(isReasonableDocumentQuad(tinyQuad), false);

  // 16:9 video preview (1920x1080) remapped into 4:3 sensor photo (4000x3000)
  const remapped = remapVideoQuadToPhoto(q1, 1920, 1080, 4000, 3000);
  assert.ok(Math.abs(remapped[0].x - 0.1) < 1e-6);
  assert.ok(remapped[0].y > 0.1);
  assert.ok(remapped[2].y < 0.9);
});
