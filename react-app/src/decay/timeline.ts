/**
 * DECAY Phase 1 timeline — staggered absence clock (no Math.random).
 * Wear accrues continuously from t=0 (built age); stage follows vacate delay
 * with hard caps so the whole city ages by 48s. Industry + outer first.
 */

import type { BuildingInstance } from './buildings.ts'

export const INTRO_DURATION = 48
export const INTRO_PLAY_SPEED = 2.75

/**
 * Hard caps on the intro clock: LINGERING / MAINTENANCE_HISTORY may delay
 * a lot but never past these. Named so Lab / process log can cite them.
 */
export const STAGE_CAP_NEW = 20
/** Latest intro time a non-linger lot may still be settled (must abandon by then). */
export const STAGE_CAP_SETTLED = 38

export type LotStage = 'new' | 'settled' | 'abandoned' | 'reclaimed'

export type AbsenceClockParams = {
  /** Multiplier on vacate age once vacating has started. */
  decaySpeed: number
  /** Vacate-age when a building leaves New. */
  settledAt: number
  /** Vacate-age when a building leaves Settled. */
  abandonedAt: number
  /** Vacate-age when a building leaves Abandoned. */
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
  /** Intro-clock delay before vacating starts (stage clock only). */
  delay: number
  rate: number
  /** Readable onset ingredients for the process log. */
  rule: string
  rim: number
  steep: number
  small: number
  industry: number
  /** 1 = commerce/civic band; used for continuous wear pace. */
  commerce: number
  /** 1 = housing; used for continuous wear pace + linger. */
  housing: number
  noise: number
  /**
   * Core housing may stay settled past STAGE_CAP_SETTLED (target ~15% at 48s).
   * Industry / rim / commerce still abandon by the cap.
   */
  lingerSettled: boolean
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

/** Vacate-clock age (stage only). Delay + rate; not used for base weathering. */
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
 * Continuous wear 0–3 from built time (t=0), independent of vacate delay/stage.
 * At t=48 every lot lands at wear ≥ 1 (visibly aged); industry/outer end higher.
 */
export function wearFromBuiltTime(
  timelineT: number,
  profile: BuildingVacateProfile,
): number {
  const t = Math.max(0, Math.min(INTRO_DURATION, timelineT))
  const u = t / INTRO_DURATION
  // End wear at 48s: core housing ≈ 1.05–1.35; commerce ≈ 1.6–2.1; industry ≈ 2.4–3.
  const endWear =
    1.08 +
    profile.industry * 1.35 +
    profile.commerce * 0.45 +
    profile.rim * 0.4 +
    profile.steep * 0.12 +
    profile.noise * 0.18 -
    profile.housing * 0.12 -
    (profile.lingerSettled ? 0.08 : 0)
  const accel = 0.92 + 0.18 * Math.min(1.35, profile.rate)
  return Math.min(3, Math.max(0, u * endWear * accel))
}

/**
 * Stage-band wear from vacate age (legacy helper; stageAtTime uses built wear).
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
 * Max delay so age(capT) ≥ needAge: (capT − delay) × rate ≥ needAge.
 */
function maxDelayForAge(capT: number, needAge: number, rate: number): number {
  const r = Math.max(0.05, rate)
  return Math.max(0, capT - needAge / r)
}

/**
 * Onset: industry leads, commerce next, housing last / mildest.
 * Caps: every lot leaves new by STAGE_CAP_NEW; non-linger lots abandon by
 * STAGE_CAP_SETTLED. Target at 48s ≈ 0% new / 15% settled / 35% abandoned / 50% reclaimed.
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
    useLag: number
    lingerSettled: boolean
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
    const score =
      industry * 0.48 +
      commerce * 0.18 +
      rim * 0.22 +
      steep * 0.08 +
      small * 0.04 +
      noise * 0.05 -
      housing * 0.12
    // Industry first; commerce mid; housing last — smaller lags so caps can bite.
    const useLag = industry >= 0.5 ? 0 : commerce >= 0.5 ? 3.5 : housing >= 0.5 ? 6 : 2.5
    // Core housing linger: stay settled at 48s (~15% of city). Deterministic.
    const lingerSettled =
      housing >= 0.5 &&
      rim < 0.52 &&
      industry < 0.5 &&
      vacateNoise01(b.plotId, 91) < 0.48
    return {
      b,
      rim,
      steep,
      small,
      industry,
      commerce,
      housing,
      noise,
      score,
      useLag,
      lingerSettled,
    }
  })

  ranked.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return a.b.plotId - b.b.plotId
  })

  const n = ranked.length
  const marks = stageMarks(defaultAbsenceClock)
  const out: BuildingVacateProfile[] = []
  for (let i = 0; i < n; i++) {
    const r = ranked[i]!
    const rankT = n <= 1 ? 0 : i / (n - 1)
    const stayNew =
      (1 - r.industry) * (0.2 + 0.5 * r.housing + 0.15 * (1 - r.rim)) * (0.3 + 0.7 * r.noise)
    let delay =
      rankT * INTRO_DURATION * 0.22 +
      r.useLag +
      stayNew * INTRO_DURATION * 0.1
    const baseRate =
      0.7 +
      (1 - rankT) * 0.45 +
      r.industry * 0.4 +
      r.commerce * 0.12 -
      r.housing * 0.12 +
      (r.lingerSettled ? -0.22 : 0)
    // NEIGHBOR_CONTAGION proxy: rim + industry age up to ~20% faster.
    const contagion = 1 + Math.min(0.2, r.rim * 0.12 + r.industry * 0.08)
    const rate = Math.max(0.45, baseRate * contagion)

    // STAGE_CAP_NEW: leave new by 20s — age(20) ≥ settledAt.
    delay = Math.min(delay, maxDelayForAge(STAGE_CAP_NEW, marks.settled, rate))
    // Always leave new by STAGE_CAP_NEW.
    delay = Math.min(delay, maxDelayForAge(STAGE_CAP_NEW, marks.settled, rate))
    delay = Math.max(0, Math.min(STAGE_CAP_NEW - 0.25, delay))

    let finalRate = rate
    if (!r.lingerSettled) {
      // STAGE_CAP_SETTLED: abandon by 38s — age(38) ≥ abandonedAt.
      delay = Math.min(delay, maxDelayForAge(STAGE_CAP_SETTLED, marks.abandoned, finalRate))
      // Industry / outer reclaim first; commerce next; housing milder abandoned.
      if (r.industry >= 0.5 || r.rim >= 0.55) {
        delay = Math.min(delay, maxDelayForAge(INTRO_DURATION, marks.reclaimed, finalRate))
      } else if (r.commerce >= 0.5 || r.rim >= 0.38) {
        const need =
          marks.abandoned +
          (marks.reclaimed - marks.abandoned) * (0.25 + 0.4 * (1 - rankT))
        delay = Math.min(delay, maxDelayForAge(INTRO_DURATION, need, finalRate))
      } else if (r.housing >= 0.5) {
        // Non-linger housing: abandoned by 48, not all reclaimed.
        const need = marks.abandoned + (marks.reclaimed - marks.abandoned) * (0.1 + 0.25 * r.rim)
        delay = Math.min(delay, maxDelayForAge(INTRO_DURATION, need, finalRate))
      }
    } else {
      // Linger core: stay settled at 48 — age(48) < abandonedAt, left new by STAGE_CAP_NEW.
      delay = Math.min(STAGE_CAP_NEW - 0.5, Math.max(delay, 10 + r.noise * 6))
      const span = Math.max(10, INTRO_DURATION - delay)
      const targetAge = marks.settled + 5 + r.noise * 5 // ~13–18 → settled band
      finalRate = Math.min(targetAge / span, (marks.abandoned - 1.25) / span)
      finalRate = Math.max(0.28, finalRate)
    }

    const parts: string[] = []
    if (r.industry >= 0.5) parts.push('industry')
    else if (r.commerce >= 0.5) parts.push('commerce')
    else if (r.housing >= 0.5) parts.push('housing')
    if (r.rim >= 0.45) parts.push('rim')
    else if (r.rim <= 0.2) parts.push('core')
    if (r.steep >= 0.45) parts.push('steep')
    if (r.small >= 0.45) parts.push('small-plot')
    if (stayNew > 0.28 || r.lingerSettled) parts.push('lingering')
    if (r.lingerSettled) parts.push('MAINTENANCE_HISTORY')
    if (contagion > 1.08) parts.push('contagion')
    parts.push('STAGE_CAP_NEW')
    if (!r.lingerSettled) parts.push('STAGE_CAP_SETTLED')
    if (parts.length === 0) parts.push('mid-field')
    out.push({
      plotId: r.b.plotId,
      delay,
      rate: finalRate,
      rule: parts.join('+'),
      rim: r.rim,
      steep: r.steep,
      small: r.small,
      industry: r.industry,
      commerce: r.commerce,
      housing: r.housing,
      noise: r.noise,
      lingerSettled: r.lingerSettled,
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
  // Weathering input: continuous from t=0; stage is independent.
  const wear = wearFromBuiltTime(timelineT, p)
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
    const { wear, stage } = stageAtTime(b.plotId, timelineT, profiles, clock)
    sum += wear
    if (wear < min) min = wear
    if (wear > max) max = wear
    // Boarded / roof cues follow stage (big failures), not continuous wear alone.
    if (stage === 'abandoned' || stage === 'reclaimed') {
      if (wear >= 2.2) boarded += 1
    }
    if (stage === 'reclaimed') roofGone += 1
    if (stage === 'reclaimed' && isReclaimedOccupied(b.plotId, wear)) reoccupied += 1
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

/**
 * Assert every lot is "new" at t=0 and stage indices never decrease across
 * sample times. Caps may only shorten delay / raise rate (earlier on the
 * intro clock); stage is always stageFromAge(vacateAge) so it stays monotonic
 * in lot age. Returns mismatches for Lab / verify scripts.
 */
export function runStageMonotonicityTest(
  buildings: BuildingInstance[],
  halfExtent: number,
  clock: AbsenceClockParams = defaultAbsenceClock,
  sampleTimes: number[] = [0, 12, 24, 36, 48],
): {
  ok: boolean
  compared: number
  mismatches: string[]
  countsAt: Record<string, StageCounts>
} {
  const profiles = buildVacateProfiles(buildings, halfExtent)
  const map = profileMap(profiles)
  const mismatches: string[] = []
  let compared = 0
  const times = sampleTimes.slice().sort((a, b) => a - b)
  const countsAt: Record<string, StageCounts> = {}

  for (const t of times) {
    countsAt[String(t)] = countStages(buildings, t, map, clock)
  }

  for (const b of buildings) {
    if (b.part === 'accent' || b.part === 'unit') continue
    const p = map.get(b.plotId)
    if (!p) {
      mismatches.push(`p${b.plotId} missing vacate profile`)
      continue
    }
    if (p.delay < 0) {
      mismatches.push(`p${b.plotId} negative delay ${p.delay}`)
    }
    let prevIdx = -1
    for (const t of times) {
      const { stage, age } = stageAtTime(b.plotId, t, map, clock)
      compared += 1
      const idx = stageIndex(stage)
      if (t <= 0 && stage !== 'new') {
        mismatches.push(
          `p${b.plotId} at t=${t}: expected new, got ${stage} (age ${age.toFixed(3)} delay ${p.delay.toFixed(3)})`,
        )
      }
      if (prevIdx >= 0 && idx < prevIdx) {
        mismatches.push(
          `p${b.plotId} non-monotonic at t=${t}: idx ${prevIdx}→${idx} (${stage})`,
        )
      }
      prevIdx = idx
    }
  }

  return {
    ok: mismatches.length === 0,
    compared,
    mismatches: mismatches.slice(0, 40),
    countsAt,
  }
}
