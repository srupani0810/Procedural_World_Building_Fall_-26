/**
 * DECAY walkthrough tutorial — overlay only. Never blocks the 3D view.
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

const STORAGE_KEY = 'decay-tutorial-seen'

export function readTutorialSeen(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

export function writeTutorialSeen(seen: boolean) {
  try {
    if (seen) window.localStorage.setItem(STORAGE_KEY, '1')
    else window.localStorage.removeItem(STORAGE_KEY)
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
): CSSProperties {
  const pad = 14
  const cardW = 300
  if (!rect) {
    return { left: pad, bottom: pad, top: 'auto', right: 'auto' }
  }
  if (placement === 'lower-left') {
    return { left: pad, bottom: pad, top: 'auto', right: 'auto' }
  }
  if (placement === 'right') {
    return {
      left: Math.min(window.innerWidth - cardW - pad, rect.left + rect.width + pad),
      top: Math.max(pad, rect.top),
      bottom: 'auto',
      right: 'auto',
    }
  }
  if (placement === 'left') {
    return {
      left: Math.max(pad, rect.left - cardW - pad),
      top: Math.max(pad, rect.top),
      bottom: 'auto',
      right: 'auto',
    }
  }
  if (placement === 'top') {
    return {
      left: Math.max(pad, Math.min(window.innerWidth - cardW - pad, rect.left)),
      top: Math.max(pad, rect.top - 140),
      bottom: 'auto',
      right: 'auto',
    }
  }
  // bottom
  return {
    left: Math.max(pad, Math.min(window.innerWidth - cardW - pad, rect.left)),
    top: Math.min(window.innerHeight - 160, rect.top + rect.height + pad),
    bottom: 'auto',
    right: 'auto',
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
  const cardRef = useRef<HTMLDivElement>(null)
  const steps = DECAY_TUTORIAL_STEPS
  const step = steps[index] ?? steps[0]!
  const last = index >= steps.length - 1

  useEffect(() => {
    if (!open) setIndex(0)
  }, [open])

  useLayoutEffect(() => {
    if (!open) return
    const measure = () => setRect(targetRect(step.target))
    measure()
    const id = window.setInterval(measure, 400)
    window.addEventListener('resize', measure)
    return () => {
      window.clearInterval(id)
      window.removeEventListener('resize', measure)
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
        writeTutorialSeen(true)
        onClose('skip')
        return
      }
      if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault()
        if (last) {
          writeTutorialSeen(true)
          onClose('done')
        } else setIndex((i) => i + 1)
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

  const style = useMemo(() => cardStyle(step.placement, rect), [step.placement, rect])
  const highlight = step.target ? rect : null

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
              if (last) {
                writeTutorialSeen(true)
                onClose('done')
              } else setIndex((i) => i + 1)
            }}
          >
            {last ? 'Done' : 'Next'}
          </button>
          <button
            type="button"
            className="decay-tutorial-skip"
            onClick={() => {
              writeTutorialSeen(true)
              onClose('skip')
            }}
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
