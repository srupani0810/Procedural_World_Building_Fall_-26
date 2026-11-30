/**
 * Downtown office tower — base, shaft with piers, setbacks ~60%/80%, stepped crown.
 * Near / mid / far LOD. Deterministic. No Math.random.
 */

import { BufferGeometry } from 'three'
import { getBuildingType } from './buildingTypeTable.ts'
import {
  FORM_PALETTE_REV,
  quantizeStoryBands,
} from './formPalette.ts'
import { mergeComParts, comBox, comWindowGrid4Faces } from './commerceParts.ts'
import { HOUSE_BEFORE } from './housePalette.ts'
import { sampleRecipe } from './typologyGrammar.ts'

export type OfficeTowerVariant = {
  stories: number
  bodyToneIndex: number
  wallHex: string
  pierCount: 3 | 4
}

export function officeTowerVariantFromSeed(
  plotId: number,
  baseStories: number,
): OfficeTowerVariant {
  const t = getBuildingType('officeTower')
  const hf = Math.min(
    1,
    Math.max(0, (baseStories - t.size.storyMin) / Math.max(1, t.size.storyMax - t.size.storyMin)),
  )
  const recipe = sampleRecipe(plotId, 'officeTower', {
    heightField: hf,
    centrality: Math.min(1, 0.55 + hf * 0.4),
    plotWidth: 22,
    plotDepth: 22,
    plotArea: 22 * 22,
    districtNoise: hf,
    districtId: Math.min(5, Math.floor(hf * 6)),
    flatness: 0.85,
  })
  const stories = quantizeStoryBands(
    recipe.storiesBand || baseStories,
    t.size.storyMin,
    t.size.storyMax,
    3,
  )
  const bodyToneIndex = recipe.toneIndex
  return {
    stories,
    bodyToneIndex,
    wallHex: t.colors.wallTones[bodyToneIndex] ?? t.colors.wall,
    // Cap: stories(3 bands) × tone(3) = 9. Pier count locked.
    pierCount: 4,
  }
}

/** Cap: story bands × tone (≤9). Pier / wallHex jitter cut. */
export function officeTowerArchetypeKey(v: OfficeTowerVariant): string {
  return `${FORM_PALETTE_REV}|tower|s${v.stories}|b${v.bodyToneIndex}`
}

function bodyHex(v: OfficeTowerVariant): string {
  const t = getBuildingType('officeTower')
  return v.wallHex || t.colors.wallTones[v.bodyToneIndex] || t.colors.wall
}

/** Near: base + piers + setbacks + crown box. */
export function buildOfficeTowerNearGeometry(v: OfficeTowerVariant): BufferGeometry {
  const t = getBuildingType('officeTower')
  const body = bodyHex(v)
  const trim = t.colors.trim
  const roof = t.colors.roof
  const H = v.stories
  const parts: BufferGeometry[] = []

  // Plinth / base (first ~1.6 stories, wider).
  const baseH = Math.min(1.8, H * 0.22)
  parts.push(comBox(1.0, baseH, 1.0, body, 0, baseH * 0.5, 0))
  parts.push(comBox(1.04, 0.08, 1.04, trim, 0, baseH + 0.04, 0))

  // Shaft to 60% setback.
  const set1 = H * 0.6
  const shaftH1 = set1 - baseH
  if (shaftH1 > 0.2) {
    parts.push(comBox(0.88, shaftH1, 0.88, body, 0, baseH + shaftH1 * 0.5, 0))
  }
  // Vertical piers on shaft.
  const pierN = v.pierCount
  for (let i = 0; i < pierN; i++) {
    const u = -0.38 + (0.76 * i) / Math.max(1, pierN - 1)
    parts.push(comBox(0.06, shaftH1 * 0.92, 0.04, trim, u, baseH + shaftH1 * 0.5, -0.45))
    parts.push(comBox(0.06, shaftH1 * 0.92, 0.04, trim, u, baseH + shaftH1 * 0.5, 0.45))
  }

  // Mid setback band at 60%.
  parts.push(comBox(0.9, 0.1, 0.9, trim, 0, set1 + 0.05, 0))

  // Upper shaft to 80%.
  const set2 = H * 0.8
  const shaftH2 = set2 - set1
  if (shaftH2 > 0.15) {
    parts.push(comBox(0.72, shaftH2, 0.72, body, 0, set1 + shaftH2 * 0.5, 0))
  }
  parts.push(comBox(0.74, 0.08, 0.74, trim, 0, set2 + 0.04, 0))

  // Crown / stepped top + rooftop box.
  const crownH = Math.max(0.4, H - set2)
  parts.push(comBox(0.58, crownH * 0.55, 0.58, body, 0, set2 + crownH * 0.28, 0))
  parts.push(comBox(0.42, crownH * 0.4, 0.42, roof, 0, set2 + crownH * 0.72, 0))
  // At most one roof prop (crown box).
  parts.push(comBox(0.28, 0.35, 0.28, trim, 0, H + 0.2, 0))
  // 4-face window grid on the main shaft (bay columns × story rows).
  const shaftFloors = Math.max(2, Math.floor(shaftH1))
  const cols = Math.max(3, Math.min(5, t.windows.columns || 4))
  parts.push(
    ...comWindowGrid4Faces(shaftFloors, cols, baseH + 0.55, 0.9, {
      glassHex: HOUSE_BEFORE.glassTeal,
      trimHex: trim,
    }),
  )

  return mergeComParts(parts)
}

/** Mid: wall mass + cream belts + 4-face window grid + slate roof. */
export function buildOfficeTowerMidGeometry(v: OfficeTowerVariant): BufferGeometry {
  const t = getBuildingType('officeTower')
  const body = bodyHex(v)
  const trim = t.colors.trim
  const roof = t.colors.roof
  const H = v.stories
  const parts: BufferGeometry[] = []
  const baseH = Math.min(1.8, H * 0.22)
  parts.push(comBox(1.0, baseH, 1.0, body, 0, baseH * 0.5, 0))
  parts.push(comBox(1.04, 0.08, 1.04, trim, 0, baseH + 0.04, 0))
  const set1 = H * 0.6
  parts.push(comBox(0.88, set1 - baseH, 0.88, body, 0, (baseH + set1) * 0.5, 0))
  const shaftFloors = Math.max(2, Math.floor(set1 - baseH))
  const cols = Math.max(3, Math.min(5, t.windows.columns || 4))
  parts.push(
    ...comWindowGrid4Faces(shaftFloors, cols, baseH + 0.5, 0.9, {
      glassHex: HOUSE_BEFORE.glassTeal,
      trimHex: trim,
      mid: true,
    }),
  )
  const set2 = H * 0.8
  parts.push(comBox(0.72, set2 - set1, 0.72, body, 0, (set1 + set2) * 0.5, 0))
  parts.push(comBox(0.74, 0.08, 0.74, trim, 0, set2 + 0.04, 0))
  parts.push(comBox(0.5, H - set2, 0.5, body, 0, (set2 + H) * 0.5, 0))
  parts.push(comBox(0.58, 0.1, 0.58, roof, 0, H + 0.05, 0))
  return mergeComParts(parts)
}

/** Far: two-tone — lav sides + slate top. */
export function buildOfficeTowerFarGeometry(v: OfficeTowerVariant): BufferGeometry {
  const body = bodyHex(v)
  const roof = getBuildingType('officeTower').colors.roof
  const H = v.stories
  return mergeComParts([
    comBox(0.95, H * 0.22, 0.95, body, 0, H * 0.11, 0),
    comBox(0.75, H * 0.78, 0.75, body, 0, H * 0.61, 0),
    comBox(0.8, 0.1, 0.8, roof, 0, H + 0.05, 0),
  ])
}

const nearCache = new Map<string, BufferGeometry>()
const midCache = new Map<string, BufferGeometry>()
const farCache = new Map<string, BufferGeometry>()

export function officeTowerGeometryCached(
  v: OfficeTowerVariant,
  band: 'near' | 'mid' | 'far',
): BufferGeometry {
  const key = officeTowerArchetypeKey(v)
  const cache = band === 'near' ? nearCache : band === 'mid' ? midCache : farCache
  let g = cache.get(key)
  if (!g) {
    g =
      band === 'near'
        ? buildOfficeTowerNearGeometry(v)
        : band === 'mid'
          ? buildOfficeTowerMidGeometry(v)
          : buildOfficeTowerFarGeometry(v)
    cache.set(key, g)
  }
  return g
}
