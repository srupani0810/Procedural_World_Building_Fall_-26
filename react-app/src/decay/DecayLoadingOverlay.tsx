/**
 * Full-screen "Building the city…" gate for cold Enter / Watch.
 * UI only — HTML / CSS / inline SVG. Fades after the first field frame.
 */

import { useEffect, useMemo, useState } from 'react'
import {
  getCityPrebuildProgress,
  subscribeCityPrebuild,
} from './cityPrebuild.ts'
import './DecayLoadingOverlay.css'

type DecayLoadingOverlayProps = {
  visible: boolean
  /** When true, begin fade-out (first field frame arrived). */
  fading: boolean
  onFadedOut?: () => void
}

/** Progress thresholds (0–1) for skyline blocks left → right. */
const SKYLINE_THRESHOLDS = [
  0.04, 0.09, 0.14, 0.2, 0.26, 0.32, 0.38, 0.44, 0.5, 0.56, 0.62, 0.68, 0.74, 0.8, 0.86, 0.92,
] as const

function ruleMessage(progress: number): string {
  const p = Math.max(0, Math.min(1, progress))
  if (p < 0.15) return 'Laying out roads…'
  if (p < 0.35) return 'Cutting plots…'
  if (p < 0.55) return 'Zoning from the fields…'
  if (p < 0.75) return 'Choosing building forms…'
  if (p < 0.9) return 'Setting heights and details…'
  return 'Opening the city.'
}

export function DecayLoadingOverlay({
  visible,
  fading,
  onFadedOut,
}: DecayLoadingOverlayProps) {
  const [progress, setProgress] = useState(() => getCityPrebuildProgress().progress)
  const [gone, setGone] = useState(!visible)

  useEffect(() => {
    return subscribeCityPrebuild((p) => {
      setProgress(p.progress)
    })
  }, [])

  useEffect(() => {
    if (visible) setGone(false)
  }, [visible])

  const clamped = Math.max(0, Math.min(1, progress))
  const pct = Math.round(clamped * 100)
  const label = useMemo(() => ruleMessage(clamped), [clamped])
  const lit = clamped >= 0.9
  const upFlags = useMemo(
    () => SKYLINE_THRESHOLDS.map((t) => clamped >= t),
    [clamped],
  )

  if (gone && !visible) return null

  return (
    <div
      className={`decay-loading${fading ? ' is-fading' : ''}${visible ? '' : ' is-hidden'}`}
      style={{ ['--decay-load-p' as string]: String(clamped) }}
      role="status"
      aria-live="polite"
      aria-busy={visible && !fading}
      data-progress={pct}
      onTransitionEnd={(e) => {
        if (e.propertyName !== 'opacity') return
        if (fading || !visible) {
          setGone(true)
          onFadedOut?.()
        }
      }}
    >
      <div className="decay-loading-skyline-wrap" aria-hidden>
        <svg
          className={`decay-loading-skyline${lit ? ' is-lit' : ''}`}
          viewBox="0 0 560 140"
          width="560"
          height="140"
          focusable="false"
        >
          {/* Ground line */}
          <rect x="0" y="138" width="560" height="2" fill="#2b1a24" />

          {/* 16 blocks + 3 chimneys — city palette */}
          <g className={`sky-b${upFlags[0] ? ' is-up' : ''}`}>
            <rect x="8" y="78" width="26" height="60" fill="#8a2e2a" />
            <rect className="sky-win" x="14" y="88" width="4" height="5" fill="#f2d58a" />
            <rect className="sky-win" x="22" y="88" width="4" height="5" fill="#f2d58a" />
            <rect className="sky-win" x="14" y="100" width="4" height="5" fill="#f2d58a" />
          </g>
          <g className={`sky-b${upFlags[1] ? ' is-up' : ''}`}>
            <rect x="38" y="58" width="34" height="80" fill="#b5483a" />
            <rect className="sky-win" x="46" y="70" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="56" y="70" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="46" y="86" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="56" y="98" width="5" height="6" fill="#f2d58a" />
          </g>
          <g className={`sky-b${upFlags[2] ? ' is-up' : ''}`}>
            <rect x="76" y="92" width="22" height="46" fill="#e8c89a" />
          </g>
          <g className={`sky-b${upFlags[3] ? ' is-up' : ''}`}>
            <rect x="102" y="48" width="40" height="90" fill="#8a2e2a" />
            <rect className="sky-win" x="112" y="60" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="122" y="60" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="112" y="78" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="122" y="96" width="5" height="6" fill="#f2d58a" />
            {/* chimney */}
            <rect x="128" y="28" width="6" height="20" fill="#4a5e68" />
          </g>
          <g className={`sky-b${upFlags[4] ? ' is-up' : ''}`}>
            <rect x="148" y="72" width="28" height="66" fill="#e5ae55" />
            <rect className="sky-win" x="156" y="84" width="4" height="5" fill="#f2d58a" />
            <rect className="sky-win" x="164" y="98" width="4" height="5" fill="#f2d58a" />
          </g>
          <g className={`sky-b${upFlags[5] ? ' is-up' : ''}`}>
            <rect x="180" y="88" width="20" height="50" fill="#9a8dba" />
          </g>
          <g className={`sky-b${upFlags[6] ? ' is-up' : ''}`}>
            <rect x="204" y="42" width="48" height="96" fill="#b5483a" />
            <rect className="sky-win" x="216" y="56" width="6" height="7" fill="#f2d58a" />
            <rect className="sky-win" x="230" y="56" width="6" height="7" fill="#f2d58a" />
            <rect className="sky-win" x="216" y="76" width="6" height="7" fill="#f2d58a" />
            <rect className="sky-win" x="230" y="76" width="6" height="7" fill="#f2d58a" />
            <rect className="sky-win" x="216" y="96" width="6" height="7" fill="#f2d58a" />
            <rect className="sky-win" x="230" y="110" width="6" height="7" fill="#f2d58a" />
          </g>
          <g className={`sky-b${upFlags[7] ? ' is-up' : ''}`}>
            <rect x="256" y="68" width="30" height="70" fill="#4a5e68" />
            <rect className="sky-win" x="264" y="80" width="4" height="5" fill="#f2d58a" />
            <rect className="sky-win" x="272" y="96" width="4" height="5" fill="#f2d58a" />
          </g>
          <g className={`sky-b${upFlags[8] ? ' is-up' : ''}`}>
            <rect x="290" y="96" width="18" height="42" fill="#e8c89a" />
          </g>
          <g className={`sky-b${upFlags[9] ? ' is-up' : ''}`}>
            <rect x="312" y="36" width="36" height="102" fill="#8a2e2a" />
            <rect className="sky-win" x="320" y="50" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="330" y="50" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="320" y="70" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="330" y="90" width="5" height="6" fill="#f2d58a" />
            {/* tall chimney */}
            <rect x="336" y="10" width="7" height="26" fill="#4a5e68" />
          </g>
          <g className={`sky-b${upFlags[10] ? ' is-up' : ''}`}>
            <rect x="354" y="78" width="24" height="60" fill="#e5ae55" />
            <rect className="sky-win" x="360" y="90" width="4" height="5" fill="#f2d58a" />
          </g>
          <g className={`sky-b${upFlags[11] ? ' is-up' : ''}`}>
            <rect x="382" y="54" width="42" height="84" fill="#b5483a" />
            <rect className="sky-win" x="392" y="66" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="404" y="66" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="392" y="86" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="404" y="104" width="5" height="6" fill="#f2d58a" />
            {/* chimney */}
            <rect x="408" y="30" width="6" height="24" fill="#4a5e68" />
          </g>
          <g className={`sky-b${upFlags[12] ? ' is-up' : ''}`}>
            <rect x="428" y="86" width="22" height="52" fill="#9a8dba" />
          </g>
          <g className={`sky-b${upFlags[13] ? ' is-up' : ''}`}>
            <rect x="454" y="64" width="32" height="74" fill="#e8c89a" />
            <rect className="sky-win" x="462" y="76" width="4" height="5" fill="#f2d58a" />
            <rect className="sky-win" x="470" y="92" width="4" height="5" fill="#f2d58a" />
          </g>
          <g className={`sky-b${upFlags[14] ? ' is-up' : ''}`}>
            <rect x="490" y="48" width="28" height="90" fill="#8a2e2a" />
            <rect className="sky-win" x="498" y="60" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="506" y="80" width="5" height="6" fill="#f2d58a" />
            <rect className="sky-win" x="498" y="100" width="5" height="6" fill="#f2d58a" />
          </g>
          <g className={`sky-b${upFlags[15] ? ' is-up' : ''}`}>
            <rect x="522" y="90" width="30" height="48" fill="#4a5e68" />
            <rect className="sky-win" x="530" y="102" width="4" height="5" fill="#f2d58a" />
          </g>
        </svg>
        <div className="decay-loading-smoke" aria-hidden>
          <span className="decay-loading-smoke-puff" />
          <span className="decay-loading-smoke-puff" />
          <span className="decay-loading-smoke-puff" />
        </div>
      </div>

      <p className="decay-loading-title">Building the city…</p>
      <p className="decay-loading-label">{label}</p>
      <p className="decay-loading-tag">Nothing here is hand-placed.</p>

      <div className="decay-loading-bar-block" aria-hidden>
        <div className="decay-loading-bar">
          <div className="decay-loading-bar-fill" />
        </div>
        <div className="decay-loading-ticks">
          <span />
          <span />
          <span />
        </div>
      </div>
      <p className="decay-loading-pct">{pct}%</p>
    </div>
  )
}
