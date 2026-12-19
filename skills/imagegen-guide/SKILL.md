---
name: imagegen-guide
description: Use imagegen-guide before generating a sprite sheet, image atlas, icon set, sticker pack, pose sheet, character parts, expression variants, animation frames, texture layout or related batch of images. Also use it to crop a sheet by name, recover shifted crops or build a GIF.
---

# Generate a set of images with one layout

Use `imagegen-guide` to plan the sheet and extract the images. Give its **guide PNG and prompt together** to the image generator. Keep the layout JSON for the crop step. A text request for an evenly spaced grid alone loses the connection between each named item and its crop.

## Pick the shortest route

For a scratch sheet run `pnpm exec imagegen-guide --grid 4x4`. Use the returned `directory` and file paths. Each invocation without `--out` uses a new temporary directory. Use `--out` for persistent assets.

| Need | Run after `pnpm exec imagegen-guide guide` |
| --- | --- |
| Empty regular sheet | `--grid 4x4 --out job` |
| Named cells | `--config job/sheet.json --out job` with `{"grid":"2x2","cells":["front","side","rear","base"]}` |
| Same art direction, new subjects | `--template hands --values cast.json --out job` |
| Custom prompt | `--template ./views.md --values cast.json --out job` |

Use `--example` for layout examples and `--template` for typed prompts. With a template, use the **returned request JSON**. Send its prompt once and attach each `images[].path` in the exact order given. Do not attach the guide twice. The CLI prepares the request. The generator makes the art.

Use `hands` with `figure` and `sculpt`, `expressions` with `head`, `artwork` and `disposition`, `footwear` with `foot` and `collection`, or `retail` with `branding`, `packageShape`, `brand` and `product`. For a single product shot use `product` with `shape`, `finish` and `subject`. The first two fields of each are image paths relative to the values file. For example, `{"figure":"figure.png","sculpt":"hand.png","side":"left"}` selects the left hand.

For a new reusable prompt, start from a [bundled template](https://github.com/tyler-mitchell/imagegen-guide/tree/main/packages/imagegen-guide/templates). Keep geometry under `image-guide` in Markdown frontmatter, list the image input names in `references`, and put the creative direction in the body. Omit `image-guide` for an independent picture. Only run trusted templates. Expressions can execute JavaScript.

For an existing sheet, keep the original pixels and go to [Existing sheets and repairs](#existing-sheets-and-repairs).

## Start with the output

1. List the items in reading order. Give each a unique, stable ID that the consumer can use. Keep IDs when revising the artwork.
2. Identify what must stay fixed across crops. Examples include an icon's optical size, a wrist cuff, a character's feet on the baseline and the center of a mouth sticker. Describe the shared properties once in `prompt`. Describe each difference in its cell's `prompt`.
3. Choose the smallest regular grid that fits the set at useful resolution. Choose the canvas ratio from the grid. For square cells use 2×2 for four, 3×2 for six, 3×3 for nine, 4×3 for twelve or 4×4 for sixteen. Use another ratio when the subject needs it. For a partial last row, describe the exact unused positions and keep them out of the delivery list.
4. Start with `guide --out job` for the six-icon atlas. Use `--example hands` or `--example mouths` for other layouts. `--preset dark` changes the guide theme. Edit a copy of the returned config, then run `guide --config job/config.json --out job` to apply your subject list. You can also start from the files under `examples/` in this skill.

| Deliverable | Starting point | What to check |
| --- | --- | --- |
| Icons, props or variations | [Six square tiles](examples/icon-atlas.json) | Same visual weight, outline, lighting and view. For a full-bleed tile, carry its background to all four corners. |
| Hands, footwear or items for 3D reconstruction | [Twelve hand poses](examples/hands.json) | One complete object per cell, matching side, scale and attachment surface. Check negative space between fingers and around straps. |
| Stickers, mouths or transparent sprites | [Six wide cells](examples/mouths.json) | Real alpha outside the artwork, opaque interiors and a common anchor. Inspect on both light and dark surfaces. |
| Motion | Use equal cells that contain the widest pose | Keep framing, facing, pivot and baseline fixed. Give the frames meaningful IDs and preview them in time order. |
| States of an item | Group siblings with `children.cells` | Keep each family on one page. Set `padding: 0` and `gap: 0` on nested grids too. Use `maxImages` to split large sets before detail becomes too small. |
| Different output sizes | Give each cell its own ratio and use `crop.sizes` | Use separate sheets when combining shapes wastes space. Reserve fixed pixel tracks and spans for consumers with defined coordinates. |

## Default guide

Use `layout: "grid"`, zero canvas and grid padding, zero gap, `label: false`, white cells, a solid `#485565` outline of 2 px per side and square corners. Leave off gradients, shadows, checkerboards, captions and dimensions. Adjacent outlines meet in one continuous divider. Keep space around a cutout **inside** its cell. A full-bleed background can fill the cell while the subject stays clear of its edges.

Use a short visible label only when someone needs a key on the guide itself or when similar poses repeatedly land in the wrong positions. Put `label: { "text": "Open", "position": "above" }` on the relevant cell. Allow room for the label and check the new layout. A label uses space outside a leaf crop. A group crop can include its children's labels. Put words that belong in the final art in the art prompt instead. Use `appearance.image.dimensionLines` only for a measurement guide.

**Let the grid size the cells.** Set `layout: "grid"`, the canvas size, `grid.columns` and the cells. Omit per-image dimensions and ratios for an ordinary sheet. For a 1536×768 canvas with three columns and two rows, each tile is 512×384. The 2 px outline leaves 508×380 for the image. If the inner ratio is mandatory, choose the inner dimensions first, add both strokes, then multiply by the column and row counts. For exact unbordered pixels use `strokeWidth: 0` and check the bounds.

## Run the job

Use the installed package CLI in the consumer project. In the package source checkout replace `pnpm exec imagegen-guide` with `vp run cli --`. The skill and the package install separately. If the package is missing, follow the project's dependency policy or use an available package checkout. Keep generation files together outside the consumer's shipped assets.

```sh
pnpm exec imagegen-guide guide --config job/config.json --out job
```

Open the returned `.guide.png`. Read `.prompt.txt`. Check every row, the first and last cell, any blank positions, labels and shared edges. Verify the image sizes in `.layout.json`. If the guide is wrong, correct the config before spending a generation.

Send one request per sheet. Attach the guide first as the geometry reference. Include the complete generated prompt once. Attach the user's visual references and describe what each controls. Preserve the agreed subject, count and style. Require the generator to remove guide markings. For transparency set `output.transparentCrops: true` and request transparent output from the generator. Save the exact returned PNG. Never crop a chat preview or the guide.

Use the paths returned by the CLI. The following commands use the bundled icon example and a source saved as `job/art.png`.

```sh
pnpm exec imagegen-guide crop --layout job/atlas-light.layout.json --source job/art.png --out job/crops
pnpm exec imagegen-guide overlay --catalogue job/crops/atlas.catalogue.json --source job/art.png --out job/overlay
```

Use planned bounds first. The package scales the layout to the actual source dimensions. A 1536×1152 guide can yield a usable 1448×1086 source. Open the overlay and the crops before deciding. Use `--ids camera,mail` for a subset. Use `--size 256` to fit each crop inside a 256 px square. Check original detail before enlargement. Use `--kernel nearest` for pixel art. Pass the saved config to `crop --config` in addition to the layout when you need its size map or detection settings.

For a quick motion preview, use the saved layout and the same source. Replace the IDs and delay with the intended order and timing.

```sh
pnpm exec imagegen-guide gif --layout job/mouths-light.layout.json --source job/art.png --ids grin,smirk,laugh,gasp --delay 250 --out job/preview
```

The default plays every leaf for 100 ms and repeats indefinitely. Look for unintended jumps. Keep transparent margins when they register a frame. A tight crop per frame can make a stationary feature move.

## Existing sheets and repairs

| Symptom | Action |
| --- | --- |
| A useful sheet has no layout | Describe its actual grid, order, padding and borders in a config. Generate only the layout and guide. Check the overlay against the existing source. Preserve the source if it fits. |
| The generator copied lines | Inspect the crops. Lines outside the crop can be harmless for individual files. They fail a clean full-sheet request. If strokes enter crops, correct the source or the affected bounds. |
| All cells shift together | Check the canvas ratio and external padding. Use `source.viewport` in the catalogue API for the rectangle occupied by the complete guide. |
| One complete item moved | Keep the original catalogue. Adjust that entry's `crop` in a copy. Run `crop --catalogue job/corrected.json --source job/art.png --out job/corrected` with the exact same source. Check adjacent cells too. |
| Separated artwork needs tight bounds | Add `"crop": { "detect": {} }` to the job config and pass it with `--config`. Check the background sample, alpha threshold and minimum area if detection fails. Shadows, dividers and touching objects can mislead detection. |
| The artwork is missing, fused, duplicated or wrong | Regenerate the affected IDs using their prompt context and the approved visual reference. Cropping cannot recover missing pixels. Keep unaffected work. |

## Deliver the result

Open every crop at its intended size. Compare it with its ID, the reference and its neighbors. Check the whole sheet for missing or duplicated items, changes in scale and unrequested text. A set of twelve files can still contain two gestures with missing wrists. A black shape can disappear against a black preview. Check the pixels before discarding it.

Keep the config, guide, prompt, layout, exact source and catalogue together. Deliver the named crops or complete sheet as requested. For a mesh job, supply one checked crop per object and an exact ID-to-file or ID-to-artifact list. Never give a single-object generator the entire sheet. Report rejected items separately. A clean crop establishes no 3D fit.

For the API, page manifests, measured layouts and advanced options, see the [package guide](https://github.com/tyler-mitchell/imagegen-guide#readme) and [specification](https://github.com/tyler-mitchell/imagegen-guide/blob/main/docs/specification.md).
