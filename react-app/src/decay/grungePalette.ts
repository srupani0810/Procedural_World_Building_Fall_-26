/**
 * Grungy end-state palette (PART A) — dark, discrete tones for high wear.
 * Toggleable vs current ramps. Deterministic; no Math.random.
 */

export const GRUNGE = {
  /** Abandoned */
  brickAbd: '#7A4A3E',
  plasterAbd: '#9A8E7B',
  rustAbd: '#8E4B27',
  sootAbd: '#3A2F2B',
  /** Reclaimed / end */
  wallBase: '#4A332E',
  dirtyPlaster: '#6B645A',
  concrete: '#55524D',
  sootBlack: '#1F1B1A',
  dampStain: '#2B2623',
  rustUmber: '#7A3F22',
  rustBright: '#A5522A',
  mildew: '#2F3A2C',
  mossMuted: '#55633F',
  slateRoof: '#2A2F33',
  flatRoof: '#3A3633',
  glass: '#141719',
  salt: '#B8B3A4',
  lavShadow: '#4B4258',
  /** Typology end mapping */
  commerce: '#4A5560',
  housing: '#5C2E28',
  industry: '#5A3428',
  civic: '#2A2624',
  /** Global grade */
  ground: '#4A4C3F',
  road: '#2A3236',
  haze: '#8A7F6A',
} as const

const STORAGE_KEY = 'decay-end-palette-grungy'

type Listener = () => void
const listeners = new Set<Listener>()

function readStored(): boolean {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    if (v === '0' || v === 'false') return false
    if (v === '1' || v === 'true') return true
  } catch {
    /* ignore */
  }
  // Default on — end state reads grungy unless Lab toggles current.
  return true
}

let grungy = readStored()

export function getEndPaletteGrungy(): boolean {
  return grungy
}

export function setEndPaletteGrungy(next: boolean): void {
  if (grungy === next) return
  grungy = next
  try {
    localStorage.setItem(STORAGE_KEY, next ? '1' : '0')
  } catch {
    /* ignore */
  }
  for (const l of listeners) l()
}

export function subscribeEndPaletteGrungy(fn: Listener): () => void {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}
