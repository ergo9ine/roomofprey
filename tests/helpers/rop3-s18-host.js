/** S18 host-function extraction for the pack-3 timer/clock tests.
 *
 * The committed app harnesses execute the REAL production functions sliced
 * out of `src/app.js` (never a re-typed copy). This helper only locates the
 * AST nodes; the tests bind the parameters each function closes over.
 */
import fs from 'node:fs';
import { parse } from 'acorn';

export const APP_SOURCE = fs.readFileSync(new URL('../../src/packs/rop3/index.js', import.meta.url), 'utf8');
const AST = parse(APP_SOURCE, { ecmaVersion: 'latest', sourceType: 'module', range: true });

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (node.type) visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach((child) => walk(child, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}

/** Exactly one FunctionDeclaration named `name`, source text included. */
export function functionSource(name) {
  const found = [];
  walk(AST, (node) => {
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found.push(node);
  });
  if (found.length !== 1) throw new Error(`expected exactly one function ${name}, found ${found.length}`);
  return APP_SOURCE.slice(found[0].start, found[0].end);
}

/** Exactly one method `key` inside the object literal assigned to `objectName`. */
export function objectMethodSource(objectName, key) {
  const methods = [];
  walk(AST, (node) => {
    if (node.type !== 'VariableDeclarator' || node.id?.name !== objectName) return;
    if (node.init?.type !== 'ObjectExpression') return;
    for (const prop of node.init.properties) {
      if (prop.type === 'Property' && prop.key?.name === key) methods.push(prop);
    }
  });
  if (methods.length !== 1) throw new Error(`expected exactly one ${objectName}.${key}, found ${methods.length}`);
  return APP_SOURCE.slice(methods[0].start, methods[0].end);
}

/** Build an `vm` context with the production snippets evaluated as globals. */
export function hostContext(vm, globals, snippets) {
  const context = vm.createContext(globals);
  vm.runInContext(snippets.join('\n'), context, { timeout: 10000 });
  return context;
}
