# Circuitbend 0.8 engineering notes

The starting point was [4c19c52](https://github.com/generalgroovy/circuitbend/tree/4c19c527ac065b700814da3a3e6ad2505a2e3c01). It passed 23 Node tests, the asset checks and the existing Chromium workflow. The new acceptance criteria targeted behavior those checks missed.

## What changed

| Check | Starting behavior | 0.8 result |
|---|---|---|
| Seeded still | A paused Xerox repaint changed pixels | Original comparison, undo/redo, a variation and project reload return to the same paused image in each tested engine |
| History | Undo only, several settings stored separately | 40 edits, redo, gesture grouping and a shared normalized rack including seed, rates, LFOs, mix and bypass |
| Sort 100% | RGB written back to original positions | Stable brightness order at qualifying positions, all rows selected once, alpha preserved |
| Poster 1 | Division by zero could give black output | Two-level quantization, including fractional automation near 1 |
| Halftone | One canvas read per dot | One read per frame, identical output on the measured opaque fixture |
| Source sizing | Generator capped at 1024 per side despite larger controls | Requested width and height clamped to 64–4096. The starter canvas is 1152×640 |
| Full-size PNG | An absent select option could trigger a 2 MP fallback | Explicit full-size pass. A real 2000×1500 download retained alpha 0, 128 and 255 |
| Generator imports | A reference or overlay could lose the file requirement or reuse unrelated media | Save, resave, failed load and relink preserve the role. Reference and maze overlay pixels matched after relink |
| Recording | Shared chunks, incomplete error cleanup | Per-take callbacks, track release and a disabled Stop button while finishing |

The expanded checks run 42 Node tests plus syntax and path checks. The browser suite ran locally in headless Chromium 141 and Firefox 142 on Windows. The main workflow ran at 1366×768, 390×844 and 320×740. Focused edit and relinking tests ran at 1366×768. Pixel equality is measured within each browser. A separate Chromium capture produced a decodable 622×345 WebM and released its track. The 17 MP sizing boundary was exercised with mock canvases.

## Measurement notes

Isolated Canvas 2D passes in headless Chromium 141 used a 640×360 opaque pattern with channels `255 - (17x + 3y) % 256`, `255 - (11y + 13x) % 256`, `(7x + 13y) % 256` and seed 123. A reviewer alternated the baseline and updated functions, warmed up twice and took seven samples. Times below are local medians. These numbers characterize the individual passes. They exclude UI, generator, encoding and presentation work.

| Pass | Baseline | Updated | Output check |
|---|---:|---:|---|
| Halftone, step 10 | 46.1 ms, 2,304 reads | 2.2 ms, 1 read | 230,400 pixels identical |
| Sort, 100% | 55.1 ms | 5.6 ms | Changed pixels increased from 0 to 148,771 on this pattern |
| Neutral color | 1 read and write | 0 reads or writes | Same input pixels |

See [raster tests](../tests/raster.mjs), [edit scenarios](../tests/edit-browser.mjs), [media recovery](../tests/recovery-browser.mjs) and [recorder tests](../tests/recording.mjs). Browser screenshot widths emulate layout. They do not establish physical touch behavior, screen-reader usability, long-session memory stability, codec availability on other devices or a sustained frame rate.

## Design references

- [GIMP undo](https://docs.gimp.org/3.0/en/gimp-concepts-undo.html) informed bounded, source-specific history. [Premiere comparison views](https://helpx.adobe.com/premiere/desktop/correct-color/monitor-and-compare-color/about-comparison-view.html) motivated keeping one independent reference. Circuitbend pins the settings so a moving source can be viewed through either treatment without a second full-resolution renderer.
- [ASDFPixelSort](https://github.com/kimasendorf/ASDFPixelSort) illustrates brightness-based pixel selection. Circuitbend keeps its own row and dark-gap semantics. The implementation uses bounded RGB sums and a stable counting pass. [GIMP posterize](https://docs.gimp.org/3.0/en/gimp-filter-posterize.html) explains channel levels.
- The [Canvas pixel guide](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Pixel_manipulation_with_canvas) and [Canvas specification](https://html.spec.whatwg.org/multipage/canvas.html) informed bulk access and scratch-layer compositing. [MediaRecorder stop behavior](https://developer.mozilla.org/en-US/docs/Web/API/MediaRecorder/stop_event) informed the final chunk and cleanup path.
- [W3C guidance on flashing](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold) informed removal of automatic strobing from factory presets and randomization. Imported content and manual effects can still flash. This is not a conformance claim.

## Remaining priorities

1. Measure slow generator and effect combinations on mid-range touch devices. Keep a reproducible timing fixture before considering workers or GPU passes.
2. Explore optional video seek restoration and a bounded feedback checkpoint for paused animation projects. Keep large media opt-in.
3. Replace source-slicing VM tests incrementally as more engine logic moves into DOM-free modules. Keep real browser acceptance tests for the module boundaries.
