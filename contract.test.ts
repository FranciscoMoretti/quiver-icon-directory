import { expect, test } from "bun:test";
import { directory, readCollection, filename } from "./contract";
import index from "./example/v1/index.json";
import collection from "./example/v1/demo-r1.json";
import targets from "./targets.json";
const entry = directory.parse(index).libraries[0];
test("both Lucide slugs and aliases resolve", () => {
  expect(filename(entry)).toBe("demo-r1.json");
  const { missing, mapping } = readCollection(entry, collection);
  expect(mapping).toEqual({ Plus: "add", ArrowUp: "arrow-up", Search: "search" });
  expect(missing.length).toBe(58);
});
test("a full set covers required names and flags reused artwork", () => {
  const icons = Object.fromEntries(
    Object.values(targets.required).map((n) => [n, collection.icons.add])
  );
  const report = readCollection(
    { ...entry, count: 61 },
    { ...collection, icons, aliases: {} }
  );
  expect(report.missing).toEqual([]);
  expect(report.shared[0]).toHaveLength(61);
});
test("reject version and identity drift, duplicate IDs, bad counts and dangling aliases", () => {
  expect(() => directory.parse({ ...index, libraries: [entry, entry] })).toThrow();
  expect(() => directory.parse({ ...index, version: 2 })).toThrow();
  for (const update of [{ revision: "r2" }, { id: "other" }, { count: 2 }])
    expect(() => readCollection({ ...entry, ...update }, collection)).toThrow();
  expect(() =>
    readCollection(entry, { ...collection, aliases: { plus: "missing" } })
  ).toThrow();
});
test("reject unsafe or empty geometry", () => {
  for (const inner of [
    '<image href="https://example.org"/>',
    "<script/>",
    "<path/>",
    '<path d="M1 2" onload="bad"/>',
    "<rect/>",
  ]) {
    const icons = { ...collection.icons, add: `<svg viewBox="0 0 24 24">${inner}</svg>` };
    expect(() => readCollection(entry, { ...collection, icons })).toThrow(/Invalid SVG/);
  }
});

import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { prepareLibrary, publish } from "./publish";
import { readDirectory } from "./read";
test("publishing a new revision preserves prior URLs and other libraries", async () => {
  const dir = await mkdtemp(join(tmpdir(), "icon-directory-"));
  try {
    const first = prepareLibrary("demo", "Demo", collection.icons, collection.aliases);
    await publish(dir, first);
    const file = join(dir, filename(first.entry));
    const original = await readFile(file, "utf8");
    await publish(dir, first);
    await publish(dir, prepareLibrary("other", "Other", collection.icons));
    const next = prepareLibrary(
      "demo",
      "Demo",
      { ...collection.icons, check: collection.icons.search },
      collection.aliases
    );
    await publish(dir, next);
    expect(await readFile(file, "utf8")).toBe(original);
    const libraries = await Array.fromAsync(readDirectory(join(dir, "index.json")));
    expect(libraries.map((lib) => lib.library.id)).toEqual(["demo", "other"]);
    expect(libraries[0].library.revision).toBe(next.entry.revision);
    expect(next.entry.revision).not.toBe(first.entry.revision);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
