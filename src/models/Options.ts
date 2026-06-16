import {PedigreeDatasetNode} from "@/models/PedigreeDatasetNode.ts";
import {DiseaseSetting} from "@/models/DiseaseSetting.ts";
import {DisplayType} from "@/models/Types/displayType.ts";

export interface Options {
    hostElementId: string
    width?: number
    dataset?: PedigreeDatasetNode[]
    height?: number
    symbol_size?: number
    symbolStrokeWidth?: number
    symbolStrokeColor?: string
    highlightSelected?: boolean
    highlightSelectedColor?: string
    highlightSelectedWidth?: number
    horizontalSpacingFactor?: number
    verticalSpacingFactor?: number
    font_size?: string
    font_family?: string
    font_weight?: number
    background?: string
    hasBorder?: boolean
    node_background?: string
    displayType?: DisplayType
    zoomIn?: number
    zoomOut?: number
    zoomSrc?: ('wheel'|'button')[]
    initialTransform?: { x: number; y: number; k: number }
    labels?: (string[] | string)[]
    keep_proband_on_reset?: boolean
    diseases?: DiseaseSetting[]
    DEBUG?: boolean
    onTransformChange?: (transform: { x: number; y: number; k: number }) => void
    nodeClick?: (node: PedigreeDatasetNode) => void
    validate?: ((opts: Options) => boolean) | boolean
}

/**
 * Keys that {@link build} always populates from its `defaults` before any
 * rendering runs. Inside the library these are guaranteed present.
 */
type DefaultedKeys =
    | 'width' | 'dataset' | 'height' | 'symbol_size'
    | 'horizontalSpacingFactor' | 'verticalSpacingFactor'
    | 'zoomSrc' | 'zoomIn' | 'zoomOut' | 'diseases' | 'labels'
    | 'keep_proband_on_reset' | 'font_size' | 'font_family'
    | 'font_weight' | 'background' | 'node_background' | 'validate' | 'DEBUG'

/**
 * The shape of an options object once it has been merged with the library
 * defaults in {@link build}. Public entry points accept a partial {@link Options};
 * internal helpers narrow to this so the always-defaulted fields are non-optional.
 */
export type ResolvedOptions = Options & Required<Pick<Options, DefaultedKeys>>
