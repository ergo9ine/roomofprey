import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { NPC_BYTES, NPC_MAP_IDS, NPC_CORPUS_SHA, npcAddress, nativeNpcRead, nativeNpcWrite,
  projectNpcBank, nativeNpcEntry, readNpcContract, verifyMapRecord, stepNpcScene, runNpcAudit } from '../tools/rop-audit/rop1-npc-fast-audit.mjs';
import * as decoder from '../src/game/script.js';

const ROOT = resolve(import.meta.dirname, '..');
const ELF = resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32');
const RAW = resolve(ROOT, '.analysis/rop1/analysis/records/mf__FILE_M_100.bin');
const fixture = { skip: (!existsSync(ELF) || !existsSync(RAW)) && 'Original Pack1 NPC/map inputs unavailable' };
const maps = () => JSON.parse(readFileSync(resolve(ROOT, 'public/assets/maps.json'), 'utf8')).maps;
const map100 = () => maps().find(m => m.id === 100);
const mapSha = '9a547026f72c98d958ced71c0517433096bc5f1f115efbc704781ac75c41a8e3';

test('NPC native contract pins original entry gate, packed bank and zero-initialized motion', fixture, () => {
  const c = readNpcContract(readFileSync(ELF)); assert.equal(c.reviewed.length, 13);
  for (const address of [0x3b5f8, 0x3bac8, 0x3c070, 0x3a688, 0x3bf28, 0x3bdb4, 0x768fc, 0x76fa4]) assert.ok(c.reviewed.some(r => r.address === address));
  assert.ok(c.reviewed.every(r => /^[a-f0-9]{64}$/.test(r.sha256)));
});

test('NPC native proof rejects changes to the restore cutoff and byte count', fixture, () => {
  for (const address of [0x3c090, 0x3bf2c, 0x3a754]) {
    const b = Buffer.from(readFileSync(ELF)); b[address] ^= 1; assert.throws(() => readNpcContract(b), /Unreviewed native binary/);
  }
});

test('All71 shipped map IDs occupy568 unique cells in142 bytes, not a false alias', () => {
  assert.equal(NPC_MAP_IDS.length, 71); const cells = [];
  for (const id of NPC_MAP_IDS) for (let slot = 0; slot < 8; slot++) cells.push(npcAddress(id, slot).cell);
  assert.deepEqual(cells, Array.from({ length: 568 }, (_, i) => i));
  assert.equal(NPC_BYTES, 143); assert.equal(npcAddress(118, 7).byte, 141);
  assert.deepEqual(npcAddress(52, 0), npcAddress(4, 0)); assert.equal(NPC_MAP_IDS.includes(52), false);
  assert.match(NPC_CORPUS_SHA, /^[a-f0-9]{64}$/);
});

test('NPC fields use high-bit-first two-bit packing without changing neighbors', () => {
  const b = new Uint8Array(NPC_BYTES); b.fill(0x55);
  for (const [slot, value] of [0, 1, 2, 3].entries()) nativeNpcWrite(b, 0, slot, value);
  assert.equal(b[0], 0x1b); assert.equal(b[1], 0x55); assert.equal(b[142], 0x55);
  assert.deepEqual([0, 1, 2, 3].map(i => nativeNpcRead(b, 0, i)), [0, 1, 2, 3]);
});

test('Every packed byte decodes to four distinct native cells and re-encodes exactly', () => {
  for (let value = 0; value < 256; value++) {
    const a = new Uint8Array(NPC_BYTES), b = new Uint8Array(NPC_BYTES); a[141] = value;
    for (let index = 4; index < 8; index++) nativeNpcWrite(b, 118, index, nativeNpcRead(a, 118, index));
    assert.deepEqual(b, a);
  }
});

test('NPC oracle excludes arbitrary-u8 spill behavior rather than silently masking it', () => {
  const bank = new Uint8Array(NPC_BYTES);
  for (const motion of [-1, 4, 255, 1.5, NaN]) assert.throws(() => nativeNpcWrite(bank, 0, 0, motion));
  for (const pair of [[-1, 0], [128, 0], [0, -1], [0, 8], [119, 4], [0.5, 0]]) assert.throws(() => npcAddress(...pair));
  assert.throws(() => nativeNpcRead(new Uint8Array(142), 0, 0));
  assert.throws(() => nativeNpcWrite(new Uint8Array(142), 0, 0, 0));
});

test('Sparse web motion maps project to native cells and leave the unused final byte zero', () => {
  const b = projectNpcBank({ 0: { 0: 2, 7: 3 }, 100: { 0: 1 }, 118: { 7: 3 } });
  assert.equal(b[0], 0x80); assert.equal(b[1], 3); assert.equal(b[104], 0x40); assert.equal(b[141], 3); assert.equal(b[142], 0);
  assert.throws(() => projectNpcBank({ 100: { 0: 4 } }));
});

test('Native restoration is gated at52, not51, and skipped cutscenes reset all live placements', () => {
  const b = new Uint8Array(NPC_BYTES); nativeNpcWrite(b, 4, 0, 2); nativeNpcWrite(b, 100, 0, 3);
  assert.deepEqual(nativeNpcEntry(b, 4, 2), [2, 0]); assert.deepEqual(nativeNpcEntry(b, 52, 2), [2, 0]);
  assert.deepEqual(nativeNpcEntry(b, 100, 2), [0, 0]); assert.deepEqual(nativeNpcEntry(b, 100, 0), []);
  assert.throws(() => nativeNpcEntry(b, 100, 9)); assert.throws(() => nativeNpcEntry(new Uint8Array(1), 100, 2));
});

test('Original map100 bytes certify all function tables and exact op30 offsets', fixture, () => {
  const sites = verifyMapRecord(readFileSync(RAW), map100(), mapSha, decoder);
  assert.deepEqual(sites.map(s => [s.chunkId, s.offset, ...s.operands]), [[0, 71, 0, 0], [0, 84, 0, 1], [1, 61, 0, 0], [1, 74, 0, 1]]);
});

test('Original map input, script hex, lengths, placement or offset drift fails closed', fixture, () => {
  const raw = readFileSync(RAW), tampered = Buffer.from(raw); tampered[0] ^= 1;
  assert.throws(() => verifyMapRecord(tampered, map100(), mapSha, decoder), /Original map hash/);
  const mutations = [m => { m.functions.chunks[0].hex = '1e0002'; }, m => { m.functions.chunks[0].length--; },
    m => { m.functions.dataOffset++; }, m => { m.sprites[0].x++; }, m => { m.sprites.pop(); }, m => { m.conditions.chunks[0].position++; },
    m => { m.sprites[0].offset++; }, m => { m.sprites[0].eventId = 0; }, m => { m.musicId++; }];
  for (const mutate of mutations) { const m = map100(); mutate(m); assert.throws(() => verifyMapRecord(raw, m, mapSha, decoder)); }
});

test('NPC route driver requires explicit dialogue/pop-up/selection calls and supplied paint receipts', () => {
  const events = [];
  const s = { advanceDialogue: () => events.push('dialogue'), dismissPopup: () => events.push('popup'), respondSelect: i => events.push(`select:${i}`),
    didRender: () => events.push('receipt'), tick: () => events.push('tick') };
  for (const wait of ['dialogue', 'popup', 'select', 'animation']) { s.wait = wait; stepNpcScene(s); }
  assert.deepEqual(events, ['dialogue', 'popup', 'select:0', 'receipt', 'tick']);
});

test('Unexpected NPC route terminal is not auto-succeeded or counted as a game discrepancy', () => {
  for (const wait of ['minigame', 'gameover', 'credits', 'blocked']) assert.throws(() => stepNpcScene({ wait }), /Unexpected NPC-route terminal/);
});

test('Integrated NPC audit covers all stated domains without requiring the existing discrepancy to persist', fixture, async () => {
  const r = await runNpcAudit(ROOT, { measureSource: false });
  assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_npc_story_parity, 'NOT_PROVEN'); assert.equal(r.tools_unchanged, true);
  assert.equal(r.original_records.length, 71); assert.equal(r.census.function_chunks, 1017); assert.equal(r.census.sites.length, 361);
  assert.deepEqual(r.census.motion_values, [0, 1, 2, 3]); assert.equal(r.census.aliases_among_shipped_maps, 0);
  assert.equal(r.cases, 37361); assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  for (const [id, cases] of [['npc-checkpoint-byte-domains', 36352], ['cutscene100-first-write-control', 2]]) {
    const c = r.checks.find(c => c.id === id); assert.equal(c.cases, cases); assert.equal(c.mismatches, 0);
  }
  // Approved ROP1-B150 (S01-V01): the audit isolates each original op30 in a
  // synthetic map that places no sprites (loadEvtObj 0x3a470 _iIDMap[0x18]=0),
  // so all 361 writes are out of range and the port intentionally skips them.
  // Real-map in-range writes are pinned in rop1-approved-b150-out-of-range-object-writes.test.js.
  const op30 = r.checks.find(c => c.id === 'all-corpus-op30-sites');
  assert.equal(op30.cases, 361); assert.equal(op30.mismatches, 361);
  assert.ok(op30.examples.length > 0 && op30.examples.every((e) => /^0+$/.test(e.actual.packed)));
  assert.equal(r.routes.length, 2);
  for (const route of r.routes) { assert.equal(route.initial.motion, 0); assert.equal(route.stored, 1); assert.equal(route.exitMap, 5);
    assert.deepEqual(route.nativeEntry, [0, 0]); assert.equal(route.firstWrite.motion, 0); assert.equal(route.atEntry.black, true); }
  assert.match(r.not_checked.join(' '), /NOT proof a normal player can revisit/);
  await assert.rejects(runNpcAudit(ROOT), /fresh process/);
});

test('NPC CLI rejects invalid arguments and never overwrites an existing evidence file', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop1-npc-fast-audit.mjs');
  for (const args of [['--unknown'], ['--root']]) { const r = spawnSync(process.execPath, [tool, ...args], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /usage:/); }
  const dir = mkdtempSync(join(tmpdir(), 'rop1-npc-'));
  try { const output = join(dir, 'prior.json'); writeFileSync(output, 'preserve');
    const r = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', output], { cwd: ROOT, encoding: 'utf8', windowsHide: true });
    assert.equal(r.status, 2); assert.match(r.stderr, /EEXIST/); assert.equal(readFileSync(output, 'utf8'), 'preserve');
  } finally { assert.ok(resolve(dir).startsWith(`${resolve(tmpdir())}${sep}rop1-npc-`)); rmSync(dir, { recursive: true, force: true }); }
});
