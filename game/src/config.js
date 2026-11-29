// TUMBLEYARD — a physics sandbox builder.
// Every tuning number, colour and level layout in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends
// on the screen size. All distances are pixels, all masses are arbitrary units where a
// wooden beam weighs 1 per 40 px of length.

export const FIELD = { width: 1280, height: 720, groundY: 640 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** Gravity, px/s^2. Strong enough that a dropped ball feels heavy, light enough that a
 *  bridge can hold. */
export const GRAVITY = 1400;

/** How many solver passes each step runs over joints and contacts. High, because a
 *  truss is a closed loop of pins and Gauss-Seidel converges slowly on loops. */
export const SOLVER_ITERATIONS = 20;

/** A joint snaps when its strain (stretch beyond rest length, as a fraction) passes this. */
export const BEAM_BREAK_STRAIN = 0.09;
export const ROPE_BREAK_STRAIN = 0.22;

/** Beam geometry: beams are planks this thick; length comes from the drag. */
export const BEAM = {
  thickness: 14,
  minLength: 36,
  maxLength: 320,
  density: 1 / 80, // mass per px of length — light enough that a truss holds itself up
  snapRadius: 26, // px from an endpoint or anchor a new beam end will snap to
  breakStrain: BEAM_BREAK_STRAIN,
};

export const BLOCK = { size: 46, density: 0.02, rest: 0.05 };
export const BALL = { radius: 22, density: 0.09, rest: 0.25 }; // steel: heavy for its size
export const WHEEL = { radius: 26, density: 0.03, rest: 0.35 };
export const ROPE = { segments: 10, segmentLength: 14, breakStrain: ROPE_BREAK_STRAIN };

/** The little cart that tests your bridge. One rigid body; its wheels are drawn on it
 *  and spin with the distance travelled. A cruise control gently drives the chassis
 *  toward its target speed while the test runs. */
export const CART = {
  chassisW: 74,
  chassisH: 22,
  wheelR: 11, // visual only — the wheels are drawn, not simulated
  wheelGap: 44,
  cruiseSpeed: 130, // px/s the chassis is driven toward while testing
};

export const PARTICLES = { max: 400 };

/** Colours: a warm workshop yard — paper sky, ochre cliffs, timber and steel. */
export const PALETTE = {
  skyTop: '#bfe3f2',
  skyBottom: '#f6ead2',
  cloud: '#ffffff',
  hillFar: '#c9d9a8',
  hillNear: '#a8c48a',
  cliff: '#c98f5a',
  cliffDark: '#a86f3e',
  cliffTop: '#8a9a5b',
  ground: '#7d5a3a',
  groundTop: '#9c7a4e',
  chasm: '#5d4030',
  wood: '#b07a3e',
  woodDark: '#8a5c28',
  woodLight: '#d09a58',
  steel: '#7f8b98',
  steelDark: '#5a6673',
  crate: '#d9a441',
  crateDark: '#a87c2a',
  rope: '#e8dcc0',
  rubber: '#33393f',
  cart: '#d94f3d',
  cartDark: '#a83226',
  flag: '#2e9e5b',
  target: '#e5534b',
  text: '#2b2620',
  muted: '#6b6257',
  panel: '#fff8ea',
  panelEdge: '#d8c9a8',
  accent: '#2e7d5b',
  danger: '#c0392b',
  ghost: 'rgba(46, 125, 91, 0.45)',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const FONT_DISPLAY = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Tools on the toolbar, in order. */
export const TOOLS = [
  { id: 'beam', label: 'Beam', key: '1', hint: 'Drag between two points to lay a plank' },
  { id: 'block', label: 'Block', key: '2', hint: 'Click to drop a crate' },
  { id: 'ball', label: 'Ball', key: '3', hint: 'Click to drop a heavy steel ball' },
  { id: 'wheel', label: 'Wheel', key: '4', hint: 'Click to drop a rolling wheel' },
  { id: 'rope', label: 'Rope', key: '5', hint: 'Drag between two points to hang a rope' },
  { id: 'anchor', label: 'Anchor', key: '6', hint: 'Click to pin a point in the air' },
  { id: 'erase', label: 'Erase', key: '7', hint: 'Click a part to remove it' },
];

/** The three yards. Each level is a static layout plus a challenge. */
export const LEVELS = {
  bridge: {
    id: 'bridge',
    name: 'Bridge the Gap',
    goal: 'Build a bridge across the chasm, then press TEST — get the cart to the green flag. Tip: triangles hold; brace your beams diagonally.',
    budget: 12, // max beams; blocks/balls/wheels/ropes are free but count as parts
  },
  tower: {
    id: 'tower',
    name: 'Tower Up',
    goal: 'Stack the tallest tower on the platform, then press QUAKE and see what survives.',
    budget: 24,
  },
  free: {
    id: 'free',
    name: 'Free Play',
    goal: 'An open yard: ramp, seesaw, wrecking ball and three targets. Knock them all down.',
    budget: 40,
  },
};

/** Where the best score per level is kept between visits (this browser only). */
export const BEST_KEY = 'tumbleyard.best';
