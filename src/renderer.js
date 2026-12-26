import { classifyMass } from './physics.js';
import { buildQuadtree } from './quadtree.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 0;
    this.height = 0;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.stars = this.generateStarfield(240);
    this.shockwaves = [];
  }

  generateStarfield(count) {
    const stars = [];
    for (let i = 0; i < count; i++) {
      stars.push({
        x: Math.random(),
        y: Math.random(),
        size: 0.5 + Math.random() * 1.4,
        alpha: 0.15 + Math.random() * 0.55,
        parallax: 0.04 + Math.random() * 0.12,
        hue: Math.random() < 0.2 ? '#b8d8ff' : Math.random() < 0.2 ? '#ffe5c4' : '#ffffff',
      });
    }
    return stars;
  }

  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * this.dpr);
    this.canvas.height = Math.floor(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;
  }

  addShockwave(event) {
    this.shockwaves.push({
      x: event.x,
      y: event.y,
      radius: 4,
      maxRadius: Math.min(180, 20 + Math.log10(Math.max(1, event.mass)) * 34),
      alpha: 0.85,
      color: event.evolvedTo === 'blackhole' ? '#c084fc' : event.color || '#ffffff',
    });
  }

  worldToScreen(wx, wy, camera) {
    return {
      x: (wx - camera.x) * camera.zoom + this.width * 0.5,
      y: (wy - camera.y) * camera.zoom + this.height * 0.5,
    };
  }

  screenToWorld(sx, sy, camera) {
    return {
      x: (sx - this.width * 0.5) / camera.zoom + camera.x,
      y: (sy - this.height * 0.5) / camera.zoom + camera.y,
    };
  }

  render(sim, camera, options) {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Deep space background
    this.drawBackground(ctx, camera);

    // 2. Enter world coordinates
    ctx.save();
    ctx.translate(this.width * 0.5, this.height * 0.5);
    ctx.scale(camera.zoom, camera.zoom);
    ctx.translate(-camera.x, -camera.y);

    if (options.showGrid) {
      this.drawSpacetimeGrid(ctx, sim, camera);
    }

    if (options.showQuadtree) {
      this.drawQuadtree(ctx, sim, camera);
    }

    if (options.showTrails) {
      this.drawTrails(ctx, sim.bodies, camera);
    }

    if (options.showVectors) {
      this.drawVelocityVectors(ctx, sim.bodies, camera);
    }

    this.drawShockwaves(ctx, camera);
    this.drawBodies(ctx, sim.bodies, camera, options.selectedId);

    if (options.launchPreview) {
      this.drawLaunchPreview(ctx, options.launchPreview, camera);
    }

    ctx.restore();
    ctx.restore();
  }

  drawBackground(ctx, camera) {
    const w = this.width;
    const h = this.height;

    const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, Math.max(w, h) * 0.78);
    grad.addColorStop(0, '#0b1020');
    grad.addColorStop(0.55, '#060912');
    grad.addColorStop(1, '#03050a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Parallax starfield
    for (let i = 0; i < this.stars.length; i++) {
      const s = this.stars[i];
      const sx = ((s.x * w - camera.x * s.parallax) % w + w) % w;
      const sy = ((s.y * h - camera.y * s.parallax) % h + h) % h;
      ctx.globalAlpha = s.alpha;
      ctx.fillStyle = s.hue;
      ctx.fillRect(sx, sy, s.size, s.size);
    }
    ctx.globalAlpha = 1;
  }

  drawSpacetimeGrid(ctx, sim, camera) {
    const viewW = this.width / camera.zoom;
    const viewH = this.height / camera.zoom;
    const left = camera.x - viewW * 0.55;
    const right = camera.x + viewW * 0.55;
    const top = camera.y - viewH * 0.55;
    const bottom = camera.y + viewH * 0.55;

    // Adaptive spacing so the grid stays clean at any zoom level
    const targetStep = Math.max(24, 56 / camera.zoom);
    const pow = Math.pow(2, Math.round(Math.log2(targetStep / 40)));
    const spacing = Math.max(24, 40 * pow);

    const startX = Math.floor(left / spacing) * spacing;
    const startY = Math.floor(top / spacing) * spacing;
    const cols = Math.min(44, Math.ceil((right - startX) / spacing) + 1);
    const rows = Math.min(34, Math.ceil((bottom - startY) / spacing) + 1);

    // Compute displaced vertices
    const gridX = new Float32Array(cols * rows);
    const gridY = new Float32Array(cols * rows);
    const maxDisp = spacing * 0.85;

    for (let r = 0; r < rows; r++) {
      const wy = startY + r * spacing;
      for (let c = 0; c < cols; c++) {
        const wx = startX + c * spacing;
        const field = sim.sampleField(wx, wy);
        const mag = Math.hypot(field.ax, field.ay);
        const pull = mag > 0 ? Math.min(maxDisp, Math.log1p(mag * 4.5) * spacing * 0.24) : 0;
        const idx = r * cols + c;
        gridX[idx] = wx + (mag > 1e-6 ? (field.ax / mag) * pull : 0);
        gridY[idx] = wy + (mag > 1e-6 ? (field.ay / mag) * pull : 0);
      }
    }

    ctx.strokeStyle = 'rgba(110, 165, 255, 0.14)';
    ctx.lineWidth = 1 / camera.zoom;
    ctx.beginPath();

    // Horizontal lines
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (c === 0) ctx.moveTo(gridX[idx], gridY[idx]);
        else ctx.lineTo(gridX[idx], gridY[idx]);
      }
    }

    // Vertical lines
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const idx = r * cols + c;
        if (r === 0) ctx.moveTo(gridX[idx], gridY[idx]);
        else ctx.lineTo(gridX[idx], gridY[idx]);
      }
    }

    ctx.stroke();
  }

  drawQuadtree(ctx, sim, camera) {
    const tree = sim.lastTree || buildQuadtree(sim.bodies);
    if (!tree) return;

    const bounds = [];
    tree.collectBounds(bounds);

    ctx.strokeStyle = 'rgba(56, 217, 255, 0.22)';
    ctx.lineWidth = 1 / camera.zoom;
    ctx.beginPath();
    for (let i = 0; i < bounds.length; i++) {
      const b = bounds[i];
      ctx.rect(b.x, b.y, b.size, b.size);
    }
    ctx.stroke();
  }

  drawTrails(ctx, bodies, camera) {
    const baseWidth = Math.max(0.8, 1.35 / camera.zoom);
    ctx.lineCap = 'round';

    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const trail = b.trail;
      const len = trail.length;
      if (len < 4) continue;

      const segments = len / 2 - 1;
      // Draw in 4 alpha buckets for smooth fading without hundreds of stroke calls per body
      const buckets = 4;
      for (let bucket = 0; bucket < buckets; bucket++) {
        const startSeg = Math.floor((bucket / buckets) * segments);
        const endSeg = Math.floor(((bucket + 1) / buckets) * segments);
        if (endSeg <= startSeg) continue;

        ctx.beginPath();
        ctx.moveTo(trail[startSeg * 2], trail[startSeg * 2 + 1]);
        for (let s = startSeg + 1; s <= endSeg; s++) {
          ctx.lineTo(trail[s * 2], trail[s * 2 + 1]);
        }

        ctx.strokeStyle = b.color;
        ctx.globalAlpha = 0.08 + ((bucket + 1) / buckets) * 0.42;
        ctx.lineWidth = baseWidth * (0.55 + ((bucket + 1) / buckets) * 0.65);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawVelocityVectors(ctx, bodies, camera) {
    ctx.strokeStyle = 'rgba(130, 240, 200, 0.55)';
    ctx.lineWidth = 1.2 / camera.zoom;
    ctx.beginPath();
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + b.vx * 12, b.y + b.vy * 12);
    }
    ctx.stroke();
  }

  drawShockwaves(ctx, camera) {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.radius += (sw.maxRadius - sw.radius) * 0.14 + 0.6;
      sw.alpha *= 0.9;

      if (sw.alpha < 0.02) {
        this.shockwaves.splice(i, 1);
        continue;
      }

      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
      ctx.strokeStyle = sw.color;
      ctx.globalAlpha = sw.alpha;
      ctx.lineWidth = 2 / camera.zoom;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  drawBodies(ctx, bodies, camera, selectedId) {
    for (let i = 0; i < bodies.length; i++) {
      const b = bodies[i];
      const cls = classifyMass(b.mass).id;
      const r = Math.max(b.radius, 1.6 / camera.zoom);

      if (cls === 'blackhole') {
        // Luminous accretion halo & photon ring
        const halo = ctx.createRadialGradient(b.x, b.y, r * 0.85, b.x, b.y, r * 3.8);
        halo.addColorStop(0, 'rgba(216, 180, 254, 0.95)');
        halo.addColorStop(0.22, 'rgba(168, 85, 247, 0.55)');
        halo.addColorStop(0.55, 'rgba(99, 102, 241, 0.16)');
        halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 3.8, 0, Math.PI * 2);
        ctx.fill();

        // Pitch-black event horizon
        ctx.fillStyle = '#030308';
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 0.92, 0, Math.PI * 2);
        ctx.fill();

        // Crisp photon ring edge
        ctx.strokeStyle = '#f5d0fe';
        ctx.lineWidth = 1.4 / camera.zoom;
        ctx.stroke();
      } else if (cls === 'star') {
        // Corona glow
        const glow = ctx.createRadialGradient(b.x, b.y, r * 0.2, b.x, b.y, r * 3.4);
        glow.addColorStop(0, '#ffffff');
        glow.addColorStop(0.28, b.color);
        glow.addColorStop(0.65, hexToRgba(b.color, 0.22));
        glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 3.4, 0, Math.PI * 2);
        ctx.fill();

        // Bright photosphere
        ctx.fillStyle = '#fffdf5';
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 0.85, 0, Math.PI * 2);
        ctx.fill();
      } else if (cls === 'giant' || cls === 'planet') {
        // Soft atmospheric halo
        const atm = ctx.createRadialGradient(b.x, b.y, r * 0.5, b.x, b.y, r * 1.9);
        atm.addColorStop(0, hexToRgba(b.color, 0.4));
        atm.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = atm;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 1.9, 0, Math.PI * 2);
        ctx.fill();

        // Solid sphere
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.fill();

        // Subtle specular highlight
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.beginPath();
        ctx.arc(b.x - r * 0.28, b.y - r * 0.28, r * 0.36, 0, Math.PI * 2);
        ctx.fill();
      } else {
        // Asteroid / dust
        ctx.fillStyle = b.color;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Selection reticle
      if (b.id === selectedId) {
        const ringR = r + 7 / camera.zoom;
        ctx.strokeStyle = 'rgba(120, 210, 255, 0.9)';
        ctx.lineWidth = 1.5 / camera.zoom;
        ctx.setLineDash([5 / camera.zoom, 4 / camera.zoom]);
        ctx.beginPath();
        ctx.arc(b.x, b.y, ringR, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }

  drawLaunchPreview(ctx, preview, camera) {
    const { x, y, vx, vy, radius, color, trajectory } = preview;

    // Predicted future path
    if (trajectory && trajectory.length >= 4) {
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let i = 0; i < trajectory.length; i += 2) {
        ctx.lineTo(trajectory[i], trajectory[i + 1]);
      }
      ctx.strokeStyle = hexToRgba(color, 0.65);
      ctx.lineWidth = 1.6 / camera.zoom;
      ctx.setLineDash([5 / camera.zoom, 5 / camera.zoom]);
      ctx.stroke();
      ctx.restore();
    }

    // Launch velocity vector
    const endX = x + vx * 18;
    const endY = y + vy * 18;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 1.5 / camera.zoom;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(endX, endY);
    ctx.stroke();

    // Ghost body at launch origin
    ctx.fillStyle = hexToRgba(color, 0.45);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5 / camera.zoom;
    ctx.beginPath();
    ctx.arc(x, y, Math.max(radius, 3 / camera.zoom), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

function hexToRgba(hex, alpha) {
  if (!hex || !hex.startsWith('#') || hex.length !== 7) {
    return `rgba(180, 210, 255, ${alpha})`;
  }
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
