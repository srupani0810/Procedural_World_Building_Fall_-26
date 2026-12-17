<p align="center"><a href="../README.md">← Back to README</a></p>

<p align="center">
  <img src="images/banners/journey.svg" width="900" alt="Learning Journey" />
</p>

> **At a glance**
>
> **This page:** My learning journey: where I started, what I learned, what went wrong, and where I ended up.
>
> **The key idea:** The project grew from noise and erosion exercises into a full rule-based town, and most of the learning came from what broke.
>
> **Read next:** [AI and asset disclosure](disclosure.md)

# Learning journey

Where I started, what I learned, what went wrong, and where I ended up.

---

> **Draft by Claude from the repo history. Sarah: please edit this in your own words, especially the "felt like" parts.**

**Where I started.** Class 01–02 were tooling: Git and GitHub, then a React + Three.js app with an orbit camera and a slider-driven object. I had not written GLSL or built a simulation before.

**What I learned, in order.**
- *Noise and erosion (Class 03).* A heightfield is just a function, and shaping it with layered noise and a hydraulic erosion pass gives believable ground. This became the terrain.
- *Voxels and marching cubes (Class 04).* Turning a field into a surface. I did not use voxels in the final city, but the habit of thinking in fields carried over into the city fields.
- *Shaders (Class 05).* Doing the work on the GPU. This became the wear shader, where decay is painted rather than modelled.
- *Gingold's layered-grids idea.* A city is a stack of fields (terrain, roads, access, land use), each derived from the one below. That is the structure on the [generation page](generation.md).
- *Determinism as a design tool.* Replacing randomness with hashed ids and seeded noise made bugs reproducible, so I could fix them.

**What went wrong.**
- Early weathering warped walls into lattices. I reversed it: mass stays mass, wear is surface and rust only (the "Weathering v3 visual rule" in the brief). Fire-escape geometry and brick coursing were read as stray diagonal lines, so both were paused.
- Detail popped in and out and flickered while orbiting. The cause was detail thresholds sitting right at the default zoom, with fine window and trim patterns aliasing. I moved the thresholds so the default view is calm, and detail arrives only when you zoom in.
- The Reclaimed stage first read pale and grey, like fog, rather than overtaken. Fog distance and the palette were both wrong; I darkened the palette and pushed fog out.
- Roads and sidewalks looked choppy because each edge was sampled coarsely and curbs overlapped at junctions. Smoothing passes and junction trimming fixed it.
- Jump In did not work at first: a slope check blocked every step on a road, and the ground mesh poked through the street. Both are fixed; the first-person detail is still the weakest part of the project.
- Some Phase 2 panels still say "Not available" where features were planned but not built.

### The journey in screenshots

Pulled from my own screenshots over the semester, in order.

| | | |
| :-: | :-: | :-: |
| <img src="images/journey/01-noise-heightfield.jpg" width="260" /><br />**Sep 9** Noise heightfield | <img src="images/journey/02-erosion-height-colour.jpg" width="260" /><br />**Sep 9** Height colouring + erosion | <img src="images/journey/03-voxel-terrain.jpg" width="260" /><br />**Sep 29** Voxel terrain |
| <img src="images/journey/04-marching-cubes.jpg" width="260" /><br />**Sep 30** Marching cubes | <img src="images/journey/05-first-fog-ground.jpg" width="260" /><br />**Oct 12** First fog + ground | <img src="images/journey/06-first-buildings.jpg" width="260" /><br />**Oct 14** First buildings |
| <img src="images/journey/07-tower-cluster.jpg" width="260" /><br />**Oct 14** Tower cluster | <img src="images/journey/08-weathering-pass.jpg" width="260" /><br />**Oct 28** First weathering pass | <img src="images/journey/09-first-decay-city.jpg" width="260" /><br />**Nov 1** First DECAY city |
| <img src="images/journey/10-street-blocks.jpg" width="260" /><br />**Nov 4** Street blocks | <img src="images/journey/11-title-screen.jpg" width="260" /><br />**Nov 4** DECAY title screen | <img src="images/journey/13-cream-illustration-palette.jpg" width="260" /><br />**Nov 29** Cream Illustration palette |
| <img src="images/journey/14-road-lattice-overview.jpg" width="260" /><br />**Nov 29** Road lattice overview | <img src="images/journey/15-claim-mode-topdown.jpg" width="260" /><br />**Nov 30** Claim mode, top-down | <img src="images/journey/16-claim-mode-street.jpg" width="260" /><br />**Dec 1** Claim mode, street |
| <img src="images/journey/17-plot-grid-overlay.jpg" width="260" /><br />**Dec 1** Plot grid overlay | | |


**Where I ended up.** A deterministic town that ages from the outside in over 48 seconds, keeps every shell standing, and can be added to but never cleared, with a debug system that lets me explain any building's stage and land use from its rule trace.
