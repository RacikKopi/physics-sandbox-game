// The screenshot scenes behind ?shot=bridge|collapse|flight|build. Each one stages a
// real game — the same place() and startTest() calls a player makes — then runs the
// physics forward a fixed number of steps from a seeded layout, so the frame is what a
// short session really looks like and the same seed always gives the same frame.
//
// bridge: a two-beam deck with a truss underneath, the cart halfway across.
// collapse: a seeded block tower, quaked mid-fall.
// flight: a steel ball and a wheel launched off the ramp, the wrecking ball swinging.
// build: build mode, one beam laid and the next one mid-drag as a ghost.

import { STEP } from './config.js';
import { createRandom } from './random.js';
import { gameStep, loadLevel, place, quake, startTest } from './world.js';

function runSteps(game, seconds) {
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i += 1) gameStep(game, STEP);
}

export function stageShot(name, game, seed) {
  const rng = createRandom(seed);
  if (name === 'collapse') {
    loadLevel(game, 'tower');
    // A slightly wonky tower: seeded horizontal jitter, two blocks wide at the base.
    let y = 600 - 23;
    for (let row = 0; row < 11; row += 1) {
      const count = row < 2 ? 2 : 1;
      for (let k = 0; k < count; k += 1) {
        const x = 640 + (count === 2 ? (k === 0 ? -24 : 24) : 0) + rng.range(-6, 6);
        place(game, 'block', { x, y }, null);
      }
      y -= 46;
    }
    startTest(game);
    runSteps(game, 0.5);
    quake(game);
    runSteps(game, 0.9);
    return { label: 'collapse' };
  }
  if (name === 'flight') {
    loadLevel(game, 'free');
    // A ball and a wheel launched off the ramp's high end, caught mid-flight over a
    // little pyramid they are about to smash into.
    const ball = place(game, 'ball', { x: 380, y: 480 }, null);
    const wheel = place(game, 'wheel', { x: 335, y: 455 }, null);
    place(game, 'block', { x: 560, y: 617 }, null);
    place(game, 'block', { x: 608, y: 617 }, null);
    place(game, 'block', { x: 584, y: 571 }, null);
    // Swing the wrecking ball.
    if (game.wreckingBall) game.wreckingBall.vx = -220;
    startTest(game);
    if (ball) {
      ball.vx = 300;
      ball.vy = -40;
    }
    if (wheel) {
      wheel.vx = 260;
      wheel.vy = -60;
    }
    runSteps(game, 0.3);
    return { label: 'flight' };
  }
  if (name === 'build') {
    loadLevel(game, 'bridge');
    place(game, 'beam', { x: 430, y: 567 }, { x: 640, y: 567 });
    place(game, 'block', { x: 210, y: 537 }, null);
    place(game, 'block', { x: 258, y: 537 }, null);
    // The next beam, mid-drag: ghost from the middle joint toward the far anchor.
    game.ghost = { tool: 'beam', x1: 640, y1: 560, x2: 800, y2: 560, snap: { x: 850, y: 560 } };
    return { label: 'build' };
  }
  // Default: bridge. A real truss, not two planks: two deck beams, two diagonals
  // down to a bottom joint, and a vertical post — every end pinned to another end
  // or an anchor, so the deck cannot fold into a V under the cart.
  loadLevel(game, 'bridge');
  place(game, 'beam', { x: 430, y: 567 }, { x: 640, y: 567 });
  place(game, 'beam', { x: 640, y: 567 }, { x: 850, y: 567 });
  place(game, 'beam', { x: 430, y: 567 }, { x: 640, y: 607 });
  place(game, 'beam', { x: 640, y: 607 }, { x: 850, y: 567 });
  place(game, 'beam', { x: 640, y: 567 }, { x: 640, y: 607 });
  place(game, 'block', { x: 210, y: 537 }, null);
  place(game, 'block', { x: 258, y: 537 }, null);
  startTest(game);
  runSteps(game, 3.2);
  return { label: 'bridge' };
}
