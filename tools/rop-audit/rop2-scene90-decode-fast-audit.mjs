#!/usr/bin/env node

// Main-reviewed native token consumption, not an EOF-fitting width search.
// Whole original script corpus is byte-bound. Runtime is decode isolation in
// the actual web VM at a seeded caller boundary, NOT original CPU/story replay.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { readReviewedRop2Native } from './rop2-minigame-fast-audit.mjs';
import { SCRIPT_CORPUS_SHA, verifyItemScene } from './rop2-inventory-save-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = b => createHash('sha256').update(b).digest('hex');
export const TARGET_RECORD_SHA = '9a147280bf1ec6c8139ac1345627abe3ed15d882896f9b7498b35a8f8e39d28c';
export const TARGET_HEX = '2bff7f2b04803101052bff8143083c022b03822bff832b04842bff850a0243050a0221030e01000a022b0486420637050143150a023705010a0543153702010a023705013601010543162587010a052588013b0100000000640005360001053501000000003b00000000006400050a142a0389320a0a0f1318';

export function readDecodeContract(bytes) {
  const native = readReviewedRop2Native(bytes), w = at => native.read(at, 4).readUInt32LE();
  const branch = (at, target) => {
    const word = w(at); assert.equal((word >>> 25) & 7, 5);
    assert.equal((at + 8 + ((word & 0xffffff) << 8 >> 6)) >>> 0, target);
  };
  const movR2 = (at, value) => { assert.equal(w(at), 0xe3a02000 + value); return value; };
  const dispatch = { 10: 0x3ee08, 15: 0x3ed9c, 24: 0x3efc0, 33: 0x3f01c,
    37: 0x3f010, 42: 0x3f010, 43: 0x3f010, 49: 0x3ec04, 53: 0x3ebf4,
    54: 0x3ebd4, 55: 0x3ebf4, 59: 0x3ec04, 60: 0x3ec04, 66: 0x3ee8c, 67: 0x3ee8c };
  for (const [op, target] of Object.entries(dispatch)) branch(0x3e9f0 + Number(op) * 4, target);
  for (const pair of [[0x3f020, 0x3ae14], [0x3ae30, 0x3ae40], [0x3ae54, 0x56598],
    [0x3f014, 0x3e3fc], [0x3e408, 0x3a7b4], [0x3ebec, 0x3aad4], [0x3ebf8, 0x3aad4],
    [0x3ec10, 0x3aad4], [0x3aae8, 0x3a6e0], [0x3ee90, 0x3b0b0], [0x3b0bc, 0x56004],
    [0x3ee18, 0x56598], [0x3edb8, 0x56598], [0x3efcc, 0x714cc],
    [0x3ae68, 0x6d2b4], [0x3afc8, 0x4046c], [0x565c0, 0x1d56c]]) branch(...pair);
  for (const [at, word] of [[0x3ae18, 0xe2402021], [0x3ae24, 0xe3520003],
    [0x3a7dc, 0xe3100051], [0x3a7fc, 0xe3100026], [0x3a7d0, 0xe3a02001],
    [0x56018, 0x12821001], [0x565a8, 0xe1a05002], [0x565c8, 0xe0835005],
    [0x565cc, 0xe5845008], [0x3efc8, 0xe5c3245a], [0x3efd0, 0xe3a00000],
    [0x6d308, 0xe5c13019], [0x6d30c, 0xe5c12017], [0x6d310, 0xe5c1c01a]]) assert.equal(w(at), word);
  const widths = { 10: movR2(0x3ee10, 1), 15: movR2(0x3edac, 1), 24: 0, 33: movR2(0x3ae48, 4) };
  // Text helper uses opcode bit masks. Do not copy the web geometry table.
  for (const op of [37, 42, 43]) {
    const isTwo = ((1 << (op - 37)) & 0x51) !== 0;
    if (!isTwo) assert.ok((1 << (op - 37)) & 0x26);
    widths[op] = movR2(isTwo ? 0x3a7ec : 0x3a828, isTwo ? 2 : 3);
    branch(isTwo ? 0x3a7f8 : 0x3a834, 0x56598);
  }
  for (const [op, target, length] of [[49, 0x3a748, 2], [53, 0x3a790, 5],
    [54, 0x3a778, 3], [55, 0x3a748, 2], [59, 0x3a730, 8], [60, 0x3a760, 1]]) {
    branch(0x3a6f8 + (op - 49) * 4, target);
    widths[op] = movR2(target + 8, length); branch(target + 20, 0x56598);
  }
  widths[66] = 1; widths[67] = 1; // Token_getByte's offset += 1, pinned above.
  const spans = [[0x3ae14, 452], [0x3a6e0, 212], [0x3a7b4, 140], [0x56598, 60],
    [0x56004, 40], [0x3aad4, 40], [0x3e3fc, 16], [0x3b0b0, 116], [0x3ed9c, 52],
    [0x3ee08, 32], [0x3efc0, 24], [0x3ebd4, 68], [0x3f010, 28], [0x3ee8c, 12],
    [0x6d2b4, 216], [0x4046c, 60], ...Object.keys(dispatch).map(op => [0x3e9f0 + Number(op) * 4, 4])];
  return { native, widths: Object.freeze(widths), reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}

export class UnreviewedWidthError extends Error {
  constructor(opcode, offset) { super(`Native width not independently reviewed: opcode ${opcode} at ${offset}`); this.opcode = opcode; this.offset = offset; }
}
export function decodeReviewed(bytes, widths) {
  assert.ok(bytes instanceof Uint8Array); const tokens = [];
  for (let at = 0; at < bytes.length;) {
    const offset = at, opcode = bytes[at++];
    if (!Object.hasOwn(widths, opcode)) throw new UnreviewedWidthError(opcode, offset);
    const length = widths[opcode]; assert.ok(Number.isSafeInteger(length) && length >= 0);
    assert.ok(at + length <= bytes.length, `Truncated native operands at ${offset}`);
    tokens.push({ opcode, offset, byteOffset: offset, operands: bytes.slice(at, at + length) }); at += length;
  }
  return tokens;
}
export const tokenRows = tokens => tokens.map(t => ({ offset: t.offset, opcode: t.opcode, operands: [...t.operands] }));
export function compareTokens(expected, actual) {
  const e = tokenRows(expected), a = tokenRows(actual), em = new Map(e.map(t => [t.offset, t])), am = new Map(a.map(t => [t.offset, t]));
  return { equal: JSON.stringify(e) === JSON.stringify(a),
    missing: e.filter(t => !am.has(t.offset)), extra: a.filter(t => !em.has(t.offset)),
    changed: e.filter(t => am.has(t.offset) && JSON.stringify(t) !== JSON.stringify(am.get(t.offset)))
      .map(t => ({ expected: t, actual: am.get(t.offset) })) };
}

export function verifySceneRecordName(scene) {
  assert.ok(Number.isInteger(scene.id) && scene.id >= 0 && scene.id < 156);
  assert.equal(scene.path, `ms/SCR_M_${String(scene.id).padStart(2, '0')}`, 'Scene ID must match the original record name');
}
export function readDecodeCorpus(root) {
  const json = JSON.parse(readFileSync(resolve(root, 'public/assets2/maps.json'), 'utf8'));
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets2/manifest.json'), 'utf8')), records = [];
  assert.equal(json.scenes.length, 156); assert.equal(new Set(json.scenes.map(s => s.id)).size, 156);
  for (const scene of json.scenes) {
    verifySceneRecordName(scene);
    const matches = manifest.records.filter(r => r.name === scene.path); assert.equal(matches.length, 1);
    const r = matches[0]; assert.ok(Number.isInteger(r.index) && r.index >= 0); assert.match(r.hash, /^[a-f0-9]{8}$/);
    const bytes = readFileSync(resolve(root, '.analysis/rop2/analysis/records', `${String(r.index).padStart(4, '0')}-${r.hash}.bin`));
    assert.equal(bytes.length, r.size);
    // Reuse only the raw header/length-table/bytes proof, not its web decode.
    verifyItemScene(bytes, scene, r.sha256, () => []); records.push({ name: r.name, sha256: r.sha256 });
    if (scene.id === 90) {
      assert.equal(r.sha256, TARGET_RECORD_SHA); assert.equal(scene.header.scene, 35);
      const c = scene.functions.chunks.find(c => c.id === 53);
      assert.equal(c.position, 1426); assert.equal(c.length, 121); assert.equal(c.hex, TARGET_HEX);
    }
  }
  assert.equal(sha(records.map(r => `${r.name}:${r.sha256}`).join('\n')), SCRIPT_CORPUS_SHA);
  assert.equal(json.scenes.reduce((n, s) => n + s.functions.chunks.length, 0), 2595);
  return { json, manifest, records };
}

function dimensions(manifest) {
  const dims = new Map(), images = new Map(manifest.images.map(i => [i.id, i]));
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name), i = images.get(r.imageIds?.[0]);
    if (m && i) dims.set(Number(m[1]), { w: i.width, h: i.height });
  }
  assert.deepEqual(dims.get(35), { w: 280, h: 220 }); return dims;
}
function settle(session) {
  let steps = 0;
  while (session.busy && session.wait !== 'gameover') {
    assert.ok(steps++ < 2000, `VM did not settle: ${session.wait}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else {
      assert.ok(!['select', 'minigame', 'halt', 'halted'].includes(session.wait), `Unexpected boundary: ${session.wait}`);
      session.tick();
    }
  }
  return steps;
}
export function replayCaller({ modules, maps, imageDimensions, condition, nativeTokens = null }) {
  assert.ok([3, 4, 6, 7].includes(condition));
  const session = new modules.core.Rop2GameSession({ maps, sprites: [], imageDimensions,
    gamePack: modules.registry.ROP2_PACK, clearCount: 0,
    evtSprResolver: { loadable: () => false, maxFrame: () => -1 } });
  session.enterMap(90); const entrySteps = settle(session); assert.equal(session.wait, null); assert.equal(session.busy, false);
  // Supplied condition boundary. No claim to acquiring item104 or reaching
  // scene90 through a fresh normal-play route; no input through a browser.
  modules.state.setSwitchEvent(session.game, 341, 1);
  session.game.cursorType = 1; session.game.liveCursorType = 1; session.game.useData = [104, -1, -1];
  const originalDecode = session.decodeFunction;
  if (nativeTokens) session.decodeFunction = function (map, id) {
    return map.id === 90 && id === 53 ? nativeTokens : originalDecode.call(this, map, id);
  };
  const map = session.mapsById.get(90), chunk = map.conditions.chunks.find(c => c.id === condition);
  const queued = session.evaluateAndQueue(map, chunk, condition); assert.deepEqual(queued.map(e => e.id), [53]);
  const originalExecute = session.execute, trace = [], effects = [], dialogue = [];
  session.execute = function (entry, ins) {
    const count = this.effects.length, result = originalExecute.call(this, entry, ins);
    trace.push(...tokenRows([ins]));
    effects.push(...this.effects.slice(count).map(effect => ({ offset: ins.offset, ...structuredClone(effect) })));
    if (this.dialogue && this.wait === 'dialogue') dialogue.push({ offset: ins.offset, textId: this.dialogue.textId, rawText: this.dialogue.rawText });
    return result;
  };
  session.pump(); const driverSteps = settle(session);
  return { entry_steps: entrySteps, driver_steps: driverSteps, trace, effects, dialogue,
    sprite_motions: structuredClone(session.game.spriteMotions), npc_switches: structuredClone(session.game.npcSwitches),
    event_sprites: structuredClone(session.evtSpr), event_sprite_count: session.evtSprCount,
    terminal: { wait: session.wait, request: structuredClone(session.pendingRequest) } };
}

function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '2'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }
export async function runDecodeAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop2-inventory-save-fast-audit.mjs', 'rop2-collection-save-fast-audit.mjs',
    'rop2-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map(f => resolve(HERE, f))], hashes = files.map(f => sha(readFileSync(f)));
  const proof = readDecodeContract(readFileSync(resolve(root, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32')));
  const corpus = readDecodeCorpus(root);
  const keys = ['core', 'registry', 'state', 'scenario', 'script', 'opcodes'];
  const modules = Object.fromEntries(await Promise.all(['src/packs/rop2/application/vm.js', 'src/game/registry.js', 'src/platform/classic/state.js',
    'src/packs/rop2/domain/scenario.js', 'src/platform/classic/script.js', 'src/packs/rop2/domain/opcode.js'].map(async (f, i) => [keys[i], await import(pathToFileURL(resolve(root, f)).href)])));
  const maps = [...modules.scenario.loadRoP2Scenario(corpus.json).byScene.values()].map(s => ({ ...s, id: s.sceneId }));
  const imageDimensions = dimensions(corpus.manifest), session = new modules.core.Rop2GameSession({ maps, sprites: [], imageDimensions, gamePack: modules.registry.ROP2_PACK });
  const common = { cases: 0, mismatches: 0, differences: [] }, native = { chunks: 0, comparisons: 0, mismatches: 0, differences: [] };
  const notCovered = [];
  for (const map of maps) for (const c of map.functions.chunks) {
    const bytes = Buffer.from(c.hex, 'hex'), context = { mapId: map.id, chunkId: c.id };
    const decoded = modules.scenario.decodeRoP2Function(c.hex, context), vmDecoded = session.decodeFunction(map, c.id);
    const plain = modules.script.decodeFunctionChunk(bytes, context, modules.opcodes.ROP2_GEOMETRY);
    const diff = compareTokens(plain, decoded); common.cases++;
    if (!diff.equal) { common.mismatches++; common.differences.push({ ...context, ...diff }); }
    let reviewed;
    try { reviewed = decodeReviewed(bytes, proof.widths); }
    catch (e) { if (!(e instanceof UnreviewedWidthError)) throw e;
      notCovered.push({ ...context, first_unreviewed_opcode: e.opcode, offset: e.offset }); continue; }
    native.chunks++;
    for (const [decoder, tokens] of [['scenario', decoded], ['session', vmDecoded]]) {
      const d = compareTokens(reviewed, tokens); native.comparisons++;
      if (!d.equal) { native.mismatches++; native.differences.push({ ...context, decoder, ...d }); }
    }
  }
  assert.equal(native.chunks + notCovered.length, 2595);
  const nativeTokens = decodeReviewed(Buffer.from(TARGET_HEX, 'hex'), proof.widths), runtime = [];
  for (const condition of [3, 4, 6, 7]) {
    const args = { modules, maps, imageDimensions, condition };
    const expected = replayCaller({ ...args, nativeTokens }), actual = replayCaller(args);
    runtime.push({ condition, equal: JSON.stringify(expected) === JSON.stringify(actual), expected, actual });
  }
  // Diagnostic only: exact EOF is not a native oracle. All four current-web
  // combinations may walk to EOF (unknown bytes can be dispatch no-ops).
  const eofControls = [];
  for (const op33 of [4, 1]) for (const op55 of [2, 3]) {
    const widths = [...modules.opcodes.ROP2_GEOMETRY.functionWidths]; widths[33] = op33; widths[55] = op55;
    try { const tokens = modules.script.decodeFunctionChunk(Buffer.from(TARGET_HEX, 'hex'), { mapId: 90, chunkId: 53 },
      { ...modules.opcodes.ROP2_GEOMETRY, functionWidths: widths });
    eofControls.push({ op33, op55, parsed: true, instructions: tokens.length, last: tokenRows(tokens.slice(-1))[0],
      native_tokens_match: compareTokens(nativeTokens, tokens).equal }); }
    catch (e) { eofControls.push({ op33, op55, parsed: false, error: e.message }); }
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((f, i) => sha(readFileSync(f)) === hashes[i]);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  const differences = native.mismatches > 0 || runtime.some(r => !r.equal);
  return { schema_version: 1, pack: 2, audit_kind: 'native-token-width-and-scene90-callers',
    status: !sealed ? 'INCOMPLETE' : differences ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_pack_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, tools_unchanged: unchanged, tool_sha256: Object.fromEntries(files.map((f, i) => [f, hashes[i]])),
    native_sha256: proof.native.sha256, reviewed_native: proof.reviewed, reviewed_widths: proof.widths,
    corpus_sha256: SCRIPT_CORPUS_SHA, original_records: corpus.records.length, function_chunks: common.cases,
    common_geometry_control: common, native_width_comparisons: native, native_width_not_covered: notCovered,
    target: { scene: 90, room: 35, chunk: 53, bytes: 121, record_sha256: TARGET_RECORD_SHA, native_tokens: tokenRows(nativeTokens) },
    eof_controls: eofControls, runtime, runtime_comparisons: runtime.length, runtime_mismatches: runtime.filter(r => !r.equal).length,
    duration_ms: Math.round(performance.now() - started),
    not_checked: ['15 opcode widths independently reviewed; chunks containing other opcodes are explicitly not covered, not passed',
      'Common versus scene-specific web geometry is an exception census, not an independent native oracle',
      'Native widths feed the same actual web VM to isolate decoding; not original CPU execution or proof of every opcode implementation',
      'Scene90 real entry/conditions3,4,6,7 with supplied event341=1, cursor1, useItem104; no fresh-play reachability or item acquisition proof',
      'Sprite assets deliberately unavailable; emitted draw/audio requests and VM state only, no pixels, hardware audio or native frame timing',
      'Original script headers/tables/function and condition bytes certified; text is whole-record hash-bound but not independently decoded here',
      'Room35 joined data/dimensions are staged inputs; original room binary grammar, later gameover host, full story and all four packs remain incomplete'] };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2), seen = new Set();
  for (let i = 0; i < args.length; i++) {
    const flag = args[i]; if (!['--root', '--output'].includes(flag) || seen.has(flag) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop2-scene90-decode-fast-audit.mjs [--root path] [--output new-file.json]');
    seen.add(flag); const value = resolve(args[++i]); if (flag === '--root') root = value; else output = value;
  }
  if (output && existsSync(output)) throw new Error(`EEXIST: evidence is not overwritten: ${output}`);
  const r = await runDecodeAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
