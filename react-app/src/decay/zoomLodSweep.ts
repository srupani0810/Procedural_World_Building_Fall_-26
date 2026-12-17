/**
 * Dev test: 5 zoom levels → zoomT / band / detail must be monotonic & uniform.
 * Exposed as window.__decayZoomLodSweep() when Illustration is live.
 */

import {
  lodBandFromZoomT,
  weatherDetailFromZoomT,
  ZOOM_T_IN,
  ZOOM_T_OUT,
  type LodBand,
} from './detailLod.ts'

export type ZoomLodSample = {
  zoom: number
  zoomT: number
  band: LodBand
  detail: number
}

/** Pure sweep (no DOM) — assert monotonic zoomT/detail and rising band rank. */
export function sweepZoomLodLevels(
  zooms: number[] = [0.4, 0.7, 1.25, 2.2, 3.8],
): { samples: ZoomLodSample[]; ok: boolean; errors: string[] } {
  const samples: ZoomLodSample[] = []
  const errors: string[] = []
  let prev: LodBand | null = null
  const rank = (b: LodBand) => (b === 'far' ? 0 : b === 'mid' ? 1 : 2)
  for (const zoom of zooms) {
    const z = Math.max(1e-4, zoom)
    const zoomT = Math.min(
      1,
      Math.max(
        0,
        (Math.log(z) - Math.log(ZOOM_T_OUT)) /
          (Math.log(ZOOM_T_IN) - Math.log(ZOOM_T_OUT)),
      ),
    )
    const band = lodBandFromZoomT(zoomT, prev)
    prev = band
    const detail = weatherDetailFromZoomT(zoomT)
    samples.push({ zoom, zoomT, band, detail })
  }
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1]!
    const b = samples[i]!
    if (b.zoomT + 1e-6 < a.zoomT) {
      errors.push(`zoomT not monotonic at i=${i}: ${a.zoomT} → ${b.zoomT}`)
    }
    if (b.detail + 1e-6 < a.detail) {
      errors.push(`detail not monotonic at i=${i}: ${a.detail} → ${b.detail}`)
    }
    if (rank(b.band) < rank(a.band)) {
      errors.push(`band demoted while zooming in at i=${i}: ${a.band} → ${b.band}`)
    }
  }
  // Default city zoom (~1.25) should be mid or near.
  const def = samples.find((s) => Math.abs(s.zoom - 1.25) < 0.05)
  if (def && def.band === 'far') {
    errors.push(`default zoom ~1.25 landed in far (want mid/near), zoomT=${def.zoomT}`)
  }
  return { samples, ok: errors.length === 0, errors }
}

export function installZoomLodSweep(): void {
  try {
    ;(
      window as unknown as {
        __decayZoomLodSweep?: typeof sweepZoomLodLevels
      }
    ).__decayZoomLodSweep = sweepZoomLodLevels
  } catch {
    /* ssr */
  }
}
