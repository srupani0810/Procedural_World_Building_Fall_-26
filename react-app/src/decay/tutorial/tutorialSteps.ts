/**
 * DECAY walkthrough steps — data only.
 * Kept separate so chrome restores cannot wipe the sequence.
 */

export type TutorialStep = {
  id: string
  title: string
  body: string
  /** data-tour value; null = no highlight */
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
