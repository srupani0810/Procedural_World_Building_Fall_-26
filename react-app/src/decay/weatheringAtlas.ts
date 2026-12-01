/**
 * Procedural weathering noise atlas — one 256×256 DataTexture, no image files.
 * Channels: R fbm · G ridged cracks · B voronoi cells · A vertical streak.
 * Deterministic (fixed hash; no Math.random). Generated once at startup.
 * Cel pass: channels are posterized when baked; mipmaps + anisotropy for stable orbit.
 */

import {
  DataTexture,
  LinearFilter,
  LinearMipmapLinearFilter,
  RepeatWrapping,
  RGBAFormat,
  UnsignedByteType,
} from 'three'

export const WEATHERING_ATLAS_SIZE = 256
/** Bump when bake layout changes so HMR rebuilds the cached texture. */
export const WEATHERING_ATLAS_VERSION = 2

/** Fixed hash → 0–1 (no Math.random). */
function hash2(x: number, y: number, salt: number): number {
  let n = (x | 0) * 374761393 + (y | 0) * 668265263 + (salt | 0) * 1274126177
  n = (n ^ (n >>> 13)) * 1274126177
  n = n ^ (n >>> 16)
  return (n >>> 0) / 4294967295
}

function fade(t: number) {
  return t * t * (3 - 2 * t)
}

function valueNoise(x: number, y: number, salt: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  const u = fade(xf)
  const v = fade(yf)
  const a = hash2(xi, yi, salt)
  const b = hash2(xi + 1, yi, salt)
  const c = hash2(xi, yi + 1, salt)
  const d = hash2(xi + 1, yi + 1, salt)
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v
}

function fbm(x: number, y: number, salt: number, octaves = 4): number {
  let amp = 0.5
  let freq = 1
  let sum = 0
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x * freq, y * freq, salt + i * 17)
    norm += amp
    amp *= 0.5
    freq *= 2
  }
  return sum / Math.max(1e-6, norm)
}

/** Ridged multifractal — thin crack-like ridges. */
function ridged(x: number, y: number, salt: number, octaves = 3): number {
  let amp = 0.5
  let freq = 1
  let sum = 0
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise(x * freq, y * freq, salt + i * 31) * 2 - 1)
    const r = n * n
    sum += amp * r
    norm += amp
    amp *= 0.5
    freq *= 2.1
  }
  return sum / Math.max(1e-6, norm)
}

/** Tileable-ish voronoi cell distance (wraps on integer lattice). */
function voronoi(x: number, y: number, salt: number): number {
  const xi = Math.floor(x)
  const yi = Math.floor(y)
  const xf = x - xi
  const yf = y - yi
  let minD = 8
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = ox + hash2(xi + ox, yi + oy, salt)
      const cy = oy + hash2(xi + ox, yi + oy, salt + 91)
      const dx = cx - xf
      const dy = cy - yf
      const d = Math.sqrt(dx * dx + dy * dy)
      if (d < minD) minD = d
    }
  }
  return Math.max(0, Math.min(1, minD))
}

/**
 * Vertical streak field — ~4× lower X frequency than v1 (cel strips, not hairlines).
 * Posterized to 3 tones when baked.
 */
function streak(x: number, y: number, salt: number): number {
  const sx = fbm(x * 1.5, y * 0.35, salt, 3)
  const drip = valueNoise(x * 3.5, Math.floor(y * 2.0) * 0.5, salt + 5)
  return Math.max(0, Math.min(1, sx * 0.7 + drip * 0.3))
}

/** Quantize continuous noise to 0 / mid / 1 for cel sampling. */
function posterize3(v: number, t0 = 0.42, t1 = 0.68): number {
  if (v < t0) return 0
  if (v < t1) return 0.55
  return 1
}

let cached: DataTexture | null = null
let cachedVersion = -1

/**
 * Build (once) the weathering atlas.
 * R = fbm, G = ridged cracks, B = voronoi, A = vertical streak — all posterized.
 */
export function getWeatheringAtlas(): DataTexture {
  if (cached && cachedVersion === WEATHERING_ATLAS_VERSION) return cached
  if (cached) {
    cached.dispose()
    cached = null
  }
  const n = WEATHERING_ATLAS_SIZE
  const data = new Uint8Array(n * n * 4)
  // Lower spatial scale → larger patches (less photographic grain).
  const scale = 4
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const u = (x / n) * scale
      const v = (y / n) * scale
      const r = posterize3(fbm(u, v, 11, 4), 0.4, 0.65)
      const g = posterize3(ridged(u * 1.2, v * 1.2, 29, 3), 0.45, 0.72)
      const b = posterize3(voronoi(u * 0.9, v * 0.9, 47), 0.35, 0.6)
      const a = posterize3(streak(u, v, 67), 0.48, 0.72)
      const i = (y * n + x) * 4
      data[i] = Math.round(r * 255)
      data[i + 1] = Math.round(g * 255)
      data[i + 2] = Math.round(b * 255)
      data[i + 3] = Math.round(a * 255)
    }
  }
  const tex = new DataTexture(data, n, n, RGBAFormat, UnsignedByteType)
  tex.wrapS = RepeatWrapping
  tex.wrapT = RepeatWrapping
  tex.generateMipmaps = true
  tex.minFilter = LinearMipmapLinearFilter
  tex.magFilter = LinearFilter
  tex.anisotropy = 8
  tex.needsUpdate = true
  tex.name = `decay-weathering-atlas-v${WEATHERING_ATLAS_VERSION}`
  cached = tex
  cachedVersion = WEATHERING_ATLAS_VERSION
  return tex
}

/** Test helper — sample atlas CPU-side (deterministic). */
export function sampleWeatheringAtlasCpu(
  u: number,
  v: number,
): { fbm: number; ridged: number; voronoi: number; streak: number } {
  const tex = getWeatheringAtlas()
  const n = WEATHERING_ATLAS_SIZE
  const data = tex.image.data as Uint8Array
  const x = ((Math.floor(u * n) % n) + n) % n
  const y = ((Math.floor(v * n) % n) + n) % n
  const i = (y * n + x) * 4
  return {
    fbm: data[i]! / 255,
    ridged: data[i + 1]! / 255,
    voronoi: data[i + 2]! / 255,
    streak: data[i + 3]! / 255,
  }
}
