# Circuitbend 0.9 engineering notes

The baseline was [794eae7](https://github.com/generalgroovy/circuitbend/tree/794eae79d94c72140adfda48036fda8f741e04ab). Both public copies matched the 15 runtime assets at the start. The 42 original Node tests and Chromium workflow passed. Separate checks exposed defects in paused animations and navigation.

## What to check

| Workflow | 0.8 observation | 0.9 acceptance criterion |
|---|---|---|
| Pause a video, save and relink | A clip at 0.498 s started playing near zero | After seeking a two-color clip to 1.25 s, relink opens the blue half paused at 1.25 s. A generated reference and a missing-file save retain the bookmark. |
| Compare or export a paused trail | An independent 128×96 check with Echo 80 and Feedback zoom 3 changed 11,656 of 12,288 pixels on each path | At equal dimensions a synthetic image with Echo, Feedback zoom and Datamosh must match after comparison, full PNG decoding and explicit trail restoration. |
| Edit a paused trail and resume | Early candidate matched the still but replayed the old unedited signal on the next frame | After a Bright adjustment, advance both the restored and uninterrupted versions by 40 ms. Compare every output pixel. |
| Cancel a seek or decode | Relink could restart at zero | A stale event, cancel, timeout, invalid timestamp or corrupt second image leaves the previous source or missing-file requirement available. |
| Switch tools by keyboard | A stale button could retain focus. View options ignored Escape. | Move focus to the selected workspace. Escape returns to the disclosure summary. A resize keeps focus on the moved source field. |
| Touch controls and recording | Several targets measured 33–40 px. Closing Tools hid Stop. | Selected controls reach 44×44 CSS pixels. A recording keeps its existing Stop control beside Play until it finishes. |
| Brightness and color | Out-of-range RGB could desaturate a bright yellow swatch | Clamp channels before HSL. Bright +120 maps [255,255,0,97] to [255,255,120,97]. |

See [browser scenarios](../tests/temporal-browser.mjs), [keyboard and touch tests](../tests/access-browser.mjs), [frame memory](../tests/temporal.mjs), [media](../tests/media.mjs), [project](../tests/project.mjs), [raster](../tests/raster.mjs) and [sampling](../tests/terrain.mjs). The recording placement test simulates the recorder state. It does not measure codec support.

## Faster square pixels

The 1152×640 starter artwork has 46,080 cells. Previously every cell needed its own color string and paint call. The default renderer now writes the sampled RGBA buffer once, then scales that grid in one nearest-neighbor draw. Custom shapes, gaps, reduced palettes and glyphs retain individual drawing. A separate path simplification was dropped after it changed antialiased edges.

| Median source generation | 0.8 | 0.9 |
|---|---:|---:|
| Signal terrain 640×360 | 62.3 ms | 29.6 ms |
| Signal terrain 1152×640 | 145.1 ms | 52.4 ms |
| Maze 1152×640 | 121.5 ms | 33.8 ms |

An independent paired harness alternated old and new code in desktop headless Chromium 141 at 390×844 CSS pixels. It ran `generateSource(i/24)` with a one-pixel readback to flush work. It discarded three warm-up pairs and measured eleven pairs per scene. Settings were seed `circuitbend`, prompt `signal terrain`, square pixel, gap 0, cell 4, eight tones, Bayer 4, auto palette and drift at speed 1. Full-frame RGBA digests matched across the 42 paired frames and 14 extra fixture pairs. Additional checks covered 36 generators, odd dimensions, transparent input, palettes, glyphs and animation.

The [device timing page](../tests/profile.html) offers a shorter single-version check on the device opening it. Keep the tab visible. It reports medians of seven samples after two warm-ups. It also measures the entire Clean and Feedback preview passes. The rendering work is synchronous, so a complex combination can still exceed a display frame. Host load, thermal throttling and the browser affect timings. These tests do not establish sustainable FPS or physical-phone performance.

## Engineering decisions

- **Video time.** Use a native range with a readable time and dedicated ±1 second buttons. Keep clip seconds independent of the FX clock. On a seekable input, normalize a pause through the same seek path used by relinking. Check candidate identity again on completion. Browser decoder differences near a cut remain possible. See [MDN currentTime](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/currentTime), [seeked](https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/seeked_event) and [WAI media seek controls](https://www.w3.org/WAI/ARIA/apg/patterns/slider/examples/slider-seek/).
- **File compatibility.** The version 6 JSON gains optional `source.videoTime` and `trailPng`. Old projects remain readable. An old editor may ignore those fields. Ordinary saves omit trails. Explicit checkpoint exports may contain private pixels. They require a paused project, a previous frame up to 2 MP and a PNG data URL up to 12 MiB. A separate baked image may also be present. Embedded frames are staged together before changing the project.
- **Memory.** The trail buffers are allocated on demand. Only the previous and latest processed signals are retained. Color, Halftone and Sort now accept a canvas context, dimensions, settings and randomness where needed, so their tests import real algorithms directly. The renderer and UI still share some classic script globals.

## Next investigations

1. Measure the same scenes on physical mid-range Android and iOS devices. Profile recursive compositing before deciding on a worker or GPU path.
2. Run screen-reader and direct touch sessions, including a long clip and a missing original, with people unfamiliar with the tool.
3. Isolate the media transaction and remaining source-sliced tests behind explicit interfaces. Preserve actual browser checks for decoding and encoding.
