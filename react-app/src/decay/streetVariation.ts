/**
 * Deterministic street-network variation — seeded noise, no Math.random.
 * Districts (Voronoi), warp, and breaks feed buildGridGraph.
 */

import type { HeightFn } from './directionField.ts'
import type { RoadNetworkParams } from './params.ts'

/** New-cutter floor (keep in sync with morphology.ts). */
const NEW_MIN_FRONT = 4
const NEW_MIN_DEPTH = 4

export type StreetDistrictInfo = {
  id: number
  cx: number
  cz: number
  /** Multiplier applied to base Spacing (1 at Districts strength 0). */
  spacingFactor: number
  /** Degrees added to base Angle (0 at Districts strength 0). */
  angleOffsetDeg: number
  /** Clamped world spacing used for this district (mean of U/V). */
  spacing: number
  /** Lattice stride along local U (rotated X). */
  spacingU: number
  /** Lattice stride along local V (rotated Z) — larger → longer blocks. */
  spacingV: number
  /** World angle used for this district. */
  angleDeg: number
}

export type StreetVariationDebug = {
  seed: number
  districtsStrength: number
  warp: number
  breaks: number
  districts: StreetDistrictInfo[]
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n))
}

function smoothstep(t: number) {
  return t * t * (3 - 2 * t)
}

/** Integer hash → [0,1). Salt mixes the variation seed. */
export function hash2(ix: number, iz: number, salt: number) {
  let n = (ix | 0) * 374761393 + (iz | 0) * 668265263 + (salt | 0) * 982451653
  n = (n ^ (n >>> 13)) * 1274126177
  n = n ^ (n >>> 16)
  return (n >>> 0) / 4294967295
}

export function valueNoise2(x: number, z: number, salt: number) {
  const x0 = Math.floor(x)
  const z0 = Math.floor(z)
  const fx = smoothstep(x - x0)
  const fz = smoothstep(z - z0)
  const a = hash2(x0, z0, salt)
  const b = hash2(x0 + 1, z0, salt)
  const c = hash2(x0, z0 + 1, salt)
  const d = hash2(x0 + 1, z0 + 1, salt)
  const ab = a + (b - a) * fx
  const cd = c + (d - c) * fx
  return ab + (cd - ab) * fz
}

/**
 * Minimum lattice spacing that still leaves a buildable New plot
 * (frontage / depth floors) after curb + setbacks.
 */
export function minBuildableSpacing(roads: RoadNetworkParams): number {
  const curb = roads.localWidth + roads.sidewalkWidth
  const margin = 2 * (curb + roads.frontSetback + roads.sideSetback)
  const depthNeed = Math.max(NEW_MIN_DEPTH, Math.min(roads.plotDepth, NEW_MIN_DEPTH + 2))
  const frontNeed = Math.max(NEW_MIN_FRONT, Math.min(roads.plotFrontage, NEW_MIN_FRONT + 2))
  const minFromDepth = margin + depthNeed + 2
  const minFromFront = 2 * curb + frontNeed + roads.sideSetback * 2
  return Math.max(12, Math.ceil(Math.max(minFromDepth, minFromFront)))
}

export function defaultStreetVariation() {
  return {
    variationSeed: 42,
    districtsStrength: 0.3,
    warp: 0.08,
    breaks: 0.15,
    centerDensity: 0.3,
  }
}

/** Reset Variation panel → regular lattice look (masters still apply). */
export function regularStreetVariation() {
  return {
    districtsStrength: 0,
    warp: 0,
    breaks: 0,
    centerDensity: 0,
  }
}

/**
 * Radial block-size scale from Center density.
 * Center → smaller spacing; edge → larger. Always ≥ min buildable.
 */
function densitySpacingMul(
  cx: number,
  cz: number,
  halfExtent: number,
  centerDensity: number,
): number {
  const cd = clamp(centerDensity, 0, 1)
  if (cd < 1e-6) return 1
  const radial = clamp(Math.hypot(cx, cz) / Math.max(1e-6, halfExtent * 0.95), 0, 1)
  const t = smoothstep(radial)
  // At cd=1: center ≈0.68×, edge ≈1.48× master spacing (before min clamp).
  const centerMul = 1 - cd * 0.32
  const edgeMul = 1 + cd * 0.48
  return centerMul * (1 - t) + edgeMul * t
}

/**
 * A few long blocks beside industry / rail corridors (spatial proxy —
 * same outside-core + corridor cues land use uses later). Returns U/V aspect.
 */
function corridorAspect(
  cx: number,
  cz: number,
  halfExtent: number,
  centerDensity: number,
  seed: number,
  districtId: number,
): { u: number; v: number } {
  const cd = clamp(centerDensity, 0, 1)
  if (cd < 0.02) return { u: 1, v: 1 }
  const radial = Math.hypot(cx, cz) / Math.max(1e-6, halfExtent * 0.95)
  // Industry + yard sit outside the core — only elongate there.
  if (radial < 0.38) return { u: 1, v: 1 }

  let u = 1
  let v = 1
  const pick = hash2(districtId * 19 + 5, seed * 7 + 3, seed + 901)
  // ~28% of outer districts → longer blocks (industry-adjacent massing).
  if (pick > 0.72) {
    u = 1 + cd * 0.55
  }
  // Rail / yard spine: one seeded bearing; districts aligned with it elongate V.
  const railPhase = hash2(seed, 11, seed + 811) * Math.PI * 2
  const bearing = Math.atan2(cz, cx)
  const align = Math.abs(Math.cos(bearing - railPhase))
  if (align > 0.78 && pick > 0.45) {
    v = Math.max(v, 1 + cd * 0.7)
  }
  return { u, v }
}

function finishDistrict(
  id: number,
  cx: number,
  cz: number,
  spacingFactor: number,
  angleOffsetDeg: number,
  roads: RoadNetworkParams,
  baseS: number,
  minS: number,
): StreetDistrictInfo {
  const dens = densitySpacingMul(cx, cz, roads.halfExtent, roads.centerDensity)
  const aspect = corridorAspect(
    cx,
    cz,
    roads.halfExtent,
    roads.centerDensity,
    roads.variationSeed | 0,
    id,
  )
  const spacingU = Math.max(minS, baseS * spacingFactor * dens * aspect.u)
  const spacingV = Math.max(minS, baseS * spacingFactor * dens * aspect.v)
  const spacing = (spacingU + spacingV) * 0.5
  return {
    id,
    cx,
    cz,
    spacingFactor: spacing / baseS,
    angleOffsetDeg,
    spacing,
    spacingU,
    spacingV,
    angleDeg: roads.angleDeg + angleOffsetDeg,
  }
}

/**
 * Build Voronoi district sites. At strength 0 → one district (or density rings
 * when Center density > 0). Spacing factor range at strength 1: 0.9 … 1.15.
 * Angle offset: ±8°. Center density then scales spacing by radial position.
 */
export function buildStreetDistricts(
  roads: RoadNetworkParams,
): StreetDistrictInfo[] {
  const strength = clamp(roads.districtsStrength, 0, 1)
  const cd = clamp(roads.centerDensity, 0, 1)
  const seed = roads.variationSeed | 0
  const h = roads.halfExtent
  const minS = minBuildableSpacing(roads)
  const baseS = Math.max(1, roads.spacing)

  if (strength < 1e-6) {
    // Uniform angle; still allow radial density via ring sites when cd > 0.
    if (cd < 1e-6) {
      return [finishDistrict(0, 0, 0, 1, 0, roads, baseS, minS)]
    }
    const rings = 4
    const out: StreetDistrictInfo[] = []
    for (let i = 0; i < rings; i++) {
      const t = (i + 0.55) / rings
      const ang = hash2(i * 13 + 2, seed + 55, seed + 606) * Math.PI * 2
      const r = t * h * 0.78
      out.push(
        finishDistrict(
          i,
          Math.cos(ang) * r,
          Math.sin(ang) * r,
          1,
          0,
          roads,
          baseS,
          minS,
        ),
      )
    }
    return out
  }

  const count = 5 + Math.round(strength * 4) // 5…9
  const out: StreetDistrictInfo[] = []
  for (let i = 0; i < count; i++) {
    const u = hash2(i * 17 + 3, seed * 13 + 7, seed + 101)
    const v = hash2(i * 31 + 5, seed * 19 + 11, seed + 202)
    // Keep sites inside ~85% of the field so edge cells still cover corners.
    const cx = (u * 2 - 1) * h * 0.82
    const cz = (v * 2 - 1) * h * 0.82
    const nf = valueNoise2(cx * 0.008 + i, cz * 0.008, seed + 303)
    const na = valueNoise2(cx * 0.007, cz * 0.007 + i * 0.3, seed + 404)
    // Map noise → factor in [0.9, 1.15] at strength 1; blend toward 1.
    const factorTarget = 0.9 + nf * 0.25
    const spacingFactor = 1 + (factorTarget - 1) * strength
    const angleOffsetDeg = (na * 2 - 1) * 8 * strength
    out.push(
      finishDistrict(i, cx, cz, spacingFactor, angleOffsetDeg, roads, baseS, minS),
    )
  }
  return out
}

export function nearestDistrict(x: number, z: number, districts: StreetDistrictInfo[]): number {
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < districts.length; i++) {
    const d = districts[i]!
    const dx = x - d.cx
    const dz = z - d.cz
    const dist = dx * dx + dz * dz
    if (dist < bestD) {
      bestD = dist
      best = i
    }
  }
  return best
}

/**
 * Soft district ownership for seam blending.
 * blendWidth ≈ several block spacings — weights fall off across the zone.
 */
export function districtWeight(
  x: number,
  z: number,
  districtId: number,
  districts: StreetDistrictInfo[],
  blendWidth: number,
): number {
  if (districts.length <= 1) return 1
  const d0 = districts[districtId]
  if (!d0) return 0
  const dist0 = Math.hypot(x - d0.cx, z - d0.cz)
  let dist1 = Infinity
  for (let i = 0; i < districts.length; i++) {
    if (i === districtId) continue
    const d = districts[i]!
    const dist = Math.hypot(x - d.cx, z - d.cz)
    if (dist < dist1) dist1 = dist
  }
  // Positive when clearly inside this district; ~0.5 on the seam.
  const gap = dist1 - dist0
  const w = blendWidth > 1e-6 ? smoothstep(clamp(0.5 + gap / (2 * blendWidth), 0, 1)) : gap >= 0 ? 1 : 0
  return w
}

/** Blended lattice params near seams (angle + spacing toward neighbor). */
export function blendDistrictParams(
  x: number,
  z: number,
  districts: StreetDistrictInfo[],
  blendWidth: number,
): { spacingU: number; spacingV: number; angleDeg: number; primaryId: number } {
  const primaryId = nearestDistrict(x, z, districts)
  const a = districts[primaryId]!
  if (districts.length <= 1 || blendWidth < 1e-6) {
    return {
      spacingU: a.spacingU,
      spacingV: a.spacingV,
      angleDeg: a.angleDeg,
      primaryId,
    }
  }
  let secondId = primaryId
  let secondDist = Infinity
  const d0 = Math.hypot(x - a.cx, z - a.cz)
  for (let i = 0; i < districts.length; i++) {
    if (i === primaryId) continue
    const d = districts[i]!
    const dist = Math.hypot(x - d.cx, z - d.cz)
    if (dist < secondDist) {
      secondDist = dist
      secondId = i
    }
  }
  const b = districts[secondId]!
  const gap = secondDist - d0
  // t=0 deep in A, t=1 deep in B; blend across ±blendWidth around the seam.
  const t = smoothstep(clamp(0.5 - gap / (2 * blendWidth), 0, 1))
  return {
    spacingU: a.spacingU * (1 - t) + b.spacingU * t,
    spacingV: a.spacingV * (1 - t) + b.spacingV * t,
    angleDeg: a.angleDeg * (1 - t) + b.angleDeg * t,
    primaryId,
  }
}

/**
 * Bend lattice points with low-frequency noise, biased along terrain contours
 * (perpendicular to height gradient) so slope limit still matters.
 */
export function warpPoint(
  x: number,
  z: number,
  roads: RoadNetworkParams,
  heightAt: HeightFn,
  baseSpacing: number,
): { x: number; z: number } {
  const w = clamp(roads.warp, 0, 1)
  if (w < 1e-6) return { x, z }
  const seed = roads.variationSeed | 0
  const freq = 0.012
  const n1 = valueNoise2(x * freq, z * freq, seed + 501) * 2 - 1
  const n2 = valueNoise2(x * freq + 40, z * freq - 17, seed + 502) * 2 - 1
  const eps = 1.5
  const gx = heightAt(x + eps, z) - heightAt(x - eps, z)
  const gz = heightAt(x, z + eps) - heightAt(x, z - eps)
  const gl = Math.hypot(gx, gz)
  // Contour tangent (perp to gradient); fall back to noise axes on flats.
  let tx = 0
  let tz = 1
  if (gl > 1e-5) {
    tx = -gz / gl
    tz = gx / gl
  }
  const amp = w * baseSpacing * 0.38
  const along = n1 * amp
  const cross = n2 * amp * 0.35
  return {
    x: x + tx * along - tz * cross,
    z: z + tz * along + tx * cross,
  }
}
