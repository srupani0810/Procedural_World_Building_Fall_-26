/**
 * Persist Plot cutter choice (Old / New).
 * Default New. One-time migrate any saved "old" from before New became default.
 * No Math.random.
 */

export type PlotCutter = 'old' | 'new'

export const DECAY_PLOT_CUTTER_KEY = 'decay.plotCutter'
/** Set once after forcing saved preference to New when New became the default. */
export const DECAY_PLOT_CUTTER_MIGRATE_KEY = 'decay.plotCutter.migratedDefaultNew'

export function readPlotCutter(): PlotCutter {
  try {
    if (window.localStorage.getItem(DECAY_PLOT_CUTTER_MIGRATE_KEY) !== '1') {
      window.localStorage.setItem(DECAY_PLOT_CUTTER_KEY, 'new')
      window.localStorage.setItem(DECAY_PLOT_CUTTER_MIGRATE_KEY, '1')
      return 'new'
    }
    const v = window.localStorage.getItem(DECAY_PLOT_CUTTER_KEY)
    if (v === 'new' || v === 'old') return v
  } catch {
    /* private mode */
  }
  return 'new'
}

export function writePlotCutter(cutter: PlotCutter): void {
  try {
    window.localStorage.setItem(DECAY_PLOT_CUTTER_KEY, cutter)
    // Choosing Old after migration is intentional — do not re-migrate.
    window.localStorage.setItem(DECAY_PLOT_CUTTER_MIGRATE_KEY, '1')
  } catch {
    /* ignore */
  }
}
