/**
 * DECAY tenement — parts kit + LOD.
 * Discrete sets: stories(2) × tone(3) × roofProp(2) = 12.
 * Roof prop: water tank OR rooftop mech box.
 * Near / mid / far. No Math.random. No wallHex jitter in keys.
 */

import { BufferGeometry } from 'three'
import { getBuildingType } from './buildingTypeTable.ts'
import { HOUSE_BEFORE } from './housePalette.ts'
import { FORM_PALETTE_REV } from './formPalette.ts'
import { sampleRecipe } from './typologyGrammar.ts'
import {
  mergeParts,
  partBaseBand,
  partBayWindow,
  partChimney,
  partCornerTurret,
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
  partSteppedParapet,
  partStoop,
  partStoneBandAt,
  partWallMass,
  partWaterTank,
  partWindow,
} from './houseParts.ts'

export type TenementRoofProp = 'tank' | 'box'

export type TenementVariant = {
  stories: 4 | 6
  bodyToneIndex: number
  wallHex: string
  doorColorIndex: number
  trimToneIndex: number
  rhythm: 'single' | 'paired' | 'bay'
  hasChimney: boolean
  roofProp: TenementRoofProp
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
  const centrality = Math.min(1, Math.max(0, 1 - rim))
  const recipe = sampleRecipe(plotId, 'tenement', {
    corner,
    heightField: Math.min(
      1,
      Math.max(0, rim * 0.25 + depthCue * 0.35 + (baseStories >= 5 ? 0.55 : 0.35)),
    ),
    centrality,
    plotWidth: 12,
    plotDepth: 18,
    plotArea: 12 * 18 * (0.85 + depthCue * 0.3),
    districtNoise: Math.min(1, Math.max(0, depthCue)),
    districtId: Math.min(5, Math.floor(Math.min(1, Math.max(0, depthCue)) * 6)),
    flatness: 0.65,
  })
  const stories = (recipe.storiesBand >= 5 ? 6 : 4) as 4 | 6
  const bodyToneIndex = recipe.toneIndex
  const wallHex = t.colors.wallTones[bodyToneIndex] ?? t.colors.wall
  const roofProp: TenementRoofProp = recipe.props.includes('waterTank') ? 'tank' : 'box'
  return {
    stories,
    bodyToneIndex,
    wallHex,
    doorColorIndex: 0,
    trimToneIndex: 0,
    rhythm: 'paired',
    hasChimney: true,
    roofProp,
    deepNotch: false,
    corner: false,
    cornerTreat: 'chamfer' as const,
    cornerSide: 1 as -1 | 1,
    fireEscapeSide: 1 as -1 | 1,
  }
}

/** Cap: stories(2) × tone(3) × roofProp(2) = 12. */
export function tenementArchetypeKey(v: TenementVariant): string {
  return [
    FORM_PALETTE_REV,
    'tenement',
    `s${v.stories}`,
    `b${v.bodyToneIndex}`,
    `p${v.roofProp === 'tank' ? 't' : 'x'}`,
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
  const w = t.windows.sizeW || 0.18
  const h = t.windows.sizeH || 0.28
  const opts = windowOpts(trimHex)
  const skipCornerX =
    v.corner && v.cornerTreat === 'bay'
      ? v.cornerSide < 0
        ? cols[0]
        : cols[cols.length - 1]
      : null

  for (let s = 1; s <= v.stories; s++) {
    const y = s - 0.42
    if (s === 1) {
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
  parts.push(partStoneBandAt(1.05, trimHex))
  parts.push(...partFloorBands(stories, 2, trimHex))
  parts.push(
    ...partFlatRoofCornice(
      stories,
      Math.max(0.26, t.roof.parapetHeight || 0.28),
      trimHex,
      trimHex,
    ),
  )
  parts.push(...partSteppedParapet(stories, trimHex, t.colors.roof || HOUSE_BEFORE.roof))

  if (v.hasChimney) parts.push(partChimney(stories, 1))
  if (v.roofProp === 'tank') parts.push(...partWaterTank(stories))
  if (v.roofProp === 'box') parts.push(partMechBox(stories, v.bodyToneIndex + stories))

  if (t.entrance.stoopSteps > 0) parts.push(...partStoop(t.entrance.doorOffset))
  parts.push(...partDoorWithTransom(t.entrance.doorOffset, doorHex, trimHex))
  parts.push(partEntranceCanopy())

  if (t.windows.implemented) parts.push(...frontWindows(v, trimHex))

  if (v.deepNotch) parts.push(partSideLightNotch(stories, -1, trimHex))

  if (v.corner || v.rhythm === 'bay') {
    parts.push(
      ...partCornerTurret(
        stories,
        v.corner ? v.cornerSide : 1,
        body,
        t.colors.roof || HOUSE_BEFORE.roof,
        trimHex,
      ),
    )
  }

  if (v.corner) {
    if (v.cornerTreat === 'bay') {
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

/** Mid LOD — fat cornice + optional turret; no micro roof props. */
export function buildTenementMidGeometry(v: TenementVariant): BufferGeometry {
  const t = getBuildingType('tenement')
  const wall = v.wallHex || t.colors.wallTones[v.bodyToneIndex] || t.colors.wall
  const trimHex = TRIM_TONES[v.trimToneIndex] ?? HOUSE_BEFORE.trim
  return mergeParts(
    partMidFacade(v.stories, wall, {
      flatRoof: true,
      roofHex: t.colors.roof || HOUSE_BEFORE.roof,
      trimHex,
      stoop: true,
      turretSide: v.corner || v.rhythm === 'bay' ? (v.corner ? v.cornerSide : 1) : 0,
    }),
  )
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
