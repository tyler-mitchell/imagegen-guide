import { resolveGuide, schema, type Config } from "./schema.ts";

/** Compile trusted Markdown once. Resolve each run's inputs independently. */
export async function compilePrompt(source: string) {
  const { compile } = await import("markdown-template");
  const document = compile(source);
  const header = schema.PromptHeader.assert(document.frontmatter ?? {});
  const guide = header["image-guide"] && resolveGuide(header["image-guide"]);
  const names = header.references ?? [];
  if (new Set(names).size !== names.length) throw new RangeError("Duplicate image reference name.");
  return (values: Record<string, unknown> = {}) => {
    const input = schema.PromptValues.assert(document.input?.assert(values) ?? values);
    const references = names.map((name) => {
      const value = input[name];
      if (!schema.Reference.allows(value)) throw new TypeError(`Missing image reference: ${name}`);
      return { name, value };
    });
    // Number by actual attachment order. Never interpolate local paths into the legend.
    const images = [...(guide ? ["layout guide"] : []), ...names];
    const prompt = [
      guide?.prompt,
      ...images.map((name, index) => `Image ${index + 1}: ${name}`),
      document.renderValidated(input).trim(),
    ]
      .filter(Boolean)
      .join("\n");
    const config: Config | undefined = guide && { ...guide, prompt };
    return { config, prompt, references };
  };
}
