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
  partSteppedParapet,
  partStoop,
  partStoneBandAt,
  partWallMass,
  partWaterTank,
  partWindowGrid4Faces,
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

const TRIM_TONES = [HOUSE_BEFORE.trim, HOUSE_BEFORE.stone, HOUSE_BEFORE.cornice]

/** Full near-LOD tenement mesh. */
export function buildTenementHouseGeometry(v: TenementVariant): BufferGeometry {
  const parts: BufferGeometry[] = []
  const t = getBuildingType('tenement')
  const body = v.wallHex || t.colors.wallTones[v.bodyToneIndex] || t.colors.wall
  const doorHex = t.colors.doorTones[v.doorColorIndex] ?? t.colors.doorTones[0]!
  const trimHex = TRIM_TONES[v.trimToneIndex] ?? HOUSE_BEFORE.trim
  const stories = v.stories
  const cols = Math.max(2, Math.min(5, t.windows.columns || 4))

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

  // At most one roof prop (tank / box / chimney).
  if (v.roofProp === 'tank') parts.push(...partWaterTank(stories))
  else if (v.roofProp === 'box') parts.push(partMechBox(stories, v.bodyToneIndex + stories))
  else if (v.hasChimney) parts.push(partChimney(stories, 1))

  if (t.entrance.stoopSteps > 0) parts.push(...partStoop(t.entrance.doorOffset))
  parts.push(...partDoorWithTransom(t.entrance.doorOffset, doorHex, trimHex))
  parts.push(partEntranceCanopy())

  if (t.windows.implemented) {
    parts.push(
      ...partWindowGrid4Faces({
        stories,
        cols,
        sizeW: t.windows.sizeW || 0.16,
        sizeH: t.windows.sizeH || 0.26,
        glassHex: HOUSE_BEFORE.glassDay,
        trimHex,
        skipFrontU: t.entrance.doorOffset,
      }),
    )
  }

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

  if (v.corner && v.cornerTreat === 'bay') {
    for (let s = 2; s <= stories; s++) {
      parts.push(...partBayWindow(v.cornerSide * 0.28, s - 0.42))
    }
  }

  if (t.entrance.fireEscape) {
    parts.push(...partFireEscape(stories, v.fireEscapeSide))
  }

  return mergeParts(parts)
}

/** Mid LOD — fat cornice + 4-face windows + optional turret. */
export function buildTenementMidGeometry(v: TenementVariant): BufferGeometry {
  const t = getBuildingType('tenement')
  const wall = v.wallHex || t.colors.wallTones[v.bodyToneIndex] || t.colors.wall
  const trimHex = TRIM_TONES[v.trimToneIndex] ?? HOUSE_BEFORE.trim
  return mergeParts(
    partMidFacade(v.stories, wall, {
      flatRoof: true,
      roofHex: t.colors.roof || HOUSE_BEFORE.roof,
      trimHex,
      glassHex: HOUSE_BEFORE.glassDay,
      stoop: true,
      turretSide: v.corner || v.rhythm === 'bay' ? (v.corner ? v.cornerSide : 1) : 0,
      windowCols: t.windows.columns || 4,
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
