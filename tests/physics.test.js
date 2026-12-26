import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { Simulation, createBody, classifyMass } from '../src/physics.js';
import { PRESETS, getPreset } from '../src/presets.js';

describe('MASS Physics Engine', () => {
  it('conserves mechanical energy in the Figure-8 three-body orbit', () => {
    const preset = getPreset('figure8');
    const sim = new Simulation();
    sim.reset(preset.build(), preset.config);

    const initialEnergy = sim.computeEnergy().total;
    for (let i = 0; i < 1000; i++) {
      sim.step(0.05);
    }
    const finalEnergy = sim.computeEnergy().total;
    const relativeDrift = Math.abs((finalEnergy - initialEnergy) / initialEnergy);

    assert.ok(
      relativeDrift < 1e-3,
      `Expected relative energy drift < 0.001, got ${relativeDrift}`,
    );
  });

  it('conserves linear momentum and mass during inelastic mergers', () => {
    const sim = new Simulation({ G: 1.0, softening: 1.0, collisions: true });
    sim.reset([
      createBody({ x: -5, y: 0, vx: 2.5, vy: 0.4, mass: 2000 }),
      createBody({ x: 5, y: 0, vx: -1.0, vy: -0.2, mass: 2000 }),
    ]);

    const initialMomentum = sim.computeMomentum();

    // Advance until collision/merger occurs
    for (let i = 0; i < 60; i++) {
      sim.step(0.05);
    }

    assert.equal(sim.bodies.length, 1, 'Two colliding bodies should merge into one');
    const survivor = sim.bodies[0];
    assert.equal(survivor.mass, 4000, 'Total mass should be conserved');
    assert.equal(classifyMass(survivor.mass).id, 'blackhole', 'Merged mass >= 3500 should collapse into a black hole');

    const finalMomentum = sim.computeMomentum();
    assert.ok(Math.abs(finalMomentum.px - initialMomentum.px) < 1e-6);
    assert.ok(Math.abs(finalMomentum.py - initialMomentum.py) < 1e-6);

    const events = sim.drainEvents();
    assert.ok(events.some((e) => e.type === 'merger' && e.evolvedTo === 'blackhole'));
  });

  it('Barnes-Hut quadtree closely matches exact O(N^2) accelerations', () => {
    const bodiesA = [];
    const bodiesB = [];

    for (let i = 0; i < 80; i++) {
      const angle = (i / 80) * Math.PI * 2;
      const r = 40 + (i % 10) * 28;
      const cfg = {
        x: Math.cos(angle) * r,
        y: Math.sin(angle) * r,
        vx: 0,
        vy: 0,
        mass: 1 + (i % 7) * 3,
      };
      bodiesA.push(createBody(cfg));
      bodiesB.push(createBody(cfg));
    }

    const exactSim = new Simulation({ useBarnesHut: false, softening: 3.0 });
    exactSim.reset(bodiesA);

    const bhSim = new Simulation({ useBarnesHut: true, barnesHutThreshold: 10, theta: 0.5, softening: 3.0 });
    bhSim.reset(bodiesB);

    let totalErr = 0;
    let totalMag = 0;
    for (let i = 0; i < bodiesA.length; i++) {
      const ex = exactSim.bodies[i];
      const bh = bhSim.bodies[i];
      totalErr += Math.hypot(ex.ax - bh.ax, ex.ay - bh.ay);
      totalMag += Math.hypot(ex.ax, ex.ay);
    }

    const meanRelError = totalErr / totalMag;
    assert.ok(
      meanRelError < 0.03,
      `Expected Barnes-Hut relative error < 3%, got ${(meanRelError * 100).toFixed(2)}%`,
    );
  });

  it('computes a stable circular orbit velocity around a central mass', () => {
    const sim = new Simulation({ G: 1.0, softening: 0.5, collisions: false });
    sim.reset([createBody({ x: 0, y: 0, vx: 0, vy: 0, mass: 2000, fixed: true })]);

    const r0 = 150;
    const { vx, vy } = sim.computeCircularOrbitVelocity(r0, 0);
    const orbiter = createBody({ x: r0, y: 0, vx, vy, mass: 1 });
    sim.addBody(orbiter);

    for (let i = 0; i < 400; i++) {
      sim.step(0.1);
    }

    const rFinal = Math.hypot(orbiter.x, orbiter.y);
    assert.ok(
      Math.abs(rFinal - r0) / r0 < 0.02,
      `Expected circular orbit radius ~${r0}, got ${rFinal.toFixed(2)}`,
    );
  });

  it('builds every preset cleanly with finite numbers', () => {
    for (const preset of PRESETS) {
      const bodies = preset.build();
      assert.ok(Array.isArray(bodies), `${preset.id} should return an array`);
      for (const b of bodies) {
        assert.ok(Number.isFinite(b.x) && Number.isFinite(b.y), `${preset.id} has finite position`);
        assert.ok(Number.isFinite(b.vx) && Number.isFinite(b.vy), `${preset.id} has finite velocity`);
        assert.ok(b.mass > 0, `${preset.id} has positive mass`);
      }
    }
  });
});
