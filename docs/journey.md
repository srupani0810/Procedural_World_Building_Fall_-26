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

*How a semester of exercises turned into a town.*

---

> **Draft by Claude from the repo history. Sarah: please edit this in your own words, especially the "felt like" parts.**

## Chapter 1: starting from nothing

Classes 01 and 02 were tooling: Git and GitHub, then a React and Three.js app with an orbit camera and a slider-driven object. I had never written GLSL or built a simulation before.

## Chapter 2: the ground (Classes 03 and 04)

Noise was the first surprise. A heightfield is just a function, and layering noise and adding a hydraulic erosion pass gave believable ground. That became the terrain.

Voxels and marching cubes taught me to turn a field into a surface. I did not use voxels in the final city, but thinking in fields stayed with me and became the city fields.

## Chapter 3: paint, not geometry (Class 05)

Shaders let the GPU do the work. That became the wear shader, where decay is painted onto a building instead of modelled into it.

## Chapter 4: a city is a stack

Gingold's idea of a city as layered grids gave the project its shape: terrain, roads, access, land use, each derived from the one below. That is the structure on the [generation page](generation.md). Replacing randomness with hashed ids and seeded noise was just as important, because it made every bug reproducible, so I could fix it.

## Chapter 5: what went wrong

- **Walls warped.** Early weathering bent walls into lattices. I reversed it: mass stays mass, and wear is surface and rust only. Fire-escape geometry and brick coursing read as stray diagonal lines, so I paused both.
- **Detail flickered.** Thresholds sat right at the default zoom, and fine window patterns aliased. I moved them so the default view is calm and detail arrives only when you zoom in.
- **Reclaimed looked like fog.** It first read pale and grey instead of overtaken. Fog distance and the palette were both wrong, so I darkened the palette and pushed the fog out.
- **Roads looked choppy.** Each road was sampled coarsely and curbs overlapped at junctions. Smoothing passes and junction trimming fixed it.
- **Jump In did not work.** A slope check blocked every step on a road, and the ground poked through the street. Both are fixed, but street-level detail is still the weakest part of the project.
- **Phase 2 is unfinished.** Some panels still say "Not available" where features were planned but not built.

## Chapter 6: the journey in screenshots

Pulled from my own screenshots over the semester, in order.

| | | |
| :-: | :-: | :-: |
| <img src="images/journey/01-noise-heightfield.jpg" width="260" /><br />**Sep 9** Noise heightfield | <img src="images/journey/02-erosion-height-colour.jpg" width="260" /><br />**Sep 9** Height colouring + erosion | <img src="images/journey/03-voxel-terrain.jpg" width="260" /><br />**Sep 29** Voxel terrain |
| <img src="images/journey/04-marching-cubes.jpg" width="260" /><br />**Sep 30** Marching cubes | <img src="images/journey/05-first-fog-ground.jpg" width="260" /><br />**Oct 12** First fog + ground | <img src="images/journey/06-first-buildings.jpg" width="260" /><br />**Oct 14** First buildings |
| <img src="images/journey/07-tower-cluster.jpg" width="260" /><br />**Oct 14** Tower cluster | <img src="images/journey/08-weathering-pass.jpg" width="260" /><br />**Oct 28** First weathering pass | <img src="images/journey/09-first-decay-city.jpg" width="260" /><br />**Nov 1** First DECAY city |
| <img src="images/journey/10-street-blocks.jpg" width="260" /><br />**Nov 4** Street blocks | <img src="images/journey/11-title-screen.jpg" width="260" /><br />**Nov 4** DECAY title screen | <img src="images/journey/13-cream-illustration-palette.jpg" width="260" /><br />**Nov 29** Cream Illustration palette |
| <img src="images/journey/14-road-lattice-overview.jpg" width="260" /><br />**Nov 29** Road lattice overview | <img src="images/journey/15-claim-mode-topdown.jpg" width="260" /><br />**Nov 30** Claim mode, top-down | <img src="images/journey/16-claim-mode-street.jpg" width="260" /><br />**Dec 1** Claim mode, street |
| <img src="images/journey/17-plot-grid-overlay.jpg" width="260" /><br />**Dec 1** Plot grid overlay | | |



## Chapter 7: where I ended up

A deterministic town that ages from the outside in over 48 seconds, keeps every shell standing, and can be added to but never cleared, with a debug system that lets me explain any building's stage and land use from its rule trace.

**Next:** what was written with AI help is in [AI and asset disclosure](disclosure.md).
