<p align="center">
  <img src="assets/banner.svg" width="900" alt="DECAY: what stays standing after the upkeep stops." />
</p>

<h1 align="center">DECAY</h1>

<p align="center">
  <strong>What stays standing after the upkeep stops.</strong>
</p>

<p align="center">
  Procedural World Building · DESIGN 6197 · Fall 2026<br />
  Sarah Rupani · Three.js · React · TypeScript
</p>

<p align="center">
  <a href="docs/final.md"><strong>Final Demo</strong></a>
  ·
  <a href="docs/run-it.md"><strong>Run It</strong></a>
  ·
  <a href="docs/weeks/README.md"><strong>Weekly Progress</strong></a>
</p>

---

<p align="center"><strong>About</strong></p>

DECAY is a procedural city that grows a working industrial town from rules, lets it empty out unevenly over 48 seconds, then lets you (or a rule-driven agent) add new lots into what remains. Every output is a deterministic function of a seed and named parameters. There is no `Math.random` in the city.

> How might a town change if the upkeep stopped one lot at a time, and what would we still be able to add to what is left?

<p align="center">
  <strong>Rules</strong> &nbsp;→&nbsp; seed + parameters &nbsp;→&nbsp; <strong>city</strong> &nbsp;→&nbsp; absence clock &nbsp;→&nbsp; <strong>decay</strong> &nbsp;→&nbsp; add-only claims
</p>

<p align="center">
  <img src="docs/images/skyline-ill-0s.jpg" width="48%" alt="Illustration view at 0 s: a new town" />
  <img src="docs/images/skyline-ill-48s.jpg" width="48%" alt="Illustration view at 48 s: the same town after decay" />
  <br /><sub>The same seed at 0 s and 48 s.</sub>
</p>

> [!CAUTION]
> Nothing explodes. Nothing is erased. You only add.

---

## Explore

| Section | What’s inside |
| --- | --- |
| [Final](docs/final.md) | End-of-semester demo: Phase 1 timeline stills and the video link |
| [The project](docs/project.md) | The brief, the three rules, and the no-randomness principle |
| [How the city is generated](docs/generation.md) | Terrain, road lattice, plots, city fields, land-use quotas, typology grammar, with key parameters |
| [How decay works](docs/decay.md) | The 48 s absence clock, four stages, wear, texture vs geometry, Phase 2 adoption and the Demo Agent |
| [Rendering](docs/rendering.md) | Level of detail, Illustration view, road smoothing, Jump In street walk |
| [Debug layers](docs/debug.md) | Every overlay and readout used to check the simulations |
| [Learning journey](docs/journey.md) | Where I started, what I learned, what went wrong, where I ended up, with screenshots |
| [AI + asset disclosure](docs/disclosure.md) | What AI wrote, what was downloaded (not graded) |
| [Run it](docs/run-it.md) | Install, scripts, controls, repo map |
| [Weekly Progress](docs/weeks/README.md) | Class-by-class build log, Class 01 to 05 |
| [References](docs/references.md) | Sources and libraries |

---

**Quick links:** [Planning brief](Planning/DECAY.md) · [Decay method](Tutorials/decay_texture_vs_geometry.md) · [Tutorials](Tutorials/) · [Build reports](V3-REPORT.md) · [Source](react-app/src/decay/)

<p align="center"><sub>Built by Sarah Rupani for DESIGN 6197 · Cornell Fall 2026. Code written with AI assistance in Cursor and Claude. See <a href="docs/disclosure.md">disclosure</a>.</sub></p>
