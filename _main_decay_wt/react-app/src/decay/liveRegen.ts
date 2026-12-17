/**
 * Live city regeneration — debounce slider changes, chunked prebuild via
 * ensureCityPrebuild, cancel stale commits, keep the old city until ready.
 */

import {
  cityPrebuildCacheKey,
  ensureCityPrebuild,
  subscribeCityPrebuild,
  type CityPrebuildInput,
} from './cityPrebuild.ts'

export type RegenStats = {
  key: string
  ms: number
  worstFrameMs: number
  cancelled: boolean
}

type Listener = (s: {
  regenerating: boolean
  label: string
  last?: RegenStats
}) => void

let regenerating = false
let label = ''
let last: RegenStats | undefined
const listeners = new Set<Listener>()
let token = 0
let debounceTimer: number | null = null

function emit() {
  const snap = { regenerating, label, last }
  for (const l of listeners) {
    try {
      l(snap)
    } catch {
      /* ignore */
    }
  }
}

export function subscribeLiveRegen(listener: Listener): () => void {
  listeners.add(listener)
  listener({ regenerating, label, last })
  return () => listeners.delete(listener)
}

export function getLiveRegenState() {
  return { regenerating, label, last }
}

export function cancelLiveRegenDebounce() {
  if (debounceTimer != null) {
    window.clearTimeout(debounceTimer)
    debounceTimer = null
  }
}

/** Bump token so in-flight runs will not commit. */
export function invalidateLiveRegen() {
  token += 1
  regenerating = false
  label = ''
  emit()
}

export function scheduleLiveRegen(
  input: CityPrebuildInput,
  opts: { debounceMs?: number; onReady?: (input: CityPrebuildInput) => void } = {},
): void {
  const debounceMs = opts.debounceMs ?? 250
  cancelLiveRegenDebounce()
  debounceTimer = window.setTimeout(() => {
    debounceTimer = null
    void runLiveRegen(input, opts.onReady)
  }, debounceMs)
}

export function flushLiveRegen(
  input: CityPrebuildInput,
  onReady?: (input: CityPrebuildInput) => void,
): void {
  cancelLiveRegenDebounce()
  void runLiveRegen(input, onReady)
}

async function runLiveRegen(
  input: CityPrebuildInput,
  onReady?: (input: CityPrebuildInput) => void,
): Promise<boolean> {
  const my = ++token
  const key = cityPrebuildCacheKey(input)
  regenerating = true
  label = 'Regenerating…'
  emit()

  const t0 = performance.now()
  let worstFrameMs = 0
  let lastMark = t0
  const unsub = subscribeCityPrebuild((p) => {
    if (my !== token) return
    const now = performance.now()
    worstFrameMs = Math.max(worstFrameMs, now - lastMark)
    lastMark = now
    label = p.label || 'Regenerating…'
    emit()
  })

  try {
    await new Promise<void>((r) => requestAnimationFrame(() => r()))
    if (my !== token) {
      last = { key, ms: performance.now() - t0, worstFrameMs, cancelled: true }
      return false
    }
    await ensureCityPrebuild(input)
    const now = performance.now()
    worstFrameMs = Math.max(worstFrameMs, now - lastMark)
    if (my !== token) {
      last = { key, ms: now - t0, worstFrameMs, cancelled: true }
      return false
    }
    last = {
      key,
      ms: now - t0,
      worstFrameMs,
      cancelled: false,
    }
    regenerating = false
    label = ''
    emit()
    onReady?.(input)
    return true
  } catch (err) {
    console.warn('[live-regen] failed', err)
    if (my === token) {
      regenerating = false
      label = ''
      last = {
        key,
        ms: performance.now() - t0,
        worstFrameMs,
        cancelled: false,
      }
      emit()
    }
    return false
  } finally {
    unsub()
  }
}
