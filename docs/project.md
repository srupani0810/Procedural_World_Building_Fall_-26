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
> **Read next:** [How the city is generated](generation.md)

# The project

The premise, the three rules, and how the system is organised.

---

DECAY is abandonment under deindustrialization, imagined as a **future** condition: rapid automation and AI make human labor, and the upkeep that came with it, surplus to production. Buildings are vacated gradually, not on one shutdown day. The full position paper is [Planning/DECAY.md](../Planning/DECAY.md).

| Rule | Meaning | Where it is enforced |
| :-: | :--- | :--- |
| **01 · Absence, not disaster** | Upkeep stops, one lot at a time. Nothing explodes. | Wear is surface and material first (stain, chalk, rust). Structural failure is late and sparse. |
| **02 · Never fully discarded** | Shells stay legible. Late stages stain, open and mark them. | Reclaimed is pressure and absorption on the shell, never deletion. Shader voids are capped and local. |
| **03 · You only add** | Claim empty lots and stack stories. Nothing can be cleared or restored. | `claims.ts` and the Demo Agent only append. |

A fourth, unwritten rule runs under all three: **no random numbers**. Anything that looks like variation comes from a hash of a stable id (for example `vacateNoise01(plotId)` in `timeline.ts`) or from seeded value noise, so the same seed always gives the same town.
