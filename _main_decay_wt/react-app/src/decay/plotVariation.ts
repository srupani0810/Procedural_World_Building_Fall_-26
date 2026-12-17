/**
 * Step 3 — plot variation by land use. Deterministic; no Math.random.
 * Merges large-form needs, varies frontage/depth from a multiplier table,
 * corners differ from mid-edge, a few irregular lots at odd street angles.
 */

import type { MorphPlot } from './morphology.ts'
import type { LandUse, PlotLandUse } from './landUse.ts'
import { isGroundOnly } from './landUse.ts'
import type { RoadNetworkParams } from './params.ts'
import { hash2 } from './streetVariation.ts'
import type { Vec2 } from './directionField.ts'
import { signedArea } from './plots.ts'

export type PlotSizeMul = { frontage: number; depth: number }

/** Base multipliers on Plot frontage / Plot depth sliders (editable in UI). */
export const DEFAULT_PLOT_MUL: Record<LandUse, PlotSizeMul> = {
  housing: { frontage: 0.82, depth: 0.88 },
  commerce: { frontage: 1.0, depth: 1.0 },
  industry: { frontage: 1.4, depth: 1.35 },
  civic: { frontage: 1.28, depth: 1.22 },
  park: { frontage: 1, depth: 1 },
  farm: { frontage: 1.15, depth: 1.1 },
  yard: { frontage: 1.35, depth: 1.2 },
  backYard: { frontage: 1, depth: 1 },
}

/** Min plot area (approx) before merging for large forms. */
const MERGE_AREA: Record<string, number> = {
  industry: 140,
  civic: 110,
}

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n))
}

function centroid(ring: Vec2[]): Vec2 {
  let x = 0
  let z = 0
  for (const p of ring) {
    x += p.x
    z += p.z
  }
  const n = Math.max(1, ring.length)
  return { x: x / n, z: z / n }
}

/** Cross product sign for turn a→b→c. */
function cross(a: Vec2, b: Vec2, c: Vec2) {
  return (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x)
}

/** Monotone-chain convex hull (xz). */
function convexHull(pts: Vec2[]): Vec2[] {
  const uniq = pts
    .map((p) => ({ x: p.x, z: p.z }))
    .sort((a, b) => a.x - b.x || a.z - b.z)
  if (uniq.length <= 2) return uniq
  const lower: Vec2[] = []
  for (const p of uniq) {
    while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, p) <= 0) {
      lower.pop()
    }
    lower.push(p)
  }
  const upper: Vec2[] = []
  for (let i = uniq.length - 1; i >= 0; i--) {
    const p = uniq[i]!
    while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, p) <= 0) {
      upper.pop()
    }
    upper.push(p)
  }
  lower.pop()
  upper.pop()
  return lower.concat(upper)
}

function ringsTouch(a: Vec2[], b: Vec2[], eps = 0.55): boolean {
  for (const p of a) {
    for (let i = 0; i < b.length; i++) {
      const q0 = b[i]!
      const q1 = b[(i + 1) % b.length]!
      const abx = q1.x - q0.x
      const abz = q1.z - q0.z
      const L2 = abx * abx + abz * abz
      if (L2 < 1e-12) continue
      let t = ((p.x - q0.x) * abx + (p.z - q0.z) * abz) / L2
      t = clamp(t, 0, 1)
      if (Math.hypot(p.x - (q0.x + abx * t), p.z - (q0.z + abz * t)) <= eps) return true
    }
  }
  return false
}

/** Corner angle (radians) at vertex i of ring — 0 = straight. */
function cornerAngle(ring: Vec2[], i: number): number {
  const n = ring.length
  const a = ring[(i + n - 1) % n]!
  const b = ring[i]!
  const c = ring[(i + 1) % n]!
  const e0x = a.x - b.x
  const e0z = a.z - b.z
  const e1x = c.x - b.x
  const e1z = c.z - b.z
  const l0 = Math.hypot(e0x, e0z) || 1
  const l1 = Math.hypot(e1x, e1z) || 1
  const dot = clamp((e0x * e1x + e0z * e1z) / (l0 * l1), -1, 1)
  return Math.acos(dot)
}

/** True when a ring has a street corner far from 90° (odd junction). */
function _hasOddStreetAngle(ring: Vec2[]): boolean {
  return oddnessScore(ring) > 0.15
}
void _hasOddStreetAngle

/** How far corners deviate from right angles — higher = better irregular candidate. */
function oddnessScore(ring: Vec2[]): number {
  if (ring.length < 3) return 0
  let best = 0
  for (let i = 0; i < ring.length; i++) {
    const ang = cornerAngle(ring, i)
    // Distance from π/2; ignore near-straight (~π) soft bends.
    const fromRight = Math.abs(ang - Math.PI * 0.5)
    if (ang < 0.55 || ang > 2.6) continue
    if (fromRight > best) best = fromRight
  }
  return best
}

/**
 * Deterministic jitter in [-amp, amp] from seed + block + plot + salt.
 * Neighboring plot ids get different values.
 */
export function plotJitter(
  seed: number,
  blockId: number,
  plotId: number,
  salt: number,
  amp: number,
): number {
  const u = hash2(plotId * 17 + blockId * 3, seed + salt, seed * 13 + salt)
  return (u * 2 - 1) * amp
}

/** Scale buildingLine toward street (p0→p1) by depth factor; keep orientation. */
function scaleBuildingLine(bl: Vec2[], depthMul: number, frontMul: number): Vec2[] {
  if (bl.length < 3 || (Math.abs(depthMul - 1) < 1e-3 && Math.abs(frontMul - 1) < 1e-3)) {
    return bl.map((p) => ({ x: p.x, z: p.z }))
  }
  const c = centroid(bl)
  // Front edge ≈ first edge.
  const p0 = bl[0]!
  const p1 = bl[1]!
  const fx = p1.x - p0.x
  const fz = p1.z - p0.z
  const fl = Math.hypot(fx, fz) || 1
  const ux = fx / fl
  const uz = fz / fl
  const mid = { x: (p0.x + p1.x) * 0.5, z: (p0.z + p1.z) * 0.5 }
  // Inward from front mid toward centroid.
  let ix = c.x - mid.x
  let iz = c.z - mid.z
  const il = Math.hypot(ix, iz) || 1
  ix /= il
  iz /= il
  const out: Vec2[] = []
  for (const p of bl) {
    const dx = p.x - mid.x
    const dz = p.z - mid.z
    const along = dx * ux + dz * uz
    const into = dx * ix + dz * iz
    out.push({
      x: mid.x + ux * along * frontMul + ix * into * depthMul,
      z: mid.z + uz * along * frontMul + iz * into * depthMul,
    })
  }
  if (Math.abs(signedArea(out)) < 1e-4) return bl.map((p) => ({ x: p.x, z: p.z }))
  return out
}

export type PlotMulTable = Record<LandUse, PlotSizeMul>

export function applyPlotVariation(
  plotsIn: MorphPlot[],
  landById: Map<number, PlotLandUse>,
  roads: RoadNetworkParams,
  mulTable: PlotMulTable = DEFAULT_PLOT_MUL,
): {
  plots: MorphPlot[]
  landById: Map<number, PlotLandUse>
  log: string[]
  merged: number
  irregular: number
} {
  const strength = clamp(roads.plotVariation ?? 0, 0, 1)
  const seed = roads.variationSeed | 0
  const log: string[] = []
  if (strength < 1e-6) {
    return { plots: plotsIn, landById, log, merged: 0, irregular: 0 }
  }

  // Copy plots so we can mutate rings / building lines.
  let plots: MorphPlot[] = plotsIn.map((p) => ({
    ...p,
    ring: p.ring.map((q) => ({ x: q.x, z: q.z })),
    buildingLine: p.buildingLine.map((q) => ({ x: q.x, z: q.z })),
  }))
  const land = new Map(landById)

  // Stage B2 add-only: empty→building promotes open lots so they get a shell.
  for (const p of plots) {
    const lu = land.get(p.id)
    if (!lu || isGroundOnly(lu.use)) continue
    if (!p.open) continue
    p.open = false
    if (!p.buildingLine || p.buildingLine.length < 3) {
      p.buildingLine = p.ring.map((q) => ({ x: q.x, z: q.z }))
    }
  }

  // —— 1. Per-plot frontage/depth from land-use table + seed/block/position jitter ——
  for (const p of plots) {
    const lu = land.get(p.id)
    if (!lu || isGroundOnly(lu.use) || p.open) continue
    const mul = mulTable[lu.use] ?? { frontage: 1, depth: 1 }
    const jF = plotJitter(seed, p.blockId, p.id, 701, 0.12 * strength)
    const jD = plotJitter(seed, p.blockId, p.id, 702, 0.1 * strength)
    // Corner plots: slightly wider frontage, shorter depth (different cut).
    let fMul = mul.frontage * (1 + jF)
    let dMul = mul.depth * (1 + jD)
    if (p.corner) {
      fMul *= 1 + 0.08 * strength
      dMul *= 1 - 0.1 * strength
    }
    // Blend toward 1 at low strength.
    fMul = 1 + (fMul - 1) * strength
    dMul = 1 + (dMul - 1) * strength
    p.buildingLine = scaleBuildingLine(p.buildingLine, dMul, fMul)
  }

  // —— 1b. Irregular lots: only corner / odd-angle seam plots, capped ~10–15% ——
  let irregular = 0
  if (strength > 0.15) {
    const targetShare = 0.1 + 0.05 * strength // 10% … 15%
    const cap = Math.max(0, Math.round(plots.length * targetShare))
    type Cand = { p: MorphPlot; score: number }
    const cands: Cand[] = []
    for (const p of plots) {
      if (p.open) continue
      const lu = land.get(p.id)
      if (!lu || isGroundOnly(lu.use)) continue
      const scoreOdd = oddnessScore(p.ring)
      const odd = scoreOdd > 0.15
      // Corner or seam (odd street angle) only — not mid-block regular lots.
      if (!p.corner && !odd) continue
      let score = scoreOdd
      if (p.corner) score += 0.35
      if (odd) score += 0.8
      cands.push({ p, score })
    }
    cands.sort((a, b) => b.score - a.score || a.p.id - b.p.id)
    const picked = cands.slice(0, Math.min(cap, cands.length))
    for (const { p } of picked) {
      irregular += 1
      const amp = 0.35 * strength
      const j = plotJitter(seed, p.blockId, p.id, 803, amp)
      const c = centroid(p.ring)
      p.ring = p.ring.map((q, i) => {
        const t = i / Math.max(1, p.ring.length - 1)
        const w = Math.sin(t * Math.PI)
        const ox = (q.x - c.x) * (1 + j * w * 0.04)
        const oz = (q.z - c.z) * (1 + j * w * 0.04)
        return { x: c.x + ox, z: c.z + oz }
      })
    }
  }

  // —— 2. Merge neighbors for large forms (factory / warehouse / civic) ——
  // Stage B2 add-only: never absorb a building plot into another — that would
  // delete a building and drop the city shell count below the baseline.
  const byBlock = new Map<number, MorphPlot[]>()
  for (const p of plots) {
    let list = byBlock.get(p.blockId)
    if (!list) {
      list = []
      byBlock.set(p.blockId, list)
    }
    list.push(p)
  }

  const drop = new Set<number>()
  let merged = 0
  const allowAbsorb =
    // Kept for tooling; default off so zoning can switch uses without losing shells.
    false

  for (const [, list] of byBlock) {
    if (!allowAbsorb) break
    const candidates = list
      .filter((p) => {
        if (drop.has(p.id) || p.open) return false
        const lu = land.get(p.id)
        if (!lu) return false
        if (lu.use !== 'industry' && lu.use !== 'civic') return false
        const need = MERGE_AREA[lu.use] ?? 120
        return p.area + 1e-6 < need * (0.55 + 0.45 * strength)
      })
      .sort((a, b) => a.area - b.area || a.id - b.id)

    for (const small of candidates) {
      if (drop.has(small.id)) continue
      const lu = land.get(small.id)
      if (!lu) continue
      // Prefer a same-use neighbor that shares an edge.
      const nbrs = list
        .filter((o) => {
          if (o.id === small.id || drop.has(o.id) || o.open) return false
          const ou = land.get(o.id)
          return ou?.use === lu.use && ringsTouch(small.ring, o.ring)
        })
        .sort((a, b) => a.id - b.id)
      if (nbrs.length === 0) continue
      // Pick neighbor by hash so merges are stable and not always the same side.
      const pick =
        nbrs[Math.floor(hash2(small.id, seed + 44, small.blockId) * nbrs.length) % nbrs.length]!
      const keep = small.area >= pick.area ? small : pick
      const absorb = keep === small ? pick : small
      const hull = convexHull([...keep.ring, ...absorb.ring])
      if (hull.length < 3 || Math.abs(signedArea(hull)) < 5) continue
      keep.ring = signedArea(hull) >= 0 ? hull : [...hull].reverse()
      keep.area = Math.abs(signedArea(keep.ring))
      keep.corner = keep.corner || absorb.corner
      keep.roadTouch = Math.max(keep.roadTouch, absorb.roadTouch)
      // Building line: prefer keep's, scaled to new size.
      if (keep.buildingLine.length >= 3) {
        const scale = Math.sqrt(keep.area / Math.max(1, Math.abs(signedArea(keep.buildingLine))))
        keep.buildingLine = scaleBuildingLine(keep.buildingLine, clamp(scale, 0.9, 1.35), 1)
      } else {
        keep.buildingLine = keep.ring.map((q) => ({ x: q.x, z: q.z }))
      }
      drop.add(absorb.id)
      land.delete(absorb.id)
      merged += 1
      log.push(
        `[plot-var] merge p${absorb.id}→p${keep.id} · ${lu.use} · area ${keep.area.toFixed(0)}`,
      )
    }
  }

  plots = plots.filter((p) => !drop.has(p.id))
  const irregPct = plots.length ? (100 * irregular) / plots.length : 0
  log.push(
    `[plot-var] strength ${strength.toFixed(2)} · merged ${merged} · irregular ${irregular} (${irregPct.toFixed(1)}% of plots · cap ~10–15% corner/seam)`,
  )
  return { plots, landById: land, log, merged, irregular }
}
