// Part factories: everything the player can place, plus the anchors a beam end snaps to.
// A beam is a plank body with a pin joint at each end to whatever it was snapped to
// (a cliff anchor, another beam's end, a block, or the world itself). Joints carry the
// break strain, so an overloaded bridge really does snap.
//
// Snap points: every beam end, every anchor, and every block corner within BEAM.snapRadius
// of the dragged point is a candidate; the nearest wins.

import { BEAM, BLOCK, BALL, WHEEL, ROPE, CART, PALETTE } from './config.js';
import { addBody, addJoint, addRope, createBody, localPoint, removeBody, worldPoint } from './physics.js';

/** All points in the world a new beam or rope end can snap to: beam ends, anchors,
 *  block corners, and the cart's hubs. Returns {x, y, body, lx, ly} — body null means a
 *  fixed world point. */
export function snapPoints(world) {
  const points = [];
  for (const b of world.bodies) {
    if (b.group === 'anchor') {
      points.push({ x: b.x, y: b.y, body: b, lx: 0, ly: 0 });
    } else if (b.group === 'beam') {
      const hw = b.w / 2;
      points.push({ ...worldPoint(b, -hw, 0), body: b, lx: -hw, ly: 0 });
      points.push({ ...worldPoint(b, hw, 0), body: b, lx: hw, ly: 0 });
    } else if (b.group === 'block') {
      const hw = b.w / 2;
      const hh = b.h / 2;
      for (const [lx, ly] of [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]) {
        points.push({ ...worldPoint(b, lx, ly), body: b, lx, ly });
      }
    }
  }
  return points;
}

/** Nearest snap point within radius, or null. */
export function nearestSnap(world, x, y, radius = BEAM.snapRadius) {
  let best = null;
  let bestDist = radius;
  for (const p of snapPoints(world)) {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

/** Lay a beam between two points. Ends snap to nearby points; each snapped end gets a
 *  pin joint, a free end gets none (the plank just rests). Returns the body, or null
 *  when the drag is too short or too long. */
export function placeBeam(world, x1, y1, x2, y2, frozen = true) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < BEAM.minLength || len > BEAM.maxLength) return null;
  const snapA = nearestSnap(world, x1, y1);
  const snapB = nearestSnap(world, x2, y2);
  const ax = snapA ? snapA.x : x1;
  const ay = snapA ? snapA.y : y1;
  const bx = snapB ? snapB.x : x2;
  const by = snapB ? snapB.y : y2;
  const angle = Math.atan2(by - ay, bx - ax);
  const length = Math.hypot(bx - ax, by - ay);
  if (length < BEAM.minLength) return null;
  const body = createBody({
    kind: 'box',
    x: (ax + bx) / 2,
    y: (ay + by) / 2,
    angle,
    w: length,
    h: BEAM.thickness,
    density: BEAM.density,
    rest: 0.02,
    fric: 0.6,
    material: 'wood',
    color: PALETTE.wood,
    group: 'beam',
  });
  body.frozen = frozen;
  addBody(world, body);
  const hw = length / 2;
  if (snapA) {
    addJoint(world, {
      a: snapA.body,
      ax: snapA.lx,
      ay: snapA.ly,
      b: body,
      bx: -hw,
      by: 0,
      rest: 0,
      breakStrain: BEAM.breakStrain,
      breakPx: 30,
      kind: 'pin',
      material: 'wood',
    });
  }
  if (snapB) {
    addJoint(world, {
      a: snapB.body,
      ax: snapB.lx,
      ay: snapB.ly,
      b: body,
      bx: hw,
      by: 0,
      rest: 0,
      breakStrain: BEAM.breakStrain,
      breakPx: 30,
      kind: 'pin',
      material: 'wood',
    });
  }
  return body;
}

/** Hang a rope between two points. Ends snap like a beam's; the middle sags. */
export function placeRope(world, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 30 || len > 420) return null;
  const snapA = nearestSnap(world, x1, y1);
  const snapB = nearestSnap(world, x2, y2);
  const ax = snapA ? snapA.x : x1;
  const ay = snapA ? snapA.y : y1;
  const bx = snapB ? snapB.x : x2;
  const by = snapB ? snapB.y : y2;
  const segments = Math.max(4, Math.min(16, Math.round(Math.hypot(bx - ax, by - ay) / ROPE.segmentLength)));
  const pinA = snapA
    ? { body: snapA.body, lx: snapA.lx, ly: snapA.ly }
    : { x: ax, y: ay };
  const pinB = snapB
    ? { body: snapB.body, lx: snapB.lx, ly: snapB.ly }
    : { x: bx, y: by };
  const rope = addRope(world, {
    x1: ax,
    y1: ay,
    x2: bx,
    y2: by,
    segments,
    segmentLength: Math.hypot(bx - ax, by - ay) / segments,
    breakStrain: ROPE.breakStrain,
    pinA,
    pinB,
    color: PALETTE.rope,
  });
  return rope;
}

/** Drop a crate. */
export function placeBlock(world, x, y, frozen = true) {
  const body = createBody({
    kind: 'box',
    x,
    y,
    w: BLOCK.size,
    h: BLOCK.size,
    density: BLOCK.density,
    rest: BLOCK.rest,
    fric: 0.55,
    material: 'crate',
    color: PALETTE.crate,
    group: 'block',
  });
  body.frozen = frozen;
  addBody(world, body);
  return body;
}

/** Drop a heavy steel ball. */
export function placeBall(world, x, y, frozen = true) {
  const body = createBody({
    kind: 'circle',
    x,
    y,
    r: BALL.radius,
    density: BALL.density,
    rest: BALL.rest,
    fric: 0.3,
    material: 'steel',
    color: PALETTE.steel,
    group: 'ball',
  });
  body.frozen = frozen;
  addBody(world, body);
  return body;
}

/** Drop a wheel. */
export function placeWheel(world, x, y, frozen = true) {
  const body = createBody({
    kind: 'circle',
    x,
    y,
    r: WHEEL.radius,
    density: WHEEL.density,
    rest: WHEEL.rest,
    fric: 0.8,
    material: 'rubber',
    color: PALETTE.rubber,
    group: 'wheel',
  });
  body.frozen = frozen;
  addBody(world, body);
  return body;
}

/** Pin a point in the air: a small static body other parts can snap and joint to. */
export function placeAnchor(world, x, y) {
  const body = createBody({
    kind: 'circle',
    x,
    y,
    r: 7,
    isStatic: true,
    material: 'anchor',
    color: PALETTE.accent,
    group: 'anchor',
  });
  addBody(world, body);
  return body;
}

/** The test cart: ONE rigid body — a chassis box whose bottom edge is the running
 *  surface, with two wheels drawn on it that spin with the distance travelled. An
 *  earlier version had real wheel bodies pinned to the chassis; the pins, the cruise
 *  control and the contacts fought each other and the cart rocked instead of driving.
 *  The wheels are visual now (render.js spins them from body.roll); the physics is a
 *  single box that cannot fall apart. */
export function makeCart(world, x, y) {
  const chassis = createBody({
    kind: 'box',
    x,
    y: y - CART.chassisH / 2,
    w: CART.chassisW,
    h: CART.chassisH,
    density: 0.02,
    rest: 0.05,
    fric: 0.4,
    material: 'cart',
    color: PALETTE.cart,
    group: 'cart',
  });
  chassis.frozen = true;
  chassis.roll = 0;
  addBody(world, chassis);
  return { chassis, wheels: [] };
}

/** Remove a placed part (and its joints). Terrain and the cart cannot be erased. */
export function eraseAt(world, x, y) {
  const bodies = world.bodies;
  for (let i = bodies.length - 1; i >= 0; i -= 1) {
    const b = bodies[i];
    if (b.isStatic || b.group === 'terrain' || b.group === 'cart' || b.group === 'cart-wheel') continue;
    const inside =
      b.kind === 'circle'
        ? Math.hypot(x - b.x, y - b.y) <= b.r
        : (() => {
            const p = localPoint(b, x, y);
            return Math.abs(p.x) <= b.w / 2 && Math.abs(p.y) <= b.h / 2;
          })();
    if (inside) {
      removeBody(world, b);
      return b;
    }
  }
  // Ropes have no body: erase one whose line passes near the click.
  for (let i = world.ropes.length - 1; i >= 0; i -= 1) {
    const rope = world.ropes[i];
    for (let j = 0; j < rope.points.length - 1; j += 1) {
      const p = rope.points[j];
      const q = rope.points[j + 1];
      const dx = q.x - p.x;
      const dy = q.y - p.y;
      const len2 = dx * dx + dy * dy;
      let t = len2 === 0 ? 0 : ((x - p.x) * dx + (y - p.y) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      const cx = p.x + dx * t;
      const cy = p.y + dy * t;
      if (Math.hypot(x - cx, y - cy) < 12) {
        world.ropes.splice(i, 1);
        return rope;
      }
    }
  }
  return null;
}
