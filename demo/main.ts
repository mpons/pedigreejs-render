// @ts-ignore
import pedigree from '@/index.ts'
import type {Options, PedigreeDatasetNode} from '@/index.ts'

const dataset: PedigreeDatasetNode[] = [{
    "famid": "undefined",
    "display_name": "Me",
    "proband": true,
    "name": "P1",
    "sex": "F",
    "status": "0",
    "father": "P2",
    "mother": "P3",
    "isUiSelected": true
}, {
    "famid": "undefined",
    "display_name": "My father",
    "proband": false,
    "name": "P2",
    "sex": "M",
    "status": "0",
    "ashkenazi": false
}, {
    "famid": "undefined",
    "display_name": "My mother",
    "proband": false,
    "name": "P3",
    "sex": "F",
    "status": "0"
}, {
    "famid": "undefined",
    "display_name": "Partner 1",
    "proband": false,
    "name": "P4",
    "sex": "M",
    "status": "0",
    "ashkenazi": false
}, {
    "famid": "undefined",
    "display_name": "Daughter 1",
    "proband": false,
    "name": "P5",
    "sex": "F",
    "status": "0",
    "father": "P4",
    "mother": "P1"
}, {
    "famid": "undefined",
    "display_name": "Son 2",
    "proband": false,
    "name": "P6",
    "sex": "M",
    "status": "0",
    "father": "P4",
    "mother": "P1"
}] as PedigreeDatasetNode[]

// Name of the currently selected node. `dataset` above is the pristine source
// of truth and is never mutated; selection is the only state we carry across
// rebuilds.
let selectedName = 'P1'

const options: Options = {
    hostElementId: 'pedigree',
    width: 600,
    height: 400,
    symbol_size: 30,
    hasBorder: false,
    zoomIn: 0.5,
    zoomOut: 1.5,
    zoomSrc: ['wheel'],
    highlightSelected: true,
    // Demo of the nodeClick callback: clicking a node selects it, which moves
    // the highlight ring (and re-centers the zoom) on the next render.
    nodeClick: (node) => {
        selectedName = node.name
        render()
    },
}

function render() {
    const fresh = structuredClone(dataset)
    fresh.forEach((n) => {
        n.isUiSelected = n.name === selectedName
    })
    options.dataset = pedigree.processPed(fresh)
    pedigree.rebuild(options)
}

render()
