/**
 * DECAY walkthrough tutorial — overlay only. Never blocks the 3D view.
 * Always starts at step 1 when opened (no localStorage / session gate).
 * Styles live in DecayTutorial.css so unrelated restores cannot remove them.
 */

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'
import { DECAY_TUTORIAL_STEPS, type TutorialStep } from './tutorialSteps.ts'
import './DecayTutorial.css'

export type { TutorialStep }
export { DECAY_TUTORIAL_STEPS }

/** Legacy keys — cleared so a stale "seen" flag never suppresses the walkthrough. */
const LEGACY_STORAGE_KEY = 'decay-tutorial-seen'

function clearLegacyTutorialFlags() {
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY)
  } catch {
    /* blocked storage */
  }
  try {
    window.sessionStorage.removeItem(LEGACY_STORAGE_KEY)
    window.sessionStorage.removeItem('decay-tutorial-started')
  } catch {
    /* blocked storage */
  }
}

type Rect = { top: number; left: number; width: number; height: number }

/** Match .decay-left: left 12 + width 268 + gap. */
const LEFT_PANEL_CLEAR = 292
/** Match .decay-right: right 12 + width 280 + gap. */
const RIGHT_PANEL_CLEAR = 304
const CARD_W = 340
const CARD_H_EST = 210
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
  // Prefer shifting into the open 3D column (right of left panel).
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
  const above = {
    ...card,
    top: Math.max(PAD, highlight.top - CARD_H_EST - PAD),
  }
  return above
}

function cardStyle(
  placement: TutorialStep['placement'],
  rect: Rect | null,
  centeredFallback: boolean,
): CSSProperties {
  if (centeredFallback) {
    const left = clampCardLeft((window.innerWidth - CARD_W) / 2)
    return {
      left,
      top: Math.max(PAD, (window.innerHeight - CARD_H_EST) / 2),
      right: 'auto',
      bottom: 'auto',
      transform: 'none',
      width: CARD_W,
    }
  }

  // Default / no-target: over the 3D view, clear of the left panel column.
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
    // Targets in the left column (Play, Absence Clock, etc.) → card in the 3D band.
    left = clampCardLeft(Math.max(LEFT_PANEL_CLEAR, rect.left + rect.width + PAD))
    top = Math.max(PAD, Math.min(window.innerHeight - CARD_H_EST - PAD, rect.top))
  } else if (placement === 'left') {
    left = clampCardLeft(rect.left - CARD_W - PAD)
    top = Math.max(PAD, Math.min(window.innerHeight - CARD_H_EST - PAD, rect.top))
  } else if (placement === 'top') {
    // Stage chart is on the right — keep card clear of that column.
    left = clampCardLeft(
      Math.min(rect.left, window.innerWidth - RIGHT_PANEL_CLEAR - CARD_W - PAD),
    )
    top = Math.max(PAD, rect.top - CARD_H_EST - PAD)
  } else {
    // bottom
    left = clampCardLeft(rect.left)
    top = Math.min(window.innerHeight - CARD_H_EST - PAD, rect.top + rect.height + PAD)
  }

  const placed = avoidHighlight(
    { left, top, width: CARD_W, height: CARD_H_EST },
    rect,
  )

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
  timelinePlaying?: boolean
  onClose: (reason: 'skip' | 'done') => void
}

export function DecayTutorial({ open, timelinePlaying = false, onClose }: DecayTutorialProps) {
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<Rect | null>(null)
  const [targetGaveUp, setTargetGaveUp] = useState(false)
  const cardRef = useRef<HTMLDivElement>(null)
  const steps = DECAY_TUTORIAL_STEPS
  const step = steps[index] ?? steps[0]!
  const last = index >= steps.length - 1

  useEffect(() => {
    clearLegacyTutorialFlags()
  }, [])

  useEffect(() => {
    if (!open) {
      setIndex(0)
      setRect(null)
      setTargetGaveUp(false)
    }
  }, [open])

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
    if (step.advanceOn === 'play' && timelinePlaying) {
      setIndex((i) => Math.min(i + 1, steps.length - 1))
    }
  }, [open, step.advanceOn, timelinePlaying, steps.length])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose('skip')
        return
      }
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault()
        if (last) onClose('done')
        else setIndex((i) => i + 1)
        return
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault()
        setIndex((i) => Math.max(0, i - 1))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, last, onClose])

  useEffect(() => {
    if (open) cardRef.current?.focus()
  }, [open, index])

  useEffect(() => {
    return () => {
      clearLegacyTutorialFlags()
    }
  }, [])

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
          <button
            type="button"
            className="decay-tutorial-btn decay-tutorial-btn-back"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
          >
            Back
          </button>
          <button
            type="button"
            className="decay-tutorial-btn decay-tutorial-btn-next"
            onClick={() => {
              if (last) onClose('done')
              else setIndex((i) => i + 1)
            }}
          >
            {last ? 'Done' : 'Next'}
          </button>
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
