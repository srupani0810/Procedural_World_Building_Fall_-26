/**
 * Per-form story ranges from the Height field (0–1).
 * Stage C2: spread across form range; shaft aspect cap (2.2, or ~4 downtown/tower);
 * downtown peak via centrality. Deterministic. No Math.random.
 */

import {
  BUILDING_FORM_IDS,
  buildingTypeTable,
  type BuildingFormId,
  typeStoryRange,
} from './buildingTypeTable.ts'
import { storiesFromSiteRules } from './typologyRules.ts'
import type { GrammarFormId } from './typologyGrammar.ts'

export type FormHeightRange = { min: number; max: number }

/** Legacy city keys — heavy/rail alias table ids heavyPlant/railYard. */
export type FormHeightKind =
  | BuildingFormId
  | 'heavy'
  | 'rail'

function rangeFor(k: FormHeightKind): FormHeightRange {
  if (k === 'heavy') return typeStoryRange('heavyPlant')
  if (k === 'rail') return typeStoryRange('railYard')
  return typeStoryRange(k)
}

/**
 * Live story ranges from the shared type table.
 * Prefer typeStoryRange(formId); kept for older call sites.
 */
export const FORM_HEIGHT_RANGES: Record<FormHeightKind, FormHeightRange> = {
  get row() {
    return rangeFor('row')
  },
  get walkup() {
    return rangeFor('walkup')
  },
  get tenement() {
    return rangeFor('tenement')
  },
  get cornerShop() {
    return rangeFor('cornerShop')
  },
  get mainBlock() {
    return rangeFor('mainBlock')
  },
  get downtownBlock() {
    return rangeFor('downtownBlock')
  },
  get officeTower() {
    return rangeFor('officeTower')
  },
  get factory() {
    return rangeFor('factory')
  },
  get warehouse() {
    return rangeFor('warehouse')
  },
  get heavyPlant() {
    return rangeFor('heavyPlant')
  },
  get railYard() {
    return rangeFor('railYard')
  },
  get civic() {
    return rangeFor('civic')
  },
  get heavy() {
    return rangeFor('heavy')
  },
  get rail() {
    return rangeFor('rail')
  },
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v))
}

/**
 * Soft edge taper on the field — lowers toward the rim without flattening
 * the noise. strength 0 = none; default gentle.
 */
export function taperFieldTowardEdge(
  field: number,
  rim: number,
  strength = 0.28,
): number {
  const t = clamp01(field)
  const edge = clamp01(rim)
  return clamp01(t * (1 - strength * edge * edge))
}

/** Deterministic 0–1 hash from integers (no Math.random). */
export function heightNoise01(plotId: number, salt = 17): number {
  let h = (plotId * 747796405 + salt * 2891336453) >>> 0
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  h = Math.imul(h ^ (h >>> 13), 3266489917)
  h ^= h >>> 16
  return (h >>> 0) / 4294967295
}

/**
 * Mix Height field with centrality falloff and a small plot noise.
 * heightRange 0–1: 0 = flat (ignore centrality), 1 = strong core→edge falloff.
 */
export function fieldWithCentrality(
  heightField: number,
  centrality: number,
  heightRange = 0.55,
  noise01 = 0.5,
): number {
  const f = clamp01(heightField)
  const c = clamp01(centrality)
  const hr = clamp01(heightRange)
  // Blend field toward centrality as heightRange rises; tiny noise (±0.06).
  const mixed = f * (1 - 0.55 * hr) + c * (0.55 * hr)
  const n = (noise01 - 0.5) * 0.12 * (0.35 + 0.65 * hr)
  return clamp01(mixed + n)
}

/**
 * Downtown / tower: pull harder toward centrality so the skyline peaks at center.
 * Very-central plots (c ≥ 0.78) sit in the upper third of the form range.
 */
export function fieldWithDowntownPeak(
  heightField: number,
  centrality: number,
  heightRange = 0.55,
  noise01 = 0.5,
): number {
  const base = fieldWithCentrality(
    heightField,
    centrality,
    heightRange,
    noise01,
  )
  const c = clamp01(centrality)
  const hr = clamp01(heightRange)
  // Extra core lift — grows with heightRange and centrality.
  const peak = c * c * (0.35 + 0.55 * hr)
  const coreBoost = c >= 0.78 ? 0.22 * hr : c >= 0.62 ? 0.1 * hr : 0
  return clamp01(base * (1 - 0.4 * hr) + peak + coreBoost)
}

/**
 * Equal-width bins across [min, max] — avoids Math.round mid-bin clumps.
 * t∈[0,1] → roughly uniform share of each integer story in the range.
 */
export function storiesFromField(
  range: FormHeightRange,
  field01: number,
): number {
  const t = clamp01(field01)
  const span = range.max - range.min + 1
  if (span <= 1) return range.min
  const idx = Math.min(span - 1, Math.floor(t * span))
  return range.min + idx
}

/** Aspect-ratio cap: world height ≤ ratio × narrow shaft side. */
export function aspectCapRatio(formId: BuildingFormId): number {
  if (formId === 'downtownBlock' || formId === 'officeTower') return 4
  return 2.2
}

/**
 * Narrow side of the building's main volume (massed footprint), not the plot.
 * Row houses: use lot depth — party-wall width is not the slender axis.
 * Towers/downtown use min(w,d) with a higher ratio so setbacks read slender.
 */
export function shaftNarrowSide(
  formId: BuildingFormId,
  width: number,
  depth: number,
): number {
  if (formId === 'row') return Math.max(0.5, depth)
  return Math.max(0.5, Math.min(width, depth))
}

export type HeightCapAuditEntry = {
  formId: BuildingFormId
  plotId: number
  field01: number
  uncapped: number
  maxByCap: number
  capped: number
  loweredBy: number
  narrow: number
  ratio: number
  tooSmallForMin: boolean
}

const heightCapAuditBuf: HeightCapAuditEntry[] = []

export function beginHeightCapAudit() {
  heightCapAuditBuf.length = 0
}

export function takeHeightCapAudit(): HeightCapAuditEntry[] {
  const out = heightCapAuditBuf.slice()
  heightCapAuditBuf.length = 0
  return out
}

/**
 * Stage C2 height: spread form range × centrality(/peak) × noise, then shaft cap.
 * Cap may leave a building below storyMin when the shaft is too small (reported).
 */
export function storiesFromFormFields(
  formId: BuildingFormId,
  opts: {
    heightField: number
    centrality: number
    heightRange?: number
    plotId: number
    width: number
    depth: number
    storyHeight: number
    /** Override aspect ratio (default from form). */
    aspectRatio?: number
    /** When false, skip audit buffer. */
    recordAudit?: boolean
  },
): number {
  // Stage 1: stories from centrality + plot area (typologyRules), then shaft cap.
  const area = Math.max(1, opts.width * opts.depth)
  const site = storiesFromSiteRules(formId as GrammarFormId, {
    centrality: opts.centrality,
    plotArea: area,
    plotWidth: opts.width,
    plotDepth: opts.depth,
    heightField: opts.heightField,
  })
  const uncapped = site.stories
  const range = typeStoryRange(formId)
  const isPeak = formId === 'downtownBlock' || formId === 'officeTower'
  const storyH = Math.max(1.5, opts.storyHeight)
  const narrow = shaftNarrowSide(formId, opts.width, opts.depth)
  const ratio = opts.aspectRatio ?? aspectCapRatio(formId)
  const maxByCapRaw = Math.floor((ratio * narrow) / storyH + 1e-6)
  let stories: number
  if (isPeak) {
    const capCeil = Math.max(1, maxByCapRaw)
    stories = Math.min(uncapped, capCeil, range.max)
    if (capCeil >= range.min) stories = Math.max(range.min, stories)
    stories = Math.max(1, stories)
  } else {
    const maxByCap = Math.max(range.min, maxByCapRaw)
    stories = Math.min(uncapped, maxByCap)
    stories = Math.max(range.min, Math.min(range.max, stories))
  }
  // Stage 1: outside downtown core, never above MAX via site rule already;
  // shaft cap may still lower.
  const tooSmallForMin = maxByCapRaw < range.min
  if (opts.recordAudit !== false) {
    heightCapAuditBuf.push({
      formId,
      plotId: opts.plotId,
      field01: clamp01(opts.centrality),
      uncapped,
      maxByCap: maxByCapRaw,
      capped: stories,
      loweredBy: Math.max(0, uncapped - stories),
      narrow,
      ratio,
      tooSmallForMin,
    })
  }
  return stories
}

/** Re-apply shaft aspect cap after fit has the final main-volume size. */
export function applyShaftCapToStories(
  formId: BuildingFormId,
  stories: number,
  width: number,
  depth: number,
  storyHeight: number,
): { stories: number; tooSmallForMin: boolean; maxByCap: number } {
  const range = typeStoryRange(formId)
  const ratio = aspectCapRatio(formId)
  const narrow = shaftNarrowSide(formId, width, depth)
  const storyH = Math.max(1.5, storyHeight)
  const maxByCapRaw = Math.floor((ratio * narrow) / storyH + 1e-6)
  const isPeak =
    formId === 'downtownBlock' || formId === 'officeTower'
  let next = Math.round(stories)
  if (isPeak) {
    const capCeil = Math.max(1, maxByCapRaw)
    next = Math.min(next, capCeil, range.max)
    if (capCeil >= range.min) next = Math.max(range.min, next)
    next = Math.max(1, next)
  } else {
    const maxByCap = Math.max(range.min, maxByCapRaw)
    next = Math.min(next, maxByCap)
    next = Math.max(range.min, Math.min(range.max, next))
  }
  return {
    stories: next,
    tooSmallForMin: maxByCapRaw < range.min,
    maxByCap: maxByCapRaw,
  }
}

export function formHeightRuleLines(): string {
  const parts = BUILDING_FORM_IDS.map((k) => {
    const r = typeStoryRange(k)
    const t = buildingTypeTable[k]
    return `${t.label} ${r.min}–${r.max}`
  })
  return `[height] form×centrality×noise · shaft cap 2.2/4 · ${parts.join(' · ')}`
}
