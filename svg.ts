import { SaxesParser } from "saxes";

// A deliberately small subset of monochrome Quiver exports. Rebuild the
// artwork from geometry rather than interpolating untrusted XML into TSX.
const number = /^-?(?:\d+\.?\d*|\.\d+)$/;
const geometry: Record<string, RegExp> = {
  d: /^[Mm][MmLlHhVvCcSsQqTtAaZzEe0-9.,+\s-]+$/,
  x: number,
  y: number,
  cx: number,
  cy: number,
  r: number,
  rx: number,
  ry: number,
  width: number,
  height: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
};
const paint: Record<string, RegExp> = {
  stroke: /^(?:black|#000(?:000)?|currentColor|none)$/i,
  fill: /^(?:black|#000(?:000)?|currentColor|none)$/i,
  "stroke-width": number,
  "stroke-linecap": /^(?:round|square|butt)$/,
  "stroke-linejoin": /^(?:round|miter|bevel)$/,
  "stroke-miterlimit": number,
};
const shapes = new Set(["path", "rect", "ellipse", "circle", "line"]);
export function normalizeSvg(xml: string) {
  const parser = new SaxesParser();
  const stack: Record<string, string>[] = [];
  const parts: string[] = [];
  const nodes: { tag: string; attrs: Record<string, string> }[] = [];
  let width = 0;
  let height = 0;
  const reject = () => {
    throw new Error("Expected static monochrome SVG geometry");
  };
  parser.on("doctype", reject);
  parser.on("cdata", reject);
  parser.on("processinginstruction", reject);
  parser.on("text", (value) => {
    if (value.trim()) reject();
  });
  parser.on("opentag", ({ name, attributes }) => {
    const root = stack.length === 0;
    if (root) {
      if (name !== "svg") reject();
      const viewBox = attributes.viewBox
        ?.trim()
        .split(/[\s,]+/)
        .map(Number);
      if (
        !viewBox ||
        viewBox.length !== 4 ||
        viewBox[0] !== 0 ||
        viewBox[1] !== 0 ||
        !viewBox.slice(2).every((n) => Number.isFinite(n) && n > 0)
      ) {
        throw new Error("Expected viewBox='0 0 width height'");
      }
      width = viewBox[2];
      height = viewBox[3];
    } else if (name !== "g" && !shapes.has(name)) reject();
    const attrs: Record<string, string> = {
      ...(stack.at(-1) ?? { fill: "currentColor" }),
    };
    for (const [key, value] of Object.entries(attributes)) {
      if (key === "id" || (root && ["viewBox", "xmlns", "width", "height"].includes(key)))
        continue;
      const rule = Object.hasOwn(paint, key)
        ? paint[key]
        : shapes.has(name) && Object.hasOwn(geometry, key)
          ? geometry[key]
          : null;
      if (!rule?.test(value) || (key !== "d" && value.length > 32))
        throw new Error(`Unsupported SVG attribute: ${key}`);
      attrs[key] =
        (key === "stroke" || key === "fill") && value !== "none" ? "currentColor" : value;
    }
    stack.push(attrs);
    if (shapes.has(name)) {
      if (
        name === "path" &&
        (!attrs.d || attrs.d.length > 32768 || !/[0-9]/.test(attrs.d))
      )
        reject();
      if (name === "circle" && !(Number(attrs.r) > 0)) reject();
      if (name === "ellipse" && !(Number(attrs.rx) > 0 && Number(attrs.ry) > 0)) reject();
      if (name === "rect" && !(Number(attrs.width) > 0 && Number(attrs.height) > 0))
        reject();
      if (
        name === "line" &&
        Number(attrs.x1 ?? 0) === Number(attrs.x2 ?? 0) &&
        Number(attrs.y1 ?? 0) === Number(attrs.y2 ?? 0)
      )
        reject();
      nodes.push({
        tag: name,
        attrs: Object.fromEntries(
          Object.entries(attrs).map(([key, value]) => [
            key.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase()),
            value,
          ])
        ),
      });
      const fields = Object.entries(attrs)
        .map(([k, v]) => `${k}="${v}"`)
        .join(" ");
      parts.push(`<${name} ${fields}/>`);
    }
  });
  parser.on("closetag", () => {
    stack.pop();
  });
  parser.write(xml).close();
  if (!parts.length || parts.length > 128 || width > 4096 || height > 4096) reject();
  return { width, height, shapes: nodes, body: parts.join("") };
}
