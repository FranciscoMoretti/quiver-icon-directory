import { z } from "zod";
import { normalizeSvg } from "./svg";
import targets from "./targets.json";

const slug = z
  .string()
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const entry = z.object({
  id: slug.max(48),
  name: z.string().trim().min(1).max(60),
  revision: z.string().regex(/^[a-z0-9]{1,48}$/),
  count: z.number().int().positive(),
});
export type Entry = z.infer<typeof entry>;
export const filename = ({ id, revision }: Entry) => `${id}-${revision}.json`;

export const directory = z.object({
  version: z.literal(1),
  libraries: z
    .array(entry)
    .min(1)
    .refine(
      (libs) => new Set(libs.map((lib) => lib.id)).size === libs.length,
      "Each library needs a unique id"
    ),
});

const collection = z.object({
  id: entry.shape.id,
  revision: entry.shape.revision,
  icons: z.record(slug, z.string().min(1).max(128000)),
  aliases: z.record(slug, slug).default({}),
});
export type Collection = z.infer<typeof collection>;

export function readCollection(library: Entry, input: unknown) {
  const data = collection.parse(input);
  if (library.id !== data.id || library.revision !== data.revision)
    throw new Error("Collection identity differs from its index entry");
  if (Object.keys(data.icons).length !== library.count)
    throw new Error("Count must equal the number of source icons");
  for (const [alias, key] of Object.entries(data.aliases)) {
    if (!Object.hasOwn(data.icons, key))
      throw new Error(`Missing source icon for ${alias}: ${key}`);
  }
  const icons = Object.fromEntries(
    Object.entries(data.icons).map(([key, svg]) => {
      try {
        return [key, normalizeSvg(svg)] as const;
      } catch (cause) {
        throw new Error(`Invalid SVG for ${key}`, { cause });
      }
    })
  );
  const mapping: Record<string, string> = {};
  const missing: string[] = [];
  const reused = new Map<string, string[]>();
  for (const [name, slug] of Object.entries(targets.required)) {
    const key = Object.hasOwn(data.aliases, slug) ? data.aliases[slug] : slug;
    if (!Object.hasOwn(icons, key)) {
      missing.push(slug);
      continue;
    }
    mapping[name] = key;
    const icon = icons[key];
    const fingerprint = JSON.stringify([icon.width, icon.height, icon.body]);
    const names = reused.get(fingerprint) ?? [];
    names.push(slug);
    reused.set(fingerprint, names);
  }
  return {
    icons,
    mapping,
    missing,
    shared: [...reused.values()].filter((names) => names.length > 1),
  };
}
