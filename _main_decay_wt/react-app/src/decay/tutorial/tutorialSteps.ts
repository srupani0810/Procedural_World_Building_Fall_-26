/**
 * DECAY walkthrough steps — data only.
 * Kept separate so chrome restores cannot wipe the sequence.
 *
 * Guided (Watch the timeline): 8 cards shown before the timeline plays.
 * Phase2 direct (Skip to Phase 2): 5 cards on the emptied city.
 */

export type TutorialFlow = 'guided' | 'phase2Direct'

export type TutorialStep = {
  id: string
  title: string
  body: string
  /** data-tour value; null = no highlight */
  target: string | null
  placement: 'left' | 'right' | 'top' | 'bottom' | 'lower-left'
}

/** Flow 1 — Watch the timeline · 48s (counter N / 8). All before playback. */
export const GUIDED_STEPS: TutorialStep[] = [
  {
    id: 'grown',
    title: 'A city grown from rules.',
    body: 'Roads, plots and buildings come from one seed.',
    target: null,
    placement: 'lower-left',
  },
  {
    id: 'stages',
    title: 'Four stages.',
    body: 'New, settled, abandoned, reclaimed.',
    target: 'stage-chart',
    placement: 'top',
  },
  {
    id: 'absence',
    title: 'Absence, not disaster.',
    body: 'Nothing explodes. Industry and the outer plots empty first.',
    target: 'absence-clock',
    placement: 'right',
  },
  {
    id: 'shells',
    title: 'Nothing is thrown away.',
    body: 'Shells stay. Late stages stain, board and open them.',
    target: 'stage-label',
    placement: 'right',
  },
  {
    id: 'timeline',
    title: 'The timeline.',
    body: 'Press Done and the city plays through 48 seconds, from new to abandoned to reclaimed. Then Phase 2 begins.',
    target: 'timeline-panel',
    placement: 'right',
  },
  {
    id: 'phase2',
    title: 'Phase 2: adoption.',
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
