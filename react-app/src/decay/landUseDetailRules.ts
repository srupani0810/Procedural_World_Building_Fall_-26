/**
 * Stage 6 — land-use ground detail rules.
 * Named thresholds only. No Math.random / seed / % N as decision inputs.
 * Placement reads plot geometry, land use, road class, and city fields.
 */

import type { LandUse } from './landUse.ts'
import type { RoadTier } from './params.ts'
import { BAY_WIDTH_M, TANK_YARD_M2 } from './typologyRules.ts'

/* ── Named constants ───────────────────────────────────────────────────── */

/** Yard / park trees: one per N m² of plantable area. */
export const TREE_AREA_M2 = 48
/** Fence segment length along the plot perimeter (m). */
export const FENCE_SEG_M = 3.0
/** Wear ≥ this → drop every other fence segment (gaps). */
export const FENCE_GAP_WEAR = 1.6
/** Wear ≥ this → keep at most 1 in 3 fence segments. */
export const FENCE_SPARSE_WEAR = 2.4
/** Main-street lamp spacing (m). */
export const LAMP_SPACING_MAIN = 16
/** Collector lamp spacing (m). */
export const LAMP_SPACING_COLLECTOR = 24
/** Local streets: no lamps (spacing ∞). */
export const LAMP_SPACING_LOCAL = 0
/** Sidewalk strip width by road tier (m). */
export const SIDEWALK_W: Record<RoadTier, number> = {
  main: 1.6,
  collector: 1.2,
  local: 0.85,
}
/** Curb edge width outside the road half (m). */
export const CURB_W = 0.18
/** Center-line dash length / gap on mains (m). */
export const LANE_DASH_M = 2.4
export const LANE_GAP_M = 2.8
/** Zebra band width at main×main crossings (m). */
export const CROSSING_BAND_M = 0.55
/** Industrial crates per frontage bay. */
export const CRATE_BAY_M = BAY_WIDTH_M
/** Soft caps so land-use detail stays under the triangle budget. */
export const LU_MAX_PAD = 3200
export const LU_MAX_FENCE = 2800
export const LU_MAX_TREE = 1800
export const LU_MAX_LAMP = 700
export const LU_MAX_STRIP = 2400
export const LU_MAX_MARK = 1800
export const LU_MAX_CRATE = 1600
export const LU_MAX_RAIL = 1200
/** Far LOD: collapse plot props when a 1 m pad projects below this (px). */
export const LU_FAR_PX = 6
/** Re-export tank threshold for industrial yard rule. */
export const LU_TANK_YARD_M2 = TANK_YARD_M2

/* ── Palette (muted ground; buildings still lead) ──────────────────────── */

export const LU_GROUND = {
  greenLit: '#9CB090',
  greenDeep: '#5E7260',
  stoneLit: '#D9C4B0',
  stoneDeep: '#9A8478',
  earth: '#A89078',
  plum: '#7A6280',
  lav: '#6F6296',
  curb: '#C8B8A8',
  walk: '#D4C8B8',
  zebra: '#E8DFD0',
  dash: '#B8A898',
  fence: '#6A5E52',
  fenceGone: '#5E7260',
  trunk: '#5A4A3A',
  crown: '#6E8A68',
  crownTall: '#4E6A50',
  lamp: '#EBD9B4',
  crate: '#8A6A4A',
  drum: '#6E5A48',
  rail: '#6A5A52',
  plaza: '#D9C4B0',
} as const

export type LuKind =
  | 'pad'
  | 'fence'
  | 'tree'
  | 'lamp'
  | 'strip'
  | 'mark'
  | 'crate'
  | 'rail'

export const LU_KINDS: readonly LuKind[] = [
  'pad',
  'fence',
  'tree',
  'lamp',
  'strip',
  'mark',
  'crate',
  'rail',
] as const

/** Lamp spacing from road tier (0 = none). */
export function lampSpacingForTier(tier: RoadTier): number {
  if (tier === 'main') return LAMP_SPACING_MAIN
  if (tier === 'collector') return LAMP_SPACING_COLLECTOR
  return LAMP_SPACING_LOCAL
}

/** Tree count from plantable area — floor division, no remainder pick. */
export function treeCountFromArea(areaM2: number): number {
  if (areaM2 < TREE_AREA_M2 * 0.45) return 0
  return Math.max(0, Math.floor(areaM2 / TREE_AREA_M2))
}

/** Fence segments that remain at this wear (rule gaps, no seed). */
export function fenceSegmentKept(index: number, wear: number): boolean {
  if (wear < FENCE_GAP_WEAR) return true
  if (wear < FENCE_SPARSE_WEAR) return index % 2 === 0
  return index % 3 === 0
}

/** Crate / drum count from plot frontage. */
export function crateCountFromFrontage(frontageM: number): number {
  return Math.max(0, Math.min(5, Math.round(frontageM / CRATE_BAY_M) - 1))
}

export function landUseDetailSummary(use: LandUse): string {
  switch (use) {
    case 'housing':
      return 'yard + fence + green + trees'
    case 'commerce':
      return 'forecourt + sidewalk + lamps'
    case 'industry':
    case 'yard':
      return 'paved yard + docks + crates (+ tank/rail by rule)'
    case 'civic':
      return 'plaza + tree row + steps'
    case 'park':
    case 'farm':
    case 'backYard':
      return 'grass/scrub + trees + earth from stage'
    default:
      return 'ground pad'
  }
}
