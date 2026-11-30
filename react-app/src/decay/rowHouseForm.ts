/**
 * DECAY row house — parts kit + shared block variation rule.
 * Discrete sets: tone(3) × roof(2) × stoop(2) = 12 archetypes.
 * Stories stretch via instance scale (canonical mesh height = 3).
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
  partBayWindow,
  partChimney,
  partDoorWithTransom,
  partFarTwoTone,
  partFlatRoofCornice,
  partLowFence,
  partMidFacade,
  partPitchedGable,
  partPorchRoof,
  partSideDoor,
  partSideWindow,
  partStoop,
  partWallMass,
  partWindow,
} from './houseParts.ts'
import { sampleRecipe } from './typologyGrammar.ts'

export type RowRoof = 'flat' | 'gableFront'
export type RowStoop = 0 | 1
export type RowWindowLayout = WindowLayoutId

/** Canonical mesh height in story units — instance scaleY = storyH × (inst.stories / this). */
export const ROW_MESH_STORIES = 3

/** Before palette brick family only (storyboard housing). */
export const ROW_BRICK_TONES: readonly string[] = [...HOUSE_BEFORE.rowBodies]

export type RowVariant = {
  /** Baked mesh height (always ROW_MESH_STORIES). */
  stories: typeof ROW_MESH_STORIES
  roof: RowRoof
  /** 0 = 3-step stoop, door left; 1 = porch stoop, door right. */
  stoopStyle: RowStoop
  /** Door offset sign on front: −1 left, +1 right (off-center). */
  doorSide: -1 | 1
  doorColorIndex: number
  windows: RowWindowLayout
  corner: boolean
  chimneySide: -1 | 1
  roofStep: 0 | 1
  bodyToneIndex: 0 | 1 | 2
  /** Exact palette tone (no ±jitter). */
  wallHex: string
}

function typeOr(params?: BuildingTypeParams): BuildingTypeParams {
  return params ?? getBuildingType('row')
}

/**
 * Shared row variation — Lab and city.
 * Roof: flat cornice vs small gabled front. Stoop: two door/stoop kits.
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
  // Grammar seed: plot + unit index (along-block variety without new attrs).
  // Site fields for rules (unit frontage from count; depth ≈ typical row).
  const unitW = Math.max(2.2, Math.min(3.4, 12 / Math.max(1, n)))
  const along = n <= 1 ? 0.5 : i / (n - 1)
  const recipe = sampleRecipe(_plotId * 31 + i * 7 + n, 'row', {
    corner: isCornerPlot || i === 0 || i === n - 1,
    plotWidth: unitW,
    plotDepth: 10,
    plotArea: unitW * 10,
    centrality: isCornerPlot ? 0.55 : 0.35 + along * 0.25,
    districtNoise: along,
    districtId: Math.min(5, Math.floor(along * 6)),
    flatness: 0.65,
    heightField: Math.min(1, Math.max(0, _baseStories / 4)),
  })

  const tones =
    t.colors.wallTones.length >= 3 ? t.colors.wallTones : ROW_BRICK_TONES
  const bodyToneIndex = recipe.toneIndex
  const wallHex = tones[bodyToneIndex] ?? ROW_BRICK_TONES[0]!

  const roof: RowRoof = recipe.roof === 'gableFront' ? 'gableFront' : 'flat'
  const stoopStyle: RowStoop = recipe.props.includes('porch') ? 1 : 0
  const doorSide: -1 | 1 = recipe.facade.doorPattern === 'right' ? 1 : -1

  return {
    stories: ROW_MESH_STORIES,
    roof,
    stoopStyle,
    doorSide,
    doorColorIndex: 0,
    windows: 'even',
    corner: false,
    chimneySide: 1,
    roofStep: 0,
    bodyToneIndex,
    wallHex,
  }
}

/** Cap: tone(3) × roof(2) × stoop(2) = 12. Stories via instance scale. */
export function rowArchetypeKey(v: RowVariant, params?: BuildingTypeParams): string {
  const t = typeOr(params)
  return [
    FORM_PALETTE_REV,
    'row',
    `b${v.bodyToneIndex}`,
    `r${v.roof === 'flat' ? 'f' : 'g'}`,
    `d${v.stoopStyle}`,
    [
      t.windows.columns,
      t.entrance.stoopSteps,
      t.colors.trim,
      t.colors.roof,
    ].join(':'),
  ].join('|')
}

function frontWindows(
  v: RowVariant,
  stories: number,
  t: BuildingTypeParams,
): BufferGeometry[] {
  const out: BufferGeometry[] = []
  const doorX = v.doorSide * t.entrance.doorOffset
  const cols = Math.max(1, Math.min(4, Math.floor(t.windows.columns)))
  const winOpts = {
    trimHex: t.colors.trim,
    frameDepth: t.windows.frameDepth,
    sillDepth: t.windows.sillDepth,
    lintel: t.windows.lintel,
  }
  const w = t.windows.sizeW > 0 ? t.windows.sizeW : 0.22
  const h = t.windows.sizeH > 0 ? t.windows.sizeH : 0.32
  const xsFor = (n: number): number[] => {
    if (n <= 1) return [0]
    if (n === 2) return [-0.28, 0.28]
    if (n === 3) return [-0.32, 0, 0.32]
    return [-0.34, -0.12, 0.12, 0.34]
  }
  const rowBands =
    t.windows.rows > 0 ? Math.min(stories, Math.max(1, Math.floor(t.windows.rows))) : stories
  for (let s = 1; s <= rowBands; s++) {
    const y = s - 0.42
    if (s === 1) {
      out.push(...partWindow(-doorX * 0.85, y, w, h, winOpts))
    } else {
      for (const x of xsFor(cols)) {
        out.push(...partWindow(x, y, w, h, winOpts))
      }
    }
  }
  void partBayWindow
  return out
}

/** Near LOD — full parts kit. */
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

  parts.push(partWallMass(stories, wallHex))
  // Stage 2: exaggerated gable vs fat cream cornice — readable at mid distance.
  if (v.roof === 'gableFront') {
    parts.push(
      ...partPitchedGable(stories, 0.22, t.colors.roof, wallHex, 0.95),
    )
  } else {
    parts.push(
      ...partFlatRoofCornice(stories, 0.38, t.colors.trim, t.colors.trim),
    )
  }

  const chimneys = Math.max(0, Math.min(2, Math.floor(t.entrance.chimneyCount)))
  if (chimneys >= 1) parts.push(partChimney(stories, v.chimneySide))
  if (chimneys >= 2) parts.push(partChimney(stories, (v.chimneySide * -1) as -1 | 1))

  // Stoop kits: 0 = tall 3-step; 1 = shorter + porch roof.
  const steps = v.stoopStyle === 0 ? Math.max(3, t.entrance.stoopSteps || 3) : 2
  if (steps > 0) parts.push(...partStoop(doorX, steps))
  parts.push(...partDoorWithTransom(doorX, doorHex, t.colors.trim))
  if (v.stoopStyle === 1 || t.entrance.porchRoof) {
    parts.push(partPorchRoof(doorX, t.colors.roof))
  }
  if (t.windows.implemented) parts.push(...frontWindows(v, stories, t))
  parts.push(partBackExtension(wallHex))
  parts.push(partLowFence())

  if (v.corner) {
    parts.push(...partSideDoor(v.doorSide, doorHex))
    for (let s = 1; s <= stories; s++) {
      parts.push(...partSideWindow(v.doorSide, s - 0.4, -0.05))
      parts.push(...partSideWindow(v.doorSide, s - 0.4, 0.25))
    }
  }

  return mergeParts(parts)
}

/** Mid LOD — mass + bold roof + stoop + window strips. */
export function buildRowMidGeometry(
  v: RowVariant,
  params?: BuildingTypeParams,
): BufferGeometry {
  const t = typeOr(params)
  const body = v.wallHex || t.colors.wall
  const flat = v.roof === 'flat'
  return mergeParts(
    partMidFacade(v.stories, body, {
      flatRoof: flat,
      roofHex: t.colors.roof,
      trimHex: t.colors.trim,
      stoop: true,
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
