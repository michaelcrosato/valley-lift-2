import js from '@eslint/js';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';
import tseslint from 'typescript-eslint';

/**
 * The layers, from the inside out. A layer may import itself and anything listed for it, nothing else.
 *
 *   kernel      the feature system, world state, events, saves, maths. Imports nothing of ours.
 *   world       pure data and queries about the valley that both the simulation and the picture need.
 *   feature sim what happens. Runs in Node with no graphics.
 *   view / ui / input / audio / text   hosts for what you see, press, hear and read.
 *   feature view, ui, text             what one feature adds to those hosts.
 *   app         puts it all together.
 */
const SIM_FILES = [
  'src/kernel/**/*.ts',
  'src/world/**/*.ts',
  'src/features/*/api.ts',
  'src/features/*/sim.ts',
  'src/features/*/sim/**/*.ts',
];

const no = (group, message) => ({ group, message });
const NO_GRAPHICS = no(
  ['three', 'three/*', 'preact', 'preact/*', '@preact/*', 'idb'],
  "Simulation code must run without a browser. Put this in the feature's view.ts or ui.tsx.",
);
const NO_HOSTS = no(
  ['#view/*', '#ui/*', '#input/*', '#audio/*', '#app/*'],
  'Simulation code must not know about screens, sound or devices. Emit an event and let the view react.',
);
const NO_DEEP = no(
  ['#features/*/!(api.ts)', '#features/*/*/**'],
  'Import another feature only through its api.ts. That is the part it promises to keep stable.',
);

export default tseslint.config(
  { ignores: ['dist/', 'dist-single/', 'out/', 'coverage/', 'assets/built/', 'node_modules/'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.app.json', './tsconfig.node.json'],
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true, allowBoolean: true },
      ],
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
      // Typed arrays and tuples are indexed in tight loops where the bounds are known.
      '@typescript-eslint/no-non-null-assertion': 'off',
      '@typescript-eslint/no-unnecessary-condition': ['error', { allowConstantLoopConditions: true }],
      eqeqeq: 'error',
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: SIM_FILES,
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [NO_GRAPHICS, NO_HOSTS, NO_DEEP] }],
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Use world.rng(name), so a save replays the same way.',
        },
        { object: 'Date', property: 'now', message: 'Use world.time. The simulation has its own clock.' },
      ],
    },
  },
  {
    files: ['src/kernel/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            NO_GRAPHICS,
            NO_HOSTS,
            no(
              ['#features/*', '#world/*'],
              'The kernel knows nothing about the game. Features plug into it.',
            ),
          ],
        },
      ],
    },
  },
  {
    files: [
      'src/features/*/view.ts',
      'src/features/*/view/**/*.ts',
      'src/features/*/ui.tsx',
      'src/features/*/ui/**/*.tsx',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: [NO_DEEP, no(['#app/*'], 'Features plug into the app. They never import it.')] },
      ],
    },
  },
  {
    files: ['src/**/*.tsx'],
    plugins: { 'react-hooks': reactHooks },
    rules: { ...reactHooks.configs.recommended.rules },
  },
  {
    files: ['tools/**/*.ts', 'tests/**/*.ts', '**/*.test.ts', '*.config.ts'],
    languageOptions: { globals: { ...globals.node } },
    rules: { 'no-console': 'off' },
  },
  {
    files: ['eslint.config.js'],
    extends: [tseslint.configs.disableTypeChecked],
    languageOptions: { parserOptions: { project: null } },
  },
);
