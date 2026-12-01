/**
 * DECAY Phase 1 timeline — staggered absence clock (no Math.random).
 * Wear 0–3 = stage index + in-stage progress. Industry + outer first.
 */

import type { BuildingInstance } from './buildings.ts'

export const INTRO_DURATION = 48
export const INTRO_PLAY_SPEED = 2.75

export type LotStage = 'new' | 'settled' | 'abandoned' | 'reclaimed'

export type AbsenceClockParams = {
  /** Multiplier on age once vacating has started. */
  decaySpeed: number
  /** Age when a building leaves New. */
  settledAt: number
  /** Age when a building leaves Settled. */
  abandonedAt: number
  /** Age when a building leaves Abandoned. */
  reclaimedAt: number
}

export const defaultAbsenceClock: AbsenceClockParams = {
  decaySpeed: 1,
  settledAt: 8,
  abandonedAt: 20,
  reclaimedAt: 40,
}

export type StageThresholds = {
  settled: number
  abandoned: number
  reclaimed: number
}

export type BuildingVacateProfile = {
  plotId: number
  /** Intro-clock delay before vacating starts. */
  delay: number
  rate: number
  /** Readable onset ingredients for the process log. */
  rule: string
  rim: number
  steep: number
  small: number
  industry: number
  noise: number
}

export type StageCounts = Record<LotStage, number>

export const emptyStageCounts: StageCounts = {
  new: 0,
  settled: 0,
  abandoned: 0,
  reclaimed: 0,
}

/** Deterministic 0–1 from plot id (no Math.random). */
export function vacateNoise01(plotId: number, salt = 19): number {
  let h = (plotId * 747796405 + salt * 2891336453) >>> 0
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  h = Math.imul(h ^ (h >>> 13), 3266489917)
  h ^= h >>> 16
  return (h >>> 0) / 4294967295
}

export function stageMarks(clock: AbsenceClockParams): StageThresholds {
  const settled = Math.max(0.5, clock.settledAt)
  const abandoned = Math.max(settled + 0.5, clock.abandonedAt)
  const reclaimed = Math.max(abandoned + 0.5, clock.reclaimedAt)
  return { settled, abandoned, reclaimed }
}

export function stageFromAge(age: number, marks: StageThresholds): LotStage {
  if (age < marks.settled) return 'new'
  if (age < marks.abandoned) return 'settled'
  if (age < marks.reclaimed) return 'abandoned'
  return 'reclaimed'
}

export function stageIndex(stage: LotStage): number {
  if (stage === 'new') return 0
  if (stage === 'settled') return 1
  if (stage === 'abandoned') return 2
  return 3
}

export function ageAtIntroTime(
  timelineT: number,
  profile: BuildingVacateProfile,
  decaySpeed: number,
): number {
  const t = Math.max(0, Math.min(INTRO_DURATION, timelineT))
  const speed = Math.max(0.05, decaySpeed)
  return Math.max(0, (t - profile.delay) * profile.rate * speed)
}

/**
 * Continuous wear 0–3: stage index + progress within the current stage band.
 * new 0→1 · settled 1→2 · abandoned 2→3 · reclaimed 3.
 */
export function wearFromAge(age: number, marks: StageThresholds): number {
  if (age <= 0) return 0
  if (age < marks.settled) {
    return (age / Math.max(0.05, marks.settled)) * 1
  }
  if (age < marks.abandoned) {
    const span = Math.max(0.05, marks.abandoned - marks.settled)
    return 1 + (age - marks.settled) / span
  }
  if (age < marks.reclaimed) {
    const span = Math.max(0.05, marks.reclaimed - marks.abandoned)
    return 2 + (age - marks.abandoned) / span
  }
  return 3
}

/**
 * Onset: industry leads by ~6–8s, commerce next, housing last / mildest.
 * Rim / steep / small still stagger neighbors; no catastrophe wipe.
 */
export function buildVacateProfiles(
  buildings: BuildingInstance[],
  halfExtent: number,
): BuildingVacateProfile[] {
  if (buildings.length === 0) return []

  let maxArea = 1
  let maxSlope = 0.01
  for (const b of buildings) {
    if (b.area > maxArea) maxArea = b.area
    if (b.slope > maxSlope) maxSlope = b.slope
  }

  type Ranked = {
    b: BuildingInstance
    rim: number
    steep: number
    small: number
    industry: number
    commerce: number
    housing: number
    noise: number
    score: number
    /** Extra intro delay so use-class leads read on the 48s clock. */
    useLag: number
  }
  const ranked: Ranked[] = buildings.map((b) => {
    const rim = Math.min(1, Math.hypot(b.x, b.z) / Math.max(1, halfExtent))
    const steep = Math.min(1, b.slope / maxSlope)
    const small = 1 - Math.min(1, b.area / maxArea)
    const industry =
      b.landUse === 'industry' || b.landUse === 'yard' ? 1 : 0
    const commerce = b.landUse === 'commerce' || b.landUse === 'civic' ? 1 : 0
    const housing = b.landUse === 'housing' ? 1 : 0
    const noise = vacateNoise01(b.plotId, 23)
    // Industry first; commerce mid; housing last. Rim before core.
    const score =
      industry * 0.48 +
      commerce * 0.18 +
      rim * 0.22 +
      steep * 0.08 +
      small * 0.04 +
      noise * 0.05 -
      housing * 0.12
    // ~7s industry lead over commerce; housing another ~5s behind.
    const useLag = industry >= 0.5 ? 0 : commerce >= 0.5 ? 7 : housing >= 0.5 ? 12 : 5
    return { b, rim, steep, small, industry, commerce, housing, noise, score, useLag }
  })

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return a.b.plotId - b.b.plotId
  })

  const n = ranked.length
  const out: BuildingVacateProfile[] = []
  for (let i = 0; i < n; i++) {
    const r = ranked[i]!
    const rankT = n <= 1 ? 0 : i / (n - 1)
    // Housing / core linger so industry empties while dwellings still look held.
    const stayNew =
      (1 - r.industry) * (0.25 + 0.55 * r.housing + 0.2 * (1 - r.rim)) * (0.35 + 0.65 * r.noise)
    const delay =
      rankT * INTRO_DURATION * 0.42 +
      r.useLag +
      stayNew * INTRO_DURATION * 0.18
    const baseRate =
      0.55 +
      (1 - rankT) * 0.45 +
      r.industry * 0.35 +
      r.commerce * 0.08 -
      r.housing * 0.18
    // NEIGHBOR_CONTAGION proxy: rim + industry age up to ~20% faster.
    const contagion = 1 + Math.min(0.2, r.rim * 0.12 + r.industry * 0.08)
    const rate = baseRate * contagion
    const parts: string[] = []
    if (r.industry >= 0.5) parts.push('industry')
    else if (r.commerce >= 0.5) parts.push('commerce')
    else if (r.housing >= 0.5) parts.push('housing')
    if (r.rim >= 0.45) parts.push('rim')
    else if (r.rim <= 0.2) parts.push('core')
    if (r.steep >= 0.45) parts.push('steep')
    if (r.small >= 0.45) parts.push('small-plot')
    if (stayNew > 0.35) parts.push('lingering')
    if (contagion > 1.08) parts.push('contagion')
    if (parts.length === 0) parts.push('mid-field')
    out.push({
      plotId: r.b.plotId,
      delay: Math.min(INTRO_DURATION * 0.9, delay),
      rate: Math.max(0.35, rate),
      rule: parts.join('+'),
      rim: r.rim,
      steep: r.steep,
      small: r.small,
      industry: r.industry,
      noise: r.noise,
    })
  }
  return out
}

export function profileMap(
  profiles: BuildingVacateProfile[],
): Map<number, BuildingVacateProfile> {
  const m = new Map<number, BuildingVacateProfile>()
  for (const p of profiles) m.set(p.plotId, p)
  return m
}

export function stageAtTime(
  plotId: number,
  timelineT: number,
  profiles: Map<number, BuildingVacateProfile>,
  clock: AbsenceClockParams,
): { stage: LotStage; age: number; wear: number; rule: string } {
  const marks = stageMarks(clock)
  const p = profiles.get(plotId)
  if (!p) return { stage: 'new', age: 0, wear: 0, rule: 'none' }
  const age = ageAtIntroTime(timelineT, p, clock.decaySpeed)
  const stage = stageFromAge(age, marks)
  const wear = wearFromAge(age, marks)
  return { stage, age, wear, rule: p.rule }
}

/** Rule-picked reclaimed reoccupation (warm windows / patches). */
export function isReclaimedOccupied(plotId: number, wear: number): boolean {
  if (wear < 2.85) return false
  return vacateNoise01(plotId, 71) < 0.18
}

export function countStages(
  buildings: BuildingInstance[],
  timelineT: number,
  profiles: Map<number, BuildingVacateProfile>,
  clock: AbsenceClockParams,
): StageCounts {
  const counts = { ...emptyStageCounts }
  for (const b of buildings) {
    const { stage } = stageAtTime(b.plotId, timelineT, profiles, clock)
    counts[stage]++
  }
  return counts
}

export type WearStats = {
  mean: number
  min: number
  max: number
  boarded: number
  roofGone: number
  reoccupied: number
}

export function wearStatsFor(
  buildings: BuildingInstance[],
  timelineT: number,
  profiles: Map<number, BuildingVacateProfile>,
  clock: AbsenceClockParams,
): WearStats {
  let sum = 0
  let min = 3
  let max = 0
  let boarded = 0
  let roofGone = 0
  let reoccupied = 0
  let n = 0
  for (const b of buildings) {
    if (b.part === 'accent' || b.part === 'unit') continue
    const { wear } = stageAtTime(b.plotId, timelineT, profiles, clock)
    sum += wear
    if (wear < min) min = wear
    if (wear > max) max = wear
    if (wear >= 2.5) boarded += 1
    if (wear >= 3) roofGone += 1
    if (isReclaimedOccupied(b.plotId, wear)) reoccupied += 1
    n += 1
  }
  return {
    mean: n > 0 ? sum / n : 0,
    min: n > 0 ? min : 0,
    max: n > 0 ? max : 0,
    boarded,
    roofGone,
    reoccupied,
  }
}

/** Sample stage counts across the intro for the dock chart. */
export function sampleStageSeries(
  buildings: BuildingInstance[],
  profiles: Map<number, BuildingVacateProfile>,
  clock: AbsenceClockParams,
  samples = 49,
): { t: number; counts: StageCounts }[] {
  const out: { t: number; counts: StageCounts }[] = []
  const n = Math.max(2, samples)
  for (let i = 0; i < n; i++) {
    const t = (i / (n - 1)) * INTRO_DURATION
    out.push({ t, counts: countStages(buildings, t, profiles, clock) })
  }
  return out
}

export function formatStageLog(
  plotId: number,
  from: LotStage,
  to: LotStage,
  rule: string,
  t: number,
): string {
  return `[stage] p${plotId} ${from}→${to} · t=${t.toFixed(1)}s · rule ${rule}`
}

/** Furthest stage that has begun — the leading frontier, not the majority. */
export function frontierStageLabel(counts: StageCounts): LotStage {
  if (counts.reclaimed > 0) return 'reclaimed'
  if (counts.abandoned > 0) return 'abandoned'
  if (counts.settled > 0) return 'settled'
  return 'new'
}

export function stageLabelTitle(stage: LotStage): string {
  if (stage === 'new') return 'New'
  if (stage === 'settled') return 'Settled'
  if (stage === 'abandoned') return 'Abandoned'
  return 'Reclaimed'
}

export function formatStageCountsLine(counts: StageCounts): string {
  return `N ${counts.new} · S ${counts.settled} · A ${counts.abandoned} · R ${counts.reclaimed}`
}
