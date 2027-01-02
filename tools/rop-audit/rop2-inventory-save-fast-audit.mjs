#!/usr/bin/env node

// SaveEndSwitch's live item rollback and time-gameover item-range audit on the
// real modular host lanes. Original script records are byte-bound; isolated
// op15 is NOT story reachability.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parse } from 'espree';
import { readReviewedRop2Native } from './rop2-minigame-fast-audit.mjs';
import { createEndSaveHost, extractEndSaveHost } from './rop2-collection-save-fast-audit.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOTS = new Set();
const sha = b => createHash('sha256').update(b).digest('hex');
export const SCRIPT_CORPUS_SHA = 'cc75a6265cd716e82b973aa08e3e53105114ee366ec86b3cae3df3f97d59e0fc';
export function readItemSaveContract(bytes) {
  const native = readReviewedRop2Native(bytes), w = a => native.read(a, 4).readUInt32LE();
  const branch = (at, target) => { const word = w(at); assert.equal((word >>> 25) & 7, 5);
    assert.equal((at + 8 + ((word & 0xffffff) << 8 >> 6)) >>> 0, target); };
  for (const pair of [[0x41650, 0x40d64], [0x41654, 0x40cfc], [0x40da8, 0x57828],
    [0x40d10, 0x5787c], [0x57850, 0x75e40], [0x578ac, 0x75e5c],
    [0x436f8, 0x57110], [0x5714c, 0x570e0], [0x57168, 0x56fd4], [0x43770, 0x435ec]]) branch(...pair);
  for (const [at, expected] of [[0x57864, 0xe3540018], [0x5785c, 0xe18300b4],
    [0x40db4, 0xe7d52840], [0x40dc0, 0xe5c32000], [0x436e0, 0xe3a04033],
    [0x436e4, 0xe3a00833], [0x436e8, 0xe2444001], [0x43700, 0xe350080f],
    [0x570f8, 0xe1530000], [0x3afec, 0xe35000c7], [0x43764, 0xe2433003], [0x43768, 0xe3530006]]) assert.equal(w(at), expected, `Reviewed item instruction @${at.toString(16)}`);
  const literal = at => { const word = w(at); assert.equal((word >>> 16) & 15, 15); assert.ok(word & 0x800000); return w(at + 8 + (word & 0xfff)); };
  const got = 0x5784c + literal(0x5782c); assert.equal(got, 0x8bd58);
  const itemSlot = got + literal(0x57830), collSlot = got + literal(0x40d18);
  assert.equal(w(itemSlot), 0xa2c38); assert.equal(w(collSlot), 0xa1624);
  const spans = [[0x41650, 8], [0x40d64, 144], [0x40cfc, 104], [0x57828, 84], [0x5787c, 76],
    [0x75e40, 44], [0x435ec, 292], [0x43710, 184], [0x57110, 104], [0x570e0, 48], [0x56fd4, 160],
    [0x56df8, 72], [0x3afec, 68], [itemSlot, 4], [collSlot, 4]];
  return { native, reviewed: spans.map(([address, size]) => ({ address, size, sha256: sha(native.read(address, size)) })) };
}
const s8 = n => n > 127 ? n - 256 : n;
export function nativeItemSave(itemSlots, collSwitch) {
  assert.ok(Array.isArray(itemSlots) && itemSlots.length <= 12);
  assert.ok(Number.isInteger(collSwitch) && collSwitch >= 0 && collSwitch <= 255);
  const out = Buffer.alloc(25, 255);
  for (let i = 0; i < itemSlots.length; i++) {
    const item = itemSlots[i];
    assert.ok(Number.isInteger(item) && item >= -128 && item <= 127 && item !== -1 && (item & 255) <= 199, 'Reviewed item type0..199, dense port s8 list');
    out.writeUInt16LE(item & 255, i * 2);
  } out[24] = collSwitch; return out;
}
export function nativeItemLoad(bytes) {
  assert.ok(bytes instanceof Uint8Array && bytes.length === 25);
  const b = Buffer.from(bytes), itemSlots = []; let empty = false;
  for (let i = 0; i < 12; i++) {
    const type = b.readInt16LE(i * 2);
    if (type === -1) { empty = true; continue; }
    // Native slots are 16-bit (masked store @0x56eec, halfword load @0x57850
    // into @0x5785c), so 128..199 load verbatim — no signed-int8 truncation.
    assert.ok(!empty && type >= 0 && type <= 199, 'Only reviewed dense records accepted'); itemSlots.push(type);
  }
  return { itemSlots, collSwitch: b[24] };
}
export function nativeTimeResetItems(slots) {
  nativeItemSave(slots, 0);
  // 51 is used BEFORE the decremented loop variable is copied into r0;
  // the last call is16, then compare15 exits. This is NOT15..50.
  return slots.filter(v => (v & 255) < 16 || (v & 255) > 51);
}

export function verifyItemScene(bytes, scene, expectedSha, decode) {
  assert.equal(sha(bytes), expectedSha, 'Original item-route record SHA'); assert.equal(bytes.length, scene.byteLength);
  assert.deepEqual([...bytes.subarray(0, 3)], scene.header.widths);
  assert.equal(bytes[3], scene.header.scene); assert.equal(bytes[4], scene.header.music);
  assert.equal(bytes.readUInt16LE(5), scene.header.fgi); assert.equal(bytes[7], scene.header.b7);
  let at = 8; const tables = [];
  const take = n => { assert.ok(Number.isSafeInteger(n) && n >= 0 && at + n <= bytes.length); const b = bytes.subarray(at, at + n); at += n; return b; };
  for (const [index, staged] of [scene.conditions, scene.functions].entries()) {
    assert.equal(staged.offset, at); const width = bytes[index]; assert.equal(width, staged.lengthWidth);
    const count = take(1)[0]; assert.equal(count, staged.count); assert.equal(count, staged.chunks.length);
    // Original SCR_M_99 has a zero-width, zero-count function table. There
    // are no length entries to read; never extend this to nonempty width0.
    assert.ok([1, 2].includes(width) || (width === 0 && count === 0));
    const lengths = Array.from({ length: count }, () => width === 1 ? take(1)[0] : take(2).readUInt16LE());
    let position = 0;
    const chunks = lengths.map((length, id) => { const offset = at, b = take(length), c = staged.chunks[id];
      assert.equal(c.id, id); assert.equal(c.position, position); assert.equal(c.length, length); assert.equal(c.hex, b.toString('hex'));
      position += length; return { id, offset, hex: c.hex }; });
    assert.equal(position, staged.length); tables.push(chunks);
  }
  // Text payload is hash-bound but not decoded or certified in this inventory audit.
  return tables[1].flatMap(c => {
    const ins = decode(c.hex, { mapId: scene.id, chunkId: c.id });
    return ins.filter(i => i.opcode === 15).map(i => {
      assert.equal(bytes[c.offset + i.offset], 15); assert.equal(bytes[c.offset + i.offset + 1], i.operands[0]);
      return { scene: scene.id, chunk: c.id, offset: i.offset, recordOffset: c.offset + i.offset,
        endingId: i.operands[0], variant: scene.id === 90 && c.id === 53,
        tail: ins.slice(ins.indexOf(i) + 1).map(t => ({ opcode: t.opcode, offset: t.offset, operands: [...t.operands] })),
        instruction: { opcode: i.opcode, offset: i.offset, operands: [...i.operands] } };
    });
  });
}
function readCorpus(root, decode) {
  const maps = JSON.parse(readFileSync(resolve(root, 'public/assets2/maps.json'), 'utf8'));
  const manifest = JSON.parse(readFileSync(resolve(root, 'public/assets2/manifest.json'), 'utf8'));
  const records = [], sites = [];
  for (const scene of maps.scenes) {
    const matches = manifest.records.filter(r => r.name === scene.path); assert.equal(matches.length, 1);
    const r = matches[0]; assert.ok(Number.isInteger(r.index) && r.index >= 0); assert.match(r.hash, /^[a-f0-9]{8}$/);
    const bytes = readFileSync(resolve(root, '.analysis/rop2/analysis/records', `${String(r.index).padStart(4, '0')}-${r.hash}.bin`));
    assert.equal(bytes.length, r.size); sites.push(...verifyItemScene(bytes, scene, r.sha256, decode)); records.push({ name: r.name, sha256: r.sha256 });
  }
  assert.equal(sha(records.map(r => `${r.name}:${r.sha256}`).join('\n')), SCRIPT_CORPUS_SHA);
  return { records, sites, scenes: maps.scenes.length, chunks: maps.scenes.reduce((n, s) => n + s.functions.chunks.length, 0) };
}
export function extractItemHost(source) {
  const names = ['gameoverId', 'gameoverFlushEndings', 'gameoverResolve', 'gameoverFinish'], owners = [];
  const walk = n => { if (!n?.type) return;
    if (n.type === 'ObjectExpression' && n.properties.some(p => p.key?.name === 'gameoverId')) owners.push(n);
    for (const value of Object.values(n)) { if (Array.isArray(value)) value.forEach(walk); else if (value?.type) walk(value); }
  }; walk(parse(source, { ecmaVersion: 'latest', sourceType: 'module', range: true }));
  assert.equal(owners.length, 1, 'Expected unique app gameoverId owner; review changed seam');
  const methods = names.map(name => { const p = owners[0].properties.filter(p => p.key?.name === name);
    assert.equal(p.length, 1, `Missing/duplicate app method ${name}`); assert.ok(p[0].method && !p[0].computed, `Expected method ${name}`);
    return [name, source.slice(...p[0].range)]; });
  return { base: extractEndSaveHost(source), source: `({${methods.map(([, t]) => t).join(',\n')}})`,
    hashes_lf: Object.fromEntries(methods.map(([n, t]) => [n, sha(t.replace(/\r\n/g, '\n'))])) };
}
function gameoverPaintCtx() {
  // Host-owned canvas/art inputs for the REAL dismiss plan + painter: the
  // dismiss frame draws fill + the 4-mosaic GOV blits + solid black, so only
  // the 122x162 GOV surface and the fallback canvas fills are exercised.
  const noop = () => {};
  const ctx = { globalAlpha: 1, fillStyle: '', save: noop, restore: noop, translate: noop, scale: noop,
    fillRect: noop, drawImage: noop };
  return { ctx, assets: () => ({ banks: { GOV: [{ width: 122, height: 162 }] } }) };
}
export function createItemHost(extracted, modules) {
  const h = createEndSaveHost(extracted.base, modules), s = h.session, handoffs = [], c = h.c;
  s.mapsById.set(15, { id: 15, imageId: 0, musicId: 0, sprites: [], doors: [],
    conditions: { chunks: [{ id: 0, hex: '' }, { id: 1, hex: '' }] }, functions: { chunks: [] }, strings: { entries: [] } });
  c.applyRop2GameOverLanding = (id, destination) => {
    handoffs.push({ id, destination, items: [...s.game.itemSlots], collSwitch: s.game.collSwitch });
  };
  const baseSeams = c.state.session.sessionObj, overrideSeams = extracted?.overrideSeams;
  const seams = typeof overrideSeams === 'function'
    ? overrideSeams(baseSeams, { c, session: s, rop2Host: c.state.session.host, events: h.events, storage: h.storage })
    : baseSeams;
  c.state.session.sessionObj = seams;
  const over = modules.gameover.createRoP2GameOverAdapter({ session: seams, tickMs: 50, ...gameoverPaintCtx() });
  return { ...h, over, handoffs,
    begin(instruction) { s.execute({ id: 0, pc: 0 }, instruction); assert.equal(over.mount(), true); },
    persist() { for (let i = 0; i < 512; i++) { over.tick(50); if (over.status().lastEvents.includes('ending-bank-persist')) return; } throw new Error('No collection save event'); },
    finish() {
      // Native draw-then-free: the teardown tick STAGES, the dismiss frame
      // paints (bl @0x43a74), and the next tick COMMITS the resolve + landing
      // (b freeGameOver @0x43c64) — the same tick/paint/tick the app pump runs.
      assert.equal(over.handleKey(), 'accepted'); over.tick(50);
      assert.equal(over.paint()?.phase, 'dismiss');
      over.tick(50); assert.equal(handoffs.length, 1); assert.equal(s.error, null);
    } };
}
const liveItems = h => ({ itemSlots: [...h.session.game.itemSlots], collSwitch: h.session.game.collSwitch });
function fingerprint(root) { return JSON.parse(execFileSync(process.execPath, [resolve(HERE, 'source-fingerprint.mjs'), '--root', root, '--pack', '2'],
  { encoding: 'utf8', windowsHide: true, maxBuffer: 64 * 1024 * 1024 })); }

export async function runItemSaveAudit(root, { measureSource = true } = {}) {
  root = resolve(root); if (ROOTS.has(root)) throw new Error('Use a fresh process for the same root; ESM cache'); ROOTS.add(root);
  const started = performance.now(), before = measureSource ? fingerprint(root) : null;
  const files = [fileURLToPath(import.meta.url), ...['rop2-collection-save-fast-audit.mjs', 'rop2-minigame-fast-audit.mjs', 'source-fingerprint.mjs'].map(f => resolve(HERE, f))];
  const hashes = files.map(f => sha(readFileSync(f))), native = readItemSaveContract(readFileSync(resolve(root, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32')));
  const [core, registry, saves, gameover, scenario, hostState, sessionBridge] = await Promise.all(['src/packs/rop2/application/vm.js', 'src/game/registry.js', 'src/packs/rop2/adapters/ui/saves.js',
    'src/packs/rop2/adapters/ui/game-over.js', 'src/packs/rop2/domain/scenario.js',
    'src/packs/rop2/adapters/state.js', 'src/packs/rop2/adapters/session-bridge.js'].map(f => import(pathToFileURL(resolve(root, f)).href)));
  const modules = { core, registry, saves, gameover, hostState, sessionBridge };
  const extracted = extractItemHost(readFileSync(resolve(root, 'src', 'packs', 'rop2', 'adapters', 'session-bridge.js'), 'utf8'));
  const corpus = readCorpus(root, scenario.decodeRoP2Function), checks = [], routes = [];
  const add = (id, scope) => { const row = { id, scope, cases: 0, mismatches: 0, examples: [] }; checks.push(row);
    return (expected, actual, context) => { row.cases++; if (JSON.stringify(expected) !== JSON.stringify(actual)) { row.mismatches++;
      if (row.examples.length < 5) row.examples.push({ context, expected, actual }); } }; };
  const record = add('item-record-controls', '12 positions x200 types +256 collection flags +13 unchanged bag-length controls; actual normal/collection writes');
  const rollback = add('collection-live-item-rollback', 'Live bag and collection flag must be restored from saved ia');
  const h = createItemHost(extracted, modules), g = h.session.game;
  const one = (context, changeLive = true) => { const expected = nativeItemSave(g.itemSlots, g.collSwitch); assert.equal(h.saves.saveRun(), true);
    record(expected.toString('hex'), h.readRun().ia, { ...context, phase: 'normal' });
    if (changeLive) { g.itemSlots = [7, 9]; g.collSwitch = 254; }
    assert.equal(h.saves.flushCollectionSave(), true);
    record(expected.toString('hex'), h.readRun().ia, { ...context, phase: 'collection' });
    rollback(nativeItemLoad(expected), liveItems(h), context); };
  for (let position = 0; position < 12; position++) for (let type = 0; type <= 199; type++) {
    g.itemSlots = Array(12).fill(0); g.itemSlots[position] = s8(type); g.collSwitch = 5; one({ position, type });
  }
  for (let flag = 0; flag < 256; flag++) { g.itemSlots = [4, s8(130), s8(132)]; g.collSwitch = flag; one({ flag }); }
  for (let length = 0; length <= 12; length++) {
    g.itemSlots = Array.from({ length }, (_, i) => i + 1); g.collSwitch = 57; one({ length, unchangedLive: true }, false);
  }
  const range = add('time-gameover-item-boundaries', 'Actual reset method, all200 supported types plus ordered duplicate/full-bag controls; no prior-save rollback involved');
  const controls = [[], [14, 15, 16, 50, 51, 52], Array(12).fill(15), Array(12).fill(51), [15, 51, 15, 51, s8(130), s8(132)]];
  for (const slots of [...Array.from({ length: 200 }, (_, i) => [s8(i)]), ...controls]) {
    g.itemSlots = [...slots]; h.session._applyRoP2TimeGameOverReset(); range(nativeTimeResetItems(slots), [...g.itemSlots], { slots });
  }
  const modal = add('original-op15-save-and-release', '78 ordinary-width original op15 inputs isolated; real app/adapter/VM resolve with blank map15 and recorded presentation handoff');
  const same = add('original-op15-ia-preserved', 'Stored25-byte record remains unchanged across modal and release');
  for (const site of corpus.sites.filter(s => !s.variant)) {
    const r = createItemHost(extracted, modules), game = r.session.game;
    game.itemSlots = [4, 7]; game.collSwitch = 5; assert.equal(r.saves.saveRun(), true); const stored = r.readRun().ia;
    game.itemSlots = [9]; game.collSwitch = 2; r.begin(site.instruction);
    const reset = site.endingId >= 3 && site.endingId <= 9;
    const tailExecuted = !reset && site.tail.length === 1 && site.tail[0].opcode === 24;
    if (tailExecuted) r.session.funcQueue.push({ id: site.chunk, pc: 0, instructions: site.tail });
    r.persist();
    const expected = nativeItemLoad(Buffer.from(stored, 'hex')), atModal = liveItems(r);
    modal(expected, atModal, { ...site, phase: 'modal' }); r.finish();
    const atRelease = liveItems(r);
    modal({ ...expected, itemSlots: reset ? nativeTimeResetItems(expected.itemSlots) : expected.itemSlots }, atRelease, { ...site, phase: 'release-before-presentation' });
    same(stored, r.readRun().ia, { scene: site.scene, chunk: site.chunk });
    if (tailExecuted) assert.ok(r.session.effects.some(e => e.type === 'bgmStop'), 'Original op24 tail was not executed');
    routes.push({ ...site, atModal, atRelease, tailExecuted, destination: reset ? 'blank-map15' : tailExecuted ? 'original-op24-tail' : 'script-resume-no-tail', expected });
  }
  const after = measureSource ? fingerprint(root) : null, unchanged = files.every((f, i) => sha(readFileSync(f)) === hashes[i]);
  const sealed = Boolean(before && after && before.fingerprint === after.fingerprint && unchanged);
  return { schema_version: 1, pack: 2, audit_kind: 'collection-live-items-and-time-reset',
    status: !sealed ? 'INCOMPLETE' : checks.some(c => c.mismatches) ? 'DIFFERENCES_FOUND' : 'CHECKED_DOMAINS_MATCH', full_inventory_story_parity: 'NOT_PROVEN',
    source_before: before, source_after: after, tools_unchanged: unchanged, native_sha256: native.native.sha256, reviewed_native: native.reviewed,
    tool_sha256: Object.fromEntries(files.map((f, i) => [f, hashes[i]])), host_methods_lf: { ...extracted.base.hashes_lf, ...extracted.hashes_lf },
    census: corpus, checks, routes, cases: checks.reduce((n, c) => n + c.cases, 0), mismatches: checks.reduce((n, c) => n + c.mismatches, 0), duration_ms: Math.round(performance.now() - started),
    not_checked: ['No original CPU/DES/filesystem, actual user storage, pixels/audio or physical input',
      'Supported type0..199 dense12-slot records only; raw signed16/corrupt/holey/native over-capacity records not modeled',
      'Original156 script records hash/table-bound;79 decoded op15 sites include90:53 width exemption, excluded from78 executions',
      'No proof special90:53 parse is native execution; no full decoder/opcode-width audit or string decoding here',
      'Original op15 uses supplied bags; simple non-rewind op24 tails run, other tails and all preceding conditions are excluded; no normal new-game reachability/later story impact proof',
      'Time reset enters a blank map15; presentation handoff is recorded, actual map15 entry script and UI not tested',
      'All banking/timer/reset side effects besides items, profile options/SMS and full Pack1/2/3/4 coverage remain incomplete'] };
}
async function main() {
  let root = process.cwd(), output; const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (!['--root', '--output'].includes(args[i]) || !args[i + 1] || args[i + 1].startsWith('--')) throw new Error('usage: rop2-inventory-save-fast-audit.mjs [--root path] [--output new-file.json]');
    const flag = args[i++], value = resolve(args[i]); if (flag === '--root') root = value; else output = value;
  }
  const r = await runItemSaveAudit(root), json = JSON.stringify(r, null, 2) + '\n'; if (output) writeFileSync(output, json, { flag: 'wx' });
  process.stdout.write(json); process.exitCode = r.status === 'CHECKED_DOMAINS_MATCH' ? 0 : 1;
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main().catch(e => { console.error(e.stack); process.exitCode = 2; });
