<p align="center"><a href="../README.md">← Back to README</a></p>

<p align="center">
  <img src="images/banners/project.svg" width="900" alt="The Project" />
</p>

> **At a glance**
>
> **This page:** The brief behind the project: what DECAY argues, the three rules, and the no-randomness principle.
>
> **The key idea:** Decay here means abandonment under deindustrialization. It happens through absence of upkeep, never through disaster.
>
> **Read next:** [How the city is built and how it decays](how-it-works.md#part-1-building-the-town)

# The project

*Why this town exists, and the three rules it lives by.*

---

## The idea

Picture a town where the factories still stand, but the people have been needed less and less. Robots, machine learning and smart manufacturing make each worker so productive that most of the town's labor becomes surplus. Nobody is fired on one dramatic day. Buildings are vacated gradually, one lot at a time, and the upkeep that came with the work leaves with it.

DECAY is that **future** condition, built as a simulation. It is not a remembered Rust Belt. The full position paper is [Planning/DECAY.md](../Planning/DECAY.md), and [the story](story.md) tells it from the town's side.

## Three rules

Every choice in the project comes back to three rules.

| Rule | In the story | How the code enforces it |
| :-: | :--- | :--- |
| **01 · Absence, not disaster** | Upkeep stops, one lot at a time. Nothing explodes. | Wear is surface and material first (stain, chalk, rust). Structural failure is late and sparse. |
| **02 · Never fully discarded** | The shells stay readable. Late stages stain, open and mark them. | Reclaimed means pressure and absorption on the shell, never deletion. Shader voids are capped and local. |
| **03 · You only add** | You can claim empty lots and stack stories. You cannot clear or restore anything. | `claims.ts` and the Demo Agent only append. |

## The rule underneath

A fourth, unwritten rule runs under all three: **no random numbers**. Anything that looks like variation comes from a hash of a stable id (for example `vacateNoise01(plotId)` in `timeline.ts`) or from seeded value noise. The same seed always gives the same town, which is what lets every result be explained.

**Next:** see how the town is built in [How the city is built and how it decays](how-it-works.md#part-1-building-the-town).
