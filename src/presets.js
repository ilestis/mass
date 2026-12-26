import { createBody } from './physics.js';

export const PRESETS = [
  {
    id: 'solar',
    name: 'Solar System',
    description: 'Central star, orbiting planets with moons, and a main asteroid belt.',
    camera: { x: 0, y: 0, zoom: 0.72 },
    config: { G: 1.0, softening: 2.0, collisions: true },
    build() {
      const bodies = [];
      const G = 1.0;
      const starMass = 2600;

      bodies.push(createBody({
        name: 'Helios',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        mass: starMass,
        color: '#ffe082',
        trailLength: 40,
      }));

      const planets = [
        { name: 'Cinder', r: 85, mass: 3.5, color: '#c9a68b', angle: 0.4 },
        { name: 'Gaia', r: 155, mass: 12, color: '#4fc3f7', angle: 2.1, moon: { r: 16, mass: 0.35, color: '#cfd8dc' } },
        { name: 'Ares', r: 225, mass: 7, color: '#ef6c57', angle: 4.3 },
        { name: 'Aether', r: 365, mass: 85, color: '#e6a86a', angle: 0.9, moon: { r: 24, mass: 1.1, color: '#ffe0b2' } },
        { name: 'Borealis', r: 510, mass: 45, color: '#7986cb', angle: 3.5 },
      ];

      for (const p of planets) {
        const v = Math.sqrt((G * starMass) / p.r);
        const px = Math.cos(p.angle) * p.r;
        const py = Math.sin(p.angle) * p.r;
        const vx = -Math.sin(p.angle) * v;
        const vy = Math.cos(p.angle) * v;

        bodies.push(createBody({
          name: p.name,
          x: px,
          y: py,
          vx,
          vy,
          mass: p.mass,
          color: p.color,
          trailLength: 160,
        }));

        if (p.moon) {
          const mv = Math.sqrt((G * p.mass) / p.moon.r);
          bodies.push(createBody({
            name: `${p.name} I`,
            x: px + p.moon.r,
            y: py,
            vx,
            vy: vy + mv,
            mass: p.moon.mass,
            color: p.moon.color,
            trailLength: 70,
          }));
        }
      }

      // Main asteroid belt between Ares and Aether
      for (let i = 0; i < 65; i++) {
        const angle = (i / 65) * Math.PI * 2 + (Math.random() - 0.5) * 0.15;
        const r = 268 + Math.random() * 44;
        const v = Math.sqrt((G * starMass) / r) * (0.98 + Math.random() * 0.04);
        bodies.push(createBody({
          x: Math.cos(angle) * r,
          y: Math.sin(angle) * r,
          vx: -Math.sin(angle) * v,
          vy: Math.cos(angle) * v,
          mass: 0.12 + Math.random() * 0.35,
          color: '#8e99a8',
          trailLength: 24,
        }));
      }

      // Zero out net momentum so the system doesn't drift
      recenterMomentum(bodies);
      return bodies;
    },
  },
  {
    id: 'figure8',
    name: 'Figure-8 Three-Body',
    description: 'Exact Chenciner–Montgomery periodic three-body choreography.',
    camera: { x: 0, y: 0, zoom: 1.3 },
    config: { G: 1.0, softening: 0.01, collisions: false },
    build() {
      // Exact dimensionless initial conditions (G=1, m=1) scaled to viewport
      const L = 165;
      const M = 520;
      const V = Math.sqrt(M / L);

      const x1 = -0.97000436 * L;
      const y1 = 0.24308753 * L;
      const vx1 = 0.4662036850 * V;
      const vy1 = 0.4323657300 * V;

      return [
        createBody({
          name: 'Alpha',
          x: x1,
          y: y1,
          vx: vx1,
          vy: vy1,
          mass: M,
          color: '#ff7eb6',
          trailLength: 240,
        }),
        createBody({
          name: 'Beta',
          x: -x1,
          y: -y1,
          vx: vx1,
          vy: vy1,
          mass: M,
          color: '#64d8ff',
          trailLength: 240,
        }),
        createBody({
          name: 'Gamma',
          x: 0,
          y: 0,
          vx: -2 * vx1,
          vy: -2 * vy1,
          mass: M,
          color: '#ffe07d',
          trailLength: 240,
        }),
      ];
    },
  },
  {
    id: 'binary',
    name: 'Binary Star Dance',
    description: 'Twin stars orbiting a shared barycenter with circumbinary worlds.',
    camera: { x: 0, y: 0, zoom: 0.78 },
    config: { G: 1.0, softening: 2.2, collisions: true },
    build() {
      const G = 1.0;
      const m1 = 1500;
      const m2 = 1200;
      const totalM = m1 + m2;
      const sep = 120;

      const r1 = (sep * m2) / totalM;
      const r2 = (sep * m1) / totalM;
      const omega = Math.sqrt((G * totalM) / (sep * sep * sep));

      const bodies = [
        createBody({
          name: 'Solis A',
          x: -r1,
          y: 0,
          vx: 0,
          vy: -omega * r1,
          mass: m1,
          color: '#ffd573',
          trailLength: 140,
        }),
        createBody({
          name: 'Solis B',
          x: r2,
          y: 0,
          vx: 0,
          vy: omega * r2,
          mass: m2,
          color: '#8bc8ff',
          trailLength: 140,
        }),
      ];

      const circumbinary = [
        { name: 'Tatooine', r: 265, mass: 11, color: '#e6b88a', angle: 0.5 },
        { name: 'Cygnus', r: 365, mass: 26, color: '#5ce1e6', angle: 2.8 },
        { name: 'Vesper', r: 480, mass: 55, color: '#b388ff', angle: 4.9 },
      ];

      for (const p of circumbinary) {
        const v = Math.sqrt((G * totalM) / p.r);
        bodies.push(createBody({
          name: p.name,
          x: Math.cos(p.angle) * p.r,
          y: Math.sin(p.angle) * p.r,
          vx: -Math.sin(p.angle) * v,
          vy: Math.cos(p.angle) * v,
          mass: p.mass,
          color: p.color,
          trailLength: 180,
        }));
      }

      recenterMomentum(bodies);
      return bodies;
    },
  },
  {
    id: 'galaxy',
    name: 'Galaxy Collision',
    description: 'Two rotating disk galaxies grazing past each other, sculpting tidal tails.',
    camera: { x: 0, y: 0, zoom: 0.52 },
    config: { G: 1.0, softening: 6.0, collisions: false },
    build() {
      const bodies = [];
      const G = 1.0;

      const makeGalaxy = (cx, cy, vx0, vy0, coreMass, count, radius, spin, palette) => {
        bodies.push(createBody({
          name: spin > 0 ? 'Andromeda Core' : 'Milky Core',
          x: cx,
          y: cy,
          vx: vx0,
          vy: vy0,
          mass: coreMass,
          color: palette[0],
          trailLength: 80,
        }));

        for (let i = 0; i < count; i++) {
          const t = (i + 1) / count;
          const r = 24 + Math.pow(t, 0.85) * radius;
          const arm = (i % 2) * Math.PI;
          const angle = arm + r * 0.022 * spin + (Math.random() - 0.5) * 0.55;
          const v = Math.sqrt((G * coreMass) / Math.sqrt(r * r + 36));
          const color = palette[1 + (i % (palette.length - 1))];

          bodies.push(createBody({
            x: cx + Math.cos(angle) * r,
            y: cy + Math.sin(angle) * r,
            vx: vx0 - Math.sin(angle) * v * spin,
            vy: vy0 + Math.cos(angle) * v * spin,
            mass: 0.45 + Math.random() * 0.6,
            color,
            trailLength: 18,
          }));
        }
      };

      makeGalaxy(-300, -110, 1.45, 0.52, 4200, 160, 210, 1, ['#c69aff', '#7ec8ff', '#a8d8ff', '#e0f0ff']);
      makeGalaxy(300, 110, -1.45, -0.52, 3600, 140, 185, 1, ['#ffbe76', '#ff9f68', '#ffd89b', '#fff0c2']);

      recenterMomentum(bodies);
      return bodies;
    },
  },
  {
    id: 'accretion',
    name: 'Accretion Disk',
    description: 'A central black hole surrounded by proto-planetesimals clumping into worlds.',
    camera: { x: 0, y: 0, zoom: 0.72 },
    config: { G: 1.0, softening: 3.0, collisions: true },
    build() {
      const bodies = [];
      const G = 1.0;
      const bhMass = 5500;

      bodies.push(createBody({
        name: 'Singularity',
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        mass: bhMass,
        color: '#a86eff',
        trailLength: 30,
      }));

      const count = 210;
      const palette = ['#7ec8ff', '#ffb86c', '#ff79c6', '#9ae6b4', '#cbd5e1'];

      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const r = 95 + Math.pow(Math.random(), 0.75) * 350;
        const ecc = 0.92 + Math.random() * 0.16;
        const v = Math.sqrt((G * bhMass) / r) * ecc;
        const mass = 0.35 + Math.random() * 1.4;

        bodies.push(createBody({
          x: Math.cos(angle) * r,
          y: Math.sin(angle) * r,
          vx: -Math.sin(angle) * v,
          vy: Math.cos(angle) * v,
          mass,
          color: palette[i % palette.length],
          trailLength: 32,
        }));
      }

      recenterMomentum(bodies);
      return bodies;
    },
  },
  {
    id: 'void',
    name: 'Empty Void',
    description: 'A blank expanse of spacetime. Click and drag to sculpt your own system.',
    camera: { x: 0, y: 0, zoom: 0.9 },
    config: { G: 1.0, softening: 2.5, collisions: true },
    build() {
      return [];
    },
  },
];

function recenterMomentum(bodies) {
  let totalMass = 0;
  let px = 0;
  let py = 0;
  for (const b of bodies) {
    totalMass += b.mass;
    px += b.mass * b.vx;
    py += b.mass * b.vy;
  }
  if (totalMass <= 0) return;
  const vxShift = px / totalMass;
  const vyShift = py / totalMass;
  for (const b of bodies) {
    if (!b.fixed) {
      b.vx -= vxShift;
      b.vy -= vyShift;
    }
  }
}

export function getPreset(id) {
  return PRESETS.find((p) => p.id === id) || PRESETS[0];
}
