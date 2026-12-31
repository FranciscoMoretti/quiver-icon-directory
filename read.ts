import { dirname, resolve } from "node:path";
import { directory, filename, readCollection } from "./contract";
const limit = 5_000_000;
async function load(file: string): Promise<unknown> {
  if (/^https?:\/\//.test(file)) {
    const url = new URL(file);
    if (
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      (url.protocol !== "https:" &&
        !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    )
      throw new Error("Use public HTTPS or a local development server");
    const response = await fetch(url, {
      redirect: "error",
      credentials: "omit",
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok || !response.body)
      throw new Error(`${file} returned ${response.status}`);
    const reader = response.body.getReader();
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let bytes = 0,
      text = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > limit) {
        await reader.cancel();
        throw new Error(`${file} exceeds 5 MB`);
      }
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  }
  const local = Bun.file(file);
  if (local.size > limit) throw new Error(`${file} exceeds 5 MB`);
  return local.json();
}

export async function* readDirectory(input: string) {
  const index = directory.parse(await load(input));
  for (const library of index.libraries) {
    const target = /^https?:\/\//.test(input)
      ? new URL(filename(library), input).href
      : resolve(dirname(input), filename(library));
    yield { library, ...readCollection(library, await load(target)) };
  }
}
