# Circuitbend Sandbox

[Open the editor](https://generalgroovy.github.io/circuitbend/) · [Learn how to rebuild it](LEARNING.md) · [0.9 engineering notes](docs/RELEASE-0.9.md) · [Test this device](https://generalgroovy.github.io/circuitbend/tests/profile.html)

Turn a generated pattern, photo or video into pixel art, glyphs or animated glitches. The editor runs in the browser. Files stay on your machine, and no account or build is required.

![Signal terrain in the editor with the FX mix, comparison and source controls](docs/preview.png)

## Make two versions in a minute

1. Start with **Signal terrain**. Change the seed with **New variation**, or choose **Open media** for a local file. The editor opens paused. Press **Play** to animate.
2. Select **Xerox** in the FX menu, lower **FX mix** to 65%, then click **Pin FX**. Try **Poster** and click **Swap FX** to switch between the two treatments. The pin holds settings, so both versions follow the current source.
3. **Compare original** temporarily shows the unprocessed source. **Show processed** returns to the rack. A paused noise pattern stays put while you compare.
4. Choose **Save image** for the output PNG. Use **Export** for full source dimensions, an editable project or ASCII text.

## Return to a video frame

Open a local clip. Drag the **Video** slider or tap **−1s** or **+1s** to pause and seek. Arrow keys move the slider by 0.01 seconds. Home and End go to the ends. A generated reference or overlay uses a frozen video frame, which you can change with the same controls. Some recordings lack a finite duration. In that case the slider stays disabled.

**Save project** stores the position in seconds. Reopen the JSON and choose **Reload original media**. Circuitbend seeks before committing the file. Direct video projects with a bookmark open paused, even if saved while playing. An older project without a bookmark retains its previous loading behavior. The decoder may choose an adjacent frame near a cut. Use **Save image** when you need the exact pixels.

## Keep feedback trails

Select **Feedback**, press **Play**, let a few frames accumulate and pause. Try **Compare original** twice. The trail remains visible. To preserve it in an editable project, choose **Export → Save project with trails**. This explicitly embeds one previous processed frame, up to 2 MP and 12 MiB as a PNG data URL. **That frame can contain recognizable parts of your media.** Check before sharing. Ordinary project saves omit trails, even after opening a project that included them.

A seek starts a new trail. If the stored frame would be too large, select a live budget of 2 MP or less, then play and pause again. Keep the original media for relinking. A baked source already includes its own PNG.

## Find a tool

| Workspace | What to try |
|---|---|
| Source | Choose a generator and render style. Set seed and motion beside the preview on wide screens or in **Source options** on phones. Source options also has size, cell spacing, speed, pattern words and reference presets. |
| Effects | Search for a control, then clear the search to restore your previous folds. **Adjust** opens a rack. **Bypass** keeps its values. Expert mode adds per-second rates, LFOs and timed sweeps. |
| Math | Explore escape-time sets, attractors, curves and discrete structures. The formula, parameters and presets belong to the selected concept. |
| Style | Change pixel shapes, palettes, dithering and glyphs. To composite a file, open it first, generate a source, then enable **Layer imported media**. |
| Export | Save a preview or a full-size PNG, text or a project. Render scale and the live budget control preview cost. Viewer zoom only changes display size. |
| Project & tools | Save/open a project, record WebM, take a browser snapshot, randomize FX, bake the current output into a new source or show all tools. |
| View options | Inspect output, the source or imported media. Fit, zoom, use crisp scaling, float the preview or open a resizable window. |

Effects run in a fixed order. Sort moves bright pixels across selected rows and keeps dark gaps in place. Poster uses at least two levels when active. At zero, Bits controls quantization. Play to see live feedback, echo and moving effects. Randomization and factory presets leave strobing off by default. Deliberate strobe settings, imported projects and videos can still flash.

## What survives

| Action | Scope |
|---|---|
| Undo / Redo | Up to 40 settings edits on the current source. A drag or a typed value is one edit. A new committed edit clears redo. Opening a project, replacing media, switching from an import to a generated source or baking starts a new history. |
| Pin FX | One temporary set of effect and automation settings. Swap exchanges it with the current look. Clear pin, source replacement and reload discard it. |
| Save look / Save browser snapshot | Stored by browser and site. Includes the rack, mix, seed, modulation, generator and style. Applying settings keeps the current media. Local storage can be cleared or unavailable. |
| Save project | A portable version 6 JSON file. Includes editable settings, workspace, viewer, video position and optional paused FX frame/time. A baked source is embedded as a PNG. Keep the original file for other imported media. |
| Save image | The current output pixels, including original comparison when active. Viewer controls and alternate inspection views are excluded. Use this for an exact copy of a particular frame. |
| Full-size PNG | A new render at source dimensions up to 17 MP. Pixel-sized effects may look different at another resolution. The editor restores its working buffers before the PNG encoder finishes. |
| Record WebM | Silent canvas capture when WebM recording is supported. Stop the take and wait for the download before closing the page. |

Opening a project with an external file shows **Original media needed** and a generated placeholder. **Reload original media** reconnects the file as the source, reference or layer. Choose the correct original yourself. The JSON omits its path, name and content. Saving again before relinking preserves the requirement. **Keep generated source**, explicit generation or baking accepts a new source. Old generated projects that omitted an import dependency may need manual relinking and regeneration.

Opening a replacement keeps the current file usable until decoding succeeds. Unsupported, cancelled, superseded or timed-out loads leave it intact. Images may be up to 64 MiB, videos up to 512 MiB, with limits of 32 MP and 16,384 pixels per side. Decoding times out after 30 seconds. Format support depends on the browser.

Generated dimensions range from 64 to 4096 pixels per side. Start with a 1–2 MP live budget on large work. Several full-sized buffers and some generators can still use substantial CPU or memory. Projects omit running timers, undo history and the original video. A trail project holds one previous frame. There is no automatic project backup.

## Keyboard

| Keys | Action |
|---|---|
| Ctrl/Cmd + Enter | Generate, including in the prompt |
| Alt + 1 … 5 | Source, Effects, Export, Math, Style |
| Space | Play or pause |
| G / R / S | Generate, mildly randomize FX, save the output PNG |
| Ctrl/Cmd + Z | Undo |
| Ctrl/Cmd + Shift + Z or Ctrl + Y | Redo |
| Escape | Close Project & tools or View options and return to its summary |

Text and number fields retain native editing shortcuts. Single-key actions respect focused buttons, links, inputs and selects. Use arrow keys on a slider or type in its accompanying number field.

## Run and verify

Serve the repository over loopback, then open [localhost:8080](http://localhost:8080/).

```sh
python -m http.server 8080 --bind 127.0.0.1
```

The app uses browser APIs and relative paths. No bundling or installation is required. With Node 18 or newer, run the dependency-free checks with `npm test`. On Windows use `npm.cmd` and `npx.cmd` if PowerShell blocks the script entry points.

```sh
npm test
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install chromium
npm run test:browser
```

The browser runner starts its own loopback server and saves screenshots and a report under `docs/evidence/browser/`. For Firefox, install it with `npx playwright install firefox` and set `CIRCUITBEND_BROWSER=firefox`. Set `CIRCUITBEND_URL` to an existing editor URL to test a deployment, or `CIRCUITBEND_EVIDENCE` to isolate the reports. Each run uses fresh browser contexts and synthetic fixtures.

For a device-specific performance check, open [the timing page](tests/profile.html) through the same HTTP server. The page measures three generated scenes in an isolated editor. Keep the tab visible until all nine medians appear.

The [source map, execution traces and exercises](LEARNING.md) cover the rendering and persistence contracts. [GitHub Actions](.github/workflows/smoke.yml) checks Node and Chromium on pushes and pull requests. The public editor is served from the root of `main` by GitHub Pages.
