/**
 * Film-style DECAY title sequence — HTML/CSS overlay only.
 * No 3D work; still is a static pre-rendered street frame.
 *
 * Button 1: Watch the timeline · 48s (guided tutorial).
 * Button 2: Skip to Phase 2 (emptied city + 5-card tutorial).
 * Link: Skip tutorial, enter directly (Phase 2, no cards).
 */

import { useEffect, useState } from 'react'
import { DECAY_STAGE } from './params.ts'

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

  useEffect(() => {
    if (!onTitleReady) return
    if (showAll) {
      onTitleReady()
      return
    }
    const t = window.setTimeout(() => onTitleReady(), 6000)
    return () => window.clearTimeout(t)
  }, [showAll, onTitleReady])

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
          className="decay-welcome-still-img"
          src="/welcome/street-0s.jpg"
          alt=""
          decoding="async"
          width={1496}
          height={1440}
        />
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

        <div className="decay-welcome-actions decay-welcome-beat beat-actions">
          <div className="decay-welcome-action">
            <button
              type="button"
              className="decay-btn decay-btn-fill"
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
              className="decay-btn decay-btn-ghost"
              data-tour="welcome-phase2"
              onClick={onSkipToPhase2}
            >
              Skip to Phase 2
            </button>
            <p className="decay-welcome-hint">The city is already empty. Start adopting.</p>
          </div>
          <button
            type="button"
            className="decay-welcome-skip-direct"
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
