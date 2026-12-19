import { fileURLToPath } from "node:url";
import { defineFileSystemStorage } from "package-management";
import { expect, expectTypeOf, test } from "vite-plus/test";
import { compilePrompt, createAtlas, resolveGuide } from "./index.ts";

test("grid shorthand produces named cells in reading order", async () => {
  const atlas = await createAtlas({ config: { grid: "4x4" } });
  expect(atlas.imageIds).toHaveLength(16);
  expect(atlas.layout.cells[15].cell).toEqual({ x: 1152, y: 1152, width: 384, height: 384 });
  const pair = await createAtlas({ config: { grid: "2x1", cells: ["open", "closed"] } });
  expectTypeOf(pair.imageIds).items.toEqualTypeOf<"open" | "closed">();
  expect(pair.imageIds).toEqual(["open", "closed"]);
  expect(() => resolveGuide({ grid: "2x2", cells: ["one"] })).toThrow("needs 4 cells");
  expect(() => resolveGuide({ grid: "2x1", cells: ["one", "one"] })).toThrow("unique");
});

const templates = defineFileSystemStorage({
  base: fileURLToPath(new URL("../templates/", import.meta.url)),
});
const template = async (name: string) => compilePrompt((await templates.readFile(`${name}.md`))!);

test("the same template renders independent casts without leaking paths", async () => {
  const render = await template("hands");
  const values = { sculpt: "grip.png", figure: "actor.png" };
  const first = render(values);
  const next = render({ ...values, side: "left", finish: "matte" });
  expect(first.references.map(({ value }) => value)).toEqual(["actor.png", "grip.png"]);
  expect(first.prompt).toContain("Image 2: figure");
  expect(first.prompt).toContain("right hands");
  expect(first.prompt).not.toContain("actor.png");
  expect(next.prompt).toContain("left hands");
  expect(next.prompt).toContain("matte");
  expect(() => render({ figure: "x" })).toThrow("sculpt");
  expect((await createAtlas({ config: first.config! })).imageIds).toHaveLength(12);
});

test("single images have no guide attachment and values stay literal", async () => {
  const render = await template("product");
  const job = render({ shape: "a.png", finish: "b.png", subject: "{{ toy }}" });
  expect(job.config).toBeUndefined();
  expect(job.prompt).toContain("Image 1: shape");
  expect(job.prompt).toContain("{{ toy }}");
  expect(() => render({ shape: "", finish: "b", subject: "toy" })).toThrow("shape");
});

test("sticker and product family templates produce different output contracts", async () => {
  const stickers = (await template("expressions"))({
    head: "one",
    artwork: "two",
    disposition: "cheerful",
  });
  const family = (await template("retail"))({
    branding: "one",
    packageShape: "two",
    brand: "Bubbles",
    product: "soda",
  });
  expect(stickers.config?.output?.transparentCrops).toBe(true);
  expect(family.prompt).toContain("1996");
  expect(family.config?.cells).toHaveLength(6);
});
