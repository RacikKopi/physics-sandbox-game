// Node harness for the Tumbleyard physics: runs the real game code headlessly so the
// joint/cart behaviour can be measured without a browser round-trip.
// Usage: node harness.mjs [bridge|cart] [steps]
import { createGame, loadLevel, place, startTest, gameStep } from './game/src/world.js';

globalThis.window = {
  localStorage: {
    _m: new Map(),
    getItem(k) { return this._m.get(k) ?? null; },
    setItem(k, v) { this._m.set(k, v); },
  },
};

const mode = process.argv[2] ?? 'bridge';
const steps = Number(process.argv[3] ?? 200);

const game = createGame();
loadLevel(game, 'bridge');

if (mode === 'pin') {
  // Minimal pin test: two free boxes joined by one pin, no gravity, one body flung
  // away. The pin must stop the separation dead. Prints the anchor distance.
  const { createWorld, addBody, addJoint, createBody, stepWorld } = await import('./game/src/physics.js');
  const world = createWorld();
  world.gravity = 0;
  const a = createBody({ kind: 'box', x: 100, y: 100, w: 60, h: 20, density: 0.02, group: 'beam' });
  const b = createBody({ kind: 'box', x: 200, y: 100, w: 60, h: 20, density: 0.02, group: 'beam' });
  addBody(world, a);
  addBody(world, b);
  addJoint(world, { a, ax: 30, ay: 0, b, bx: -30, by: 0, rest: 0, breakStrain: 0.09, breakPx: 20, kind: 'pin' });
  b.vx = 200;
  for (let i = 0; i <= 60; i += 10) {
    if (i > 0) for (let s = 0; s < 10; s += 1) stepWorld(world, 1 / 60);
    const dx = (b.x - 30) - (a.x + 30);
    const dy = b.y - a.y;
    console.log(`step ${i}: gap=${Math.hypot(dx, dy).toFixed(2)} ax=${a.x.toFixed(1)} bx=${b.x.toFixed(1)} avx=${a.vx.toFixed(1)} bvx=${b.vx.toFixed(1)} joints=${world.joints.length}`);
  }
} else if (mode === 'beam') {
  // One beam pinned at both ends to two anchors, nothing else: does a pin hold?
  game.placements = [];
  loadLevel(game, 'bridge');
  // Remove the cart so it cannot interfere.
  game.world.bodies = game.world.bodies.filter((b) => b.group === 'terrain' || b.group === 'anchor');
  game.cart = null;
  place(game, 'beam', { x: 430, y: 567 }, { x: 640, y: 567 });
  startTest(game);
  for (let i = 0; i <= steps; i += 10) {
    if (i > 0) for (let s = 0; s < 10; s += 1) gameStep(game, 1 / 60);
    const beam = game.world.bodies.find((b) => b.group === 'beam');
    const j = game.world.joints[0];
    console.log(`step ${i}: joints=${game.world.joints.length} beamY=${beam ? beam.y.toFixed(1) : '-'} strain=${j ? j.strain.toFixed(3) : '-'}`);
  }
} else if (mode === 'cart') {
  // The cart alone on the flat left cliff: does the cruise control drive it right?
  startTest(game);
  for (let i = 0; i <= steps; i += 30) {
    if (i > 0) for (let s = 0; s < 30; s += 1) gameStep(game, 1 / 60);
    const c = game.cart.chassis;
    console.log(`step ${i}: cartX=${c.x.toFixed(0)} cartY=${c.y.toFixed(1)} chassisVx=${c.vx.toFixed(1)} chassisVy=${c.vy.toFixed(1)} state=${game.cartState}`);
  }
} else {
  // The full staged bridge from shots.js.
  place(game, 'beam', { x: 430, y: 567 }, { x: 640, y: 567 });
  place(game, 'beam', { x: 640, y: 567 }, { x: 850, y: 567 });
  place(game, 'beam', { x: 430, y: 567 }, { x: 640, y: 607 });
  place(game, 'beam', { x: 640, y: 607 }, { x: 850, y: 567 });
  place(game, 'beam', { x: 640, y: 567 }, { x: 640, y: 607 });
  startTest(game);
  for (let i = 0; i <= steps; i += 10) {
    if (i > 0) for (let s = 0; s < 10; s += 1) gameStep(game, 1 / 60);
    const beams = game.world.bodies.filter((b) => b.group === 'beam').map((b) => `${Math.round(b.x)},${Math.round(b.y)}`);
    const strains = game.world.joints.map((j) => +j.strain.toFixed(2));
    console.log(`step ${i}: joints=${game.world.joints.length} strains=[${strains.join(',')}] cartX=${Math.round(game.cart.chassis.x)} beams=[${beams.join(' ')}]`);
  }
}
