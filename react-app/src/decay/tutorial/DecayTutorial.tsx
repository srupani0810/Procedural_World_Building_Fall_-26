/**
 * DECAY walkthrough tutorial — overlay only. Never blocks the 3D view.
 * Styles live in DecayTutorial.css so unrelated restores cannot remove them.
 *
 * Guided: timeline stops at each card; Next resumes until the next moment.
 * Phase2 direct: 5 manual Next/Back/Done cards on the emptied city.
 */

import {
  useCallback,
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
const TIMELINE_CARD_COUNT = GUIDED_PHASE2_START // 5 cards with atTime
const NEXT_LOCK_MS = 280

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
const CARD_H_EST = 240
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

function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false
  const tag = t.tagName
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    t.isContentEditable
  )
}

type DecayTutorialProps = {
  open: boolean
  flow: TutorialFlow
  timelineT?: number
  /** True after guided 48s → Phase 2 fade finishes. */
  phase2Ready?: boolean
  onClose: (reason: 'skip' | 'done') => void
  /** Force timeline paused while a guided card is waiting. */
  onPauseTimeline?: () => void
  /** Resume timeline after Next (or Skip). */
  onPlayTimeline?: () => void
  /** Seek timeline to a card moment (Back / open). */
  onSeekTimeline?: (t: number) => void
  /** Fired once when guided timeline reaches 48s (after card 5 Next, or after Skip). */
  onGuidedReachEnd?: () => void
  /** Tell the shell a card is waiting so Play cannot unpause. */
  onWaitingChange?: (waiting: boolean) => void
}

export function DecayTutorial({
  open,
  flow,
  timelineT = 0,
  phase2Ready = false,
  onClose,
  onPauseTimeline,
  onPlayTimeline,
  onSeekTimeline,
  onGuidedReachEnd,
  onWaitingChange,
}: DecayTutorialProps) {
  const steps = stepsForFlow(flow)
  const guided = flow === 'guided'

  /** Index of the card currently shown; -1 = no card (timeline playing between stops). */
  const [index, setIndex] = useState(0)
  const [waiting, setWaiting] = useState(true)
  const [rect, setRect] = useState<Rect | null>(null)
  const [targetGaveUp, setTargetGaveUp] = useState(false)

  /** Timeline card ids already consumed this run (shown or scrubbed past). */
  const doneRef = useRef<Set<string>>(new Set())
  const reachedEndRef = useRef(false)
  const skippedRef = useRef(false)
  const seekGuardRef = useRef(false)
  const lastTRef = useRef(timelineT)
  const nextLockRef = useRef(0)
  const cardRef = useRef<HTMLDivElement>(null)

  const inPhase2Manual = guided && (phase2Ready || index >= GUIDED_PHASE2_START)
  const step = waiting && index >= 0 ? steps[index] : null
  const last = index >= steps.length - 1

  const setWaitingAndNotify = useCallback(
    (next: boolean) => {
      setWaiting(next)
      onWaitingChange?.(next)
    },
    [onWaitingChange],
  )

  const resetRun = useCallback(() => {
    doneRef.current = new Set()
    reachedEndRef.current = false
    skippedRef.current = false
    seekGuardRef.current = false
    lastTRef.current = 0
  }, [])

  useEffect(() => {
    clearLegacyTutorialFlags()
  }, [])

  useEffect(() => () => clearLegacyTutorialFlags(), [])

  // Fresh open / remount.
  useEffect(() => {
    if (!open) {
      setIndex(0)
      setWaitingAndNotify(false)
      setRect(null)
      setTargetGaveUp(false)
      resetRun()
      return
    }
    resetRun()
    if (guided) {
      const i = Math.min(guidedTimelineIndexAt(timelineT), TIMELINE_CARD_COUNT - 1)
      setIndex(i)
      setWaitingAndNotify(true)
      onPauseTimeline?.()
      const s = GUIDED_STEPS[i]
      if (s) doneRef.current.add(s.id)
      lastTRef.current = timelineT
    } else {
      setIndex(0)
      setWaitingAndNotify(true)
      const s = steps[0]
      if (s) doneRef.current.add(s.id)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- remount/open only
  }, [open, flow])

  // After Phase 2 fade, show card 6/8 and wait.
  useEffect(() => {
    if (!open || !guided || !phase2Ready) return
    if (skippedRef.current) return
    setIndex(GUIDED_PHASE2_START)
    setWaitingAndNotify(true)
    const s = GUIDED_STEPS[GUIDED_PHASE2_START]
    if (s) doneRef.current.add(s.id)
  }, [open, guided, phase2Ready, setWaitingAndNotify])

  // Guided timeline: stop at upcoming cards; handle scrub while waiting / playing.
  useEffect(() => {
    if (!open || !guided || phase2Ready || skippedRef.current) return
    if (inPhase2Manual && index >= GUIDED_PHASE2_START) return

    const prevT = lastTRef.current
    const t = timelineT
    lastTRef.current = t

    try {
      // Our own seek — ignore as scrub.
      if (seekGuardRef.current) {
        seekGuardRef.current = false
        return
      }

      const scrubbed = Math.abs(t - prevT) > 0.35 && !waiting

      // Scrub while a card is waiting: dismiss and reconcile.
      if (waiting && Math.abs(t - prevT) > 0.35) {
        setWaitingAndNotify(false)
        reconcileScrub(prevT, t)
        maybeShowAt(t)
        return
      }

      if (t <= 1e-3 && prevT > 0.5) {
        // Rewind to 0 resets everything.
        doneRef.current = new Set()
        reachedEndRef.current = false
        setIndex(0)
        setWaitingAndNotify(true)
        onPauseTimeline?.()
        const s = GUIDED_STEPS[0]
        if (s) doneRef.current.add(s.id)
        return
      }

      if (scrubbed) {
        reconcileScrub(prevT, t)
      }

      if (!waiting) {
        maybeShowAt(t)
      }

      if (t >= 48 - 1e-3 && !reachedEndRef.current) {
        reachedEndRef.current = true
        onPauseTimeline?.()
        onGuidedReachEnd?.()
      }
    } catch {
      /* never throw */
    }

    function reconcileScrub(from: number, to: number) {
      if (to + 1e-4 < from) {
        // Scrubbing backward: cards at/after `to` become available again.
        for (let i = 0; i < TIMELINE_CARD_COUNT; i++) {
          const s = GUIDED_STEPS[i]!
          const at = s.atTime ?? 0
          if (at > to + 1e-4) doneRef.current.delete(s.id)
        }
        return
      }
      // Scrubbing forward: mark passed cards done without showing.
      for (let i = 0; i < TIMELINE_CARD_COUNT; i++) {
        const s = GUIDED_STEPS[i]!
        const at = s.atTime ?? 0
        if (at <= to + 1e-4) doneRef.current.add(s.id)
      }
    }

    function maybeShowAt(tNow: number) {
      for (let i = 0; i < TIMELINE_CARD_COUNT; i++) {
        const s = GUIDED_STEPS[i]!
        const at = s.atTime ?? 0
        if (tNow + 1e-4 < at) break
        if (doneRef.current.has(s.id)) continue
        // Stop exactly at this card's moment.
        doneRef.current.add(s.id)
        seekGuardRef.current = true
        onSeekTimeline?.(at)
        lastTRef.current = at
        setIndex(i)
        setWaitingAndNotify(true)
        onPauseTimeline?.()
        return
      }
    }
  }, [
    open,
    guided,
    timelineT,
    phase2Ready,
    waiting,
    inPhase2Manual,
    index,
    onPauseTimeline,
    onSeekTimeline,
    onGuidedReachEnd,
    setWaitingAndNotify,
  ])

  useLayoutEffect(() => {
    if (!open || !waiting || !step) return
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
  }, [open, waiting, step?.target, index])

  const goNext = useCallback(() => {
    if (!waiting) return
    const now = performance.now()
    if (now < nextLockRef.current) return
    nextLockRef.current = now + NEXT_LOCK_MS

    if (guided && !phase2Ready && index < TIMELINE_CARD_COUNT) {
      // Timeline cards 0–4.
      if (index >= TIMELINE_CARD_COUNT - 1) {
        // Card 5 at 46s: play remaining 2s → Phase 2 transition.
        setWaitingAndNotify(false)
        onPlayTimeline?.()
        return
      }
      setWaitingAndNotify(false)
      onPlayTimeline?.()
      return
    }

    // Phase 2 manual (guided 6–8) or phase2Direct.
    if (last) {
      onClose('done')
      return
    }
    const next = Math.min(index + 1, steps.length - 1)
    setIndex(next)
    const s = steps[next]
    if (s) doneRef.current.add(s.id)
    setWaitingAndNotify(true)
  }, [
    waiting,
    guided,
    phase2Ready,
    index,
    last,
    steps,
    onClose,
    onPlayTimeline,
    setWaitingAndNotify,
  ])

  const goBack = useCallback(() => {
    if (!waiting) return
    const now = performance.now()
    if (now < nextLockRef.current) return
    nextLockRef.current = now + NEXT_LOCK_MS

    if (guided && !phase2Ready && index < TIMELINE_CARD_COUNT) {
      if (index <= 0) return
      const prev = index - 1
      const s = GUIDED_STEPS[prev]!
      const at = s.atTime ?? 0
      // Allow re-show of the card we're leaving if scrubbed later.
      const cur = GUIDED_STEPS[index]
      if (cur) doneRef.current.delete(cur.id)
      doneRef.current.add(s.id)
      seekGuardRef.current = true
      onSeekTimeline?.(at)
      lastTRef.current = at
      setIndex(prev)
      setWaitingAndNotify(true)
      onPauseTimeline?.()
      return
    }

    const min = guided ? GUIDED_PHASE2_START : 0
    if (index <= min) return
    setIndex((i) => Math.max(min, i - 1))
    setWaitingAndNotify(true)
  }, [
    waiting,
    guided,
    phase2Ready,
    index,
    onSeekTimeline,
    onPauseTimeline,
    setWaitingAndNotify,
  ])

  const skip = useCallback(() => {
    skippedRef.current = true
    setWaitingAndNotify(false)
    onPlayTimeline?.()
    onClose('skip')
  }, [onClose, onPlayTimeline, setWaitingAndNotify])

  useEffect(() => {
    if (!open || !waiting) return
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return
      if (e.key === 'Escape') {
        e.preventDefault()
        skip()
        return
      }
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault()
        goNext()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        goBack()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, waiting, goNext, goBack, skip])

  useEffect(() => {
    if (open && waiting) cardRef.current?.focus()
  }, [open, waiting, index])

  const style = useMemo(() => {
    if (!step) return {}
    try {
      if (targetGaveUp) return cardStyle(step.placement, null, true)
      if (step.target && !rect) return cardStyle('lower-left', null, false)
      return cardStyle(step.placement, rect, false)
    } catch {
      return cardStyle(step.placement, null, true)
    }
  }, [step, rect, targetGaveUp])

  const highlight = step?.target && rect && !targetGaveUp ? rect : null

  if (!open || !waiting || !step) return null

  const backDisabled = guided
    ? phase2Ready || index >= GUIDED_PHASE2_START
      ? index <= GUIDED_PHASE2_START
      : index <= 0
    : index <= 0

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
        <p className="decay-tutorial-hint">Press Next to continue.</p>
        <div className="decay-tutorial-actions">
          <button
            type="button"
            className="decay-tutorial-btn decay-tutorial-btn-back"
            disabled={backDisabled}
            onClick={goBack}
          >
            Back
          </button>
          <button
            type="button"
            className="decay-tutorial-btn decay-tutorial-btn-next"
            onClick={goNext}
          >
            {last ? 'Done' : 'Next'}
          </button>
          <button type="button" className="decay-tutorial-skip" onClick={skip}>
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
