/**
 * DECAY commerce low-rise — corner shop + main-street block.
 * Parts kit, Before colors. No department store / bank / tower yet.
 * No Math.random.
 */

import { BufferGeometry } from 'three'
import type { BuildingInstance } from './buildings.ts'
import { getBuildingType } from './buildingTypeTable.ts'
import { COMMERCE_BEFORE } from './commercePalette.ts'
import { storiesFromField } from './formHeight.ts'
import {
  COM_FLUSH,
  comAwning,
  comBaseBand,
  comCornerEntrance45,
  comCorniceRoof,
  comShopfrontPanes,
  comSignBand,
  comStoneBand,
  comUpperWindow,
  comWallMass,
  mergeComParts,
  pickIndex,
} from './commerceParts.ts'

export type CommerceKind = 'cornerShop' | 'mainBlock'

export type CommerceCounts = Record<CommerceKind, number>

export const emptyCommerceCounts = (): CommerceCounts => ({
  cornerShop: 0,
  mainBlock: 0,
})

export type CommerceVariant = {
  kind: CommerceKind
  /** Total mass height in H (stories field / scale.y). */
  heightH: number
  /** Floors for main block (3|4) or corner (1|2). */
  floors: number
  brickToneIndex: number
  awningToneIndex: number
}

/**
 * Corner plot → corner shop (1–2). Else → main-street block (2–4).
 * Floors from Height field (soft edge taper); brick/awning by plot id.
 */
export function commerceVariantFromSeed(
  plotId: number,
  rim: number,
  corner: boolean,
  heightField: number,
): CommerceVariant {
  const seed = plotId * 29 + Math.floor(rim * 80)
  const typeId = corner ? 'cornerShop' : 'mainBlock'
  const t = getBuildingType(typeId)
  const brickToneIndex = pickIndex(seed + 3, t.colors.wallTones.length)
  const awningToneIndex = pickIndex(
    seed + 7,
    Math.max(1, t.colors.awningTones.length),
  )
  if (corner) {
    const floors = storiesFromField(
      { min: t.size.storyMin, max: t.size.storyMax },
      heightField,
    )
    return {
      kind: 'cornerShop',
      heightH: floors,
      floors,
      brickToneIndex,
      awningToneIndex,
    }
  }

  const floors = storiesFromField(
    { min: t.size.storyMin, max: t.size.storyMax },
    heightField,
  )
  // Ground floor reads 1.3H when floors ≥ 2; single-story block stays 1H.
  const heightH = floors <= 1 ? 1 : 1.3 + (floors - 1)
  return {
    kind: 'mainBlock',
    heightH,
    floors,
    brickToneIndex,
    awningToneIndex,
  }
}

/** Compact key — fewer LOD draw calls. */
export function commerceArchetypeKey(v: CommerceVariant): string {
  return [
    'com',
    v.kind,
    `f${v.floors}`,
    `b${v.brickToneIndex % 2}`,
  ].join('|')
}

/** Rebuild variant from a massed instance (colors by plot id; floors from height). */
export function commerceVariantFromInstance(
  plotId: number,
  kind: CommerceKind,
  _heightH: number,
  rim: number,
  heightField = 0.5,
): CommerceVariant {
  return commerceVariantFromSeed(plotId, rim, kind === 'cornerShop', heightField)
}

function buildCornerShop(v: CommerceVariant): BufferGeometry {
  const parts: BufferGeometry[] = []
  const t = getBuildingType('cornerShop')
  const brick = t.colors.wallTones[v.brickToneIndex] ?? t.colors.wall
  const awning =
    t.colors.awningTones[v.awningToneIndex] ?? t.colors.awningTones[0] ?? brick
  const top = v.heightH
  const doorHex =
    t.colors.doorTones[
      pickIndex(v.brickToneIndex + 11, Math.max(1, t.colors.doorTones.length))
    ] ?? awning

  parts.push(comWallMass(0.3, top, brick))
  parts.push(comBaseBand(COMMERCE_BEFORE.base))
  // Shopfront wraps −Z and −X toward the 45° corner.
  const cols = Math.max(1, t.windows.columns)
  const paneH = Math.min(t.windows.sizeH || 0.55, top - 0.38)
  const paneY = 0.3 + paneH * 0.5 + COM_FLUSH
  parts.push(...comShopfrontPanes('front', paneY, paneH, cols))
  parts.push(...comShopfrontPanes('side', paneY, paneH, cols))
  parts.push(...comCornerEntrance45(doorHex, paneH + 0.1))
  const awningY = 0.3 + paneH + 0.08
  if (t.entrance.awning) {
    parts.push(comAwning('front', awningY, awning, 0.72))
    parts.push(comAwning('side', awningY, awning, 0.72))
  }
  parts.push(comSignBand('front', awningY + 0.12, 0.8))
  parts.push(comSignBand('side', awningY + 0.12, 0.8))
  if (t.roof.kind === 'flatCornice') parts.push(...comCorniceRoof(top))
  return mergeComParts(parts)
}

function columnXs(n: number): number[] {
  const cols = Math.max(2, Math.min(6, Math.floor(n)))
  const margin = 0.12
  const span = 1 - margin * 2
  const step = span / Math.max(1, cols - 1)
  const out: number[] = []
  for (let i = 0; i < cols; i++) out.push(-0.5 + margin + i * step)
  return out
}

function buildMainBlock(v: CommerceVariant): BufferGeometry {
  const parts: BufferGeometry[] = []
  const t = getBuildingType('mainBlock')
  const brick = t.colors.wallTones[v.brickToneIndex] ?? t.colors.wall
  const awning =
    t.colors.awningTones[v.awningToneIndex] ?? t.colors.awningTones[0] ?? brick
  const groundTop = 1.3
  const top = v.heightH

  parts.push(comWallMass(0, groundTop, brick))
  parts.push(comBaseBand(COMMERCE_BEFORE.base))
  // Ground shopfronts + awnings
  const paneH = 0.7
  const paneY = 0.3 + paneH * 0.5
  const groundCols = Math.max(1, t.windows.columns)
  parts.push(...comShopfrontPanes('front', paneY, paneH, groundCols))
  if (t.entrance.awning) {
    parts.push(comAwning('front', groundTop - 0.22, awning, 0.88))
  }
  parts.push(comSignBand('front', groundTop - 0.08, 0.92))
  parts.push(comStoneBand(groundTop + 0.04))

  // Upper brick mass
  parts.push(comWallMass(groundTop + 0.08, top, brick, 0))
  // Tall commerce (3–4 floors): table-driven columns + floor lines.
  const upperFloors = Math.max(0, v.floors - 1)
  const cols = columnXs(t.windows.columns || 4)
  for (let f = 0; f < upperFloors; f++) {
    const y = groundTop + 0.55 + f * 1.0
    for (const x of cols) parts.push(...comUpperWindow(x, y))
    // Floor line every other upper story on tall blocks.
    if (v.floors >= 3 && f > 0 && f % 2 === 0) {
      parts.push(comStoneBand(groundTop + f * 1.0))
    }
  }

  if (t.roof.kind === 'flatCornice') parts.push(...comCorniceRoof(top))
  return mergeComParts(parts)
}

/** Mid LOD for tall main blocks — strip upper windows + cornice. */
function buildMainBlockMid(v: CommerceVariant): BufferGeometry {
  const t = getBuildingType('mainBlock')
  const brick = t.colors.wallTones[v.brickToneIndex] ?? t.colors.wall
  const groundTop = 1.3
  const top = v.heightH
  const parts: BufferGeometry[] = [
    comWallMass(0, top, brick),
    comBaseBand(COMMERCE_BEFORE.base),
    comStoneBand(groundTop + 0.04),
  ]
  const upperFloors = Math.max(0, v.floors - 1)
  for (let f = 0; f < upperFloors; f++) {
    const y = groundTop + 0.55 + f * 1.0
    parts.push(
      // strip window band (reuse upper window glass box scaled wide via one center)
      ...comUpperWindow(0, y),
    )
  }
  if (t.roof.kind === 'flatCornice') parts.push(...comCorniceRoof(top))
  return mergeComParts(parts)
}

function buildMainBlockFar(v: CommerceVariant): BufferGeometry {
  const brick =
    getBuildingType('mainBlock').colors.wallTones[v.brickToneIndex] ??
    COMMERCE_BEFORE.bricks[0]!
  return mergeComParts([comWallMass(0, v.heightH, brick)])
}

export function buildCommerceGeometry(v: CommerceVariant): BufferGeometry {
  if (v.kind === 'cornerShop') return buildCornerShop(v)
  return buildMainBlock(v)
}

const nearCache = new Map<string, BufferGeometry>()
const midCache = new Map<string, BufferGeometry>()
const farCache = new Map<string, BufferGeometry>()

export function commerceGeometryCached(
  v: CommerceVariant,
  band: 'near' | 'mid' | 'far' = 'near',
): BufferGeometry {
  const key = commerceArchetypeKey(v)
  // Corner shops stay near-detail only (already light); mid/far = wall mass.
  if (v.kind === 'cornerShop') {
    let g = nearCache.get(key)
    if (!g) {
      g = buildCornerShop(v)
      nearCache.set(key, g)
    }
    if (band === 'near') return g
    const cache = band === 'mid' ? midCache : farCache
    let simple = cache.get(key)
    if (!simple) {
      const brick = getBuildingType('cornerShop').colors.wallTones[v.brickToneIndex] ??
        COMMERCE_BEFORE.bricks[0]!
      simple = mergeComParts([comWallMass(0, v.heightH, brick)])
      cache.set(key, simple)
    }
    return simple
  }
  const cache = band === 'near' ? nearCache : band === 'mid' ? midCache : farCache
  let g = cache.get(key)
  if (!g) {
    g =
      band === 'near'
        ? buildMainBlock(v)
        : band === 'mid'
          ? buildMainBlockMid(v)
          : buildMainBlockFar(v)
    cache.set(key, g)
  }
  return g
}

/** Massing for low-rise commerce — Height field → form range (+ soft edge taper). */
export function massCommerce(
  inst: BuildingInstance,
  rule: string,
  halfExtent: number,
  corner: boolean,
): BuildingInstance[] {
  const rim = Math.min(1, Math.hypot(inst.x, inst.z) / Math.max(1, halfExtent))
  const variant = commerceVariantFromSeed(
    inst.plotId,
    rim,
    corner,
    inst.heightField,
  )
  const t = getBuildingType(variant.kind)
  const width = Math.max(t.size.minWidth, inst.width * t.size.widthMult)
  const depth = Math.max(t.size.minDepth, inst.depth * t.size.depthMult)
  return [
    {
      ...inst,
      foundations: [...inst.foundations],
      width,
      depth,
      stories: variant.heightH,
      landUse: 'commerce',
      landUseRule: `${rule}·${variant.kind}`,
      commerceKind: variant.kind,
      housingCorner: corner,
      part: 'shell',
    },
  ]
}

export function assignCommerceKinds(
  sites: { plotId: number; corner: boolean }[],
): { byId: Map<number, CommerceKind>; counts: CommerceCounts; summary: string } {
  const byId = new Map<number, CommerceKind>()
  const counts = emptyCommerceCounts()
  for (const s of sites) {
    const kind: CommerceKind = s.corner ? 'cornerShop' : 'mainBlock'
    byId.set(s.plotId, kind)
    counts[kind] += 1
  }
  const summary = [
    `[commerce] cornerShop ${counts.cornerShop} (corner plots)`,
    `mainBlock ${counts.mainBlock} (main-road)`,
    `· low-rise only · n=${sites.length}`,
  ].join(' · ')
  return { byId, counts, summary }
}
