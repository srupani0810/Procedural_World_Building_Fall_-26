<p align="center"><a href="../README.md">← Back to README</a></p>

<p align="center">
  <img src="images/banners/run-it.svg" width="900" alt="Run It" />
</p>

> **At a glance**
>
> **This page:** How to install and run DECAY, the controls, and a map of the repository.
>
> **The key idea:** You need Node 24 and npm. Run `npm install` then `npm run dev` inside `react-app`, and open the address it prints.
>
> **Read next:** [Final demo](final.md)

# Run it

*Your turn: start the town on your own machine and watch it age.*

---

## Set up

You need **Node.js 24+** (see `react-app/.nvmrc`) and **npm**.

```bash
git clone https://github.com/srupani0810/Procedural_World_Building_Fall_-26.git
cd Procedural_World_Building_Fall_-26/react-app
npm install
npm run dev      # http://localhost:5173
npm run build    # → react-app/dist
npm run preview  # preview the production build
```

Open the address Vite prints and choose the **DECAY** tab. The town builds, then Phase 1 starts.

## Move around

| Mode | Input |
| :-- | :-- |
| **Orbit** | Drag to orbit, scroll to zoom, pan with OrbitControls (off in Jump In) |
| **Road editing** | Turn editing on, click nodes or roads, drag to move a selected node. Tools: Edit · Connect · Delete |
| **Jump In** | Arrows or WASD walk and turn · Q/E strafe · Shift run · drag to look · Esc to exit |
| **Debug** | `` ` `` toggles the Debug panel |
| **Top bar** | 3D · Illustration view · Jump In · Claim mode · Claim by rule · Demo agent · Lab |

## Find your way around the repo

| Path | Contents |
| :-- | :-- |
| `Planning/` | The DECAY brief, city morphology notes, controls reference, prompt log |
| `Tutorials/` | My notes: Git, React, Three.js, noise, shaders, voxels, Firebase, decay texture vs geometry |
| `Analysis/` | Analysis notes |
| `V3-REPORT.md`, `TYPOLOGY-REPORT.md` | Stage-by-stage build reports with rule traces and determinism checks |
| `docs/images/` | Screenshots used in these pages |
| `docs/progress/` | Per-class screenshots |
| `react-app/src/decay/` | The whole DECAY system (generation, decay, LOD, debug, Jump In) |
