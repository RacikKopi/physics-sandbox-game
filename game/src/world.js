// The game state: three yards, each with a challenge, plus the build/test loop and the
// particles and messages that make a collapse feel like something. Player placements are
// recorded as plain descriptors, so going back to build mode rebuilds the same bridge
// frozen, ready to adjust — a failed test never eats the player's work.

import { FIELD, LEVELS, CART, PALETTE, BEST_KEY, BEAM } from './config.js';
import { createBody, createWorld, addBody, stepWorld } from './physics.js';
import { makeCart, placeAnchor, placeBeam, placeBlock, placeBall, placeWheel, placeRope, eraseAt } from './parts.js';

const CLIFF_TOP = 560;
const CHASM_LEFT = 430;
const CHASM_RIGHT = 850;
const FLAG_X = 990;
const PLATFORM_TOP = 600;

export function createGame() {
  return {
    world: createWorld(),
    mode: 'build',
    levelId: 'bridge',
    placements: [],
    cart: null,
    cartState: 'waiting',
    testTime: 0,
    score: 0,
    best: {},
    partsUsed: 0,
    beamsUsed: 0,
    towerHeight: 0,
    towerBest: 0,
    targets: [],
    particles: [],
    message: '',
    messageSub: '',
    messageKind: '',
    quakeTimer: 0,
    shake: 0,
    endTimer: null, // counts down after a win/loss, then the world freezes on the frame
    onEvent: null, // set by main.js: (event) => void, for sound
    terrain: [],
    wreckingBall: null,
    seesaw: null,
  };
}

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function saveBest(best) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Storage off: best scores last this visit only.
  }
}

function terrainBox(game, x, y, w, h, angle = 0, color = PALETTE.cliff) {
  const body = createBody({
    kind: 'box',
    x,
    y,
    w,
    h,
    angle,
    isStatic: true,
    rest: 0.05,
    fric: 0.7,
    material: 'terrain',
    color,
    group: 'terrain',
  });
  addBody(game.world, body);
  game.terrain.push(body);
  return body;
}

function setMessage(game, text, sub, kind = 'info') {
  game.message = text;
  game.messageSub = sub;
  game.messageKind = kind;
}

export function loadLevel(game, levelId) {
  game.levelId = levelId;
  game.world = createWorld();
  game.placements = [];
  game.cart = null;
  game.cartState = 'waiting';
  game.testTime = 0;
  game.score = 0;
  game.partsUsed = 0;
  game.beamsUsed = 0;
  game.towerHeight = 0;
  game.targets = [];
  game.particles = [];
  game.quakeTimer = 0;
  game.shake = 0;
  game.endTimer = null;
  game.terrain = [];
  game.best = readBest();
  const level = LEVELS[levelId];

  if (levelId === 'bridge') {
    terrainBox(game, (CHASM_LEFT - 50) / 2, (CLIFF_TOP + FIELD.height) / 2 + 40, CHASM_LEFT + 50, FIELD.height - CLIFF_TOP + 80, 0, PALETTE.cliff);
    terrainBox(game, (CHASM_RIGHT + FIELD.width + 50) / 2, (CLIFF_TOP + FIELD.height) / 2 + 40, FIELD.width - CHASM_RIGHT + 50, FIELD.height - CLIFF_TOP + 80, 0, PALETTE.cliff);
    // The pit floor: thick (48 px) so a fast-falling cart is caught by the contact
    // before its centre crosses the slab's centre, which would flip the SAT normal
    // and shove it through. Things that fall in land here instead of falling forever.
    terrainBox(game, (CHASM_LEFT + CHASM_RIGHT) / 2, 728, CHASM_RIGHT - CHASM_LEFT, 48, 0, PALETTE.ground);
    placeAnchor(game.world, CHASM_LEFT, CLIFF_TOP + BEAM.thickness / 2);
    placeAnchor(game.world, CHASM_RIGHT, CLIFF_TOP + BEAM.thickness / 2);
    // The cart rests on the cliff top: its box bottom sits on the surface.
    game.cart = makeCart(game.world, 300, CLIFF_TOP);
    setMessage(game, 'Bridge the Gap', level.goal);
  } else if (levelId === 'tower') {
    terrainBox(game, FIELD.width / 2, (FIELD.groundY + FIELD.height) / 2 + 40, FIELD.width + 100, FIELD.height - FIELD.groundY + 80, 0, PALETTE.ground);
    terrainBox(game, FIELD.width / 2, (PLATFORM_TOP + FIELD.groundY) / 2, 220, FIELD.groundY - PLATFORM_TOP, 0, PALETTE.cliffTop);
    setMessage(game, 'Tower Up', level.goal);
  } else {
    terrainBox(game, FIELD.width / 2, (FIELD.groundY + FIELD.height) / 2 + 40, FIELD.width + 100, FIELD.height - FIELD.groundY + 80, 0, PALETTE.ground);
    // Ramp on the left.
    terrainBox(game, 210, 585, 260, 18, -0.32, PALETTE.woodDark);
    terrainBox(game, 90, 625, 18, 90, 0, PALETTE.woodDark);
    // Seesaw: a plank pinned to a fulcrum.
    const fulcrum = terrainBox(game, 480, 622, 24, 36, 0, PALETTE.cliffDark);
    const plank = createBody({
      kind: 'box', x: 480, y: 592, w: 240, h: 12, density: 0.012,
      rest: 0.05, fric: 0.5, material: 'wood', color: PALETTE.wood, group: 'beam',
    });
    addBody(game.world, plank);
    game.seesaw = plank;
    // Crane + wrecking ball on the right.
    terrainBox(game, 1080, 300, 16, 320, 0, PALETTE.steelDark);
    terrainBox(game, 1000, 150, 180, 14, 0, PALETTE.steelDark);
    const ball = createBody({
      kind: 'circle', x: 1010, y: 430, r: 30, density: 0.09,
      rest: 0.2, fric: 0.3, material: 'steel', color: PALETTE.steel, group: 'ball',
    });
    addBody(game.world, ball);
    game.wreckingBall = ball;
    // Targets on pedestals.
    const targetXs = [700, 830, 950];
    for (const tx of targetXs) {
      terrainBox(game, tx, 622, 26, 36, 0, PALETTE.cliffDark);
      const target = createBody({
        kind: 'box', x: tx, y: 585, w: 34, h: 34, density: 0.01,
        rest: 0.1, fric: 0.4, material: 'target', color: PALETTE.target, group: 'target',
      });
      addBody(game.world, target);
      game.targets.push({ body: target, x0: tx, y0: 585, down: false });
    }
    setMessage(game, 'Free Play', level.goal);
  }
  game.towerBest = game.best[`tower`] ?? 0;
}

/** Rebuild the current level from scratch, then re-place the player's saved parts frozen. */
export function rebuildWithPlacements(game) {
  const levelId = game.levelId;
  const saved = game.placements.slice();
  loadLevel(game, levelId);
  for (const p of saved) {
    if (p.tool === 'beam') placeBeam(game.world, p.x1, p.y1, p.x2, p.y2, true);
    else if (p.tool === 'block') placeBlock(game.world, p.x, p.y, true);
    else if (p.tool === 'ball') placeBall(game.world, p.x, p.y, true);
    else if (p.tool === 'wheel') placeWheel(game.world, p.x, p.y, true);
    else if (p.tool === 'rope') placeRope(game.world, p.x1, p.y1, p.x2, p.y2);
    else if (p.tool === 'anchor') placeAnchor(game.world, p.x, p.y);
  }
  game.placements = saved;
  recount(game);
}

function recount(game) {
  game.partsUsed = game.placements.length;
  game.beamsUsed = game.placements.filter((p) => p.tool === 'beam').length;
}

/** Record a placement and put the part in the world, frozen (build mode). */
export function place(game, tool, a, b) {
  const world = game.world;
  let made = null;
  if (tool === 'beam') {
    made = placeBeam(world, a.x, a.y, b.x, b.y, true);
    if (made) game.placements.push({ tool, x1: a.x, y1: a.y, x2: b.x, y2: b.y, body: made });
  } else if (tool === 'block') {
    made = placeBlock(world, a.x, a.y, true);
    if (made) game.placements.push({ tool, x: a.x, y: a.y, body: made });
  } else if (tool === 'ball') {
    made = placeBall(world, a.x, a.y, true);
    if (made) game.placements.push({ tool, x: a.x, y: a.y, body: made });
  } else if (tool === 'wheel') {
    made = placeWheel(world, a.x, a.y, true);
    if (made) game.placements.push({ tool, x: a.x, y: a.y, body: made });
  } else if (tool === 'rope') {
    made = placeRope(world, a.x, a.y, b.x, b.y);
    if (made) game.placements.push({ tool, x1: a.x, y1: a.y, x2: b.x, y2: b.y, rope: made });
  } else if (tool === 'anchor') {
    made = placeAnchor(world, a.x, a.y);
    if (made) game.placements.push({ tool, x: a.x, y: a.y, body: made });
  }
  recount(game);
  return made;
}

/** Erase the part under the point, if it is one of the player's. */
export function erase(game, x, y) {
  const removed = eraseAt(game.world, x, y);
  if (!removed) return null;
  game.placements = game.placements.filter((p) => p.body !== removed && p.rope !== removed);
  recount(game);
  return removed;
}

export function clearParts(game) {
  game.placements = [];
  rebuildWithPlacements(game);
}

/** Unfreeze everything the player built plus the cart, and run the test. */
export function startTest(game) {
  if (game.mode === 'test') return;
  game.mode = 'test';
  game.testTime = 0;
  for (const b of game.world.bodies) {
    if (b.group !== 'terrain') b.frozen = false;
  }
  if (game.cart) game.cartState = 'driving';
  setMessage(game, 'Testing…', 'Watch it hold — or watch it fall.', 'info');
}

/** Back to build mode: the same parts, frozen again, ready to adjust. */
export function stopTest(game) {
  if (game.mode === 'build') return;
  game.mode = 'build';
  rebuildWithPlacements(game);
  setMessage(game, LEVELS[game.levelId].name, LEVELS[game.levelId].goal);
}

/** Tower level only: shake everything sideways for a second. */
export function quake(game) {
  if (game.levelId !== 'tower') return;
  if (game.mode !== 'test') startTest(game);
  game.quakeTimer = 1.0;
  setMessage(game, 'QUAKE!', 'Hold together…', 'warn');
}

function burst(game, x, y, count, color, speed = 160, size = 4) {
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const v = speed * (0.3 + Math.random() * 0.7);
    game.particles.push({
      x, y,
      vx: Math.cos(angle) * v,
      vy: Math.sin(angle) * v - 60,
      life: 0.5 + Math.random() * 0.5,
      maxLife: 1,
      color,
      size: size * (0.6 + Math.random() * 0.8),
    });
  }
  if (game.particles.length > 500) game.particles.splice(0, game.particles.length - 500);
}

function drainEvents(game) {
  for (const e of game.world.events) {
    if (e.type === 'impact') {
      if (e.strength > 0.35) {
        burst(game, e.x, e.y, Math.round(e.strength * 8), '#c9b18a', 120, 3);
        game.shake = Math.max(game.shake, e.strength * 5);
      }
    } else if (e.type === 'break') {
      const color = e.material === 'rope' ? '#e8dcc0' : '#b07a3e';
      burst(game, e.x, e.y, 14, color, 220, 4);
      game.shake = Math.max(game.shake, 6);
    }
    if (game.onEvent) game.onEvent(e);
  }
}

function checkBridge(game) {
  if (!game.cart || game.cartState !== 'driving') return;
  const chassis = game.cart.chassis;
  if (chassis.x > FLAG_X && chassis.y < CLIFF_TOP + 30) {
    game.cartState = 'won';
    const timeBonus = Math.max(0, 300 - Math.round(game.testTime) * 10);
    const partPenalty = Math.max(0, game.partsUsed - 2) * 40;
    game.score = Math.max(100, 1000 + timeBonus - partPenalty);
    const key = 'bridge';
    if (game.score > (game.best[key] ?? 0)) {
      game.best[key] = game.score;
      saveBest(game.best);
    }
    setMessage(game, 'BRIDGE HELD!', `The cart reached the flag. Score ${game.score} — best ${game.best[key]}.`, 'win');
    burst(game, FLAG_X, CLIFF_TOP - 20, 40, '#2e9e5b', 260, 5);
    burst(game, FLAG_X, CLIFF_TOP - 20, 30, '#f2c94c', 220, 4);
    game.endTimer = 0.3;
    if (game.onEvent) game.onEvent({ type: 'win' });
  } else if (chassis.y > 690 || chassis.x > FIELD.width + 40) {
    game.cartState = 'lost';
    setMessage(game, 'SPLASH!', 'The cart took a swim. Press R to rebuild and try again.', 'lose');
    game.endTimer = 1.0;
    if (game.onEvent) game.onEvent({ type: 'lose' });
  }
}

function checkTower(game) {
  let top = PLATFORM_TOP;
  for (const b of game.world.bodies) {
    if (b.group === 'terrain' || b.isStatic) continue;
    const half = b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
    const y = b.y - half;
    if (y < top) top = y;
  }
  const heightM = Math.max(0, (PLATFORM_TOP - top) / 50);
  if (heightM > game.towerHeight) {
    game.towerHeight = heightM;
    if (heightM > game.towerBest) {
      game.towerBest = heightM;
      game.best.tower = Math.round(heightM * 10) / 10;
      saveBest(game.best);
    }
  }
}

function checkTargets(game) {
  for (const t of game.targets) {
    if (t.down) continue;
    const moved = Math.hypot(t.body.x - t.x0, t.body.y - t.y0);
    if (moved > 50 || t.body.y > 640) {
      t.down = true;
      setMessage(game, 'Target down!', `${game.targets.filter((x) => x.down).length} of ${game.targets.length} targets down.`, 'win');
      burst(game, t.body.x, t.body.y, 24, '#e5534b', 240, 5);
      burst(game, t.body.x, t.body.y, 16, '#f2c94c', 200, 4);
      if (game.onEvent) game.onEvent({ type: 'target' });
    }
  }
}

/** One fixed step of game logic. Called with STEP by the main loop. */
export function gameStep(game, dt) {
  if (game.mode === 'test') {
    game.testTime += dt;
    // After a win or a loss the world runs out its short timer, then freezes on
    // the frame — fallen parts do not fall forever.
    const ended = game.cartState === 'won' || game.cartState === 'lost';
    if (ended && game.endTimer !== null) {
      game.endTimer -= dt;
      if (game.endTimer <= 0) {
        game.endTimer = null;
      }
    }
    const frozen = ended && game.endTimer === null;
    if (game.cart && game.cartState === 'driving') {
      // The motor drives the cart at its cruise speed outright: a velocity servo
      // strong enough to beat sliding friction, which a gentle gain cannot. The
      // wheels are visual only, so nothing here can inject energy.
      const chassis = game.cart.chassis;
      chassis.vx = CART.cruiseSpeed;
      chassis.roll = (chassis.roll ?? 0) + chassis.vx * dt;
    }
    if (game.quakeTimer > 0) {
      game.quakeTimer -= dt;
      for (const b of game.world.bodies) {
        if (b.isStatic || b.frozen) continue;
        b.vx += Math.sin(game.testTime * 22 + b.x * 0.05) * 260 * dt;
      }
    }
    if (!frozen) {
      stepWorld(game.world, dt);
      drainEvents(game);
    }
    // The cart never tips or rocks: its rotation is locked after every step, so a
    // corner contact cannot turn forward motion into a rocking chair.
    if (game.cart) {
      game.cart.chassis.angle = 0;
      game.cart.chassis.av = 0;
    }
    if (game.levelId === 'bridge') checkBridge(game);
    else if (game.levelId === 'tower') checkTower(game);
    else checkTargets(game);
  }
  // Particles always animate.
  for (let i = game.particles.length - 1; i >= 0; i -= 1) {
    const p = game.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      game.particles.splice(i, 1);
      continue;
    }
    p.vy += 500 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt * 18);
}

export { CLIFF_TOP, CHASM_LEFT, CHASM_RIGHT, FLAG_X, PLATFORM_TOP };
