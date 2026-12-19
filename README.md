![imagegen-guide: configure an app icon atlas, render an empty guide, generate the atlas, and extract four individual icons](docs/assets/cover.png)

<div align="center">

# imagegen-guide

**One configuration. A guide for generation and individual images from its output.**

Headless image layout for generation workflows.

</div>

![A six-cell guide with square, landscape, and portrait regions and labels above and below the regions](docs/assets/mixed-light.png)

This guide comes from [mixed.json](packages/imagegen-guide/examples/configs/mixed.json). Each outlined image region has a stable ID and a crop rectangle. Labels sit outside leaf crops.

## Install the agent skill

Run this command in the project where you want your agent to make image sheets.

```sh
npx skills add tyler-mitchell/imagegen-guide --skill imagegen-guide
```

The [skill](skills/imagegen-guide/SKILL.md) includes ready-to-use layouts for [icons](skills/imagegen-guide/examples/icon-atlas.json), [hand poses](skills/imagegen-guide/examples/hands.json) and [mouth stickers](skills/imagegen-guide/examples/mouths.json). It starts with a full grid of adjoining cells. Labels are optional. Install the [package CLI](#see-the-output) separately for guide creation and cropping.

Try this request with an image generator available to your agent.

> Use imagegen-guide to make six matching toolbar icons. Use the icon example, inspect the guide, generate one sheet and give me the six named transparent PNGs.

## Start with a grid or a reusable prompt

```sh
vp exec imagegen-guide --grid 4x4
vp exec imagegen-guide guide --template hands --values cast.json --out job
```

The first command produces sixteen square cells. Each run without `--out` creates a new temporary directory. Read its absolute path from `directory` in the JSON result. Use `--out job` for files you want to keep. For `compare`, `--out` specifies the report file.

The second command uses the [hand template](packages/imagegen-guide/templates/hands.md). Put the following inputs in `cast.json` with paths relative to that file.

```json
{
  "figure": "photos/figure.png",
  "sculpt": "photos/hand.png",
  "side": "left",
  "finish": "satin vinyl"
}
```

Open `job/hands-light.request.json`. Send its `prompt` and all `images` to your image generator in the given order. The first attachment is the layout guide. The figure and sculpt follow it. The CLI reads the images and records absolute paths. It does not copy or upload them. Run the command again with different input values to reuse the same direction.

| `--template` | Image inputs in order | Other required inputs | Optional inputs |
| --- | --- | --- | --- |
| [hands](packages/imagegen-guide/templates/hands.md) | `figure`, `sculpt` | — | `side`, `finish` |
| [expressions](packages/imagegen-guide/templates/expressions.md) | `head`, `artwork` | `disposition` | — |
| [footwear](packages/imagegen-guide/templates/footwear.md) | `foot`, `collection` | — | `side`, `palette` |
| [retail](packages/imagegen-guide/templates/retail.md) | `branding`, `packageShape` | `brand`, `product` | `year` |
| [product](packages/imagegen-guide/templates/product.md) | `shape`, `finish` | `subject` | `view`, `preserve` |

### Write your own template

Save this as `views.md`. Use `guide --template views.md --values cast.json --out job`. Only run trusted templates. Markdown expressions can execute JavaScript. Input values stay data.

```md
---
image-guide:
  id: views
  grid: 2x2
  cells: [front, side, rear, underside]
references: [figure, sculpt]
schema:
  Input:
    figure: string
    sculpt: string
    finish: string
input: Input
---

Match the figure proportions and the sculpt detail. Apply {{ finish }}.
Show the same part from the front, side, rear and underside in reading order.
Use the same magnification and lighting in all four views.
```

Omit `image-guide` to create a single prompt and `request.json` without a schematic. Omit `references` when no images are needed. Frontmatter is static. The body can use typed values, defaults, loops and conditions. Reference names select top-level inputs. Describe their roles in prose instead of printing their paths.

```ts
import { compilePrompt, createAtlas } from "imagegen-guide";

const render = await compilePrompt(markdown);
const job = render(values);
const guide = job.config && (await createAtlas({ config: job.config }));
const prompt = guide?.prompt ?? job.prompt;
// If present, attach guide.schematic first. Then attach job.references in order.
```

The API accepts reference strings such as asset IDs. The host resolves them. The CLI expects image files. Both use the same template compiler.

## Choose a guide

```sh
vp exec imagegen-guide guide --out job
vp exec imagegen-guide guide --example hands --preset dark --out job
vp exec imagegen-guide guide --example mouths --out job
```

The default `atlas` has six square icons. `hands` has twelve square poses. `mouths` has six wide stickers. Use `--example mixed` for the previous labeled layout. `--preset light` and `--preset dark` select the appearance. To change the subjects, edit a copy of the returned config and pass it to `guide --config`.

For a custom sheet, specify the canvas and the number of columns. The grid fills the sheet and puts the outline inside each tile.

```json
{
  "id": "weather",
  "layout": "grid",
  "canvas": { "width": 1024, "height": 1024 },
  "grid": { "columns": 2 },
  "cells": [{ "id": "sun" }, { "id": "rain" }, { "id": "cloud" }, { "id": "snow" }]
}
```

## From layout to images

```ts
import { readFile } from "node:fs/promises";
import { createAtlas, cropImages } from "imagegen-guide";

const atlas = await createAtlas({
  config: {
    id: "app-icons",
    canvas: { width: 1200, aspectRatio: "4:3", padding: 48 },
    grid: { columns: 2, gap: 24 },
    appearance: { label: { fontFamily: "Roboto", fontWeight: 700 } },
    cells: [
      { id: "settings", label: { text: "Settings" } },
      { id: "search", label: { text: "Search" } },
      { id: "files", label: { text: "Files" } },
      { id: "voice", label: { text: "Voice" } },
    ],
  },
});

// Give atlas.schematic and atlas.prompt to your image generator.
// Inspect the result: each image must fit its guide rectangle.
const [settings] = await cropImages({
  atlas,
  source: await readFile("generated.png"),
  ids: ["settings"],
  size: 256,
});
// settings.bytes is 256×256; settings.crop is its source rectangle.
```

`atlas.imageIds` lists the configured IDs. With a TypeScript config literal, editors use those IDs for `cropImages.ids` and GIF frame IDs. `cropImages` uses the guide rectangles by default and scales them to the source dimensions. It preserves source alpha; it does not remove backgrounds or fix artwork outside a rectangle.
For mixed output sizes, set `crop.sizes` by image ID in the config or pass `sizes` to `cropImages`. The [publishing image config](packages/imagegen-guide/examples/configs/product-publishing.json) requests wide, square, and tall exports from one source.

## See the output

The [generated 100-icon atlas](docs/assets/generated-icons.png) is a separate visual example of this workflow. A model can drift from the guide; planned rectangles do not certify that generated pixels match them.

![A generated atlas of 100 labeled application icons](docs/assets/generated-icons.png)

Install `imagegen-guide` in a consumer project. Its `imagegen-guide` command makes a guide, crops a generated source, and makes a GIF as separate actions. Generate `atlas.png` from the guide before cropping:

```sh
vp add imagegen-guide
vp exec imagegen-guide guide --example mixed --out atlas-job
# Send atlas-job/mixed-light.guide.png and atlas-job/mixed-light.prompt.txt to the generator.
vp exec imagegen-guide crop --layout atlas-job/mixed-light.layout.json --source atlas.png --out atlas-job/crops
```

The guide command saves no artwork. The crop command saves `atlas-job/crops/app-icons/settings.png` and the other leaf images. Its result shows the source dimensions and crop count. Use `--ids settings,search` to select images. Use `--config path/to/config.json` for your own guide. Omit it from the crop command to use planned bounds. In this repository, `vp run cli --` calls the same command source.

## Layout controls

```json
{
  "id": "variants",
  "canvas": { "width": 1200, "aspectRatio": "4:3", "padding": 48 },
  "grid": { "columns": 2, "gap": 24 },
  "appearance": { "preset": "dark" },
  "defaults": { "aspectRatio": "1:1" },
  "cells": [
    {
      "id": "settings",
      "children": {
        "grid": { "columns": 2, "gap": 8 },
        "cells": [
          { "id": "settings-light", "prompt": "Light variant." },
          { "id": "settings-dark", "prompt": "Dark variant." }
        ]
      }
    }
  ]
}
```

The [100-family variant configuration](packages/imagegen-guide/examples/configs/variants.json) uses the 23-icon example's 4-column, 6-row lattice and sets `maxImages: 24`. Run `guide --config packages/imagegen-guide/examples/configs/variants.json --out atlas-job` to make one guide per six families. Use `--max-images` to override the config limit. Groups retain their hierarchy in the catalogue and can be cropped by ID. Cells also support mixed ratios, explicit dimensions, weighted columns, spans, scoped descriptions, labels, and appearance overrides. Set `image.backgroundImage` on a cell to show a reference image in its guide region; `backgroundSize` and `backgroundPosition` control its placement, and it does not repeat by default.

For a fixed texture map, use `layout: "grid"` with pixel sized row and column tracks. The [character texture configuration](packages/imagegen-guide/examples/configs/character-texture.json) places square head faces above taller torso and limb faces with `rowSpan`.

To locate observed artwork bounds, set `"crop": { "detect": {} }` in the configuration and pass it to `crop --config`. Detection searches each planned tile and its share of the surrounding gaps. It accepts transparent tiles on an opaque outer background. Set `crop.detect.background` when the first source pixel does not represent that outer background. Set `alphaThreshold` to change which partly transparent pixels count as artwork. Artwork that crosses into another tile's search area can still be cut; detection does not repair the image. Use the crop command above for planned bounds. `compareCatalogues` reports differences; neither path certifies image quality.

## Measured guides

![A six-region guide with width and height dimension lines and labels for each frame](docs/assets/dimension-lines.png)

The [animation guide configuration](packages/imagegen-guide/examples/configs/adventurer-animations.json) enables `appearance.image.dimensionLines`. The schematic shows each resolved width and height in canvas pixels. Dimension lines do not change crop bounds. When a generated source uses another resolution, crop bounds scale to that source.

The same configuration requests filled space outside the image rectangles and transparent backgrounds within them:

```json
"output": { "background": "#e7eff4", "transparentCrops": true }
```

`cropImages` preserves the alpha in the generated source. It does not remove an opaque background or correct artwork that crosses a crop boundary.

## Animate named frames

```ts
import { readFile, writeFile } from "node:fs/promises";
import { createAtlas, createGif } from "imagegen-guide";

const atlas = await createAtlas({
  config: {
    id: "run-cycle",
    canvas: { width: 1600, aspectRatio: "16:9" },
    grid: { columns: 4, gap: 80 },
    cells: [
      { id: "contact" },
      { id: "passing" },
      { id: "flight" },
      { id: "recovery" },
    ],
  },
});

// Generate run-sheet.png from atlas.schematic and atlas.prompt first.
const source = await readFile("run-sheet.png");
const gif = await createGif({ atlas, source });
await writeFile("run.gif", gif);

// Select a different order and override one frame's default delay.
const selected = await createGif({
  atlas,
  source,
  delay: 100,
  frames: ["contact", "passing", { id: "flight", delay: 180 }, "recovery"],
});
await writeFile("selected.gif", selected);
```

Without `frames`, the GIF uses all leaf images in layout order, a 100 ms delay, and an infinite loop. `frames` sets order and may repeat an ID. A group ID expands to its leaf images in layout order; a delay on that group applies to each child frame. The output centers frames of different sizes on a transparent canvas.

The CLI uses the same defaults:

```sh
vp exec imagegen-guide guide --example adventurer-animations --out atlas-job
# Generate run-sheet.png from the returned guide and prompt.
vp exec imagegen-guide gif --layout atlas-job/adventurer-animations-light.layout.json --source run-sheet.png --out atlas-job
```

## Package and development

```ts
import { createAtlas, cropImages, createGif, createCatalogue, detectCatalogue } from "imagegen-guide";
```

Importing the package for guide creation does not load Sharp. Image operations load it when called and can extract PNG, JPEG, WebP, or AVIF. `createCatalogue` exposes source-specific IDs and rectangles when a consumer needs JSON metadata or saved output references.

```sh
pnpm run setup:install
pnpm run check
pnpm run build
```

Node.js 22.18 or later is required. [Requirements](docs/requirements.md), [specification](docs/specification.md), [build order](docs/implementation-plan.md), and [dependency research](docs/research.md) define the product contracts. Licensed under [MIT](LICENSE).
