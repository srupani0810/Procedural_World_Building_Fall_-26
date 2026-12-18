<p align="center"><a href="../../README.md">← Back to README</a></p>

<p align="center">
  <img src="../images/banners/weeks.svg" width="900" alt="Weekly Progress" />
</p>

# Weekly progress

*Before there was a town, there were five classes. Each one added a tool, and each tool ended up somewhere in DECAY: noise became the ground, fields became the city, and shaders became the wear.*

---

## Class 01: Intro

The first class set the frame for the semester: what procedural content generation is, a microscope-style worldbuilding exercise, and the tools we would work with, starting with Git and GitHub. For me, this week was setup. I made the repository, added a `.gitignore`, made my first commits and started a planning and prompt log that I kept through the whole project.

## Class 02: Web tools, React and Three.js

This class was the traditional web stack (HTML, CSS and JavaScript) and then the one we would build in: a React app with Three.js. I built a canvas with an orbit camera, an object in the centre, live sliders, and a first pass at a style-guide UI. Nothing here looked like a town yet, but this app shell is the one DECAY still runs in.

## Class 03: Noise field and simulations

The first assignment: a 3D grid in the viewport, a 2D view of a noise equation, noise applied to the grid, and slider controls for noise and resolution, with extensions like layered noise and blending. I built 3D and 2D tabs, a heightfield, a hydraulic erosion simulation on the 2D map, and blue-to-red height colouring on the 3D mesh.

**How it became DECAY:** this is the terrain. The same layered noise and erosion shape the land the town is built on.

| | | |
| :-: | :-: | :-: |
| <img src="../images/journey/01-noise-heightfield.jpg" width="260" /><br />**Sep 9** Noise heightfield | <img src="../images/journey/02-erosion-height-colour.jpg" width="260" /><br />**Sep 9** Height colouring + erosion |  |

## Class 04: Voxels

This class covered geographic data, voxels and terraforming. I added a Voxels tab fed from the shared 3D field, a grid-to-Marching-Cubes switch with an interactive mode, interface changes, tooltips and gradient mapping.

**How it became DECAY:** I did not use voxels in the final city, but the habit of thinking in fields carried over. The city fields (centrality, road access, flatness) are the same idea, a value stored everywhere on a grid.

| | | |
| :-: | :-: | :-: |
| <img src="../images/journey/03-voxel-terrain.jpg" width="260" /><br />**Sep 29** Voxel terrain | <img src="../images/journey/04-marching-cubes.jpg" width="260" /><br />**Sep 30** Marching cubes |  |

## Class 05: Shaders

The second assignment: shader studies that show what shaders can do for a simulation, with a reason for each strategy and a section in the app to swap shader approaches. I worked in GLSL and wrote the technical implementation.

**How it became DECAY:** this is the wear shader. Instead of modelling a worn building, a shader paints grime, rust and chalk onto the same mesh, which is how decay stays a surface process and never destroys a building. The first weathering pass, below, is where it started to show.

| | | |
| :-: | :-: | :-: |
| <img src="../images/journey/08-weathering-pass.jpg" width="260" /><br />**Oct 28** First weathering pass |  |  |

---

## From exercises to a town

After Class 05 the exercises stopped and the project took over. The screenshots below, in order, show how the tools above were put to work in my final project.

### October: ground and first buildings

The terrain from Class 03 got fog and a ground colour, and then the first buildings stood on it. Towers followed, and then the first weathering pass.

| | | |
| :-: | :-: | :-: |
| <img src="../images/journey/05-first-fog-ground.jpg" width="260" /><br />**Oct 12** First fog + ground | <img src="../images/journey/06-first-buildings.jpg" width="260" /><br />**Oct 14** First buildings | <img src="../images/journey/07-tower-cluster.jpg" width="260" /><br />**Oct 14** Tower cluster |

### November: a town with streets

The first DECAY city appeared on November 1. Streets divided it into blocks, and a title screen gave it a front door. By the end of the month I changed the colours to the cream Illustration palette and rebuilt the roads as a lattice.

| | | |
| :-: | :-: | :-: |
| <img src="../images/journey/09-first-decay-city.jpg" width="260" /><br />**Nov 1** First DECAY city | <img src="../images/journey/10-street-blocks.jpg" width="260" /><br />**Nov 4** Street blocks | <img src="../images/journey/11-title-screen.jpg" width="260" /><br />**Nov 4** DECAY title screen |
| <img src="../images/journey/13-cream-illustration-palette.jpg" width="260" /><br />**Nov 29** Cream Illustration palette | <img src="../images/journey/14-road-lattice-overview.jpg" width="260" /><br />**Nov 29** Road lattice overview |  |

### Late November and December: someone returns

With the town aging, I turned to Phase 2: claiming lots, seeing the plot grid, and standing in the street.

| | | |
| :-: | :-: | :-: |
| <img src="../images/journey/15-claim-mode-topdown.jpg" width="260" /><br />**Nov 30** Claim mode, top-down | <img src="../images/journey/16-claim-mode-street.jpg" width="260" /><br />**Dec 1** Claim mode, street | <img src="../images/journey/17-plot-grid-overlay.jpg" width="260" /><br />**Dec 1** Plot grid overlay |
