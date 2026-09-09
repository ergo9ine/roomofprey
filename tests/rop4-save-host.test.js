/** RoP4 save host transport (RoP4 job, own file only).
 *
 * Drives persistence end to end IN-PROCESS through the committed seams:
 * play a few steps on a live `RoP4GameSession`, save via
 * `src/game/rop4/save4.js` into injected storage, reload into a fresh
 * session from that storage, and assert the restored session is
 * byte-identical in the banks that matter (map, params, event, situ,
 * char, keyword, ending lanes). A save that loads but drifts is worse
 * than none — every lane assertion below is load-bearing.
 *
 * Native exclusion pin: select/buy/context lanes are run-only (no record
 * copy anywhere — `tests/rop4-save.test.js`), and the live `route` /
 * `rop4PendingGoto` are dispatch state `serialize()` drops. The transport
 * matches the native by refusing checkpoints that carry them and by
 * restoring the excluded lanes to fresh defaults, never to saved values.
 *
 * No image is opened anywhere (hard rule).
 */
import test from 'node:test';
import assert from 'node:assert/strict';

import { RoP4GameSession } from '../src/game/rop4/vm-rop4.js';
import {
  ROP4_RUN_FORMAT,
  ROP4_PROFILE_FORMAT,
  ROP4_CHECKPOINT_KIND,
  ROP4_EXCLUDED_LANES,
  ROP4_SAVED_LANES,
  rop4RunKey,
  rop4ProfileKey,
  peekRoP4Run,
  hasRoP4RunSave,
  saveRoP4Run,
  loadRoP4Run,
  clearRoP4Run,
  saveRoP4Profile,
  loadRoP4Profile,
  diffRoP4Checkpoint,
  driftLineFor,
} from '../src/game/rop4/save4.js';
import {
  ROP4_ENDING_LAYOUT,
  ROP4_PASSCHAR_CELL_COUNT,
  setSwitchSitu4,
  setSwitchSituB4,
  setSwitchChar4,
  setSwitchCharMirror4,
  setSwitchKeyword4,
  setSwitchProfile4,
  setSwitchSelect4,
  setParamValue4,
} from '../src/game/rop4/state4.js';
import { setSwitchEvent } from '../src/game/state.js';
import { setSwitchEndOn, getSwitchEnd } from '../src/game/profile.js';
import { ROP4_PACK } from '../src/game/registry.js';

function synthMap(id) {
  return {
    id,
    imageId: 0,
    doors: [],
    // The op-free chunk the greedy-2 suite drains to room idle.
    functions: { count: 1, chunks: [{ id: 0, hex: '11' }] },
    conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
    strings: { count: 0, entries: [] },
  };
}

function freshSession() {
  const session = new RoP4GameSession({
    maps: [synthMap(7), synthMap(9)],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  session.enterMap(7);
  assert.equal(session.snapshot().wait, null, 'synth entry rests room-idle');
  return session;
}

/** In-memory localStorage-like (the injected storage packs 2/3 use). */
function memStorage() {
  const data = new Map();
  return {
    getItem: (k) => (data.has(k) ? data.get(k) : null),
    setItem: (k, v) => { data.set(String(k), String(v)); },
    removeItem: (k) => { data.delete(String(k)); },
  };
}

/** Play a few steps: one write per bank that matters. */
function playSteps(session) {
  setSwitchEvent(session.game, 16, 1); // event 1-bit LSB (cond 3 bank)
  setSwitchSitu4(session.game, 0, 1); // situ-A 1-bit LSB (cond 11 bank)
  setSwitchSituB4(session.game, 9, 1); // situ-B second arm (op119 bank)
  setSwitchChar4(session.game, 3, 2); // char-main 2-bit MSB (cond 1 bank)
  setSwitchCharMirror4(session.game, 3, 1); // char mirror (op110 1-gate)
  setSwitchKeyword4(session.game, 5, 1); // keyword 2-bit MSB (cond 7 bank)
  setSwitchProfile4(session.game, 7, 1); // profile 2-bit MSB (op117 bank, gd+0x2ce)
  setParamValue4(session.game, 1, 10); // param s8 cell (cond 8 bank)
  setParamValue4(session.game, 3, -4);
  // passChar s16 block (op40 bank, gd+0x16B8): signed cells, edges poked.
  session.game.passChar4 = new Array(ROP4_PASSCHAR_CELL_COUNT).fill(0);
  session.game.passChar4[0] = -1;
  session.game.passChar4[ROP4_PASSCHAR_CELL_COUNT - 1] = 0x1234;
  assert.equal(setSwitchEndOn(session.profile, 5, ROP4_ENDING_LAYOUT), true);
  assert.equal(setSwitchEndOn(session.profile, 39, ROP4_ENDING_LAYOUT), true);
  session.game.menuFlags4 = [1, 0, 0];
  session.game.menuByte4 = 1;
  session.game.saveByte4 = 5;
  session.game.showTitleBusy4 = 0xff;
  session.game.timerLatch4 = 42;
  // Run-only lanes the native never persists (must NOT survive a reload).
  setSwitchSelect4(session.game, 12, 1);
  session.game.buyItems = [1, 1];
  session.game.contextFlag = 9;
  session.game.contextByte = 7;
  session.route = { fake: 'live-dispatch' };
  session.rop4PendingGoto = { fake: 'pending-goto' };
}

test('rop4 save host: keys and formats follow the pack-4 storage namespace', () => {
  assert.equal(rop4RunKey(), 'roomofprey4.save.run');
  assert.equal(rop4ProfileKey(), 'roomofprey4.profile');
  assert.equal(ROP4_RUN_FORMAT, ROP4_PACK.storage.checkpointFormat);
  assert.equal(ROP4_PROFILE_FORMAT, ROP4_PACK.storage.profileFormat);
  assert.ok(!/roomofprey\.save\./.test(rop4RunKey()), 'never the RoP1 keys');
  assert.ok(!/roomofprey2\.save\./.test(rop4RunKey()), 'never the RoP2 keys');
  assert.ok(!/roomofprey3\.save\./.test(rop4RunKey()), 'never the RoP3 keys');
});

test('rop4 save host: empty slot reads empty, never throws', () => {
  const storage = memStorage();
  assert.equal(peekRoP4Run(storage), null);
  assert.equal(hasRoP4RunSave(storage), false);
});

test('rop4 save host: play -> save -> reload is byte-identical in every bank that matters', () => {
  const storage = memStorage();
  const live = freshSession();
  playSteps(live);
  const before = live.exportRoP4Checkpoint();

  const { envelope, key } = saveRoP4Run(storage, live);
  // FIXED (save-slot build): the run API is the slot-0 view (native trio
  // isSaveAbleSlot @0xc84d8) — the save lands on `roomofprey4.save.slot0`
  // and the legacy `roomofprey4.save.run` key is dropped on the write (the
  // single key migrated as slot 0). Move BACK means: writing to rop4RunKey
  // again re-creates the one-slot collapse the save frame audit pinned.
  assert.equal(key, 'roomofprey4.save.slot0');
  assert.equal(envelope.format, ROP4_RUN_FORMAT);
  assert.equal(envelope.checkpoint.kind, ROP4_CHECKPOINT_KIND);
  assert.equal(hasRoP4RunSave(storage), true);
  // The envelope carries the VM export verbatim — no second codec, no
  // excluded lane smuggled in.
  for (const lane of ROP4_EXCLUDED_LANES) {
    assert.equal(envelope.checkpoint[lane], undefined, `excluded lane ${lane} not stored`);
  }
  // The formerly-missing lanes ride the envelope: passChar4 (op40 s16
  // block, gd+0x16B8) and profileBytes4 (op117 bank, gd+0x2ce) are
  // native-persisted, so the saved-lane list must name them.
  for (const lane of ['passChar4', 'profileBytes4']) {
    assert.ok(ROP4_SAVED_LANES.includes(lane), `saved lanes name ${lane}`);
    assert.ok(envelope.checkpoint[lane] !== undefined, `envelope carries ${lane}`);
  }

  // Reload into a FRESH session from storage bytes (JSON round trip, the
  // same bytes a page reload would read back).
  const reloaded = freshSession();
  const stored = loadRoP4Run(storage, reloaded);
  assert.ok(stored, 'load returns the stored checkpoint');
  const after = reloaded.exportRoP4Checkpoint();
  assert.equal(driftLineFor(before, after), 'drift: none');
  assert.deepEqual(diffRoP4Checkpoint(before, after), []);

  // Lane-by-lane pins (each bank named, none swallowed into a blob assert).
  assert.equal(after.mapId, 7, 'map lane identical');
  assert.deepEqual(after.paramBytes4, before.paramBytes4, 'params lane identical');
  assert.deepEqual(after.eventBytes, before.eventBytes, 'event lane identical');
  assert.deepEqual(after.situBytes4, before.situBytes4, 'situ lane identical');
  assert.deepEqual(after.situBBytes ?? after.situBBytes4, before.situBBytes ?? before.situBBytes4, 'situ-B lane identical');
  assert.deepEqual(after.charBytes4, before.charBytes4, 'char lane identical');
  assert.deepEqual(after.charMirrorBytes4, before.charMirrorBytes4, 'char-mirror lane identical');
  assert.deepEqual(after.keywordBytes4, before.keywordBytes4, 'keyword lane identical');
  assert.deepEqual(after.profileBytes4, before.profileBytes4, 'profile lane identical');
  assert.deepEqual(after.passChar4, before.passChar4, 'passChar s16 block identical');
  assert.equal(after.passChar4[0], -1, 'passChar signed cell survives');
  assert.equal(after.passChar4[after.passChar4.length - 1], 0x1234, 'passChar tail cell survives');
  assert.deepEqual(after.endings, before.endings, 'ending lane identical');
  assert.equal(getSwitchEnd({ endings: after.endings }, 5, ROP4_ENDING_LAYOUT), 1, 'ending 5 stays unlocked');
  assert.equal(getSwitchEnd({ endings: after.endings }, 39, ROP4_ENDING_LAYOUT), 1, 'ending 39 stays unlocked');
});

test('rop4 save host: native exclusions restore to fresh defaults, never to saved values', () => {
  const storage = memStorage();
  const live = freshSession();
  playSteps(live);
  saveRoP4Run(storage, live);

  const reloaded = freshSession();
  loadRoP4Run(storage, reloaded);
  assert.deepEqual(reloaded.game.selectBytes4 ?? [], [], 'select bank is run-only: absent after load');
  assert.deepEqual(reloaded.game.buyItems, [0, 0], 'buy flags are FS-side: cleared after load');
  assert.equal(reloaded.game.contextFlag, 0, 'context flag not persisted');
  assert.equal(reloaded.game.contextByte, 0, 'context byte not persisted');
  assert.equal(reloaded.route, null, 'live route dropped (serialize() parity)');
  assert.equal(reloaded.rop4PendingGoto, null, 'pending goto dropped (serialize() parity)');
});

test('rop4 save host: refusing to save more than the native can reach', () => {
  const storage = memStorage();
  const live = freshSession();
  const smuggled = live.exportRoP4Checkpoint();
  smuggled.selectBytes4 = [0xff];
  const spy = { exportRoP4Checkpoint: () => smuggled };
  assert.throws(() => saveRoP4Run(storage, spy), /run-only/, 'excluded select lane rejected on the way out');
  assert.equal(hasRoP4RunSave(storage), false, 'rejected save stores nothing');
});

test('rop4 save host: corrupt and foreign envelopes fail closed with the live session untouched', () => {
  const storage = memStorage();
  const errors = [];
  const publish = (k, v) => errors.push([k, v]);
  const live = freshSession();
  playSteps(live);
  const pristine = JSON.stringify(live.exportRoP4Checkpoint());

  storage.setItem(rop4RunKey(), '{not json');
  assert.equal(loadRoP4Run(storage, live, { publish }), null, 'garbage JSON loads nothing');
  assert.deepEqual(JSON.stringify(live.exportRoP4Checkpoint()), pristine, 'live session untouched by garbage');

  storage.setItem(rop4RunKey(), JSON.stringify({ format: 'roomofprey2-native-save-v1', at: '00' }));
  assert.equal(peekRoP4Run(storage).ok, false, 'foreign pack envelope refused');
  assert.equal(loadRoP4Run(storage, live, { publish }), null, 'foreign pack envelope loads nothing');
  assert.deepEqual(JSON.stringify(live.exportRoP4Checkpoint()), pristine, 'live session untouched by foreign pack');
  assert.ok(errors.some(([k]) => k === 'rop4SaveError'), 'failures publish rop4SaveError');

  assert.equal(clearRoP4Run(storage, { publish }), true);
  assert.equal(hasRoP4RunSave(storage), false, 'cleared slot offers no Continue');
});

test('rop4 save host: profile round-trips the 11-byte 2-bit bank and merges bits-on-only', () => {
  const storage = memStorage();
  const live = freshSession();
  assert.equal(setSwitchEndOn(live.profile, 5, ROP4_ENDING_LAYOUT), true);
  assert.equal(saveRoP4Profile(storage, live), true);
  const back = loadRoP4Profile(storage);
  assert.equal(back.via, 'profile');
  assert.equal(back.endings.length, 11, 'native record width, not the shared 5-byte shape');
  assert.equal(getSwitchEnd({ endings: back.endings }, 5, ROP4_ENDING_LAYOUT), 1);

  // Loading an older snapshot never relocks: unlock 6 live, load the
  // stored (5-only) profile into the session, 6 stays on.
  assert.equal(setSwitchEndOn(live.profile, 6, ROP4_ENDING_LAYOUT), true);
  const added = live.importRoP4Profile({ version: 1, options: [...live.profile.options], endings: [...back.endings] });
  assert.deepEqual(added, [], 'nothing newly unlocked from the older snapshot');
  assert.equal(getSwitchEnd(live.getProfile(), 6, ROP4_ENDING_LAYOUT), 1, 'live unlock survives the older load');

  const fresh = loadRoP4Profile(memStorage());
  assert.equal(fresh.via, 'default', 'fresh device never throws');
  assert.equal(fresh.endings.length, 11);
});

test('rop4 save host: title Continue contract drives (2,12) then (1,2) from the stored run', async () => {
  const { createTitleFlow, enterGameFromSave } = await import('../src/game/rop4/titleflow.js');
  const content = { endings: new Array(40).fill(0).map((_, i) => ({ title: `e${i}` })) };
  const storage = memStorage();
  const live = freshSession();
  playSteps(live);
  saveRoP4Run(storage, live);
  assert.equal(hasRoP4RunSave(storage), true, 'Continue is offered only with a stored run');

  // The title flow's own Continue drive (save.md §6 minimal shape): the
  // host maps the stored checkpoint banks onto it, proving the contract
  // expresses everything the host needs (no titleflow edit required).
  const stored = peekRoP4Run(storage).envelope.checkpoint;
  const entered = enterGameFromSave({
    paramBytes: stored.paramBytes4.map((v) => v & 0xff),
    eventBytes: stored.eventBytes.length > 0 ? stored.eventBytes : new Array(0xa3).fill(0),
    situBytes: stored.situBytes4.length > 0 ? stored.situBytes4 : new Array(8).fill(0),
    endingBytes: stored.endings,
  });
  assert.deepEqual({ frame: entered.frame, sub: entered.sub }, { frame: 1, sub: 2 });
  assert.equal(entered.saveMode, 'load');

  const flow = createTitleFlow({ content });
  flow.boot();
  flow.tapTitle();
  flow.selectMenuEntry(0);
  const t = flow.gameStartButton(1, { saveExists: false });
  assert.deepEqual({ frame: t.verb, sub: t.frame }, { frame: 2, sub: 12 }, 'Continue opens NewLoad/load');
  const handoff = flow.newLoadSlot(1, { occupied: true, locked: false });
  assert.equal(handoff.saveMode, 'load');
  assert.deepEqual({ frame: handoff.frame, sub: handoff.sub }, { frame: 1, sub: 2 });
});

test('rop4 save host: fresh profile carries the native 11-byte option row (audio on)', async () => {
  const { ROP4_OPTION_DEFAULTS, ROP4_OPTION_COUNT, ROP4_OPTION_BGM_INDEX, ROP4_OPTION_SFX_INDEX } =
    await import('../src/game/rop4/save4.js');
  assert.equal(ROP4_OPTION_COUNT, 11, 'record 0xD bytes +0x00..0x0A (layout.json option.size 0x0D = 11 + 2 flags)');
  assert.deepEqual([...ROP4_OPTION_DEFAULTS], [2, 1, 1, 1, 1, 1, 1, 0, 2, 1, 1], 'FS_OptSetFirstValue @0x8e44c installs');
  const fresh = loadRoP4Profile(memStorage());
  assert.equal(fresh.via, 'default');
  assert.deepEqual(fresh.options, [...ROP4_OPTION_DEFAULTS], 'fresh device installs the native row, not the RoP1 5-shape');
  assert.equal(fresh.options[ROP4_OPTION_BGM_INDEX], 1);
  assert.equal(fresh.options[ROP4_OPTION_SFX_INDEX], 1);
});

test('rop4 save host: profile round-trips non-default audio bytes verbatim', async () => {
  const { ROP4_OPTION_DEFAULTS, sanitizeRoP4Options, rop4AudioBytesFromOptions } =
    await import('../src/game/rop4/save4.js');
  const storage = memStorage();
  const row = sanitizeRoP4Options([...ROP4_OPTION_DEFAULTS]);
  row[1] = 0;
  row[2] = 0;
  assert.deepEqual(rop4AudioBytesFromOptions(row), { bgm: 0, sfx: 0 });
  assert.equal(saveRoP4Profile(storage, { endings: new Array(11).fill(0), options: row }), true);
  const back = loadRoP4Profile(storage);
  assert.equal(back.via, 'profile');
  assert.deepEqual(back.options, row, 'muted audio bytes persist in the option satellite');
  assert.deepEqual(rop4AudioBytesFromOptions(back.options), { bgm: 0, sfx: 0 });
  assert.throws(() => sanitizeRoP4Options([1, 1, 1, 1, 1]), /11-byte/);
  assert.throws(() => sanitizeRoP4Options([...row.slice(0, 10), 256]), /u8/);
});

test('rop4 save host: run checkpoint carries no option lane (native exclusion matched)', () => {
  const storage = memStorage();
  const live = freshSession();
  playSteps(live);
  const before = live.exportRoP4Checkpoint();
  assert.equal(before.options, undefined, 'slot save has no option lane: options ride the 0xD record, never SlotEvent/DGame');
  saveRoP4Run(storage, live);
  const stored = peekRoP4Run(storage).envelope.checkpoint;
  assert.equal(stored.options, undefined);
});

test('rop4 option host: boot owns the row, feeds the audio gates, survives save + reload', async () => {
  const fs = await import('node:fs');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const { createRoP4Boot } = await import('../src/game/rop4/boot.js');
  const { ROP4_OPTION_DEFAULTS } = await import('../src/game/rop4/save4.js');
  const ROOT = fileURLToPath(new URL('./', import.meta.url));
  const A4 = path.join(ROOT, '..', 'public', 'assets4');
  const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
  const stubCanvas = () => ({ width: 0, height: 0, getContext: () => null });

  // Fresh device: defaults stand, both gates open.
  const boot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: memStorage() });
  assert.deepEqual(boot.getOptions(), [...ROP4_OPTION_DEFAULTS]);
  assert.equal(boot.optionsVia, 'default');
  assert.deepEqual(boot.audioOptions, { bgm: 1, sfx: 1 });

  // Host write (the Option commit path): row stored AND gates fed.
  const muted = boot.toggleSoundOption('bgm');
  assert.equal(muted[1], 0, 'sound-row toggle writes record byte 1');
  assert.deepEqual(boot.audioOptions, { bgm: 0, sfx: 1 }, 'stored byte feeds the BGM gate in the same call');
  const [gated] = boot.audioHost.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  ]);
  assert.equal(gated.action, 'none');
  assert.equal(gated.reason, 'muted-by-option', 'the feed reaches the descriptor, not just a stored byte');
  assert.throws(() => boot.toggleSoundOption('level'), /bgm.*sfx/);
  boot.setOptions([...ROP4_OPTION_DEFAULTS]);
  assert.deepEqual(boot.audioOptions, { bgm: 1, sfx: 1 });

  // Save the row through the host, reload it into a fresh boot from the
  // same storage bytes (the page-reload shape): the mute is still applied.
  const storage = memStorage();
  boot.toggleSoundOption('bgm');
  boot.toggleSoundOption('sfx');
  assert.equal(boot.saveOptionsProfile(storage), true);
  const reloaded = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage });
  assert.equal(reloaded.optionsVia, 'profile', 'stored row installs at boot (native LoadDataFile -> All_Setting path)');
  assert.deepEqual(reloaded.audioOptions, { bgm: 0, sfx: 0 });
  const [gatedBgm] = reloaded.audioHost.consumeEffects([
    { type: 'bgm', mapId: 163, opcode: 108, operands: [6], bgmId: 6, mode: 'play', via: 'SetPlayBg' },
  ]);
  const [gatedSfx] = reloaded.audioHost.consumeEffects([
    { type: 'sound', mapId: 163, opcode: 109, operands: [0], soundId: 0x652, via: 'PlaySound' },
  ]);
  assert.equal(gatedBgm.reason, 'muted-by-option');
  assert.equal(gatedSfx.reason, 'muted-by-option', 'both lanes survive the reload');

  // Legacy-width rows never install: defaults stand, fail closed.
  const legacy = memStorage();
  legacy.setItem('roomofprey4.profile', JSON.stringify({
    format: 'roomofprey4-profile-v1', version: 1, options: [5, 0, 0, 3, 0], endings: new Array(11).fill(0),
  }));
  const legacyBoot = await createRoP4Boot({ fetchJson, canvas: stubCanvas(), storage: legacy });
  assert.equal(legacyBoot.optionsVia, 'default');
  assert.deepEqual(legacyBoot.audioOptions, { bgm: 1, sfx: 1 });
});
