/**
 * Step 4 — placement inside plots. Deterministic; no Math.random.
 * Street-front orientation, land-use coverage, side gaps, secondary sheds,
 * no identical adjacent same-use layouts. strength 0 = prior look.
 */

import type { BuildingInstance } from './buildings.ts'
import type { Vec2 } from './directionField.ts'
import type { LandUse, PlotLandUse } from './landUse.ts'
import { isGroundOnly } from './landUse.ts'
import type { MorphPlot } from './morphology.ts'
import { hash2 } from './streetVariation.ts'

const MIN_FOOT = 1.4

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

function rimOf(x: number, z: number, half: number) {
  return Math.min(1, Math.hypot(x, z) / Math.max(1, half))
}

/** Deterministic jitter in [-amp, amp]. */
export function placeJitter(
  seed: number,
  blockId: number,
  plotId: number,
  salt: number,
  amp: number,
): number {
  const u = hash2(plotId * 19 + blockId * 5, seed + salt, seed * 11 + salt)
  return (u * 2 - 1) * amp
}

/**
 * Oriented footprint with front flush on buildingLine p0→p1 (street edge).
 * cover ≈ footprint area / building-line box area.
 * sideGap = world units cleared each side (0 = party wall).
 */
export function streetFrontFootprint(
  bl: Vec2[],
  cover: number,
  sideGap: number,
): {
  cx: number
  cz: number
  yaw: number
  width: number
  depth: number
  corners: Vec2[]
} {
  if (bl.length < 4) {
    const c = bl[0] ?? { x: 0, z: 0 }
    return {
      cx: c.x,
      cz: c.z,
      yaw: 0,
      width: MIN_FOOT,
      depth: MIN_FOOT,
      corners: [
        { x: c.x - 0.7, z: c.z - 0.7 },
        { x: c.x + 0.7, z: c.z - 0.7 },
        { x: c.x + 0.7, z: c.z + 0.7 },
        { x: c.x - 0.7, z: c.z + 0.7 },
      ],
    }
  }
  const p0 = bl[0]!
  const p1 = bl[1]!
  const p2 = bl[2]!
  const p3 = bl[3]!
  const fx = p1.x - p0.x
  const fz = p1.z - p0.z
  const frontLen = Math.hypot(fx, fz) || 1
  const ux = fx / frontLen
  const uz = fz / frontLen
  const midF = { x: (p0.x + p1.x) * 0.5, z: (p0.z + p1.z) * 0.5 }
  const midB = { x: (p2.x + p3.x) * 0.5, z: (p2.z + p3.z) * 0.5 }
  const dx = midB.x - midF.x
  const dz = midB.z - midF.z
  const fullDepth = Math.hypot(dx, dz) || 1
  const ix = dx / fullDepth
  const iz = dz / fullDepth

  const gap = Math.max(0, sideGap)
  const usableW = Math.max(MIN_FOOT, frontLen - 2 * gap)
  // cover = (usableW * depth) / (frontLen * fullDepth) → depth from cover.
  const depth = clamp(
    (cover * frontLen * fullDepth) / Math.max(MIN_FOOT, usableW),
    MIN_FOOT,
    fullDepth * 0.98,
  )
  // Front flush on street edge of building line; center half-depth into lot.
  const cx = midF.x + ix * (depth * 0.5)
  const cz = midF.z + iz * (depth * 0.5)
  const yaw = Math.atan2(dx, dz)

  const hw = usableW * 0.5
  const corners: Vec2[] = [
    { x: midF.x - ux * hw, z: midF.z - uz * hw },
    { x: midF.x + ux * hw, z: midF.z + uz * hw },
    {
      x: midF.x + ux * hw + ix * depth,
      z: midF.z + uz * hw + iz * depth,
    },
    {
      x: midF.x - ux * hw + ix * depth,
      z: midF.z - uz * hw + iz * depth,
    },
  ]
  return {
    cx,
    cz,
    yaw,
    width: Math.max(MIN_FOOT, usableW),
    depth: Math.max(MIN_FOOT, depth),
    corners,
  }
}

/** Target footprint cover (area fraction of building-line box) by land use + rim. */
export function coverageForUse(
  use: LandUse,
  rim: number,
  strength: number,
  jitter: number,
): number {
  // [lo, hi] bands from brief.
  const bands: Partial<Record<LandUse, [number, number]>> = {
    housing: [0.45, 0.6],
    commerce: [0.7, 0.9],
    industry: [0.5, 0.7],
    civic: [0.42, 0.62],
    yard: [0.4, 0.6],
  }
  const band = bands[use] ?? [0.5, 0.7]
  // Denser near center (low rim), looser at edge.
  const denser = 1 - rim
  const t = clamp(denser * 0.72 + (1 - denser) * 0.28 + jitter, 0, 1)
  const target = band[0] + (band[1] - band[0]) * t
  // Blend from mid legacy fill (~0.6) toward target with strength.
  const legacy = 0.58
  return legacy + (target - legacy) * strength
}

/**
 * Side gap in world units.
 * Row = 0. Walk-up / tenement share walls when neighbor allows. Freestanding = small gap.
 */
export function sideGapFor(
  kind: 'row' | 'walkup' | 'tenement' | 'commerce' | 'industry' | 'civic' | 'other',
  shareWalls: boolean,
  strength: number,
  frontLen: number,
): number {
  if (strength < 1e-6) return 0
  if (kind === 'row') return 0
  if ((kind === 'walkup' || kind === 'tenement') && shareWalls) return 0
  if (kind === 'commerce' && shareWalls) return 0.05 * strength
  const base =
    kind === 'industry' || kind === 'civic' || kind === 'other' ? 0.35 : 0.22
  return clamp(base * strength, 0, frontLen * 0.18)
}

export function wantSecondary(
  use: LandUse,
  area: number,
  cover: number,
  seed: number,
  blockId: number,
  plotId: number,
  strength: number,
): boolean {
  if (strength < 0.2 || area < 65) return false
  const u = hash2(plotId * 31 + blockId, seed + 901, seed * 7 + 3)
  if (use === 'housing') return cover <= 0.58 && u < 0.38 * strength
  if (use === 'industry') return u < 0.48 * strength
  if (use === 'commerce') return area > 90 && u < 0.18 * strength
  if (use === 'civic') return u < 0.28 * strength
  return false
}

export type PlacementPlan = {
  cover: number
  sideGap: number
  secondary: boolean
  /** Compact fingerprint for identical-neighbor checks. */
  layoutKey: string
  /** Yard / loading / courtyard fraction left at back. */
  backYardFrac: number
}

export function planPlacement(
  use: LandUse,
  kind: string | undefined,
  plot: MorphPlot,
  halfExtent: number,
  seed: number,
  strength: number,
  shareWalls: boolean,
  nudge = 0,
): PlacementPlan {
  const c = plot.buildingLine[0]
    ? {
        x:
          (plot.buildingLine.reduce((s, p) => s + p.x, 0) || 0) /
          Math.max(1, plot.buildingLine.length),
        z:
          (plot.buildingLine.reduce((s, p) => s + p.z, 0) || 0) /
          Math.max(1, plot.buildingLine.length),
      }
    : { x: 0, z: 0 }
  const rim = rimOf(c.x, c.z, halfExtent)
  const jCover =
    placeJitter(seed, plot.blockId, plot.id, 510 + Math.round(nudge * 17), 0.08 * strength) +
    nudge * 0.04
  let cover = coverageForUse(use, rim, strength, jCover)
  // Nudge must move cover enough to change toFixed(2) on clash retries.
  cover = clamp(cover + nudge * 0.12, 0.35, 0.95)

  const bl = plot.buildingLine
  const frontLen =
    bl.length >= 2
      ? Math.hypot(bl[1]!.x - bl[0]!.x, bl[1]!.z - bl[0]!.z)
      : 8

  let gapKind: Parameters<typeof sideGapFor>[0] = 'other'
  if (kind === 'row' || kind === 'walkup' || kind === 'tenement') gapKind = kind
  else if (use === 'commerce') gapKind = 'commerce'
  else if (use === 'industry' || use === 'yard') gapKind = 'industry'
  else if (use === 'civic') gapKind = 'civic'

  let sideGap = sideGapFor(gapKind, shareWalls, strength, frontLen)
  // Extra gap salt from nudge so clash retries diverge even when cover saturates.
  sideGap = clamp(sideGap + Math.abs(nudge) * 0.08, 0, frontLen * 0.22)
  let secondary = wantSecondary(
    use,
    plot.area,
    cover,
    seed,
    plot.blockId,
    plot.id,
    strength,
  )
  // Flip secondary on strong nudge retries (deterministic by nudge bucket).
  if (Math.abs(nudge) > 0.2 && hash2(plot.id, seed + 55, Math.round(nudge * 20)) > 0.55) {
    secondary = !secondary
  }

  let backYardFrac = 1 - cover
  if (use === 'housing') backYardFrac = clamp(1 - cover, 0.35, 0.55)
  if (use === 'industry') backYardFrac = clamp(1 - cover, 0.25, 0.45) // loading yard
  if (use === 'commerce') backYardFrac = clamp(1 - cover, 0.08, 0.25)
  if (use === 'civic') backYardFrac = clamp(0.2 + 0.15 * strength, 0.18, 0.4) // courtyard/setback

  const layoutKey = [
    use,
    kind ?? '-',
    cover.toFixed(2),
    sideGap.toFixed(2),
    secondary ? '1' : '0',
    backYardFrac.toFixed(2),
    plot.corner ? 'c' : 'm',
    // Bucket keeps retries unique without floating noise.
    Math.round(nudge * 20).toString(),
  ].join('|')

  return { cover, sideGap, secondary, layoutKey, backYardFrac }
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

/** Small shed / garage / back extension behind the main shell. */
export function makeSecondary(
  main: BuildingInstance,
  use: LandUse,
  seed: number,
): BuildingInstance {
  const u = hash2(main.plotId * 41, seed + 77, seed * 3)
  const w = clamp(main.width * (0.28 + 0.2 * u), 1.6, 4.2)
  const d = clamp(main.depth * (0.18 + 0.12 * u), 1.4, 3.2)
  // Behind main: +local Z into lot past the back face.
  const back = main.depth * 0.5 + d * 0.55 + 0.35
  const side = placeJitter(seed, 0, main.plotId, 612, main.width * 0.22)
  const p = localToWorld(main.x, main.z, main.yaw, side, back)
  return {
    ...main,
    x: p.x,
    z: p.z,
    width: w,
    depth: d,
    stories: 1,
    part: 'accent',
    foundations: [],
    landUseRule: `${main.landUseRule ?? use}·shed`,
    // Never inherit shell kit tags — detail layers would draw FE/tanks at shed height.
    housingKind: undefined,
    commerceKind: undefined,
    industryKind: undefined,
  }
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

/** Adjacent same-use plot pairs that still share a layout key (should be empty). */
export function findIdenticalAdjacentLayouts(
  plots: MorphPlot[],
  landById: ReadonlyMap<number, PlotLandUse>,
  layoutByPlot: ReadonlyMap<number, string>,
): { a: number; b: number; use: LandUse; key: string }[] {
  const byBlock = new Map<number, MorphPlot[]>()
  for (const p of plots) {
    let list = byBlock.get(p.blockId)
    if (!list) {
      list = []
      byBlock.set(p.blockId, list)
    }
    list.push(p)
  }
  const out: { a: number; b: number; use: LandUse; key: string }[] = []
  for (const [, list] of byBlock) {
    for (let i = 0; i < list.length; i++) {
      const A = list[i]!
      const luA = landById.get(A.id)
      if (!luA || isGroundOnly(luA.use)) continue
      const keyA = layoutByPlot.get(A.id)
      if (!keyA) continue
      for (let j = i + 1; j < list.length; j++) {
        const B = list[j]!
        const luB = landById.get(B.id)
        if (!luB || luB.use !== luA.use || isGroundOnly(luB.use)) continue
        if (!ringsTouch(A.ring, B.ring)) continue
        const keyB = layoutByPlot.get(B.id)
        if (keyB && keyB === keyA) {
          out.push({ a: A.id, b: B.id, use: luA.use, key: keyA })
        }
      }
    }
  }
  return out
}

/**
 * Assign placement plans per plot: vary along the block, avoid identical neighbors.
 */
export function assignPlacementPlans(
  plots: MorphPlot[],
  landById: ReadonlyMap<number, PlotLandUse>,
  kindById: ReadonlyMap<number, string>,
  halfExtent: number,
  seed: number,
  strength: number,
): Map<number, PlacementPlan> {
  const plans = new Map<number, PlacementPlan>()
  if (strength < 1e-6) return plans

  const byBlock = new Map<number, MorphPlot[]>()
  for (const p of plots) {
    let list = byBlock.get(p.blockId)
    if (!list) {
      list = []
      byBlock.set(p.blockId, list)
    }
    list.push(p)
  }

  for (const [, list] of byBlock) {
    // Order along block by centroid projection for position-along-block variation.
    const ordered = [...list].sort((a, b) => {
      const ca = a.ring[0] ?? { x: 0, z: 0 }
      const cb = b.ring[0] ?? { x: 0, z: 0 }
      return ca.x - cb.x || ca.z - cb.z || a.id - b.id
    })

    for (let i = 0; i < ordered.length; i++) {
      const p = ordered[i]!
      const lu = landById.get(p.id)
      if (!lu || isGroundOnly(lu.use)) continue

      // Share walls if a same-use neighbor exists (walk-up / tenement / commerce).
      let shareWalls = false
      for (const o of ordered) {
        if (o.id === p.id) continue
        const ou = landById.get(o.id)
        if (!ou || isGroundOnly(ou.use)) continue
        if (ou.use === lu.use && ringsTouch(p.ring, o.ring)) {
          shareWalls = true
          break
        }
      }

      // Distance to nearest corner plot in block → nudge.
      let cornerDist = 99
      for (const o of ordered) {
        if (!o.corner) continue
        const d = Math.abs(ordered.indexOf(o) - i)
        if (d < cornerDist) cornerDist = d
      }
      const along = i / Math.max(1, ordered.length - 1)
      let nudge =
        placeJitter(seed, p.blockId, p.id, 700, 0.5) * 0.15 +
        (along - 0.5) * 0.12 +
        (p.corner ? 0.1 : -0.04 * Math.min(3, cornerDist))

      let plan = planPlacement(
        lu.use,
        kindById.get(p.id),
        p,
        halfExtent,
        seed,
        strength,
        shareWalls,
        nudge,
      )

      // If an earlier adjacent same-use neighbor has the same key, re-nudge.
      for (let k = 0; k < 8; k++) {
        let clash = false
        for (const o of ordered) {
          if (o.id === p.id) continue
          const ou = landById.get(o.id)
          if (!ou || isGroundOnly(ou.use) || ou.use !== lu.use) continue
          if (!ringsTouch(p.ring, o.ring)) continue
          const prev = plans.get(o.id)
          if (prev && prev.layoutKey === plan.layoutKey) {
            clash = true
            break
          }
        }
        if (!clash) break
        nudge += 0.18 + k * 0.09
        plan = planPlacement(
          lu.use,
          kindById.get(p.id),
          p,
          halfExtent,
          seed,
          strength,
          shareWalls,
          nudge,
        )
      }
      plans.set(p.id, plan)
    }
  }

  // Final pass: break any remaining identical adjacent same-use pairs.
  for (let pass = 0; pass < 4; pass++) {
    const layoutByPlot = new Map<number, string>()
    for (const [id, plan] of plans) layoutByPlot.set(id, plan.layoutKey)
    const clashes = findIdenticalAdjacentLayouts(plots, landById, layoutByPlot)
    if (clashes.length === 0) break
    for (const clash of clashes) {
      const victimId = Math.max(clash.a, clash.b)
      const p = plots.find((x) => x.id === victimId)
      if (!p) continue
      const lu = landById.get(p.id)
      if (!lu) continue
      let shareWalls = false
      for (const o of plots) {
        if (o.id === p.id || o.blockId !== p.blockId) continue
        const ou = landById.get(o.id)
        if (!ou || isGroundOnly(ou.use)) continue
        if (ou.use === lu.use && ringsTouch(p.ring, o.ring)) {
          shareWalls = true
          break
        }
      }
      const plan = planPlacement(
        lu.use,
        kindById.get(p.id),
        p,
        halfExtent,
        seed,
        strength,
        shareWalls,
        0.35 + pass * 0.22 + (victimId % 7) * 0.05,
      )
      plans.set(p.id, plan)
    }
  }

  return plans
}
