// Pure source admission only. Importing this tool runs no app or minigame.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { parse } from 'acorn';
import { analyze } from 'eslint-scope';
import { NORMAL_SOURCE_MODULE_LIMIT_BYTES } from './rop1-normal-source-limit.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const identifier = (node, name) => node?.type === 'Identifier' && node.name === name;
const member = (node, object, property) => node?.type === 'MemberExpression' && !node.computed && !node.optional
  && identifier(node.object, object) && identifier(node.property, property);
const call = (node, object, property) => node?.type === 'CallExpression' && !node.optional
  && node.arguments.length === 0 && member(node.callee, object, property);

/**
 * The one original controller defaultNow alias, not a general alias allowlist.
 * A caller must separately admit the exact src/minigames/controller.js module,
 * original bytes and private Inspector script/context/compiled hash. This pure
 * AST result neither executes source nor establishes live/security ownership.
 * The Date fallback remains the existing clockSites() lane; only perf.now() is
 * returned here, with the same receipt fields as that existing inventory.
 */
export function deriveNormalMiniClockSites(source) {
  assert.equal(typeof source, 'string', 'Exact UTF8 source text required');
  assert.ok(source.length > 0 && Buffer.byteLength(source) <= NORMAL_SOURCE_MODULE_LIMIT_BYTES, 'Bounded controller source required');
  const ast = parse(source, { ecmaVersion: 'latest', sourceType: 'module', ranges: true, locations: true });
  const declarations = ast.body.filter(node => node.type === 'VariableDeclaration'
    && node.declarations.some(declaration => identifier(declaration.id, 'defaultNow')));
  assert.equal(declarations.length, 1, 'Exactly one original top-level defaultNow declaration');
  const declaration = declarations[0];
  assert.ok(declaration.kind === 'const' && declaration.declarations.length === 1, 'Original const defaultNow binding required');
  const definition = declaration.declarations[0], fn = definition.init;
  assert.ok(identifier(definition.id, 'defaultNow') && fn?.type === 'ArrowFunctionExpression'
    && !fn.async && !fn.generator && fn.params.length === 0 && fn.body.type === 'BlockStatement'
    && fn.body.body.length === 3, 'Original synchronous zero-argument defaultNow body required');
  const [alias, guard, fallback] = fn.body.body;
  assert.ok(alias.type === 'VariableDeclaration' && alias.kind === 'const' && alias.declarations.length === 1
    && identifier(alias.declarations[0].id, 'perf') && member(alias.declarations[0].init, 'globalThis', 'performance'),
  'Original const perf = globalThis.performance required');
  const condition = guard.test, typeCheck = condition?.right;
  assert.ok(guard.type === 'IfStatement' && guard.alternate === null && condition?.type === 'LogicalExpression'
    && condition.operator === '&&' && identifier(condition.left, 'perf') && typeCheck?.type === 'BinaryExpression'
    && typeCheck.operator === '===' && typeCheck.left.type === 'UnaryExpression' && typeCheck.left.operator === 'typeof'
    && typeCheck.left.prefix && member(typeCheck.left.argument, 'perf', 'now')
    && typeCheck.right.type === 'Literal' && typeCheck.right.value === 'function'
    && guard.consequent.type === 'ReturnStatement' && call(guard.consequent.argument, 'perf', 'now'),
  'Original perf availability guard and direct perf.now() return required');
  assert.ok(fallback.type === 'ReturnStatement' && call(fallback.argument, 'Date', 'now'), 'Original Date.now() fallback required');

  const scopes = analyze(ast, { ecmaVersion: 2022, sourceType: 'module', optimistic: true, ignoreEval: true });
  const scope = scopes.acquire(fn), variable = scope?.set.get('perf');
  const aliasDefinition = alias.declarations[0];
  assert.ok(variable && variable.defs.length === 1 && variable.defs[0].node === aliasDefinition
    && variable.defs[0].parent === alias && variable.defs[0].parent.kind === 'const', 'Exact lexical perf const owner required');
  const readIds = [condition.left, typeCheck.left.argument.object, guard.consequent.argument.callee.object];
  assert.equal(variable.references.length, 4, 'Only original initialization and three perf reads are admitted');
  for (const reference of variable.references) {
    if (reference.identifier === aliasDefinition.id) assert.ok(reference.init && reference.isWrite() && !reference.isRead(), 'Only original perf initialization may write');
    else assert.ok(readIds.includes(reference.identifier) && reference.isRead() && !reference.isWrite(), 'Only original perf reads are admitted');
  }
  for (const globalId of [aliasDefinition.init.object, fallback.argument.callee.object]) {
    const reference = scope.references.find(row => row.identifier === globalId);
    assert.ok(reference && reference.resolved === null && reference.isRead() && !reference.isWrite(), 'Unshadowed original global clock source required');
  }
  for (const reference of scopes.globalScope.through) if (['globalThis', 'Date'].includes(reference.identifier.name))
    assert.ok(!reference.isWrite(), 'Reassignment of original global clock binding is not admitted');
  const moduleScope = scopes.scopes.find(row => row.type === 'module'), owner = moduleScope?.set.get('defaultNow');
  assert.ok(owner && owner.defs.length === 1 && owner.defs[0].node === definition, 'Unique original defaultNow lexical owner required');
  for (const reference of owner.references) assert.ok(!reference.isWrite()
    || (reference.identifier === definition.id && reference.init), 'Reassignment of defaultNow is not admitted');

  const invocation = guard.consequent.argument, callee = invocation.callee;
  return [{ kind: 'performance', line: callee.property.loc.start.line, column: callee.property.loc.start.column + 1,
    call_line: invocation.loc.start.line, call_column: invocation.loc.start.column + 1,
    start: invocation.start, end: invocation.end, sha256: sha(source.slice(invocation.start, invocation.end)),
    function_name: 'defaultNow', async: false }];
}
