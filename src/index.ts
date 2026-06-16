/**
/* © 2023 University of Cambridge
/* SPDX-FileCopyrightText: 2023 University of Cambridge
/* SPDX-License-Identifier: GPL-3.0-or-later
**/

import { build, rebuild } from './pedigree.ts';
import {
    loadData,
    processPed,
    readBoadiceaV4,
    readCanRiskFile,
    readLinkage,
} from './io.ts';
import {
    btnZoom,
    getBounds,
    getDimensions,
    scaleToFit,
    zoomTo,
    zoomToSelected,
} from './zoom.ts';
import * as utils from './utils.ts';

export type { Options } from './models/Options.ts';
export type { PedigreeDatasetNode } from './models/PedigreeDatasetNode.ts';

const pedigree = {
    build,
    rebuild,

    // I/O — parse host-provided file content into a dataset
    processPed,
    loadData,
    readBoadiceaV4,
    readCanRiskFile,
    readLinkage,

    // zoom / focus
    scaleToFit,
    zoomTo,
    zoomToSelected,
    btnZoom,
    getBounds,
    getDimensions,

    utils,
};

export default pedigree;
