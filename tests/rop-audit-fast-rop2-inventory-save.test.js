import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { test } from 'node:test';
import { createItemHost, extractItemHost, nativeItemLoad, nativeItemSave, nativeTimeResetItems,
  readItemSaveContract, runItemSaveAudit, verifyItemScene } from '../tools/rop-audit/rop2-inventory-save-fast-audit.mjs';
import * as core from '../src/game/rop2/vm-rop2.js';
import * as registry from '../src/game/registry.js';
import * as saves from '../src/ui/rop2/host/saves.js';
import * as gameover from '../src/ui/rop2/host/gameover.js';
import { decodeRoP2Function } from '../src/game/rop2/scenario.js';

const ROOT = resolve(import.meta.dirname, '..'), ELF = resolve(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32');
const fixture = { skip: !existsSync(ELF) && 'Original Pack2 ELF unavailable' }, sha = b => createHash('sha256').update(b).digest('hex');
const app = () => readFileSync(resolve(ROOT, 'src/app.js'), 'utf8'), extracted = () => extractItemHost(app());
const host = e => createItemHost(e ?? extracted(), { core, registry, saves, gameover });
function sceneRecord(id) {
  const scene = JSON.parse(readFileSync(resolve(ROOT, 'public/assets2/maps.json'), 'utf8')).scenes.find(s => s.id === id);
  const record = JSON.parse(readFileSync(resolve(ROOT, 'public/assets2/manifest.json'), 'utf8')).records.find(r => r.name === scene.path);
  const bytes = readFileSync(resolve(ROOT, '.analysis/rop2/analysis/records', `${String(record.index).padStart(4, '0')}-${record.hash}.bin`));
  return { scene, record, bytes };
}

test('Native item proof pins RAM reload,25-byte layout, removal bounds and actual type comparison', fixture, () => {
  const c = readItemSaveContract(readFileSync(ELF)); assert.equal(c.reviewed.length, 15);
  for (const address of [0x41650, 0x40d64, 0x57828, 0x435ec, 0x57110, 0x570e0]) assert.ok(c.reviewed.some(r => r.address === address));
});

test('Native proof refuses edited RAM load/store and off-by-one boundary words', fixture, () => {
  for (const offset of [0x41650, 0x40dc0, 0x436e4, 0x43700]) {
    const b = Buffer.from(readFileSync(ELF)); b[offset] ^= 1; assert.throws(() => readItemSaveContract(b), /Unreviewed native binary/);
  }
});

test('Independent item reference encodes s8 port types as native u8 little-endian words', () => {
  const b = nativeItemSave([4, -126, -124], 0xa5);
  assert.equal(b.length, 25); assert.equal(b.subarray(0, 8).toString('hex'), '040082008400ffff');
  assert.equal(b[24], 0xa5); assert.deepEqual(nativeItemLoad(b), { itemSlots: [4, -126, -124], collSwitch: 0xa5 });
  assert.deepEqual(nativeItemLoad(nativeItemSave([], 0)), { itemSlots: [], collSwitch: 0 });
});

test('Item reference rejects unreviewed types, sparse lists and holey/corrupt file slots', () => {
  for (const slots of [[-1], [128], [-56], [1.5], [null], Array(2), Array(13).fill(0)]) assert.throws(() => nativeItemSave(slots, 0));
  for (const flag of [-1, 256, NaN]) assert.throws(() => nativeItemSave([], flag));
  for (const type of [200, 255, 0xff82, 0x8000]) { const b = nativeItemSave([], 0); b.writeUInt16LE(type, 0); assert.throws(() => nativeItemLoad(b)); }
  const hole = nativeItemSave([], 0); hole.writeUInt16LE(4, 2); assert.throws(() => nativeItemLoad(hole), /dense/);
  assert.throws(() => nativeItemLoad(Buffer.alloc(24)));
});

test('Native time reset removes16..51 inclusive, preserving15 and52 with order/duplicates', () => {
  const original = [14, 15, 16, 50, 51, 52, 15, 51, -126, -124];
  assert.deepEqual(nativeTimeResetItems(original), [14, 15, 52, 15, -126, -124]); assert.equal(original.length, 10);
  assert.deepEqual(nativeTimeResetItems(Array(12).fill(15)), Array(12).fill(15));
  assert.deepEqual(nativeTimeResetItems(Array(12).fill(51)), []);
});

test('Original scene99 zero-width EMPTY function table is valid and contains no fabricated opcode', fixture, () => {
  const { scene, record, bytes } = sceneRecord(99);
  assert.equal(scene.header.widths[1], 0); assert.equal(scene.functions.count, 0);
  assert.deepEqual(verifyItemScene(bytes, scene, record.sha256, decodeRoP2Function), []);
});

test('Nonempty zero-width tables are refused even if a caller supplies their altered hash', fixture, () => {
  const { scene, bytes } = sceneRecord(5); bytes[1] = 0; scene.header.widths[1] = 0; scene.functions.lengthWidth = 0;
  assert.ok(scene.functions.count > 0); assert.throws(() => verifyItemScene(bytes, scene, sha(bytes), decodeRoP2Function));
});

test('Scene reader binds original chunk bytes, offsets and hash before trusting decoded op15', fixture, () => {
  const { scene, record, bytes } = sceneRecord(5), sites = verifyItemScene(bytes, scene, record.sha256, decodeRoP2Function);
  assert.ok(sites.some(s => s.chunk === 3 && s.endingId === 0));
  const changed = Buffer.from(bytes); changed[10] ^= 1; assert.throws(() => verifyItemScene(changed, scene, record.sha256, decodeRoP2Function), /SHA/);
  const wrong = structuredClone(scene); wrong.functions.chunks[0].position += 1;
  assert.throws(() => verifyItemScene(bytes, wrong, record.sha256, decodeRoP2Function));
  assert.ok(sites.every(s => bytes[s.recordOffset] === 15));
});

test('Release host extracts actual app resolve/finish methods, not replacement game behavior', () => {
  const e = extracted(); assert.equal(Object.keys(e.hashes_lf).length, 4);
  assert.match(e.source, /rop2VmFn\('resolveGameOver'\)/);
  assert.throws(() => extractItemHost(app().replace('gameoverResolve()', 'missingGameoverResolve()')));
  assert.throws(() => extractItemHost(`${app()}\nconst duplicate = { saveRunRecord() {} };`));
});

test('Unchanged saved/live bag is a matching collection-save control, not a forced discrepancy', () => {
  const h = host(); h.session.game.itemSlots = [4, 7]; h.session.game.collSwitch = 5;
  assert.equal(h.saves.saveRun(), true); const before = h.readRun().ia;
  assert.equal(h.saves.flushCollectionSave(), true); assert.equal(h.readRun().ia, before);
  assert.deepEqual({ itemSlots: h.session.game.itemSlots, collSwitch: h.session.game.collSwitch }, nativeItemLoad(Buffer.from(before, 'hex')));
});

test('Gameover confirmation calls actual VM resolve and captures post-resolve state before presentation', () => {
  for (const id of [0, 3, 9, 27]) {
    const h = host(); h.session.game.itemSlots = [4, 7]; assert.equal(h.saves.saveRun(), true);
    h.begin({ opcode: 15, offset: 0, operands: [id] }); h.persist(); h.finish();
    assert.equal(h.handoffs[0].id, id); assert.equal(h.session.pendingRequest, null);
    assert.deepEqual(h.handoffs[0].items, h.session.game.itemSlots);
    if (id >= 3 && id <= 9) assert.equal(h.session.mapId, 15);
  }
});

test('A broken resolve seam cannot masquerade as a successful gameover release', () => {
  const e = extracted(); e.source = e.source.replace("return rop2VmFn('resolveGameOver').call(rop2.session);", "throw new Error('mutated resolve');");
  const h = host(e); assert.equal(h.saves.saveRun(), true); h.begin({ opcode: 15, offset: 0, operands: [0] }); h.persist();
  assert.throws(() => h.finish(), /mutated resolve/);
});

test('Unsealed audit enumerates controls and original inputs but neither pins bugs nor certifies story parity', fixture, async () => {
  const r = await runItemSaveAudit(ROOT, { measureSource: false }); assert.equal(r.status, 'INCOMPLETE'); assert.equal(r.full_inventory_story_parity, 'NOT_PROVEN');
  assert.equal(r.census.records.length, 156); assert.equal(r.census.chunks, 2595); assert.equal(r.cases, 8446);
  assert.ok(r.routes.every(s => !s.variant)); assert.equal(r.routes.length, r.census.sites.filter(s => !s.variant).length);
  assert.ok(r.routes.some(s => s.tailExecuted));
  assert.ok(r.routes.filter(s => s.tailExecuted).every(s => s.tail.length === 1 && s.tail[0].opcode === 24));
  assert.equal(r.checks.find(c => c.id === 'item-record-controls').cases, 5338);
  assert.equal(r.mismatches, r.checks.reduce((n, c) => n + c.mismatches, 0));
  await assert.rejects(runItemSaveAudit(ROOT, { measureSource: false }), /fresh process/);
});

test('CLI rejects unknown options and preserves any existing evidence file', fixture, () => {
  const tool = resolve(ROOT, 'tools/rop-audit/rop2-inventory-save-fast-audit.mjs');
  const bad = spawnSync(process.execPath, [tool, '--force'], { encoding: 'utf8', windowsHide: true });
  assert.equal(bad.status, 2); assert.match(bad.stderr, /usage:/);
  const dir = mkdtempSync(join(tmpdir(), 'rop2-item-save-audit-'));
  try {
    const file = join(dir, 'evidence.json'); writeFileSync(file, 'keep this evidence');
    const p = spawnSync(process.execPath, [tool, '--root', ROOT, '--output', file], { encoding: 'utf8', windowsHide: true, maxBuffer: 1024 * 1024 });
    assert.equal(p.status, 2); assert.match(p.stderr, /EEXIST/); assert.equal(readFileSync(file, 'utf8'), 'keep this evidence');
  } finally { assert.ok(resolve(dir).startsWith(resolve(tmpdir()) + sep)); assert.ok(dir.includes('rop2-item-save-audit-')); rmSync(dir, { recursive: true }); }
});
