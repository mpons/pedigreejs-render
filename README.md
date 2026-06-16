# pedigreejs-render

A TypeScript rendering engine for pedigree trees. Given options and a dataset it
renders a pedigree into a host-provided HTML element. It is a fork of
[pedigreejs](https://ccge-boadicea.github.io/pedigreejs/) reduced to the
rendering core, for embedding in other TypeScript apps.

## Install

This package ships d3 as a **peer dependency**. It is not bundled. The host
app must provide a compatible d3 alongside this library:

```
npm install pedigreejs-render d3
```

d3 v7 (`^7.9.0`) is required. Keeping d3 external avoids shipping a duplicate
copy in case the host app is already using it.

## Build

Built with Vite into an ES module under `dist/`:

```
npm install
npm run build
```

## Demo

A minimal runnable example lives in [`demo/`](demo/) — it renders a small tree
(proband, parents and children) into a host `div`. From the repository root:

```
npm install
npm run demo
```

Vite prints a local URL (e.g. `http://localhost:5173`); open it in a browser.
The demo is served straight from `src/` and hot-reloads on changes. See
[demo/README.md](demo/README.md) for details.

## Test

```
npm test
```

See [spec/README.md](spec/README.md) for the test setup.

## License

GPL-3.0-or-later, as per GPL, inheriting the license from pedigreejs.

## Publication

Original project published as:
pedigreejs: a web-based graphical pedigree editor. Carver T, et al.
[Bioinformatics, Volume 34, Issue 6, 15 March 2018](http://dx.doi.org/10.1093/bioinformatics/btx705).
