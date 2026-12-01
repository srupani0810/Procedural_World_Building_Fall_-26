/**
 * Dev-only LOD still-frame tracer — enable with ?lodtrace=1.
 * Logs tier/visibility chatter when camera + timeline are unchanged.
 */

import type { LodBand } from './detailLod.ts'

export type LodTraceSample = {
  meshId: string
  cell: number
  tier: LodBand
  px: number
  nearPx: number
  midPx: number
}

let enabled: boolean | null = null

export function lodTraceEnabled(): boolean {
  if (enabled !== null) return enabled
  try {
    enabled = new URLSearchParams(window.location.search).get('lodtrace') === '1'
  } catch {
    enabled = false
  }
  return enabled
}

type FrameSnap = {
  tiers: Map<string, LodBand>
  counts: Map<string, { near: number; mid: number; far: number }>
}

let prev: FrameSnap | null = null
let stillFrames = 0

export function lodTraceBeginFrame(cameraStill: boolean): void {
  if (!lodTraceEnabled()) return
  if (!cameraStill) {
    stillFrames = 0
    prev = null
  } else {
    stillFrames += 1
  }
}

export function lodTraceMeshCounts(
  meshId: string,
  counts: { near: number; mid: number; far: number },
  cameraStill: boolean,
): void {
  if (!lodTraceEnabled() || !cameraStill || !prev) return
  const p = prev.counts.get(meshId)
  if (
    p &&
    (p.near !== counts.near || p.mid !== counts.mid || p.far !== counts.far)
  ) {
    console.warn(
      `[lodtrace] STILL-FRAME COUNT CHANGE ${meshId}: was ${p.near}/${p.mid}/${p.far} → ${counts.near}/${counts.mid}/${counts.far}`,
    )
  }
}

export function lodTraceEndFrame(
  cameraStill: boolean,
  samples: LodTraceSample[],
  doubleDrawn: number[],
  dropped: number[],
  countsByMesh: Map<string, { near: number; mid: number; far: number }>,
): void {
  if (!lodTraceEnabled()) return
  if (!cameraStill) {
    prev = {
      tiers: new Map(samples.map((s) => [`${s.meshId}:${s.cell}`, s.tier])),
      counts: new Map(countsByMesh),
    }
    return
  }

  let changes = 0
  const details: string[] = []
  if (prev) {
    for (const s of samples) {
      const key = `${s.meshId}:${s.cell}`
      const was = prev.tiers.get(key)
      if (was !== undefined && was !== s.tier) {
        changes += 1
        details.push(
          `cell ${s.cell} ${was}→${s.tier} px=${s.px.toFixed(2)} thr near=${s.nearPx} mid=${s.midPx}`,
        )
      }
    }
  }

  if (changes > 0) {
    console.warn(
      `[lodtrace] STILL-FRAME TIER CHANGES: ${changes} (stillFrames=${stillFrames})`,
      details.slice(0, 12),
    )
  }
  if (doubleDrawn.length > 0) {
    console.warn(`[lodtrace] DOUBLE-DRAW cells:`, doubleDrawn.slice(0, 16))
  }
  if (dropped.length > 0) {
    console.warn(`[lodtrace] DROPPED cells:`, dropped.slice(0, 16))
  }

  prev = {
    tiers: new Map(samples.map((s) => [`${s.meshId}:${s.cell}`, s.tier])),
    counts: new Map(countsByMesh),
  }
}
