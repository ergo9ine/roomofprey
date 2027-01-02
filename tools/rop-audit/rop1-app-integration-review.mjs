// Static transition proof only. Never imports/evaluates the application.
import assert from 'node:assert/strict';
import { parse } from 'acorn';
import { createHash } from 'node:crypto';

const sha = value => createHash('sha256').update(value).digest('hex');
export const PLACED_APP_SHA = '65bf748f02d9070c27f9a493b385d2b94bffb02dbbf0b90959392b169bdb37d1';
export const INT5_APP_SHA = '1415082196c876b8a6b0c6c53d6e431931fea5bc187e35e4e98ce86a7f1bd37d';
/** The latest reviewed master epoch (mini-timer-paint single-file host, mini-loader vm) that the pack-4 native-frame port +
 * series selector is reviewed against, and the merged host/vm that carry the pack-4 additions on top of it. */
export const MASTER_APP_SHA = 'b6fbbeca7a05eb53365bb361cb88172d00275932d6f9d6fd2817a50895face08';
export const MASTER_VM_SHA = '3d4385fd60a66d446765bfc3948bd933a417ff533344a40f4671ed1f2ba7bd69';
export const PACK4_APP_SHA = '5709b3366c13ced1f6da6d24fffa5b3cbb66e0f2db62f071e881cc3f8f28c727';
export const PACK4_VM_SHA = '1bfada230d04378f438837cae7b25ea37ad850f0ef68e3962ab11904b1f02a89';

/** Full ordered top-level statements are equal except the named Pack6 function
 * and two exact Pack6 import changes. This does NOT certify those modules'
 * import-time side effects or runtime game parity. Exact source epochs remain
 * a separate admission gate; this function never supplies a current hash. */
export function reviewInt5AppTransition(before, after) {
  assert.equal(sha(before), PLACED_APP_SHA, 'Reviewed pre-integration app required');
  assert.equal(sha(after), INT5_APP_SHA, 'Reviewed INT5 app required');
  const split = text => {
    const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module' });
    const retained = [], pack6Imports = [], pack6Functions = [];
    for (const node of ast.body) {
      if (node.type === 'ImportDeclaration' && node.source.value.includes('/rop6/')) {
        pack6Imports.push({ source: node.source.value, bindings: node.specifiers.map(s => {
          assert.equal(s.type, 'ImportSpecifier', 'Named Pack6 imports only');
          return [s.imported.name, s.local.name];
        }), text: text.slice(node.start, node.end) });
      } else if (node.type === 'FunctionDeclaration' && node.id.name === 'startRoP6') {
        pack6Functions.push({ name: node.id.name, bytes: Buffer.byteLength(text.slice(node.start, node.end)),
          sha256: sha(text.slice(node.start, node.end)) });
      } else retained.push({ type: node.type, text: text.slice(node.start, node.end) });
    }
    return { retained, pack6Imports, pack6Functions };
  };
  const a = split(before), b = split(after);
  assert.deepEqual(b.retained, a.retained, 'All other ordered top-level statement bytes unchanged');
  assert.equal(a.pack6Functions.length, 1); assert.equal(b.pack6Functions.length, 1);
  assert.notEqual(a.pack6Functions[0].sha256, b.pack6Functions[0].sha256);
  const expected = a.pack6Imports.map(row => ({ ...row, bindings: row.bindings.map(x => [...x]) }));
  const screens = expected.find(row => row.source === './ui/rop6/screens.js' && row.bindings.some(([n]) => n === 'rop6EpisodeEntryHit'));
  assert.ok(screens); screens.bindings.push(['rop6EpCloseHit', 'rop6EpCloseHit'], ['ROP6_EP_CLOSE', 'ROP6_EP_CLOSE']);
  const anchor = expected.findIndex(row => row.source === './render/rop6/theater-paint.js');
  assert.ok(anchor >= 0);
  expected.splice(anchor + 1, 0, { source: './ui/rop6/theater-touch.js', bindings: [['roP6TheaterOracleStrings', 'roP6TheaterOracleStrings']] });
  const metadata = rows => rows.map(({source, bindings}) => ({source, bindings}));
  assert.deepEqual(metadata(b.pack6Imports), metadata(expected), 'Only the two reviewed Pack6 import changes');
  return { status: 'EXACT_STATIC_TRANSITION', before_sha256: sha(before), after_sha256: sha(after),
    unchanged_ordered_top_level_statements: a.retained.length,
    before_pack6_imports: a.pack6Imports.length, after_pack6_imports: b.pack6Imports.length,
    changed_function: { before: a.pack6Functions[0], after: b.pack6Functions[0] },
    added_import_bindings: ['rop6EpCloseHit', 'ROP6_EP_CLOSE', 'roP6TheaterOracleStrings'],
    runtime_execution: false, imported_module_side_effect_equivalence: false, full_pack_parity: false };
}

/** Pack-4 native-frame port + series selector: the single-file Pack-1 host entry after the reviewed master epoch differs ONLY in
 * pack-4 code. The complete ordered top-level statement list is byte-equal to master's except (a) import declarations whose module
 * path is under `/rop4/` (added, removed or re-bound: the pack-4 modules the port uses) and (b) the one function `startRoP4`. Every ROP1 statement (the unprefixed game code,
 * its helpers, `startRoP1`, every other pack's code) is therefore the same bytes in the same order. Like the INT5 review this does NOT
 * certify the changed imports' import-time side effects or runtime parity: the exact source epoch stays a separate admission gate and
 * this function never supplies a current hash. */
export function reviewPack4AppTransition(before, after) {
  assert.equal(sha(before), MASTER_APP_SHA, 'Reviewed master app required');
  assert.equal(sha(after), PACK4_APP_SHA, 'Reviewed pack-4 app required');
  const isPack4Import = node => node.type === 'ImportDeclaration' && /\/rop4\//.test(node.source.value);
  const split = text => {
    const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module' });
    const retained = [], pack4Imports = [], pack4Functions = [];
    for (const node of ast.body) {
      if (isPack4Import(node)) {
        pack4Imports.push({ source: node.source.value, bindings: node.specifiers.map(s => {
          assert.equal(s.type, 'ImportSpecifier', 'Named pack-4 imports only');
          return [s.imported.name, s.local.name];
        }) });
      } else if (node.type === 'FunctionDeclaration' && node.id.name === 'startRoP4') {
        pack4Functions.push({ name: node.id.name, bytes: Buffer.byteLength(text.slice(node.start, node.end)),
          sha256: sha(text.slice(node.start, node.end)) });
      } else retained.push({ type: node.type, text: text.slice(node.start, node.end) });
    }
    return { retained, pack4Imports, pack4Functions };
  };
  const a = split(before), b = split(after);
  assert.deepEqual(b.retained, a.retained, 'All other ordered top-level statement bytes unchanged');
  assert.equal(a.pack4Functions.length, 1); assert.equal(b.pack4Functions.length, 1);
  assert.notEqual(a.pack4Functions[0].sha256, b.pack4Functions[0].sha256);
  assert.ok(b.pack4Imports.length > 0);
  return { status: 'EXACT_STATIC_TRANSITION', before_sha256: sha(before), after_sha256: sha(after),
    unchanged_ordered_top_level_statements: a.retained.length,
    before_pack4_imports: a.pack4Imports.length, after_pack4_imports: b.pack4Imports.length,
    changed_function: { before: a.pack4Functions[0], after: b.pack4Functions[0] },
    scope: 'ONLY_ROP4_IMPORTS_AND_startRoP4',
    runtime_execution: false, imported_module_side_effect_equivalence: false, full_pack_parity: false };
}

/** Pack-4 `src/packs/rop1/application/vm.js` (the shared base session): one method is ADDED to `GameSession` (`eventWouldFire`, the pure condition probe
 * RoP4's EventMgr::CheckEventValue @0x88eb0 reads), and nothing else moves. The ordered top-level statements are byte-equal and the
 * class members are byte-equal in the same order except the one inserted member; no ROP1 code path calls the new method. */
export function reviewPack4VmTransition(before, after) {
  assert.equal(sha(before), MASTER_VM_SHA, 'Reviewed master vm required');
  assert.equal(sha(after), PACK4_VM_SHA, 'Reviewed pack-4 vm required');
  const parseBody = text => parse(text, { ecmaVersion: 'latest', sourceType: 'module' }).body;
  const textOf = (text, node) => text.slice(node.start, node.end);
  const top = (text, body) => body.map(node => ({ type: node.type, text: node.type === 'ExportNamedDeclaration' && node.declaration?.type === 'ClassDeclaration'
    && node.declaration.id.name === 'GameSession' ? null : textOf(text, node) }));
  const classOf = body => {
    const found = body.filter(node => node.type === 'ExportNamedDeclaration' && node.declaration?.type === 'ClassDeclaration' && node.declaration.id.name === 'GameSession');
    assert.equal(found.length, 1, 'exactly one exported GameSession class');
    return found[0].declaration;
  };
  const bBody = parseBody(before), aBody = parseBody(after);
  assert.deepEqual(top(after, aBody), top(before, bBody), 'All other ordered top-level statement bytes unchanged');
  const members = (text, cls) => cls.body.body.map(m => ({ key: m.key?.name ?? m.key?.value ?? null, static: m.static, kind: m.kind, text: textOf(text, m) }));
  const mb = members(before, classOf(bBody)), ma = members(after, classOf(aBody));
  const added = ma.filter((m, i) => !mb.some(x => x.text === m.text));
  assert.deepEqual(added.map(m => m.key), ['eventWouldFire'], 'exactly one added GameSession member');
  assert.deepEqual(ma.filter(m => m.key !== 'eventWouldFire'), mb, 'every other member is byte-equal in the same order');
  assert.equal(ma.length, mb.length + 1);
  // the superclass head, the heritage and the class name are inside the statement above only via members; check the heritage separately
  assert.equal(textOf(after, classOf(aBody).superClass ?? { start: 0, end: 0 }), textOf(before, classOf(bBody).superClass ?? { start: 0, end: 0 }));
  return { status: 'EXACT_STATIC_TRANSITION', before_sha256: sha(before), after_sha256: sha(after),
    unchanged_ordered_top_level_statements: bBody.length - 1, unchanged_class_members: mb.length,
    added_member: { name: 'eventWouldFire', bytes: Buffer.byteLength(added[0].text), sha256: sha(added[0].text) },
    runtime_execution: false, full_pack_parity: false };
}
