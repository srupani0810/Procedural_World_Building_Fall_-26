/**
 * Absence age ↔ calendar years + per-mechanism onset curves (MATERIALS V3).
 * 48s intro ≈ 0–60 years for the earliest-vacated lots. Deterministic; no Math.random.
 */

import { INTRO_DURATION } from './timeline.ts'

/** Years of neglect represented by a full 48s Phase-1 scrub. */
export const WEATHERING_YEARS_MAX = 60

/**
 * Named onset years for each weathering mechanism (absence age A).
 * Layers appear in research order — soot before damp before rust before biology.
 */
export const WEATHER_ONSET = {
  soot: 0,
  damp: 2,
  rust: 3,
  hairlineCracks: 5,
  efflorescence: 6,
  paintFail: 8,
  streaking: 8,
  biofilmMoss: 8,
  glazingBreak: 10,
  mortarLoss: 12,
  spalling: 14,
  roofSag: 15,
  ivy: 15,
  saplings: 20,
  parapetLoss: 25,
  roofDip: 30,
} as const

export type WeatherMechanism = keyof typeof WEATHER_ONSET

/** Soft ramp length (years) after onset before the mechanism is at full strength. */
export const WEATHER_RAMP: Record<WeatherMechanism, number> = {
  soot: 6,
  damp: 8,
  rust: 10,
  hairlineCracks: 10,
  efflorescence: 8,
  paintFail: 12,
  streaking: 10,
  biofilmMoss: 12,
  glazingBreak: 12,
  mortarLoss: 12,
  spalling: 14,
  roofSag: 15,
  ivy: 20,
  saplings: 20,
  parapetLoss: 15,
  roofDip: 20,
}

/** Map timeline seconds (0–48) → years (0–60). */
export function yearsFromTimelineT(t: number): number {
  const clamped = Math.max(0, Math.min(INTRO_DURATION, t))
  return (clamped / INTRO_DURATION) * WEATHERING_YEARS_MAX
}

/** Map years (0–60) → timeline seconds (0–48). */
export function timelineTFromYears(years: number): number {
  const y = Math.max(0, Math.min(WEATHERING_YEARS_MAX, years))
  return (y / WEATHERING_YEARS_MAX) * INTRO_DURATION
}

/**
 * Continuous years of vacancy from age (seconds on the absence clock).
 * age grows with (t − delay) × rate; scale so age ≈ INTRO_DURATION ↔ 60 years.
 */
export function yearsFromAge(age: number): number {
  return Math.max(0, age) * (WEATHERING_YEARS_MAX / INTRO_DURATION)
}

/**
 * Map continuous wear 0–3 → years 0–60 (lab scrub / strip).
 * Linear so Years slider and stage buttons stay aligned.
 */
export function yearsFromWear(wear: number): number {
  return Math.max(0, Math.min(3, wear)) * (WEATHERING_YEARS_MAX / 3)
}

export function wearFromYears(years: number): number {
  return Math.max(0, Math.min(WEATHERING_YEARS_MAX, years)) * (3 / WEATHERING_YEARS_MAX)
}

/** Weathering amount 0–1 from years (smooth accrual, not stepped stages). */
export function weatheringAmountFromYears(years: number): number {
  const y = Math.max(0, Math.min(WEATHERING_YEARS_MAX, years))
  const t = y / WEATHERING_YEARS_MAX
  return t * t * (3 - 2 * t)
}

/**
 * Smooth 0–1 strength for one mechanism at absence age A (years).
 * onset + ramp; never Math.random.
 */
export function mechanismAmt(years: number, mechanism: WeatherMechanism): number {
  const onset = WEATHER_ONSET[mechanism]
  const ramp = Math.max(0.5, WEATHER_RAMP[mechanism])
  const y = Math.max(0, years)
  if (y <= onset) return 0
  const t = Math.min(1, (y - onset) / ramp)
  return t * t * (3 - 2 * t)
}

/** Bundle of mid-readable P1 strengths for lab tooltips / traces. */
export function materialBeatAmts(years: number): Record<string, number> {
  return {
    soot: mechanismAmt(years, 'soot'),
    damp: mechanismAmt(years, 'damp'),
    rust: mechanismAmt(years, 'rust'),
    streaking: mechanismAmt(years, 'streaking'),
    glazingBreak: mechanismAmt(years, 'glazingBreak'),
    biofilmMoss: mechanismAmt(years, 'biofilmMoss'),
    ivy: mechanismAmt(years, 'ivy'),
    saplings: mechanismAmt(years, 'saplings'),
    roofSag: mechanismAmt(years, 'roofSag'),
    roofDip: mechanismAmt(years, 'roofDip'),
  }
}
