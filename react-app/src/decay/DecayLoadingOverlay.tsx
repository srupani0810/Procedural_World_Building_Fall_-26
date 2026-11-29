/**
 * Full-screen "Building the city…" gate for cold Enter / Watch.
 * UI only — paints before heavy work; fades after the first field frame.
 */

import { useEffect, useState } from 'react'
import {
  getCityPrebuildProgress,
  subscribeCityPrebuild,
} from './cityPrebuild.ts'

type DecayLoadingOverlayProps = {
  visible: boolean
  /** When true, begin fade-out (first field frame arrived). */
  fading: boolean
  onFadedOut?: () => void
}

export function DecayLoadingOverlay({
  visible,
  fading,
  onFadedOut,
}: DecayLoadingOverlayProps) {
  const [progress, setProgress] = useState(() => getCityPrebuildProgress().progress)
  const [label, setLabel] = useState(() => getCityPrebuildProgress().label)
  const [gone, setGone] = useState(!visible)

  useEffect(() => {
    return subscribeCityPrebuild((p) => {
      setProgress(p.progress)
      setLabel(p.label)
    })
  }, [])

  useEffect(() => {
    if (visible) setGone(false)
  }, [visible])

  if (gone && !visible) return null

  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100)

  return (
    <div
      className={`decay-loading${fading ? ' is-fading' : ''}${visible ? '' : ' is-hidden'}`}
      role="status"
      aria-live="polite"
      aria-busy={visible && !fading}
      onTransitionEnd={(e) => {
        if (e.propertyName !== 'opacity') return
        if (fading || !visible) {
          setGone(true)
          onFadedOut?.()
        }
      }}
    >
      <p className="decay-loading-title">Building the city…</p>
      <p className="decay-loading-label">{label}</p>
      <div className="decay-loading-bar" aria-hidden>
        <div className="decay-loading-bar-fill" style={{ width: `${pct}%` }} />
      </div>
      <p className="decay-loading-pct">{pct}%</p>
    </div>
  )
}
