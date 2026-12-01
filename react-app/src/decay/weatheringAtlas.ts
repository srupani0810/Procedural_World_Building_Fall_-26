/**
 * Procedural weathering noise atlas — one 256×256 DataTexture, no image files.
 * Channels: R fbm · G ridged cracks · B voronoi cells · A vertical streak.
 * Deterministic (fixed hash; no Math.random). Generated once at startup.
 */

import { DataTexture, LinearFilter, RepeatWrapping, RGBAFormat, UnsignedByteType } from 'three'

export const WEATHERING_ATLAS_SIZE = 256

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

function fbm(x: number, y: number, salt: number, octaves = 5): number {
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
function ridged(x: number, y: number, salt: number, octaves = 4): number {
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

/** Vertical streak field — strong correlation along Y, noisy in X. */
function streak(x: number, y: number, salt: number): number {
  const sx = fbm(x * 6.0, y * 0.35, salt, 4)
  const drip = valueNoise(x * 14.0, Math.floor(y * 2.0) * 0.5, salt + 5)
  return Math.max(0, Math.min(1, sx * 0.65 + drip * 0.35))
}

let cached: DataTexture | null = null

/**
 * Build (once) the weathering atlas.
 * R = fbm, G = ridged cracks, B = voronoi, A = vertical streak.
 */
export function getWeatheringAtlas(): DataTexture {
  if (cached) return cached
  const n = WEATHERING_ATLAS_SIZE
  const data = new Uint8Array(n * n * 4)
  const scale = 8
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      // Sample in [0, scale) so the texture tiles when UV wraps.
      const u = (x / n) * scale
      const v = (y / n) * scale
      const r = fbm(u, v, 11, 5)
      const g = ridged(u * 1.4, v * 1.4, 29, 4)
      const b = voronoi(u * 1.1, v * 1.1, 47)
      const a = streak(u, v, 67)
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
  tex.minFilter = LinearFilter
  tex.magFilter = LinearFilter
  tex.needsUpdate = true
  tex.name = 'decay-weathering-atlas'
  cached = tex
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
