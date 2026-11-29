/**
 * DECAY walkthrough steps — data only.
 * Kept separate so chrome restores cannot wipe the sequence.
 *
 * Guided (Watch the timeline): 8 cards — 5 timeline-tied + 3 Phase 2.
 * Phase2 direct (Skip to Phase 2): 5 cards, no timeline.
 */

export type TutorialFlow = 'guided' | 'phase2Direct'

export type TutorialStep = {
  id: string
  title: string
  body: string
  /** data-tour value; null = no highlight */
  target: string | null
  placement: 'left' | 'right' | 'top' | 'bottom' | 'lower-left'
  /**
   * Guided timeline: appear once when timelineT crosses this second.
   * Undefined = manual Next (Phase 2 segment / phase2Direct).
   */
  atTime?: number
}

/** Flow 1 — Watch the timeline · 48s (counter N / 8). */
export const GUIDED_STEPS: TutorialStep[] = [
  {
    id: 'grown',
    title: 'A city grown from rules.',
    body: 'Roads, plots and buildings come from one seed.',
    target: null,
    placement: 'lower-left',
    atTime: 0,
  },
  {
    id: 'stages',
    title: 'Four stages.',
    body: 'New, settled, abandoned, reclaimed.',
    target: 'stage-chart',
    placement: 'top',
    atTime: 6,
  },
  {
    id: 'absence',
    title: 'Absence, not disaster.',
    body: 'Nothing explodes. Industry and the outer plots empty first.',
    target: 'absence-clock',
    placement: 'right',
    atTime: 16,
  },
  {
    id: 'shells',
    title: 'Nothing is thrown away.',
    body: 'Shells stay. Late stages stain, board and open them.',
    target: 'stage-label',
    placement: 'right',
    atTime: 30,
  },
  {
    id: 'empty',
    title: 'The city is empty. Now it\'s yours.',
    body: 'Absence finished its work. What remains is still standing — ready for a second use.',
    target: null,
    placement: 'lower-left',
    atTime: 46,
  },
  {
    id: 'phase2',
    title: 'Phase 2, adoption.',
    body: 'The city is empty. Someone moves back in. You decide how.',
    target: 'phase2-label',
    placement: 'right',
  },
  {
    id: 'claim',
    title: 'Claim a building.',
    body: 'Turn on Claim mode and click an empty building to give it a use. Click again to stack another use on the next floor. You can only add. Never demolish.',
    target: 'claim-mode',
    placement: 'bottom',
  },
  {
    id: 'claim-rule',
    title: 'Claim by rule.',
    body: 'Or let the city choose. Adoption spreads outward from the center.',
    target: 'claim-by-rule',
    placement: 'bottom',
  },
]

/** Flow 2 — Skip to Phase 2 (counter N / 5). */
export const PHASE2_DIRECT_STEPS: TutorialStep[] = [
  {
    id: 'arrive',
    title: 'You\'re arriving after the absence.',
    body: 'This city was grown from rules, then emptied unevenly. Nothing exploded. Upkeep just stopped.',
    target: null,
    placement: 'lower-left',
  },
  {
    id: 'stages-end',
    title: 'Four stages.',
    body: 'Every building ended up new, settled, abandoned or reclaimed. The chart shows where they all ended.',
    target: 'stage-chart',
    placement: 'top',
  },
  {
    id: 'phase2',
    title: 'Phase 2, adoption.',
    body: 'The city is empty. Someone moves back in. You decide how.',
    target: 'phase2-label',
    placement: 'right',
  },
  {
    id: 'claim',
    title: 'Claim a building.',
    body: 'Turn on Claim mode and click an empty building to give it a use. Click again to stack another use on the next floor. You can only add. Never demolish.',
    target: 'claim-mode',
    placement: 'bottom',
  },
  {
    id: 'claim-rule',
    title: 'Claim by rule.',
    body: 'Or let the city choose. Adoption spreads outward from the center.',
    target: 'claim-by-rule',
    placement: 'bottom',
  },
]

/** @deprecated — use GUIDED_STEPS */
export const DECAY_TUTORIAL_STEPS = GUIDED_STEPS

export function stepsForFlow(flow: TutorialFlow): TutorialStep[] {
  return flow === 'phase2Direct' ? PHASE2_DIRECT_STEPS : GUIDED_STEPS
}

/** First guided step index whose atTime <= t (and has atTime). */
export function guidedTimelineIndexAt(t: number): number {
  let idx = 0
  for (let i = 0; i < GUIDED_STEPS.length; i++) {
    const at = GUIDED_STEPS[i]!.atTime
    if (at == null) break
    if (t + 1e-4 >= at) idx = i
  }
  return idx
}

export const GUIDED_PHASE2_START = GUIDED_STEPS.findIndex((s) => s.atTime == null)
