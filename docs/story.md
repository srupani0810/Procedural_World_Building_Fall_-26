<p align="center"><a href="../README.md">← Back to README</a></p>

<p align="center">
  <img src="images/banners/story.svg" width="900" alt="The Story" />
</p>

> **At a glance**
>
> **This page:** The narrative of DECAY: a future town whose industry is automated away, how it empties, and what you are allowed to do in it.
>
> **The key idea:** The work leaves, the buildings stay, and the only thing you can do is add care.
>
> **Read next:** [The project: how the city is built and how it decays](how-it-works.md#part-3-letting-it-decay)

# The story of DECAY

*A town after deindustrialization, and what you are allowed to do in it.*

---

## The premise

DECAY is set in the **future**, not in a remembered Rust Belt. Robots, machine learning and smart manufacturing have raised output per worker so far that the town's industry no longer needs most of its people. Nobody is fired in a single day and nothing explodes. The work simply thins out, and the care that came with the work goes with it: the repairs, the sweeping, the paint, the person who knew which roof leaked.

What stays behind is the **shell**. The building does not vanish when the labor does. It stays legible as infrastructure, evidence of what was extracted and discarded, while time works on it.

Three rules keep the story honest:

1. **Absence, not disaster.** There is no storm, war or collapse event. The only clock is upkeep that is no longer supplied.
2. **Never fully discarded.** Even the last stage is a building altered by neglect, not a building deleted.
3. **You only add.** Nobody can demolish, restore or clear anything, including you.

```mermaid
flowchart LR
  A["A working town<br/>New"] --> B["Care thins<br/>Settled"]
  B --> C["Care is gone<br/>Abandoned"]
  C --> D["Weather and ground press in<br/>Reclaimed"]
  D --> E["Someone returns<br/>Phase 2: you add"]
```

---

## Phase 1: the town empties (0 to 48 seconds)

You watch a 48-second timeline of one town. It starts with every lot held and lit. There is no villain and no single cause. Each building carries its own clock, and the clocks do not agree.

**Who goes first.** Lots at the rim, on steep ground, or small in size lose their upkeep earliest. Industry goes with them. The dense core lingers, and about one in seven core homes is still holding on at 48 seconds. Because the order comes from rules about position, you can read why a street empties before the next one. There is no hidden dice roll.

**The four stages** a building passes through:

| Stage | What you see | What it means in the story |
| :-- | :-- | :-- |
| **New** | Clean walls, windows lit | The work is still here, so the care is too. |
| **Settled** | Chalking paint, soot, mild staining | The place is lived in, and the maintenance is slipping. |
| **Abandoned** | Water stains, rust bleeding from metal, missing panes | The enclosure has failed. Weather is entering. |
| **Reclaimed** | The darkest palette, sparse debris, a few openings | Weather and ground press on the shell. It is still standing. |

The order follows how real vacant buildings fail: the roof and windows go first, then water, then surface and material decay, and only after years does any structure give way. Nothing collapses for effect.

**Growth never stops completely.** While some lots empty, others still hold. Care has not disappeared from the world. It has moved somewhere else, and that unevenness is the point of the story.

By 48 seconds the town is a **mix**: lit, thinning, vacated and reclaimed lots side by side. It is never a ruin tableau where everything fell at once.

---

## Phase 2: adoption (you add to what remains)

When the clock ends, the town does not reset. Phase 2 starts from wherever each lot landed, and the aging keeps going. **You** arrive as the first act of care in a long time.

You are not an owner restoring a property, and you are not a developer clearing land. You are **attention returning to a town**. What you can do is add:

- **Claim a lot.** A claim starts at one story and counts as new. It joins the same slow, staggered ageing as everything else, so your lot will not stay pristine forever either.
- **Stack a story.** While a lot you claimed is still new, you can add floors, one at a time, up to a limit in the panel.
- **Adopt a shell.** An abandoned building can take new uses on its floor bands, such as a market hall on the ground floor and loft homes above. This is shown only by light: warm windows, boards off, less grime. The building's shape does not change.
- **Claim by rule.** The system claims the abandoned shells nearest the centre first and spreads outward, to show adoption as a pattern, not a one-off.
- **Let the Demo Agent play.** A rule-driven agent (seed 6197, 18 placements, one action every 2.5 seconds) does the same thing without you, so the process can be demonstrated and repeated exactly.

### What a building becomes

The reuse follows what the building was built for:

| The shell was | It can become |
| :-- | :-- |
| Factory | Maker space, artist studios, community workshop |
| Warehouse | Market hall, storage co-op, loft housing |
| Heavy plant | Salvage yard, solar and energy hub |
| Tenement or walk-up | Shared housing, community kitchen |
| Row house | Family home, home repair |
| Corner shop or main block | Pop-up market, clinic, school room |
| Civic building | Community centre |
| Rail yard | Market, freight depot |

The default use comes from how central the lot is, how close it is to a main road, and its size.

---

## How you interact with the town

| You can | You cannot |
| :-- | :-- |
| Claim an empty lot | Demolish anything |
| Add stories to your own new lots | Repair or restore a decayed building |
| Give an abandoned shell new uses | Erase a shell or turn it back into open land |
| Watch the rules decide and read the log | Stack someone else's building, or your own once it has aged past new |
| Walk the streets in Jump In | Stop the clock |

Everything you do is **add-only**. The town you leave is the town you found with more care in it, and the old shells are still standing among the new lights.

Every action is also explained. The process log names the rule behind each stage flip and each placement, and the debug layers show the fields behind each decision. The story is meant to be checkable: you should be able to say why one street emptied first, in one sentence, from something you can see.

---

## What the story is arguing

- **Decay is a process, not a look.** It is a value on each lot that tracks missing upkeep, so a building is wearing out because no one is caring for it, not because a filter was applied.
- **Loss is specific.** What left was industrial use and the maintenance labor that came with it. The shell is what that withdrawal left behind.
- **Care is the only intervention.** The one thing you can do is add care, and even that ages in turn.
- **Nothing is cleaned away.** The reclaimed town is not healed land. It is a town in which the past is still standing, and the new work has to live with it.

*Source brief: [Planning/DECAY.md](../Planning/DECAY.md). Mechanics and parameters: [The project: how the city is built and how it decays](how-it-works.md#part-3-letting-it-decay).*
