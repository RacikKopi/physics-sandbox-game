// The physics: a small impulse engine written for this game — circles and boxes, sequential
// impulses with friction, distance joints that snap under strain, and verlet ropes. No
// library, no network. Bodies are plain objects; the world holds them plus joints, ropes
// and the events the step produced (impacts for sound and dust, breaks for debris).
//
// Units: pixels, seconds, and arbitrary mass units. The step is fixed at 1/60 s and runs
// a few solver passes; a body at rest gets its tiny velocities zeroed so stacks settle.

import { GRAVITY, SOLVER_ITERATIONS } from './config.js';

let nextId = 1;

/** Make a body. kind 'circle' needs r; kind 'box' needs w and h. Static bodies have
 *  mass 0 and never move. */
export function createBody(opts) {
  const body = {
    id: nextId++,
    kind: opts.kind,
    x: opts.x,
    y: opts.y,
    vx: 0,
    vy: 0,
    angle: opts.angle ?? 0,
    av: 0,
    w: opts.w ?? 0,
    h: opts.h ?? 0,
    r: opts.r ?? 0,
    rest: opts.rest ?? 0.1,
    fric: opts.fric ?? 0.5,
    isStatic: opts.isStatic ?? false,
    material: opts.material ?? 'wood',
    color: opts.color ?? '#b07a3e',
    group: opts.group ?? 'part',
    userData: opts.userData ?? null,
    mass: 0,
    invMass: 0,
    inertia: 0,
    invI: 0,
  };
  const density = opts.density ?? 0.02;
  if (!body.isStatic) {
    if (body.kind === 'circle') {
      body.mass = Math.PI * body.r * body.r * density;
      body.inertia = 0.5 * body.mass * body.r * body.r;
    } else {
      body.mass = body.w * body.h * density;
      body.inertia = (body.mass * (body.w * body.w + body.h * body.h)) / 12;
    }
    body.invMass = 1 / body.mass;
    body.invI = 1 / body.inertia;
  }
  return body;
}

export function createWorld() {
  return { bodies: [], joints: [], ropes: [], gravity: GRAVITY, time: 0, events: [] };
}

export function addBody(world, body) {
  world.bodies.push(body);
  return body;
}

export function removeBody(world, body) {
  world.bodies = world.bodies.filter((b) => b !== body);
  world.joints = world.joints.filter((j) => j.a !== body && j.b !== body);
  for (const rope of world.ropes) {
    if (rope.pinA && rope.pinA.body === body) rope.pinA = null;
    if (rope.pinB && rope.pinB.body === body) rope.pinB = null;
  }
}

/** A distance joint between two anchor points. Either side may be the world itself
 *  (body null, anchor in world coordinates). rest is the length it wants to keep. */
export function addJoint(world, opts) {
  const joint = {
    a: opts.a ?? null,
    b: opts.b ?? null,
    ax: opts.ax ?? 0,
    ay: opts.ay ?? 0,
    bx: opts.bx ?? 0,
    by: opts.by ?? 0,
    rest: opts.rest,
    breakStrain: opts.breakStrain ?? 0.09,
    strain: 0,
    overStrain: 0,
    broken: false,
    kind: opts.kind ?? 'rod',
    material: opts.material ?? 'wood',
  };
  world.joints.push(joint);
  return joint;
}

/** A verlet rope: a chain of points between two pins. A pin is { body, lx, ly } or
 *  { x, y } for a fixed world point. */
export function addRope(world, opts) {
  const points = [];
  const n = opts.segments;
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    points.push({
      x: opts.x1 + (opts.x2 - opts.x1) * t,
      y: opts.y1 + (opts.y2 - opts.y1) * t + Math.sin(t * Math.PI) * 8,
      px: opts.x1 + (opts.x2 - opts.x1) * t,
      py: opts.y1 + (opts.y2 - opts.y1) * t + Math.sin(t * Math.PI) * 8,
    });
  }
  const rope = {
    points,
    segmentLength: opts.segmentLength,
    breakStrain: opts.breakStrain ?? 0.22,
    broken: false,
    pinA: opts.pinA ?? null,
    pinB: opts.pinB ?? null,
    color: opts.color ?? '#e8dcc0',
  };
  world.ropes.push(rope);
  return rope;
}

// ---- geometry helpers ----

export function worldPoint(body, lx, ly) {
  const c = Math.cos(body.angle);
  const s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

export function localPoint(body, wx, wy) {
  const c = Math.cos(-body.angle);
  const s = Math.sin(-body.angle);
  const dx = wx - body.x;
  const dy = wy - body.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

export function boxVertices(body) {
  const hw = body.w / 2;
  const hh = body.h / 2;
  return [
    worldPoint(body, -hw, -hh),
    worldPoint(body, hw, -hh),
    worldPoint(body, hw, hh),
    worldPoint(body, -hw, hh),
  ];
}

function pointInBody(body, x, y) {
  if (body.kind === 'circle') {
    const dx = x - body.x;
    const dy = y - body.y;
    return dx * dx + dy * dy <= body.r * body.r;
  }
  const p = localPoint(body, x, y);
  return Math.abs(p.x) <= body.w / 2 && Math.abs(p.y) <= body.h / 2;
}

/** The topmost non-static body containing the point, or null. Static terrain is
 *  skipped so the eraser never deletes the ground. */
export function bodyAt(world, x, y) {
  for (let i = world.bodies.length - 1; i >= 0; i -= 1) {
    const b = world.bodies[i];
    if (b.isStatic || b.group === 'terrain') continue;
    if (pointInBody(b, x, y)) return b;
  }
  return null;
}

// ---- collisions: each returns contacts {px, py, nx, ny, pen} or null ----

function circleCircle(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  const min = a.r + b.r;
  if (dist >= min || dist === 0) return null;
  const nx = dx / dist;
  const ny = dy / dist;
  return [{ px: a.x + nx * a.r, py: a.y + ny * a.r, nx, ny, pen: min - dist }];
}

function circleBox(circle, box) {
  const p = localPoint(box, circle.x, circle.y);
  const hw = box.w / 2;
  const hh = box.h / 2;
  const cx = Math.max(-hw, Math.min(hw, p.x));
  const cy = Math.max(-hh, Math.min(hh, p.y));
  const inside = cx === p.x && cy === p.y;
  let nx;
  let ny;
  let pen;
  let px;
  let py;
  if (inside) {
    // Centre inside the box: push out along the shallowest axis.
    const dx = hw - Math.abs(p.x);
    const dy = hh - Math.abs(p.y);
    if (dx < dy) {
      nx = p.x >= 0 ? 1 : -1;
      ny = 0;
      pen = dx + circle.r;
      px = box.x + nx * hw;
      py = box.y;
    } else {
      nx = 0;
      ny = p.y >= 0 ? 1 : -1;
      pen = dy + circle.r;
      px = box.x;
      py = box.y + ny * hh;
    }
  } else {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const dist = Math.hypot(dx, dy);
    if (dist >= circle.r) return null;
    const lx = dx / dist;
    const ly = dy / dist;
    const c = Math.cos(box.angle);
    const s = Math.sin(box.angle);
    nx = lx * c - ly * s;
    ny = lx * s + ly * c;
    pen = circle.r - dist;
    const wp = worldPoint(box, cx, cy);
    px = wp.x;
    py = wp.y;
  }
  // Normal must point from the circle toward the box.
  const toBox = (box.x - circle.x) * nx + (box.y - circle.y) * ny;
  if (toBox < 0) {
    nx = -nx;
    ny = -ny;
  }
  return [{ px, py, nx, ny, pen }];
}

function projectVertices(verts, ax, ay) {
  let min = Infinity;
  let max = -Infinity;
  for (const v of verts) {
    const d = v.x * ax + v.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function clipSegment(points, nx, ny, offset) {
  // Sutherland-Hodgman clip of a polygon against the half-plane n.p <= offset.
  const out = [];
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    const dp = p.x * nx + p.y * ny - offset;
    const dq = q.x * nx + q.y * ny - offset;
    if (dp <= 0) out.push(p);
    if ((dp <= 0) !== (dq <= 0)) {
      const t = dp / (dp - dq);
      out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
    }
  }
  return out;
}

function boxBox(a, b) {
  const va = boxVertices(a);
  const vb = boxVertices(b);
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle);
    const s = Math.sin(body.angle);
    axes.push({ x: c, y: s });
    axes.push({ x: -s, y: c });
  }
  let bestOverlap = Infinity;
  let bestAxis = null;
  for (const axis of axes) {
    const pa = projectVertices(va, axis.x, axis.y);
    const pb = projectVertices(vb, axis.x, axis.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return null;
    if (overlap < bestOverlap) {
      bestOverlap = overlap;
      bestAxis = axis;
    }
  }
  // Normal points from a toward b.
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  // Contact points: clip b's face against a's sides, keep points inside a.
  const ref = { x: -nx, y: -ny };
  let incident = vb.slice();
  const axesA = [
    { x: Math.cos(a.angle), y: Math.sin(a.angle) },
    { x: -Math.sin(a.angle), y: Math.cos(a.angle) },
  ];
  for (const axis of axesA) {
    const pa = projectVertices(va, axis.x, axis.y);
    incident = clipSegment(incident, axis.x, axis.y, pa.max);
    incident = clipSegment(incident, -axis.x, -axis.y, -pa.min);
    if (incident.length === 0) break;
  }
  const contacts = [];
  for (const p of incident) {
    const local = localPoint(a, p.x, p.y);
    if (Math.abs(local.x) <= a.w / 2 + 1 && Math.abs(local.y) <= a.h / 2 + 1) {
      contacts.push({ px: p.x, py: p.y, nx, ny, pen: bestOverlap });
    }
  }
  if (contacts.length === 0) {
    contacts.push({ px: (a.x + b.x) / 2, py: (a.y + b.y) / 2, nx, ny, pen: bestOverlap });
  }
  return contacts.slice(0, 2);
}

function collide(a, b) {
  if (a.kind === 'circle' && b.kind === 'circle') return circleCircle(a, b);
  if (a.kind === 'circle' && b.kind === 'box') return circleBox(a, b);
  if (a.kind === 'box' && b.kind === 'circle') {
    const found = circleBox(b, a);
    if (!found) return null;
    return found.map((c) => ({ px: c.px, py: c.py, nx: -c.nx, ny: -c.ny, pen: c.pen }));
  }
  return boxBox(a, b);
}

// ---- impulses ----

function applyImpulse(body, jx, jy, px, py) {
  if (body.isStatic || body.frozen) return;
  body.vx += jx * body.invMass;
  body.vy += jy * body.invMass;
  const rx = px - body.x;
  const ry = py - body.y;
  body.av += body.invI * (rx * jy - ry * jx);
}

function solveContact(a, b, c, dt) {
  // A frozen body counts as static inside the solver: it holds its place and the
  // other body takes the full correction.
  const ima = a.isStatic || a.frozen ? 0 : a.invMass;
  const imb = b.isStatic || b.frozen ? 0 : b.invMass;
  const iia = a.isStatic || a.frozen ? 0 : a.invI;
  const iib = b.isStatic || b.frozen ? 0 : b.invI;
  const rxA = c.px - a.x;
  const ryA = c.py - a.y;
  const rxB = c.px - b.x;
  const ryB = c.py - b.y;
  const rvx = b.vx + -b.av * ryB - (a.vx + -a.av * ryA);
  const rvy = b.vy + b.av * rxB - (a.vy + a.av * rxA);
  const vn = rvx * c.nx + rvy * c.ny;
  const rnA = rxA * c.ny - ryA * c.nx;
  const rnB = rxB * c.ny - ryB * c.nx;
  const kn = ima + imb + iia * rnA * rnA + iib * rnB * rnB;
  if (kn === 0) return;
  const restitution = Math.min(a.rest, b.rest);
  const bias = Math.max(0, c.pen - 0.5) * 0.2 / dt;
  const jn = (-(vn - restitution * Math.max(0, -vn)) + bias) / kn;
  if (jn > 0) {
    const jx = jn * c.nx;
    const jy = jn * c.ny;
    applyImpulse(a, -jx, -jy, c.px, c.py);
    applyImpulse(b, jx, jy, c.px, c.py);
  }
  // Friction, clamped by the normal impulse just applied.
  const tx = -c.ny;
  const ty = c.nx;
  const vt = rvx * tx + rvy * ty;
  const rtA = rxA * ty - ryA * tx;
  const rtB = rxB * ty - ryB * tx;
  const kt = ima + imb + iia * rtA * rtA + iib * rtB * rtB;
  if (kt === 0) return;
  const mu = Math.sqrt(a.fric * b.fric);
  let jt = -vt / kt;
  const maxFriction = Math.abs(jn) * mu;
  jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
  applyImpulse(a, -jt * tx, -jt * ty, c.px, c.py);
  applyImpulse(b, jt * tx, jt * ty, c.px, c.py);
}

function anchorWorld(joint, side) {
  const body = side === 'a' ? joint.a : joint.b;
  const lx = side === 'a' ? joint.ax : joint.bx;
  const ly = side === 'a' ? joint.ay : joint.by;
  if (!body) return { x: lx, y: ly };
  return worldPoint(body, lx, ly);
}

function solveJoint(world, joint, dt) {
  if (joint.broken) return;
  const pa = anchorWorld(joint, 'a');
  const pb = anchorWorld(joint, 'b');
  const dx = pb.x - pa.x;
  const dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return;
  const nx = dx / dist;
  const ny = dy / dist;
  // Strain is what the renderer shows and what breaks the joint. A rod (rest > 0)
  // strains by relative stretch; a pin (rest 0) strains by how far its anchors have
  // drifted apart in pixels, and breaks past breakPx.
  const breakPx = joint.breakPx ?? 10;
  if (joint.rest > 0) {
    joint.strain = Math.abs(dist - joint.rest) / joint.rest;
    if (joint.strain > joint.breakStrain) {
      joint.overStrain += 1;
      if (joint.overStrain >= 3) {
        joint.broken = true;
        world.joints = world.joints.filter((j) => j !== joint);
        world.events.push({ type: 'break', x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2, material: joint.material });
        return;
      }
    } else {
      joint.overStrain = 0;
    }
  } else {
    joint.strain = dist / breakPx;
    if (dist > breakPx) {
      joint.overStrain += 1;
      if (joint.overStrain >= 3) {
        joint.broken = true;
        world.joints = world.joints.filter((j) => j !== joint);
        world.events.push({ type: 'break', x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2, material: joint.material });
        return;
      }
    } else {
      joint.overStrain = 0;
    }
  }
  // Velocity constraint with a Baumgarte bias pulling the length back to rest.
  const a = joint.a;
  const b = joint.b;
  const ima = a && !a.frozen ? a.invMass : 0;
  const imb = b && !b.frozen ? b.invMass : 0;
  const iia = a && !a.frozen ? a.invI : 0;
  const iib = b && !b.frozen ? b.invI : 0;
  const ra = a ? { x: pa.x - a.x, y: pa.y - a.y } : { x: 0, y: 0 };
  const rb = b ? { x: pb.x - b.x, y: pb.y - b.y } : { x: 0, y: 0 };
  const va = a ? { x: a.vx - a.av * ra.y, y: a.vy + a.av * ra.x } : { x: 0, y: 0 };
  const vb = b ? { x: b.vx - b.av * rb.y, y: b.vy + b.av * rb.x } : { x: 0, y: 0 };
  const rel = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
  const rnA = a ? ra.x * ny - ra.y * nx : 0;
  const rnB = b ? rb.x * ny - rb.y * nx : 0;
  const k = ima + iia * rnA * rnA + imb + iib * rnB * rnB;
  if (k === 0) return;
  // The bias is CLAMPED: an unclamped bias proportional to the error slams the bodies
  // together at hundreds of px/s on a large error, overshoots, and the pin tears
  // itself apart. A gentle capped bias converges; a violent one explodes.
  const biasRaw = (0.2 / dt) * (dist - joint.rest);
  const bias = Math.max(-150, Math.min(150, biasRaw));
  const lambda = (-rel - bias) / k;
  const jx = lambda * nx;
  const jy = lambda * ny;
  if (a) applyImpulse(a, -jx, -jy, pa.x, pa.y);
  if (b) applyImpulse(b, jx, jy, pb.x, pb.y);
}

function pinWorld(pin) {
  if (!pin) return null;
  if (pin.body) return worldPoint(pin.body, pin.lx, pin.ly);
  return { x: pin.x, y: pin.y };
}

function stepRope(world, rope, dt) {
  if (rope.broken) return;
  const pts = rope.points;
  const g = world.gravity * dt * dt;
  for (const p of pts) {
    const nx = p.x + (p.x - p.px) * 0.985;
    const ny = p.y + (p.y - p.py) * 0.985 + g;
    p.px = p.x;
    p.py = p.y;
    p.x = nx;
    p.y = ny;
  }
  const pa = pinWorld(rope.pinA);
  const pb = pinWorld(rope.pinB);
  if (pa) {
    pts[0].x = pa.x;
    pts[0].y = pa.y;
    pts[0].px = pa.x;
    pts[0].py = pa.y;
  }
  if (pb) {
    const last = pts[pts.length - 1];
    last.x = pb.x;
    last.y = pb.y;
    last.px = pb.x;
    last.py = pb.y;
  }
  let maxStrain = 0;
  for (let iter = 0; iter < 5; iter += 1) {
    for (let i = 0; i < pts.length - 1; i += 1) {
      const p = pts[i];
      const q = pts[i + 1];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0) continue;
      const diff = (dist - rope.segmentLength) / dist;
      const strain = Math.abs(dist - rope.segmentLength) / rope.segmentLength;
      if (strain > maxStrain) maxStrain = strain;
      const offX = dx * 0.5 * diff;
      const offY = dy * 0.5 * diff;
      const pinP = (i === 0 && pa) || (i === pts.length - 2 && false);
      const pinQ = (i + 1 === pts.length - 1 && pb);
      if (!pinP) {
        p.x += offX;
        p.y += offY;
      }
      if (!pinQ) {
        q.x -= offX;
        q.y -= offY;
      }
    }
  }
  if (maxStrain > rope.breakStrain) {
    rope.broken = true;
    world.ropes = world.ropes.filter((r) => r !== rope);
    const mid = pts[Math.floor(pts.length / 2)];
    world.events.push({ type: 'break', x: mid.x, y: mid.y, material: 'rope' });
  }
}

/** Advance the world one fixed step. Bodies flagged frozen do not integrate (build
 *  mode holds placed parts still until the test runs). */
export function stepWorld(world, dt) {
  world.time += dt;
  world.events.length = 0;
  const bodies = world.bodies;
  for (const b of bodies) {
    if (b.isStatic || b.frozen) continue;
    b.vy += world.gravity * dt;
    b.vx *= 0.9995;
    b.av *= 0.995;
  }
  for (let iter = 0; iter < SOLVER_ITERATIONS; iter += 1) {
    for (const joint of world.joints) solveJoint(world, joint, dt);
  }
  // Collisions, two passes. Bodies in the same joint-connected assembly never
  // collide: beams pinned at a shared point overlap slightly there, and the contact
  // solver would shove them apart forever while the pins pull them together.
  // (Union-find over the current joints; rebuilt every step, the count is small.)
  const parent = new Map();
  const find = (b) => {
    let p = parent.get(b);
    if (p === undefined) {
      parent.set(b, b);
      return b;
    }
    while (parent.get(p) !== p) p = parent.get(p);
    return p;
  };
  const union = (a, b) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra, rb);
  };
  for (const j of world.joints) {
    if (j.a && j.b) union(j.a, j.b);
  }
  const sameAssembly = (a, b) => find(a) === find(b);
  const contacts = [];
  for (let i = 0; i < bodies.length; i += 1) {
    for (let j = i + 1; j < bodies.length; j += 1) {
      const a = bodies[i];
      const b = bodies[j];
      if (a.isStatic && b.isStatic) continue;
      if (a.frozen && b.frozen) continue;
      if (a.frozen && b.isStatic) continue;
      if (sameAssembly(a, b)) continue;
      // Anchors are pin points, not solid obstacles: a beam end is MEANT to sit on
      // one, so the anchor disc never collides with parts.
      if (a.group === 'anchor' || b.group === 'anchor') continue;
      // Cheap broad phase: bounding circles.
      const rr = (a.kind === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2) + (b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2);
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (dx * dx + dy * dy > rr * rr) continue;
      const found = collide(a, b);
      if (found) for (const c of found) contacts.push({ a, b, ...c });
    }
  }
  for (let iter = 0; iter < 2; iter += 1) {
    for (const c of contacts) solveContact(c.a, c.b, c, dt);
  }
  // Position projection: the velocity bias alone leaves resting bodies creeping
  // into each other (a box sank ~0.13 px/step through the seesaw plank), and a
  // fast body can cross a thin platform's centre, after which the SAT normal flips
  // and the solver shoves it through. Directly push overlapping bodies apart by
  // up to 3 px/step (split by mass) so penetration never accumulates. Bodies that
  // are pinned into a joint assembly are EXCLUDED: the cart resting on a bridge
  // beam would otherwise shove the beam down faster than the pins can recover
  // (the projection broke the truss in testing). The pin solver owns a pinned
  // body's position; the free body takes the full correction instead.
  const jointed = new Set();
  for (const j of world.joints) {
    if (j.a) jointed.add(j.a);
    if (j.b) jointed.add(j.b);
  }
  for (const c of contacts) {
    const excess = c.pen - 0.5;
    if (excess <= 0) continue;
    const ima = c.a.isStatic || c.a.frozen || jointed.has(c.a) ? 0 : c.a.invMass;
    const imb = c.b.isStatic || c.b.frozen || jointed.has(c.b) ? 0 : c.b.invMass;
    const total = ima + imb;
    if (total === 0) continue;
    const corr = Math.min(excess, 3);
    c.a.x -= c.nx * corr * (ima / total);
    c.a.y -= c.ny * corr * (ima / total);
    c.b.x += c.nx * corr * (imb / total);
    c.b.y += c.ny * corr * (imb / total);
  }
  for (const c of contacts) {
    if (c.pen > 2) {
      const speed = Math.abs((c.b.vx - c.a.vx) * c.nx + (c.b.vy - c.a.vy) * c.ny);
      if (speed > 120) {
        world.events.push({ type: 'impact', x: c.px, y: c.py, strength: Math.min(1, speed / 700) });
      }
    }
  }
  for (const b of bodies) {
    if (b.isStatic || b.frozen) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.angle += b.av * dt;
    // Let tiny motion die so stacks and bridges settle instead of shivering.
    if (Math.abs(b.vx) < 0.6 && Math.abs(b.vy) < 0.6 && Math.abs(b.av) < 0.02) {
      b.vx = 0;
      b.vy = 0;
      b.av = 0;
    }
  }
  for (const rope of world.ropes) stepRope(world, rope, dt);
}
