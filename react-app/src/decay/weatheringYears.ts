/**
 * Absence clock ↔ calendar years for material weathering.
 * 48s intro maps continuously to ~0–60 years. Deterministic; no Math.random.
 */

import { INTRO_DURATION } from './timeline.ts'

/** Years of neglect represented by a full 48s Phase-1 scrub. */
export const WEATHERING_YEARS_MAX = 60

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
  // Ease-in so early years are subtle; mid–late accelerate (enclosure failure).
  const t = y / WEATHERING_YEARS_MAX
  return t * t * (3 - 2 * t)
}
