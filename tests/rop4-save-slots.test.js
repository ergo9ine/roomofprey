/** RoP4 SAVE FRAME (2,28) wired: proof for src/game/rop4/save4.js (slot trio),
 *  src/render/rop4/savemenu.js and src/ui/rop4/savemenu.js.
 *
 *  Three slots round-trip INDEPENDENTLY, slot 0 migrates the legacy
 *  `roomofprey4.save.run` key, the slot line text is the reader's output
 *  (Table 10 title by saveByte4 + NL_DrawSlotData HH:MM:SS + the t_ko
 *  empty/unbought/예/아니오 strings), the overwrite popup path and the
 *  DoSaveSlot -> QuickSave (2,13) handoff all fire on native words.
 *  Staged bytes proven by size + sha256 (NO image is opened — hard rule).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import {
  ROP4_RUN_FORMAT,
  ROP4_SAVE_SLOT_COUNT,
  rop4RunKey,
  rop4SlotKey,
  listRoP4Slots,
  peekRoP4Slot,
  hasRoP4SlotSave,
  saveRoP4Slot,
  loadRoP4Slot,
  peekRoP4Run,
  hasRoP4RunSave,
  clearRoP4Run,
} from '../src/game/rop4/save4.js';
import {
  buildRoP4SaveSlotsPage,
  describeRoP4SaveSlotsDraw,
  formatRoP4PlayTime,
  roP4SaveSlotSaveable,
  ROP4_SAVE_FRAME,
  ROP4_QUICKSAVE_HANDOFF_ROP4,
  ROP4_PLAYTIME_FAIL_CLOSED,
  SAVE_SCENE14_BLOBS,
} from '../src/render/rop4/savemenu.js';
import { createRoP4SaveSlotsController } from '../src/ui/rop4/savemenu.js';
import { parseRoP4MapTable10, goalTextFor } from '../src/game/rop4/minimap4.js';
import { decodeTextBank } from '../src/render/rop4/font.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const BLOB = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '0980-e7806031.bin'));
const DATA = path.join(ROOT, 'public', 'assets4', 'data');
const u32 = (va) => BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

function synthMap(id) {
  return {
    id, imageId: 0, doors: [],
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function sessionAt(mapId, saveByte4) {
  const session = new RoP4GameSession({
    maps: [synthMap(7), synthMap(9)], sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 }, clearCount: 0,
  });
  session.enterMap(mapId);
  session.game.saveByte4 = saveByte4;
  return session;
}

function memStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(String(k), String(v)); },
    removeItem: (k) => { data.delete(String(k)); },
  };
}

/* -------------------------- 1. the native trio -------------------------- */

test('save slots: roomofprey4.save.slot<N> (N=0..2) is the native trio; legacy run key migrates as slot 0', () => {
  // isSaveAbleSlot @0xc84d8 words.
  assert.equal(u32(0xc84dc), 0xe3510000, 'cmp r1,#0 @0xc84dc (slot 0)');
  assert.equal(branchTarget(0xc84e8), 0xc8528, 'beq @0xc8528 (slot 0 free)');
  assert.equal(u32(0xc8528), 0xe3a00001, 'mov r0,#1 @0xc8528');
  assert.equal(u32(0xc84ec), 0xe3510002, 'cmp r1,#2 @0xc84ec (slots 1..2 buy-gated)');
  assert.equal(branchTarget(0xc8510), 0x91404, 'bl CheckBuyItem @0xc8510');
  assert.equal(u32(0xc84f4), 0xe3a00000, 'mov r0,#0 @0xc84f4 (slot > 2 REJECTED)');

  assert.equal(ROP4_SAVE_SLOT_COUNT, 3);
  assert.equal(rop4SlotKey(0), 'roomofprey4.save.slot0');
  assert.equal(rop4SlotKey(1), 'roomofprey4.save.slot1');
  assert.equal(rop4SlotKey(2), 'roomofprey4.save.slot2');
  assert.throws(() => rop4SlotKey(3), /isSaveAbleSlot/, 'slot > 2 throws, never clamps (@0xc84f4)');
  assert.equal(rop4RunKey(), 'roomofprey4.save.run', 'the legacy single key stays addressable (migration source)');

  const storage = memStorage();
  // Seed the LEGACY single-run record by hand (the pre-slot address; the
  // run API itself is now the slot-0 view, so the old bytes must be
  // written where the old code wrote them).
  const legacyCk = sessionAt(7, 3).exportRoP4Checkpoint();
  storage.setItem(rop4RunKey(), JSON.stringify({ format: ROP4_RUN_FORMAT, savedAtMs: 1, checkpoint: legacyCk }));
  assert.equal(storage.getItem(rop4RunKey()) !== null, true);
  // ... it reads as slot 0 (title Continue keeps working there):
  const peeked = peekRoP4Slot(storage, { slot: 0 });
  assert.equal(peeked.ok, true, 'legacy run reads as slot 0');
  assert.equal(peeked.via, 'legacy-run');
  assert.equal(hasRoP4SlotSave(storage, { slot: 1 }), false, 'slots 1/2 are NOT the old run');
  assert.equal(hasRoP4SlotSave(storage, { slot: 2 }), false);
  // The first slot-0 save MOVES the record: slot0 written, legacy key dropped.
  const saved = saveRoP4Slot(storage, sessionAt(9, 11), { slot: 0 });
  assert.equal(saved.key, 'roomofprey4.save.slot0');
  assert.equal(storage.getItem(rop4RunKey()), null, 'the legacy key was migrated away on the slot-0 write');
  const moved = peekRoP4Slot(storage, { slot: 0 });
  assert.equal(moved.via, 'slot');
  assert.equal(moved.envelope.checkpoint.mapId, 9);
  assert.equal(peekRoP4Run(storage).envelope.checkpoint.mapId, 9, 'the run view IS slot 0');
  assert.equal(hasRoP4RunSave(storage), true);
  clearRoP4Run(storage);
  assert.equal(hasRoP4SlotSave(storage, { slot: 0 }), false);
});

test('save slots: three slots round-trip INDEPENDENTLY (byte-identical per lane)', () => {
  const storage = memStorage();
  const before = [7, 9, 7].map((mapId, i) => {
    const s = sessionAt(mapId, 5 + i);
    s.game.menuFlags4 = [i, 0, 0];
    return { session: s, export: null };
  });
  before.forEach((b, i) => { b.export = b.session.exportRoP4Checkpoint(); saveRoP4Slot(storage, b.session, { slot: i }); });
  const rows = listRoP4Slots(storage);
  assert.deepEqual(rows.map((r) => [r.slot, r.present, r.ok, r.via]),
    [[0, true, true, 'slot'], [1, true, true, 'slot'], [2, true, true, 'slot']]);
  assert.notEqual(before[0].export.saveByte4, before[1].export.saveByte4, 'the slots hold different records');
  for (let i = 0; i < 3; i += 1) {
    const fresh = sessionAt(9 === i ? 7 : 9, 0);
    const loaded = loadRoP4Slot(storage, fresh, { slot: i });
    assert.equal(loaded.saveByte4, 5 + i, `slot ${i} loads ITS saveByte4`);
    assert.equal(fresh.exportRoP4Checkpoint().mapId, before[i].export.mapId, `slot ${i} map lane`);
    assert.deepEqual(fresh.exportRoP4Checkpoint().menuBytes, before[i].export.menuBytes, `slot ${i} menu bytes`);
  }
  // Overwriting one slot leaves the others byte-identical.
  const keep = storage.getItem(rop4SlotKey(2));
  saveRoP4Slot(storage, sessionAt(7, 42), { slot: 1 });
  assert.equal(storage.getItem(rop4SlotKey(2)), keep, 'slot 2 untouched by a slot 1 write');
  assert.equal(JSON.parse(storage.getItem(rop4SlotKey(1))).checkpoint.saveByte4, 42);
});

/* ------------------------- 2. staged bytes: table10 + t_ko ------------------------- */

test('save slots: staged bytes prove out — table10 re-parses, t_ko re-decodes, sizes + sha256 match the record manifest', () => {
  const doc = JSON.parse(fs.readFileSync(path.join(DATA, 'df1592_0.json'), 'utf8'));
  const bytes = Buffer.from(doc.payloadB64, 'base64');
  assert.equal(bytes.length, doc.record.size, 'df1592_0 payload size == record size');
  assert.equal(sha256(bytes), doc.record.sha256, 'df1592_0 payload sha == record sha');
  const t10 = parseRoP4MapTable10(new Uint8Array(bytes));
  assert.equal(t10.exactEof, true);
  assert.equal(t10.rows.length, 94);

  const tk = JSON.parse(fs.readFileSync(path.join(DATA, 't_ko.json'), 'utf8'));
  assert.equal(tk.format, 'roomofprey4-textbank-asset-v1');
  assert.equal(tk.record.size, 22578);
  assert.equal(tk.record.sha256, 'fc62749ba96c3ebd3678b56d8da3d126a2d2d03624f9740de9ea25010eee2c72');
  const raw = new Uint8Array(fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'analysis', 'records', '2205-7c9e4dd2.bin')));
  assert.equal(sha256(raw), tk.record.sha256, 'the analysis dump still hashes to the staged sha');
  const d = decodeTextBank(raw, { name: 't_ko', encoding: 'utf16be' });
  assert.deepEqual(tk.strings, [...d.strings], 'staged strings == committed decodeTextBank output');
  // Audit words: the ids the frames index.
  assert.equal(d.strings[0x23], 'NO DATA', 'empty-slot GetText(0x23) @0xc86e8 reads "NO DATA"');
  assert.equal(d.strings[0x1f], '예', 'overwrite yes label id 0x1f (t_ko)');
  assert.equal(d.strings[0x20], '아니오', 'overwrite no label id 0x20 (t_ko)');
  assert.equal(d.strings[0xc], '사용 불가능 메뉴', 'menu-lock generic text GetText(0xc) @0x952e8');
  assert.equal(d.strings[0x15], '저장 불가능', 'menu-lock save text GetText(0x15) @0x9529c');
  assert.equal(d.strings[0x10], '구입 후 저장가능', 'unbought line GetText(0x10) @0xc88c4');
  assert.equal(u32(0xc86e4), 0xe3a00023, 'mov r0,#0x23 @0xc86e4 (empty-slot string id — faithful-pinned)');
  assert.equal(branchTarget(0xc86e8), 0x77748, 'bl GetText @0xc86e8');
});

/* --------------------------- 3. the slot line text --------------------------- */

test('save slots: the line text is the reader\'s output — map title by saveByte4 (Table 10), HH:MM:SS by the native divisors, NO date', () => {
  const t10 = parseRoP4MapTable10(new Uint8Array(Buffer.from(
    JSON.parse(fs.readFileSync(path.join(DATA, 'df1592_0.json'), 'utf8')).payloadB64, 'base64')));
  const bank = JSON.parse(fs.readFileSync(path.join(DATA, 't_ko.json'), 'utf8')).strings;
  const storage = memStorage();
  saveRoP4Slot(storage, sessionAt(7, 5), { slot: 0 });
  saveRoP4Slot(storage, sessionAt(9, 5 + 1), { slot: 2 });
  const slots = listRoP4Slots(storage);

  const plan = buildRoP4SaveSlotsPage({ w: 400, h: 240, slots, table10: t10, bank, gates: { slotBuy: [true, false, true] } });
  assert.deepEqual(plan.rows.map((r) => ({ ...r.rect })), [
    { x: 91, y: 40, w: 225, h: 47 },
    { x: 92, y: 101, w: 225, h: 47 },
    { x: 93, y: 163, w: 225, h: 47 },
  ], 'slot cards at the base+frame+scale rects (400x240)');
  // Slot 0: title by saveByte4 through the minimap reader (goalTextFor).
  assert.equal(plan.rows[0].mapTitle, goalTextFor(t10, 5).mapTitle, 'line map title == the Table 10 row for saveByte4');
  assert.equal(plan.rows[0].saveable, true);
  // Slot 1: empty -> 'NO DATA' + unbought (gates.slotBuy[1] false) -> '구입 후 저장가능'.
  assert.equal(plan.rows[1].emptyText, 'NO DATA');
  assert.equal(plan.rows[1].unboughtText, '구입 후 저장가능');
  assert.equal(plan.rows[1].saveable, false);
  // Slot 2: present, saveable (buy flag true).
  assert.equal(plan.rows[2].saveable, true);
  assert.equal(plan.rows[2].mapTitle, goalTextFor(t10, 6).mapTitle);
  // [rop4-parity-saves] The D9 fail-closed pin is obsolete: the KGame record exists in the port now
  // (`kgame4`: play time gd+0x1890 + all-clear gd+0x192E; `FS_SaveSGameData @0x8ef00` / `FS_LoadKGameData
  // @0x8f820`), and `NewLoad::NL_SetSlotData @0xb98dc` reads EACH slot's K record (`FS_LoadSlotKData
  // @0xb9998`, u64 at +0 `ldrd @0xb99dc`) — a freshly saved run shows 00:00:00, each slot its own time.
  assert.equal(plan.rows[0].playTime, '00:00:00');
  assert.notEqual(plan.rows[0].playTime, ROP4_PLAYTIME_FAIL_CLOSED);
  assert.equal(branchTarget(0xb9998), 0x8d360, 'NL_SetSlotData -> FS_LoadSlotKData');
  const storage2 = memStorage();
  const a2 = sessionAt(7, 5);
  a2.game.kgame4 = { playTimeMs: 7323000, allClear192E: 0 };
  saveRoP4Slot(storage2, a2, { slot: 0 });
  const b2 = sessionAt(9, 6);
  b2.game.kgame4 = { playTimeMs: 61000, allClear192E: 0 };
  saveRoP4Slot(storage2, b2, { slot: 2 });
  const perSlot = buildRoP4SaveSlotsPage({ w: 400, h: 240, slots: listRoP4Slots(storage2), table10: t10, bank, gates: { slotBuy: [true, false, true] } });
  assert.deepEqual([perSlot.rows[0].playTime, perSlot.rows[2].playTime], ['02:02:03', '00:01:01'], 'each slot shows its own K record time');
  // ... and when a caller DOES have the ms, NL_DrawSlotData's math formats it.
  const timed = buildRoP4SaveSlotsPage({ w: 400, h: 240, slots, table10: t10, bank, playTimeMs: 7323000, gates: { slotBuy: [true, false, true] } });
  assert.equal(timed.rows[0].playTime, '02:02:03', '7,323,000 ms -> HH:MM:SS (divs 3,600,000/60,000/1,000, ":" @0xb9614)');
  assert.equal(formatRoP4PlayTime(3600000), '01:00:00');
  assert.equal(formatRoP4PlayTime(60000), '00:01:00');
  assert.equal(formatRoP4PlayTime(999), '00:00:00');
  assert.equal(u32(0xb9640), 0xe3a029db, 'mov r2,#0x36c000 @0xb9640');
  assert.equal(u32(0xb9644), 0xe2822dba, 'add r2,#0x2e80 (3,600,000) @0xb9644');
  assert.equal(u32(0xb9678), 0xe2822060, 'add r2,#0x60 (60,000) @0xb9678');
  assert.equal(u32(0xb9724), 0xe3a02ffa, 'mov r2,#0x3e8 (1,000) @0xb9724');
  assert.equal(u32(0xb9614), 0xe3a0803a, 'mov r8,#0x3a \':\' @0xb9614');
  // NEVER a calendar date (save-help-frames.md §4.5).
  const lineKeys = Object.keys(plan.rows[0]);
  assert.ok(!lineKeys.some((k) => /date/i.test(k)), 'no date field on the line: ' + lineKeys.join(','));
  assert.equal(u32(0xb9604), 0xe1d620d4, 'ldrsb r2,[r6,#4] @0xb9604 (the record map byte — the port saveByte4 lane @0x8ec84)');
  assert.equal(u32(0xc8b9c), 0x00222222, 'shadow literal @0xc8b9c');
  assert.equal(u32(0xc8ba0), 0x00cbc4ba, 'text literal @0xc8ba0');
  // Out-of-range saveByte4 fails CLOSED by name (goalTextFor throws 0..93).
  const bad = memStorage();
  const s = sessionAt(7, 200);
  bad.setItem(rop4SlotKey(0), JSON.stringify({ format: ROP4_RUN_FORMAT, savedAtMs: 1, checkpoint: s.exportRoP4Checkpoint() }));
  const badPlan = buildRoP4SaveSlotsPage({ w: 400, h: 240, slots: listRoP4Slots(bad), table10: t10, bank });
  assert.equal(badPlan.rows[0].mapTitle, undefined);
  assert.match(badPlan.rows[0].mapTitleFailClosed, /outside 0\.\.93/);
  assert.throws(() => roP4SaveSlotSaveable(3, { slotBuy: [true, true, true] }), /native trio/);
});

/* --------------------- 4. overwrite popup + DoSaveSlot --------------------- */

test('save slots: occupied -> overwrite popup (예/아니오), ok -> DoSaveSlot QuickSave (2,13) handoff, no -> dismiss', () => {
  // Touch dispatch words: press table, popup flag, OK arm, DoSaveSlot arms.
  assert.equal(u32(0xc82ac), 0xe2412003, 'sub r2,r1,#3 @0xc82ac (press comps 3..11)');
  assert.equal(branchTarget(0xc85b8), 0xc84d8, 'bl isSaveAbleSlot @0xc85b8');
  assert.equal(branchTarget(0xc864c), 0xc8390, 'bl SetWarnPop(true) @0xc864c (occupied)');
  assert.equal(branchTarget(0xc84a8), 0xc8160, 'b DoSaveSlot @0xc84a8 (empty)');
  assert.equal(u32(0xc8604), 0xe5c5309c, 'strb r3,[r5,#0x9c] @0xc8604 (OK flag)');
  assert.equal(branchTarget(0xc8610), 0xc8390, 'bl SetWarnPop(false) @0xc8610');
  assert.equal(branchTarget(0xc81f0), 0xc8160, 'bl DoSaveSlot @0xc81f0 (ClosePop fires the save)');
  assert.equal(u32(0xc8168), 0xe3a0c001, 'mov ip,#1 @0xc8168 (mode 1 = Normal Save)');
  assert.equal(u32(0xc8178), 0xe3a0100d, 'mov r1,#0xd @0xc8178 (frame 13 = QuickSave)');
  assert.equal(branchTarget(0xc8180), 0x97bc8, 'b ChangeFrame @0xc8180 -> (2,13)');
  assert.equal(branchTarget(0xc862c), 0x97bc8, 'close -> ChangeFrame(3,2) @0xc862c');

  assert.equal(ROP4_SAVE_FRAME.ctor, 0xc8ff0);
  assert.deepEqual([...ROP4_QUICKSAVE_HANDOFF_ROP4.changeFrame], [2, 13]);
  assert.equal(ROP4_QUICKSAVE_HANDOFF_ROP4.mode, 1);

  const storage = memStorage();
  const live = sessionAt(7, 5);
  saveRoP4Slot(storage, live, { slot: 1 }); // occupy slot 1
  const fired = [];
  const ctl = createRoP4SaveSlotsController({
    slots: listRoP4Slots(storage),
    gates: { slotBuy: [true, true, true] },
    saveSlot: (slot) => saveRoP4Slot(storage, live, { slot }).key === rop4SlotKey(slot),
    changeFrame: (v, s) => fired.push([v, s]),
    sfx: () => {},
  });
  // Tap the OCCUPIED slot 1 -> warn popup (no write yet).
  const warn = ctl.tap(200, 124, { w: 400, h: 240 }); // slot1 rect (92,101,225,47)
  assert.equal(warn.action, 'warn-popup');
  assert.equal(warn.popupSlot, 1);
  assert.deepEqual({ ok: warn.yesNoTextIds.yes, no: warn.yesNoTextIds.no }, { ok: 0x1f, no: 0x20 }, '예/아니오 text ids (t_ko 31/32)');
  assert.equal(storage.getItem(rop4SlotKey(0)) == null, true, 'popup open: nothing written yet');
  // btn_ok comp 9 rect at 400x240: (-54+11+200, 23+7+120) = (157,150,34,26)
  const ok = ctl.tap(170, 160, { w: 400, h: 240 });
  assert.equal(ok.action, 'save');
  assert.equal(ok.confirmed, true);
  assert.equal(ok.wrote, true, 'the saveSlot seam ran the save4 write');
  assert.deepEqual([ok.mode, ok.changeFrame], [1, [2, 13]], 'DoSaveSlot mode 1 -> QuickSave (2,13)');
  assert.deepEqual(fired.at(-1), [2, 13], 'the handoff ChangeFrame fires');
  assert.match(ok.via, /ClosePop @0xc818c/);
  // A second tap with the popup closed hits the (now occupied) slot again -> warn.
  assert.equal(ctl.tap(200, 124, { w: 400, h: 240 }).action, 'warn-popup');
  // btn_no comp 10 rect (8+15+200, 23+7+120) = (223,150,34,26): dismiss, no save.
  const before = storage.getItem(rop4SlotKey(2));
  const no = ctl.tap(240, 163, { w: 400, h: 240 });
  assert.equal(no.action, 'popup-dismiss');
  assert.equal(no.saved, false);
  assert.equal(storage.getItem(rop4SlotKey(2)), before, 'no -> nothing written');
  // Empty slot (comp 4 slot 0) -> straight DoSaveSlot, unconfirmed.
  const direct = ctl.tap(200, 60, { w: 400, h: 240 });
  assert.equal(direct.action, 'save');
  assert.equal(direct.confirmed, false);
  assert.equal(storage.getItem(rop4SlotKey(0)) !== null, true);
  // Unbought slot with gates.slotBuy[2] false -> Shop (2,20) state, fail-closed paint.
  const ctl2 = createRoP4SaveSlotsController({ slots: listRoP4Slots(memStorage()), gates: { slotBuy: [true, true, false] }, sfx: () => {} });
  const shop = ctl2.tap(200, 185, { w: 400, h: 240 });
  assert.equal(shop.action, 'shop');
  assert.deepEqual([...shop.changeFrame], [2, 20]);
  assert.match(shop.paintFailClosed, /Shop \(2,20\).*no port frame/);
  // Close -> ChangeFrame(3,2).
  const closed = ctl.tap(320, 10, { w: 400, h: 240 }); // comp 11 rect (118-7+200, -117-3+120)=(311,0,30,30)
  assert.equal(closed.action, 'close');
  assert.deepEqual([...closed.changeFrame], [3, 2]);
  // Comp 3 parks (no resolved release arm — never an invented back).
  assert.equal(ctl.tap(335, 220, { w: 400, h: 240 }).action, 'noop', '04_c_back (92+1+200,93-1+120)=(293,212,50,24) press-only @0xc8314');
});

/* ------------------------- 5. geometry + chrome ------------------------- */

test('save slots: scene-14 blob re-walk, live-halves rects, chrome strokes with fail-closed art names', () => {
  const walk = (off) => {
    const cl = BLOB.readUInt8(off);
    const label = BLOB.subarray(off + 1, off + 1 + cl).toString('latin1').replace(/\0.*$/, '');
    const p = off + 1 + cl;
    return { label, x: BLOB.readInt16LE(p), y: BLOB.readInt16LE(p + 2), wp: BLOB.readUInt8(p + 4), hp: BLOB.readUInt8(p + 5), art: BLOB.readUInt8(p + 6) };
  };
  for (const [comp, off] of [[3, 12818], [4, 12847], [5, 12877], [6, 12907], [7, 12937], [8, 12958], [9, 12990], [10, 13016], [11, 13042]]) {
    const w = walk(off);
    const cell = SAVE_SCENE14_BLOBS.comps[comp];
    assert.equal(w.label, cell.label, `comp ${comp} label`);
    assert.deepEqual({ x: w.x, y: w.y, wp: w.wp, hp: w.hp, art: w.art }, { x: cell.x, y: cell.y, wp: cell.wp, hp: cell.hp, art: cell.art }, `comp ${comp} cell`);
  }
  const small = buildRoP4SaveSlotsPage({ w: 400, h: 240, slots: [], popupSlot: 0 });
  const big = buildRoP4SaveSlotsPage({ w: 800, h: 480, slots: [], popupSlot: 0 });
  assert.equal(big.rows[0].rect.x - small.rows[0].rect.x, 200, 'cards shift with the live halves');
  assert.equal(big.rows[0].rect.y - small.rows[0].rect.y, 120);
  assert.equal(small.popup.ok.rect.w, 34, 'popup btn_ok frame (11,7,34,26)');
  assert.throws(() => buildRoP4SaveSlotsPage({ slots: [] }), /LIVE display halves/);
  const desc = describeRoP4SaveSlotsDraw(small);
  assert.match(desc.geometry, /14_NEW_LOAD/);
  assert.equal(desc.calls.filter((c) => c.kind === 'save-slot-cell').length, 3);
  assert.equal(desc.calls.filter((c) => c.kind === 'save-popup-part').length, 4, 'popup parts ride the plan while up');
});
