import {
  Simulation,
  createBody,
  classifyMass,
  radiusFromMass,
  defaultColorForMass,
} from './physics.js';
import { PRESETS, getPreset } from './presets.js';
import { Renderer } from './renderer.js';
import { CosmicAudio } from './audio.js';

const canvas = document.getElementById('space');
const renderer = new Renderer(canvas);
const sim = new Simulation();
const audio = new CosmicAudio();

const state = {
  presetId: 'solar',
  paused: false,
  timeScale: 1.0,
  showTrails: true,
  showGrid: true,
  showQuadtree: false,
  showVectors: false,
  autoOrbit: true,
  brushMass: 12,
  brushColor: '#59b5f8',
  selectedId: null,
};

const camera = {
  x: 0,
  y: 0,
  zoom: 0.75,
  targetZoom: 0.75,
};

const pointer = {
  draggingLaunch: false,
  panning: false,
  startScreenX: 0,
  startScreenY: 0,
  curScreenX: 0,
  curScreenY: 0,
  launchWorldX: 0,
  launchWorldY: 0,
  panStartCamX: 0,
  panStartCamY: 0,
};

// DOM elements
const presetSelect = document.getElementById('preset-select');
const presetDesc = document.getElementById('preset-desc');
const btnReset = document.getElementById('btn-reset');
const brushGrid = document.getElementById('brush-grid');
const toggleAutoOrbit = document.getElementById('toggle-auto-orbit');

const statBodies = document.getElementById('stat-bodies');
const statFps = document.getElementById('stat-fps');
const statSolver = document.getElementById('stat-solver');
const statEnergy = document.getElementById('stat-energy');

const inspector = document.getElementById('inspector');
const inspName = document.getElementById('insp-name');
const inspClass = document.getElementById('insp-class');
const inspMass = document.getElementById('insp-mass');
const inspSpeed = document.getElementById('insp-speed');
const btnUnfollow = document.getElementById('btn-unfollow');
const btnDeleteBody = document.getElementById('btn-delete-body');

const btnPlay = document.getElementById('btn-play');
const btnCenter = document.getElementById('btn-center');
const btnAudio = document.getElementById('btn-audio');
const sliderSpeed = document.getElementById('slider-speed');
const valSpeed = document.getElementById('val-speed');
const sliderGravity = document.getElementById('slider-gravity');
const valGravity = document.getElementById('val-gravity');

const btnTrails = document.getElementById('btn-trails');
const btnGrid = document.getElementById('btn-grid');
const btnQuadtree = document.getElementById('btn-quadtree');
const btnCollisions = document.getElementById('btn-collisions');
const btnVectors = document.getElementById('btn-vectors');

// Populate presets
for (const p of PRESETS) {
  const opt = document.createElement('option');
  opt.value = p.id;
  opt.textContent = p.name;
  presetSelect.appendChild(opt);
}

function loadPreset(id) {
  const preset = getPreset(id);
  state.presetId = preset.id;
  presetSelect.value = preset.id;
  presetDesc.textContent = preset.description;

  const bodies = preset.build();
  sim.reset(bodies, preset.config);
  renderer.shockwaves = [];
  state.selectedId = null;

  camera.x = preset.camera.x;
  camera.y = preset.camera.y;
  camera.zoom = preset.camera.zoom;
  camera.targetZoom = preset.camera.zoom;

  sliderGravity.value = String(sim.G);
  valGravity.textContent = sim.G.toFixed(1);
  btnCollisions.classList.toggle('active', sim.collisions);
  updateInspector();
}

function computeLaunchVelocity() {
  const dx = pointer.startScreenX - pointer.curScreenX;
  const dy = pointer.startScreenY - pointer.curScreenY;
  const dragDist = Math.hypot(dx, dy);

  if (dragDist < 6 && state.autoOrbit) {
    const orbit = sim.computeCircularOrbitVelocity(pointer.launchWorldX, pointer.launchWorldY);
    return { vx: orbit.vx, vy: orbit.vy };
  }

  // Pull back like a slingshot to launch forward
  const scale = 0.042 / Math.sqrt(camera.zoom);
  return {
    vx: dx * scale,
    vy: dy * scale,
  };
}

function findBodyAtScreen(sx, sy) {
  const world = renderer.screenToWorld(sx, sy, camera);
  let best = null;
  let bestDist = Infinity;

  for (const b of sim.bodies) {
    const hitRadius = Math.max(b.radius + 8 / camera.zoom, 14 / camera.zoom);
    const d = Math.hypot(b.x - world.x, b.y - world.y);
    if (d <= hitRadius && d < bestDist) {
      bestDist = d;
      best = b;
    }
  }
  return best;
}

// Mouse & Wheel interactions
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

canvas.addEventListener('mousedown', (e) => {
  // Middle click or Right click -> pan
  if (e.button === 1 || e.button === 2) {
    pointer.panning = true;
    pointer.startScreenX = e.clientX;
    pointer.startScreenY = e.clientY;
    pointer.panStartCamX = camera.x;
    pointer.panStartCamY = camera.y;
    state.selectedId = null;
    canvas.classList.add('panning');
    updateInspector();
    return;
  }

  if (e.button !== 0) return;

  // Shift+Click selects and locks camera onto a body
  if (e.shiftKey) {
    const hit = findBodyAtScreen(e.clientX, e.clientY);
    state.selectedId = hit ? hit.id : null;
    updateInspector();
    return;
  }

  // Begin launching a new body
  const world = renderer.screenToWorld(e.clientX, e.clientY, camera);
  pointer.draggingLaunch = true;
  pointer.startScreenX = e.clientX;
  pointer.startScreenY = e.clientY;
  pointer.curScreenX = e.clientX;
  pointer.curScreenY = e.clientY;
  pointer.launchWorldX = world.x;
  pointer.launchWorldY = world.y;
});

window.addEventListener('mousemove', (e) => {
  if (pointer.panning) {
    const dx = (e.clientX - pointer.startScreenX) / camera.zoom;
    const dy = (e.clientY - pointer.startScreenY) / camera.zoom;
    camera.x = pointer.panStartCamX - dx;
    camera.y = pointer.panStartCamY - dy;
  } else if (pointer.draggingLaunch) {
    pointer.curScreenX = e.clientX;
    pointer.curScreenY = e.clientY;
  }
});

window.addEventListener('mouseup', () => {
  if (pointer.panning) {
    pointer.panning = false;
    canvas.classList.remove('panning');
  }

  if (pointer.draggingLaunch) {
    pointer.draggingLaunch = false;
    const { vx, vy } = computeLaunchVelocity();
    const mass = state.brushMass;
    const body = createBody({
      x: pointer.launchWorldX,
      y: pointer.launchWorldY,
      vx,
      vy,
      mass,
      color: state.brushColor || defaultColorForMass(mass),
      trailLength: mass >= 250 ? 120 : 110,
    });
    sim.addBody(body);
    audio.playLaunch(mass);
  }
});

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const zoomFactor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
  const before = renderer.screenToWorld(e.clientX, e.clientY, camera);
  camera.targetZoom = Math.min(6, Math.max(0.12, camera.targetZoom * zoomFactor));
  camera.zoom = camera.targetZoom;

  if (!state.selectedId) {
    const after = renderer.screenToWorld(e.clientX, e.clientY, camera);
    camera.x += before.x - after.x;
    camera.y += before.y - after.y;
  }
}, { passive: false });

// UI Bindings
presetSelect.addEventListener('change', () => loadPreset(presetSelect.value));
btnReset.addEventListener('click', () => loadPreset(state.presetId));

brushGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('.brush-btn');
  if (!btn) return;
  for (const b of brushGrid.querySelectorAll('.brush-btn')) {
    b.classList.remove('active');
  }
  btn.classList.add('active');
  state.brushMass = Number(btn.dataset.mass);
  state.brushColor = btn.dataset.color;
});

toggleAutoOrbit.addEventListener('change', () => {
  state.autoOrbit = toggleAutoOrbit.checked;
});

btnPlay.addEventListener('click', togglePause);
btnCenter.addEventListener('click', centerCamera);

btnAudio.addEventListener('click', () => {
  const on = audio.toggle();
  btnAudio.textContent = on ? 'Sound: On' : 'Sound: Off';
  btnAudio.classList.toggle('active', on);
});

sliderSpeed.addEventListener('input', () => {
  state.timeScale = Number(sliderSpeed.value);
  valSpeed.textContent = `${state.timeScale.toFixed(1)}x`;
});

sliderGravity.addEventListener('input', () => {
  sim.G = Number(sliderGravity.value);
  valGravity.textContent = sim.G.toFixed(1);
});

btnTrails.addEventListener('click', () => {
  state.showTrails = !state.showTrails;
  btnTrails.classList.toggle('active', state.showTrails);
});

btnGrid.addEventListener('click', () => {
  state.showGrid = !state.showGrid;
  btnGrid.classList.toggle('active', state.showGrid);
});

btnQuadtree.addEventListener('click', () => {
  state.showQuadtree = !state.showQuadtree;
  btnQuadtree.classList.toggle('active', state.showQuadtree);
});

btnCollisions.addEventListener('click', () => {
  sim.collisions = !sim.collisions;
  btnCollisions.classList.toggle('active', sim.collisions);
});

btnVectors.addEventListener('click', () => {
  state.showVectors = !state.showVectors;
  btnVectors.classList.toggle('active', state.showVectors);
});

btnUnfollow.addEventListener('click', () => {
  state.selectedId = null;
  updateInspector();
});

btnDeleteBody.addEventListener('click', () => {
  if (!state.selectedId) return;
  sim.bodies = sim.bodies.filter((b) => b.id !== state.selectedId);
  sim.computeAccelerations();
  state.selectedId = null;
  updateInspector();
});

// Keyboard shortcuts
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  const k = e.key.toLowerCase();
  if (e.code === 'Space') {
    e.preventDefault();
    togglePause();
  } else if (k === 'r') {
    loadPreset(state.presetId);
  } else if (k === 'c') {
    centerCamera();
  } else if (k === 'g') {
    btnGrid.click();
  } else if (k === 't') {
    btnTrails.click();
  } else if (k === 'q') {
    btnQuadtree.click();
  } else if (k === 'v') {
    btnVectors.click();
  } else if (k === 'm') {
    btnAudio.click();
  } else if (k === 'escape') {
    state.selectedId = null;
    updateInspector();
  }
});

function togglePause() {
  state.paused = !state.paused;
  btnPlay.textContent = state.paused ? 'Play' : 'Pause';
}

function centerCamera() {
  state.selectedId = null;
  if (sim.bodies.length === 0) {
    camera.x = 0;
    camera.y = 0;
    return;
  }
  let totalMass = 0;
  let cx = 0;
  let cy = 0;
  for (const b of sim.bodies) {
    totalMass += b.mass;
    cx += b.x * b.mass;
    cy += b.y * b.mass;
  }
  camera.x = cx / totalMass;
  camera.y = cy / totalMass;
  updateInspector();
}

function updateInspector() {
  const body = state.selectedId ? sim.bodies.find((b) => b.id === state.selectedId) : null;
  if (!body) {
    inspector.classList.add('hidden');
    return;
  }
  inspector.classList.remove('hidden');
  inspName.textContent = body.name || `Body #${body.id}`;
  inspClass.textContent = classifyMass(body.mass).label;
  inspMass.textContent = body.mass >= 100 ? Math.round(body.mass).toLocaleString() : body.mass.toFixed(1);
  inspSpeed.textContent = Math.hypot(body.vx, body.vy).toFixed(2);
}

// Main Loop
let lastTime = performance.now();
let fpsFrames = 0;
let fpsLastCheck = lastTime;
let telemetryTick = 0;

function tick(now) {
  requestAnimationFrame(tick);

  const elapsedMs = Math.min(40, now - lastTime);
  lastTime = now;

  // Sub-stepping for stable orbital integration
  if (!state.paused) {
    const substeps = 4;
    const totalDt = (elapsedMs / 16.666) * 0.24 * state.timeScale;
    const dt = totalDt / substeps;
    for (let s = 0; s < substeps; s++) {
      sim.step(dt);
    }

    const events = sim.drainEvents();
    for (const ev of events) {
      if (ev.type === 'merger') {
        renderer.addShockwave(ev);
        audio.playMerger(ev);
        if (state.selectedId === ev.absorbedId) {
          state.selectedId = ev.survivorId;
        }
      }
    }
  }

  // Smooth camera lock onto selected body
  if (state.selectedId) {
    const target = sim.bodies.find((b) => b.id === state.selectedId);
    if (target) {
      camera.x += (target.x - camera.x) * 0.18;
      camera.y += (target.y - camera.y) * 0.18;
    } else {
      state.selectedId = null;
    }
  }

  // Build launch preview if dragging
  let launchPreview = null;
  if (pointer.draggingLaunch) {
    const { vx, vy } = computeLaunchVelocity();
    const trajectory = sim.predictTrajectory(pointer.launchWorldX, pointer.launchWorldY, vx, vy, 120, 0.28);
    launchPreview = {
      x: pointer.launchWorldX,
      y: pointer.launchWorldY,
      vx,
      vy,
      radius: radiusFromMass(state.brushMass),
      color: state.brushColor || defaultColorForMass(state.brushMass),
      trajectory,
    };
  }

  renderer.render(sim, camera, {
    showTrails: state.showTrails,
    showGrid: state.showGrid,
    showQuadtree: state.showQuadtree,
    showVectors: state.showVectors,
    selectedId: state.selectedId,
    launchPreview,
  });

  // Periodic HUD telemetry update
  fpsFrames++;
  if (now - fpsLastCheck >= 400) {
    const fps = Math.round((fpsFrames * 1000) / (now - fpsLastCheck));
    statFps.textContent = String(fps);
    fpsFrames = 0;
    fpsLastCheck = now;
  }

  telemetryTick++;
  if (telemetryTick % 12 === 0) {
    statBodies.textContent = String(sim.bodies.length);
    statSolver.textContent = sim.useBarnesHut && sim.bodies.length >= sim.barnesHutThreshold
      ? 'Barnes-Hut'
      : 'Exact O(N²)';

    // Skip O(N^2) energy calc if huge body count to keep 60fps silky
    if (sim.bodies.length <= 160) {
      const e = sim.computeEnergy().total;
      statEnergy.textContent = Math.abs(e) >= 10000
        ? `${(e / 1000).toFixed(1)}k`
        : e.toFixed(0);
    } else {
      statEnergy.textContent = '—';
    }

    if (state.selectedId) {
      updateInspector();
    }
  }
}

window.addEventListener('resize', () => renderer.resize());
renderer.resize();
loadPreset('solar');
requestAnimationFrame(tick);
