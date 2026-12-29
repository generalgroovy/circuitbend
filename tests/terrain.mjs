import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Test the renderer with a tiny sampled frame. The browser suite separately
// exercises real Signal terrain, project replay and original/processed views.
const source = readFileSync(new URL('../webview.js', import.meta.url), 'utf8');
const renderer = new vm.Script(source.slice(
  source.indexOf('  function effectiveCell('),
  source.indexOf('  function clearSource(')
));

function fixture(settings = {}) {
  const calls = { blits: [], fills: [], clears: 0, restores: 0 };
  const rgba = [
    0,0,0,0, 255,255,255,255, 255,0,0,37,
    100,100,100,128, 255,255,0,240, 32,64,96,255
  ];
  const sample = {};
  const sctx = {
    clearRect() { calls.clears++; },
    drawImage() {},
    getImageData() { return { data: Uint8ClampedArray.from(rgba) }; },
    putImageData(image) { calls.colors = [...image.data]; }
  };
  const sourceCtx = {
    save() {}, restore() { calls.restores++; }, setTransform() {}, clearRect() {},
    fillRect(...args) { calls.fills.push([this.fillStyle, ...args]); },
    drawImage(input, ...args) {
      assert.equal(input, sample);
      assert.equal(this.imageSmoothingEnabled, false);
      calls.blits.push(args);
    }
  };
  const sandbox = {
    sample, sctx, sourceCtx, sourceCanvas: { width: 11, height: 7 },
    art: { pixelShape: 'square', gap: 0, toneSteps: 8, dither: 'none', ...settings },
    byId: () => null, paletteFor: () => ['black', 'navy', 'red', 'white'],
    clamp: (v, min, max) => Math.min(max, Math.max(min, v)),
    MAX_PIXEL_CELLS: 180000, MAX_GLYPH_CELLS: 90000
  };
  renderer.runInNewContext(sandbox);
  return { calls, sctx, render: () => sandbox.enhancedRender({ w: 11, h: 7, cell: 4 }, 'pixel') };
}

test('gapless squares use one opaque, rounded RGB pass and clip partial edge cells', () => {
  const { calls, render } = fixture();
  render();
  assert.deepEqual(calls.colors, [
    0,0,0,255, 255,255,255,255, 219,0,0,255,
    109,109,109,255, 255,255,0,255, 36,73,109,255
  ]);
  assert.deepEqual(calls.blits, [[0,0,12,8]]);
  assert.equal(calls.fills.length, 0);
  render();
  assert.equal(calls.clears, 1, 'clear old pixels before reusing the grid');
  assert.equal(calls.restores, 2);
});

test('gaps, reduced palettes and custom shapes retain individual cell painting', () => {
  for (const [settings, expected] of [
    [{ gap: 1 }, ['rgb(0,0,0)',1,1,2,2]],
    [{ toneSteps: 4 }, ['black',0,0,4,4]],
    [{ pixelShape: 'hline' }, ['rgb(0,0,0)',0,4*.38,4,1]]
  ]) {
    const { calls, render } = fixture(settings);
    render();
    assert.deepEqual(calls.fills[0], expected);
    assert.equal(calls.fills.length, 6);
    assert.equal(calls.blits.length, 0);
  }
});

test('a failed sample write restores drawing state for the next frame', () => {
  const { calls, sctx, render } = fixture();
  sctx.putImageData = () => { throw Error('sample unavailable'); };
  assert.throws(render, /sample unavailable/);
  assert.equal(calls.restores, 1);
});
