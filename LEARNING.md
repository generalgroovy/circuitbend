# Rebuild Circuitbend Sandbox

Circuitbend is a small non-destructive image and video editor. The central idea is to keep the **source**, the **instructions for transforming it** and the **displayed pixels** separate. You can try another effect on the same input, store the instructions cheaply and choose a different render resolution later.

## Read the code in this order

| Stop | What to follow |
|---|---|
| 1. [index.html](index.html), [style.css](style.css) | Find the media elements, hidden source canvas, visible output canvas, input IDs and script order. |
| 2. [editor-state.js](editor-state.js) and [tests/state.mjs](tests/state.mjs) | Read the two DOM-free contracts. A committed settings change has a reversible history. Loading settings builds a valid rack from the current schema. |
| 3. [main.js](main.js), [raster.js](raster.js), [temporal.js](temporal.js) | Read `defaults`, `ranges`, `groups`, `captureLook`, `snapshot`, then `loop`, `mods`, `draw` and `renderRack`. Follow one effect before reading the rest. Media loading and recording are independent lifecycles in this file. |
| 4. [advanced.js](advanced.js), [advanced.css](advanced.css) | Follow its wrappers around palette, source generation and resize. Look at rack enhancement, the live budget, named looks and full-resolution export. |
| 5. [webview.js](webview.js), [webview.css](webview.css) | Read `drawTerrain`, `customEngine`, `effectiveCell` and `enhancedRender`. A generated field becomes pixels or glyphs on a bounded grid. |
| 6. [mathlab.js](mathlab.js), [mathview.css](mathview.css) | Pick one concept in `concepts`, then follow its renderer, overlay and postprocessing. Field and point budgets limit work. |
| 7. [project.js](project.js) | Trace `projectState`, `restoreProject`, `applyProject` and the script loader. Project files add source references and UI preferences to settings. |
| 8. [streamlined.js](streamlined.js), [streamlined.css](streamlined.css) | Inspect proxy controls, task navigation, responsive relocation of the same DOM nodes, pinned FX and the mix gesture. |
| 9. [preview-window.js](preview-window.js), [preview-window.css](preview-window.css) | Follow the source selector, scaled and floating views and the independent popup canvas. |
| 10. [tests](tests/), [package.json](package.json), [.github/workflows](.github/workflows/) | Inspect fast Node regressions, loopback and published-site tests, and CI. Historical reviews and evidence live under [docs](docs/). |

### Bootstrap

The entry point is static HTML. Classic scripts share a page-level lexical environment. The base engine creates controls before the enhancements run. `project.js` installs file handlers and registers a load listener. `advanced.js` wraps engine functions. After page load, the loader brings in webview → Math Lab → workspace → viewer in order. Each enhancement keeps functions in a closure and publishes a small `window.circuitbend…` API. Webview starts the first generated frame. The workspace resets the initial history after binding.

This design keeps direct static hosting simple. Load order is a real dependency. In a larger rebuild, pass an explicit renderer and state object to ES modules so new sources can be registered independently. Retain the current file-format and browser tests across that migration.

## One frame

```text
seed + settings ──→ generator → sourceCanvas ─┐
file → decode ────→ image or video ────────────┼→ src() → resize → tmp
baked PNG ────────→ sourceCanvas ──────────────┘                    │
                                ┌──── dryCanvas when mixing ←──────┤
                                │                                  ↓
                           mix original ←──────── renderRack → canvas
                                ↓                     ↑           │
                       output / PNG / WebM     trails ←───────────┘
```

- **Time.** `requestAnimationFrame` provides a timestamp. `loop` checks readiness, playback and target FPS before advancing the clock. It caps the elapsed delta after stalls, advances modulation, increments the frame and draws. `drawOnce` recomputes at the same time with zero delta. FX-only changes can reuse the existing source canvas.
- **Parameters.** `base` holds the editable values. A rate changes the base over elapsed time. The oscillator, macros and master speed produce live values in `s`. `effectiveState` substitutes defaults for bypassed groups. `draw` restores the live object in a `finally` block.
- **Resolution.** The preview scale is the smaller of the requested scale × quality and the square root of the pixel budget divided by source area. The square root matters because both axes scale. Floor each dimension, with at least one pixel. Assigning a canvas dimension clears it, so unchanged dimensions must be left alone.
- **Order.** Geometry precedes color and spatial effects. `fx` is scratch space. Temporal effects read a previous processed frame before dry mixing. Zero mix and original comparison draw the source directly, preserving transparency. An intermediate mix uses additive premultiplied contributions weighted by `1-mix` and `mix`.
- **Determinism.** The source seed chooses terrain geometry. The FX seed and frame index initialize a separate pseudorandom stream. A frozen repaint reuses those inputs. Browser rasterization, fonts, video decoding and accumulated feedback can still differ. The exact visual artifact is the preview PNG.

### Follow two frames

For a processed output B, the feedback input is A. Keep the **previous** and **latest** signals separate, before applying FX mix.

| Operation | Input | State afterwards |
|---|---|---|
| Play B after A | A | Previous A, latest B |
| Pause and edit B into B′ | A | Previous A, latest B′ |
| Export full size | A scaled to export size | Previous A, latest B′ |
| Play C | B′ | Previous B′, latest C |

[`TrailFrames`](temporal.js) recycles two canvases while a temporal effect runs. A plain project stores settings and the paused FX clock. A trail project also embeds A. On restore, draw B′ once from A and the settings. The following frame now consumes B′. Saving the final mixed output instead would apply the effect and mix twice.

**Seek and relink.** `source.videoTime` counts clip seconds independently of `still.time` in FX milliseconds. With the [two-second test clip](tests/fixtures/seek.webm), pause at 1.25 seconds, save and open the project. The placeholder retains 1.25 even if saved again. The candidate video must decode, seek and emit `seeked` before replacing the old input. Cancelling leaves the bookmark available. A fresh explicit seek discards old trails. The reference stays frozen when a generator animates.

**One performance decision.** A 1152×640 scene with 4 px cells contains 288×160 samples. For contiguous squares, `paintCells` updates that sampled RGBA buffer and performs one nearest-neighbor draw. Gapped shapes and glyphs use their own drawing path. Compare them on the [timing page](tests/profile.html) by changing one setting in a local copy. The timing page measures generation separately from the whole preview.

### Work one algorithm by hand

A pixel has four consecutive bytes. Its offset is `4 * (y * width + x)`. With Sort at 100%, a grayscale row `[255, 155, 205, 100]` becomes `[155, 205, 255, 100]`. The dark pixel stays in place. So does every alpha byte.

`sortPix` partially shuffles row indices to pick distinct rows. For each chosen row, keep the offsets where `r + g + b > 330`. Histogram the 766 possible sums. Convert counts to starting offsets, stage RGB triples in encounter order and scatter them into the qualifying positions. Equal sums stay stable. Sorting work is linear in the row width plus 766 buckets per selected row. Canvas readback still touches the whole frame. [Raster tests](tests/raster.mjs) pin these semantics.

## An edit from input to disk

1. Drag **FX mix** from 100% through 20% to 35%. The input handler calls `setFxMix`, stages a snapshot and redraws. The pending value changes on every input. Change, blur or pointer cancellation commits once.
2. `EditHistory` stores JSON strings for the past, current, pending and future settings. Encoding isolates nested modulation objects. Equality assumes consistent key order from the app's own serializer. The cap is 40 past edits. Undo first finalizes a pending edit. A committed branch clears future edits. Returning to the original value before release preserves redo.
3. `captureLook` copies effects and transport. A temporary pin uses only this subset. `snapshot` adds generator, palette, layer, art and math settings. `snapshot(true)` also carries interface preferences. `projectState` adds the version, source, workspace, viewer and optional still clock.
4. Save the project. Its `effects.mix` is now `0.35`. Reopen it. `applySettings` restores the schema, including the automation controls, then restores the selected generator after Math Lab. A missing mix in a legacy file defaults to 1. The source change establishes a fresh history.

```json
{
  "format": "circuitbend-project",
  "version": 6,
  "generator": { "engine": "terrain", "seed": "ridge", "motion": "static" },
  "effects": { "mix": 0.35, "base": { "sort": 100 }, "fxSeed": "ink" },
  "source": { "kind": "generated" }
}
```

This small valid project relies on existing controls for omitted generator and workspace fields. Use a normal download for a complete configuration. Browser snapshots, named looks and workspace preferences use origin-scoped local storage. Neither the undo history nor the FX pin is serialized.

### Media and asynchronous work

`beginSourceChange` increments a revision and cancels earlier candidates. File reads and baked-image callbacks check that they still own the request. A candidate image/video has its own element, timeout and object URL. Only a successful decode of valid dimensions releases the previous import. Failure releases the candidate. A missing original may feed the rack directly or feed a generator as a reference or overlay. The latter saves `source.role = "generator"`. Relinking restores the input binding and reruns the generator.

`exportFullResolution` copies working canvases, enters a synchronous full-size pass and starts `toBlob`. The finally block restores the live buffers immediately. The delayed encoder can only finish the download or report an error. Recording owns its chunk list, capture tracks and callbacks per take. Stop waits for the final data and stop events. Large exports and long recordings still have memory costs.

## Build, inspect and debug

Run the commands in [README](README.md#run-and-verify). There is no compilation step. Use a fresh browser context to separate stored preferences from a defect. The browser suite uses the same relative assets as Pages.

- Break in `draw` and inspect `size()`, `[canvas.width,canvas.height]`, `frame`, `renderTime`, `base.noise` and `s.noise`. Compare the first two pairs after switching the live budget.
- Pause, choose Xerox and run `const before = canvas.toDataURL()` in the console. Toggle comparison twice. `before === canvas.toDataURL()` should be true.
- For a source race, place a breakpoint in the decode callback, select a second file and check `sourceRevision` and the pending object identity. [Media](tests/media.mjs) and [project](tests/project.mjs) tests simulate stale callbacks deterministically.
- Run `node --test tests/state.mjs tests/raster.mjs tests/temporal.mjs` while editing algorithms. Some Node tests isolate actual functions by source boundaries in a VM. Update those boundaries when moving code. The browser suite verifies integration with native controls, actual downloads and decoded pixels.

## Rebuild in stages

| Stage | Implement | Acceptance check |
|---|---|---|
| 1 | One canvas, a 4×1 color strip and a deterministic seed | Reloading the same seed reproduces the strip. A second seed changes it. |
| 2 | Source and output canvases, brightness, inversion and dry mix | Zero mix matches the original RGBA, including alpha 0 and 128. |
| 3 | Descriptor-driven controls, bypass and settings history | One drag takes one undo. Redo restores the result. A new edit invalidates redo. |
| 4 | Animation clock and a noise stream | Paused compare twice preserves bytes. At 1 FPS the saved time stays fixed between presented frames. |
| 5 | Project import, local files and export | A delayed decode cannot beat a newer selection. A 2000×1500 export stays 2000×1500 under a 2 MP preview budget. |
| 6 | Extra generators, Math Lab, alternate views and responsive layout | Reopen a generated layer project, relink the original and recover the same static pixels. Keep controls reachable at 320 px. |

### Extend it yourself

- **Add a color control.** Add a neutral default, numeric range, one rack membership, help text and a pass in `pixels`. Include the new key in the neutral-pass check. Test that the default adds zero readbacks, bypass preserves the value and the setting survives JSON and history.
- **Add a generator.** Register a new option and a `customEngine` branch in webview. Draw through `sourceCtx` and take motion from `motionTime`. Verify two paused renders match, changing seed alters output and a media layer survives relinking.
- **Test a pause.** Change Bright while Feedback is paused. Save with trails and reopen. Check both the current image and the next 40 ms of playback in [the temporal suite](tests/temporal-browser.mjs). Both should match at the same clock values.
- **Add a new project field.** Decide whether it belongs to a look, a snapshot or only a project. Add its default, normalize on import and check a missing value in an old file. A passing test should also reject invalid input without losing the previous artwork.
