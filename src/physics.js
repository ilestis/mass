import { buildQuadtree } from './quadtree.js';

let nextBodyId = 1;

export const BODY_CLASSES = [
  { id: 'asteroid', label: 'Asteroid', minMass: 0, maxMass: 2, color: '#9aa4b2' },
  { id: 'planet', label: 'Rocky Planet', minMass: 2, maxMass: 30, color: '#58b4ff' },
  { id: 'giant', label: 'Gas Giant', minMass: 30, maxMass: 250, color: '#e6a566' },
  { id: 'star', label: 'Main-Sequence Star', minMass: 250, maxMass: 3500, color: '#ffdf85' },
  { id: 'blackhole', label: 'Black Hole', minMass: 3500, maxMass: Infinity, color: '#b47cff' },
];

export function classifyMass(mass) {
  for (let i = BODY_CLASSES.length - 1; i >= 0; i--) {
    if (mass >= BODY_CLASSES[i].minMass) {
      return BODY_CLASSES[i];
    }
  }
  return BODY_CLASSES[0];
}

export function radiusFromMass(mass) {
  if (mass >= 3500) {
    // Black holes are compact but visually unmistakable
    return Math.min(26, 11 + Math.log10(mass / 3500 + 1) * 8);
  }
  return Math.max(1.8, Math.pow(mass, 0.31) * 1.9);
}

export function defaultColorForMass(mass) {
  if (mass >= 3500) return '#a86eff';
  if (mass >= 1200) return '#9ec5ff'; // Blue supergiant
  if (mass >= 250) return '#ffd97d';  // Yellow star
  if (mass >= 30) return '#e39d5c';   // Gas giant
  if (mass >= 2) return '#59b5f8';    // Rocky planet
  return '#9aa5b4';                   // Asteroid / dust
}

export function createBody({
  x = 0,
  y = 0,
  vx = 0,
  vy = 0,
  mass = 10,
  color = null,
  name = '',
  fixed = false,
  trailLength = 90,
} = {}) {
  const radius = radiusFromMass(mass);
  return {
    id: nextBodyId++,
    name,
    x,
    y,
    vx,
    vy,
    ax: 0,
    ay: 0,
    mass,
    radius,
    color: color || defaultColorForMass(mass),
    fixed,
    trail: [],
    maxTrail: trailLength,
    age: 0,
  };
}

export class Simulation {
  constructor(options = {}) {
    this.G = options.G ?? 1.0;
    this.softening = options.softening ?? 2.5;
    this.theta = options.theta ?? 0.65;
    this.useBarnesHut = options.useBarnesHut ?? true;
    this.barnesHutThreshold = options.barnesHutThreshold ?? 64;
    this.collisions = options.collisions ?? true;
    this.trailSampleInterval = options.trailSampleInterval ?? 2;

    this.bodies = [];
    this.time = 0;
    this.stepCount = 0;
    this.lastTree = null;
    this.events = []; // Transient merger/shockwave events for renderer & audio
  }

  reset(bodies = [], config = {}) {
    this.bodies = bodies;
    this.time = 0;
    this.stepCount = 0;
    this.events = [];
    this.lastTree = null;

    if (config.G !== undefined) this.G = config.G;
    if (config.softening !== undefined) this.softening = config.softening;
    if (config.collisions !== undefined) this.collisions = config.collisions;

    this.computeAccelerations();
  }

  addBody(body) {
    this.bodies.push(body);
    this.computeAccelerations();
    return body;
  }

  computeAccelerations() {
    const bodies = this.bodies;
    const n = bodies.length;
    const G = this.G;
    const softeningSq = this.softening * this.softening;

    for (let i = 0; i < n; i++) {
      bodies[i].ax = 0;
      bodies[i].ay = 0;
    }

    if (n <= 1) {
      this.lastTree = n === 1 ? buildQuadtree(bodies) : null;
      return;
    }

    if (this.useBarnesHut && n >= this.barnesHutThreshold) {
      const tree = buildQuadtree(bodies);
      this.lastTree = tree;
      const thetaSq = this.theta * this.theta;
      for (let i = 0; i < n; i++) {
        const b = bodies[i];
        if (!b.fixed) {
          tree.computeAcceleration(b, G, softeningSq, thetaSq, b);
        }
      }
    } else {
      // Exact O(N^2) pairwise calculation
      this.lastTree = null;
      for (let i = 0; i < n; i++) {
        const bi = bodies[i];
        for (let j = i + 1; j < n; j++) {
          const bj = bodies[j];
          const dx = bj.x - bi.x;
          const dy = bj.y - bi.y;
          const distSq = dx * dx + dy * dy + softeningSq;
          const invDist = 1 / Math.sqrt(distSq);
          const invDist3 = invDist * invDist * invDist;
          const f = G * invDist3;

          if (!bi.fixed) {
            bi.ax += dx * f * bj.mass;
            bi.ay += dy * f * bj.mass;
          }
          if (!bj.fixed) {
            bj.ax -= dx * f * bi.mass;
            bj.ay -= dy * f * bi.mass;
          }
        }
      }
    }
  }

  /**
   * Advance the simulation by dt using symplectic Velocity-Verlet integration.
   */
  step(dt) {
    const bodies = this.bodies;
    const n = bodies.length;
    const halfDt = dt * 0.5;

    // 1. Half-step velocity & full-step position
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (b.fixed) continue;
      b.vx += b.ax * halfDt;
      b.vy += b.ay * halfDt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.age += dt;
    }

    // 2. Recompute accelerations at new positions
    this.computeAccelerations();

    // 3. Second half-step velocity
    for (let i = 0; i < n; i++) {
      const b = bodies[i];
      if (b.fixed) continue;
      b.vx += b.ax * halfDt;
      b.vy += b.ay * halfDt;
    }

    // 4. Resolve inelastic collisions / accretion
    if (this.collisions && bodies.length > 1) {
      this.resolveCollisions();
    }

    // 5. Record orbital trails
    this.stepCount++;
    if (this.stepCount % this.trailSampleInterval === 0) {
      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        if (b.maxTrail > 0) {
          b.trail.push(b.x, b.y);
          const maxCoords = b.maxTrail * 2;
          if (b.trail.length > maxCoords) {
            b.trail.splice(0, b.trail.length - maxCoords);
          }
        }
      }
    }

    this.time += dt;
  }

  resolveCollisions() {
    const bodies = this.bodies;
    const merged = new Set();
    let hadMerger = false;

    for (let i = 0; i < bodies.length; i++) {
      if (merged.has(i)) continue;
      const a = bodies[i];

      for (let j = i + 1; j < bodies.length; j++) {
        if (merged.has(j)) continue;
        const b = bodies[j];

        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const minDist = (a.radius + b.radius) * 0.78;

        if (dx * dx + dy * dy <= minDist * minDist) {
          // Larger body absorbs smaller body
          const big = a.mass >= b.mass ? a : b;
          const small = a.mass >= b.mass ? b : a;
          const smallIdx = a.mass >= b.mass ? j : i;

          const prevClass = classifyMass(big.mass).id;
          const totalMass = big.mass + small.mass;
          const relSpeed = Math.hypot(big.vx - small.vx, big.vy - small.vy);

          if (!big.fixed) {
            big.x = (big.x * big.mass + small.x * small.mass) / totalMass;
            big.y = (big.y * big.mass + small.y * small.mass) / totalMass;
            big.vx = (big.vx * big.mass + small.vx * small.mass) / totalMass;
            big.vy = (big.vy * big.mass + small.vy * small.mass) / totalMass;
          }

          big.mass = totalMass;
          big.radius = radiusFromMass(totalMass);

          const nextClass = classifyMass(big.mass).id;
          if (nextClass !== prevClass) {
            big.color = defaultColorForMass(big.mass);
          }

          this.events.push({
            type: 'merger',
            x: (big.x + small.x) * 0.5,
            y: (big.y + small.y) * 0.5,
            mass: totalMass,
            absorbedMass: small.mass,
            relSpeed,
            color: small.color,
            evolvedTo: nextClass !== prevClass ? nextClass : null,
            survivorId: big.id,
            absorbedId: small.id,
          });

          merged.add(smallIdx);
          hadMerger = true;

          if (smallIdx === i) break;
        }
      }
    }

    if (hadMerger) {
      this.bodies = bodies.filter((_, idx) => !merged.has(idx));
      this.computeAccelerations();
    }
  }

  drainEvents() {
    if (this.events.length === 0) return [];
    const out = this.events;
    this.events = [];
    return out;
  }

  /**
   * Compute total kinetic, potential, and mechanical energy (exact pairwise).
   */
  computeEnergy() {
    const bodies = this.bodies;
    const n = bodies.length;
    const G = this.G;
    const softSq = this.softening * this.softening;

    let kinetic = 0;
    let potential = 0;

    for (let i = 0; i < n; i++) {
      const bi = bodies[i];
      kinetic += 0.5 * bi.mass * (bi.vx * bi.vx + bi.vy * bi.vy);
      for (let j = i + 1; j < n; j++) {
        const bj = bodies[j];
        const dx = bj.x - bi.x;
        const dy = bj.y - bi.y;
        const dist = Math.sqrt(dx * dx + dy * dy + softSq);
        potential -= (G * bi.mass * bj.mass) / dist;
      }
    }

    return { kinetic, potential, total: kinetic + potential };
  }

  computeMomentum() {
    let px = 0;
    let py = 0;
    for (const b of this.bodies) {
      px += b.mass * b.vx;
      py += b.mass * b.vy;
    }
    return { px, py, magnitude: Math.hypot(px, py) };
  }

  /**
   * Compute circular orbital velocity around the strongest gravitational attractor at (x, y).
   */
  computeCircularOrbitVelocity(x, y, direction = 1) {
    if (this.bodies.length === 0) return { vx: 0, vy: 0, attractor: null };

    let best = null;
    let maxPull = -1;
    for (const b of this.bodies) {
      const dx = x - b.x;
      const dy = y - b.y;
      const distSq = dx * dx + dy * dy + this.softening * this.softening;
      const pull = b.mass / distSq;
      if (pull > maxPull) {
        maxPull = pull;
        best = b;
      }
    }

    if (!best) return { vx: 0, vy: 0, attractor: null };

    const dx = x - best.x;
    const dy = y - best.y;
    const r = Math.hypot(dx, dy);
    if (r < 1e-3) return { vx: best.vx, vy: best.vy, attractor: best };

    const speed = Math.sqrt((this.G * best.mass) / Math.sqrt(r * r + this.softening * this.softening));
    // Perpendicular unit vector
    const tx = (-dy / r) * direction;
    const ty = (dx / r) * direction;

    return {
      vx: best.vx + tx * speed,
      vy: best.vy + ty * speed,
      attractor: best,
    };
  }

  /**
   * Predict the future trajectory of a test body launched at (x, y) with (vx, vy),
   * holding existing massive bodies fixed (or light 1-body integration) for fast real-time preview.
   */
  predictTrajectory(x, y, vx, vy, steps = 110, dt = 0.25) {
    const points = [];
    let px = x;
    let py = y;
    let pvx = vx;
    let pvy = vy;

    // Sample top massive attractors for smooth real-time preview even with 400+ bodies
    const attractors = this.bodies.length <= 40
      ? this.bodies
      : [...this.bodies].sort((a, b) => b.mass - a.mass).slice(0, 32);

    const G = this.G;
    const softSq = this.softening * this.softening;

    const accelAt = (qx, qy) => {
      let ax = 0;
      let ay = 0;
      for (let i = 0; i < attractors.length; i++) {
        const b = attractors[i];
        const dx = b.x - qx;
        const dy = b.y - qy;
        const distSq = dx * dx + dy * dy + softSq;
        const invDist = 1 / Math.sqrt(distSq);
        const f = G * b.mass * invDist * invDist * invDist;
        ax += dx * f;
        ay += dy * f;
      }
      return [ax, ay];
    };

    let [ax, ay] = accelAt(px, py);
    for (let s = 0; s < steps; s++) {
      pvx += ax * (dt * 0.5);
      pvy += ay * (dt * 0.5);
      px += pvx * dt;
      py += pvy * dt;
      [ax, ay] = accelAt(px, py);
      pvx += ax * (dt * 0.5);
      pvy += ay * (dt * 0.5);
      points.push(px, py);
    }

    return points;
  }

  /**
   * Sample gravitational acceleration vector at an arbitrary point in space (for spacetime grid).
   */
  sampleField(x, y) {
    const out = { ax: 0, ay: 0 };
    const softSq = this.softening * this.softening + 64;
    if (this.lastTree && this.bodies.length >= this.barnesHutThreshold) {
      this.lastTree.computeAcceleration(
        { x, y, mass: 0 },
        this.G,
        softSq,
        this.theta * this.theta,
        out,
      );
    } else {
      for (let i = 0; i < this.bodies.length; i++) {
        const b = this.bodies[i];
        const dx = b.x - x;
        const dy = b.y - y;
        const distSq = dx * dx + dy * dy + softSq;
        const invDist = 1 / Math.sqrt(distSq);
        const f = this.G * b.mass * invDist * invDist * invDist;
        out.ax += dx * f;
        out.ay += dy * f;
      }
    }
    return out;
  }
}
