/**
 * DECAY civic forms — 6 seeded variants from the civic parts kit.
 * One fixed stone/cream tone per variant → 6 archetypes total.
 * Near / mid / far LOD. No Math.random. No per-building wallHex jitter.
 */

import { BufferGeometry } from 'three'
import type { BuildingInstance } from './buildings.ts'
import { getBuildingType } from './buildingTypeTable.ts'
import { FORM_PALETTE_REV } from './formPalette.ts'
import {
  CIVIC_BEFORE,
  civArchedBays,
  civArchedWindowRow,
  civBellCupola,
  civCentralEntrance,
  civChimney,
  civClockTower,
  civCorniceRoof,
  civDome,
  civHoseTower,
  civMarketRoof,
  civOpenArches,
  civPediment,
  civPlinth,
  civPortico,
  civWallMass,
  civWindowGrid,
  civBox,
  mergeCivParts,
} from './civicParts.ts'

export type CivicKind =
  | 'townHall'
  | 'library'
  | 'school'
  | 'fireStation'
  | 'courthouse'
  | 'marketHall'

export const CIVIC_KINDS: readonly CivicKind[] = [
  'townHall',
  'library',
  'school',
  'fireStation',
  'courthouse',
  'marketHall',
] as const

/** Fixed wall tone index (0|1|2) per variant — spreads the 3 civic tones. */
const TONE_BY_KIND: Record<CivicKind, 0 | 1 | 2> = {
  townHall: 0,
  library: 1,
  school: 0,
  fireStation: 2,
  courthouse: 0,
  marketHall: 1,
}

/** Canonical story count baked into each variant mesh. */
const STORIES_BY_KIND: Record<CivicKind, number> = {
  townHall: 3,
  library: 2,
  school: 3,
  fireStation: 2,
  courthouse: 3,
  marketHall: 2,
}

export type CivicVariant = {
  kind: CivicKind
  stories: number
  bodyToneIndex: 0 | 1 | 2
  wallHex: string
}

export function civicKindFromSeed(plotId: number): CivicKind {
  const i = ((plotId * 2654435761) >>> 0) % CIVIC_KINDS.length
  return CIVIC_KINDS[i]!
}

export function civicVariantFromSeed(plotId: number): CivicVariant {
  const kind = civicKindFromSeed(plotId)
  return civicVariantForKind(kind)
}

export function civicVariantForKind(kind: CivicKind): CivicVariant {
  const t = getBuildingType('civic')
  const bodyToneIndex = TONE_BY_KIND[kind]
  const wallHex = t.colors.wallTones[bodyToneIndex] ?? t.colors.wall
  return {
    kind,
    stories: STORIES_BY_KIND[kind],
    bodyToneIndex,
    wallHex,
  }
}

/** Lab / tooling: map variant index 0..5 → the six kinds in order. */
export function civicVariantFromIndex(variantIndex: number): CivicVariant {
  const kind = CIVIC_KINDS[((variantIndex % CIVIC_KINDS.length) + CIVIC_KINDS.length) % CIVIC_KINDS.length]!
  return civicVariantForKind(kind)
}

/** Cap: 6 kinds only (tone fixed per kind; stories fixed per kind). */
export function civicArchetypeKey(v: CivicVariant): string {
  // c2: larger roof / façade parts so civic reads on wide plots.
  return `${FORM_PALETTE_REV}|civic|${v.kind}|c2`
}

function bodyHex(v: CivicVariant): string {
  return v.wallHex || CIVIC_BEFORE.stone
}

function buildTownHall(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const parts: BufferGeometry[] = [
    ...civPlinth(),
    civWallMass(s, body),
    ...civCorniceRoof(s),
    ...civPortico(s, 4),
    ...civPediment(s),
    ...civClockTower(s),
    ...civArchedWindowRow(s, 4, 1.35, 0.7),
    ...civCentralEntrance(),
  ]
  return mergeCivParts(parts)
}

function buildLibrary(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  // Wide / low: wall slightly shorter visually via cornice emphasis.
  const parts: BufferGeometry[] = [
    ...civPlinth(CIVIC_BEFORE.cream),
    civWallMass(s, body),
    ...civCorniceRoof(s, CIVIC_BEFORE.roofCream),
    ...civArchedWindowRow(s, 5, 0.95, 0.75),
    ...civWindowGrid(s, 5, 1),
    ...civCentralEntrance(),
    civChimney(s, -0.35, 0.15),
  ]
  return mergeCivParts(parts)
}

function buildSchool(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const parts: BufferGeometry[] = [
    ...civPlinth(),
    civWallMass(s, body),
    ...civCorniceRoof(s),
    ...civCentralEntrance(),
    ...civBellCupola(s),
    ...civWindowGrid(s, 6, 2),
    // Light portico mark at center only (2 columns).
    ...civPortico(s, 2),
  ]
  return mergeCivParts(parts)
}

function buildFireStation(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const parts: BufferGeometry[] = [
    ...civPlinth(CIVIC_BEFORE.stoneDeep),
    civWallMass(s, body),
    ...civCorniceRoof(s),
    ...civArchedBays(3, 1.2),
    ...civHoseTower(s),
    ...civWindowGrid(s, 3, 1),
  ]
  return mergeCivParts(parts)
}

function buildCourthouse(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const parts: BufferGeometry[] = [
    ...civPlinth(),
    civWallMass(s, body),
    ...civCorniceRoof(s, CIVIC_BEFORE.roofCream),
    ...civPortico(s, 6),
    ...civDome(s),
    ...civArchedWindowRow(s, 4, 1.4, 0.65),
    ...civCentralEntrance(),
  ]
  return mergeCivParts(parts)
}

function buildMarketHall(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const parts: BufferGeometry[] = [
    ...civPlinth(CIVIC_BEFORE.cream),
    civWallMass(s, body),
    ...civMarketRoof(s),
    ...civOpenArches(5, 1.05),
    civChimney(s, 0.38, -0.1),
  ]
  return mergeCivParts(parts)
}

function buildNear(v: CivicVariant): BufferGeometry {
  switch (v.kind) {
    case 'townHall':
      return buildTownHall(v)
    case 'library':
      return buildLibrary(v)
    case 'school':
      return buildSchool(v)
    case 'fireStation':
      return buildFireStation(v)
    case 'courthouse':
      return buildCourthouse(v)
    case 'marketHall':
      return buildMarketHall(v)
  }
}

/** Mid: plinth + body + roof + one main feature. */
function buildMid(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const parts: BufferGeometry[] = [...civPlinth(), civWallMass(s, body)]
  if (v.kind === 'marketHall') {
    parts.push(...civMarketRoof(s))
    parts.push(...civOpenArches(3, 1.0))
  } else {
    parts.push(...civCorniceRoof(s, v.kind === 'library' ? CIVIC_BEFORE.roofCream : CIVIC_BEFORE.roof))
  }
  switch (v.kind) {
    case 'townHall':
      parts.push(...civClockTower(s))
      break
    case 'library':
      parts.push(...civArchedWindowRow(s, 4, 0.95, 0.7))
      break
    case 'school':
      parts.push(...civBellCupola(s))
      break
    case 'fireStation':
      parts.push(...civHoseTower(s))
      break
    case 'courthouse':
      parts.push(...civDome(s))
      break
    case 'marketHall':
      break
  }
  return mergeCivParts(parts)
}

/** Far: single box. */
function buildFar(v: CivicVariant): BufferGeometry {
  const s = v.stories
  return mergeCivParts([civBox(1, s, 1, bodyHex(v), 0, s * 0.5, 0)])
}

const nearCache = new Map<string, BufferGeometry>()
const midCache = new Map<string, BufferGeometry>()
const farCache = new Map<string, BufferGeometry>()

export function buildCivicGeometry(
  v: CivicVariant,
  band: 'near' | 'mid' | 'far' = 'near',
): BufferGeometry {
  if (band === 'mid') return buildMid(v)
  if (band === 'far') return buildFar(v)
  return buildNear(v)
}

export function civicGeometryCached(
  v: CivicVariant,
  band: 'near' | 'mid' | 'far' = 'near',
): BufferGeometry {
  const key = civicArchetypeKey(v)
  const cache = band === 'near' ? nearCache : band === 'mid' ? midCache : farCache
  let g = cache.get(key)
  if (!g) {
    g = buildCivicGeometry(v, band)
    cache.set(key, g)
  }
  return g
}

export function triangleCountCivic(geo: BufferGeometry): number {
  const idx = geo.getIndex()
  if (idx) return Math.floor(idx.count / 3)
  const pos = geo.getAttribute('position')
  return pos ? Math.floor(pos.count / 3) : 0
}

/** Massing helper — civic kind + fixed stories from seed. */
export function massCivicFromSeed(
  inst: BuildingInstance,
): Pick<BuildingInstance, 'stories' | 'width' | 'depth' | 'civicKind'> {
  const t = getBuildingType('civic')
  const v = civicVariantFromSeed(inst.plotId)
  return {
    civicKind: v.kind,
    stories: v.stories,
    width: Math.max(t.size.minWidth, inst.width * t.size.widthMult),
    depth: Math.max(t.size.minDepth, inst.depth * t.size.depthMult),
  }
}
