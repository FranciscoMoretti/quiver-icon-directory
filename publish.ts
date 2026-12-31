import { createHash, randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { directory, filename, readCollection } from "./contract";
import type { Collection } from "./contract";

export function prepareLibrary(
  id: string,
  name: string,
  icons: Collection["icons"],
  aliases: Collection["aliases"] = {}
) {
  const data = { id, icons, aliases };
  const revision = createHash("sha256")
    .update(JSON.stringify(data))
    .digest("hex")
    .slice(0, 16);
  const entry = { id, name, revision, count: Object.keys(icons).length };
  const payload = { id, revision, icons, aliases };
  directory.parse({ version: 1, libraries: [entry] });
  const { missing } = readCollection(entry, payload);
  const bytes = JSON.stringify(payload);
  if (Buffer.byteLength(bytes) > 5_000_000) throw new Error("Collection exceeds 5 MB");
  return { entry, payload, missing };
}

// Update one library at a time. Keep all old snapshot files on disk.
export async function publish(
  folder: string,
  prepared: ReturnType<typeof prepareLibrary>
) {
  const { entry, payload } = prepared;
  const index = join(folder, "index.json");
  await mkdir(folder, { recursive: true });
  const current = (await Bun.file(index).exists())
    ? directory.parse(await Bun.file(index).json()).libraries
    : [];
  const libraries = [...current.filter((x) => x.id !== entry.id), entry].sort((a, b) =>
    a.id.localeCompare(b.id)
  );
  const next = directory.parse({ version: 1, libraries });
  const target = join(folder, filename(entry));
  const content = JSON.stringify(payload);
  try {
    await writeFile(target, content, { flag: "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
    if ((await readFile(target, "utf8")) !== content)
      throw new Error("Refusing to replace immutable snapshot " + target);
  }
  const temp = index + "." + randomUUID();
  await writeFile(temp, JSON.stringify(next, null, 2) + "\n");
  await rename(temp, index);
}

if (import.meta.main) {
  const [id, name, source, output, aliasesFile] = process.argv.slice(2);
  if (!id || !name || !source || !output)
    throw new Error(
      "Usage: bun publish.ts <id> <name> <svg-folder> <output-folder> [aliases.json]"
    );
  const icons: Record<string, string> = Object.create(null);
  const files = (await readdir(source, { withFileTypes: true }))
    .filter((f) => f.isFile() && f.name.endsWith(".svg"))
    .map((f) => f.name)
    .sort();
  for (const file of files)
    icons[file.slice(0, -4)] = await readFile(join(source, file), "utf8");
  const aliases = aliasesFile ? await Bun.file(aliasesFile).json() : {};
  const prepared = prepareLibrary(id, name, icons, aliases);
  await publish(output, prepared);
  console.log("Wrote", filename(prepared.entry), "and index.json locally.");
  if (prepared.missing.length) console.log("Missing", prepared.missing.join(", "));
}
