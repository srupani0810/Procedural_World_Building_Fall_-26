/**
 * Film-style DECAY title sequence — HTML/CSS overlay only.
 * No 3D work; still is a static pre-rendered illustration-view skyline pair with CSS crossfade.
 *
 * Button 1: Watch the timeline · 48s (guided tutorial).
 * Button 2: Skip to Phase 2 (emptied city + 5-card tutorial).
 * Link: Skip tutorial, enter directly (Phase 2, no cards).
 */

import { useEffect, useRef, useState } from 'react'
import { DECAY_STAGE } from './params.ts'

const SKYLINE_0S = '/welcome/skyline-ill-0s.jpg'
const SKYLINE_48S = '/welcome/skyline-ill-48s.jpg'

function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    } catch {
      return false
    }
  })
  useEffect(() => {
    try {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
      const onChange = () => setReduced(mq.matches)
      mq.addEventListener('change', onChange)
      return () => mq.removeEventListener('change', onChange)
    } catch {
      return
    }
  }, [])
  return reduced
}

type DecayWelcomeProps = {
  /** Watch the timeline · 48s — guided flow. */
  onWatchTimeline: () => void
  /** Skip to Phase 2 — emptied city + short tutorial. */
  onSkipToPhase2: () => void
  /** Phase 2 with no tutorial cards. */
  onSkipTutorial: () => void
  onTitleReady?: () => void
}

export function DecayWelcome({
  onWatchTimeline,
  onSkipToPhase2,
  onSkipTutorial,
  onTitleReady,
}: DecayWelcomeProps) {
  const reduced = usePrefersReducedMotion()
  const [skipped, setSkipped] = useState(false)
  const [decayFrameSrc, setDecayFrameSrc] = useState<string | null>(null)
  const showAll = skipped || reduced

  useEffect(() => {
    if (showAll) return
    const skip = () => setSkipped(true)
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key.length === 1) skip()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [showAll])

  // Start city prebuild after first paint (rAF×2) so welcome CTAs stay interactive.
  const titleReadyOnce = useRef(false)
  const onTitleReadyRef = useRef(onTitleReady)
  onTitleReadyRef.current = onTitleReady
  useEffect(() => {
    if (titleReadyOnce.current) return
    titleReadyOnce.current = true
    let cancelled = false
    let raf2 = 0
    try {
      ;(
        window as unknown as { __decayWelcomePaint?: number }
      ).__decayWelcomePaint = performance.now()
      console.info('[decay-load] welcome paint', Math.round(performance.now()))
    } catch {
      /* ignore */
    }
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        if (!cancelled) onTitleReadyRef.current?.()
      })
    })
    return () => {
      cancelled = true
      cancelAnimationFrame(raf1)
      if (raf2) cancelAnimationFrame(raf2)
    }
  }, [])

  // Preload only 0s for first paint; load 48s after idle (skips when reduced motion).
  useEffect(() => {
    if (reduced) return
    let cancelled = false
    const load48 = () => {
      if (cancelled) return
      const img = new Image()
      img.decoding = 'async'
      img.onload = () => {
        if (!cancelled) setDecayFrameSrc(SKYLINE_48S)
      }
      img.src = SKYLINE_48S
    }
    const ric = (
      window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
        cancelIdleCallback?: (id: number) => void
      }
    ).requestIdleCallback
    if (typeof ric === 'function') {
      const id = ric(load48, { timeout: 2500 })
      return () => {
        cancelled = true
        window.cancelIdleCallback?.(id)
      }
    }
    const t = window.setTimeout(load48, 1200)
    return () => {
      cancelled = true
      window.clearTimeout(t)
    }
  }, [reduced])

  return (
    <div
      className={`decay-welcome${showAll ? ' is-skipped' : ''}${reduced ? ' is-reduced' : ''}`}
      onClick={() => setSkipped(true)}
      role="presentation"
    >
      <div className="decay-welcome-letterbox decay-welcome-letterbox-top" aria-hidden />
      <div className="decay-welcome-letterbox decay-welcome-letterbox-bot" aria-hidden />

      {!showAll ? (
        <button
          type="button"
          className="decay-welcome-skip-intro"
          onClick={(e) => {
            e.stopPropagation()
            setSkipped(true)
          }}
        >
          Skip intro
        </button>
      ) : null}

      <div className="decay-welcome-still" aria-hidden>
        <img
          className="decay-welcome-still-img decay-welcome-still-base"
          src={SKYLINE_0S}
          alt=""
          decoding="async"
          fetchPriority="high"
          width={2560}
          height={1440}
        />
        {decayFrameSrc && !reduced ? (
          <img
            className="decay-welcome-still-img decay-welcome-still-decay"
            src={decayFrameSrc}
            alt=""
            decoding="async"
            width={2560}
            height={1440}
          />
        ) : null}
        <div className="decay-welcome-vignette" />
      </div>

      <div className="decay-welcome-grain" aria-hidden />

      <div className="decay-welcome-stage" onClick={(e) => e.stopPropagation()}>
        <div className="decay-welcome-title-shade" aria-hidden />
        <p className="decay-welcome-course decay-welcome-beat beat-course">
          DESIGN 6197 · PROCEDURAL WORLD BUILDING
        </p>
        <h1 className="decay-welcome-title decay-welcome-beat beat-title">DECAY</h1>
        <p className="decay-welcome-subtitle decay-welcome-beat beat-sub">
          What stays standing after the upkeep stops.
        </p>
        <div className="decay-welcome-intro decay-welcome-beat beat-intro">
          <p className="decay-welcome-line beat-line1">A city grown by rules.</p>
          <p className="decay-welcome-line beat-line2">Emptied unevenly by absence.</p>
          <p className="decay-welcome-line beat-line3">Then given a second use.</p>
        </div>

        <div className="decay-welcome-actions beat-actions is-actions-ready">
          <div className="decay-welcome-action">
            <button
              type="button"
              className="decay-btn decay-btn-fill welcome-btn welcome-btn-primary"
              data-tour="welcome-watch"
              onClick={onWatchTimeline}
            >
              Watch the timeline · 48s
            </button>
            <p className="decay-welcome-hint">
              Guided. The city grows, empties, then you take it over.
            </p>
          </div>
          <div className="decay-welcome-action">
            <button
              type="button"
              className="decay-btn decay-btn-ghost welcome-btn welcome-btn-secondary"
              data-tour="welcome-phase2"
              onClick={onSkipToPhase2}
            >
              Skip to Phase 2
            </button>
            <p className="decay-welcome-hint">The city is already empty. Start adopting.</p>
          </div>
          <button
            type="button"
            className="decay-welcome-skip-direct welcome-btn welcome-btn-link"
            data-tour="welcome-skip"
            onClick={onSkipTutorial}
          >
            Skip tutorial, enter directly
          </button>
        </div>
      </div>

      <div className="decay-welcome-foot" onClick={(e) => e.stopPropagation()}>
        <div className="decay-legend-block">
          <div className="decay-legend">
            <span className="decay-legend-item">
              <span className="decay-swatch" style={{ background: DECAY_STAGE.new }} /> New
            </span>
            <span className="decay-legend-item">
              <span className="decay-swatch" style={{ background: DECAY_STAGE.settled }} /> Settled
            </span>
            <span className="decay-legend-item">
              <span className="decay-swatch" style={{ background: DECAY_STAGE.abandoned }} /> Abandoned
            </span>
            <span className="decay-legend-item">
              <span className="decay-swatch" style={{ background: DECAY_STAGE.reclaimed }} /> Reclaimed
            </span>
            <span className="decay-legend-item">
              <span className="decay-inhabited-dot" /> Inhabited
            </span>
          </div>
        </div>
        <p className="decay-welcome-phase">Phase 1 · Timeline — Phase 2 · Adoption</p>
      </div>
    </div>
  )
}
