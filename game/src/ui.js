// The DOM toolbar above the canvas: level picker, seven tools, and the Test / Quake /
// Clear actions, plus the hint bar under the canvas. The toolbar is ordinary HTML, so
// it shows in the screenshots exactly as the player sees it. Keyboard shortcuts mirror
// every button; main.js owns the tool state, this module owns the buttons.

import { TOOLS, LEVELS } from './config.js';

export function createUI(game, hooks) {
  const toolButtons = [...document.querySelectorAll('[data-tool]')];
  const levelButtons = [...document.querySelectorAll('[data-level]')];
  const testButton = document.getElementById('btn-test');
  const quakeButton = document.getElementById('btn-quake');
  const clearButton = document.getElementById('btn-clear');
  const hintBar = document.getElementById('hint');
  const statusBar = document.getElementById('status-bar');

  let currentTool = 'beam';

  function refresh() {
    for (const b of toolButtons) b.classList.toggle('active', b.dataset.tool === currentTool);
    for (const b of levelButtons) b.classList.toggle('active', b.dataset.level === game.levelId);
    testButton.textContent = game.mode === 'test' ? '■ Back to build' : '▶ Test it';
    testButton.classList.toggle('live', game.mode === 'test');
    quakeButton.disabled = game.levelId !== 'tower';
    const tool = TOOLS.find((t) => t.id === currentTool);
    const level = LEVELS[game.levelId];
    hintBar.textContent = game.mode === 'test'
      ? 'Testing — press Space or “Back to build” to adjust your build.'
      : `${tool.hint} — ${level.goal}`;
    statusBar.textContent = game.mode === 'test'
      ? `Testing ${level.name} · ${game.partsUsed} parts`
      : `${level.name} · ${game.partsUsed} parts placed · budget ${level.budget} beams`;
  }

  for (const b of toolButtons) {
    b.addEventListener('click', () => {
      currentTool = b.dataset.tool;
      hooks.onTool(currentTool);
      refresh();
    });
  }
  for (const b of levelButtons) {
    b.addEventListener('click', () => {
      hooks.onLevel(b.dataset.level);
      refresh();
    });
  }
  testButton.addEventListener('click', () => {
    hooks.onTest();
    refresh();
  });
  quakeButton.addEventListener('click', () => {
    hooks.onQuake();
    refresh();
  });
  clearButton.addEventListener('click', () => {
    hooks.onClear();
    refresh();
  });

  return {
    refresh,
    currentTool: () => currentTool,
    setTool(id) {
      currentTool = id;
      refresh();
    },
  };
}
