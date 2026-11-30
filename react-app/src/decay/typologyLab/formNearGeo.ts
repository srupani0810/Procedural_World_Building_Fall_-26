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

function labCtx(variantIndex: number) {
  return {
    corner: variantIndex % 2 === 0,
    heightField: 0.35 + (variantIndex % 6) * 0.1,
    preferIndustrialProps: true,
  }
}

/** Recipe caption under each lab building. */
export function recipeLabelForFormVariant(
  form: BuildingFormId,
  seed: number,
  variantIndex: number,
): string {
  const plotId = plotIdFor(form, seed, variantIndex)
  const { recipe } = sampleRecipeWithTrace(plotId, asGrammarForm(form), labCtx(variantIndex))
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
    labCtx(variantIndex),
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
  const s = seedFromPlot(plotIdFor(form, seed, variantIndex))
  const land =
    form === 'factory' ||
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
          : 2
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
