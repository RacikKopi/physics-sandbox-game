// Pointer and keyboard input. Pointer events give world coordinates through the
// toWorld function main.js supplies (the canvas scales the 1280x720 field to the
// window). Beams and ropes are drags; everything else places on press; the eraser
// keeps erasing while held. Keyboard shortcuts mirror the toolbar.

export function createInput(canvas, toWorld, hooks) {
  const input = {
    pointer: { x: 0, y: 0, down: false },
    dragging: null, // { tool, x1, y1 } while a beam/rope drag is in progress
    actions: [],
  };

  function posOf(event) {
    const rect = canvas.getBoundingClientRect();
    return toWorld(event.clientX - rect.left, event.clientY - rect.top);
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    const p = posOf(event);
    input.pointer.x = p.x;
    input.pointer.y = p.y;
    input.pointer.down = true;
    const tool = hooks.currentTool();
    if (tool === 'beam' || tool === 'rope') {
      input.dragging = { tool, x1: p.x, y1: p.y };
    } else if (tool === 'erase') {
      hooks.onErase(p);
    } else {
      hooks.onPlace(tool, p);
    }
  });

  canvas.addEventListener('pointermove', (event) => {
    const p = posOf(event);
    input.pointer.x = p.x;
    input.pointer.y = p.y;
    if (input.dragging) hooks.onDragPreview(input.dragging, p);
    else if (input.pointer.down && hooks.currentTool() === 'erase') hooks.onErase(p);
  });

  canvas.addEventListener('pointerup', (event) => {
    const p = posOf(event);
    input.pointer.down = false;
    if (input.dragging) {
      hooks.onDragEnd(input.dragging, p);
      input.dragging = null;
    }
  });

  canvas.addEventListener('pointercancel', () => {
    input.pointer.down = false;
    input.dragging = null;
    hooks.onDragCancel();
  });

  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  const keyMap = {
    ' ': 'test',
    c: 'clear',
    q: 'quake',
    r: 'reset',
    Escape: 'build',
    1: 'tool:beam',
    2: 'tool:block',
    3: 'tool:ball',
    4: 'tool:wheel',
    5: 'tool:rope',
    6: 'tool:anchor',
    7: 'tool:erase',
    b: 'level:bridge',
    t: 'level:tower',
    f: 'level:free',
  };
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const action = keyMap[event.key.toLowerCase()] ?? keyMap[event.key];
    if (!action) return;
    if (action === 'test' || action === ' ') event.preventDefault();
    if (action === 'test') event.preventDefault();
    input.actions.push(action);
  });

  input.takeActions = () => {
    const out = input.actions;
    input.actions = [];
    return out;
  };

  return input;
}
