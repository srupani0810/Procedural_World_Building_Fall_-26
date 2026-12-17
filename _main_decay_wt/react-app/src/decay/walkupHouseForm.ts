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
  partStairBulkhead,
  partStoop,
  partStoneBandAt,
  partWallMass,
  partWindowGrid4Faces,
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

/** Build merged walk-up geometry in unit space (near LOD). */
export function buildWalkupHouseGeometry(v: WalkupVariant): BufferGeometry {
  const parts: BufferGeometry[] = []
  const t = getBuildingType('walkup')
  const stories = v.stories
  const body = v.wallHex || t.colors.wallTones[v.bodyToneIndex] || t.colors.wall
  const doorHex = t.colors.doorTones[v.doorColorIndex] ?? t.colors.doorTones[0]!
  const hasBay = v.front === 'bay'
  const cols = Math.max(2, Math.min(5, t.windows.columns || 3))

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
  // At most one roof prop: bulkhead OR chimney.
  if (v.hasChimney) parts.push(partChimney(stories, 1))
  else parts.push(...partStairBulkhead(stories))

  if (t.entrance.stoopSteps > 0) parts.push(...partStoop(t.entrance.doorOffset))
  parts.push(...partDoorWithTransom(t.entrance.doorOffset, doorHex, t.colors.trim))
  parts.push(partEntranceCanopy())

  if (t.windows.implemented) {
    parts.push(
      ...partWindowGrid4Faces({
        stories,
        cols,
        sizeW: t.windows.sizeW || 0.18,
        sizeH: t.windows.sizeH || 0.28,
        glassHex: HOUSE_BEFORE.glassDay,
        trimHex: t.colors.trim,
        skipFrontU: t.entrance.doorOffset,
      }),
    )
    if (hasBay) {
      const bayX = -0.5 + 0.14
      for (let s = 2; s <= stories; s++) {
        parts.push(...partBayWindow(bayX, s - 0.42))
      }
    }
  }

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
    parts.push(...partSideDoor(v.cornerSide, doorHex))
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
      glassHex: HOUSE_BEFORE.glassDay,
      stoop: true,
      turretSide: hasBay || v.corner ? (v.corner ? v.cornerSide : 1) : 0,
      windowCols: t.windows.columns || 3,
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
