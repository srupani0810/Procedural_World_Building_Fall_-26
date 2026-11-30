/**
 * DECAY commerce low-rise — corner shop + main-street block.
 * Parts kit, Before colors. No department store / bank / tower yet.
 * No Math.random.
 */

import { BufferGeometry } from 'three'
import type { BuildingInstance } from './buildings.ts'
import { getBuildingType } from './buildingTypeTable.ts'
import { COMMERCE_BEFORE } from './commercePalette.ts'
import { storiesFromField, storiesFromFormFields } from './formHeight.ts'
import type { BuildingFormId } from './buildingTypeTable.ts'
import { FORM_PALETTE_REV, quantizeStoryBands } from './formPalette.ts'
import { toneIndexFromDistrict } from './typologyRules.ts'
import { sampleRecipe } from './typologyGrammar.ts'
import {
  COM_FLUSH,
  COM_MIN,
  comAwning,
  comBaseBand,
  comBox,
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

export type CommerceKind =
  | 'cornerShop'
  | 'mainBlock'
  | 'downtownBlock'
  | 'officeTower'

export type CommerceCounts = Record<CommerceKind, number>

export const emptyCommerceCounts = (): CommerceCounts => ({
  cornerShop: 0,
  mainBlock: 0,
  downtownBlock: 0,
  officeTower: 0,
})

export type CommerceVariant = {
  kind: CommerceKind
  /** Total mass height in H (stories field / scale.y). */
  heightH: number
  /** Floors for main block (3|4) or corner (1|2). */
  floors: number
  brickToneIndex: number
  wallHex: string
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
  const typeId = corner ? 'cornerShop' : 'mainBlock'
  const t = getBuildingType(typeId)
  const c = Math.min(1, Math.max(0, 1 - rim))
  const recipe = sampleRecipe(plotId, typeId, {
    corner,
    heightField: Math.min(1, Math.max(0, heightField * 0.7 + rim * 0.3)),
    centrality: c,
    plotWidth: corner ? 10 : 14,
    plotDepth: corner ? 10 : 16,
    plotArea: corner ? 100 : 224,
    districtNoise: Math.min(1, Math.max(0, rim)),
    districtId: Math.min(5, Math.floor(Math.min(1, Math.max(0, rim)) * 6)),
    flatness: 0.75,
    roadAccess: c,
    roadClass: corner ? 2 : 3,
  })
  const brickToneIndex = recipe.toneIndex
  const wallHex = t.colors.wallTones[brickToneIndex] ?? t.colors.wall
  const awningToneIndex = 0
  if (corner) {
    const floors = quantizeStoryBands(
      recipe.storiesBand ||
        storiesFromField({ min: t.size.storyMin, max: t.size.storyMax }, heightField),
      t.size.storyMin,
      t.size.storyMax,
      3,
    )
    return {
      kind: 'cornerShop',
      heightH: floors,
      floors,
      brickToneIndex,
      wallHex,
      awningToneIndex,
    }
  }

  const floors = quantizeStoryBands(
    recipe.storiesBand ||
      storiesFromField({ min: t.size.storyMin, max: t.size.storyMax }, heightField),
    t.size.storyMin,
    t.size.storyMax,
    3,
  )
  // Ground floor reads 1.3H when floors ≥ 2; single-story block stays 1H.
  const heightH = floors <= 1 ? 1 : 1.3 + (floors - 1)
  return {
    kind: 'mainBlock',
    heightH,
    floors,
    brickToneIndex,
    wallHex,
    awningToneIndex,
  }
}

/** Cap: kind × floors(≤3 bands) × tone(3). No wallHex jitter in the key. */
export function commerceArchetypeKey(v: CommerceVariant): string {
  return [
    FORM_PALETTE_REV,
    'com',
    v.kind,
    `f${v.floors}`,
    `b${v.brickToneIndex}`,
  ].join('|')
}

function formIdForKind(kind: CommerceKind): BuildingFormId {
  if (kind === 'cornerShop') return 'cornerShop'
  if (kind === 'downtownBlock') return 'downtownBlock'
  if (kind === 'officeTower') return 'officeTower'
  return 'mainBlock'
}

/** Rebuild variant from a massed instance (colors by plot id; floors from height). */
export function commerceVariantFromInstance(
  plotId: number,
  kind: CommerceKind,
  stories: number,
  rim: number,
  heightField = 0.5,
): CommerceVariant {
  if (kind === 'officeTower') {
    const t = getBuildingType('officeTower')
    const brickToneIndex = toneIndexFromDistrict(
      Math.min(5, Math.floor(Math.min(1, Math.max(0, rim)) * 6)),
      Math.min(1, Math.max(0, rim)),
    )
    const floors = quantizeStoryBands(
      Math.max(t.size.storyMin, Math.round(stories)),
      t.size.storyMin,
      t.size.storyMax,
      3,
    )
    return {
      kind: 'officeTower',
      heightH: floors,
      floors,
      brickToneIndex,
      wallHex: t.colors.wallTones[brickToneIndex] ?? t.colors.wall,
      awningToneIndex: 0,
    }
  }
  if (kind === 'downtownBlock') {
    const t = getBuildingType('downtownBlock')
    const floors = quantizeStoryBands(
      Math.round(stories),
      t.size.storyMin,
      t.size.storyMax,
      3,
    )
    const brickToneIndex = toneIndexFromDistrict(
      Math.min(5, Math.floor(Math.min(1, Math.max(0, rim)) * 6)),
      Math.min(1, Math.max(0, rim)),
    )
    return {
      kind: 'downtownBlock',
      heightH: floors <= 1 ? 1 : 1.3 + (floors - 1),
      floors,
      brickToneIndex,
      wallHex: t.colors.wallTones[brickToneIndex] ?? t.colors.wall,
      awningToneIndex: 0,
    }
  }
  return commerceVariantFromSeed(plotId, rim, kind === 'cornerShop', heightField)
}

function buildCornerShop(v: CommerceVariant): BufferGeometry {
  const parts: BufferGeometry[] = []
  const t = getBuildingType('cornerShop')
  const brick = v.wallHex || t.colors.wallTones[v.brickToneIndex] || t.colors.wall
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
  const t = getBuildingType(formIdForKind(v.kind))
  const brick = v.wallHex || t.colors.wallTones[v.brickToneIndex] || t.colors.wall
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

/** Mid LOD — wall + cream/brick belt + lilac strips + slate roof. */
function buildMainBlockMid(v: CommerceVariant): BufferGeometry {
  const t = getBuildingType(formIdForKind(v.kind))
  const brick = v.wallHex || t.colors.wallTones[v.brickToneIndex] || t.colors.wall
  const trim = t.colors.trim
  const groundTop = 1.3
  const top = v.heightH
  const parts: BufferGeometry[] = [
    comWallMass(0, top, brick),
    comBaseBand(COMMERCE_BEFORE.base),
    comBox(1.05, Math.max(COM_MIN, 0.08), 1.05, trim, 0, groundTop + 0.04, 0),
  ]
  const upperFloors = Math.max(0, v.floors - 1)
  for (let f = 0; f < upperFloors; f++) {
    const y = groundTop + 0.55 + f * 1.0
    parts.push(
      comBox(0.9, 0.14, COM_MIN, COMMERCE_BEFORE.glass, 0, y, -0.51 - COM_FLUSH),
    )
  }
  if (t.roof.kind === 'flatCornice') parts.push(...comCorniceRoof(top))
  else parts.push(comBox(1.04, COM_MIN, 1.04, COMMERCE_BEFORE.roof, 0, top + COM_MIN * 0.5, 0))
  return mergeComParts(parts)
}

function buildMainBlockFar(v: CommerceVariant): BufferGeometry {
  const formId = formIdForKind(v.kind)
  const brick =
    v.wallHex ||
    getBuildingType(formId).colors.wallTones[v.brickToneIndex] ||
    getBuildingType(formId).colors.wall
  const top = v.heightH
  return mergeComParts([
    comWallMass(0, top, brick),
    comBox(1.04, COM_MIN, 1.04, COMMERCE_BEFORE.roof, 0, top + COM_MIN * 0.5, 0),
  ])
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
  if (v.kind === 'officeTower') {
    // Towers use officeTowerForm LOD meshes — placeholder mass if asked here.
    const brick = v.wallHex || COMMERCE_BEFORE.bricks[0]!
    return mergeComParts([comWallMass(0, v.heightH, brick)])
  }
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
      const t = getBuildingType('cornerShop')
      const wall = v.wallHex || t.colors.wallTones[v.brickToneIndex] || t.colors.wall
      const trim = t.colors.trim
      const top = v.heightH
      if (band === 'mid') {
        simple = mergeComParts([
          comWallMass(0, top, wall),
          comBaseBand(COMMERCE_BEFORE.base),
          comBox(1.05, Math.max(COM_MIN, 0.08), 1.05, trim, 0, Math.min(1.1, top * 0.55), 0),
          comBox(0.88, 0.14, COM_MIN, COMMERCE_BEFORE.glass, 0, Math.min(0.85, top * 0.45), -0.51 - COM_FLUSH),
          ...comCorniceRoof(top),
        ])
      } else {
        simple = mergeComParts([
          comWallMass(0, top, wall),
          comBox(1.04, COM_MIN, 1.04, COMMERCE_BEFORE.roof, 0, top + COM_MIN * 0.5, 0),
        ])
      }
      cache.set(key, simple)
    }
    return simple
  }
  // mainBlock + downtownBlock share the main-street massing kit.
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

export type CommerceMassOpts = {
  kind?: CommerceKind
  centrality?: number
  heightRange?: number
}

/** Massing for commerce — assigned kind + Stage C height fields. */
export function massCommerce(
  inst: BuildingInstance,
  rule: string,
  halfExtent: number,
  corner: boolean,
  opts: CommerceMassOpts = {},
): BuildingInstance[] {
  const kind =
    opts.kind ?? (corner ? 'cornerShop' : 'mainBlock')
  const formId = formIdForKind(kind)
  const t = getBuildingType(formId)
  const width = Math.max(t.size.minWidth, inst.width * t.size.widthMult)
  const depth = Math.max(t.size.minDepth, inst.depth * t.size.depthMult)
  // Cap uses the massed shaft (no minWidth inflate) so tiny lots aren't rated as fat.
  const shaftW = Math.max(0.5, inst.width * t.size.widthMult)
  const shaftD = Math.max(0.5, inst.depth * t.size.depthMult)
  const stories = storiesFromFormFields(formId, {
    heightField: inst.heightField,
    centrality: opts.centrality ?? clampCentrality(inst.x, inst.z, halfExtent),
    heightRange: opts.heightRange ?? 0.55,
    plotId: inst.plotId,
    width: shaftW,
    depth: shaftD,
    storyHeight: inst.storyHeight,
  })
  // mainBlock keeps the short visual proportion; downtown/tower use real stories.
  const heightH =
    kind === 'mainBlock'
      ? stories <= 1
        ? 1
        : 1.3 + (stories - 1)
      : stories
  return [
    {
      ...inst,
      foundations: [...inst.foundations],
      width,
      depth,
      stories: heightH,
      landUse: 'commerce',
      landUseRule: `${rule}·${kind}`,
      commerceKind: kind,
      housingCorner: corner,
      part: 'shell',
    },
  ]
}

function clampCentrality(x: number, z: number, half: number) {
  const rim = Math.min(1, Math.hypot(x, z) / Math.max(1, half))
  return Math.max(0, 1 - rim)
}

export type CommerceSite = {
  plotId: number
  corner: boolean
  centrality: number
  nearMain: boolean
  area: number
}

/**
 * Stage C commerce pick:
 * officeTower — few largest very-central plots (towerCount),
 * downtownBlock — remaining high-centrality,
 * cornerShop — corners,
 * mainBlock — main-road remainder.
 */
export function assignCommerceKinds(
  sites: CommerceSite[],
  towerCount = 2,
): { byId: Map<number, CommerceKind>; counts: CommerceCounts; summary: string } {
  const byId = new Map<number, CommerceKind>()
  const counts = emptyCommerceCounts()
  const taken = new Set<number>()
  const towerCap = Math.max(0, Math.min(12, Math.round(towerCount)))

  const towerRanked = [...sites].sort((a, b) => {
    if (b.centrality !== a.centrality) return b.centrality - a.centrality
    if (b.area !== a.area) return b.area - a.area
    return a.plotId - b.plotId
  })
  let towers = 0
  for (const s of towerRanked) {
    if (towers >= towerCap) break
    // Very center + largest plots (area gate ≈ shaft for mid tower under ratio 4).
    if (s.centrality < 0.78 || s.area < 90) continue
    byId.set(s.plotId, 'officeTower')
    counts.officeTower += 1
    taken.add(s.plotId)
    towers += 1
  }

  // Prefer larger central plots for downtown so 5–8 stories can clear the shaft cap.
  const downtownRanked = [...sites]
    .filter((s) => !taken.has(s.plotId) && !s.corner && s.centrality >= 0.62)
    .sort((a, b) => {
      if (b.centrality !== a.centrality) return b.centrality - a.centrality
      if (b.area !== a.area) return b.area - a.area
      return a.plotId - b.plotId
    })
  for (const s of downtownRanked) {
    // ~4 m shaft after massing needs plot area well above strip lots.
    if (s.area < 55) continue
    byId.set(s.plotId, 'downtownBlock')
    counts.downtownBlock += 1
    taken.add(s.plotId)
  }

  for (const s of sites) {
    if (taken.has(s.plotId)) continue
    if (s.corner) {
      byId.set(s.plotId, 'cornerShop')
      counts.cornerShop += 1
      taken.add(s.plotId)
    }
  }

  for (const s of sites) {
    if (taken.has(s.plotId)) continue
    const kind: CommerceKind = s.nearMain ? 'mainBlock' : 'mainBlock'
    byId.set(s.plotId, kind)
    counts[kind] += 1
  }

  const summary = [
    `[commerce] tower ${counts.officeTower}`,
    `downtown ${counts.downtownBlock}`,
    `cornerShop ${counts.cornerShop}`,
    `mainBlock ${counts.mainBlock}`,
    `· n=${sites.length}`,
  ].join(' · ')
  return { byId, counts, summary }
}

// silence unused when storiesFromField only used in legacy path
void storiesFromField
