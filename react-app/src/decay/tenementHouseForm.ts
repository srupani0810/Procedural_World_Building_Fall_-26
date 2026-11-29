/**
 * DECAY tenement — parts kit merged into one mesh per archetype + LOD.
 * 4–6 stories, flat roof, fire escape, side notch / corner chamfer.
 * Deterministic; no Math.random.
 */

import { BufferGeometry } from 'three'
import { getBuildingType } from './buildingTypeTable.ts'
import { HOUSE_BEFORE } from './housePalette.ts'
import { FORM_PALETTE_REV, jitterHexValue, pickFormToneIndex } from './formPalette.ts'
import {
  mergeParts,
  partBaseBand,
  partBayWindow,
  partChimney,
  partCornerChamfer,
  partDoorWithTransom,
  partEntranceCanopy,
  partFarTwoTone,
  partFireEscape,
  partFlatRoofCornice,
  partFloorBands,
  partMechBox,
  partMidFacade,
  partSideLightNotch,
  partSideWindow,
  partStoop,
  partStoneBandAt,
  partWallMass,
  partWaterTank,
  partWindow,
  pickIndex,
} from './houseParts.ts'

export type TenementVariant = {
  stories: 4 | 5 | 6
  bodyToneIndex: number
  wallHex: string
  doorColorIndex: number
  trimToneIndex: number
  /** Window rhythm: single columns / paired / bay stack. */
  rhythm: 'single' | 'paired' | 'bay'
  hasChimney: boolean
  hasTank: boolean
  hasMech: boolean
  /** Deep lot → side light notch. */
  deepNotch: boolean
  corner: boolean
  cornerTreat: 'chamfer' | 'bay'
  cornerSide: -1 | 1
  fireEscapeSide: -1 | 1
}

function columnXs(n: number, margin = 0.12): number[] {
  const cols = Math.max(2, Math.min(6, Math.floor(n)))
  if (cols === 1) return [0]
  const span = 1 - margin * 2
  const step = span / (cols - 1)
  const out: number[] = []
  for (let i = 0; i < cols; i++) out.push(-0.5 + margin + i * step)
  return out
}

/**
 * Deterministic tenement variant from plot id, rim, depth cue, corner.
 */
export function tenementVariantFromSeed(
  plotId: number,
  rim: number,
  corner: boolean,
  baseStories: number,
  depthCue: number,
): TenementVariant {
  const t = getBuildingType('tenement')
  const seed = plotId * 23 + Math.floor(rim * 100)
  const stories = (
    baseStories >= t.size.storyMax
      ? t.size.storyMax
      : baseStories >= 5
        ? 5
        : t.size.storyMin
  ) as 4 | 5 | 6
  const bodyToneIndex = pickFormToneIndex(seed + 3)
  const wallHex = jitterHexValue(
    t.colors.wallTones[bodyToneIndex] ?? t.colors.wall,
    seed + 3,
  )
  const doorColorIndex = pickIndex(seed + 7, Math.max(1, t.colors.doorTones.length))
  const trimToneIndex = pickIndex(seed + 9, 3)
  const rhythmPick = pickIndex(seed + 11 + (plotId % 7), 3)
  const rhythm: TenementVariant['rhythm'] =
    rhythmPick === 0 ? 'single' : rhythmPick === 1 ? 'paired' : 'bay'
  const hasChimney = pickIndex(seed + 13, 3) !== 0
  const hasTank = t.entrance.waterTank && pickIndex(seed + 15, 2) === 0
  const hasMech = !hasTank && pickIndex(seed + 17, 3) === 0
  const deepNotch = depthCue > 0.55
  const cornerTreat: 'chamfer' | 'bay' = pickIndex(seed + 19, 2) === 0 ? 'chamfer' : 'bay'
  const cornerSide: -1 | 1 = pickIndex(seed + 21, 2) === 0 ? -1 : 1
  const fireEscapeSide: -1 | 1 = pickIndex(seed + 25, 2) === 0 ? -1 : 1
  return {
    stories,
    bodyToneIndex,
    wallHex,
    doorColorIndex,
    trimToneIndex,
    rhythm,
    hasChimney,
    hasTank,
    hasMech,
    deepNotch,
    corner,
    cornerTreat,
    cornerSide,
    fireEscapeSide,
  }
}

/** Key includes tank / FE so props stay tied to the variant that owns them. */
export function tenementArchetypeKey(v: TenementVariant): string {
  return [
    FORM_PALETTE_REV,
    'tenement',
    `s${v.stories}`,
    `b${v.bodyToneIndex}`,
    v.wallHex,
    v.rhythm,
    v.corner ? 'c' : 'm',
    v.hasTank ? 'tank' : v.hasMech ? 'mech' : 'bare',
    v.fireEscapeSide < 0 ? 'feL' : 'feR',
  ].join('|')
}

function windowOpts(trimHex: string) {
  const t = getBuildingType('tenement')
  return {
    trimHex,
    frameDepth: t.windows.frameDepth || 0.02,
    sillDepth: t.windows.sillDepth || 0.05,
    lintel: t.windows.lintel !== false,
  }
}

function frontWindows(v: TenementVariant, trimHex: string): BufferGeometry[] {
  const t = getBuildingType('tenement')
  const out: BufferGeometry[] = []
  const cols = columnXs(t.windows.columns || 4, 0.14)
  const w = t.windows.sizeW || 0.12
  const h = t.windows.sizeH || 0.2
  const opts = windowOpts(trimHex)
  // Never place a window on the extreme corner columns when chamfer/bay/notch claims that edge.
  const skipCornerX =
    v.corner && v.cornerTreat === 'bay'
      ? v.cornerSide < 0
        ? cols[0]
        : cols[cols.length - 1]
      : null

  for (let s = 1; s <= v.stories; s++) {
    const y = s - 0.42
    if (s === 1) {
      // Ground: leave center clear for door; side windows only.
      for (const x of cols) {
        if (Math.abs(x) < 0.12) continue
        if (skipCornerX != null && Math.abs(x - skipCornerX) < 1e-6) continue
        out.push(...partWindow(x, y, w, h, opts))
      }
      continue
    }
    if (v.rhythm === 'bay') {
      const bayX = cols[0]!
      if (skipCornerX == null || Math.abs(bayX - skipCornerX) > 1e-6) {
        out.push(...partBayWindow(bayX, y))
      }
      for (let i = 1; i < cols.length; i++) {
        const x = cols[i]!
        if (skipCornerX != null && Math.abs(x - skipCornerX) < 1e-6) continue
        out.push(...partWindow(x, y, w, h, opts))
      }
      continue
    }
    if (v.rhythm === 'paired') {
      for (let i = 0; i < cols.length; i += 2) {
        const a = cols[i]!
        const b = cols[i + 1]
        if (skipCornerX != null && Math.abs(a - skipCornerX) < 1e-6) continue
        out.push(...partWindow(a, y, w * 0.9, h, opts))
        if (b != null && (skipCornerX == null || Math.abs(b - skipCornerX) > 1e-6)) {
          out.push(...partWindow(b, y, w * 0.9, h, opts))
        }
      }
      continue
    }
    for (const x of cols) {
      if (skipCornerX != null && Math.abs(x - skipCornerX) < 1e-6) continue
      out.push(...partWindow(x, y, w, h, opts))
    }
  }
  return out
}

const TRIM_TONES = [HOUSE_BEFORE.trim, HOUSE_BEFORE.stone, HOUSE_BEFORE.cornice]

/** Full near-LOD tenement mesh. */
export function buildTenementHouseGeometry(v: TenementVariant): BufferGeometry {
  const parts: BufferGeometry[] = []
  const t = getBuildingType('tenement')
  const body = v.wallHex || t.colors.wallTones[v.bodyToneIndex] || t.colors.wall
  const doorHex = t.colors.doorTones[v.doorColorIndex] ?? t.colors.doorTones[0]!
  const trimHex = TRIM_TONES[v.trimToneIndex] ?? HOUSE_BEFORE.trim
  const stories = v.stories

  parts.push(partWallMass(stories, body))
  parts.push(partBaseBand(HOUSE_BEFORE.stone))
  parts.push(partStoneBandAt(1.05, HOUSE_BEFORE.stone))
  parts.push(...partFloorBands(stories, 2, HOUSE_BEFORE.cornice))
  parts.push(...partFlatRoofCornice(stories, t.roof.parapetHeight || 0.16))

  if (v.hasChimney) parts.push(partChimney(stories, 1))
  if (v.hasTank) parts.push(...partWaterTank(stories))
  if (v.hasMech) parts.push(partMechBox(stories, v.bodyToneIndex + stories))

  if (t.entrance.stoopSteps > 0) parts.push(...partStoop(t.entrance.doorOffset))
  parts.push(...partDoorWithTransom(t.entrance.doorOffset, doorHex, trimHex))
  parts.push(partEntranceCanopy())

  if (t.windows.implemented) parts.push(...frontWindows(v, trimHex))

  if (v.deepNotch) parts.push(partSideLightNotch(stories, -1, HOUSE_BEFORE.trim))

  if (v.corner) {
    if (v.cornerTreat === 'chamfer') {
      parts.push(partCornerChamfer(stories, v.cornerSide, body))
    } else {
      for (let s = 2; s <= stories; s++) {
        parts.push(...partBayWindow(v.cornerSide * 0.28, s - 0.42))
      }
    }
    for (let s = 1; s <= stories; s++) {
      parts.push(...partSideWindow(v.cornerSide, s - 0.4, -0.15))
      parts.push(...partSideWindow(v.cornerSide, s - 0.4, 0.2))
    }
  }

  if (t.entrance.fireEscape) {
    parts.push(...partFireEscape(stories, v.fireEscapeSide))
  }

  return mergeParts(parts)
}

/** Mid LOD — strip windows + cream bands + cornice (no fire escape / micro parts). */
export function buildTenementMidGeometry(v: TenementVariant): BufferGeometry {
  const t = getBuildingType('tenement')
  const body = v.wallHex || t.colors.wallTones[v.bodyToneIndex] || t.colors.wall
  return mergeParts(partMidFacade(v.stories, body, { flatRoof: true }))
}

/** Far LOD — wall + slate roof cap. */
export function buildTenementFarGeometry(v: TenementVariant): BufferGeometry {
  const body =
    v.wallHex || getBuildingType('tenement').colors.wallTones[v.bodyToneIndex] ||
    HOUSE_BEFORE.brickDeep
  return mergeParts(partFarTwoTone(v.stories, body, HOUSE_BEFORE.roof))
}

const nearCache = new Map<string, BufferGeometry>()
const midCache = new Map<string, BufferGeometry>()
const farCache = new Map<string, BufferGeometry>()

export function tenementGeometryCached(
  v: TenementVariant,
  band: 'near' | 'mid' | 'far',
): BufferGeometry {
  const key = tenementArchetypeKey(v)
  const cache = band === 'near' ? nearCache : band === 'mid' ? midCache : farCache
  let g = cache.get(key)
  if (!g) {
    g =
      band === 'near'
        ? buildTenementHouseGeometry(v)
        : band === 'mid'
          ? buildTenementMidGeometry(v)
          : buildTenementFarGeometry(v)
    cache.set(key, g)
  }
  return g
}
