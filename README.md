# MASS

An interactive, zero-dependency N-body gravitational sandbox built with HTML5 Canvas, Velocity-Verlet integration, a Barnes-Hut quadtree solver, spacetime curvature visualization, and an optional generative Web Audio soundscape.

## Quick Start

```bash
npm start
```

Then open [http://localhost:3000](http://localhost:3000) in your browser.

To run the physics test suite:

```bash
npm test
```

## Features

- **Symplectic Velocity-Verlet Integrator**: Sub-stepped integration that preserves orbital energy and angular momentum.
- **Hybrid Gravity Solver**: Exact $O(N^2)$ pairwise gravity for small systems (e.g., the Figure-8 three-body choreography) and automatic **Barnes-Hut Quadtree** ($O(N \log N)$) acceleration for large star clusters and galaxy collisions — with a live quadtree overlay (`Q`).
- **Spacetime Grid**: Real-time gravitational field distortion mesh (`G`).
- **Accretion & Stellar Evolution**: Colliding bodies merge while conserving linear momentum; accumulating enough mass ignites planets into stars and collapses massive stars into black holes with event horizons and photon rings.
- **Predictive Slingshot Launching**: Click & drag anywhere to preview the future orbital trajectory in real time, or simply click with **Auto-Orbit** enabled to drop a body into a circular orbit around the strongest nearby attractor.
- **6 Curated Presets**: Solar System, Figure-8 Three-Body (Chenciner–Montgomery), Binary Star Dance, Galaxy Collision, Accretion Disk, and Empty Void.
- **Generative Cosmic Audio**: Optional Web Audio API synthesizer (`M`) that turns gravitational mergers and launches into pentatonic harmonic swells.

## Controls

| Action | Control |
| --- | --- |
| Spawn in circular orbit | Left-click (with Auto-Orbit on) |
| Slingshot with trajectory preview | Left-click & drag |
| Pan camera | Right-drag or Middle-drag |
| Zoom | Mouse wheel |
| Follow & inspect body | `Shift` + Click |
| Play / Pause | `Space` |
| Reset preset | `R` |
| Center camera on center of mass | `C` |
| Toggle Spacetime / Trails / Quadtree / Vectors / Sound | `G` / `T` / `Q` / `V` / `M` |
