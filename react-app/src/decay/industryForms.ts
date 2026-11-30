/**
 * DECAY industry / yard forms — rule-picked, parts-kit meshes, Before colors.
 * Does not change housing forms. No Math.random.
 *
 * Discrete axes (≤12 per form; stories cut from keys — stretch via scaleY):
 *   Factory: roof(2) × stack(2) × tone(3) = 12
 *   Warehouse: massing(2) × tone(3) = 6
 *   Heavy: stacks(2) × tank(2) × tone(3) = 12
 *   Rail: prop(2) × tone(3) = 6
 * Stage 4: restored warehouse + rail axes (budget 120). Near = full recipe;
 * mid = body + roof + main feature (stack / sawtooth / docks / tower).
 */

import { BufferGeometry } from 'three'
import type { BuildingInstance } from './buildings.ts'
import {
  getBuildingType,
  industryKindToFormId,
} from './buildingTypeTable.ts'
import { storiesFromFormFields } from './formHeight.ts'
import { INDUSTRY_BEFORE } from './industryPalette.ts'
import { FORM_PALETTE_REV } from './formPalette.ts'
import { sampleRecipe } from './typologyGrammar.ts'
import {
  indAllFaceWindows,
  indBandedStack,
  indBoilerHouse,
  indBoxTrimBelt,
  indEndWindows,
  indFlatCorniceRoof,
  indGantryBridge,
  indLoadingDocks,
  indLowShed,
  indPipes,
  indRailShed,
  indRoundTank,
  indSawtoothRoof,
  indShedRoof,
  indTankCluster,
  indTrackBumpers,
  indTracks,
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

/** Canonical mesh story heights — instance scaleY stretches live stories onto these. */
export const INDUSTRY_MESH_STORIES = {
  factory: 2,
  warehouseShed: 1,
  warehouseTall: 2,
  heavy: 3,
  rail: 1,
} as const

export type IndustryVariant = {
  kind: IndustryKind
  bodyToneIndex: number
  wallHex: string
  /** Mesh stories (not keyed — stretch via scaleY). */
  stories: number
  /** Factory: sawtooth vs flat cornice. */
  roof: 'sawtooth' | 'flat'
  /** Factory: banded stack present. */
  hasStack: boolean
  /** Warehouse: low dock shed vs tall windowed hall. */
  massing: 'shed' | 'tall'
  /** Heavy: 1 or 2 banded stacks. */
  stackCount: 1 | 2
  /** Heavy: tank cluster. */
  hasTank: boolean
  /** Rail: engine shed vs shed + ground tank. */
  railProp: 'shed' | 'tank'
}

function tonesFor(kind: IndustryKind): readonly string[] {
  const t = getBuildingType(industryKindToFormId(kind))
  return t.colors.wallTones.length > 0 ? t.colors.wallTones : INDUSTRY_BEFORE.bodies
}

function makeVariant(
  kind: IndustryKind,
  bodyToneIndex: number,
  patch: Partial<IndustryVariant>,
): IndustryVariant {
  const tones = tonesFor(kind)
  const b = Math.max(0, Math.min(2, bodyToneIndex | 0))
  return {
    kind,
    bodyToneIndex: b,
    wallHex: tones[b] ?? tones[0]!,
    stories: INDUSTRY_MESH_STORIES.factory,
    roof: 'sawtooth',
    hasStack: true,
    massing: 'tall',
    stackCount: 2,
    hasTank: false,
    railProp: 'shed',
    ...patch,
  }
}

export function industryVariantFromSeed(
  plotId: number,
  kind: IndustryKind,
  stories: number,
): IndustryVariant {
  const form =
    kind === 'warehouse'
      ? 'warehouse'
      : kind === 'heavy'
        ? 'heavyPlant'
        : kind === 'rail'
          ? 'railYard'
          : 'factory'
  const recipe = sampleRecipe(plotId, form, {
    preferIndustrialProps: true,
    plotWidth: form === 'heavyPlant' ? 40 : form === 'warehouse' ? 28 : 30,
    plotDepth: form === 'railYard' ? 40 : form === 'warehouse' ? 50 : 36,
    plotArea:
      (form === 'heavyPlant' ? 40 : form === 'warehouse' ? 28 : 30) *
      (form === 'railYard' ? 40 : form === 'warehouse' ? 50 : 36),
    centrality: 0.35,
    districtNoise: 0.4,
    districtId: 2,
    flatness: 0.8,
    heightField: Math.min(1, Math.max(0, stories / 4)),
  })
  const bodyToneIndex = recipe.toneIndex
  void stories

  if (kind === 'factory') {
    return makeVariant(kind, bodyToneIndex, {
      stories: INDUSTRY_MESH_STORIES.factory,
      roof: recipe.roof === 'sawtooth' ? 'sawtooth' : 'flat',
      hasStack: recipe.props.includes('stack'),
    })
  }
  if (kind === 'warehouse') {
    const massing = recipe.massing === 'wing' ? 'shed' : 'tall'
    return makeVariant(kind, bodyToneIndex, {
      massing,
      stories:
        massing === 'shed'
          ? INDUSTRY_MESH_STORIES.warehouseShed
          : INDUSTRY_MESH_STORIES.warehouseTall,
    })
  }
  if (kind === 'heavy') {
    const stackCount = (recipe.props.filter((p) => p === 'stack').length >= 2 ||
    recipe.props.includes('pipeLink')
      ? 2
      : 1) as 1 | 2
    return makeVariant(kind, bodyToneIndex, {
      stories: INDUSTRY_MESH_STORIES.heavy,
      stackCount,
      hasTank: recipe.props.includes('tank'),
    })
  }
  return makeVariant(kind, bodyToneIndex, {
    stories: INDUSTRY_MESH_STORIES.rail,
    railProp: recipe.props.includes('tank') ? 'tank' : 'shed',
  })
}

/**
 * Lab index walk — covers every discrete axis combo in order
 * (factory 12, warehouse 6, heavy 12, rail 6).
 */
export function industryVariantFromIndex(
  kind: IndustryKind,
  variantIndex: number,
): IndustryVariant {
  const i = ((variantIndex % 12) + 12) % 12
  if (kind === 'factory') {
    const tone = i % 3
    const roof = Math.floor(i / 3) % 2 === 0 ? 'sawtooth' : 'flat'
    const hasStack = Math.floor(i / 6) % 2 === 0
    return makeVariant(kind, tone, {
      stories: INDUSTRY_MESH_STORIES.factory,
      roof,
      hasStack,
    })
  }
  if (kind === 'warehouse') {
    const tone = i % 3
    const massing = Math.floor(i / 3) % 2 === 0 ? 'shed' : 'tall'
    return makeVariant(kind, tone, {
      massing,
      stories:
        massing === 'shed'
          ? INDUSTRY_MESH_STORIES.warehouseShed
          : INDUSTRY_MESH_STORIES.warehouseTall,
    })
  }
  if (kind === 'heavy') {
    const tone = i % 3
    const stackCount = (Math.floor(i / 3) % 2 === 0 ? 1 : 2) as 1 | 2
    const hasTank = Math.floor(i / 6) % 2 === 0
    return makeVariant(kind, tone, {
      stories: INDUSTRY_MESH_STORIES.heavy,
      stackCount,
      hasTank,
    })
  }
  const tone = i % 3
  const railProp = Math.floor(i / 3) % 2 === 0 ? 'shed' : 'tank'
  return makeVariant(kind, tone, {
    stories: INDUSTRY_MESH_STORIES.rail,
    railProp,
  })
}

export function industryArchetypeKey(v: IndustryVariant): string {
  // i4: Stage 4 brick palette, 4-face windows, boiler / docks / tower.
  if (v.kind === 'factory') {
    return `${FORM_PALETTE_REV}|ind|fac|b${v.bodyToneIndex}|r${v.roof === 'sawtooth' ? 's' : 'f'}|k${v.hasStack ? 1 : 0}|i4`
  }
  if (v.kind === 'warehouse') {
    return `${FORM_PALETTE_REV}|ind|wh|b${v.bodyToneIndex}|m${v.massing === 'shed' ? 's' : 't'}|i4`
  }
  if (v.kind === 'heavy') {
    return `${FORM_PALETTE_REV}|ind|hv|b${v.bodyToneIndex}|k${v.stackCount}|t${v.hasTank ? 1 : 0}|i4`
  }
  return `${FORM_PALETTE_REV}|ind|rl|b${v.bodyToneIndex}|p${v.railProp === 'tank' ? 't' : 's'}|i4`
}

function bodyOf(v: IndustryVariant): string {
  return v.wallHex
}

/** Near: full Stage 4 recipe. */
function buildNear(v: IndustryVariant): BufferGeometry {
  const parts: BufferGeometry[] = []
  const body = bodyOf(v)
  const stories = v.stories
  // Stack height scales with stories (named rule).
  const stackH = 2.8 + stories * 0.85

  if (v.kind === 'rail') {
    parts.push(...indRailShed(stories, body))
    parts.push(...indTracks(3))
    parts.push(...indTrackBumpers(2))
    // Water tower on legs — always; ground tank when prop=tank.
    parts.push(...indWaterTower(stories, v.railProp === 'tank'))
    if (v.railProp === 'tank') {
      parts.push(
        indRoundTank(stories, -0.34, 0.22, {
          h: 0.42,
          r: 0.14,
          dome: true,
          hex: INDUSTRY_BEFORE.tankRust,
        }),
      )
    }
    return mergeIndParts(parts)
  }

  if (v.kind === 'warehouse') {
    // Dock count from frontage bake: shed 2, tall 3 (frontage÷bayWidth capped).
    const docks = v.massing === 'shed' ? 2 : 3
    if (v.massing === 'shed') {
      parts.push(...indLowShed(body, docks))
      parts.push(...indEndWindows(1))
    } else {
      parts.push(indWallMass(stories, body))
      parts.push(indShedRoof(stories))
      parts.push(indBoxTrimBelt(stories))
      parts.push(...indAllFaceWindows(stories, 4, 1))
      parts.push(...indEndWindows(stories))
      parts.push(...indLoadingDocks(docks))
    }
    return mergeIndParts(parts)
  }

  if (v.kind === 'heavy') {
    parts.push(indWallMass(stories, body))
    parts.push(indShedRoof(stories))
    parts.push(indBoxTrimBelt(stories))
    parts.push(...indAllFaceWindows(stories, 4, 1))
    const xs = v.stackCount === 1 ? [0.32] : [-0.32, 0.32]
    for (const x of xs) parts.push(indBandedStack(stories, x, 0.28, stackH, 3))
    // Tank count from yard rule: cluster when hasTank, else one ochre.
    if (v.hasTank) parts.push(...indTankCluster(stories, 3))
    else
      parts.push(
        indRoundTank(stories, -0.32, 0.32, {
          h: 0.55,
          r: 0.16,
          dome: false,
          hex: INDUSTRY_BEFORE.tank,
        }),
      )
    parts.push(...indPipes(stories))
    parts.push(indGantryBridge(stories))
    return mergeIndParts(parts)
  }

  // factory — 1–3 story brick hall
  parts.push(indWallMass(stories, body))
  if (v.roof === 'sawtooth') parts.push(...indSawtoothRoof(stories, 4))
  else parts.push(...indFlatCorniceRoof(stories))
  parts.push(indBoxTrimBelt(stories))
  parts.push(...indAllFaceWindows(stories, 5, 1))
  if (v.hasStack) parts.push(indBandedStack(stories, 0.42, 0.18, stackH, 3))
  parts.push(...indBoilerHouse(body))
  return mergeIndParts(parts)
}

/** Mid: body + roof + main feature (stack / sawtooth / docks / tower). */
function buildMid(v: IndustryVariant): BufferGeometry {
  const parts: BufferGeometry[] = []
  const body = bodyOf(v)
  const stories = v.stories
  const stackH = 2.8 + stories * 0.85

  if (v.kind === 'rail') {
    parts.push(...indRailShed(stories, body))
    parts.push(...indWaterTower(stories, v.railProp === 'tank'))
    return mergeIndParts(parts)
  }

  if (v.kind === 'warehouse') {
    const docks = v.massing === 'shed' ? 2 : 3
    if (v.massing === 'shed') {
      parts.push(...indLowShed(body, docks))
    } else {
      parts.push(indWallMass(stories, body))
      parts.push(indShedRoof(stories))
      parts.push(...indLoadingDocks(docks))
    }
    return mergeIndParts(parts)
  }

  if (v.kind === 'heavy') {
    parts.push(indWallMass(stories, body))
    parts.push(indShedRoof(stories))
    const xs = v.stackCount === 1 ? [0.32] : [-0.32, 0.32]
    for (const x of xs) parts.push(indBandedStack(stories, x, 0.28, stackH, 3))
    if (v.hasTank) {
      parts.push(
        indRoundTank(stories, -0.3, 0.3, {
          h: 0.7,
          r: 0.18,
          dome: true,
          hex: INDUSTRY_BEFORE.tank,
        }),
      )
    }
    return mergeIndParts(parts)
  }

  // factory — roof (sawtooth or parapet) + stack are the mid features
  parts.push(indWallMass(stories, body))
  if (v.roof === 'sawtooth') parts.push(...indSawtoothRoof(stories, 4))
  else parts.push(...indFlatCorniceRoof(stories))
  if (v.hasStack) parts.push(indBandedStack(stories, 0.42, 0.18, stackH, 3))
  return mergeIndParts(parts)
}

/** Far: single box. */
function buildFar(v: IndustryVariant): BufferGeometry {
  const s = Math.max(1, v.stories)
  return mergeIndParts([indWallMass(s, bodyOf(v))])
}

export function buildIndustryGeometry(
  v: IndustryVariant,
  band: 'near' | 'mid' | 'far' = 'near',
): BufferGeometry {
  if (band === 'mid') return buildMid(v)
  if (band === 'far') return buildFar(v)
  return buildNear(v)
}

const nearCache = new Map<string, BufferGeometry>()
const midCache = new Map<string, BufferGeometry>()
const farCache = new Map<string, BufferGeometry>()

export function industryGeometryCached(
  v: IndustryVariant,
  band: 'near' | 'mid' | 'far' = 'near',
): BufferGeometry {
  const key = industryArchetypeKey(v)
  const cache = band === 'near' ? nearCache : band === 'mid' ? midCache : farCache
  let g = cache.get(key)
  if (!g) {
    g = buildIndustryGeometry(v, band)
    cache.set(key, g)
  }
  return g
}

export function triangleCountIndustry(geo: BufferGeometry): number {
  const idx = geo.getIndex()
  if (idx) return Math.floor(idx.count / 3)
  const pos = geo.getAttribute('position')
  return pos ? Math.floor(pos.count / 3) : 0
}

/** Enumerate all discrete industry archetypes (for budget checks). */
export function listIndustryArchetypes(): IndustryVariant[] {
  const out: IndustryVariant[] = []
  const tones = [0, 1, 2] as const
  for (const b of tones) {
    for (const roof of ['sawtooth', 'flat'] as const) {
      for (const hasStack of [true, false]) {
        out.push({
          kind: 'factory',
          bodyToneIndex: b,
          wallHex: INDUSTRY_BEFORE.bodies[b]!,
          stories: INDUSTRY_MESH_STORIES.factory,
          roof,
          hasStack,
          massing: 'tall',
          stackCount: 2,
          hasTank: false,
          railProp: 'shed',
        })
      }
    }
  }
  for (const b of tones) {
    for (const massing of ['shed', 'tall'] as const) {
      out.push({
        kind: 'warehouse',
        bodyToneIndex: b,
        wallHex: INDUSTRY_BEFORE.warehouseBodies[b]!,
        stories:
          massing === 'shed'
            ? INDUSTRY_MESH_STORIES.warehouseShed
            : INDUSTRY_MESH_STORIES.warehouseTall,
        roof: 'flat',
        hasStack: false,
        massing,
        stackCount: 1,
        hasTank: false,
        railProp: 'shed',
      })
    }
  }
  for (const b of tones) {
    for (const stackCount of [1, 2] as const) {
      for (const hasTank of [true, false]) {
        out.push({
          kind: 'heavy',
          bodyToneIndex: b,
          wallHex: INDUSTRY_BEFORE.heavyBodies[b]!,
          stories: INDUSTRY_MESH_STORIES.heavy,
          roof: 'flat',
          hasStack: true,
          massing: 'tall',
          stackCount,
          hasTank,
          railProp: 'shed',
        })
      }
    }
  }
  for (const b of tones) {
    for (const railProp of ['shed', 'tank'] as const) {
      out.push({
        kind: 'rail',
        bodyToneIndex: b,
        wallHex: INDUSTRY_BEFORE.railBodies[b]!,
        stories: INDUSTRY_MESH_STORIES.rail,
        roof: 'flat',
        hasStack: false,
        massing: 'shed',
        stackCount: 1,
        hasTank: false,
        railProp,
      })
    }
  }
  return out
}
