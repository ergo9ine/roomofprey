// Permanent static gate: bug-finding rules only, no style churn.
//
// Ownership: maintenance-tools (OpenCode). The runner owner installs the
// exact Node-compatible `eslint` + `globals` dev packages and wires the
// qa:* presets; this file must not be edited to add stylistic rules,
// auto-fix, broad suppressions, or arbitrary named globals.
//
// Covered rules (all "error", never auto-fixed by tooling here):
// - no-undef: catches typos and missing imports (e.g. a use of
//   INITIAL_BG_RESOLUTION without importing it from resources/maps.js).
// - no-dupe-args, no-unreachable, no-global-assign: classic bug shapes.
//
// Environments are per-layer and accurate:
// - src/**/*.js: browser globals (app/renderer touch document/window;
//   game/resource/storage modules are browser-safe pure JS).
// - scripts/**/*.mjs: Node globals (runners use fs/child_process/http).
// - tests/**/*.js|mjs: Node + browser (unit suites run browser-safe
//   modules under Node, some with DOM shims).
// - eslint.config.mjs itself: Node globals (flat-config module).
import { createRequire } from 'node:module';
import globals from 'globals';

const BUG_RULES = Object.freeze({
  'no-undef': 'error',
  'no-dupe-args': 'error',
  'no-unreachable': 'error',
  'no-global-assign': 'error',
});

const PARSER = Object.freeze({ ecmaVersion: 'latest', sourceType: 'module' });

// espree is ESLint's own parser: resolve it through eslint so no extra dev package has to be declared. This wrapper parses a module
// (import/export, top-level await) that is also allowed a top-level `return`, which espree only offers through `globalReturn`.
const espree = createRequire(import.meta.resolve('eslint'))('espree');
const WORKFLOW_BODY_PARSER = Object.freeze({
  meta: Object.freeze({ name: 'espree-workflow-body', version: '1' }),
  parse: (code, options) => espree.parse(code, { ...options, ecmaFeatures: { ...options.ecmaFeatures, globalReturn: true } }),
});

export default [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      '.analysis/**',
      'public/**',
      '**/__pycache__/**',
      '.serena/**',
    ],
  },
  {
    files: ['src/**/*.js'],
    languageOptions: { ...PARSER, globals: { ...globals.browser } },
    rules: { ...BUG_RULES },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { ...PARSER, globals: { ...globals.node } },
    rules: { ...BUG_RULES },
  },
  {
    files: ['tests/**/*.js', 'tests/**/*.mjs'],
    languageOptions: { ...PARSER, globals: { ...globals.browser, ...globals.node } },
    rules: { ...BUG_RULES },
  },
  {
    files: ['eslint.config.mjs'],
    languageOptions: { ...PARSER, globals: { ...globals.node } },
    rules: { ...BUG_RULES },
  },
  // The only stale directive left in a stamped file: src/game/rop3 is hashed into tests/fixtures/rop3-routes/vm-stamp.json, so deleting
  // the dead `eslint-disable-line no-shadow` comment would force `npm run rop3:regen` for zero behaviour. The rule is not enabled anywhere
  // (see the header), so the directive is inert; do not report it for this one file. Other files still report unused directives.
  {
    files: ['src/game/rop3/minigames/native.js'],
    linterOptions: { reportUnusedDisableDirectives: 'off' },
  },
  // Workflow-tool scripts (tools/rop-audit/*.workflow.js, also written by generate-workflow.mjs) are not plain modules: the tool runs the
  // file as the body of an async function, so they use `export const meta`, top-level await AND a top-level `return` (the script result).
  // Parse-only override; no rules or globals are added, so the runtime-injected names stay unchecked. Plain `ecmaFeatures.globalReturn` is
  // not usable here: ESLint clears it for sourceType 'module' (and 'commonjs' rejects `export`), hence the thin espree wrapper above.
  {
    files: ['**/*.workflow.js'],
    languageOptions: { ...PARSER, parser: WORKFLOW_BODY_PARSER },
  },
];
