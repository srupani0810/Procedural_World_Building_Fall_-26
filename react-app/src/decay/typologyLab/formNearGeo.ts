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

/** Land-use string for rules from building form family. */
export function landUseForForm(form?: BuildingFormId): string {
  if (!form) return 'housing'
  if (
    form === 'factory' ||
    form === 'warehouse' ||
    form === 'heavyPlant' ||
    form === 'railYard'
  ) {
    return 'industry'
  }
  if (
    form === 'cornerShop' ||
    form === 'mainBlock' ||
    form === 'downtownBlock' ||
    form === 'officeTower'
  ) {
    return 'commerce'
  }
  if (form === 'civic') return 'civic'
  return 'housing'
}

/** Lab variants = 12 distinct site conditions (not seed rolls). */
function labCtx(variantIndex: number, form?: BuildingFormId) {
  const i = Math.max(0, Math.min(11, variantIndex))
  const landUse = landUseForForm(form)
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
      landUse,
    }
  }
  const centrality = 0.15 + (i / 11) * 0.8
  const w = 6 + (i % 4) * 4
  const d = 10 + Math.floor(i / 3) * 8
  return {
    corner: i % 3 === 0,
    heightField: centrality,
    centrality,
    preferIndustrialProps: landUse === 'industry',
    plotWidth: w,
    plotDepth: d,
    plotArea: w * d,
    districtNoise: i / 11,
    districtId: Math.min(5, Math.floor((i / 11) * 6)),
    flatness: 0.4 + (i % 5) * 0.1,
    roadAccess: centrality,
    roadClass: i >= 8 ? 3 : i >= 4 ? 2 : 1,
    landUse,
  }
}

/**
 * 16 site contexts for the Variation grid — continuous site fields only
 * (no seed % N decisions). Land use stays with the form’s family; site
 * knobs spread the form’s allowed WEATHERING_PERSONALITY set.
 */
export function variationCtxForIndex(index: number, form?: BuildingFormId) {
  const i = Math.max(0, Math.min(15, index | 0))
  const base = labCtx(i % 12, form)
  const landUse = landUseForForm(form)
  const band = Math.floor(i / 4)
  const slot = i % 4
  const jitter = slot / 3
  // Shared continuous knobs; family-specific emphasis below.
  const dampish = {
    wear: 2.15 + jitter * 0.2,
    centrality: 0.18 + jitter * 0.12,
    flatness: 0.12 + jitter * 0.08,
    roadAccess: 0.12 + jitter * 0.1,
    heightField: 0.72 + jitter * 0.15,
    plotWidth: 8 + slot,
    plotDepth: 20 + slot * 2,
    plotArea: (8 + slot) * (20 + slot * 2),
    nearMain: false,
    corner: false,
    districtId: 0,
    districtNoise: 0.08 + jitter * 0.1,
  }
  const leakish = {
    wear: 1.95 + jitter * 0.12,
    centrality: 0.35 + jitter * 0.1,
    flatness: 0.92,
    roadAccess: 0.55 + jitter * 0.1,
    heightField: 0.25 + jitter * 0.08,
    plotWidth: 16 + slot,
    plotDepth: 12,
    plotArea: (16 + slot) * 12,
    nearMain: true,
    corner: slot === 0,
    districtId: 2,
    districtNoise: 0.35 + jitter * 0.1,
  }
  const rusty = {
    wear: 2.05 + jitter * 0.15,
    centrality: 0.28 + jitter * 0.1,
    flatness: 0.7,
    roadAccess: 0.7 + jitter * 0.1,
    heightField: 0.3 + jitter * 0.08,
    plotWidth: 18 + slot * 2,
    plotDepth: 24 + slot,
    plotArea: (18 + slot * 2) * (24 + slot),
    nearMain: true,
    corner: slot === 1,
    districtId: 3,
    districtNoise: 0.4 + jitter * 0.12,
    preferIndustrialProps: true,
  }
  const peely = {
    wear: 2.1 + jitter * 0.2,
    centrality: 0.48 + jitter * 0.12,
    flatness: 0.65 + jitter * 0.08,
    roadAccess: 0.55 + jitter * 0.12,
    heightField: 0.45 + jitter * 0.08,
    plotWidth: 14 + slot * 2,
    plotDepth: 16 + slot,
    plotArea: (14 + slot * 2) * (16 + slot),
    nearMain: true,
    corner: slot === 0,
    districtId: 4,
    districtNoise: 0.55 + jitter * 0.12,
  }
  const cleanish = {
    wear: 1.8 + jitter * 0.12,
    centrality: 0.82 + jitter * 0.06,
    flatness: 0.68,
    roadAccess: 0.85,
    heightField: 0.5,
    plotWidth: 12,
    plotDepth: 15,
    plotArea: 180,
    nearMain: true,
    corner: false,
    districtId: 5,
    districtNoise: 0.88,
  }
  const structuralish = {
    wear: 2.85 + jitter * 0.1,
    centrality: 0.1 + jitter * 0.06,
    flatness: 0.72,
    roadAccess: 0.45,
    heightField: 0.22,
    plotWidth: 10,
    plotDepth: 12,
    plotArea: 120,
    nearMain: false,
    corner: slot === 3,
    districtId: 2,
    districtNoise: 0.28,
  }
  const stoneish = {
    wear: 2.2 + jitter * 0.15,
    centrality: 0.55 + jitter * 0.1,
    flatness: 0.5,
    roadAccess: 0.35 + jitter * 0.1,
    heightField: 0.55,
    plotWidth: 22 + slot,
    plotDepth: 26,
    plotArea: (22 + slot) * 26,
    nearMain: true,
    corner: false,
    districtId: 1,
    districtNoise: 0.2 + jitter * 0.1,
  }
  const verdish = {
    wear: 2.4 + jitter * 0.15,
    centrality: 0.4 + jitter * 0.1,
    flatness: 0.6,
    roadAccess: 0.5,
    heightField: 0.4,
    plotWidth: 20,
    plotDepth: 24,
    plotArea: 480,
    nearMain: true,
    corner: slot === 0,
    districtId: 3,
    districtNoise: 0.45,
  }

  let site = dampish
  if (landUse === 'housing') {
    site =
      band === 0
        ? dampish
        : band === 1
          ? leakish
          : band === 2
            ? rusty
            : slot < 2
              ? cleanish
              : structuralish
  } else if (landUse === 'commerce') {
    site =
      band === 0
        ? peely
        : band === 1
          ? leakish
          : band === 2
            ? dampish
            : slot < 2
              ? cleanish
              : structuralish
  } else if (landUse === 'industry') {
    site =
      band === 0
        ? rusty
        : band === 1
          ? structuralish
          : band === 2
            ? leakish
            : dampish
  } else {
    // civic
    site =
      band === 0
        ? stoneish
        : band === 1
          ? dampish
          : band === 2
            ? verdish
            : slot < 2
              ? cleanish
              : structuralish
  }

  return {
    ...base,
    ...site,
    landUse,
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
