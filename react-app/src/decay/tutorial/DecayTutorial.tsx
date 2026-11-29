/**
 * DECAY walkthrough tutorial — overlay only. Never blocks the 3D view.
 * Styles live in DecayTutorial.css so unrelated restores cannot remove them.
 *
 * Guided: timeline-tied cards (once per run) → Phase 2 manual steps.
 * Phase2 direct: 5 manual cards on the emptied city.
 */

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import {
  GUIDED_PHASE2_START,
  GUIDED_STEPS,
  guidedTimelineIndexAt,
  stepsForFlow,
  type TutorialFlow,
  type TutorialStep,
} from './tutorialSteps.ts'
import './DecayTutorial.css'

export type { TutorialStep, TutorialFlow }
export {
  DECAY_TUTORIAL_STEPS,
  GUIDED_STEPS,
  PHASE2_DIRECT_STEPS,
  stepsForFlow,
} from './tutorialSteps.ts'

const LEGACY_STORAGE_KEY = 'decay-tutorial-seen'

function clearLegacyTutorialFlags() {
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY)
  } catch {
    /* blocked */
  }
  try {
    window.sessionStorage.removeItem(LEGACY_STORAGE_KEY)
    window.sessionStorage.removeItem('decay-tutorial-started')
  } catch {
    /* blocked */
  }
}

type Rect = { top: number; left: number; width: number; height: number }

const LEFT_PANEL_CLEAR = 292
const RIGHT_PANEL_CLEAR = 304
const CARD_W = 340
const CARD_H_EST = 220
const PAD = 14

function targetRect(tour: string | null): Rect | null {
  if (!tour) return null
  try {
    const el = document.querySelector(`[data-tour="${tour}"]`)
    if (!el) return null
    const r = el.getBoundingClientRect()
    if (r.width < 2 || r.height < 2) return null
    return { top: r.top, left: r.left, width: r.width, height: r.height }
  } catch {
    return null
  }
}

function rectsOverlap(a: Rect, b: Rect, margin = 8): boolean {
  return !(
    a.left + a.width + margin <= b.left ||
    b.left + b.width + margin <= a.left ||
    a.top + a.height + margin <= b.top ||
    b.top + b.height + margin <= a.top
  )
}

function clampCardLeft(left: number): number {
  const maxL = Math.max(LEFT_PANEL_CLEAR, window.innerWidth - RIGHT_PANEL_CLEAR - CARD_W)
  return Math.min(maxL, Math.max(LEFT_PANEL_CLEAR, left))
}

function avoidHighlight(card: Rect, highlight: Rect | null): Rect {
  if (!highlight || !rectsOverlap(card, highlight)) return card
  const toRight = {
    ...card,
    left: clampCardLeft(highlight.left + highlight.width + PAD),
  }
  if (!rectsOverlap(toRight, highlight)) return toRight
  const toLeft = {
    ...card,
    left: clampCardLeft(highlight.left - CARD_W - PAD),
  }
  if (!rectsOverlap(toLeft, highlight)) return toLeft
  const below = {
    ...card,
    top: Math.min(window.innerHeight - CARD_H_EST - PAD, highlight.top + highlight.height + PAD),
  }
  if (!rectsOverlap(below, highlight)) return below
  return {
    ...card,
    top: Math.max(PAD, highlight.top - CARD_H_EST - PAD),
  }
}

function cardStyle(
  placement: TutorialStep['placement'],
  rect: Rect | null,
  centeredFallback: boolean,
): CSSProperties {
  if (centeredFallback) {
    return {
      left: clampCardLeft((window.innerWidth - CARD_W) / 2),
      top: Math.max(PAD, (window.innerHeight - CARD_H_EST) / 2),
      right: 'auto',
      bottom: 'auto',
      transform: 'none',
      width: CARD_W,
    }
  }
  if (!rect || placement === 'lower-left') {
    return {
      left: LEFT_PANEL_CLEAR,
      bottom: PAD,
      top: 'auto',
      right: 'auto',
      transform: 'none',
      width: CARD_W,
    }
  }
  let left = LEFT_PANEL_CLEAR
  let top = Math.max(PAD, rect.top)
  if (placement === 'right') {
    left = clampCardLeft(Math.max(LEFT_PANEL_CLEAR, rect.left + rect.width + PAD))
    top = Math.max(PAD, Math.min(window.innerHeight - CARD_H_EST - PAD, rect.top))
  } else if (placement === 'left') {
    left = clampCardLeft(rect.left - CARD_W - PAD)
    top = Math.max(PAD, Math.min(window.innerHeight - CARD_H_EST - PAD, rect.top))
  } else if (placement === 'top') {
    left = clampCardLeft(
      Math.min(rect.left, window.innerWidth - RIGHT_PANEL_CLEAR - CARD_W - PAD),
    )
    top = Math.max(PAD, rect.top - CARD_H_EST - PAD)
  } else {
    left = clampCardLeft(rect.left)
    top = Math.min(window.innerHeight - CARD_H_EST - PAD, rect.top + rect.height + PAD)
  }
  const placed = avoidHighlight({ left, top, width: CARD_W, height: CARD_H_EST }, rect)
  return {
    left: placed.left,
    top: placed.top,
    bottom: 'auto',
    right: 'auto',
    transform: 'none',
    width: CARD_W,
  }
}

type DecayTutorialProps = {
  open: boolean
  flow: TutorialFlow
  timelineT?: number
  timelinePlaying?: boolean
  /** True after guided 48s → Phase 2 fade finishes. */
  phase2Ready?: boolean
  onClose: (reason: 'skip' | 'done') => void
  onTogglePause?: () => void
  /** Fired once when guided timeline reaches 48s. */
  onGuidedReachEnd?: () => void
}

export function DecayTutorial({
  open,
  flow,
  timelineT = 0,
  timelinePlaying = false,
  phase2Ready = false,
  onClose,
  onTogglePause,
  onGuidedReachEnd,
}: DecayTutorialProps) {
  const steps = stepsForFlow(flow)
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [targetGaveUp, setTargetGaveUp] = useState(false)
  /** Step ids already shown this run — scrubbing back does not re-fire. */
  const shownRef = useRef<Set<string>>(new Set())
  const reachedEndRef = useRef(false)
  const cardRef = useRef<HTMLDivElement>(null)

  const guided = flow === 'guided'
  const inPhase2Manual = guided && index >= GUIDED_PHASE2_START
  const step = steps[index] ?? steps[0]!
  const last = index >= steps.length - 1
  const showPause = guided && !inPhase2Manual && !phase2Ready

  useEffect(() => {
    clearLegacyTutorialFlags()
  }, [])

  useEffect(() => {
    if (!open) {
      setIndex(0)
      setRect(null)
      setTargetGaveUp(false)
      shownRef.current = new Set()
      reachedEndRef.current = false
      return
    }
    // Fresh open / remount via key — start at step 0 and mark it shown.
    shownRef.current = new Set()
    reachedEndRef.current = false
    if (guided) {
      const i = guidedTimelineIndexAt(timelineT)
      setIndex(i)
      const s = GUIDED_STEPS[i]
      if (s) shownRef.current.add(s.id)
    } else {
      setIndex(0)
      const s = steps[0]
      if (s) shownRef.current.add(s.id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only on open/flow remount
  }, [open, flow])

  // Guided: advance timeline-tied cards once when t crosses each atTime.
  useEffect(() => {
    if (!open || !guided || phase2Ready) return
    if (inPhase2Manual) return
    try {
      const targetIdx = guidedTimelineIndexAt(timelineT)
      for (let i = 0; i <= targetIdx; i++) {
        const s = GUIDED_STEPS[i]
        if (!s || s.atTime == null) continue
        if (!shownRef.current.has(s.id)) {
          shownRef.current.add(s.id)
          setIndex(i)
        }
      }
      // Keep visible card as the latest shown timeline step.
      let latest = 0
      for (let i = 0; i <= targetIdx; i++) {
        const s = GUIDED_STEPS[i]
        if (s && shownRef.current.has(s.id)) latest = i
      }
      setIndex((cur) => (cur < GUIDED_PHASE2_START ? latest : cur))

      if (timelineT >= 48 - 1e-3 && !reachedEndRef.current) {
        reachedEndRef.current = true
        onGuidedReachEnd?.()
      }
    } catch {
      /* never throw */
    }
  }, [open, guided, timelineT, phase2Ready, inPhase2Manual, onGuidedReachEnd])

  // After Phase 2 transition, enter manual steps at 6/8.
  useEffect(() => {
    if (!open || !guided || !phase2Ready) return
    if (index < GUIDED_PHASE2_START) {
      setIndex(GUIDED_PHASE2_START)
      const s = GUIDED_STEPS[GUIDED_PHASE2_START]
      if (s) shownRef.current.add(s.id)
    }
  }, [open, guided, phase2Ready, index])

  useLayoutEffect(() => {
    if (!open) return
    setTargetGaveUp(false)
    setRect(null)
    if (!step.target) {
      setRect(null)
      return
    }
    const started = performance.now()
    let cancelled = false
    let intervalId = 0
    const measure = () => {
      if (cancelled) return true
      try {
        const found = targetRect(step.target)
        if (found) {
          setRect(found)
          setTargetGaveUp(false)
          return true
        }
        if (performance.now() - started >= 3000) {
          setRect(null)
          setTargetGaveUp(true)
          return true
        }
        return false
      } catch {
        setRect(null)
        setTargetGaveUp(true)
        return true
      }
    }
    if (!measure()) {
      intervalId = window.setInterval(() => {
        if (measure()) window.clearInterval(intervalId)
      }, 100)
    }
    const onResize = () => {
      if (cancelled) return
      try {
        const found = targetRect(step.target)
        if (found) {
          setRect(found)
          setTargetGaveUp(false)
        }
      } catch {
        /* ignore */
      }
    }
    window.addEventListener('resize', onResize)
    return () => {
      cancelled = true
      window.clearInterval(intervalId)
      window.removeEventListener('resize', onResize)
    }
  }, [open, step.target, index])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose('skip')
        return
      }
      const manual = !guided || inPhase2Manual
      if (!manual) return
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault()
        if (last) onClose('done')
        else setIndex((i) => Math.min(i + 1, steps.length - 1))
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        const min = guided ? GUIDED_PHASE2_START : 0
        setIndex((i) => Math.max(min, i - 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, last, onClose, guided, inPhase2Manual, steps.length])

  useEffect(() => {
    if (open) cardRef.current?.focus()
  }, [open, index])

  useEffect(() => () => clearLegacyTutorialFlags(), [])

  const style = useMemo(() => {
    try {
      if (targetGaveUp) return cardStyle(step.placement, null, true)
      if (step.target && !rect) return cardStyle('lower-left', null, false)
      return cardStyle(step.placement, rect, false)
    } catch {
      return cardStyle(step.placement, null, true)
    }
  }, [step.placement, step.target, rect, targetGaveUp])
  const highlight = step.target && rect && !targetGaveUp ? rect : null
  const manualNav = !guided || inPhase2Manual

  if (!open) return null

  return (
    <div className="decay-tutorial" aria-live="polite">
      {highlight ? (
        <div
          className="decay-tutorial-highlight"
          style={{
            top: highlight.top - 4,
            left: highlight.left - 4,
            width: highlight.width + 8,
            height: highlight.height + 8,
          }}
          aria-hidden
        />
      ) : null}

      <div
        ref={cardRef}
        className="decay-tutorial-card"
        style={style}
        tabIndex={0}
        role="dialog"
        aria-label={`Tutorial step ${index + 1} of ${steps.length}: ${step.title}`}
      >
        <p className="decay-tutorial-count">
          {index + 1} / {steps.length}
        </p>
        <h2 className="decay-tutorial-title">{step.title}</h2>
        <p className="decay-tutorial-body">{step.body}</p>
        <div className="decay-tutorial-actions">
          {showPause ? (
            <button
              type="button"
              className="decay-tutorial-btn decay-tutorial-btn-back"
              onClick={() => onTogglePause?.()}
            >
              {timelinePlaying ? 'Pause' : 'Resume'}
            </button>
          ) : null}
          {manualNav ? (
            <>
              <button
                type="button"
                className="decay-tutorial-btn decay-tutorial-btn-back"
                disabled={guided ? index <= GUIDED_PHASE2_START : index === 0}
                onClick={() => {
                  const min = guided ? GUIDED_PHASE2_START : 0
                  setIndex((i) => Math.max(min, i - 1))
                }}
              >
                Back
              </button>
              <button
                type="button"
                className="decay-tutorial-btn decay-tutorial-btn-next"
                onClick={() => {
                  if (last) onClose('done')
                  else setIndex((i) => Math.min(i + 1, steps.length - 1))
                }}
              >
                {last ? 'Done' : 'Next'}
              </button>
            </>
          ) : null}
          <button
            type="button"
            className="decay-tutorial-skip"
            onClick={() => onClose('skip')}
          >
            Skip tutorial
          </button>
        </div>
      </div>
    </div>
  )
}

export function TutorialReplayChip({ onReplay }: { onReplay: () => void }) {
  return (
    <button type="button" className="decay-tutorial-replay" onClick={onReplay}>
      Replay tutorial?
    </button>
  )
}
