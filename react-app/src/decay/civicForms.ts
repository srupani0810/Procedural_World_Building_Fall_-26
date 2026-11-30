/**
 * DECAY civic forms — 6 rule-picked kinds (no seed / % N).
 * Stone / cream / lavender — never brick red. Near / mid / far LOD.
 * Cap: 6 archetypes (one per kind). Near-LOD target < 900 tris each.
 */

import { BufferGeometry } from 'three'
import type { BuildingInstance } from './buildings.ts'
import { getBuildingType } from './buildingTypeTable.ts'
import { FORM_PALETTE_REV } from './formPalette.ts'
import {
  BAY_WIDTH_M,
  CIVIC_COURT_CENTRALITY,
  CIVIC_COURT_AREA,
  civicKindIndexFromSite,
} from './typologyRules.ts'
import {
  CIVIC_BEFORE,
  civArchedBays,
  civArchedWindowRow,
  civBellCupola,
  civCentralEntrance,
  civClockTower,
  civCorniceRoof,
  civDome,
  civFlagpole,
  civHoseTower,
  civMarketRoof,
  civOpenArches,
  civPediment,
  civPlinth,
  civPortico,
  civRidgeLantern,
  civSteps,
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

/** Fixed wall tone index (0|1|2) per kind — spreads the 3 civic tones. */
const TONE_BY_KIND: Record<CivicKind, 0 | 1 | 2> = {
  townHall: 0,
  library: 1,
  school: 0,
  fireStation: 2,
  courthouse: 0,
  marketHall: 1,
}

/** Canonical story count baked into each kind mesh. */
const STORIES_BY_KIND: Record<CivicKind, number> = {
  townHall: 3,
  library: 2,
  school: 2,
  fireStation: 2,
  courthouse: 3,
  marketHall: 2,
}

/** Typical frontage (m) per kind → window cols via frontage ÷ BAY_WIDTH_M. */
const FRONTAGE_BY_KIND: Record<CivicKind, number> = {
  townHall: 28,
  library: 22,
  school: 32,
  fireStation: 20,
  courthouse: 30,
  marketHall: 36,
}

function windowColsForKind(kind: CivicKind): number {
  const raw = Math.round(FRONTAGE_BY_KIND[kind] / BAY_WIDTH_M)
  return Math.max(3, Math.min(7, raw))
}

export type CivicVariant = {
  kind: CivicKind
  stories: number
  bodyToneIndex: 0 | 1 | 2
  wallHex: string
  /** Columns from frontage ÷ BAY_WIDTH_M (Stage 2b window rule). */
  windowCols: number
}

export type CivicSite = {
  plotId: number
  x: number
  z: number
  area: number
  width: number
  depth: number
  centrality: number
  roadAccess: number
  corner: boolean
  nearMain: boolean
  districtId: number
}

export type CivicCounts = Record<CivicKind, number>

export const emptyCivicCounts = (): CivicCounts => ({
  townHall: 0,
  library: 0,
  school: 0,
  fireStation: 0,
  courthouse: 0,
  marketHall: 0,
})

/**
 * Global civic kind assignment — town hall / courthouse unique;
 * others by site rules. Deterministic sort, no Math.random / seed.
 */
export function assignCivicKinds(sites: CivicSite[]): {
  byId: Map<number, CivicKind>
  counts: CivicCounts
  summary: string
} {
  const byId = new Map<number, CivicKind>()
  const counts = emptyCivicCounts()
  if (sites.length === 0) {
    return { byId, counts, summary: '[civic] n=0' }
  }

  const remaining = [...sites]
  const take = (s: CivicSite, kind: CivicKind) => {
    byId.set(s.plotId, kind)
    counts[kind] += 1
    const i = remaining.findIndex((r) => r.plotId === s.plotId)
    if (i >= 0) remaining.splice(i, 1)
  }

  // Town hall: district core — highest centrality, then largest plot.
  remaining.sort((a, b) => {
    if (b.centrality !== a.centrality) return b.centrality - a.centrality
    if (b.area !== a.area) return b.area - a.area
    return a.plotId - b.plotId
  })
  const town = remaining[0]
  if (town) take(town, 'townHall')

  // Courthouse: next-best large near-core plot (one). Prefer sites meeting thresholds.
  remaining.sort((a, b) => {
    const score = (s: CivicSite) => {
      const near =
        s.centrality >= CIVIC_COURT_CENTRALITY * 0.9 &&
        s.area >= CIVIC_COURT_AREA * 0.75
          ? 2
          : s.centrality >= CIVIC_COURT_CENTRALITY * 0.75
            ? 1
            : 0
      return near * 1e6 + s.area * (0.4 + 0.6 * s.centrality)
    }
    const d = score(b) - score(a)
    if (d !== 0) return d
    return a.plotId - b.plotId
  })
  const court = remaining[0]
  if (court) take(court, 'courthouse')

  // Remainder: per-site rule (fire / market / school / library).
  for (const s of [...remaining]) {
    const { kind } = civicKindIndexFromSite({
      centrality: s.centrality,
      area: s.area,
      width: s.width,
      roadAccess: s.roadAccess,
      corner: s.corner,
      nearMain: s.nearMain,
      districtId: s.districtId,
    })
    // Skip townHall/courthouse indices if already assigned uniquely — remap.
    let k = CIVIC_KINDS[kind]!
    if (k === 'townHall' && counts.townHall > 0) k = 'library'
    if (k === 'courthouse' && counts.courthouse > 0) k = 'library'
    take(s, k)
  }

  // Guarantee one of each remaining kind when sites allow (legible lab + city mix).
  const ensureOne = (kind: CivicKind, pick: (s: CivicSite) => number) => {
    if (counts[kind] > 0) return
    const pool = sites.filter((s) => {
      const cur = byId.get(s.plotId)
      return cur === 'library' || cur === 'school' || cur === 'marketHall'
    })
    if (pool.length === 0) return
    pool.sort((a, b) => {
      const d = pick(b) - pick(a)
      return d !== 0 ? d : a.plotId - b.plotId
    })
    const best = pool[0]!
    const prev = byId.get(best.plotId)
    if (prev) counts[prev] -= 1
    byId.set(best.plotId, kind)
    counts[kind] += 1
  }
  ensureOne('fireStation', (s) => (s.corner ? 2 : 0) + s.roadAccess)
  ensureOne('marketHall', (s) => s.width + s.roadAccess + (s.nearMain ? 1 : 0))
  ensureOne('school', (s) => s.area * (1.2 - s.centrality) + (s.districtId <= 1 ? 50 : 0))
  ensureOne('library', (s) => {
    const mid =
      s.area >= 180 && s.area <= 480 && s.districtId >= 2 ? 2 : 0
    return mid + (1 - Math.abs(s.area - 300) / 300)
  })

  const summary = [
    `[civic] townHall ${counts.townHall}`,
    `courthouse ${counts.courthouse}`,
    `library ${counts.library}`,
    `school ${counts.school}`,
    `fireStation ${counts.fireStation}`,
    `marketHall ${counts.marketHall}`,
    `· n=${sites.length}`,
  ].join(' · ')

  return { byId, counts, summary }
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
    windowCols: windowColsForKind(kind),
  }
}

/** @deprecated Use civicVariantForKind + assignCivicKinds / CIVIC_KIND_FROM_SITE. */
export function civicVariantFromSeed(_plotId: number): CivicVariant {
  return civicVariantForKind('library')
}

/** Lab / tooling: map variant index 0..5 → the six kinds in order. */
export function civicVariantFromIndex(variantIndex: number): CivicVariant {
  const kind =
    CIVIC_KINDS[
      ((variantIndex % CIVIC_KINDS.length) + CIVIC_KINDS.length) %
        CIVIC_KINDS.length
    ]!
  return civicVariantForKind(kind)
}

/** Cap: 6 kinds only. */
export function civicArchetypeKey(v: CivicVariant): string {
  return `${FORM_PALETTE_REV}|civic|${v.kind}|c5`
}

function bodyHex(v: CivicVariant): string {
  return v.wallHex || CIVIC_BEFORE.stone
}

function buildTownHall(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const cols = v.windowCols
  return mergeCivParts([
    ...civPlinth(),
    ...civSteps(4),
    civWallMass(s, body),
    ...civCorniceRoof(s, CIVIC_BEFORE.roofSlate),
    ...civPortico(s, 4),
    ...civPediment(s),
    ...civClockTower(s),
    ...civFlagpole(s, 0.42, -0.2),
    ...civArchedWindowRow(s, cols, 1.35, 0.7),
    ...civCentralEntrance(),
  ])
}

function buildLibrary(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const cols = v.windowCols
  return mergeCivParts([
    ...civPlinth(CIVIC_BEFORE.cream),
    ...civSteps(3),
    civWallMass(s, body),
    ...civCorniceRoof(s, CIVIC_BEFORE.roofSlate),
    ...civArchedWindowRow(s, cols, 0.95, 0.85),
    ...civWindowGrid(s, Math.max(3, cols - 1), 1),
    ...civCentralEntrance(),
    ...civPediment(s * 0.55),
  ])
}

function buildSchool(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const cols = v.windowCols
  return mergeCivParts([
    ...civPlinth(),
    ...civSteps(3),
    civWallMass(s, body),
    ...civCorniceRoof(s, CIVIC_BEFORE.roofSlate),
    ...civCentralEntrance(),
    ...civBellCupola(s),
    ...civFlagpole(s, -0.4, 0.15),
    ...civWindowGrid(s, cols, 2),
    ...civArchedWindowRow(s, Math.max(3, Math.min(5, cols - 2)), 1.1, 0.55),
  ])
}

function buildFireStation(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const cols = v.windowCols
  const bays = cols >= 6 ? 3 : 2
  return mergeCivParts([
    ...civPlinth(CIVIC_BEFORE.stoneDeep),
    ...civSteps(2),
    civWallMass(s, body),
    ...civCorniceRoof(s, CIVIC_BEFORE.roofSlate),
    ...civArchedBays(bays, 1.15),
    ...civHoseTower(s),
    ...civWindowGrid(s, Math.max(3, cols - 2), 1),
  ])
}

function buildCourthouse(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const cols = v.windowCols
  return mergeCivParts([
    ...civPlinth(),
    ...civSteps(5),
    civWallMass(s, body),
    ...civCorniceRoof(s, CIVIC_BEFORE.roofSlate),
    ...civPortico(s, 6),
    ...civPediment(s),
    ...civDome(s),
    ...civFlagpole(s, 0.45, 0.1),
    ...civArchedWindowRow(s, cols, 1.4, 0.65),
    ...civCentralEntrance(),
  ])
}

function buildMarketHall(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const cols = v.windowCols
  return mergeCivParts([
    ...civPlinth(CIVIC_BEFORE.cream),
    ...civSteps(2),
    civWallMass(s, body),
    ...civMarketRoof(s),
    ...civRidgeLantern(s),
    ...civOpenArches(Math.max(4, Math.min(6, cols - 1)), 1.05),
    ...civArchedWindowRow(s, Math.max(3, Math.min(5, cols - 3)), 1.5, 0.45),
  ])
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

/** Mid: plinth + body + roof + main feature (portico / tower / dome / cupola / bays). */
function buildMid(v: CivicVariant): BufferGeometry {
  const s = v.stories
  const body = bodyHex(v)
  const parts: BufferGeometry[] = [...civPlinth(), civWallMass(s, body)]
  if (v.kind === 'marketHall') {
    parts.push(...civMarketRoof(s))
    parts.push(...civOpenArches(3, 1.0))
    parts.push(...civRidgeLantern(s))
  } else {
    parts.push(...civCorniceRoof(s, CIVIC_BEFORE.roofSlate))
  }
  switch (v.kind) {
    case 'townHall':
      parts.push(...civPortico(s, 4))
      parts.push(...civPediment(s))
      parts.push(...civClockTower(s))
      break
    case 'library':
      parts.push(...civArchedWindowRow(s, v.windowCols, 0.95, 0.75))
      parts.push(...civPediment(s * 0.55))
      break
    case 'school':
      parts.push(...civBellCupola(s))
      parts.push(...civCentralEntrance())
      break
    case 'fireStation':
      parts.push(...civArchedBays(v.windowCols >= 6 ? 3 : 2, 1.1))
      parts.push(...civHoseTower(s))
      break
    case 'courthouse':
      parts.push(...civPortico(s, 6))
      parts.push(...civPediment(s))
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
  const cache =
    band === 'near' ? nearCache : band === 'mid' ? midCache : farCache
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

/** Massing helper — kind from rule map or site fields. */
export function massCivic(
  inst: BuildingInstance,
  kind: CivicKind,
): Pick<BuildingInstance, 'stories' | 'width' | 'depth' | 'civicKind'> {
  const t = getBuildingType('civic')
  const v = civicVariantForKind(kind)
  return {
    civicKind: v.kind,
    stories: v.stories,
    width: Math.max(t.size.minWidth, inst.width * t.size.widthMult),
    depth: Math.max(t.size.minDepth, inst.depth * t.size.depthMult),
  }
}

/** @deprecated Prefer massCivic + assignCivicKinds. */
export function massCivicFromSeed(
  inst: BuildingInstance,
): Pick<BuildingInstance, 'stories' | 'width' | 'depth' | 'civicKind'> {
  return massCivic(inst, civicVariantFromSeed(inst.plotId).kind)
}
