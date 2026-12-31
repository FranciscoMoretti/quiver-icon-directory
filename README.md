# Quiver icon directory for ChatJS

Proposed format for adding **Kantik** to ChatJS Create. Quiver hosts two static JSON files. ChatJS handles the Appearance picker, live preview, shadcn integration and generated React components.

## Which icons?

Cover the **61 required Lucide names** in [targets.json](targets.json). The 49 optional names can follow later. The Kantik export we checked resolves **48/61** with [21 aliases](kantik-aliases.json). Review the [13 gaps](kantik-missing.json) for existing equivalents before drawing new icons.

## What to serve

- [`/v1/index.json`](example/v1/index.json) lists each library’s ID, name, revision and SVG count, excluding aliases.
- [`/v1/{id}-{revision}.json`](example/v1/demo-r1.json) contains the matching ID and revision, complete SVG strings keyed by kebab-case name, and optional aliases. For example, `"plus": "add"` maps Lucide’s `Plus` to `add.svg`. Each alias points directly to an icon.

Use [static monochrome SVGs](svg.ts) with a zero-origin `viewBox` and `currentColor` or `none`. Serve public HTTPS JSON with CORS, under 5 MB per file. Publish each new revision before updating the index. Keep old revisions available.

## Verify locally

```sh
bun install --frozen-lockfile
bun test
bun ./validate.ts example/v1/index.json
```

The demo covers 3/61. For Kantik, put your SVGs in a flat `kantik-svg/` folder and update the aliases.

```sh
bun ./publish.ts kantik Kantik ./kantik-svg out/v1 kantik-aliases.json
bun ./validate.ts out/v1/index.json --release
```

The exporter only writes local files. The release check fails if any required name is missing. Review the glyphs visually. Sunday can join the same index later with its own aliases and the same coverage check.

**Send back** the index and pinned revision URLs, coverage results, and terms for preview, redistribution in generated apps and attribution.
