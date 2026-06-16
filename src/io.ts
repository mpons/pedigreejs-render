/**
 /* © 2023 University of Cambridge
 /* SPDX-FileCopyrightText: 2023 University of Cambridge
 /* SPDX-License-Identifier: GPL-3.0-or-later
 **/
// pedigree data parsers
import * as utils from './utils.ts';
import {readCanRisk, cancers, genetic_test1, pathology_tests} from './canrisk_file.ts';
import {PedigreeDatasetNode} from "@/models/PedigreeDatasetNode.ts";
import {Options} from "@/models/Options.ts";
import {getAllChildren, makeId} from "./utils.ts";

function canrisk_validation(opts: Options) {
    (opts.dataset || []).forEach((p: any) => {
        if (!p.hidden && p.sex === 'M' && !utils.isProband(p)) {
            if (p[cancers['breast_cancer2']]) {
                console.warn(
                    'Male family member (' + p.display_name + ') with contralateral breast cancer found. ' +
                    'The second breast cancer is ignored by risk models.'
                );
                delete p[cancers['breast_cancer2']];
            }
        }
    });
}

/** Read and load pedigree data string into opts.dataset. Returns optional risk factors header. */
export function loadData(d: string, opts: Options): unknown {
    if (opts.DEBUG) console.log(d);
    let risk_factors;
    if (d.indexOf("BOADICEA import pedigree file format 4.0") === 0) {
        opts.dataset = readBoadiceaV4(d, 4);
        canrisk_validation(opts);
    } else if (d.indexOf("BOADICEA import pedigree file format 2.0") === 0) {
        opts.dataset = readBoadiceaV4(d, 2);
        canrisk_validation(opts);
    } else if (d.indexOf("##") === 0 && d.indexOf("CanRisk") !== -1) {
        const canrisk_data = readCanRiskFile(d);
        risk_factors = canrisk_data[0];
        opts.dataset = canrisk_data[1] as PedigreeDatasetNode[];
        canrisk_validation(opts);
    } else {
        try {
            const ped = JSON.parse(d);
            let to_process = true;
            for (let i = 0; i < ped.length; i++) {
                if (ped[i].top_level) {
                    to_process = false;
                }
            }
            opts.dataset = (to_process ? processPed(ped) : ped);
        } catch (err) {
            opts.dataset = readLinkage(d);
        }
    }
    utils.validatePedigree(opts);
    return risk_factors;
}

//
// https://www.cog-genomics.org/plink/1.9/formats#ped
// https://www.cog-genomics.org/plink/1.9/formats#fam
export function readLinkage(boadicea_lines: string) {
    const lines = boadicea_lines.trim().split('\n');
    const ped: any[] = [];
    let famid;
    for (let i = 0; i < lines.length; i++) {
        const attr = lines[i].trim().split(/\s+/).map((val) => val.trim());
        if (attr.length < 5)
            throw new Error('unknown format');
        const sex = (attr[4] === '1' ? 'M' : (attr[4] === '2' ? 'F' : 'U'));
        const indi: any = {
            'famid': attr[0],
            'display_name': attr[1],
            'name': attr[1],
            'sex': sex
        };
        if (attr[2] !== "0") indi.father = attr[2];
        if (attr[3] !== "0") indi.mother = attr[3];

        if (typeof famid != 'undefined' && famid !== indi.famid) {
            console.error('multiple family IDs found only using famid = ' + famid);
            break;
        }
        if (attr[5] === "2") indi.affected = 2;
        if (attr.length > 6) {
            indi.alleles = "";
            for (let j = 6; j < attr.length; j += 2) {
                indi.alleles += attr[j] + "/" + attr[j + 1] + ";";
            }
        }

        ped.unshift(indi);
        famid = attr[0];
    }
    return processPed(ped);
}

export function readCanRiskFile(boadicea_lines: string) {
    const [hdr, ped] = readCanRisk(boadicea_lines);
    try {
        return [hdr, processPed(ped)];
    } catch (e) {
        console.error(e);
        return [hdr, ped];
    }
}

// read boadicea format v4 & v2
export function readBoadiceaV4(boadicea_lines: string, version: number) {
    const lines = boadicea_lines.trim().split('\n');
    const ped: any[] = [];
    for (let i = 2; i < lines.length; i++) {
        const attr = lines[i].trim().split(/\s+/).map((val) => val.trim());
        if (attr.length > 1) {
            const indi: any = {
                'famid': attr[0],
                'display_name': attr[1],
                'name': attr[3],
                'sex': attr[6],
                'status': attr[8]
            };
            if (attr[2] === "1") indi.proband = true;
            if (attr[4] !== "0") indi.father = attr[4];
            if (attr[5] !== "0") indi.mother = attr[5];
            if (attr[7] !== "0") indi.mztwin = attr[7];
            if (attr[9] !== "0") indi.age = attr[9];
            if (attr[10] !== "0") indi.yob = attr[10];

            let idx = 11;
            for (const diagnosis_age of Object.values(cancers)) {
                if (attr[idx] !== "0") {
                    indi[diagnosis_age] = attr[idx];
                }
                idx++;
            }

            if (version === 4) {
                if (attr[idx++] !== "0") indi.ashkenazi = 1;
                for (let j = 0; j < 5; j++) {
                    idx += 2;
                    if (attr[idx - 2] !== '0') {
                        if ((attr[idx - 2] === 'S' || attr[idx - 2] === 'T') && (attr[idx - 1] === 'P' || attr[idx - 1] === 'N'))
                            indi[genetic_test1[j] + '_gene_test'] = {'type': attr[idx - 2], 'result': attr[idx - 1]};
                        else
                            console.warn('UNRECOGNISED GENE TEST ON LINE ' + (i + 1) + ": " + attr[idx - 2] + " " + attr[idx - 1]);
                    }
                }
            } else if (version === 2) {
                idx += 2;
                if (attr[idx - 2] !== '0') {
                    if ((attr[idx - 2] === 'S' || attr[idx - 2] === 'T')) {
                        if (attr[idx - 1] === 'N') {
                            indi['brca1_gene_test'] = {'type': attr[idx - 2], 'result': 'N'};
                            indi['brca2_gene_test'] = {'type': attr[idx - 2], 'result': 'N'};
                        } else if (attr[idx - 1] === '1') {
                            indi['brca1_gene_test'] = {'type': attr[idx - 2], 'result': 'P'};
                            indi['brca2_gene_test'] = {'type': attr[idx - 2], 'result': 'N'};
                        } else if (attr[idx - 1] === '2') {
                            indi['brca1_gene_test'] = {'type': attr[idx - 2], 'result': 'N'};
                            indi['brca2_gene_test'] = {'type': attr[idx - 2], 'result': 'P'};
                        } else if (attr[idx - 1] === '3') {
                            indi['brca1_gene_test'] = {'type': attr[idx - 2], 'result': 'P'};
                            indi['brca2_gene_test'] = {'type': attr[idx - 2], 'result': 'P'};
                        }
                    } else {
                        console.warn('UNRECOGNISED GENE TEST ON LINE ' + (i + 1) + ": " + attr[idx - 2] + " " + attr[idx - 1]);
                    }
                }
                if (attr[idx++] !== "0") indi.ashkenazi = 1;
            }

            for (let j = 0; j < pathology_tests.length; j++) {
                if (attr[idx] !== '0') {
                    if (attr[idx] === 'N' || attr[idx] === 'P')
                        indi[pathology_tests[j] + '_bc_pathology'] = attr[idx];
                    else
                        console.warn('UNRECOGNISED PATHOLOGY ON LINE ' + (i + 1) + ": " + pathology_tests[j] + " " + attr[idx]);
                }
                idx++;
            }
            ped.unshift(indi);
        }
    }

    try {
        return processPed(ped);
    } catch (e) {
        console.error(e);
        return ped;
    }
}

export function processPed(ped: any[] = []) {
    let deepestLevel = 0
    let currentLevel = 0
    for (let j = 0; j < 2; j++) {
        for (let i = 0; i < ped.length; i++) {
            currentLevel = getDeepestLevel(ped, ped[i]);
            if (currentLevel < deepestLevel) {
                deepestLevel = currentLevel
            }
        }
    }
    const visited: string[] = []
    for (let j = 0; j < 2; j++) {
        for (let i = 0; i < ped.length; i++) {
            setLevelsFromBottom(ped, ped[i], deepestLevel + 1, 0, visited);
        }
    }

    let max_level = 0;
    for (let i = 0; i < ped.length; i++) {
        if (ped[i].level && ped[i].level > max_level)
            max_level = ped[i].level;
    }

    const nodesToAdd: PedigreeDatasetNode[] = []
    for (let i = 0; i < ped.length; i++) {
        if (utils.getDepth(ped, ped[i].name) === 1) {
            if (ped[i].level && ped[i].level === max_level) {
                ped[i].top_level = true;
            } else {
                ped[i].noparents = true;

                let pidx = getPartnerIdx(ped, ped[i]);
                if (pidx > -1) {
                    if (ped[pidx].mother) {
                        ped[i].mother = ped[pidx].mother;
                        ped[i].father = ped[pidx].father;
                    }
                }

                if (!ped[i].mother) {
                    for (let j = 0; j < ped.length; j++) {
                        if (ped[i].level === (ped[j].level - 1)) {
                            pidx = getPartnerIdx(ped, ped[j]);
                            if (pidx > -1 && i !== pidx) {
                                addHiddenParents(ped[i], max_level, nodesToAdd)
                                break;
                            }
                        }
                    }
                }
            }
        } else {
            delete ped[i].top_level;
        }
    }
    ped = [...ped, ...nodesToAdd]
    return ped;
}

function addHiddenParents(person: PedigreeDatasetNode, maxLevel: number, nodesToAdd: PedigreeDatasetNode[]) {
    const newLevel = (person.level ?? 0) + 1
    const hiddenMother: PedigreeDatasetNode = {
        name: `hidden_mother_${makeId(4)}`,
        famid: person.famid,
        sex: 'F',
        status: '0',
        display_name: '',
        proband: false,
        ashkenazi: false,
        parent: null,
        level: newLevel,
        top_level: newLevel === maxLevel,
        hidden: true,
    }

    const hiddenFather: PedigreeDatasetNode = {
        name: `hidden_father_${makeId(4)}`,
        famid: person.famid,
        sex: 'M',
        status: '0',
        display_name: '',
        proband: false,
        ashkenazi: false,
        parent: null,
        level: newLevel,
        top_level: newLevel === maxLevel,
        hidden: true,
    }
    nodesToAdd.push(hiddenMother)
    nodesToAdd.push(hiddenFather)
    person.mother = hiddenMother;
    person.father = hiddenFather;
    person.noparents = false

    if (hiddenMother.level! < maxLevel) {
        addHiddenParents(hiddenMother, maxLevel, nodesToAdd)
    }

    if (hiddenFather.level! < maxLevel) {
        addHiddenParents(hiddenFather, maxLevel, nodesToAdd)
    }
}

function getPartnerIdx(dataset: PedigreeDatasetNode[], anode: PedigreeDatasetNode) {
    for (let i = 0; i < dataset.length; i++) {
        const bnode = dataset[i];
        if (anode.name === utils.getName(bnode.mother))
            return utils.getIdxByName(dataset, utils.getName(bnode.father));
        else if (anode.name === utils.getName(bnode.father))
            return utils.getIdxByName(dataset, utils.getName(bnode.mother));
    }
    return -1;
}

function getDeepestLevel(dataset: PedigreeDatasetNode[], person: PedigreeDatasetNode, previousLevel = 0): number {
    const children = getAllChildren(dataset, person)
    const level = previousLevel - 1
    let deepestLevel = level
    for (const child of children) {
        const childLevel = getDeepestLevel(dataset, child, level)
        if (childLevel < deepestLevel) {
            deepestLevel = childLevel
        }
    }

    return deepestLevel
}

function setLevelsFromBottom(dataset: PedigreeDatasetNode[], person: PedigreeDatasetNode, deepestLevel: number, previousLevel = 0, visited: string[]): void {
    const children = getAllChildren(dataset, person)
    const level = previousLevel - 1
    for (const child of children) {
        if (level === deepestLevel && !visited.includes(child.name)) {
            child.level = 0
            setLevelsUpRecursively(dataset, child, visited)
        } else {
            setLevelsFromBottom(dataset, child, deepestLevel, level, visited)
        }
    }
}

function setLevelsUpRecursively(dataset: PedigreeDatasetNode[], person: PedigreeDatasetNode, visited: string[]): void {
    if (visited.includes(person.name)) {
        return;
    }
    visited.push(person.name)

    const siblings = utils.getAllSiblings(dataset, person)
    const partners = utils.getPartners(dataset, person)

    for (const partner of partners) {
        if (!partner.level) {
            partner.level = person.level
        }
        setLevelsUpRecursively(dataset, partner, visited);
    }

    for (const sibling of siblings) {
        if (!sibling) {
            continue
        }
        if (!sibling.level) {
            sibling.level = person.level
        }
        setLevelsUpRecursively(dataset, sibling, visited);
    }

    const motherIndex = utils.getIdxByName(dataset, utils.getName(person.mother))
    const fatherIndex = utils.getIdxByName(dataset, utils.getName(person.father))
    const hasParents = motherIndex >= 0;
    if (hasParents) {
        const mother = dataset[motherIndex];
        const father = dataset[fatherIndex];

        mother.level = (person.level ?? 0) + 1
        setLevelsUpRecursively(dataset, mother, visited);

        father.level = (person.level ?? 0) + 1
        setLevelsUpRecursively(dataset, father, visited);
    }
}
