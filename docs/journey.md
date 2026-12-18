<p align="center"><a href="../README.md">← Back to README</a></p>

<p align="center">
  <img src="images/banners/journey.svg" width="900" alt="Learning Journey" />
</p>

# Learning journey

*How a semester of exercises turned into a town.*

---

## Where did I start?

I started with the tools, not the idea. Classes 01 and 02 were Git and GitHub, then a React and Three.js app with an orbit camera and a slider-driven object. I had never written GLSL or built a simulation before.

My concept was slow to start. I knew I wanted to say something about abandonment, but I struggled to work out how to **showcase an idea procedurally**. A picture of a decayed building is easy to make. A system that *produces* decay from rules, and that someone can read and question, is much harder. I also struggled to **grow the narrative**: what happens to this town, who is in it, and what is the viewer allowed to do?

For the first weeks the project was exercises. In September it was a noise heightfield and an erosion pass, then voxels and marching cubes. The first buildings did not appear until mid-October, and the first weathering pass came at the end of that month. The first real DECAY city arrived on November 1. The [screenshots below](#the-journey-in-screenshots) show that slow start.

What finally gave the idea somewhere to stand was writing it down as rules. Decay would be absence, not disaster. Shells would never be fully discarded. The only thing a person could do was add. Once those were fixed, the questions that had felt too big (what does the town do, what can the viewer do) had answers, and each one could be built as a procedure.

## What did I learn?

Above all, I learned what it means to **create procedurally**. Making one good-looking thing is not the same as writing the rules that make a thousand of them, and then being able to explain each one.

Every week's lesson was a stepping tool. None of them was the project, but each one became something I could use, and by the end I was using them together as a **creative director** for my final project: deciding what the town should say, then choosing which tool could say it.

- **Noise and erosion (Class 03).** A heightfield is just a function. Layering noise and adding a hydraulic erosion pass gave believable ground, which became the terrain.
- **Voxels and marching cubes (Class 04).** I learned to turn a field into a surface. I did not use voxels in the final city, but thinking in fields stayed with me and became the city fields.
- **Shaders (Class 05).** The GPU can do the work. That became the wear shader, where decay is painted onto a building instead of modelled into it.
- **A city is a stack of layers.** Gingold's idea of layered grids gave the project its shape: terrain, roads, access, land use, each derived from the one below. See the [project page](how-it-works.md#part-2-building-the-town).
- **Determinism is a design tool.** Replacing randomness with hashed ids and seeded noise made every bug reproducible, so I could fix it.

### Creating with purpose, not just creating

The biggest lesson was not a technique. The goal is not only to create. It is to create **with purpose**, and to have an answer to *why* I made something the way I did.

For this project, that meant being able to say why one street empties before the next, why a lot is housing and not industry, and why a building looks stained and not broken. Every one of those answers comes from a rule I can point to, and the debug layers exist so I can show the reason. If I could not answer "why", the thing did not belong in the project.

It also meant **not giving up entire control to my AI**. AI helped write much of the code (see the [disclosure](disclosure.md)), and it could produce something that looked right very quickly. But the idea, the three rules and the decisions about what the town should do and what the viewer may do had to be mine. When something looked good but I could not explain it, I treated that as a sign to slow down, not to accept it. The AI was a tool in my hands, in the same way noise, voxels and shaders were.

### Asking the AI questions and writing it down

I learned to use my AI as someone to question, not just something to give orders to. I kept asking it things I did not understand, and I kept picking at its answers until I could explain them myself.

I also learned to turn those conversations into **markdown files**, so what I learned did not disappear into a chat. I asked my AI to write tutorials and planning pages for me, and then I linked them to the project so they stay with the work:

- **Tutorials, written to teach me each tool:** [Git and GitHub](../Tutorials/Git%20%2B%20GitHub%20101.md), [React](../Tutorials/React%20101.md), [Three.js and React resources](../Tutorials/Three.js%20%2B%20React%20resources.md), [Noise](../Tutorials/Noise.md), [Voxels](../Tutorials/Voxels.md), [Shaders](../Tutorials/Shaders.md), [UI and UX terms](../Tutorials/UI-UX%20terms.md), [Firebase](../Tutorials/firebase.md), and [decay: texture versus geometry](../Tutorials/decay_texture_vs_geometry.md).
- **Planning pages, written to decide what to build:** [Planning](../Planning/Planning.md), [City Morphology](../Planning/City%20Morphology.md), [Controls](../Planning/Controls.md), [Planning Voxel](../Planning/Planning%20Voxel.md), and a [prompt log](../Planning/Prompts.md) of what I asked and why.

The most important one is the [DECAY brief](../Planning/DECAY.md). I asked my AI to have a **conversation with me** to build it, instead of asking it to write the brief for me. Its questions made me say what I actually meant, and the answers became the document. That is how I learned what I wanted my concept and my narrative to be. The brief is the reason every rule in the project can be traced back to a decision of mine.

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

## What went wrong?

### The tool and the rabbit hole

I built most of the project in Cursor. Along the way I learned from my peers that Cursor was probably not the best choice for the graphics. Most of them switched to Claude, and I wish I had done the same.

The cost showed up in the look and the narrative. I had a clear picture of how the town should look and what it should say, and I could not get there in a few steps. A small detail, such as how a wall should stain or how a street should read, could send me into a **prompting rabbit hole** with my AI for hours. The smallest change cost the most time, and the time came out of the parts of the project that mattered more.

### Specific problems along the way

- **Walls warped.** Early weathering bent walls into lattices. I reversed it: mass stays mass, and wear is surface and rust only. Fire-escape geometry and brick coursing read as stray diagonal lines, so I paused both.
- **Detail flickered.** Thresholds sat right at the default zoom, and fine window patterns aliased. I moved them so the default view is calm and detail arrives only when you zoom in.
- **Reclaimed looked like fog.** It first read pale and grey instead of overtaken. Fog distance and the palette were both wrong, so I darkened the palette and pushed the fog out.
- **Roads looked choppy.** Each road was sampled coarsely and curbs overlapped at junctions. Smoothing passes and junction trimming fixed it.
- **Jump In did not work.** A slope check blocked every step on a road, and the ground poked through the street. Both are fixed, but street-level detail is still the weakest part of the project.

### The scope was bigger than I imagined

The scope of the project turned out to be bigger than I first imagined. Phase 2, where the town is added to, works, but there is more I want it to do, and some panels in the app still say "Not available" where I planned features. I expect to see this project carried forward in future work, because it has real potential: the rules, the debug layers and the add-only idea are all there to build on.

## Where did I end up?

### What exists now

A deterministic town that ages from the outside in over 48 seconds, keeps every shell standing, and can be added to but never cleared. A debug system lets me explain any building's stage and land use from its rule trace.

### The start of a larger concept

I am at the start of something bigger, not the end of it. The system works and the rules hold, but the scope of the idea is larger than one semester. The project needs more future work to reach what I imagine, and I would like to see it carried forward.

### What the audience takes away

I want someone who watches or plays DECAY to leave with one idea: **care is the only intervention.** Loss here is specific. What left was industrial work and the upkeep that came with it, and the shells are what that withdrawal left behind. Nothing is cleaned away, and even the care you add will age. The town is not healed. It is a place where the past is still standing and the new work has to live with it. The full argument is on [the story page](story.md).

### Where I go next

**Tie Phase 1 and Phase 2 together.** The biggest piece of future work is the narrative. Right now the town empties, and then you add to it. They work, but they read as two parts. The next push is to make them one story, so that what you do in Phase 2 is an answer to what happened in Phase 1. Which shells get adopted, and why, should come from how and when they emptied. The viewer should feel the connection between loss and return, without having to be told.

**Move from Cursor to Claude.** Most of my challenges were about reaching the look and the story I wanted, and about the hours lost in prompting rabbit holes. I want to carry the project forward in Claude, to see whether it helps me overcome several of them, especially the graphics. I will keep the lesson from this semester: I decide what the town should say and why, and the AI works for that idea.
