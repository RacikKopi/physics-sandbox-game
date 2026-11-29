// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between two modes — build, where placed parts are frozen, and
// test, where the physics runs and the challenge is scored.
//
// ?seed=N fixes the staged layout. ?shot=bridge|collapse|flight|build (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { STEP } from './config.js';
import { createGame, loadLevel, place, erase, clearParts, startTest, stopTest, quake, gameStep } from './world.js';
import { nearestSnap } from './parts.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { createSfx } from './audio.js';
import { createUI } from './ui.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const game = createGame();
game.ghost = null;
loadLevel(game, 'bridge');
const renderer = createRenderer(canvas);
const sfx = createSfx();

function announce(message) {
  status.textContent = message;
}

// World coordinates from CSS pixels on the canvas: the same scale-and-centre transform
// the renderer uses, so the ghost preview lands exactly under the pointer.
function toWorld(cx, cy) {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / 1280, rect.height / 720);
  const ox = (rect.width - 1280 * scale) / 2;
  const oy = (rect.height - 720 * scale) / 2;
  return { x: (cx - ox) / scale, y: (cy - oy) / scale };
}

const ui = createUI(game, {
  onTool(id) {
    announce(`${id} tool.`);
  },
  onTest() {
    toggleTest();
  },
  onQuake() {
    quake(game);
    sfx.thud(0.8);
    ui.refresh();
  },
  onClear() {
    clearParts(game);
    sfx.click();
    ui.refresh();
    announce('Cleared. Build again.');
  },
  onLevel(id) {
    loadLevel(game, id);
    game.ghost = null;
    ui.refresh();
    announce(`${id} level.`);
  },
});

function toggleTest() {
  sfx.unlock();
  if (game.mode === 'test') {
    stopTest(game);
    announce('Back to build. Parts frozen again.');
  } else {
    startTest(game);
    sfx.click();
    announce('Testing. Physics live.');
  }
  ui.refresh();
}

game.onEvent = (event) => {
  if (event.type === 'impact') sfx.thud(event.strength);
  else if (event.type === 'break') sfx.snap();
  else if (event.type === 'win') sfx.win();
  else if (event.type === 'lose') sfx.lose();
  else if (event.type === 'target') sfx.target();
};

const input = createInput(canvas, toWorld, {
  currentTool: () => ui.currentTool(),
  onPlace(tool, p) {
    sfx.unlock();
    const made = place(game, tool, p, null);
    if (made) {
      sfx.place();
      ui.refresh();
    } else {
      announce('Nothing placed there.');
    }
  },
  onErase(p) {
    const removed = erase(game, p.x, p.y);
    if (removed) {
      sfx.click();
      ui.refresh();
    }
  },
  onDragPreview(drag, p) {
    const snap = nearestSnap(game.world, p.x, p.y);
    game.ghost = {
      tool: drag.tool,
      x1: drag.x1,
      y1: drag.y1,
      x2: snap ? snap.x : p.x,
      y2: snap ? snap.y : p.y,
      snap,
    };
  },
  onDragEnd(drag, p) {
    game.ghost = null;
    const made = place(game, drag.tool, { x: drag.x1, y: drag.y1 }, p);
    if (made) {
      sfx.place();
      ui.refresh();
    }
  },
  onDragCancel() {
    game.ghost = null;
  },
});

function handleActions() {
  for (const action of input.takeActions()) {
    if (action === 'test') toggleTest();
    else if (action === 'clear') {
      clearParts(game);
      ui.refresh();
    } else if (action === 'quake') {
      quake(game);
      ui.refresh();
    } else if (action === 'reset' || action === 'build') {
      stopTest(game);
      ui.refresh();
    } else if (action.startsWith('tool:')) {
      ui.setTool(action.slice(5));
    } else if (action.startsWith('level:')) {
      loadLevel(game, action.slice(6));
      game.ghost = null;
      ui.refresh();
    }
  }
}

function runShot(name) {
  game.shotMode = true;
  stageShot(name, game, seed);
  ui.refresh();
  let painted = 0;
  function paint() {
    renderer.draw(game);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let accumulator = 0;
  let last = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    while (accumulator >= STEP) {
      gameStep(game, STEP);
      accumulator -= STEP;
    }
    renderer.draw(game);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.mode === 'test') {
      stopTest(game);
      ui.refresh();
      announce('Back to build — the tab was hidden.');
    }
  });

  ui.refresh();
  announce('Tumbleyard. Build with the toolbar, then press Test.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
