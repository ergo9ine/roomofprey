// Shared helper for the pack-3 S21 round-2 tests: extracts the production
// function declarations of src/app.js (the browser host is one big closure that
// cannot be imported) so the real pump/slice/tap code runs under node:vm with
// only pixels, resources and platform plumbing replaced.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const source = readFileSync(new URL('../../src/packs/rop3/index.js', import.meta.url), 'utf8');
const { parse } = createRequire(import.meta.resolve('eslint'))('espree');
const tree = parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true });

export const appSource = source;

/** Source text of the named FunctionDeclarations of src/app.js. */
export function appFunctions(names) {
  const wanted = new Set(names);
  const found = new Map();
  (function walk(node) {
    if (!node?.type) return;
    if (node.type === 'FunctionDeclaration' && wanted.has(node.id?.name)) {
      assert.ok(!found.has(node.id.name), `duplicate ${node.id.name}`);
      found.set(node.id.name, source.slice(...node.range));
    }
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value?.type) walk(value);
    }
  })(tree);
  for (const name of wanted) assert.ok(found.has(name), `missing ${name}`);
  return [...found.values()].join('\n');
}
