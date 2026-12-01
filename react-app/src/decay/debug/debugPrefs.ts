/**
 * DECAY Debug mode preference — localStorage only.
 * When disabled, no debug collectors / overlays / panels should mount.
 * No Math.random.
 *
 * Key is versioned (v2) so earlier testing “on” values do not revive Debug
 * on fresh loads; every browser starts off until the user toggles in-app.
 */

export const DECAY_DEBUG_STORAGE_KEY = 'decay-debug-v2'

/** Read persisted Debug on/off. Missing / invalid → false (off by default). */
export function readDebugEnabled(): boolean {
  try {
    return window.localStorage.getItem(DECAY_DEBUG_STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function writeDebugEnabled(on: boolean): void {
  try {
    window.localStorage.setItem(DECAY_DEBUG_STORAGE_KEY, on ? '1' : '0')
  } catch {
    // Quota / private mode — ignore; in-memory toggle still works this session.
  }
}
