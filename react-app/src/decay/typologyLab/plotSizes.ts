/**
 * Typical in-city plot footprints for Typology lab (meters ≈ world units).
 * Matches the ranges the city generator aims for per form.
 */

import type { BuildingFormId } from '../buildingTypeTable.ts'
import { BUILDING_TYPE_DEFAULTS } from '../buildingTypeTable.ts'

/** Plot width × depth under each lab building. */
export const LAB_PLOT_SIZE: Record<BuildingFormId, { w: number; d: number }> = {
  row: { w: 6, d: 14 },
  walkup: { w: 9, d: 16 },
  tenement: { w: 12, d: 18 },
  cornerShop: { w: 10, d: 10 },
  mainBlock: { w: 12, d: 16 },
  downtownBlock: { w: 20, d: 24 },
  officeTower: { w: 24, d: 24 },
  factory: { w: 30, d: 40 },
  warehouse: { w: 24, d: 50 },
  heavyPlant: { w: 40, d: 50 },
  railYard: { w: 20, d: 40 },
  civic: { w: 24, d: 30 },
}

/** City default story height (m). */
export const LAB_STORY_HEIGHT = 3.1

/** Building mass inset inside the plot (fraction of plot). */
export const LAB_MASS_FILL = 0.88

export function labMassSize(
  form: BuildingFormId,
  stories: number,
): { width: number; depth: number; height: number } {
  const plot = LAB_PLOT_SIZE[form]
  const t = BUILDING_TYPE_DEFAULTS[form]
  const s = Math.max(t.size.storyMin, Math.min(t.size.storyMax, stories))
  // Mass sits inside the typical plot; table width/depth mults already baked into city plots.
  return {
    width: plot.w * LAB_MASS_FILL,
    depth: plot.d * LAB_MASS_FILL,
    height: s * LAB_STORY_HEIGHT,
  }
}

export function labStoriesForVariant(
  form: BuildingFormId,
  variantIndex: number,
): number {
  const t = BUILDING_TYPE_DEFAULTS[form]
  const span = Math.max(0, t.size.storyMax - t.size.storyMin)
  if (span === 0) return t.size.storyMin
  return t.size.storyMin + (variantIndex % (span + 1))
}

/** Largest plot dimension across a set of forms (for spacing). */
export function maxPlotSpan(forms: BuildingFormId[]): number {
  let m = 1
  for (const f of forms) {
    const p = LAB_PLOT_SIZE[f]
    m = Math.max(m, p.w, p.d)
  }
  return m
}
