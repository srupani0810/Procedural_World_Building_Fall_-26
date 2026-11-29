/**
 * DECAY walk-up apartment — parts kit merged into one mesh per archetype.
 * 4–6 stories, flat roof, centered entrance, fire escape, LOD bands.
 * Does not touch row-house forms. No Math.random.
 */

import { BufferGeometry } from 'three'
import { getBuildingType } from './buildingTypeTable.ts'
import { HOUSE_BEFORE } from './housePalette.ts'
import {
  mergeParts,
  partBaseBand,
  partBayWindow,
  partChimney,
  partDoorWithTransom,
  partEntranceCanopy,
  partFarTwoTone,
  partFireEscape,
  partFlatRoofCornice,
  partFloorBands,
  partMidFacade,
  partSideDoor,
  partSideWindow,
  partStairBulkhead,
  partStoop,
  partStoneBandAt,
  partWallMass,
  partWindow,
  pickIndex,
} from './houseParts.ts'
import { FORM_PALETTE_REV, jitterHexValue, pickFormToneIndex } from './formPalette.ts'

export type WalkupVariant = {
  stories: 4 | 5 | 6
  bodyToneIndex: number
  /** Jittered wall hex (tone + ±6% value). */
  wallHex: string
  doorColorIndex: number
  /** Stacked bay windows on the front. */
  hasBay: boolean
  /** Chimney on roof. */
  hasChimney: boolean
  corner: boolean
  /** Side for corner openings. */
  cornerSide: -1 | 1
  fireEscapeSide: -1 | 1
}

/**
 * Deterministic walk-up variant.
 * Stories / bay lean taller and more bays toward the center (low rim).
 * Position along the block = plotId; distance to center = rim.
 */
export function walkupVariantFromSeed(
  plotId: number,
  rim: number,
  corner: boolean,
  baseStories: number,
): WalkupVariant {
  const t = getBuildingType('walkup')
  const seed = plotId * 19 + Math.floor(rim * 100)
  const stories = (
    baseStories >= t.size.storyMax
      ? t.size.storyMax
      : baseStories >= 5
        ? 5
        : t.size.storyMin
  ) as 4 | 5 | 6
  const bodyToneIndex = pickFormToneIndex(seed + 3)
  const tones = t.colors.wallTones
  const wallHex = jitterHexValue(
    tones[bodyToneIndex] ?? t.colors.wall,
    seed + 3,
  )
  const doorColorIndex = pickIndex(
    seed + 7,
    Math.max(1, t.colors.doorTones.length),
  )
  const bayChance = rim < 0.35 ? 2 : rim < 0.5 ? 3 : 5
  const hasBay =
    t.windows.bayAllowed &&
    pickIndex(seed + 11 + (plotId % 5), bayChance) === 0
  const hasChimney =
    t.entrance.chimneyCount > 0 && pickIndex(seed + 13, 3) !== 0
  const cornerSide: -1 | 1 = pickIndex(seed + 17, 2) === 0 ? -1 : 1
  const fireEscapeSide: -1 | 1 = pickIndex(seed + 29, 2) === 0 ? -1 : 1
  return {
    stories,
    bodyToneIndex,
    wallHex,
    doorColorIndex,
    hasBay,
    hasChimney,
    corner,
    cornerSide,
    fireEscapeSide,
  }
}

/** Key includes FE side so fire escapes stay on the owning façade. */
export function walkupArchetypeKey(v: WalkupVariant): string {
  return [
    FORM_PALETTE_REV,
    'walkup',
    `s${v.stories}`,
    `b${v.bodyToneIndex}`,
    v.wallHex,
    v.hasBay ? 'bay' : 'flat',
    v.corner ? 'c' : 'm',
    v.fireEscapeSide < 0 ? 'feL' : 'feR',
  ].join('|')
}

function columnXs(n: number): number[] {
  const cols = Math.max(2, Math.min(5, Math.floor(n)))
  if (cols === 1) return [0]
  const margin = 0.14
  const span = 1 - margin * 2
  const step = span / (cols - 1)
  const out: number[] = []
  for (let i = 0; i < cols; i++) out.push(-0.5 + margin + i * step)
  return out
}

function evenWindowGrid(stories: number, hasBay: boolean): BufferGeometry[] {
  const t = getBuildingType('walkup')
  const out: BufferGeometry[] = []
  const cols = columnXs(t.windows.columns || 3)
  const w = t.windows.sizeW || 0.14
  const h = t.windows.sizeH || 0.22
  const opts = {
    frameDepth: t.windows.frameDepth || 0.02,
    sillDepth: t.windows.sillDepth || 0.05,
    lintel: t.windows.lintel !== false,
  }
  const bayCol = cols[0]!
  for (let s = 1; s <= stories; s++) {
    const y = s - 0.42
    if (s === 1) {
      for (const x of cols) {
        if (Math.abs(x) < 0.1) continue
        out.push(...partWindow(x, y, w, h, opts))
      }
      if (hasBay) out.push(...partBayWindow(bayCol, y + 0.05))
      continue
    }
    if (hasBay) {
      out.push(...partBayWindow(bayCol, y))
      for (let i = 1; i < cols.length; i++) {
        out.push(...partWindow(cols[i]!, y, w, h, opts))
      }
      continue
    }
    for (const x of cols) out.push(...partWindow(x, y, w, h, opts))
  }
  return out
}

/** Build merged walk-up geometry in unit space (near LOD). */
export function buildWalkupHouseGeometry(v: WalkupVariant): BufferGeometry {
  const parts: BufferGeometry[] = []
  const t = getBuildingType('walkup')
  const stories = v.stories
  const body = v.wallHex || t.colors.wallTones[v.bodyToneIndex] || t.colors.wall
  const doorHex = t.colors.doorTones[v.doorColorIndex] ?? t.colors.doorTones[0]!

  parts.push(partWallMass(stories, body))
  parts.push(partBaseBand(HOUSE_BEFORE.stone))
  parts.push(partStoneBandAt(1.05, HOUSE_BEFORE.stone))
  parts.push(...partFloorBands(stories, 2, HOUSE_BEFORE.cornice))
  if (t.roof.kind === 'flatCornice') parts.push(...partFlatRoofCornice(stories))
  parts.push(...partStairBulkhead(stories))
  if (v.hasChimney) parts.push(partChimney(stories, 1))

  if (t.entrance.stoopSteps > 0) parts.push(...partStoop(t.entrance.doorOffset))
  parts.push(...partDoorWithTransom(t.entrance.doorOffset, doorHex))
  parts.push(partEntranceCanopy())

  if (t.windows.implemented) parts.push(...evenWindowGrid(stories, v.hasBay))

  if (v.corner) {
    const side = v.cornerSide
    parts.push(...partSideDoor(side, doorHex))
    for (let s = 1; s <= stories; s++) {
      parts.push(...partSideWindow(side, s - 0.4, -0.2))
      parts.push(...partSideWindow(side, s - 0.4, 0.15))
    }
  }

  if (t.entrance.fireEscape) {
    parts.push(...partFireEscape(stories, v.fireEscapeSide))
  }

  return mergeParts(parts)
}

export function buildWalkupMidGeometry(v: WalkupVariant): BufferGeometry {
  const t = getBuildingType('walkup')
  const body = v.wallHex || t.colors.wallTones[v.bodyToneIndex] || t.colors.wall
  return mergeParts(
    partMidFacade(v.stories, body, { flatRoof: t.roof.kind === 'flatCornice' }),
  )
}

export function buildWalkupFarGeometry(v: WalkupVariant): BufferGeometry {
  const body =
    v.wallHex || getBuildingType('walkup').colors.wallTones[v.bodyToneIndex] ||
    HOUSE_BEFORE.brick
  return mergeParts(partFarTwoTone(v.stories, body, HOUSE_BEFORE.roof))
}

const nearCache = new Map<string, BufferGeometry>()
const midCache = new Map<string, BufferGeometry>()
const farCache = new Map<string, BufferGeometry>()

export function walkupHouseGeometryCached(
  v: WalkupVariant,
  band: 'near' | 'mid' | 'far' = 'near',
): BufferGeometry {
  const key = walkupArchetypeKey(v)
  const cache = band === 'near' ? nearCache : band === 'mid' ? midCache : farCache
  let g = cache.get(key)
  if (!g) {
    g =
      band === 'near'
        ? buildWalkupHouseGeometry(v)
        : band === 'mid'
          ? buildWalkupMidGeometry(v)
          : buildWalkupFarGeometry(v)
    cache.set(key, g)
  }
  return g
}
