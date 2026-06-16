# Tests

Vitest specs for the rendering core live in `javascripts/pedigree.spec.js`.

## Running

```
npm install
npm test
npm run test:watch
```

## Setup

Tests run under `jsdom`. Since jsdom has no SVG geometry,
`support/svg-polyfill.ts` shims the bits the render/zoom path needs
(`SVGSVGElement` width/height/viewBox `baseVal`, `getBBox`). `support/setup.ts`
exposes the `window.pedigreejs.*` namespace plus the `$` (jQuery) and `d3`
globals the specs use.

## Scope

The suite covers rendering, dataset validation, connectivity, file import
(BOADICEA v4, CanRisk v2, linkage) and utilities.
