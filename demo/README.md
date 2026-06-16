# Demo

A self-contained minimal example that renders a simple pedigree tree — a
proband, her parents, and her two children — into a host `div`.

Files:

- `index.html` — minimal page with the `#pedigree` target div.
- `main.ts` — defines a tiny dataset and calls `pedigree.build(...)`.
- `vite.config.ts` — standalone dev-server config that resolves the library
  straight from `../src` (so the demo always reflects the current source).

## Run

From the repository root, install dependencies once, then start the demo dev
server:

```
npm install
npm run demo
```

Vite prints a local URL (e.g. `http://localhost:5173`). Open it in a browser
to see the rendered tree. The server hot-reloads on changes to `demo/` or
`src/`.

No separate build step is needed — `npm run demo` serves the TypeScript
directly. (To build the publishable library bundle instead, use
`npm run build`, which is unrelated to the demo.)
