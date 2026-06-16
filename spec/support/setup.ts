/**
 * Vitest bootstrap.
 *
 * The specs use a global `window.pedigreejs` namespace plus jQuery (`$`) and
 * `d3`. The rendering core is a jQuery-free ES module with no global namespace,
 * so this file builds that surface by importing the modules directly. A few
 * function names are aliased for the specs:
 *
 *   pedigree_util.overlap            -> utils.horizontalOverlap
 *   pedigreejs.check_ptr_link_clashes-> pedigree.checkPartnerLinkClashes
 *   io.readBoadiceaV4(str)           -> readBoadiceaV4(str, version=4)
 */
import './svg-polyfill.ts'
import * as utils from '../../src/utils.ts'
import * as io from '../../src/io.ts'
import * as canrisk from '../../src/canrisk_file.ts'
import { build, rebuild, checkPartnerLinkClashes } from '../../src/pedigree.ts'
import * as d3 from 'd3'
import jQuery from 'jquery'

// pedigreejs_utils: delegate every export live (so `roots` reflects the current
// value after build/rebuild), plus the `overlap` alias the specs use.
const pedigreejs_utils: Record<string, unknown> = {
    overlap: utils.horizontalOverlap,
}
for (const key of Object.keys(utils)) {
    Object.defineProperty(pedigreejs_utils, key, {
        get: () => (utils as Record<string, unknown>)[key],
        enumerable: true,
    })
}

const pedigreejs = {
    build,
    rebuild,
    check_ptr_link_clashes: checkPartnerLinkClashes,
}

const pedigreejs_io = {
    ...io,
    readBoadiceaV4: (lines: string, version = 4) => io.readBoadiceaV4(lines, version),
}

;(window as unknown as { pedigreejs: unknown }).pedigreejs = {
    pedigreejs,
    pedigreejs_utils,
    pedigreejs_io,
    pedigreejs_canrisk_file: canrisk,
}

// Globals the specs rely on directly.
;(globalThis as Record<string, unknown>).d3 = d3
;(globalThis as Record<string, unknown>).$ = jQuery
;(window as unknown as { $: unknown }).$ = jQuery
