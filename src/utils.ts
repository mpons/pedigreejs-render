/**
/* © 2023 University of Cambridge
/* SPDX-FileCopyrightText: 2023 University of Cambridge
/* SPDX-License-Identifier: GPL-3.0-or-later
**/

// Pedigree Tree Utils
import { Options, ResolvedOptions } from './models/Options.js';
import {PedigreeDatasetNode} from "@/models/PedigreeDatasetNode.ts";
import {Sex} from "@/models/Types/Sex.ts";
import {HierarchyNode} from "d3";
import {D3PartnerLink, PedigreePartnerLink} from "@/models/Types/PartnerLink.ts";
import {DisplayType} from "@/models/Types/displayType.ts";


export let roots: Record<string, HierarchyNode<PedigreeDatasetNode>> = {};

export function createErr(err: string) {
	console.error(err);
	return new Error(err);
}

// validate pedigree data
export function validatePedigree(opts: Options): boolean {
	if(opts.validate) {
		if (typeof opts.validate == 'function') {
			if(opts.DEBUG)
				console.log('CALLING CONFIGURED VALIDATION FUNCTION');
			return opts.validate(opts);
		}

		// check consistency of parents sex
		const uniquenames: string[] = [];
		const famids: string[] = [];

		let display_name;
		if (!opts.dataset) {
			return false;
		}
		for(let p=0; p < opts.dataset.length; p++) {
			if(opts.dataset[p].mother || opts.dataset[p].father) {
				display_name = opts.dataset[p].display_name;
				if(!display_name)
					display_name = 'unnamed';
				display_name += ' (IndivID: '+opts.dataset[p].name+')';
				let mother = opts.dataset[p].mother;
				let father = opts.dataset[p].father;
				if(!mother || !father) {
					throw createErr('Missing parent for '+display_name);
				}

				let midx = getIdxByName(opts.dataset, getName(mother));
				let fidx = getIdxByName(opts.dataset, getName(father));
				if(midx === -1) {
					throw createErr('The mother (IndivID: ' + mother + ') of family member ' +
						display_name + ' is missing from the pedigree.');
				}
				if(fidx === -1)
					throw createErr('The father (IndivID: '+father+') of family member '+
									 display_name+' is missing from the pedigree.');
				if(opts.dataset[midx].sex !== "F")
					throw createErr("The mother of family member "+display_name+
							" is not specified as female. All mothers in the pedigree must have sex specified as 'F'.");
				if(opts.dataset[fidx].sex !== "M")
					throw createErr("The father of family member "+display_name+
							" is not specified as male. All fathers in the pedigree must have sex specified as 'M'.");
			}


			if(!opts.dataset[p].name) {
				throw createErr(display_name + ' has no IndivID.');
			}

			if(uniquenames.includes(opts.dataset[p].name)) {
				throw createErr('IndivID for family member ' + display_name + ' is not unique.');
			}

			uniquenames.push(opts.dataset[p].name);

			if(!famids.includes(opts.dataset[p].famid) && opts.dataset[p].famid) {
				famids.push(opts.dataset[p].famid);
			}
		}

		if(famids.length > 1) {
			throw createErr('More than one family found: '+famids.join(", ")+'.');
		}
		// warn if there is a break in the pedigree
		let uc = unconnected(opts.dataset);
		if(uc.length > 0) {
			console.warn("individuals unconnected to pedigree ", uc);
		}
	}

	return true;
}

// check if the object contains a key with a given prefix
export function prefixInObj(prefix: string, obj: Record<string, any>): boolean {
	let found = false;

	if (obj) {
		Object.keys(obj).some(k => {
			if (k.indexOf(prefix + "_") === 0 || k === prefix) {
				found = true;
				return true;
			}
			return false;
		});
	}

	return found;
}

export function makeId(len: number) {
	let text = "";
	let possible = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
	for( let i=0; i < len; i++ )
		text += possible.charAt(Math.floor(Math.random() * possible.length));
	return text;
}

/**
 * Clear the per-build state that buildTree caches on the dataset nodes.
 *
 * buildTree fills in `children`, `id` and `parent_node` lazily and guards the
 * work with "only if undefined" checks, so re-running a build over the same
 * node objects would skip partner/child detection and collapse the tree.
 * Resetting these up front makes build() safe to call repeatedly on the same
 * dataset reference. (Hidden parent nodes added by processPed are legitimate
 * dataset members and are kept.)
 */
export function resetTreeBuildState(dataset: PedigreeDatasetNode[]): void {
	for (const node of dataset) {
		delete node.children
		delete node.id
		delete node.parent_node
	}
}

export function buildTree(
	opts: Options,
	referencePerson: PedigreeDatasetNode,
	root: PedigreeDatasetNode,
	partnerLinks?: PedigreePartnerLink[],
	givenId?: number
): [PedigreePartnerLink[], number] {
	if (!opts.dataset) {
		opts.dataset = []
	}

	if (!referencePerson.children) {
		referencePerson.children = getChildrenFromFemale(opts.dataset, referencePerson);
	}

	if (partnerLinks === undefined) {
		partnerLinks = [];
	}

	let id = givenId || 1

	let partners: PedigreePartnerLink[] = [];

	// We go through all the children of the given person
	// Meaning we look only at a subtree starting from the given person/node
	// We look at the whole tree if we gave the top node (hidden) as input
	referencePerson.children?.forEach((child) => {
		opts.dataset?.forEach((person) => {
			if ((child.name === getName(person.mother) || child.name === getName(person.father))
				&& child.id === undefined
			) {
				// Here the child is the person's mother or father
				// M or F will be the current child, we use the father/mother of the current person to create partners
				let m = getPedigreeNodeByName(opts.dataset || [], getName(person.mother));
				let f = getPedigreeNodeByName(opts.dataset || [], getName(person.father));

				if (m === undefined || f === undefined) {
					console.log('undefined parent found', person)
				}
				// Should be possible to delete the following 2 lines
				//m = (m !== undefined ? m : getPedigreeNodeByName(opts.dataset || [], getName(person.mother)));
				//f = (f !== undefined ? f : getPedigreeNodeByName(opts.dataset || [], getName(person.father)));

				if (!containsParent(partners, m, f)) {
					partners.push({
						female: m,
						male: f
					});
				}
			}
		});
	});

	if (givenId === undefined) {
		// We balance the first generation
		const partnersFatherSide = partners.filter(({female, male}) => (female?.realProbandDistance || 0) + (male?.realProbandDistance || 0) <= 0)
		const partnersMotherSide = partners.filter(({female, male}) => (female?.realProbandDistance || 0) + (male?.realProbandDistance || 0) > 0)

		partners = [...middleBalancedSort(partnersFatherSide, false), ...middleBalancedSort(partnersMotherSide, false)]
	}

	partners
		.forEach(({female, male}) => {
			if (female === undefined || male === undefined) {
				return
			}

			female.children = [];

			let parent: PedigreeDatasetNode = {
				famid: female.famid,
				id: undefined,
				name : makeId(4),
				hidden : true,
				parent : null,
				father : male,
				mother : female,
				children : getChildrenFromFemale(opts.dataset!, female, male),
				sex: 'U', // hidden node
				display_name: '',
				status: "0",
				proband: false,
				ashkenazi: false,
			};


			if((!('id' in male) && !('id' in female)) || (male.id === undefined && female.id === undefined)) {
				id = setChildrenId(referencePerson.children || [], id || 0, opts.displayType);
			}

			//const sign = (father.probandDistance || 1) / Math.abs(father.probandDistance || 1)
			const parentDistance = ((male.displayProbandDistance || 1) + (female.displayProbandDistance || 1)) / 2
			const maleDisplayDistance = (male.displayProbandDistance || 1)
			const femaleDisplayDistance = (female.displayProbandDistance || 1)
			if (maleDisplayDistance <= femaleDisplayDistance) {
			 	male.id = id++
			 	parent.id = id++
			 	female.id = id++
			} else {
				console.log('else', male.name, female.name)
				female.id = id++
				parent.id = id++
				male.id = id++
			}

			if (opts.displayType === 'distance') {
				male.id *= (male.displayProbandDistance || 1);
				parent.id *= parentDistance;
				female.id *= (female.displayProbandDistance || 1);
			}
			updateParent(female, parent);
			updateParent(male, parent);

			if (referencePerson.children === undefined) {
				referencePerson.children = []
			}

			referencePerson.children.push(parent);
		});

	partnerLinks = [...partnerLinks, ...partners];

	id = setChildrenId(referencePerson.children, id);

	referencePerson.children.forEach((person) => {
		[partnerLinks, id] = buildTree(opts, person, root, partnerLinks, id);
	});

	return [partnerLinks, id];
}

function middleBalancedSort(partners: PedigreePartnerLink[], ascending: boolean = true): PedigreePartnerLink[] {
	if (partners.length <= 1) return partners;

	// Create a copy and sort in ascending order
	const sorted = [...partners].sort((a, b) =>
	{
		const aPairDistance = Math.abs((a.female?.displayProbandDistance || 0) + (a.male?.displayProbandDistance || 0))
		const bPairDistance = Math.abs((b.female?.displayProbandDistance || 0) + (b.male?.displayProbandDistance || 0))

		return ascending ? aPairDistance - bPairDistance : bPairDistance - aPairDistance
	});

	if (partners.length <= 2) {
		return sorted
	}

	const result: PedigreePartnerLink[] = [];

	let middle = Math.floor((sorted.length) / 2);

	// Place the smallest/highest value in the middle
	result[middle] = sorted[0];

	if (partners.length === 3) {
		// We want to force one partner on each side
		result[middle] = sorted[0];
		result[0] = sorted[1]
		result[2] = sorted[2]

		return result
	}


	// Fill remaining positions alternating between left and right sides
	let currentIndex = 1;
	let isLeft = true;

	for (let i = 1; i < sorted.length; i++) {
		if (isLeft) {
			result[middle - currentIndex] = sorted[i];
			isLeft = false;
		} else {
			result[middle + currentIndex] = sorted[i];
			isLeft = true;
			currentIndex++;
		}
	}

	return result;
}

// update parent node and sort twins
function updateParent(
	person: PedigreeDatasetNode,
	parent: PedigreeDatasetNode,
) {

	person.parent_node = person.parent_node || []
	person.parent_node.push(parent);
}

function setChildrenId(children: PedigreeDatasetNode[], startId: number, displayType: DisplayType = 'base') {

	children.forEach((p) => {
		if (p.id === undefined) {
			p.id = (startId++) * (p.displayProbandDistance || 1)
			return
		}
		if (displayType === 'distance') {
			p.id *= (p.displayProbandDistance || 1)
		}
	})

	// sort twins to lie next to each other
	// Sort equal distance to proband nodes to be next to each other
	children.sort(function(a, b) {
		if(a.mztwin && b.mztwin && a.mztwin === b.mztwin) {
			if (a.id && b.id && a.id < b.id) {
				b.id = a.id
			} else {
				a.id = b.id
			}
			return 0
		}

		if(a.dztwin && b.dztwin && a.dztwin === b.dztwin) {
			return 0
		}

		if(a.mztwin || b.mztwin || a.dztwin || b.dztwin) {
			return 1
		}

		return 0
	});

	return startId;
}

export function isProband(person?: PedigreeDatasetNode): boolean {
	return !!person?.proband;
}

export function setProband(dataset: PedigreeDatasetNode[], name: string, is_proband: boolean): void {
	dataset.forEach((p)=> {
		if (name === p.name) {
			p.proband = is_proband;
		} else {
			p.proband = false;
		}
	});
}

//get the partners for a given node
export function getPartnersNames(dataset: PedigreeDatasetNode[], referenceNode: PedigreeDatasetNode) {
	let partners: string[] = [];

	// Go through the dataset and try to see if the referenceNode
	// is the mother or father of another node, if yes, that means they are a parent and the other
	// parent can be added as a partner
	for(let i=0; i < dataset.length; i++) {
		let anotherNode = dataset[i]

		// Reference is the mother of another node, we add the father of anotherNode as a partner
		if(referenceNode.name === getName(anotherNode.mother) && !partners.includes(getName(anotherNode.father))) {
			partners.push(getName(anotherNode.father))
		}

		//Reference is the father of another node, we add the mother of anotherNode as a partner
		if(referenceNode.name === anotherNode.father && !partners.includes(getName(anotherNode.mother))) {
			partners.push(getName(anotherNode.mother))
		}
	}

	return partners;
}

export function getPartners(dataset: PedigreeDatasetNode[], referenceNode: PedigreeDatasetNode): PedigreeDatasetNode[] {
	let partners: PedigreeDatasetNode[] = [];

	// Go through the dataset and try to see if the referenceNode
	// is the mother or father of another node, if yes, that means they are a parent and the other
	// parent can be added as a partner
	for(let i=0; i < dataset.length; i++) {
		let anotherNode = dataset[i]
		let fatherNode: PedigreeDatasetNode|undefined = undefined
		let motherNode: PedigreeDatasetNode|undefined = undefined
		if (typeof anotherNode.father === 'string') {
			fatherNode = getPedigreeNodeByName(dataset, anotherNode.father)
		} else {
			fatherNode = anotherNode.father
		}

		if (typeof anotherNode.mother === 'string') {
			motherNode = getPedigreeNodeByName(dataset, anotherNode.mother)
		} else {
			motherNode = anotherNode.mother
		}

		if (!motherNode || !fatherNode) {
			continue
		}
		// Reference is the mother of another node, we add the father of anotherNode as a partner
		if(referenceNode.name === motherNode.name && !partners.includes(fatherNode)) {
			partners.push(fatherNode)
		}

		//Reference is the father of another node, we add the mother of anotherNode as a partner
		if(referenceNode.name === fatherNode.name && !partners.includes(motherNode)) {
			partners.push(motherNode)
		}
	}

	return partners;
}

//return a list of individuals that aren't connected to the target
export function unconnected(dataset: PedigreeDatasetNode[]){
	if(dataset.length === 0) {
		throw new Error("empty pedigree data set");
	}
	let target = getProband(dataset);
	if(!target){
		console.warn("No target defined");
		target = dataset[0];
	}

	// Build an undirected family graph and report everyone not reachable from
	// the proband. Edges: parent<->child (when the named parent is present in
	// the dataset) and partner edges between the two parents of a shared child.
	const present = new Set(dataset.map((p) => p.name));
	const adjacency: Record<string, Set<string>> = {};
	const link = (a?: string, b?: string) => {
		if(!a || !b || a === b || !present.has(a) || !present.has(b))
			return;
		(adjacency[a] || (adjacency[a] = new Set())).add(b);
		(adjacency[b] || (adjacency[b] = new Set())).add(a);
	};

	dataset.forEach((p) => {
		const mother = p.mother ? getName(p.mother) : undefined;
		const father = p.father ? getName(p.father) : undefined;
		link(p.name, mother);
		link(p.name, father);
		link(mother, father); // co-parents are partners
	});

	// Breadth-first search out from the proband.
	const connected = new Set<string>([target.name]);
	const queue = [target.name];
	while(queue.length) {
		const current = queue.shift() as string;
		const neighbours = adjacency[current];
		if(neighbours) {
			neighbours.forEach((neighbour) => {
				if(!connected.has(neighbour)) {
					connected.add(neighbour);
					queue.push(neighbour);
				}
			});
		}
	}

	return dataset
		.map((p) => p.name)
		.filter((name) => !connected.has(name));
}

export function getProbandIndex(dataset: PedigreeDatasetNode[]) {
	for (let i = 0; i < dataset.length; i++) {
		if (isProband(dataset[i])) {
			return i;
		}
	}
	return;
}

export function getProband(dataset: PedigreeDatasetNode[]): PedigreeDatasetNode|undefined {
	const index = getProbandIndex(dataset)
	if (index === undefined) {
		return;
	}

	return dataset[index]
}

export function getChildrenFromFemale(dataset: PedigreeDatasetNode[], female: PedigreeDatasetNode, male?: PedigreeDatasetNode): PedigreeDatasetNode[] {
	const children: PedigreeDatasetNode[] = [];
	const childrenAlreadyAdded: string[] = [];

	if(female.sex === 'F')
		dataset.forEach((person) => {
			if(female.name === getName(person.mother))
				if(!male || male.name === getName(person.father)) {
					if(!childrenAlreadyAdded.includes(person.name)){
						children.push(person);
						childrenAlreadyAdded.push(person.name);
					}
				}
		});

	return children;
}

function containsParent(arr: PedigreePartnerLink[], m: PedigreeDatasetNode|string|undefined, f: PedigreeDatasetNode|string|undefined) {
	for(let i=0; i<arr.length; i++)
		if(arr[i].female === m && arr[i].male === f)
			return true;
	return false;
}

// get the mono/di-zygotic twin(s)
export function getTwins(dataset: PedigreeDatasetNode[], person: PedigreeDatasetNode) {
	let siblings = getSiblings(dataset, person);

	return siblings.map((p) => {
		return p.name !== person.name && areTwins(p, person) ? p : null;
	}).filter((p) => !!p);
}

function areTwins(person1: PedigreeDatasetNode, person2: PedigreeDatasetNode): boolean {
	if (!person1.mztwin) {
		if (person1.dztwin) {
			return person1.dztwin === person2.dztwin
		}
	}

	return person1.mztwin === person2.mztwin
}

// get the siblings - sex is an optional parameter
// for only returning brothers or sisters
export function getSiblings(dataset: PedigreeDatasetNode[], referencePerson?: PedigreeDatasetNode, sex?: Sex) {
	if(referencePerson === undefined || !referencePerson.mother || referencePerson.noparents)
		return [];

	return dataset.map((otherPerson) => {
		if (otherPerson.name === referencePerson.name) {
			// We don't need to check ourselves
			return
		}
		if (otherPerson.noparents || otherPerson.mother !== referencePerson.mother
			|| otherPerson.father !== referencePerson.father) {
			// One of the parents is different,
			// Or the person has no parents (i.e. partners)
			// They cannot be direct siblings
			return
		}
		return  (!sex || otherPerson.sex === sex) ? otherPerson : null;
	}).filter((p) => !!p);
}

// get the siblings + adopted siblings - sex is an optional parameter
// for only returning brothers or sisters
export function getAllSiblings(dataset: PedigreeDatasetNode[], referencePerson: PedigreeDatasetNode, sex?: Sex) {
	if (!referencePerson.mother && !referencePerson.father) {
		return []
	}

	return dataset.map((otherPerson) => {

		if (otherPerson.name === referencePerson.name) {
			// We don't need to check ourselves
			return
		}

		if (otherPerson.mother !== referencePerson.mother
			&& otherPerson.father !== referencePerson.father) {
			// Both parents are different, they cannot be siblings or adopted siblings
			return
		}

		return  (!sex || otherPerson.sex === sex) ? otherPerson : null;
	}).filter((p) => !!p);
}

// get the adopted siblings of a given individual
export function getAdoptedSiblings(dataset: PedigreeDatasetNode[], person: PedigreeDatasetNode) {
	return dataset.map((p) => {
		return  p.name !== person.name && p.noparents &&
			   (p.mother === person.mother && p.father === person.father) ? p : null;
	}).filter((p) => !!p);
}

export function getAllChildren(dataset: PedigreeDatasetNode[], person: PedigreeDatasetNode, sex?: Sex): PedigreeDatasetNode[] {
	return dataset.map((p)=> {
		return !p.noparents &&
			   (p.mother === person.name || p.father === person.name) &&
			   (!sex || p.sex === sex) ? p : null;
	}).filter((p) => !!p);
}

// get the depth of the given person from the root
export function getDepth(dataset: PedigreeDatasetNode[], name: string): number {
	let idx = getIdxByName(dataset, name);
	let depth = 1;

	while(idx >= 0 && ('mother' in dataset[idx] || dataset[idx].top_level)){
		let motherName = getName(dataset[idx].mother)
		idx = getIdxByName(dataset, motherName);

		depth++;
	}

	return depth;
}

export function balanceTree(dataset: PedigreeDatasetNode[]) {
	const probandPerson = getProband(dataset)
	if (!probandPerson) {
		throw 'Proband not found'
	}
	const father = getPedigreeNodeByName(dataset, getName(probandPerson.father))
	const mother = getPedigreeNodeByName(dataset, getName(probandPerson.mother))

	if (!father || !mother) {
		return; // Cannot balance if either parent is missing
	}

	let fathersHeight = getAncestorsHeight(dataset, father)
	let mothersHeight = getAncestorsHeight(dataset, mother)

	console.log('fathersHeight', fathersHeight)
	console.log('mothersHeight', mothersHeight)

	// Determine which side needs adjustment and how many generations to add
	const heightDifference = Math.abs(fathersHeight - mothersHeight)
	if (heightDifference === 0) {
		return; // Tree is already balanced
	}

	const sideToAdjust = fathersHeight < mothersHeight ? father : mother

	// Add hidden ancestors to the shorter branch
	let currentNode = sideToAdjust
	let familyId = currentNode.famid
	let i = 0;
	while ( i < heightDifference) {

		if (currentNode.mother) {
			const motherNode = getPedigreeNodeByName(dataset, getName(currentNode.mother))
			if (motherNode) {
				currentNode = motherNode
				continue
			}
		}

		// Create hidden parents for the current node
		const hiddenMother: PedigreeDatasetNode = {
			name: `hidden_mother_${makeId(4)}`,
			famid: familyId,
			sex: 'F',
			status: '0',
			display_name: '',
			proband: false,
			ashkenazi: false,
			parent: null,
			noparents: i === heightDifference - 1 // Mark as having no parents at the top level
		}

		const hiddenFather: PedigreeDatasetNode = {
			name: `hidden_father_${makeId(4)}`,
			famid: familyId,
			sex: 'M',
			status: '0',
			display_name: '',
			proband: false,
			ashkenazi: false,
			parent: null,
			noparents: i === heightDifference - 1 // Mark as having no parents at the top level
		}
		i++
		console.log('add hidden node to ', currentNode)
		// Add the hidden nodes to the dataset
		dataset.push(hiddenMother);
		dataset.push(hiddenFather);

		// Set these hidden nodes as the parents of the current node
		currentNode.mother = hiddenMother.name;
		currentNode.father = hiddenFather.name;
		currentNode.noparents = false;

		// Move up to the hidden father for next iteration
		currentNode = hiddenMother;
	}

	console.log('dataset after balance tree', dataset)
	return dataset;
}

export function computeChildrenNumber(dataset: PedigreeDatasetNode[]) {
	// Initialize all nodes with undefined childrenNumber
	dataset.forEach(person => {
		person.childrenNumber = undefined;
	});

	dataset.forEach(person => {
		// Get all children of this person
		const children = getAllChildren(dataset, person);

		// Set childrenNumber to the count of children
		person.childrenNumber = children.length;
	});
}

function getAncestorsHeight(dataset: PedigreeDatasetNode[], startingNode: PedigreeDatasetNode): number {
	// Set of already visited nodes to prevent infinite loops in case of circular references
	const visitedNodes = new Set<string>();

	function getHeightRecursive(node: PedigreeDatasetNode | undefined): number {
		if (!node || visitedNodes.has(node.name) || node.noparents || node.top_level) {
			return 0;
		}

		visitedNodes.add(node.name);

		// Find parent nodes
		const motherName = getName(node.mother);
		const fatherName = getName(node.father);

		if (!motherName && !fatherName) {
			return 0;
		}

		const motherNode = motherName ? getPedigreeNodeByName(dataset, motherName) : undefined;
		const fatherNode = fatherName ? getPedigreeNodeByName(dataset, fatherName) : undefined;

		// Get height from both parents and take the maximum
		const motherHeight = motherNode ? 1 + getHeightRecursive(motherNode) : 0;
		const fatherHeight = fatherNode ? 1 + getHeightRecursive(fatherNode) : 0;

		return Math.max(motherHeight, fatherHeight);
	}

	return getHeightRecursive(startingNode);
}

export function computeDistancesFromProband(dataset: PedigreeDatasetNode[]) {
	const visitedPersons: Record<string, boolean> = {}
	const probandEntry = dataset
		.map((person, id) => {return {person, isProband: person.proband, id}})
		.filter(({isProband}) => isProband)[0]
	if(!probandEntry) {
		// No proband (e.g. a linkage import): distances are best-effort, skip.
		return
	}
	let {person: probandPerson} = probandEntry
	probandPerson.displayProbandDistance = 0
	probandPerson.realProbandDistance = 0

	function recurseDistance(person: PedigreeDatasetNode, sideSign: 1|-1) {
		if (visitedPersons[person.name]) {
			return
		}
		visitedPersons[person.name] = true
		const currentDistance = (person.displayProbandDistance || 0)

		const father = getPedigreeNodeByName(dataset, getName(person.father))
		const mother = getPedigreeNodeByName(dataset, getName(person.mother))
		const partners = getPartners(dataset, person)

		let directRelatives = [father, mother, ...getSiblings(dataset, person), ...getAllChildren(dataset, person)]
			.filter(relative => !!relative)

		partners.forEach((partner) => {
			if (partner.displayProbandDistance === undefined) {
				partner.displayProbandDistance = sideSign * (Math.abs(currentDistance))
				partner.realProbandDistance = sideSign * (Math.abs(currentDistance) + 1)
			}
		})

		directRelatives
			.forEach((relative) => {
				if (relative.displayProbandDistance === undefined) {
					relative.displayProbandDistance = sideSign * (Math.abs(currentDistance) + 1)
					relative.realProbandDistance = sideSign * (Math.abs(currentDistance) + 1)
				}
			})

		directRelatives = [...directRelatives, ...partners]
		directRelatives
		 	.forEach((relative) => {
				 // We recurse only for members on the same side of the family
				// We need to check as we recurse first from the proband's father and the father has the mother
				// as direct relative and we don't want to start recursing on that side with the wrong sign
				const relativeDistance = relative.realProbandDistance || 0
				if (relativeDistance > 0 && sideSign > 0 || relativeDistance < 0 && sideSign < 0) {
					recurseDistance(relative, sideSign)
				}
			})

	}

	const partners = getPartners(dataset, probandPerson)
	partners.forEach((partner) => {
		if (partner.displayProbandDistance === undefined) {
			partner.displayProbandDistance = 0
			partner.realProbandDistance = 0
		}
	})

	// We want to have different signs for the distance to indicate which side of the family, relative to the proband
	// we are on.
	const father = getPedigreeNodeByName(dataset, getName(probandPerson.father))
	if (father) {
		father.displayProbandDistance = -1
		father.realProbandDistance = -1
	}

	const mother = getPedigreeNodeByName(dataset, getName(probandPerson.mother))
	if (mother) {
		mother.displayProbandDistance = 1
		mother.realProbandDistance = 1
	}

	if (father) {
		recurseDistance(father, -1)
	}

	if (mother) {
		recurseDistance(mother, 1)
	}

	console.log('distances', dataset)
}

/**
 * Computes the subtree width for each node in the dataset. The subtree width is the maximum
 * number of siblings or partners at any level in the node's subtree (including the node itself).
 *
 * @param dataset Array of pedigree dataset nodes
 */
export function computeSubtreeWidth(dataset: PedigreeDatasetNode[]) {
	// Initialize all nodes with undefined subtreeWidth
	dataset.forEach(person => {
		person.subtreeWidth = undefined;
	});

	// Process nodes in bottom-up order (from leaves to root)
	// First, identify nodes without children (leaves)
	const nodesByDepth: Record<number, PedigreeDatasetNode[]> = {};
	const maxDepth = dataset.reduce((max, person) => {
		const depth = getDepth(dataset, person.name);
		if (!nodesByDepth[depth]) {
			nodesByDepth[depth] = [];
		}
		nodesByDepth[depth].push(person);
		return Math.max(max, depth);
	}, 0);

	// Process from leaves up to root (bottom-up)
	for (let depth = maxDepth; depth >= 1; depth--) {
		if (nodesByDepth[depth]) {
			nodesByDepth[depth].forEach(person => {
				calculateSubtreeWidth(dataset, person);
			});
		}
	}
}

/**
 * Calculates the subtree width for a single node.
 *
 * @param dataset Array of pedigree dataset nodes
 * @param person The node to calculate subtree width for
 * @returns The calculated subtree width
 */
function calculateSubtreeWidth(dataset: PedigreeDatasetNode[], person: PedigreeDatasetNode): number {
	// If already calculated, return the value
	if (person.subtreeWidth !== undefined) {
		return person.subtreeWidth;
	}

	// Get direct children
	const children = getAllChildren(dataset, person);

	// Get partners
	const partners = getPartners(dataset, person);

	// Get siblings
	const siblings = getSiblings(dataset, person);

	// Calculate width at this level (siblings + self + partners)
	const levelWidth = siblings.length + 1 + partners.length;

	// If no children, width is just this level
	if (children.length === 0) {
		person.subtreeWidth = levelWidth;
		return levelWidth;
	}

	// Calculate widths of all children's subtrees
	const childrenWidths = children.map(child => calculateSubtreeWidth(dataset, child));

	// Find the maximum width among children
	const maxChildWidth = Math.max(...childrenWidths);

	// Subtree width is the maximum of this level's width and children's maximum width
	person.subtreeWidth = Math.max(levelWidth, maxChildWidth);
	return person.subtreeWidth;
}


export function computeLineageHeights(dataset: PedigreeDatasetNode[]) {
	// Initialize all nodes with undefined lineageHeight
	dataset.forEach(person => {
		person.lineageHeight = undefined;
	});

	// Process each node in the dataset
	dataset.forEach(person => {
		if (person.lineageHeight === undefined) {
			// Calculate lineage height for this node
			person.lineageHeight = calculateLineageHeight(dataset, person);
		}
	});
}

/**
 * Calculates the lineage height for a single node by counting generations
 * above (ancestors) and below (descendants) plus 1 for the node itself.
 *
 * @param dataset Array of pedigree dataset nodes
 * @param person The node to calculate lineage height for
 * @returns The total lineage height
 */
function calculateLineageHeight(dataset: PedigreeDatasetNode[], person: PedigreeDatasetNode): number {
	// Use a set to track visited nodes and prevent infinite loops
	const visitedNodes = new Set<string>();

	// Calculate descendants height (generations below)
	function getDescendantsHeight(node: PedigreeDatasetNode): number {
		if (visitedNodes.has(node.name)) {
			return 0;
		}

		visitedNodes.add(node.name);

		// Get all children of this node
		const children = getAllChildren(dataset, node);

		if (children.length === 0) {
			return 0;
		}

		// Find the maximum height among all children paths
		let maxChildHeight = 0;
		children.forEach(child => {
			const childHeight = 1 + getDescendantsHeight(child);
			maxChildHeight = Math.max(maxChildHeight, childHeight);
		});

		return maxChildHeight;
	}

	visitedNodes.clear();
	const descendantsHeight = getDescendantsHeight(person);

	return  descendantsHeight + 1;
}

// given an array of people get an index for a given person
export function getIdxByName(arr: PedigreeDatasetNode[], name: string) {
	for (let i = 0; i < arr.length; i++) {
		if (name === arr[i].name) {
			return i;
		}
	}
	return -1;
}

// get the nodes at a given depth sorted by their x position
export function getNodesAtDepth(fnodes: HierarchyNode<PedigreeDatasetNode>[], depth: number, exclude_names: string[]) {
	return fnodes
		.map((p) => {
			return p.depth === depth && !p.data.hidden && !exclude_names.includes(p.data.name) ? p : null;
		})
		.filter((p) => !!p)
		.sort((a,b)=> (a.x || 0) - (b.x || 0))
}

// convert the partner names into corresponding tree nodes
export function getD3PartnerLinkNodes(flattenNodes: HierarchyNode<PedigreeDatasetNode>[], partners: PedigreePartnerLink[]): D3PartnerLink[] {
	let links = [];
	for(let i=0; i< partners.length; i++)
		links.push({female: getD3NodeByName(flattenNodes, getName(partners[i].female)),
					male: getD3NodeByName(flattenNodes, getName(partners[i].male))});
	return links;
}

// get ancestors of a node
export function ancestors(dataset: PedigreeDatasetNode[], node: HierarchyNode<PedigreeDatasetNode>): PedigreeDatasetNode[] {
	let ancestors: PedigreeDatasetNode[] = [];

	function recurse(node: HierarchyNode<PedigreeDatasetNode>|PedigreeDatasetNode|undefined) {
		if (node === undefined) {
			return
		}
		let nodeData = node
		if ('data' in node) {
			nodeData = node.data;
		}
		if('mother' in nodeData && 'father' in nodeData && !('noparents' in nodeData)){
			recurse(getNodeByName(dataset, getName(nodeData.mother)));
			recurse(getNodeByName(dataset, getName(nodeData.father)));
		}
		ancestors.push(nodeData as PedigreeDatasetNode);
	}

	recurse(node);

	return ancestors;
}

// test if two nodes are consanguineous partners
export function consanguinity(node1: HierarchyNode<PedigreeDatasetNode> | undefined, node2: HierarchyNode<PedigreeDatasetNode> | undefined, dataset: PedigreeDatasetNode[]): boolean {
	if (!node1 || !node2) {
		return false
	}

	if(node1.depth !== node2.depth) {
		// parents at different depths
		return true;
	}

	let ancestors1 = ancestors(dataset || [], node1);
	let ancestors2 = ancestors(dataset || [], node2);

	let names1 = ancestors1.map((ancestor) => ancestor.name);
	let names2 = ancestors2.map((ancestor) => ancestor.name);

	for (let i = 0; i < names1.length; i++) {
		if (names2.includes(names1[i])) {
			return true
		}
	}

	return false
}

// return a flattened representation of the tree
export function flatten(root: PedigreeDatasetNode) {
	let flat: PedigreeDatasetNode[] = [];

	function recurse(node: PedigreeDatasetNode) {
		if(node.children)
			node.children.forEach(recurse);
		flat.push(node);
	}

	recurse(root);

	return flat;
}

// return a flattened D3 representation of the tree
export function flattenD3(root: HierarchyNode<PedigreeDatasetNode>) {
	let flat: HierarchyNode<PedigreeDatasetNode>[] = [];

	function recurse(node: HierarchyNode<PedigreeDatasetNode>) {
		if(node.children)
			node.children.forEach(recurse);
		flat.push(node);
	}

	recurse(root);

	return flat;
}

// Adjust D3 layout positioning.
// Position hidden parent node centring them between father and mother nodes. Remove kinks
// from links - e.g. where there is a single child plus a hidden child
export function adjustNodesCoordinates(opts: Options, root: HierarchyNode<PedigreeDatasetNode>, flattenNodes: HierarchyNode<PedigreeDatasetNode>[]) {
	function recurse(node: HierarchyNode<PedigreeDatasetNode>) {
		if (node.children) {
			node.children.forEach(recurse);


			if(node.data.father === undefined || node.data.mother === undefined) {
				// hidden root node
				return
			}

			let father = getD3NodeByName(flattenNodes, getName(node.data.father));
			let mother = getD3NodeByName(flattenNodes, getName(node.data.mother));
			if (!father || !mother) {
				return
			}

			father.x = father.x || 0
			mother.x = mother.x || 0
			node.x = node.x || 0

			let xMiddle = (father.x + mother.x) / 2;

			if(!horizontalOverlap(opts, root.descendants(), xMiddle, node.depth, [node.data.name])) {
				node.x = xMiddle;   // centralise parent nodes
				let diff = node.x - xMiddle;
				if(node.children.length === 2 && (node.children[0].data.hidden || node.children[1].data.hidden)) {
					if(!node.children[0].data.hidden && !node.children[1].data.hidden) {
						let child1 = node.children[0];
						let child2 = node.children[1];
						child1.x = child1.x || 0
						child2.x = child2.x || 0
						if( ((child1.x < child2.x && xMiddle < child2.x) || (child1.x > child2.x && xMiddle > child2.x)) &&
							!horizontalOverlap(opts, root.descendants(), xMiddle, child1.depth, [child1.data.name])){
							child1.x = xMiddle;
						}
					}
				} else if(node.children.length === 1 && !node.children[0].data.hidden) {
					// Here we want to place the only child in the middle of the parents (xMiddle)
					// We check if there is not something in the way at its depth
					if(!horizontalOverlap(opts, root.descendants(), xMiddle, node.children[0].depth, [node.children[0].data.name])) {
						node.children[0].x = xMiddle;
					}
				} else {
					if(diff !== 0 && !nodesOverlap(opts, node, diff, root)){
						if(node.children.length === 1) {
							node.children[0].x = xMiddle;
						} else {
							let descendants = node.descendants();
							if(opts.DEBUG) {
								console.log('ADJUSTING ' + node.data.name + ' NO. DESCENDANTS ' + descendants.length + ' diff=' + diff);
							}
							for(let i=0; i<descendants.length; i++) {
								if(node.data.name !== descendants[i].data.name) {
									descendants[i].x = (descendants[i].x ||0) - diff;
								}
							}
						}
					}
				}
			} else if((node.x < father.x && node.x < mother.x) || (node.x > father.x && node.x > mother.x)){
				node.x = xMiddle;   // centralise parent node if it doesn't lie between mother and father
			}
		}
	}

	recurse(root);
}

// test if moving siblings by diff overlaps with other nodes
function nodesOverlap(opts: Options, node: HierarchyNode<PedigreeDatasetNode>, diff: number, root: HierarchyNode<PedigreeDatasetNode>) {
	let descendants = node.descendants();
	let descendantsNames = descendants.map((descendant) => descendant.data.name);
	let nodes = root.descendants();
	for (let i=0; i<descendants.length; i++) {
		let descendant = descendants[i];
		if(node.data.name !== descendant.data.name){
			let xnew = (descendant.x || 0) - diff;
			if(horizontalOverlap(opts, nodes, xnew, descendant.depth, descendantsNames))
				return true;
		}
	}
	return false;
}

// test if x position overlaps a node at the same depth
// test if x position overlaps a node at the same depth
export function horizontalOverlap(opts0: Options, nodes: HierarchyNode<PedigreeDatasetNode>[], xnew: number, depth: number, exclude_names: string[]) {
	const opts = opts0 as ResolvedOptions;
	const horizontalOverlapToleranceMargin = 0.5
	for (let n=0; n < nodes.length; n++) {
		if (depth !== nodes[n].depth) {
			// Not the same depth, horizontal overlap not possible
			continue
		}

		if(exclude_names.includes(nodes[n].data.name)) {
			// Node is excluded, we skip it
			continue
		}

		if(Math.abs(xnew - (nodes[n].x || 0)) < (opts.symbol_size * horizontalOverlapToleranceMargin)) {
			return true
		}
	}
	return false;
}

// given a persons name return the corresponding d3 tree node
export function getNodeByName(nodes: HierarchyNode<PedigreeDatasetNode>[]|PedigreeDatasetNode[], name?: string):  HierarchyNode<PedigreeDatasetNode> | PedigreeDatasetNode | undefined {
	if (!name) {
		return undefined
	}
	for (let i = 0; i < nodes.length; i++) {
		if(getNodeName(nodes[i]) === name) {
			return nodes[i];
		}
	}
}
// given a persons name return the corresponding d3 tree node
export function getPedigreeNodeByName(nodes: PedigreeDatasetNode[], name?: string):  PedigreeDatasetNode | undefined {
	if (!name) {
		return undefined
	}
	for (let i = 0; i < nodes.length; i++) {
		if(getNodeName(nodes[i]) === name) {
			return nodes[i];
		}
	}
}

export function getD3NodeByName(nodes: HierarchyNode<PedigreeDatasetNode>[], name?: string): HierarchyNode<PedigreeDatasetNode> | undefined {
	if (!name) {
		return undefined
	}
	for (let i = 0; i < nodes.length; i++) {
		if(getNodeName(nodes[i]) === name) {
			return nodes[i];
		}
	}
}

export function getNodeName<T extends (HierarchyNode<PedigreeDatasetNode>|PedigreeDatasetNode)>(node: T): string {
	if ('data' in node) {
		return node.data.name
	}

	return node.name
}

// given the name of a url param get the value
export function urlParam(name: string){
	let results = new RegExp('[?&]' + name + '=([^&#]*)').exec(window.location.href);
	if (results===null)
	   return null;
	else
	   return results[1] || 0;
}

export function getName(person?: PedigreeDatasetNode|string): string {
	if (person === undefined) {
		return ''
	}

	if (typeof person === 'string') {
		return person as string
	}

	return person.name
}

// print options and dataset
export function print_opts(opts: Options){
	document.getElementById("pedigree_data")?.remove();
	document.querySelector("body")?.append("<div id='pedigree_data'></div>");

	let key;
	if (!opts.dataset) {
		return
	}
	for(let i=0; i < opts.dataset.length; i++) {
		const person = opts.dataset[i]
		let personTag = "<div class='row'><strong class='col-md-1 text-right'>"+person.name+"</strong><div class='col-md-11'>";
		for(key in person) {
			if (!person.hasOwnProperty(key) || key === undefined) {
				continue;
			}

			if(key === 'name') {
				continue;
			}
			//if(key === 'parent') {
			//	personTag += "<span>" + key + ":" + person.parent.name + "; </span>"
			//}
			if (key === 'children') {
				if (person.children?.[0] !== undefined) {
					personTag += "<span>" + key + ":" + person.children?.[0].name + "; </span>";
				}
				continue
			}

			personTag += "<span>"+key + ":" + person[(key as keyof PedigreeDatasetNode)]+"; </span>";
		}
		document.getElementById("pedigree_data")?.append(personTag + "</div></div>");

	}
	document.getElementById("pedigree_data")?.append("<br /><br />");
	for(key in opts) {
		if (!opts.hasOwnProperty(key) || key === undefined) {
			continue;
		}

		if(key === 'dataset') {
			continue;
		}

		document.getElementById("pedigree_data")?.append("<span>"+key + ":" + opts[(key as keyof Options)]+"; </span>");
	}
}

export function is_fullscreen(){
	return (document.fullscreenElement)// || document.mozFullScreenElement || document.webkitFullscreenElement || document.msFullscreenElement);
}


export function get_svg_dimensions(opts0: Options) {
	const opts = opts0 as ResolvedOptions;
	return {width: (is_fullscreen()? window.innerWidth  : opts.width),
			height: (is_fullscreen()? window.innerHeight : opts.height)};
}

export function get_tree_dimensions(opts0: Options) {
	const opts = opts0 as ResolvedOptions;
	// get score at each depth used to adjust node separation
	let {width: svgWidth, height: svgHeight} = get_svg_dimensions(opts);
	let maxScore = 0;
	let generation: Record<number, number> = {};

	// Calculate label length factor
	const getLabelFactor = (person: PedigreeDatasetNode) => {
		if (!person.display_name) return 1;

		// Increase factor based on display name length
		const nameFactor = Math.max(1, person.display_name.length / 8);

		// Additional space for gene tests or other attributes
		const attributesFactor = person.hasOwnProperty('gene_test') ? 1.3 : 1;

		return nameFactor * attributesFactor;
	};

	for(let i=0; opts.dataset !== undefined && i < opts.dataset.length; i++) {
		let depth = getDepth(opts.dataset, opts.dataset[i].name);
		let children = getAllChildren(opts.dataset, opts.dataset[i]);

		// Add label length factor to the score
		const labelFactor = getLabelFactor(opts.dataset[i]);

		// score based on no. of children, label length, and if parent defined
		let score = (1 + (children.length > 0 ? 0.55 + (children.length * 0.25) : 0) +
			(opts.dataset[i].father ? 0.25 : 0)) * labelFactor;

		if(depth in generation) {
			generation[depth] += score;
		} else {
			generation[depth] = score;
		}

		if(generation[depth] > maxScore)
			maxScore = generation[depth];
	}

	let max_depth = Object.keys(generation).length * opts.symbol_size * 3.5;
	let tree_width =  (svgWidth - opts.symbol_size > maxScore * opts.symbol_size * 1.65 ?
		svgWidth - opts.symbol_size : maxScore * opts.symbol_size * 1.65);
	let tree_height = (svgHeight - opts.symbol_size > max_depth ?
		svgHeight - opts.symbol_size : max_depth);

	return {
		width: tree_width * opts.horizontalSpacingFactor,
		height: tree_height * opts.verticalSpacingFactor
	};
}

export function deepMerge<T>(target: T, source: T) {
	const result = {...target};

	for (const key in source) {
		if (source[key] instanceof Object && target[key] instanceof Object) {
			if (Array.isArray(source[key]) && Array.isArray(target[key])) {
				result[key] = source[key];
			} else {
				result[key] = deepMerge(target[key], source[key]);
			}
		} else {
			result[key] = source[key];
		}
	}

	return result;
}


export function buildPerson(id: string, displayName: string, sex: Sex, father?: string, mother?: string, topLevel: boolean = false, noParents: boolean = false): PedigreeDatasetNode {
	return {
		name: id,
		sex: sex,
		top_level: topLevel,
		status: "0",
		display_name: displayName,
		father,
		mother,
		noparents: noParents
	} as PedigreeDatasetNode
}

export function getNodeWidthMultiplier(
	opts: Options,
	node: HierarchyNode<PedigreeDatasetNode>
): number {
	// Base multiplier (symbol itself)
	let widthMultiplier = 1.0;

	// Check if the node has a display name
	if (node.data.display_name) {
		// Estimate width based on character count (adjust multiplier as needed)
		const charWidth = 0.5; // Character width relative to symbol size
		const nameWidthMultiplier = Math.max(1, (node.data.display_name.length * charWidth) / 3);
		widthMultiplier = Math.max(widthMultiplier, nameWidthMultiplier);
	}

	// Check for gene test results that need to be displayed
	const geneTests = [
		'brca1_gene_test', 'brca2_gene_test', 'palb2_gene_test', 'atm_gene_test',
		'chek2_gene_test', 'bard1_gene_test', 'rad51d_gene_test', 'rad51c_gene_test',
		'brip1_gene_test'
	];

	let geneTestCount = 0;
	for (const test of geneTests) {
		if (node.data[test] && node.data[test].result && node.data[test].result !== '-') {
			geneTestCount++;
		}
	}

	// Add width for gene tests
	if (geneTestCount > 0) {
		widthMultiplier = Math.max(widthMultiplier, 1 + (geneTestCount * 0.3));
	}

	// Check for cancer diagnoses info
	const cancerTypes = [
		'breast_cancer_diagnosis_age', 'breast_cancer_dcis_diagnosis_age', 'breast_cancer2_diagnosis_age',
		'ovarian_cancer_diagnosis_age', 'prostate_cancer_diagnosis_age',
		'pancreatic_cancer_diagnosis_age', 'other_cancer_diagnosis_age'
	];

	let cancerInfoCount = 0;
	for (const cancer of cancerTypes) {
		if (node.data[cancer]) {
			cancerInfoCount++;
		}
	}

	// Add width for cancer diagnoses
	if (cancerInfoCount > 0) {
		widthMultiplier = Math.max(widthMultiplier, 1 + (cancerInfoCount * 0.4));
	}

	// Check for notes
	if (node.data.notes) {
		const words = node.data.notes.split(' ');
		const wordsPerLine = 4;
		const lineCount = Math.ceil(words.length / wordsPerLine);
		const longestLineLength = Math.min(
			...Array.from({length: lineCount}, (_, i) =>
				words.slice(i * wordsPerLine, (i + 1) * wordsPerLine).join(' ').length
			)
		);

		// Add width for notes
		const notesWidthMultiplier = Math.max(1, (longestLineLength * 0.4) / 3);
		widthMultiplier = Math.max(widthMultiplier, notesWidthMultiplier);
	}

	// Add width for BC pathology info
	const pathologyTypes = ['er_bc_pathology', 'pr_bc_pathology', 'her2_bc_pathology', 'ck14_bc_pathology', 'ck56_bc_pathology'];
	let pathologyCount = 0;

	for (const pathology of pathologyTypes) {
		if (node.data[pathology]) {
			pathologyCount++;
		}
	}

	if (pathologyCount > 0) {
		widthMultiplier = Math.max(widthMultiplier, 1 + (pathologyCount * 0.25));
	}

	// Check for other displayed labels
	if (opts.labels && Array.isArray(opts.labels)) {
		// Add additional width for displayed labels
		for (const label of opts.labels.flat()) {
			if (node.data[label] && ['age', 'yob', 'alleles'].includes(label)) {
				widthMultiplier += 0.3;
			}
		}
	}

	return widthMultiplier;
}