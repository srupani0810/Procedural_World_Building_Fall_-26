/**
 * Near-LOD geometry for Typology lab — reuses city form builders (no duplicates).
 */

import {
  BufferAttribute,
  type BufferGeometry,
} from 'three'
import {
  getBuildingType,
  type BuildingFormId,
} from '../buildingTypeTable.ts'
import {
  commerceGeometryCached,
  commerceVariantFromInstance,
  commerceVariantFromSeed,
} from '../commerceForms.ts'
import {
  civicGeometryCached,
  civicVariantFromIndex,
} from '../civicForms.ts'
import {
  industryGeometryCached,
  industryVariantFromIndex,
  type IndustryKind,
} from '../industryForms.ts'
import {
  officeTowerGeometryCached,
  officeTowerVariantFromSeed,
} from '../officeTowerForm.ts'
import {
  rowHouseGeometryCached,
  rowVariantFromSeed,
} from '../rowHouseForm.ts'
import {
  tenementGeometryCached,
  tenementVariantFromSeed,
} from '../tenementHouseForm.ts'
import {
  walkupHouseGeometryCached,
  walkupVariantFromSeed,
} from '../walkupHouseForm.ts'
import { wallFamilyIdForBuilding, seedFromPlot } from '../buildingWearMaterial.ts'
import {
  formatRecipeLabel,
  formatTraceLabel,
  sampleRecipeWithTrace,
  type GrammarFormId,
} from '../typologyGrammar.ts'
import { formatRuleTrace } from '../typologyRules.ts'

export const TYPOLOGY_FORMS: BuildingFormId[] = [
  'row',
  'walkup',
  'tenement',
  'cornerShop',
  'mainBlock',
  'downtownBlock',
  'officeTower',
  'factory',
  'warehouse',
  'heavyPlant',
  'railYard',
  'civic',
]

/** Lab “show 12 variants” — matches per-form archetype budgets (≤12). */
export const TYPOLOGY_VARIANT_COUNT = 12

function asGrammarForm(form: BuildingFormId): GrammarFormId {
  return form as GrammarFormId
}

/** Lab variants = 12 distinct site conditions (not seed rolls). */
function labCtx(variantIndex: number, form?: BuildingFormId) {
  const i = Math.max(0, Math.min(11, variantIndex))
  // Civic: pair each of 6 kinds with a site that triggers CIVIC_KIND_FROM_SITE.
  // Indices 0–5 and 6–11 cycle the same six kinds (budget 6).
  if (form === 'civic') {
    const kind = i % 6
    const sites = [
      // townHall
      {
        corner: false,
        centrality: 0.85,
        plotWidth: 28,
        plotDepth: 30,
        plotArea: 840,
        districtId: 3,
        roadAccess: 0.7,
        nearMain: true,
      },
      // library
      {
        corner: false,
        centrality: 0.48,
        plotWidth: 22,
        plotDepth: 16,
        plotArea: 352,
        districtId: 4,
        roadAccess: 0.45,
        nearMain: false,
      },
      // school
      {
        corner: false,
        centrality: 0.28,
        plotWidth: 32,
        plotDepth: 28,
        plotArea: 896,
        districtId: 0,
        roadAccess: 0.3,
        nearMain: false,
      },
      // fireStation
      {
        corner: true,
        centrality: 0.4,
        plotWidth: 20,
        plotDepth: 22,
        plotArea: 440,
        districtId: 2,
        roadAccess: 0.75,
        nearMain: true,
      },
      // courthouse
      {
        corner: false,
        centrality: 0.65,
        plotWidth: 30,
        plotDepth: 28,
        plotArea: 840,
        districtId: 3,
        roadAccess: 0.55,
        nearMain: true,
      },
      // marketHall
      {
        corner: false,
        centrality: 0.5,
        plotWidth: 36,
        plotDepth: 18,
        plotArea: 648,
        districtId: 5,
        roadAccess: 0.7,
        nearMain: true,
      },
    ] as const
    const s = sites[kind]!
    return {
      corner: s.corner,
      heightField: s.centrality,
      centrality: s.centrality,
      preferIndustrialProps: false,
      plotWidth: s.plotWidth,
      plotDepth: s.plotDepth,
      plotArea: s.plotArea,
      districtNoise: s.districtId / 5,
      districtId: s.districtId,
      flatness: 0.65,
      roadAccess: s.roadAccess,
      roadClass: s.nearMain ? 3 : 1,
      nearMain: s.nearMain,
    }
  }
  const centrality = 0.15 + (i / 11) * 0.8
  const w = 6 + (i % 4) * 4
  const d = 10 + Math.floor(i / 3) * 8
  return {
    corner: i % 3 === 0,
    heightField: centrality,
    centrality,
    preferIndustrialProps: true,
    plotWidth: w,
    plotDepth: d,
    plotArea: w * d,
    districtNoise: i / 11,
    districtId: Math.min(5, Math.floor((i / 11) * 6)),
    flatness: 0.4 + (i % 5) * 0.1,
    roadAccess: centrality,
    roadClass: i >= 8 ? 3 : i >= 4 ? 2 : 1,
  }
}

/**
 * 16 site contexts for the Variation grid — continuous site fields only
 * (no seed % N decisions). Aimed so WEATHERING_PERSONALITY covers damp /
 * leak / rust / peel / structural / clean-neglect across the grid.
 */
export function variationCtxForIndex(index: number, form?: BuildingFormId) {
  const i = Math.max(0, Math.min(15, index | 0))
  const base = labCtx(i % 12, form)
  // Four cells per personality band; within-band continuous jitter only.
  const band = Math.floor(i / 4) // 0 damp · 1 peel/commerce · 2 rust/ind · 3 clean/struct
  const slot = i % 4
  const jitter = slot / 3
  if (band === 0) {
    // damp/biological: low flatness, deep shade, sheltered, near green
    return {
      ...base,
      landUse: 'housing',
      wear: 2.15 + jitter * 0.2,
      centrality: 0.18 + jitter * 0.12,
      flatness: 0.12 + jitter * 0.08,
      roadAccess: 0.12 + jitter * 0.1,
      heightField: 0.72 + jitter * 0.15,
      plotWidth: 7 + slot,
      plotDepth: 22 + slot * 2,
      plotArea: (7 + slot) * (22 + slot * 2),
      nearMain: false,
      corner: false,
      districtId: 0,
      districtNoise: 0.08 + jitter * 0.1,
    }
  }
  if (band === 1) {
    // 0–1 peeling/bleached commerce; 2–3 leaking-roof (flat + low upkeep)
    const leak = slot >= 2
    return {
      ...base,
      landUse: leak ? 'housing' : 'commerce',
      wear: leak ? 2.35 + (slot - 2) * 0.15 : 2.05 + slot * 0.15,
      centrality: leak ? 0.22 + (slot - 2) * 0.08 : 0.48 + slot * 0.12,
      flatness: leak ? 0.88 : 0.62 + slot * 0.08,
      roadAccess: leak ? 0.3 : 0.55 + slot * 0.12,
      heightField: leak ? 0.28 : 0.45 + slot * 0.08,
      plotWidth: leak ? 16 + slot : 14 + slot * 2,
      plotDepth: leak ? 14 : 16 + slot,
      plotArea: leak
        ? (16 + slot) * 14
        : (14 + slot * 2) * (16 + slot),
      nearMain: !leak,
      corner: slot === 0,
      districtId: leak ? 2 : 4,
      districtNoise: leak ? 0.35 : 0.55 + slot * 0.1,
    }
  }
  if (band === 2) {
    // rust-dominant: industry / metal-heavy
    return {
      ...base,
      landUse: 'industry',
      wear: 2.2 + jitter * 0.2,
      centrality: 0.2 + jitter * 0.15,
      flatness: 0.75 + jitter * 0.1,
      roadAccess: 0.4 + jitter * 0.15,
      heightField: 0.35 + jitter * 0.1,
      plotWidth: 22 + slot * 3,
      plotDepth: 28 + slot * 2,
      plotArea: (22 + slot * 3) * (28 + slot * 2),
      nearMain: slot >= 2,
      corner: slot === 1,
      districtId: 3,
      districtNoise: 0.4 + jitter * 0.15,
      preferIndustrialProps: true,
    }
  }
  // clean-neglect (core) + structural (rim / high wear) — dry enough to beat damp
  const structural = slot >= 2
  return {
    ...base,
    landUse: 'housing',
    wear: structural ? 2.85 + (slot - 2) * 0.1 : 1.75 + slot * 0.12,
    centrality: structural ? 0.1 + (slot - 2) * 0.06 : 0.82 + slot * 0.06,
    flatness: structural ? 0.72 : 0.68,
    roadAccess: structural ? 0.45 : 0.85,
    heightField: structural ? 0.22 : 0.5,
    plotWidth: structural ? 10 : 12,
    plotDepth: structural ? 12 : 15,
    plotArea: structural ? 120 : 180,
    nearMain: !structural,
    corner: structural && slot === 3,
    districtId: structural ? 2 : 5,
    districtNoise: structural ? 0.28 : 0.88,
  }
}

export function variationPlotId(
  form: BuildingFormId,
  seed: number,
  index: number,
): number {
  const fi = Math.max(0, TYPOLOGY_FORMS.indexOf(form))
  return Math.abs(seed | 0) * 97 + index * 173 + fi * 19 + 901
}

/** Recipe caption under each lab building. */
export function recipeLabelForFormVariant(
  form: BuildingFormId,
  seed: number,
  variantIndex: number,
): string {
  const plotId = plotIdFor(form, seed, variantIndex)
  const { recipe } = sampleRecipeWithTrace(
    plotId,
    asGrammarForm(form),
    labCtx(variantIndex, form),
  )
  return formatRecipeLabel(recipe)
}

/** Recipe + rule trace for lab selection / labels. */
export function recipeAndTraceForFormVariant(
  form: BuildingFormId,
  seed: number,
  variantIndex: number,
): { recipe: string; traceCompact: string; traceLines: string } {
  const plotId = plotIdFor(form, seed, variantIndex)
  const { recipe, trace } = sampleRecipeWithTrace(
    plotId,
    asGrammarForm(form),
    labCtx(variantIndex, form),
  )
  return {
    recipe: formatRecipeLabel(recipe),
    traceCompact: formatTraceLabel(trace),
    traceLines: formatRuleTrace(trace),
  }
}

function industryKindOf(form: BuildingFormId): IndustryKind {
  if (form === 'warehouse') return 'warehouse'
  if (form === 'heavyPlant') return 'heavy'
  if (form === 'railYard') return 'rail'
  return 'factory'
}

function plotIdFor(form: BuildingFormId, seed: number, variantIndex: number): number {
  const fi = Math.max(0, TYPOLOGY_FORMS.indexOf(form))
  return Math.abs(seed | 0) * 97 + variantIndex * 131 + fi * 17 + 40
}

/** Near-LOD mesh for one seeded variant — clones are owned by the caller. */
export function nearGeometryForFormVariant(
  form: BuildingFormId,
  seed: number,
  variantIndex: number,
): BufferGeometry {
  const plotId = plotIdFor(form, seed, variantIndex)
  const heightField = 0.35 + (variantIndex % 6) * 0.1
  const rim = (variantIndex % 5) * 0.2

  if (form === 'row') {
    const stories = 2 + (variantIndex % 3)
    const v = rowVariantFromSeed(plotId, variantIndex % 3, 3, stories, variantIndex % 2 === 0)
    return rowHouseGeometryCached(v, 'near').clone()
  }
  if (form === 'walkup') {
    const stories = 4 + (variantIndex % 3)
    const v = walkupVariantFromSeed(plotId, rim, variantIndex % 2 === 0, stories)
    return walkupHouseGeometryCached(v, 'near').clone()
  }
  if (form === 'tenement') {
    const stories = 4 + (variantIndex % 3)
    const v = tenementVariantFromSeed(
      plotId,
      rim,
      variantIndex % 2 === 0,
      stories,
      heightField,
    )
    return tenementGeometryCached(v, 'near').clone()
  }
  if (form === 'officeTower') {
    const t = getBuildingType('officeTower')
    const stories =
      t.size.storyMin + (variantIndex % Math.max(1, t.size.storyMax - t.size.storyMin + 1))
    const v = officeTowerVariantFromSeed(plotId, stories)
    return officeTowerGeometryCached(v, 'near').clone()
  }
  if (form === 'cornerShop' || form === 'mainBlock') {
    const v = commerceVariantFromSeed(
      plotId,
      rim,
      form === 'cornerShop',
      heightField,
    )
    return commerceGeometryCached(v, 'near').clone()
  }
  if (form === 'downtownBlock') {
    const t = getBuildingType('downtownBlock')
    const stories =
      t.size.storyMin + (variantIndex % Math.max(1, t.size.storyMax - t.size.storyMin + 1))
    const v = commerceVariantFromInstance(plotId, 'downtownBlock', stories, rim, heightField)
    return commerceGeometryCached(v, 'near').clone()
  }
  if (form === 'civic') {
    void plotId
    const v = civicVariantFromIndex(variantIndex)
    return civicGeometryCached(v, 'near').clone()
  }

  const kind = industryKindOf(form)
  void plotId
  const v = industryVariantFromIndex(kind, variantIndex)
  return industryGeometryCached(v, 'near').clone()
}

/** Attach the city wear attribute set (same 8 attrs — total stays within 12). */
export function attachTypologyWearAttrs(
  geo: BufferGeometry,
  stage: number,
  form: BuildingFormId,
  seed: number,
  variantIndex: number,
  opts?: {
    /** Override plot id used for aSeed (Variation grid). */
    plotId?: number
    /** Override land-use class: 0 industry, 1 commerce, 2 housing, 3 civic. */
    landUse?: number
  },
): BufferGeometry {
  const g = geo
  const n = g.getAttribute('position').count
  const wears = new Float32Array(n)
  const stages = new Float32Array(n)
  const matIds = new Float32Array(n)
  const fails = new Float32Array(n)
  const seeds = new Float32Array(n)
  const lands = new Float32Array(n)
  const lit = new Float32Array(n)
  const claim = new Float32Array(n * 3)
  const mid = wallFamilyIdForBuilding(form)
  const plot =
    opts?.plotId ?? plotIdFor(form, seed, variantIndex)
  const s = seedFromPlot(plot)
  const land =
    opts?.landUse ??
    (form === 'factory' ||
    form === 'warehouse' ||
    form === 'heavyPlant' ||
    form === 'railYard'
      ? 0
      : form === 'cornerShop' ||
          form === 'mainBlock' ||
          form === 'downtownBlock' ||
          form === 'officeTower'
        ? 1
        : form === 'civic'
          ? 3
          : 2)
  const wear = Math.max(0, Math.min(3, stage))
  for (let i = 0; i < n; i++) {
    wears[i] = wear
    stages[i] = wear
    matIds[i] = mid
    seeds[i] = s
    lands[i] = land
    if (wear >= 3) {
      claim[i * 3] = 1
      claim[i * 3 + 1] = 1
      claim[i * 3 + 2] = 1
      lit[i] = 1
    }
  }
  g.setAttribute('aWear', new BufferAttribute(wears, 1))
  g.setAttribute('aStage', new BufferAttribute(stages, 1))
  g.setAttribute('aMatId', new BufferAttribute(matIds, 1))
  g.setAttribute('aFailSide', new BufferAttribute(fails, 1))
  g.setAttribute('aSeed', new BufferAttribute(seeds, 1))
  g.setAttribute('aLandUse', new BufferAttribute(lands, 1))
  g.setAttribute('aReclaimLit', new BufferAttribute(lit, 1))
  g.setAttribute('aClaimBands', new BufferAttribute(claim, 3))
  return g
}

export function triangleCount(geo: BufferGeometry): number {
  const idx = geo.getIndex()
  if (idx) return Math.floor(idx.count / 3)
  const pos = geo.getAttribute('position')
  return pos ? Math.floor(pos.count / 3) : 0
}
