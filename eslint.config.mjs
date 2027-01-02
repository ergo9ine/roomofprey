// Permanent static gate: bug-finding rules only, no style churn.
//
// Split contract (E9):
// - CORE_BUG_RULES (4 rules) apply to tests/**/*.js|mjs, preserving all
//   .gitattributes byte-sealed audit tests and closure-extraction suites.
// - STRICT_BUG_RULES (25 zero-churn bug-finding rules) apply to src/**/*.js,
//   server/**/*.js, scripts/**/*.mjs, eslint.config.mjs, and
//   eslint.standards.config.mjs.
// - Progressive style, naming, arity, error-shape, and complexity standards
//   live separately in eslint.standards.config.mjs (`npm run qa:standards`).
//
// Environments are per-layer and accurate:
// - src/**/*.js: browser globals (app/renderer touch document/window;
//   game/resource/storage modules are browser-safe pure JS).
// - server/**/*.js: Node + Web Fetch globals (HTTP/SQLite local save service & Worker API).
// - scripts/**/*.mjs: Node globals (runners use fs/child_process/http).
// - tests/**/*.js|mjs: Node + browser (unit suites run browser-safe
//   modules under Node, some with DOM shims).
// - eslint*.config.mjs: Node globals (flat-config modules).
import { createRequire } from 'node:module';
import globals from 'globals';

export const CORE_BUG_RULES = Object.freeze({
  'no-undef': 'error',
  'no-dupe-args': 'error',
  'no-unreachable': 'error',
  'no-global-assign': 'error',
});

export const STRICT_BUG_RULES = Object.freeze({
  ...CORE_BUG_RULES,
  eqeqeq: ['error', 'smart'],
  'no-var': 'error',
  'no-dupe-keys': 'error',
  'no-duplicate-case': 'error',
  'no-dupe-class-members': 'error',
  'no-redeclare': 'error',
  'no-self-assign': 'error',
  'no-self-compare': 'error',
  'no-constant-condition': ['error', { checkLoops: 'allExceptWhileTrue' }],
  'no-fallthrough': 'error',
  'no-unsafe-finally': 'error',
  'no-async-promise-executor': 'error',
  'no-cond-assign': 'error',
  'default-case-last': 'error',
  'array-callback-return': 'error',
  'no-constructor-return': 'error',
  'no-constant-binary-expression': 'error',
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'no-template-curly-in-string': 'error',
});

const SERVER_WEB_GLOBALS = Object.freeze({
  Request: 'readonly',
  Response: 'readonly',
  Headers: 'readonly',
  URL: 'readonly',
  TextEncoder: 'readonly',
  TextDecoder: 'readonly',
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
      'scratch/**',
      '.venv-audit/**',
      '.cache/**',
      'reference/**',
    ],
  },
  {
    files: ['src/**/*.js'],
    languageOptions: { ...PARSER, globals: { ...globals.browser } },
    rules: { ...STRICT_BUG_RULES },
  },
  {
    files: ['server/**/*.js'],
    languageOptions: { ...PARSER, globals: { ...globals.node, ...SERVER_WEB_GLOBALS } },
    rules: { ...STRICT_BUG_RULES },
  },
  {
    files: ['scripts/**/*.mjs'],
    languageOptions: { ...PARSER, globals: { ...globals.node } },
    rules: { ...STRICT_BUG_RULES },
  },
  {
    files: ['tests/**/*.js', 'tests/**/*.mjs'],
    languageOptions: { ...PARSER, globals: { ...globals.browser, ...globals.node } },
    rules: { ...CORE_BUG_RULES },
  },
  {
    files: ['eslint.config.mjs', 'eslint.standards.config.mjs'],
    languageOptions: { ...PARSER, globals: { ...globals.node } },
    rules: { ...STRICT_BUG_RULES },
  },
  // The only stale directive left in a stamped file: src/packs/rop3/{domain,application} is hashed into tests/fixtures/rop3-routes/vm-stamp.json, so deleting
  // the dead `eslint-disable-line no-shadow` comment would force `npm run rop3:regen` for zero behaviour. The rule is not enabled anywhere
  // (see the header), so the directive is inert; do not report it for this one file. Other files still report unused directives.
  {
    files: ['src/packs/rop3/domain/minigames/native.js'],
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
