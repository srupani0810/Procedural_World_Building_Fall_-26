/**
 * DECAY industry / yard forms — rule-picked, parts-kit meshes, Before colors.
 * Does not change housing forms. No Math.random.
 *
 * Pick: Heavy on largest flat farthest from housing (few);
 * Warehouse on main-road plots; Factory for the rest.
 * Rail yard on Yard land-use along the reserved main spine.
 */

import { BufferGeometry } from 'three'
import type { BuildingInstance } from './buildings.ts'
import {
  getBuildingType,
  industryKindToFormId,
} from './buildingTypeTable.ts'
import { storiesFromFormFields } from './formHeight.ts'
import { INDUSTRY_BEFORE } from './industryPalette.ts'
import {
  FORM_PALETTE_REV,
  pickFormToneIndex,
  quantizeStoryBands,
} from './formPalette.ts'
import {
  indBoxTrimBelt,
  indEndWindows,
  indLoadingDocks,
  indLoadingYard,
  indPipes,
  indRailShed,
  indSawtoothRoof,
  indShedRoof,
  indStack,
  indTank,
  indWallMass,
  indWaterTower,
  mergeIndParts,
} from './industryParts.ts'

export type IndustryKind = 'factory' | 'warehouse' | 'heavy' | 'rail'

export type IndustrySite = {
  plotId: number
  x: number
  z: number
  area: number
  steep: number
  distMain: number
  nearMain: boolean
  /** Land-use yard corridor → rail. */
  isYard: boolean
}

export type IndustryCounts = Record<IndustryKind, number>

export const emptyIndustryCounts = (): IndustryCounts => ({
  factory: 0,
  warehouse: 0,
  heavy: 0,
  rail: 0,
})

export type IndustryContext = {
  housingPts: { x: number; z: number }[]
}

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

function distToPts(x: number, z: number, pts: { x: number; z: number }[]) {
  let best = Infinity
  for (const p of pts) {
    const d = Math.hypot(x - p.x, z - p.z)
    if (d < best) best = d
  }
  return best
}

/**
 * Global industry/yard subtype assignment with quotas.
 * Rail = yard plots. Heavy = few largest flat farthest from housing.
 * Warehouse = remaining main-road plots. Factory = everything else.
 */
export function assignIndustryKinds(
  sites: IndustrySite[],
  ctx: IndustryContext,
): { byId: Map<number, IndustryKind>; counts: IndustryCounts; summary: string } {
  const byId = new Map<number, IndustryKind>()
  const counts = emptyIndustryCounts()

  const yard = sites.filter((s) => s.isYard)
  const industry = sites.filter((s) => !s.isYard)

  for (const s of yard) {
    byId.set(s.plotId, 'rail')
    counts.rail += 1
  }

  // Stage C: factory / warehouse / heavy by plot size + flatness (steep low = flat).
  const heavyCap = clamp(Math.round(industry.length * 0.12), industry.length > 0 ? 1 : 0, 5)
  const sizeFlatScore = (s: IndustrySite) => {
    const flat = 1 / (1 + s.steep * 8)
    return s.area * (0.55 + 0.45 * flat) + flat * 40
  }
  const heavyRanked = [...industry].sort((a, b) => {
    const sa = sizeFlatScore(a)
    const sb = sizeFlatScore(b)
    if (sb !== sa) return sb - sa
    const da = distToPts(a.x, a.z, ctx.housingPts)
    const db = distToPts(b.x, b.z, ctx.housingPts)
    if (db !== da) return db - da
    return a.plotId - b.plotId
  })
  const heavyIds = new Set<number>()
  for (let i = 0; i < heavyCap && i < heavyRanked.length; i++) {
    const s = heavyRanked[i]!
    byId.set(s.plotId, 'heavy')
    counts.heavy += 1
    heavyIds.add(s.plotId)
  }

  const rest = industry.filter((s) => !heavyIds.has(s.plotId))
  // Warehouse: mid-large flat plots (prefer main); factory = smaller / steeper remainder.
  const warehouseCap = Math.max(0, Math.round(rest.length * 0.45))
  const warehouseRanked = [...rest].sort((a, b) => {
    const sa = sizeFlatScore(a) + (a.nearMain ? 25 : 0)
    const sb = sizeFlatScore(b) + (b.nearMain ? 25 : 0)
    if (sb !== sa) return sb - sa
    return a.plotId - b.plotId
  })
  const warehouseIds = new Set<number>()
  for (let i = 0; i < warehouseCap && i < warehouseRanked.length; i++) {
    const s = warehouseRanked[i]!
    byId.set(s.plotId, 'warehouse')
    counts.warehouse += 1
    warehouseIds.add(s.plotId)
  }
  for (const s of rest) {
    if (warehouseIds.has(s.plotId)) continue
    byId.set(s.plotId, 'factory')
    counts.factory += 1
  }

  const summary = [
    `[industry] heavy ${counts.heavy} (largest + flattest)`,
    `warehouse ${counts.warehouse} (mid-large flat)`,
    `factory ${counts.factory} (remainder)`,
    `rail ${counts.rail} (yard spine)`,
    `· n=${sites.length}`,
  ].join(' · ')

  return { byId, counts, summary }
}

function localToWorld(
  cx: number,
  cz: number,
  yaw: number,
  lx: number,
  lz: number,
) {
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return {
    x: cx + lx * c + lz * s,
    z: cz - lx * s + lz * c,
  }
}

function cloneShell(
  inst: BuildingInstance,
  patch: Partial<BuildingInstance>,
): BuildingInstance {
  return {
    ...inst,
    foundations: patch.foundations ?? [...inst.foundations],
    ...patch,
  }
}

export type IndustryMassOpts = {
  centrality?: number
  heightRange?: number
}

function industryStories(
  kind: IndustryKind,
  inst: BuildingInstance,
  opts: IndustryMassOpts,
  halfExtent: number,
): number {
  const formId = industryKindToFormId(kind)
  const rim = Math.min(1, Math.hypot(inst.x, inst.z) / Math.max(1, halfExtent))
  return storiesFromFormFields(formId, {
    heightField: inst.heightField,
    centrality: opts.centrality ?? Math.max(0, 1 - rim),
    heightRange: opts.heightRange ?? 0.55,
    plotId: inst.plotId,
    width: inst.width,
    depth: inst.depth,
    storyHeight: inst.storyHeight,
  })
}

/** Massing footprints for industry / rail — centrality × Height field. */
export function massIndustry(
  inst: BuildingInstance,
  rule: string,
  kind: IndustryKind,
  halfExtent: number,
  opts: IndustryMassOpts = {},
): BuildingInstance[] {
  const stories = industryStories(kind, inst, opts, halfExtent)
  const t = getBuildingType(industryKindToFormId(kind))

  if (kind === 'rail') {
    const width = Math.max(inst.width * t.size.widthMult, inst.width + 0.6)
    const depth = Math.max(inst.depth * t.size.depthMult, inst.depth + 0.4)
    return [
      cloneShell(inst, {
        width,
        depth,
        stories,
        landUse: 'yard',
        landUseRule: `${rule}·rail`,
        industryKind: 'rail',
        part: 'shell',
      }),
    ]
  }

  if (kind === 'warehouse') {
    const width = Math.max(t.size.minWidth, inst.width * t.size.widthMult)
    const depth = Math.max(t.size.minDepth, inst.depth * t.size.depthMult)
    const frontShift = (inst.depth - depth) * (t.size.frontShiftFrac ?? 0.45)
    const p = localToWorld(inst.x, inst.z, inst.yaw, 0, -frontShift)
    return [
      cloneShell(inst, {
        x: p.x,
        z: p.z,
        width,
        depth,
        stories,
        landUse: 'industry',
        landUseRule: `${rule}·warehouse`,
        industryKind: 'warehouse',
        part: 'shell',
      }),
    ]
  }

  if (kind === 'heavy') {
    const width = Math.max(t.size.minWidth, inst.width * t.size.widthMult)
    const depth = Math.max(t.size.minDepth, inst.depth * t.size.depthMult)
    return [
      cloneShell(inst, {
        width,
        depth,
        stories,
        landUse: 'industry',
        landUseRule: `${rule}·heavy`,
        industryKind: 'heavy',
        part: 'shell',
      }),
    ]
  }

  // factory
  const width = Math.max(t.size.minWidth, inst.width * t.size.widthMult)
  const depth = Math.max(t.size.minDepth, inst.depth * t.size.depthMult)
  const frontShift = (inst.depth - depth) * (t.size.frontShiftFrac ?? 0.35)
  const p = localToWorld(inst.x, inst.z, inst.yaw, 0, -frontShift)
  return [
    cloneShell(inst, {
      x: p.x,
      z: p.z,
      width,
      depth,
      stories,
      landUse: 'industry',
      landUseRule: `${rule}·factory`,
      industryKind: 'factory',
      part: 'shell',
    }),
  ]
}

export type IndustryVariant = {
  kind: IndustryKind
  bodyToneIndex: number
  wallHex: string
  stacks: 2 | 3
  stories: number
}

export function industryVariantFromSeed(
  plotId: number,
  kind: IndustryKind,
  stories: number,
): IndustryVariant {
  const seed = plotId * 23
  const t = getBuildingType(industryKindToFormId(kind))
  const tones = t.colors.wallTones.length > 0 ? t.colors.wallTones : INDUSTRY_BEFORE.bodies
  const bodyToneIndex = pickFormToneIndex(seed + 3)
  const storyBands = kind === 'rail' ? 1 : 3
  return {
    kind,
    bodyToneIndex,
    wallHex: tones[bodyToneIndex] ?? tones[0]!,
    // Cap: kind × stories(≤3) × tone(3). Stack count locked (was doubling heavyPlant).
    stacks: 2,
    stories: quantizeStoryBands(
      Math.max(1, stories),
      t.size.storyMin,
      t.size.storyMax,
      storyBands,
    ),
  }
}

export function industryArchetypeKey(v: IndustryVariant): string {
  // g5: smokestacks bake industrial brick ramp (lit/shadow, floor #4E1E1C).
  return `${FORM_PALETTE_REV}|ind|${v.kind}|b${v.bodyToneIndex}|h${v.stories}|g5`
}

export function buildIndustryGeometry(v: IndustryVariant): BufferGeometry {
  const parts: BufferGeometry[] = []
  const t = getBuildingType(industryKindToFormId(v.kind))
  const body = v.wallHex || t.colors.wallTones[v.bodyToneIndex] || t.colors.wall
  const stories = v.stories

  if (v.kind === 'rail') {
    // Lavender shed (storyboard rail yard) + roof tank. No pad/track ground props.
    const shedBody = body
    parts.push(...indRailShed(stories, shedBody))
    if (t.entrance.waterTank) parts.push(...indWaterTower(stories))
    return mergeIndParts(parts)
  }

  if (v.kind === 'warehouse') {
    parts.push(indWallMass(stories, body))
    if (t.roof.kind === 'shed') parts.push(indShedRoof(stories))
    parts.push(...indLoadingDocks(4))
    if (t.windows.implemented) parts.push(...indEndWindows(stories))
    return mergeIndParts(parts)
  }

  if (v.kind === 'heavy') {
    parts.push(indWallMass(stories, body))
    if (t.roof.kind === 'shed') parts.push(indShedRoof(stories))
    parts.push(indBoxTrimBelt(stories))
    const stackXs = v.stacks === 3 ? [-0.35, 0, 0.35] : [-0.28, 0.28]
    for (const x of stackXs) parts.push(indStack(stories, x, 0.3, 3.2))
    parts.push(...indPipes(stories))
    if (t.entrance.waterTank) parts.push(indTank(stories))
    return mergeIndParts(parts)
  }

  // factory
  parts.push(indWallMass(stories, body))
  if (t.roof.kind === 'sawtooth') parts.push(...indSawtoothRoof(stories, 4))
  parts.push(indBoxTrimBelt(stories))
  if (t.entrance.chimneyCount > 0) parts.push(indStack(stories, 0.4, 0.22, 3.4))
  parts.push(...indLoadingYard())
  return mergeIndParts(parts)
}

const geoCache = new Map<string, BufferGeometry>()

export function industryGeometryCached(v: IndustryVariant): BufferGeometry {
  const key = industryArchetypeKey(v)
  let g = geoCache.get(key)
  if (!g) {
    g = buildIndustryGeometry(v)
    geoCache.set(key, g)
  }
  return g
}
