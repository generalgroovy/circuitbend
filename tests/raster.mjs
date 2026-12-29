import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Evaluate the real frame passes without starting the DOM and animation loop.
const source = readFileSync(new URL('../main.js', import.meta.url), 'utf8');
const defaults = source.slice(source.indexOf('const defaults='), source.indexOf('const ranges='));
const passes = ['clamp', 'byte', 'mulberry32', 'rgbToHsl', 'hslToRgb', 'pixels', 'half', 'sortPix'];
const script = new vm.Script(defaults + passes.map(name => {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, name);
  return source.slice(start, source.indexOf('\nfunction ', start));
}).join('\n') + '\ns = {...defaults, ...settings}; rnd ??= mulberry32(123);');

function frame(bytes, width, settings, rnd) {
  const data = Uint8ClampedArray.from(bytes);
  const height = data.length / (4 * width);
  const reads = [], dots = [];
  let writes = 0;
  const ctx = {
    getImageData(x, y, w, h) {
      reads.push([x, y, w, h]);
      const start = (y * width + x) * 4;
      return { data: data.slice(start, start + w * h * 4) };
    },
    putImageData(image) {
      data.set(image.data);
      writes++;
    },
    save() {}, restore() {}, beginPath() {}, fill() {},
    arc(x, y, radius) { dots.push([x, y, radius]); }
  };
  const sandbox = { ctx, settings, rnd };
  script.runInNewContext(sandbox);
  return {
    apply(name) { sandbox[name](width, height); return [...data]; },
    reads, dots, get writes() { return writes; }
  };
}

test('neutral color processing skips the canvas round trip, even with spatial FX', () => {
  const rgba = [17, 91, 123, 80];
  const clean = frame(rgba, 1, { sort: 50, half: 4 });
  assert.deepEqual(clean.apply('pixels'), rgba);
  assert.equal(clean.reads.length, 0);
  assert.equal(clean.writes, 0);
  for (const knob of ['bright', 'contrast', 'sat', 'hue', 'gray', 'invert', 'solar', 'duotone',
    'posterBurn', 'bits', 'poster', 'noise', 'dither', 'threshold']) {
    const active = frame(rgba, 1, { [knob]: 1 });
    assert.equal(active.apply('pixels')[3], 80, knob);
    assert.equal(active.writes, 1, knob);
  }
});

test('Poster starts at two usable levels and disabling it hands control back to Bits', () => {
  const colors = [255, 180, 90, 83, 0, 127, 128, 255];
  const binary = [255, 255, 0, 83, 0, 0, 255, 255];
  for (const poster of [0.25, 1, 2]) {
    assert.deepEqual(frame(colors, 2, { poster }).apply('pixels'), binary);
  }
  assert.deepEqual(frame(colors, 2, { poster: 0, bits: 1 }).apply('pixels'), binary);
  assert.deepEqual(frame(colors, 2, { poster: 3 }).apply('pixels'), [255, 128, 128, 83, 0, 128, 128, 255]);
});

test('Sort moves bright RGB triplets, preserving dark gaps, equal-brightness order and alpha', () => {
  const row = [255,255,255,18, 110,110,110,255, 240,120,0,66, 0,120,240,92, 111,111,111,255];
  const sorted = [111,111,111,18, 110,110,110,255, 240,120,0,66, 0,120,240,92, 255,255,255,255];
  assert.deepEqual(frame(row, 5, { sort: 100 }).apply('sortPix'), sorted);
});

test('Sort selects distinct seeded rows, including every row at 100%', () => {
  const row = [255,255,255,255, 120,120,120,255];
  const input = Array.from({ length: 10 }, () => row).flat();
  const run = (sort, rnd) => frame(input, 2, { sort }, rnd).apply('sortPix');
  assert.deepEqual(run(0), input);
  assert.deepEqual(run(50), run(50));
  for (const percent of [10, 50, 100]) {
    // Repeated random draws must still pick different rows.
    const result = run(percent, () => 0.1);
    const changed = result.filter((value, index) => index % 8 === 0 && value === 120);
    assert.equal(changed.length, percent / 10);
  }
});

test('Halftone samples each grid point from one readback, including partial edge cells', () => {
  const data = new Uint8ClampedArray(10 * 7 * 4);
  data.set([255, 255, 255, 255], 3 * 4);
  data.set([255, 0, 0, 255], (6 * 10 + 9) * 4);
  const output = frame(data, 10, { half: 3 });
  output.apply('half');
  assert.deepEqual(output.reads, [[0, 0, 10, 7]]);
  assert.equal(output.dots.length, 12);
  assert.deepEqual(output.dots[0], [0, 0, 3 * 0.55]);
  assert.deepEqual(output.dots[1], [3, 0, 0]);
  assert.deepEqual(output.dots.at(-1), [9, 6, (1 - 1 / 3) * 3 * 0.55]);
});
