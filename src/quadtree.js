/**
 * Barnes-Hut Quadtree for O(N log N) gravitational force approximation.
 */
export class QuadNode {
  constructor(cx, cy, halfSize) {
    this.cx = cx;
    this.cy = cy;
    this.halfSize = halfSize;

    this.mass = 0;
    this.comX = 0; // Center of mass X
    this.comY = 0; // Center of mass Y

    this.body = null;
    this.children = null; // [NW, NE, SW, SE]
  }

  insert(body, depth = 0) {
    if (!body || body.mass <= 0) return;

    // Update total mass and center of mass
    const totalMass = this.mass + body.mass;
    this.comX = (this.comX * this.mass + body.x * body.mass) / totalMass;
    this.comY = (this.comY * this.mass + body.y * body.mass) / totalMass;
    this.mass = totalMass;

    // Max depth safeguard for coincident bodies
    if (depth >= 24) {
      return;
    }

    if (this.children === null) {
      if (this.body === null) {
        this.body = body;
        return;
      }

      // Subdivide and reinsert existing body
      const existing = this.body;
      this.body = null;
      this.subdivide();
      this.insertIntoChild(existing, depth + 1);
      this.insertIntoChild(body, depth + 1);
    } else {
      this.insertIntoChild(body, depth + 1);
    }
  }

  subdivide() {
    const q = this.halfSize * 0.5;
    this.children = [
      new QuadNode(this.cx - q, this.cy - q, q), // 0: NW
      new QuadNode(this.cx + q, this.cy - q, q), // 1: NE
      new QuadNode(this.cx - q, this.cy + q, q), // 2: SW
      new QuadNode(this.cx + q, this.cy + q, q), // 3: SE
    ];
  }

  insertIntoChild(body, depth) {
    const east = body.x >= this.cx ? 1 : 0;
    const south = body.y >= this.cy ? 2 : 0;
    this.children[east + south].insert(body, depth);
  }

  /**
   * Accumulate gravitational acceleration on `target` into `out` ({ ax, ay }).
   */
  computeAcceleration(target, G, softeningSq, thetaSq, out) {
    if (this.mass === 0) return;
    if (this.children === null && this.body === target) return;

    const dx = this.comX - target.x;
    const dy = this.comY - target.y;
    const distSq = dx * dx + dy * dy;

    const size = this.halfSize * 2;
    if (this.children === null || (size * size) < thetaSq * distSq) {
      const invDist = 1 / Math.sqrt(distSq + softeningSq);
      const invDist3 = invDist * invDist * invDist;
      const factor = G * this.mass * invDist3;
      out.ax += dx * factor;
      out.ay += dy * factor;
    } else {
      for (let i = 0; i < 4; i++) {
        if (this.children[i].mass > 0) {
          this.children[i].computeAcceleration(target, G, softeningSq, thetaSq, out);
        }
      }
    }
  }

  /**
   * Collect node bounding boxes for optional debug/educational visualization.
   */
  collectBounds(out) {
    if (this.mass === 0) return;
    out.push({
      x: this.cx - this.halfSize,
      y: this.cy - this.halfSize,
      size: this.halfSize * 2,
    });
    if (this.children) {
      for (let i = 0; i < 4; i++) {
        this.children[i].collectBounds(out);
      }
    }
  }
}

export function buildQuadtree(bodies) {
  if (bodies.length === 0) return null;

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (let i = 0; i < bodies.length; i++) {
    const b = bodies[i];
    if (b.x < minX) minX = b.x;
    if (b.x > maxX) maxX = b.x;
    if (b.y < minY) minY = b.y;
    if (b.y > maxY) maxY = b.y;
  }

  const cx = (minX + maxX) * 0.5;
  const cy = (minY + maxY) * 0.5;
  const span = Math.max(maxX - minX, maxY - minY, 10);
  const halfSize = span * 0.55;

  const root = new QuadNode(cx, cy, halfSize);
  for (let i = 0; i < bodies.length; i++) {
    root.insert(bodies[i]);
  }
  return root;
}
