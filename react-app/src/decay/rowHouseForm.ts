/**
 * DECAY row house — parts kit + street-rhythm rules.
 * Cap: tone(3) × roof(2) × ridge(2) = 12. Stories via instance scale.
 * Near / mid / far LOD. No Math.random. No wallHex jitter in keys.
 */

import { BufferGeometry } from 'three'
import {
  getBuildingType,
  type BuildingTypeParams,
  type WindowLayoutId,
} from './buildingTypeTable.ts'
import { HOUSE_BEFORE } from './housePalette.ts'
import { FORM_PALETTE_REV } from './formPalette.ts'
import {
  mergeParts,
  partBackExtension,
  partChimney,
  partDoorWithTransom,
  partFarTwoTone,
  partFlatRoofCornice,
  partLowFence,
  partMidFacade,
  partPitchedGable,
  partPorchRoof,
  partStoop,
  partWallMass,
  partWindowGrid4Faces,
} from './houseParts.ts'
import { BAY_WIDTH_M } from './typologyRules.ts'
import { sampleRecipe } from './typologyGrammar.ts'

export type RowRoof = 'flat' | 'gable'
/** Ridge parallel to street (along X) or across the lot (along Z). */
export type RowRidge = 'along' | 'across'
export type RowWindowLayout = WindowLayoutId

/** Canonical mesh height in story units — instance scaleY = storyH × (inst.stories / this). */
export const ROW_MESH_STORIES = 3

/** Before palette brick family only (storyboard housing). */
export const ROW_BRICK_TONES: readonly string[] = [...HOUSE_BEFORE.rowBodies]

export type RowVariant = {
  /** Baked mesh height (always ROW_MESH_STORIES). */
  stories: typeof ROW_MESH_STORIES
  roof: RowRoof
  ridge: RowRidge
  /** Door offset sign on front: −1 left, +1 right (off-center). */
  doorSide: -1 | 1
  doorColorIndex: number
  windows: RowWindowLayout
  corner: boolean
  chimneySide: -1 | 1
  bodyToneIndex: 0 | 1 | 2
  /** Exact palette tone (no ±jitter). */
  wallHex: string
  /** Window columns from bay rule (baked into mesh via table columns). */
  windowCols: number
}

function typeOr(params?: BuildingTypeParams): BuildingTypeParams {
  return params ?? getBuildingType('row')
}

/**
 * Street rhythm: adjacent units share roof family + cornice (plot-level recipe).
 * Site varies: tone by along-street position, ridge from long axis, stories via instance.
 * Corners may break the shared roof family.
 */
export function rowVariantFromSeed(
  _plotId: number,
  unitIndex: number,
  unitCount: number,
  _baseStories: number,
  isCornerPlot: boolean,
  params?: BuildingTypeParams,
): RowVariant {
  const t = typeOr(params)
  const n = Math.max(1, unitCount)
  const i = Math.max(0, Math.min(n - 1, unitIndex))
  const unitW = Math.max(2.2, Math.min(3.4, 12 / Math.max(1, n)))
  const plotDepth = 10
  const along = n <= 1 ? 0.5 : i / (n - 1)
  const corner = isCornerPlot || i === 0 || i === n - 1

  // Neighbor / street rule — one roof family for the whole plot (shared cornice height).
  const streetRecipe = sampleRecipe(_plotId, 'row', {
    corner: false,
    plotWidth: unitW * n,
    plotDepth,
    plotArea: unitW * n * plotDepth,
    centrality: 0.4,
    districtNoise: 0.5,
    districtId: Math.min(5, Math.floor((_plotId % 17) / 3)),
    flatness: 0.65,
    heightField: Math.min(1, Math.max(0, _baseStories / 4)),
  })

  // Corner break: re-sample roof from corner site rule.
  const roofRecipe = corner
    ? sampleRecipe(_plotId * 17 + i * 3, 'row', {
        corner: true,
        plotWidth: unitW,
        plotDepth,
        plotArea: unitW * plotDepth,
        centrality: 0.55,
        districtNoise: along,
        districtId: Math.min(5, Math.floor(along * 6)),
        flatness: 0.55,
        heightField: Math.min(1, Math.max(0, _baseStories / 4)),
      })
    : streetRecipe

  const roof: RowRoof = roofRecipe.roof === 'gableFront' ? 'gable' : 'flat'
  // Long-axis rule: deeper than wide → ridge along street; else across.
  const ridge: RowRidge = plotDepth >= unitW * 1.15 ? 'along' : 'across'

  // District palette tone by position along the street (2–3 tones), not random.
  const tones =
    t.colors.wallTones.length >= 3 ? t.colors.wallTones : ROW_BRICK_TONES
  const bodyToneIndex = (Math.min(2, Math.floor(along * 3)) as 0 | 1 | 2)
  const wallHex = tones[bodyToneIndex] ?? ROW_BRICK_TONES[0]!

  const doorSide: -1 | 1 =
    roofRecipe.facade.doorPattern === 'right' || along > 0.55 ? 1 : -1
  const windowCols = Math.max(
    2,
    Math.min(4, roofRecipe.facade.bays || Math.round(unitW / BAY_WIDTH_M) || 2),
  )

  return {
    stories: ROW_MESH_STORIES,
    roof,
    ridge,
    doorSide,
    doorColorIndex: 0,
    windows: 'even',
    corner,
    chimneySide: 1,
    bodyToneIndex,
    wallHex,
    windowCols,
  }
}

/** Cap: tone(3) × roof(2) × ridge(2) = 12. Stories via instance scale. */
export function rowArchetypeKey(v: RowVariant, params?: BuildingTypeParams): string {
  const t = typeOr(params)
  return [
    FORM_PALETTE_REV,
    'row',
    `b${v.bodyToneIndex}`,
    `r${v.roof === 'flat' ? 'f' : 'g'}`,
    `g${v.ridge === 'along' ? 'a' : 'c'}`,
    [
      v.windowCols || t.windows.columns,
      t.colors.trim,
      t.colors.roof,
    ].join(':'),
  ].join('|')
}

/** Near LOD — full parts kit + 4-face window grid. */
export function buildRowHouseGeometry(
  v: RowVariant,
  params?: BuildingTypeParams,
): BufferGeometry {
  const parts: BufferGeometry[] = []
  const t = typeOr(params)
  const stories = v.stories
  const doorX = v.doorSide * Math.max(0.12, t.entrance.doorOffset || 0.22)
  const doorHex = t.colors.doorTones[v.doorColorIndex] ?? t.colors.doorTones[0]!
  const wallHex = v.wallHex || t.colors.wall
  const cols = v.windowCols || t.windows.columns || 2

  parts.push(partWallMass(stories, wallHex))
  if (v.roof === 'gable') {
    parts.push(
      ...partPitchedGable(
        stories,
        0.18,
        t.colors.roof,
        wallHex,
        0.72,
        v.ridge === 'across' ? 'z' : 'x',
      ),
    )
  } else {
    // Shared cornice height for street rhythm (flat family).
    parts.push(...partFlatRoofCornice(stories, 0.3, t.colors.trim, t.colors.trim))
  }

  // At most one roof prop.
  if (t.entrance.chimneyCount > 0) {
    parts.push(partChimney(stories, v.chimneySide))
  }

  const steps = Math.max(3, t.entrance.stoopSteps || 3)
  parts.push(...partStoop(doorX, steps))
  parts.push(...partDoorWithTransom(doorX, doorHex, t.colors.trim))
  if (v.corner && t.entrance.porchRoof) {
    parts.push(partPorchRoof(doorX, t.colors.roof))
  }
  if (t.windows.implemented) {
    parts.push(
      ...partWindowGrid4Faces({
        stories,
        cols,
        sizeW: t.windows.sizeW || 0.18,
        sizeH: t.windows.sizeH || 0.28,
        glassHex: HOUSE_BEFORE.glassDay,
        trimHex: t.colors.trim,
        skipFrontU: doorX,
      }),
    )
  }
  parts.push(partBackExtension(wallHex))
  parts.push(partLowFence())

  return mergeParts(parts)
}

/** Mid LOD — mass + roof + 4-face windows + stoop. */
export function buildRowMidGeometry(
  v: RowVariant,
  params?: BuildingTypeParams,
): BufferGeometry {
  const t = typeOr(params)
  const body = v.wallHex || t.colors.wall
  return mergeParts(
    partMidFacade(v.stories, body, {
      flatRoof: v.roof === 'flat',
      roofHex: t.colors.roof,
      trimHex: t.colors.trim,
      glassHex: HOUSE_BEFORE.glassDay,
      stoop: true,
      ridgeAxis: v.ridge === 'across' ? 'z' : 'x',
      windowCols: v.windowCols || t.windows.columns || 2,
    }),
  )
}

/** Far LOD — wall + roof cap. */
export function buildRowFarGeometry(
  v: RowVariant,
  params?: BuildingTypeParams,
): BufferGeometry {
  const t = typeOr(params)
  const body = v.wallHex || t.colors.wall
  return mergeParts(partFarTwoTone(v.stories, body, t.colors.roof || HOUSE_BEFORE.roof))
}

const nearCache = new Map<string, BufferGeometry>()
const midCache = new Map<string, BufferGeometry>()
const farCache = new Map<string, BufferGeometry>()

export function rowHouseGeometryCached(
  v: RowVariant,
  band: 'near' | 'mid' | 'far' = 'near',
  params?: BuildingTypeParams,
): BufferGeometry {
  const key = rowArchetypeKey(v, params)
  const cache = band === 'near' ? nearCache : band === 'mid' ? midCache : farCache
  let g = cache.get(key)
  if (!g) {
    g =
      band === 'near'
        ? buildRowHouseGeometry(v, params)
        : band === 'mid'
          ? buildRowMidGeometry(v, params)
          : buildRowFarGeometry(v, params)
    cache.set(key, g)
  }
  return g
}

/** Lab: always fresh geometry from draft (no shared city cache pollution). */
export function buildLabRowHouseGeometry(
  v: RowVariant,
  params: BuildingTypeParams,
): BufferGeometry {
  return buildRowHouseGeometry(v, params)
}

/** Clear city/Lab shared row cache after Lab Apply so meshes rebuild from the table. */
export function clearRowHouseGeoCache(): void {
  for (const g of nearCache.values()) g.dispose()
  for (const g of midCache.values()) g.dispose()
  for (const g of farCache.values()) g.dispose()
  nearCache.clear()
  midCache.clear()
  farCache.clear()
}
