/**
<<<<<<< Updated upstream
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

const CARD_W = 340
const CARD_H_EST = 200
/** Clear of .decay-left (12 + 268) + gap — card sits over the 3D view. */
const LEFT_CLEAR = 296
/** Clear of .decay-right Process Log (12 + 280) + gap. */
const RIGHT_CLEAR = 308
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

function chartTop(): number | null {
  try {
    const el = document.querySelector('[data-tour="stage-chart"]')
    if (!el) return null
    const r = el.getBoundingClientRect()
    return r.height >= 2 ? r.top : null
  } catch {
    return null
  }
}

/** Keep the card in the 3D band: right of left panels, left of Process Log, above the chart. */
function clampOverView(left: number, top: number, avoid: Rect | null): CSSProperties {
  const maxLeft = Math.max(LEFT_CLEAR, window.innerWidth - RIGHT_CLEAR - CARD_W)
  let l = Math.min(maxLeft, Math.max(LEFT_CLEAR, left))
  const ct = chartTop()
  const maxBottom = ct != null ? ct - 40 : window.innerHeight - PAD
  let t = Math.max(PAD, Math.min(top, maxBottom - CARD_H_EST))

  // Nudge off the highlighted target if we still overlap it.
  if (avoid) {
    const card = { left: l, top: t, right: l + CARD_W, bottom: t + CARD_H_EST }
    const hit = {
      left: avoid.left,
      top: avoid.top,
      right: avoid.left + avoid.width,
      bottom: avoid.top + avoid.height,
    }
    const overlaps =
      card.left < hit.right + PAD &&
      card.right > hit.left - PAD &&
      card.top < hit.bottom + PAD &&
      card.bottom > hit.top - PAD
    if (overlaps) {
      // Prefer sitting to the right of the left column / target.
      l = Math.min(maxLeft, Math.max(LEFT_CLEAR, hit.right + PAD))
      if (
        l < hit.right + PAD &&
        t < hit.bottom + PAD &&
        t + CARD_H_EST > hit.top - PAD
      ) {
        t = Math.min(maxBottom - CARD_H_EST, hit.bottom + PAD)
      }
    }
  }

  return { left: l, top: t, bottom: 'auto', right: 'auto' }
}

/** Default: bottom center-right of the 3D view, ~40 px above the stage chart. */
function defaultCardStyle(): CSSProperties {
  const maxLeft = Math.max(LEFT_CLEAR, window.innerWidth - RIGHT_CLEAR - CARD_W)
  const left = Math.min(maxLeft, Math.max(LEFT_CLEAR, window.innerWidth * 0.52))
  const ct = chartTop()
  const top =
    ct != null
      ? Math.max(PAD, ct - 40 - CARD_H_EST)
      : Math.max(PAD, window.innerHeight - CARD_H_EST - 140)
  return clampOverView(left, top, null)
}

function cardStyle(
  placement: TutorialStep['placement'],
  rect: Rect | null,
): CSSProperties {
  // Missing / off-screen target → centered over the 3D view (not over left panels).
  if (!rect) return defaultCardStyle()

  const targetOnLeft = rect.left + rect.width < LEFT_CLEAR + 40

  if (placement === 'lower-left') {
    return defaultCardStyle()
  }

  // Left-column targets (Play, Absence Clock, etc.): card to the right of that column.
  if (targetOnLeft || placement === 'right') {
    return clampOverView(LEFT_CLEAR, Math.max(PAD, rect.top), rect)
  }

  if (placement === 'left') {
    return clampOverView(rect.left - CARD_W - PAD, Math.max(PAD, rect.top), rect)
  }

  if (placement === 'top') {
    return clampOverView(
      Math.max(LEFT_CLEAR, rect.left + rect.width * 0.5 - CARD_W * 0.5),
      Math.max(PAD, rect.top - CARD_H_EST - PAD),
      rect,
    )
  }

  // bottom — still keep clear of left panels / process log / chart
  return clampOverView(
    Math.max(LEFT_CLEAR, rect.left + rect.width * 0.5 - CARD_W * 0.5),
    rect.top + rect.height + PAD,
    rect,
  )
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
=======
 * Compatibility re-export — tutorial lives in ./tutorial/.
 */
export {
  DecayTutorial,
  TutorialReplayChip,
  DECAY_TUTORIAL_STEPS,
  GUIDED_STEPS,
  PHASE2_DIRECT_STEPS,
  stepsForFlow,
  type TutorialStep,
  type TutorialFlow,
} from './tutorial/index.ts'
>>>>>>> Stashed changes
