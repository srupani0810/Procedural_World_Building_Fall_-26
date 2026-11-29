/**
 * DECAY walkthrough tutorial — overlay only. Never blocks the 3D view.
 * Always starts at step 1 on Enter the field (no localStorage / session gate).
 */

import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react'

export type TutorialStep = {
  id: string
  title: string
  body: string
  /** data-tour value; null = no highlight, card lower-left */
  target: string | null
  placement: 'left' | 'right' | 'top' | 'bottom' | 'lower-left'
  advanceOn?: 'play'
}

export const DECAY_TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'grown',
    title: 'A city grown from rules',
    body: 'Roads, plots and buildings were generated from one seed. Nothing here is hand-placed.',
    target: null,
    placement: 'lower-left',
  },
  {
    id: 'play',
    title: 'Press Play',
    body: 'The timeline runs for 48 seconds. Watch what happens to the city.',
    target: 'timeline-play',
    placement: 'right',
    advanceOn: 'play',
  },
  {
    id: 'stages',
    title: 'Four stages',
    body: 'Every building moves through New, Settled, Abandoned and Reclaimed. The chart counts them.',
    target: 'stage-chart',
    placement: 'top',
  },
  {
    id: 'absence',
    title: 'Absence, not disaster',
    body: 'Nothing explodes. Upkeep stops, industry and the outer plots empty first, and the core holds on longest.',
    target: 'absence-clock',
    placement: 'right',
  },
  {
    id: 'shells',
    title: 'Nothing is thrown away',
    body: 'Shells stay. Late stages stain, board and open them. Nothing is erased.',
    target: 'stage-label',
    placement: 'right',
  },
  {
    id: 'phase2',
    title: 'Phase 2: adoption',
    body: 'When the city is empty, someone moves back in. You decide how.',
    target: 'skip-phase2',
    placement: 'right',
  },
  {
    id: 'claim',
    title: 'Claim a building',
    body: 'Turn on Claim mode and click an empty building to give it a use. Click again to stack another on the next floor. You can only add. Never demolish or restore.',
    target: 'claim-mode',
    placement: 'bottom',
  },
  {
    id: 'claim-rule',
    title: 'Claim by rule',
    body: 'Or let the city choose. Adoption spreads from the center outward.',
    target: 'claim-by-rule',
    placement: 'bottom',
  },
]

/** Legacy key — cleared so a stale "seen" flag never suppresses the walkthrough. */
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

function cardStyle(
  placement: TutorialStep['placement'],
  rect: Rect | null,
  centeredFallback: boolean,
): CSSProperties {
  const pad = 14
  const cardW = 300
  if (centeredFallback) {
    return {
      left: '50%',
      top: '50%',
      right: 'auto',
      bottom: 'auto',
      transform: 'translate(-50%, -50%)',
    }
  }
  if (!rect) {
    return { left: pad, bottom: pad, top: 'auto', right: 'auto', transform: 'none' }
  }
  if (placement === 'lower-left') {
    return { left: pad, bottom: pad, top: 'auto', right: 'auto', transform: 'none' }
  }
  if (placement === 'right') {
    return {
      left: Math.min(window.innerWidth - cardW - pad, rect.left + rect.width + pad),
      top: Math.max(pad, rect.top),
      bottom: 'auto',
      right: 'auto',
      transform: 'none',
    }
  }
  if (placement === 'left') {
    return {
      left: Math.max(pad, rect.left - cardW - pad),
      top: Math.max(pad, rect.top),
      bottom: 'auto',
      right: 'auto',
      transform: 'none',
    }
  }
  if (placement === 'top') {
    return {
      left: Math.max(pad, Math.min(window.innerWidth - cardW - pad, rect.left)),
      top: Math.max(pad, rect.top - 140),
      bottom: 'auto',
      right: 'auto',
      transform: 'none',
    }
  }
  // bottom
  return {
    left: Math.max(pad, Math.min(window.innerWidth - cardW - pad, rect.left)),
    top: Math.min(window.innerHeight - 160, rect.top + rect.height + pad),
    bottom: 'auto',
    right: 'auto',
    transform: 'none',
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

    // No target: place immediately (lower-left).
    if (!step.target) {
      setRect(null)
      return
    }

    const started = performance.now()
    let cancelled = false
    let intervalId = 0

    const measure = () => {
      if (cancelled) return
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
    }

    if (!measure()) {
      intervalId = window.setInterval(() => {
        if (measure()) window.clearInterval(intervalId)
      }, 100)
    }

    const onResize = () => {
      if (cancelled) return
      const found = targetRect(step.target)
      if (found) {
        setRect(found)
        setTargetGaveUp(false)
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
      setIndex(0)
      setRect(null)
      setTargetGaveUp(false)
    }
  }, [])

  // While a named target is missing, keep the card visible (lower-left); after 3s, center with no highlight.
  const style = useMemo(() => {
    if (targetGaveUp) return cardStyle(step.placement, null, true)
    if (step.target && !rect) return cardStyle('lower-left', null, false)
    return cardStyle(step.placement, rect, false)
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
            className="decay-btn"
            disabled={index === 0}
            onClick={() => setIndex((i) => Math.max(0, i - 1))}
          >
            Back
          </button>
          <button
            type="button"
            className="decay-btn decay-btn-fill"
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
