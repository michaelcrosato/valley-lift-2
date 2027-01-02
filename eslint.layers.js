/**
 * The layers, from the inside out. Each may import itself and what is listed for it, nothing else.
 *
 *   kernel        the feature system, world state, events, saves, maths. Imports nothing of ours.
 *   world         pure data and queries about the valley, for both the simulation and the picture.
 *   feature sim   api.ts, sim.ts, sim/ and any other .ts of its own: what happens. Runs in Node with no graphics.
 *   hosts         view, ui, input, audio, text: what you see, press, hear and read.
 *   feature face  view.ts, view/, controls.ts, ui.tsx, ui/, audio.ts, text.ts: what one feature adds to the hosts.
 *   app           puts it all together, without knowing which features there are.
 *
 * tests/layers.test.ts breaks every one of these rules on purpose, to prove they work.
 */
const no = (regex, message) => ({ regex, message });

const GRAPHICS = no(
  '^(three|preact|@preact|idb)(/|$)',
  "Simulation code must run without a browser. Put this in the feature's view.ts or ui.tsx.",
);
const HOSTS = no(
  '^#(view|ui|input|audio|text|app)/',
  'Simulation code must not know about screens, sound, words or devices. Emit an event and let them react.',
);
const INSIDES = no(
  '^#features/[^/]+/(?!api\\.ts$)',
  'Import another feature only through its api.ts. That is the part it promises to keep stable.',
);
const FEATURES = no('^#features/', 'Features plug into this. It must work without knowing any of them.');
const NAMES = no(
  '^#features/',
  'The app finds features by their file names. It must not know any one of them.',
);
const APP = no('^#app/', 'The app puts the parts together. No part may import it.');
const FACE = no(
  '^\\.\\.?/(.*/)?(view|controls|ui|audio|text)(\\.tsx?$|/)',
  "Simulation code must not import its own feature's picture, screens or words.",
);
const OUT = no('^\\.\\./\\.\\./', 'Use the # paths to reach another layer, so the rules can see it.');

const layer = (files, patterns, except = []) => ({
  files,
  ignores: ['**/*.test.ts', ...except],
  rules: { 'no-restricted-imports': ['error', { patterns }] },
});

/** @type {import('eslint').Linter.Config[]} */
export const layers = [
  layer(
    ['src/kernel/**/*.ts'],
    [GRAPHICS, HOSTS, FEATURES, no('^#world/', 'The kernel knows nothing about the game.')],
  ),
  layer(['src/world/**/*.ts'], [GRAPHICS, HOSTS, FEATURES]),
  layer(
    // The faces below come later and replace this for their own files.
    ['src/features/*/*.ts', 'src/features/*/sim/**/*.ts'],
    [GRAPHICS, HOSTS, INSIDES, FACE, OUT],
  ),
  layer(['src/{view,ui,input,audio,text}/**/*.{ts,tsx}'], [FEATURES, APP]),
  layer(
    [
      'src/features/*/{view,controls,audio,text}.ts',
      'src/features/*/ui.tsx',
      'src/features/*/{view,ui,audio}/**/*.{ts,tsx}',
    ],
    [INSIDES, APP, OUT],
  ),
  // The autopilot plays the game for tests, so it has to know what it is playing.
  layer(['src/app/**/*.{ts,tsx}'], [NAMES], ['src/app/debug/**']),
];

/** Files that must give the same answer every time they run. */
export const SIM_FILES = [
  'src/kernel/**/*.ts',
  'src/world/**/*.ts',
  'src/features/*/!(view|controls|audio|text).ts',
  'src/features/*/sim/**/*.ts',
];
