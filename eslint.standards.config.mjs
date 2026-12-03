// Progressive diff-gated coding standards & readability ESLint config (E9 + E16).
//
// Kept strictly separate from eslint.config.mjs (permanent bug-only gate) so
// legacy files, vm-stamp.json hashed modules, and .gitattributes-sealed files
// suffer zero gratuitous style churn. Run via `npm run qa:standards` (--diff by
// default; --all for full-repo reporting). Zero extra npm dependencies.
import globals from 'globals';

const PARSER = Object.freeze({ ecmaVersion: 'latest', sourceType: 'module' });

const SERVER_WEB_GLOBALS = Object.freeze({
  Request: 'readonly',
  Response: 'readonly',
  Headers: 'readonly',
  URL: 'readonly',
  TextEncoder: 'readonly',
  TextDecoder: 'readonly',
});

const MIXED_PACK_PREFIX_RE = /^(?:roP|RoP)[1-6]/;

function collectPatternIdentifiers(pattern, out = []) {
  if (!pattern) return out;
  if (pattern.type === 'Identifier') out.push(pattern);
  else if (pattern.type === 'ObjectPattern') {
    for (const p of pattern.properties) collectPatternIdentifiers(p.value || p.argument, out);
  } else if (pattern.type === 'ArrayPattern') {
    for (const el of pattern.elements) collectPatternIdentifiers(el, out);
  } else if (pattern.type === 'RestElement') collectPatternIdentifiers(pattern.argument, out);
  else if (pattern.type === 'AssignmentPattern') collectPatternIdentifiers(pattern.left, out);
  return out;
}

const ropStandardsPlugin = {
  meta: { name: 'rop-standards', version: '1.0.0' },
  rules: {
    'no-mixed-pack-prefix': {
      meta: {
        type: 'suggestion',
        docs: { description: 'Disallow roP<N>* and RoP<N>* mixed-case drift on exported identifiers' },
        schema: [],
      },
      create(context) {
        const checkId = (node) => {
          if (!node || typeof node.name !== 'string') return;
          if (MIXED_PACK_PREFIX_RE.test(node.name)) {
            context.report({
              node,
              message: `Exported identifier '${node.name}' uses mixed pack prefix (roP/RoP); use canonical ropN*/RopN*/ROPn_* or unprefixed pack-scoped names.`,
            });
          }
        };
        return {
          ExportNamedDeclaration(node) {
            if (node.declaration) {
              const d = node.declaration;
              if (d.id) checkId(d.id);
              for (const decl of d.declarations || []) {
                for (const id of collectPatternIdentifiers(decl.id)) checkId(id);
              }
            }
            for (const spec of node.specifiers || []) {
              if (spec.exported) checkId(spec.exported);
            }
          },
        };
      },
    },
    'no-silent-catch': {
      meta: {
        type: 'problem',
        docs: { description: 'Disallow empty catch blocks unless explicitly documented with an expected: boundary comment' },
        schema: [],
      },
      create(context) {
        const sourceCode = context.sourceCode;
        return {
          CatchClause(node) {
            if (!node.body || node.body.body.length > 0) return;
            const comments = sourceCode.getCommentsInside(node.body);
            const approved = comments.some((c) => /^\s*expected:/i.test(c.value));
            if (!approved) {
              context.report({
                node: node.body,
                message: 'Empty catch block without explicit boundary rationale (`/* expected: ... */`).',
              });
            }
          },
        };
      },
    },
  },
};

export const STANDARDS_RULES = Object.freeze({
  // Progressive bug rules (deferred from eslint.config.mjs until existing 9 hits in src/ are cleared)
  'no-loss-of-precision': 'error',
  'no-case-declarations': 'error',
  'no-throw-literal': 'error',
  'no-unreachable-loop': 'error',
  'no-empty': ['error', { allowEmptyCatch: true }],
  // E9 consistency rules
  'preserve-caught-error': 'error',
  'no-duplicate-imports': 'error',
  'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
  'no-shadow': 'error',
  'prefer-const': 'error',
  'no-promise-executor-return': 'error',
  'no-unmodified-loop-condition': 'error',
  'max-params': ['error', 6],
  'no-restricted-syntax': [
    'error',
    {
      selector: 'ExportAllDeclaration',
      message: 'Avoid `export *`; use explicit named exports (zero re-export barrel shims).',
    },
    {
      selector: 'AssignmentExpression[left.type="MemberExpression"][left.object.type="ThisExpression"][left.property.name="name"][right.type="TemplateLiteral"]',
      message: 'Keep Error subclass `this.name` static (new.target.name); put discriminant tokens in `.code`.',
    },
  ],
  // E16 Wave 0 complexity ceilings on new/edited code
  'max-depth': ['error', 4],
  complexity: ['error', 25],
  'max-lines-per-function': ['error', { max: 120, skipBlankLines: true, skipComments: true }],
  // Custom inline repo rules
  'rop-standards/no-mixed-pack-prefix': 'error',
  'rop-standards/no-silent-catch': 'error',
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
      'tests/**',
      'tools/**',
    ],
  },
  {
    files: ['src/**/*.js'],
    plugins: { 'rop-standards': ropStandardsPlugin },
    languageOptions: { ...PARSER, globals: { ...globals.browser } },
    rules: {
      ...STANDARDS_RULES,
      'no-console': 'error',
    },
  },
  {
    files: ['src/platform/adapters/logger.js'],
    rules: {
      'no-console': 'off',
    },
  },
  {
    files: ['server/**/*.js'],
    plugins: { 'rop-standards': ropStandardsPlugin },
    languageOptions: { ...PARSER, globals: { ...globals.node, ...SERVER_WEB_GLOBALS } },
    rules: {
      ...STANDARDS_RULES,
      'no-console': 'off',
    },
  },
  {
    files: ['scripts/**/*.mjs'],
    plugins: { 'rop-standards': ropStandardsPlugin },
    languageOptions: { ...PARSER, globals: { ...globals.node } },
    rules: {
      ...STANDARDS_RULES,
      'no-console': 'off',
    },
  },
  {
    files: ['src/game/rop3/minigames/native.js'],
    linterOptions: { reportUnusedDisableDirectives: 'off' },
  },
];
