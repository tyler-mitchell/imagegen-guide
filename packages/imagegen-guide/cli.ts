#!/usr/bin/env node
import { basename, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { program } from "cmd-mesh";
import { type } from "arktype";
import { createFile, defineFileSystemStorage, tempFileSystem } from "package-management";
import sharp from "sharp";
import {
  schema,
  compilePrompt,
  resolveGuide,
  createAtlas,
  createAtlasPages,
  createCatalogue,
  compareCatalogues,
  type Layout,
  type Config,
  type Catalogue,
  cropImages,
  createGif,
  createMask,
  detectCatalogue,
  detectRegions,
  overlayImage,
} from "./core/index.ts";
import atlas from "../../skills/imagegen-guide/examples/icon-atlas.json" with { type: "json" };
import hands from "../../skills/imagegen-guide/examples/hands.json" with { type: "json" };
import mouths from "../../skills/imagegen-guide/examples/mouths.json" with { type: "json" };
import mixed from "./examples/configs/mixed.json" with { type: "json" };
import icons from "./examples/configs/icons.json" with { type: "json" };
import variants from "./examples/configs/variants.json" with { type: "json" };
import wide from "./examples/configs/wide.json" with { type: "json" };
import portrait from "./examples/configs/portrait.json" with { type: "json" };
import labels from "./examples/configs/labels.json" with { type: "json" };
import nested from "./examples/configs/nested.json" with { type: "json" };
import deep from "./examples/configs/deep.json" with { type: "json" };
import adventurerAnimations from "./examples/configs/adventurer-animations.json" with { type: "json" };
import characterTexture from "./examples/configs/character-texture.json" with { type: "json" };
import manifest from "./package.json" with { type: "json" };

// Resolve the parent separately. Storage keys cannot carry drive letters or .. segments.
const readBytes = async (path: string) => {
  const { storage } = defineFileSystemStorage({ base: dirname(resolve(path)) });
  const bytes = await storage.getItemRaw(basename(path));
  if (!Buffer.isBuffer(bytes)) throw new Error(`Cannot read file: ${path}`);
  return bytes;
};
const readText = async (path: string) => (await readBytes(path)).toString("utf8");

const parseIds = (ids?: string) => ids?.split(",").map((id) => id.trim());

const loadSelection = async ({
  layoutFile,
  catalogueFile,
  configFile,
}: {
  layoutFile?: string;
  catalogueFile?: string;
  configFile?: string;
}) => {
  if (Boolean(layoutFile) === Boolean(catalogueFile))
    throw new RangeError("Pass exactly one of --layout or --catalogue.");
  if (catalogueFile && configFile)
    throw new RangeError("--config applies to --layout; an edited catalogue owns its crop bounds.");
  return {
    layout: layoutFile ? schema.Layout.assert(JSON.parse(await readText(layoutFile))) : undefined,
    catalogue: catalogueFile
      ? schema.Catalogue.assert(JSON.parse(await readText(catalogueFile)))
      : undefined,
    options: configFile
      ? schema.Config.assert(JSON.parse(await readText(configFile))).crop
      : undefined,
  };
};

const sourceCatalogues = async ({
  layout,
  catalogue: savedCatalogue,
  source,
  sourceFile,
  options,
}: {
  layout?: Layout;
  catalogue?: Catalogue;
  source: Uint8Array;
  sourceFile: string;
  options?: Config["crop"];
}) => {
  const metadata = await sharp(source).metadata();
  if (savedCatalogue) {
    if (
      metadata.width !== savedCatalogue.source.width ||
      metadata.height !== savedCatalogue.source.height
    )
      throw new RangeError("The source dimensions do not match the saved catalogue.");
    return { metadata, planned: savedCatalogue, catalogue: savedCatalogue };
  }
  const planned = createCatalogue({
    layout: layout!,
    source: {
      id: layout!.id,
      uri: sourceFile,
      width: metadata.width!,
      height: metadata.height!,
      ...(options?.viewport ? { viewport: options.viewport } : {}),
    },
  });
  const catalogue = options?.detect
    ? await detectCatalogue({ source, catalogue: planned, options: options.detect })
    : planned;
  return { metadata, planned, catalogue };
};

const saveImages = async ({
  out,
  layout,
  savedCatalogue,
  source,
  sourceFile,
  options,
  size,
  kernel,
  ids,
}: {
  out: string;
  layout?: Layout;
  savedCatalogue?: Catalogue;
  source: Uint8Array;
  sourceFile: string;
  options?: Config["crop"];
  size?: typeof schema.CropSize.infer;
  kernel?: typeof schema.ResizeKernel.infer;
  ids?: readonly string[];
}) => {
  const name = encodeURIComponent(savedCatalogue?.atlasId ?? layout!.id);
  const format = options?.format ?? "png";
  const outputSize = size ?? options?.size;
  const outputKernel = kernel ?? options?.kernel;
  const {
    metadata,
    planned,
    catalogue: located,
  } = await sourceCatalogues({
    layout,
    catalogue: savedCatalogue,
    source,
    sourceFile,
    options,
  });
  const outputPaths = (images: Catalogue["images"]): [string, string][] =>
    images.flatMap((image) => [
      ...((ids ? ids.includes(image.id) : !image.children)
        ? [[image.id, `${name}/${encodeURIComponent(image.id)}.${format}`] as [string, string]]
        : []),
      ...(image.children ? outputPaths(image.children) : []),
    ]);
  const paths = new Map(outputPaths(located.images));
  const resolvedSize =
    typeof outputSize === "number" ? { width: outputSize, height: outputSize } : outputSize;
  const withOutputs = (data: Catalogue): Catalogue => {
    const images = (entries: Catalogue["images"]): Catalogue["images"] =>
      entries.map((entry) => ({
        ...entry,
        output: paths.get(entry.id),
        outputSize: paths.has(entry.id)
          ? (resolvedSize ??
            options?.sizes?.[entry.id] ?? { width: entry.crop.width, height: entry.crop.height })
          : undefined,
        ...(entry.children ? { children: images(entry.children) } : {}),
      }));
    return { ...data, source: { ...data.source, uri: sourceFile }, images: images(data.images) };
  };
  const catalogue = withOutputs(located);
  const crops = await cropImages({
    source,
    catalogue,
    format,
    size: outputSize,
    sizes: options?.sizes,
    kernel: outputKernel,
    ids,
  });
  const { storage } = defineFileSystemStorage({ base: out });
  createFile(`${out}/${name}.catalogue.json`, JSON.stringify(catalogue, null, 2));
  if (options?.detect && !savedCatalogue) {
    const expected = withOutputs(planned);
    createFile(`${out}/${name}.planned.catalogue.json`, JSON.stringify(expected, null, 2));
    createFile(
      `${out}/${name}.comparison.json`,
      JSON.stringify(compareCatalogues({ expected, actual: catalogue }), null, 2),
    );
  }
  for (const crop of crops)
    await storage.setItemRaw(`${name}/${encodeURIComponent(crop.id)}.${format}`, crop.bytes);
  return {
    directory: out,
    source: sourceFile,
    dimensions: { width: metadata.width, height: metadata.height },
    ...(outputSize === undefined ? {} : { outputSize }),
    catalogue: `${out}/${name}.catalogue.json`,
    images: crops.length,
  };
};

const outputOption = {
  type: "string | undefined",
  cli: "--out",
  description: "Output directory. Defaults to a new temporary directory per run.",
} as const;
const outputDirectory = (path?: string) =>
  path === undefined
    ? tempFileSystem.getFilePath(`imagegen-guide/${crypto.randomUUID()}`)
    : resolve(path);

const examples = {
  atlas,
  hands,
  mouths,
  mixed,
  icons,
  variants,
  wide,
  portrait,
  labels,
  nested,
  deep,
  "adventurer-animations": adventurerAnimations,
  "character-texture": characterTexture,
};
const names = Object.keys(examples) as (keyof typeof examples)[];
const templates = ["hands", "expressions", "footwear", "retail", "product"];
const $example = type.enumerated(...names);
const example = program({
  name: "imagegen-guide",
  version: manifest.version,
  cli: { default: "guide" },
  commands: {
    guide: {
      description:
        "Use --grid 4x4, --config sheet.json or --template hands --values input.json. Templates also accept a trusted Markdown path.",
      input: {
        out: outputOption,
        preset: { type: "'light' | 'dark' | undefined", cli: "--preset" },
        config: { type: "string | undefined", cli: "--config" },
        grid: { type: "string | undefined", cli: "--grid" },
        template: {
          type: "string | undefined",
          cli: "--template",
          description: `${templates.join(", ")} or a trusted Markdown file.`,
        },
        values: {
          type: "string | undefined",
          cli: "--values",
          description: "JSON inputs. Resolve image paths relative to this file.",
        },
        maxImages: { type: "string.integer.parse | undefined", cli: "--max-images" },
        example: {
          type: "string | undefined",
          description: names.join(", "),
          cli: "--example",
        },
      },
      run: async ({
        out: destination,
        preset,
        example,
        config: configFile,
        maxImages,
        grid,
        template,
        values,
      }) => {
        if ([grid, configFile, template, example].filter(Boolean).length > 1)
          throw new Error("Choose one of --grid, --config, --template or --example.");
        if (values && !template) throw new Error("--values requires --template.");
        const references: { name: string; path: string }[] = [];
        let selected: Config;
        if (template) {
          const file = templates.includes(template)
            ? new URL(
                `templates/${template}.md`,
                import.meta.resolve("imagegen-guide/package.json"),
              )
            : template;
          const render = await compilePrompt(
            await readText(typeof file === "string" ? file : fileURLToPath(file)),
          );
          const job = render(values ? JSON.parse(await readText(values)) : {});
          for (const { name, value } of job.references) {
            const path = resolve(dirname(values ?? "."), value);
            await sharp(path).metadata();
            references.push({ name, path });
          }
          if (!job.config) {
            if (maxImages || preset) throw new Error("Layout options require image-guide.");
            const out = outputDirectory(destination);
            const prompt = resolve(out, "prompt.txt");
            createFile(prompt, job.prompt);
            const request = resolve(out, "request.json");
            createFile(
              request,
              JSON.stringify({ prompt: job.prompt, images: references }, null, 2),
            );
            return { directory: out, prompt, request };
          }
          selected = job.config;
        } else if (grid) selected = resolveGuide({ grid });
        else if (configFile) selected = resolveGuide(JSON.parse(await readText(configFile)));
        else selected = schema.Config.assert(examples[$example.assert(example ?? "atlas")]);
        const config = schema.Config.assert({
          ...selected,
          appearance: {
            ...selected.appearance,
            preset: preset ?? selected.appearance?.preset ?? "light",
          },
        });
        const pageSize = maxImages ?? config.maxImages;
        const pages =
          pageSize === undefined
            ? [{ config, atlas: await createAtlas({ config }) }]
            : await createAtlasPages({ config, maxImages: pageSize });
        const out = outputDirectory(destination);
        const { storage } = defineFileSystemStorage({ base: out });
        const outputs = [];
        for (const page of pages) {
          const name = `${encodeURIComponent(
            pageSize === undefined ? (example ?? config.id) : page.config.id,
          )}-${config.appearance!.preset}`;
          const guide = await sharp(Buffer.from(page.atlas.schematic)).png().toBuffer();
          createFile(`${out}/${name}.svg`, page.atlas.schematic);
          await storage.setItemRaw(`${name}.guide.png`, guide);
          createFile(`${out}/${name}.layout.json`, JSON.stringify(page.atlas.layout, null, 2));
          createFile(`${out}/${name}.config.json`, JSON.stringify(page.config, null, 2));
          createFile(`${out}/${name}.prompt.txt`, page.atlas.prompt);
          const request = resolve(out, `${name}.request.json`);
          if (template) {
            const images = [
              { name: "layout guide", path: resolve(out, `${name}.guide.png`) },
              ...references,
            ];
            createFile(request, JSON.stringify({ prompt: page.atlas.prompt, images }, null, 2));
          }
          outputs.push({
            ...(template ? { request } : {}),
            schematic: `${out}/${name}.svg`,
            guide: `${out}/${name}.guide.png`,
            layout: `${out}/${name}.layout.json`,
            config: `${out}/${name}.config.json`,
            prompt: `${out}/${name}.prompt.txt`,
          });
        }
        if (pageSize === undefined) return { directory: out, ...outputs[0] };
        const manifest = resolve(out, `${encodeURIComponent(config.id)}.pages.json`);
        createFile(
          manifest,
          JSON.stringify(
            schema.GuideManifest.assert({
              id: config.id,
              pages: outputs.map((output, index) => ({
                id: pages[index]!.config.id,
                schematic: resolve(output.schematic),
                guide: resolve(output.guide),
                layout: resolve(output.layout),
                config: resolve(output.config),
                prompt: resolve(output.prompt),
              })),
            }),
            null,
            2,
          ),
        );
        return {
          directory: out,
          manifest,
          pages: outputs.length,
          ...(template ? { requests: outputs.map((page) => page.request) } : {}),
        };
      },
    },
    crop: {
      description: "Crop one source or a paged atlas from its saved guide manifest.",
      input: {
        layout: { type: "string | undefined", cli: "--layout" },
        catalogue: { type: "string | undefined", cli: "--catalogue" },
        manifest: { type: "string | undefined", cli: "--manifest" },
        sources: { type: "string | undefined", cli: "--sources" },
        source: { type: "string | undefined", cli: "--source" },
        config: {
          type: "string | undefined",
          cli: "--config",
          description: "Optional crop settings. Omit for planned bounds.",
        },
        size: { type: "string.integer.parse | undefined", cli: "--size" },
        kernel: { type: "string | undefined", cli: "--kernel" },
        ids: {
          type: "string | undefined",
          cli: "--ids",
          description: "Comma-separated image IDs. Default: all leaf images.",
        },
        out: outputOption,
      },
      run: async ({
        layout: layoutFile,
        catalogue: catalogueFile,
        manifest: manifestFile,
        sources: sourceFiles,
        source: sourceFile,
        config: configFile,
        size,
        kernel,
        ids,
        out: destination,
      }) => {
        const out = outputDirectory(destination);
        if (manifestFile) {
          if (layoutFile || catalogueFile || configFile || sourceFile || ids)
            throw new RangeError("--manifest uses --sources and the saved page configurations.");
          const manifest = schema.GuideManifest.assert(JSON.parse(await readText(manifestFile)));
          const sources = parseIds(sourceFiles) ?? [];
          if (sources.length === 0 || sources.length > manifest.pages.length)
            throw new RangeError(
              `Pass 1 to ${manifest.pages.length} source images in page order; found ${sources.length}.`,
            );
          const results = [];
          for (const [index, page] of manifest.pages.slice(0, sources.length).entries()) {
            const layout = schema.Layout.assert(JSON.parse(await readText(page.layout)));
            const config = schema.Config.assert(JSON.parse(await readText(page.config)));
            results.push(
              await saveImages({
                out,
                layout,
                source: await readBytes(sources[index]!),
                sourceFile: sources[index]!,
                options: config.crop,
                size: size === undefined ? undefined : schema.CropSize.assert(size),
                kernel: kernel === undefined ? undefined : schema.ResizeKernel.assert(kernel),
              }),
            );
          }
          return {
            directory: out,
            pages: results.length,
            totalPages: manifest.pages.length,
            images: results.reduce((count, result) => count + result.images, 0),
            catalogues: results.map((result) => result.catalogue),
            ...(manifest.pages[sources.length]
              ? { nextPage: manifest.pages[sources.length]!.id }
              : {}),
          };
        }
        if (!sourceFile || sourceFiles)
          throw new RangeError(
            "Pass --source with --layout or --catalogue; use --sources with --manifest.",
          );
        const { layout, catalogue, options } = await loadSelection({
          layoutFile,
          catalogueFile,
          configFile,
        });
        return saveImages({
          out,
          layout,
          savedCatalogue: catalogue,
          source: await readBytes(sourceFile),
          sourceFile,
          options,
          size: size === undefined ? undefined : schema.CropSize.assert(size),
          kernel: kernel === undefined ? undefined : schema.ResizeKernel.assert(kernel),
          ids: parseIds(ids),
        });
      },
    },
    gif: {
      description: "Animate a generated atlas from a layout or edited catalogue.",
      input: {
        layout: { type: "string | undefined", cli: "--layout" },
        catalogue: { type: "string | undefined", cli: "--catalogue" },
        source: { type: "string", required: true, cli: "--source" },
        config: {
          type: "string | undefined",
          cli: "--config",
          description: "Optional crop settings. Omit for planned bounds.",
        },
        ids: {
          type: "string | undefined",
          cli: "--ids",
          description: "Comma-separated frame IDs in playback order. Default: all leaves.",
        },
        delay: {
          type: "string.integer.parse = '100'",
          cli: "--delay",
          description: "Milliseconds per frame. Default: 100.",
        },
        loop: {
          type: "string.integer.parse = '0'",
          cli: "--loop",
          description: "Repeat count. Zero means forever.",
        },
        out: outputOption,
      },
      run: async ({
        layout: layoutFile,
        catalogue: catalogueFile,
        source: sourceFile,
        config: configFile,
        ids,
        delay,
        loop,
        out: destination,
      }) => {
        const {
          layout,
          catalogue: savedCatalogue,
          options,
        } = await loadSelection({
          layoutFile,
          catalogueFile,
          configFile,
        });
        const source = await readBytes(sourceFile);
        const { catalogue } = await sourceCatalogues({
          layout,
          catalogue: savedCatalogue,
          source,
          sourceFile,
          options,
        });
        const animation = await createGif({
          catalogue,
          source,
          frames: parseIds(ids),
          delay: schema.FrameDelay.assert(delay),
          loop: schema.Index.assert(loop),
        });
        const out = outputDirectory(destination);
        const gif = `${out}/${encodeURIComponent(catalogue.atlasId)}.gif`;
        await defineFileSystemStorage({ base: out }).storage.setItemRaw(basename(gif), animation);
        const metadata = await sharp(animation, { animated: true }).metadata();
        return {
          directory: out,
          gif,
          frames: metadata.pages,
          delay: metadata.delay,
          loop: metadata.loop,
        };
      },
    },
    regions: {
      description: "Save native foreground bounds before assigning image IDs.",
      input: {
        layout: { type: "string", required: true, cli: "--layout" },
        source: { type: "string", required: true, cli: "--source" },
        config: { type: "string | undefined", cli: "--config" },
        out: outputOption,
      },
      run: async ({
        layout: layoutFile,
        source: sourceFile,
        config: configFile,
        out: destination,
      }) => {
        const layout = schema.Layout.assert(JSON.parse(await readText(layoutFile)));
        const config = configFile
          ? schema.Config.assert(JSON.parse(await readText(configFile)))
          : undefined;
        const source = await readBytes(sourceFile);
        const metadata = await sharp(source).metadata();
        const catalogue = createCatalogue({
          layout,
          source: {
            id: layout.id,
            uri: sourceFile,
            width: metadata.width!,
            height: metadata.height!,
            ...(config?.crop?.viewport ? { viewport: config.crop.viewport } : {}),
          },
        });
        const regions = await detectRegions({ source, catalogue, options: config?.crop?.detect });
        const report = schema.DetectionReport.assert({ source: catalogue.source, regions });
        const out = outputDirectory(destination);
        createFile(`${out}/${layout.id}.regions.json`, JSON.stringify(report, null, 2));
        return {
          directory: out,
          regions: regions.length,
          largest: regions.toSorted((a, b) => b.area - a.area)[0],
          report: `${out}/${layout.id}.regions.json`,
        };
      },
    },
    mask: {
      description: "Save an edit mask with transparent crop regions and opaque surroundings.",
      input: {
        catalogue: { type: "string", required: true, cli: "--catalogue" },
        out: outputOption,
      },
      run: async ({ catalogue, out: destination }) => {
        const data = schema.Catalogue.assert(JSON.parse(await readText(catalogue)));
        const mask = await createMask({ catalogue: data });
        const out = outputDirectory(destination);
        await defineFileSystemStorage({ base: out }).storage.setItemRaw("mask.png", mask);
        return { directory: out, mask: `${out}/mask.png`, catalogue };
      },
    },
    overlay: {
      description: "Overlay saved crop boxes on a generated image for correction.",
      input: {
        source: { type: "string", required: true, cli: "--source" },
        catalogue: { type: "string", required: true, cli: "--catalogue" },
        stroke: { type: "string = '#ff00ff'", cli: "--stroke" },
        strokeWidth: { type: "string.numeric.parse = '2'", cli: "--stroke-width" },
        prompt: { type: "string | undefined", cli: "--prompt" },
        out: outputOption,
      },
      run: async ({ source, catalogue, stroke, strokeWidth, prompt, out: destination }) => {
        const data = schema.Catalogue.assert(JSON.parse(await readText(catalogue)));
        const leaves = (images: Catalogue["images"]): Catalogue["images"] =>
          images.flatMap((image) => (image.children ? leaves(image.children) : [image]));
        const image = await overlayImage({
          source: await readBytes(source),
          catalogue: data,
          style: schema.ImageStyle.assert({ stroke, strokeWidth }),
        });
        const out = outputDirectory(destination);
        await defineFileSystemStorage({ base: out }).storage.setItemRaw("overlay.png", image);
        createFile(
          `${out}/prompt.txt`,
          [
            ...(prompt ? [await readText(prompt)] : []),
            `Image 1 is the annotated atlas to correct; image 2 is its original schematic. The guide outlines use ${stroke}. Restore every named image (${leaves(
              data.images,
            )
              .map((image) => image.id)
              .join(
                ", ",
              )}) at the schematic's position and size. Keep all artwork inside its own rectangle. Correct missing or shifted images and blank strips; do not only erase the guide lines. Keep schematic labels outside image regions and remove the guide outlines from the final image.`,
          ].join("\n"),
        );
        return {
          directory: out,
          image: `${out}/overlay.png`,
          prompt: `${out}/prompt.txt`,
          catalogue,
        };
      },
    },
    compare: {
      description: "Report exact pixel differences between planned and detected leaf bounds.",
      input: {
        expected: { type: "string", required: true, cli: "--expected" },
        actual: { type: "string", required: true, cli: "--actual" },
        out: {
          ...outputOption,
          description: "Report file. Defaults to comparison.json in a new temporary directory.",
        },
      },
      run: async ({ expected, actual, out: destination }) => {
        const comparison = compareCatalogues({
          expected: schema.Catalogue.assert(JSON.parse(await readText(expected))),
          actual: schema.Catalogue.assert(JSON.parse(await readText(actual))),
        });
        const directory = outputDirectory(destination && dirname(destination));
        const out = destination ? resolve(destination) : resolve(directory, "comparison.json");
        createFile(out, JSON.stringify(comparison, null, 2));
        return {
          directory,
          images: comparison.images.length,
          exact: comparison.images.filter((image) =>
            Object.values(image.delta).every((value) => value === 0),
          ).length,
          maxDelta: Math.max(
            ...comparison.images.flatMap((image) => Object.values(image.delta).map(Math.abs)),
          ),
          report: out,
        };
      },
    },
  },
});

await example.main();
