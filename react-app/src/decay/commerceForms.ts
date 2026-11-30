/**
 * DECAY commerce — corner shop, main block, downtown (Stage 3 dusty blue).
 * Shopfronts, cornice/parapet, arcades by rule. No Math.random / no ochre.
 */

import { BufferGeometry } from 'three'
import type { BuildingInstance } from './buildings.ts'
import { getBuildingType } from './buildingTypeTable.ts'
import {
  COMMERCE_BEFORE,
  districtAwningStyle,
} from './commercePalette.ts'
import { storiesFromField, storiesFromFormFields } from './formHeight.ts'
import type { BuildingFormId } from './buildingTypeTable.ts'
import { FORM_PALETTE_REV, quantizeStoryBands } from './formPalette.ts'
import { toneIndexFromDistrict } from './typologyRules.ts'
import { sampleRecipe } from './typologyGrammar.ts'
import {
  COM_FLUSH,
  COM_MIN,
  comArcadeFront,
  comBaseBand,
  comBox,
  comCornerEntrance45,
  comCorniceRoof,
  comRecessedDoor,
  comShopfrontPanes,
  comSignBand,
  comStoneBand,
  comStripedAwning,
  comWallMass,
  comWindowGrid4Faces,
  mergeComParts,
  pickIndex,
} from './commerceParts.ts'
import { HOUSE_BEFORE } from './housePalette.ts'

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
  /** District awning stripe: 0 cream/rust · 1 cream/teal. */
  awningToneIndex: 0 | 1
  /** Shopfront kit when road access is high on a main street. */
  shopfront: boolean
  /** Downtown arcade when road-access rule says so. */
  arcade: boolean
  /** Frontage span cue (0.7–1.05) for awning / sign / cornice width. */
  frontageSpan: number
}

function districtIdFromRim(rim: number): number {
  return Math.min(5, Math.floor(Math.min(1, Math.max(0, rim)) * 6))
}

function frontageSpanFromWidth(plotWidth: number): number {
  return Math.max(0.7, Math.min(1.05, plotWidth / 14))
}

/**
 * Corner plot → corner shop (1–2). Else → main-street block (2–4).
 * Floors / tone / awning from site rules (district table, not random).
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
  const plotWidth = corner ? 10 : 14
  const plotDepth = corner ? 10 : 16
  const districtId = districtIdFromRim(rim)
  const roadClass = corner ? 2 : 3
  const roadAccess = c
  const recipe = sampleRecipe(plotId, typeId, {
    corner,
    heightField: Math.min(1, Math.max(0, heightField * 0.7 + rim * 0.3)),
    centrality: c,
    plotWidth,
    plotDepth,
    plotArea: plotWidth * plotDepth,
    districtNoise: Math.min(1, Math.max(0, rim)),
    districtId,
    flatness: 0.75,
    roadAccess,
    roadClass,
  })
  const brickToneIndex = recipe.toneIndex
  const wallHex = t.colors.wallTones[brickToneIndex] ?? t.colors.wall
  const awning = districtAwningStyle(districtId)
  const awningToneIndex = awning.stripe
  // Shopfront: high road access on main street (class ≥ 2).
  const shopfront = roadAccess >= 0.45 && roadClass >= 2
  const frontageSpan = frontageSpanFromWidth(plotWidth)

  if (corner) {
    const floors = quantizeStoryBands(
      recipe.storiesBand ||
        storiesFromField({ min: t.size.storyMin, max: t.size.storyMax }, heightField),
      t.size.storyMin,
      t.size.storyMax,
      2,
    )
    return {
      kind: 'cornerShop',
      heightH: floors,
      floors,
      brickToneIndex,
      wallHex,
      awningToneIndex,
      shopfront: true,
      arcade: false,
      frontageSpan,
    }
  }

  const floors = quantizeStoryBands(
    recipe.storiesBand ||
      storiesFromField({ min: t.size.storyMin, max: t.size.storyMax }, heightField),
    t.size.storyMin,
    t.size.storyMax,
    2,
  )
  const heightH = floors <= 1 ? 1 : 1.3 + (floors - 1)
  return {
    kind: 'mainBlock',
    heightH,
    floors,
    brickToneIndex,
    wallHex,
    awningToneIndex,
    shopfront,
    arcade: false,
    frontageSpan,
  }
}

/**
 * Cap: shop forms tone(3) × floors(2) × awning(2) = 12 each.
 * Downtown / tower stay tone × floors/crown (arcade always on downtown for mid read).
 */
export function commerceArchetypeKey(v: CommerceVariant): string {
  const parts = [
    FORM_PALETTE_REV,
    'com',
    v.kind,
    `f${v.floors}`,
    `b${v.brickToneIndex}`,
  ]
  if (v.kind === 'cornerShop' || v.kind === 'mainBlock') {
    parts.push(`a${v.awningToneIndex}`)
  }
  return parts.join('|')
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
  const districtId = districtIdFromRim(rim)
  const awning = districtAwningStyle(districtId)
  const c = Math.min(1, Math.max(0, 1 - rim))
  if (kind === 'officeTower') {
    const t = getBuildingType('officeTower')
    const brickToneIndex = toneIndexFromDistrict(districtId, Math.min(1, Math.max(0, rim)))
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
      awningToneIndex: awning.stripe,
      shopfront: false,
      arcade: false,
      frontageSpan: 0.9,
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
    const brickToneIndex = toneIndexFromDistrict(districtId, Math.min(1, Math.max(0, rim)))
    // Arcade when road-access / centrality is mid-high; default on for mid-distance read.
    const arcade = c >= 0.45
    return {
      kind: 'downtownBlock',
      heightH: floors <= 1 ? 1 : 1.3 + (floors - 1),
      floors,
      brickToneIndex,
      wallHex: t.colors.wallTones[brickToneIndex] ?? t.colors.wall,
      awningToneIndex: awning.stripe,
      shopfront: false,
      arcade,
      frontageSpan: frontageSpanFromWidth(20),
    }
  }
  return commerceVariantFromSeed(plotId, rim, kind === 'cornerShop', heightField)
}

function awningAccent(v: CommerceVariant): string {
  const style = districtAwningStyle(v.awningToneIndex === 1 ? 1 : 0)
  // Prefer table accent matching stripe index (district already encoded in index).
  return style.accentHex
}

function buildCornerShop(v: CommerceVariant): BufferGeometry {
  const parts: BufferGeometry[] = []
  const t = getBuildingType('cornerShop')
  const brick = v.wallHex || t.colors.wallTones[v.brickToneIndex] || t.colors.wall
  const accent = awningAccent(v)
  const top = v.heightH
  const doorHex =
    t.colors.doorTones[
      pickIndex(v.brickToneIndex + 11, Math.max(1, t.colors.doorTones.length))
    ] ?? accent
  const span = v.frontageSpan

  parts.push(comWallMass(0.3, top, brick))
  parts.push(comBaseBand(COMMERCE_BEFORE.base))
  const cols = Math.max(2, t.windows.columns)
  const paneH = Math.min(t.windows.sizeH || 0.55, top - 0.38)
  const paneY = 0.3 + paneH * 0.5 + COM_FLUSH
  parts.push(...comShopfrontPanes('front', paneY, paneH, cols))
  parts.push(...comShopfrontPanes('side', paneY, paneH, cols))
  parts.push(...comCornerEntrance45(doorHex, paneH + 0.15))
  const awningY = 0.3 + paneH + 0.1
  parts.push(...comStripedAwning('front', awningY, span * 0.85, accent))
  parts.push(...comStripedAwning('side', awningY, span * 0.85, accent))
  parts.push(comSignBand('front', awningY + 0.14, span * 0.9, COMMERCE_BEFORE.cream))
  parts.push(comSignBand('side', awningY + 0.14, span * 0.9, COMMERCE_BEFORE.cream))
  if (top > 1.4) {
    parts.push(
      ...comWindowGrid4Faces(1, cols, 1.15, 0.9, {
        glassHex: HOUSE_BEFORE.glassDay,
        trimHex: t.colors.trim,
      }),
    )
  }
  parts.push(...comCorniceRoof(top, { span: 1.02 + span * 0.08, trimHex: t.colors.trim }))
  return mergeComParts(parts)
}

function buildMainBlock(v: CommerceVariant): BufferGeometry {
  const parts: BufferGeometry[] = []
  const t = getBuildingType(formIdForKind(v.kind))
  const brick = v.wallHex || t.colors.wallTones[v.brickToneIndex] || t.colors.wall
  const accent = awningAccent(v)
  const groundTop = 1.3
  const top = v.heightH
  const glassHex = HOUSE_BEFORE.glassDay
  const span = v.frontageSpan
  const doorHex =
    t.colors.doorTones[
      pickIndex(v.brickToneIndex + 3, Math.max(1, t.colors.doorTones.length))
    ] ?? accent

  parts.push(comWallMass(0, groundTop, brick))
  parts.push(comBaseBand(COMMERCE_BEFORE.base))

  if (v.kind === 'downtownBlock' && v.arcade) {
    parts.push(
      ...comArcadeFront(groundTop - 0.05, t.windows.columns || 5, t.colors.trim, t.colors.trim),
    )
  } else if (v.shopfront) {
    const paneH = 0.75
    const paneY = 0.32 + paneH * 0.5
    const groundCols = Math.max(2, t.windows.columns)
    parts.push(...comShopfrontPanes('front', paneY, paneH, groundCols))
    parts.push(...comRecessedDoor(0.22, paneH + 0.05, doorHex))
    parts.push(...comStripedAwning('front', groundTop - 0.2, span, accent))
    parts.push(comSignBand('front', groundTop - 0.05, span * 0.95, COMMERCE_BEFORE.cream))
  } else {
    const paneH = 0.55
    parts.push(...comShopfrontPanes('front', 0.3 + paneH * 0.5, paneH, 3))
  }
  parts.push(comStoneBand(groundTop + 0.04))

  parts.push(comWallMass(groundTop + 0.08, top, brick, 0))
  const upperFloors = Math.max(0, v.floors - 1)
  const cols = Math.max(2, Math.min(5, t.windows.columns || 4))
  if (upperFloors > 0) {
    parts.push(
      ...comWindowGrid4Faces(upperFloors, cols, groundTop + 0.55, 1, {
        glassHex,
        trimHex: t.colors.trim,
      }),
    )
  }
  for (let f = 1; f < upperFloors; f += 2) {
    parts.push(comStoneBand(groundTop + f * 1.0))
  }

  parts.push(...comCorniceRoof(top, { span: 1.02 + span * 0.08, trimHex: t.colors.trim }))
  return mergeComParts(parts)
}

/** Mid LOD — shopfront / arcade silhouette + cornice + 4-face windows. */
function buildMainBlockMid(v: CommerceVariant): BufferGeometry {
  const t = getBuildingType(formIdForKind(v.kind))
  const brick = v.wallHex || t.colors.wallTones[v.brickToneIndex] || t.colors.wall
  const trim = t.colors.trim
  const accent = awningAccent(v)
  const groundTop = 1.3
  const top = v.heightH
  const glassHex = HOUSE_BEFORE.glassDay
  const span = v.frontageSpan
  const parts: BufferGeometry[] = [
    comWallMass(0, top, brick),
    comBaseBand(COMMERCE_BEFORE.base),
    comBox(1.05, Math.max(COM_MIN, 0.08), 1.05, trim, 0, groundTop + 0.04, 0),
  ]
  if (v.kind === 'downtownBlock' && v.arcade) {
    parts.push(...comArcadeFront(groundTop - 0.05, t.windows.columns || 5, trim, trim))
  } else if (v.shopfront || v.kind === 'mainBlock') {
    parts.push(
      comBox(span * 0.9, 0.55, COM_MIN, COMMERCE_BEFORE.glassBright, 0, 0.55, -0.51 - COM_FLUSH),
    )
    parts.push(...comStripedAwning('front', groundTop - 0.18, span, accent))
    parts.push(comSignBand('front', groundTop - 0.02, span * 0.92, COMMERCE_BEFORE.cream))
  }
  const upperFloors = Math.max(1, v.floors - 1)
  const cols = Math.max(2, Math.min(5, t.windows.columns || 4))
  parts.push(
    ...comWindowGrid4Faces(upperFloors, cols, groundTop + 0.55, 1, {
      glassHex,
      trimHex: trim,
      mid: true,
    }),
  )
  parts.push(...comCorniceRoof(top, { span: 1.08, trimHex: trim }))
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
  if (v.kind === 'officeTower') {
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
      const accent = awningAccent(v)
      const top = v.heightH
      const span = v.frontageSpan
      if (band === 'mid') {
        simple = mergeComParts([
          comWallMass(0, top, wall),
          comBaseBand(COMMERCE_BEFORE.base),
          comBox(span * 0.85, 0.5, COM_MIN, COMMERCE_BEFORE.glassBright, 0, 0.5, -0.51 - COM_FLUSH),
          comBox(0.35, 0.55, 0.35, COMMERCE_BEFORE.cream, -0.4, 0.45, -0.4),
          ...comStripedAwning('front', Math.min(1.0, top * 0.7), span * 0.85, accent),
          comSignBand('front', Math.min(1.15, top * 0.78), span * 0.88, COMMERCE_BEFORE.cream),
          ...comCorniceRoof(top, { span: 1.08, trimHex: trim }),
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
    if (s.centrality < 0.78 || s.area < 90) continue
    byId.set(s.plotId, 'officeTower')
    counts.officeTower += 1
    taken.add(s.plotId)
    towers += 1
  }

  const downtownRanked = [...sites]
    .filter((s) => !taken.has(s.plotId) && !s.corner && s.centrality >= 0.62)
    .sort((a, b) => {
      if (b.centrality !== a.centrality) return b.centrality - a.centrality
      if (b.area !== a.area) return b.area - a.area
      return a.plotId - b.plotId
    })
  for (const s of downtownRanked) {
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
    const kind: CommerceKind = 'mainBlock'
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

void storiesFromField
