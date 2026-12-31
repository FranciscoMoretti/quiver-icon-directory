import { resolve } from "node:path";
import { readDirectory } from "./read";
const args = process.argv.slice(2);
const strict = args.includes("--release");
const input =
  args.find((a) => !a.startsWith("--")) ??
  resolve(import.meta.dir, "example/v1/index.json");
for await (const { library, mapping, missing, shared } of readDirectory(input)) {
  const matches = Object.keys(mapping).length;
  console.log(
    `${library.name} (${library.revision}) · ${library.count} icons · ${matches}/${matches + missing.length} required names`
  );
  if (missing.length) console.log("Missing", missing.join(", "));
  for (const names of shared) console.log("Review shared artwork", names.join(", "));
  if (strict && missing.length) process.exitCode = 1;
}
