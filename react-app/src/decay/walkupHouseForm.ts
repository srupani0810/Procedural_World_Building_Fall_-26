/**
 * DECAY walk-up apartment — parts kit merged into one mesh per archetype.
 * Discrete sets: stories(2) × tone(3) × front(2) = 12.
 * Front: bay window stack OR fire escape (not both).
 * Near / mid / far LOD. No Math.random. No wallHex jitter in keys.
 */

import { BufferGeometry } from 'three'
import { getBuildingType } from './buildingTypeTable.ts'
import { HOUSE_BEFORE } from './housePalette.ts'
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
  partMidFacade,
  partSideDoor,
  partSideWindow,
  partStairBulkhead,
  partStoop,
  partStoneBandAt,
  partWallMass,
  partWindow,
} from './houseParts.ts'
import { FORM_PALETTE_REV } from './formPalette.ts'
import { sampleRecipe } from './typologyGrammar.ts'

export type WalkupFront = 'bay' | 'fireEscape'

export type WalkupVariant = {
  /** 4 or 6 — two story bands for the archetype key. */
  stories: 4 | 6
  bodyToneIndex: number
  wallHex: string
  doorColorIndex: number
  /** Bay stack vs fire escape on the front. */
  front: WalkupFront
  hasChimney: boolean
  corner: boolean
  cornerSide: -1 | 1
  fireEscapeSide: -1 | 1
}

/**
 * Deterministic walk-up variant.
 * Stories quantized to 4|6; front feature from seed.
 */
export function walkupVariantFromSeed(
  plotId: number,
  rim: number,
  corner: boolean,
  baseStories: number,
): WalkupVariant {
  const t = getBuildingType('walkup')
  const centrality = Math.min(1, Math.max(0, 1 - rim))
  const recipe = sampleRecipe(plotId, 'walkup', {
    corner,
    heightField: Math.min(1, Math.max(0, rim * 0.35 + (baseStories >= 5 ? 0.6 : 0.4))),
    centrality,
    plotWidth: 9,
    plotDepth: 16,
    plotArea: 9 * 16,
    districtNoise: Math.min(1, Math.max(0, rim)),
    districtId: Math.min(5, Math.floor(Math.min(1, Math.max(0, rim)) * 6)),
    flatness: 0.7,
  })
  const stories = (recipe.storiesBand >= 5 ? 6 : 4) as 4 | 6
  const bodyToneIndex = recipe.toneIndex
  const tones = t.colors.wallTones
  const wallHex = tones[bodyToneIndex] ?? t.colors.wall
  const front: WalkupFront = recipe.props.includes('bayWindow') ? 'bay' : 'fireEscape'
  return {
    stories,
    bodyToneIndex,
    wallHex,
    doorColorIndex: 0,
    front,
    hasChimney: t.entrance.chimneyCount > 0 || recipe.props.includes('chimney'),
    corner: false,
    cornerSide: 1 as -1 | 1,
    fireEscapeSide: 1 as -1 | 1,
  }
}

/** Cap: stories(2) × tone(3) × front(2) = 12. */
export function walkupArchetypeKey(v: WalkupVariant): string {
  return [
    FORM_PALETTE_REV,
    'walkup',
    `s${v.stories}`,
    `b${v.bodyToneIndex}`,
    `f${v.front === 'bay' ? 'b' : 'e'}`,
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
  const w = t.windows.sizeW || 0.2
  const h = t.windows.sizeH || 0.3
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
  const hasBay = v.front === 'bay'

  parts.push(partWallMass(stories, body))
  parts.push(partBaseBand(HOUSE_BEFORE.stone))
  parts.push(partStoneBandAt(1.05, t.colors.trim || HOUSE_BEFORE.cornice))
  parts.push(...partFloorBands(stories, 2, t.colors.trim || HOUSE_BEFORE.cornice))
  if (t.roof.kind === 'flatCornice') {
    parts.push(
      ...partFlatRoofCornice(
        stories,
        Math.max(0.26, t.roof.parapetHeight || 0.28),
        t.colors.trim,
        t.colors.trim,
      ),
    )
  }
  parts.push(...partStairBulkhead(stories))
  if (v.hasChimney) parts.push(partChimney(stories, 1))

  if (t.entrance.stoopSteps > 0) parts.push(...partStoop(t.entrance.doorOffset))
  parts.push(...partDoorWithTransom(t.entrance.doorOffset, doorHex, t.colors.trim))
  parts.push(partEntranceCanopy())

  if (t.windows.implemented) parts.push(...evenWindowGrid(stories, hasBay))

  // Bay front → corner turret silhouette (Stage 2 mid-distance read).
  if (hasBay || v.corner) {
    parts.push(
      ...partCornerTurret(
        stories,
        v.corner ? v.cornerSide : 1,
        body,
        t.colors.roof || HOUSE_BEFORE.roof,
        t.colors.trim,
      ),
    )
  }

  if (v.corner) {
    const side = v.cornerSide
    parts.push(...partSideDoor(side, doorHex))
    for (let s = 1; s <= stories; s++) {
      parts.push(...partSideWindow(side, s - 0.4, -0.2))
      parts.push(...partSideWindow(side, s - 0.4, 0.15))
    }
  }

  if (v.front === 'fireEscape' && t.entrance.fireEscape) {
    parts.push(...partFireEscape(stories, v.fireEscapeSide))
  }

  return mergeParts(parts)
}

export function buildWalkupMidGeometry(v: WalkupVariant): BufferGeometry {
  const t = getBuildingType('walkup')
  const body = v.wallHex || t.colors.wallTones[v.bodyToneIndex] || t.colors.wall
  const hasBay = v.front === 'bay'
  return mergeParts(
    partMidFacade(v.stories, body, {
      flatRoof: t.roof.kind === 'flatCornice',
      roofHex: t.colors.roof || HOUSE_BEFORE.roof,
      trimHex: t.colors.trim,
      stoop: true,
      turretSide: hasBay || v.corner ? (v.corner ? v.cornerSide : 1) : 0,
    }),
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
  band: 'near' | 'mid' | 'far',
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
