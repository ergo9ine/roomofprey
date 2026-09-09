/** Progression tests: profile bank, route flag, GameOver kinds, checkpoint (src/game/vm.js + profile.js). */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { GameSession, GameHaltError, CHECKPOINT_VERSION } from '../src/game/vm.js';
import {
  createProfile, getSwitchEnd, setSwitchEndOn, canStartNewCycle,
  exportProfile, importProfile, mergeProfileEndings,
} from '../src/game/profile.js';

const root = new URL('..', import.meta.url);
const mapsJson = JSON.parse(fs.readFileSync(new URL('public/assets/maps.json', root), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(new URL('public/assets/sprites.json', root), 'utf8'));
const manifest = JSON.parse(fs.readFileSync(new URL('public/assets/manifest.json', root), 'utf8'));

function buildImageDims() {
  const byId = {};
  for (const im of manifest.images) byId[im.id] = im;
  const dims = {};
  for (const r of manifest.records) {
    const m = /^mt\/_IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId[first]) dims[parseInt(m[1], 10)] = { w: byId[first].width, h: byId[first].height };
  }
  return dims;
}
const imageDimensions = buildImageDims();
const fresh = (overrides = {}) => new GameSession({ mapsJson, spritesJson, imageDimensions, ...overrides });

function driveToIdle(session, limit = 300000) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return v;
    if (n++ > limit) throw new Error(`drive stall wait=${v.wait} func=${v.funcId} pc=${v.pc} map=${v.mapId}`);
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation') {
      const sp = v.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else if (v.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else session.tick();
  }
}

/** Drive until a typed handoff wait (gameover/minigame/credits) or idle. */
function driveToHandoff(session, limit = 300000) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting' || v.wait === 'gameover' || v.wait === 'minigame' || v.wait === 'credits') return v;
    if (n++ > limit) throw new Error(`handoff stall wait=${v.wait} func=${v.funcId} pc=${v.pc} map=${v.mapId}`);
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else if (v.wait === 'animation') {
      const sp = v.effectSprite;
      if (sp !== null && sp.counter >= sp.frameCount) session.tick();
      else session.didRender();
    } else if (v.wait === 'title') {
      for (let i = 0; i < 24; i++) session.didRender();
      session.tick();
    } else session.tick();
  }
}

function synthMap({ id = 900, conds = ['01'], funcs = ['0e01'], imageId = 0 } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: [] },
  };
}
const synthSession = (map, overrides = {}) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
  ...overrides,
});

// ---------- profile bank ----------

test('ending bank is multi-bit; unlock emits profileSave only when new', () => {
  const profile = createProfile();
  assert.equal(getSwitchEnd(profile, 1), 0);
  assert.equal(setSwitchEndOn(profile, 1), true);
  assert.equal(setSwitchEndOn(profile, 1), false); // already set: silent
  assert.equal(setSwitchEndOn(profile, 16), true);
  assert.deepEqual(profile.endings, [0b10, 0, 0b1]);
  assert.equal(canStartNewCycle(profile), true);
  assert.equal(canStartNewCycle(createProfile()), false);
  assert.throws(() => getSwitchEnd(profile, 24), RangeError);
  assert.throws(() => setSwitchEndOn(profile, -1), RangeError);
});

test('profile import/export/merge validated; older data never relocks', () => {
  const live = createProfile();
  setSwitchEndOn(live, 1);
  setSwitchEndOn(live, 5);
  const exported = exportProfile(live);
  // Pin moved 2026-09-20: move-back-means native ot record (5 option bytes, 3 ending bytes, 1 SMS agreement byte at 0x8f961)
  assert.deepEqual(exported, { version: 1, endings: [0b100010, 0, 0], options: [5, 0, 0, 3, 0], didAgreeSmsCnt: 0 });
  const back = importProfile(JSON.parse(JSON.stringify(exported)));
  assert.equal(getSwitchEnd(back, 5), 1);
  assert.throws(() => importProfile({ version: 999 }), TypeError);
  assert.throws(() => importProfile({ version: 1, endings: [1, 2] }), TypeError);
  assert.throws(() => importProfile({ version: 1, endings: [0, 0, 300] }), RangeError);
  // Older snapshot without bit 5 merges without clearing bit 1.
  const older = createProfile({ endings: [0b10, 0, 0] });
  assert.deepEqual(mergeProfileEndings(live, older), []);
  assert.equal(getSwitchEnd(live, 1), 1);
  assert.equal(getSwitchEnd(live, 5), 1);
  const newer = createProfile({ endings: [0, 0b100, 0] });
  assert.deepEqual(mergeProfileEndings(live, newer), [10]);
  assert.equal(getSwitchEnd(live, 10), 1);
});

test('opcode 54 unlocks profile bits on real data; repeat sets nothing new', () => {
  // Map109 F1 unlocks ending 1 then game-over kind 1 (verified corpus pair).
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.loadMap(109);
  let guard = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.wait === 'gameover' || v.status !== 'waiting') break;
    if (guard++ > 300000) throw new Error('map109 never reached gameover');
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else session.tick();
  }
  assert.equal(session.hasEnding(1), true);
  const saves = session.drainEffects().filter((e) => e.type === 'profileSave');
  assert.equal(saves.length, 1);
  assert.deepEqual(saves[0].endings, [0b10, 0, 0]);
  // Re-running the unlock in a session carrying the profile sets nothing new.
  const before = session.exportProfile();
  const again = fresh({ profile: before });
  again.startNewGame();
  driveToIdle(again);
  again.loadMap(109);
  guard = 0;
  for (;;) {
    const v = again.snapshot();
    if (v.wait === 'gameover' || v.status !== 'waiting') break;
    if (guard++ > 300000) throw new Error('map109 re-entry stalled');
    if (v.wait === 'dialogue') again.advanceDialogue();
    else if (v.wait === 'popup') again.dismissPopup();
    else again.tick();
  }
  assert.deepEqual(again.exportProfile(), before);
  assert.ok(!again.drainEffects().some((e) => e.type === 'profileSave'));
});

// ---------- route flag ----------

test('ordinary fresh game uses route 0 and preserves the profile', () => {
  const session = fresh({ profile: createProfile({ endings: [0b10, 0, 0] }) });
  session.startNewGame();
  assert.equal(session.snapshot().clearCount, 0);
  assert.equal(session.hasEnding(1), true);
  driveToIdle(session);
  session.startNewGame({ route: 1 });
  assert.equal(session.snapshot().clearCount, 1);
  assert.equal(session.hasEnding(1), true);
  assert.throws(() => session.startNewGame({ route: 2 }), RangeError);
});

// ---------- GameOver kinds ----------

test('GameOver kind 0 applies the exact partial reset then enters map 16', () => {
  const map16 = synthMap({ id: 16, conds: ['01'], funcs: ['', '0e01'] });
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '1200'] });
  const s = new GameSession({
    mapsJson: { maps: [map, map16] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  // Seed unrelated + reset-listed state.
  s.game.questBytes = [0xff, 0xff, 0xff, 0xff];
  s.game.eventBytes = new Array(20).fill(0xff);
  s.game.keywordBytes = new Array(12).fill(0xff);
  s.game.itemSlots = [10, 29, 30, 44];
  s.game.npcSwitches = { 17: { 0: 2, 3: 1 }, 4: { 0: 2 } };
  s.game.clearCount = 1;
  s.loadMap(105);
  s.tick();
  assert.deepEqual(s.snapshot().pendingRequest, { type: 'gameover', id: 0 });
  s.resolveGameOver();
  // d6e3840b2: loader7 reserves the retry map; its next outer tick enters it.
  assert.equal(s.snapshot().wait, 'loader');
  s.tick();
  const v = s.snapshot();
  assert.equal(v.mapId, 16); // retry map entered
  // Reset-listed fields cleared...
  assert.equal((v.switches.quest[0] >> 6) & 3, 0); // quest 0
  for (const bit of [70, 80, 97, 112, 128]) {
    assert.equal((v.switches.events[bit >> 3] >>> (bit & 7)) & 1, 0, `event ${bit} cleared`);
  }
  assert.ok(!v.inventory.includes(29) && !v.inventory.includes(43)); // types 29..43 gone
  assert.ok(v.inventory.includes(10) && v.inventory.includes(44)); // unrelated survive
  assert.equal(v.npcSwitches['17']['0'], 0);
  assert.equal(v.npcSwitches['4']['0'], 2); // other maps survive
  for (const bit of [37, 44]) {
    assert.equal((v.switches.keywords[bit >> 2] >>> (6 - 2 * (bit & 3))) & 3, 0, `keyword ${bit} cleared`);
  }
  // Route > 0 extras.
  for (const bit of [22, 25]) assert.equal((v.switches.quest[bit >> 2] >>> (6 - 2 * (bit & 3))) & 3, 0);
  for (const bit of [124, 127]) assert.equal((v.switches.events[bit >> 3] >>> (bit & 7)) & 1, 0);
  assert.equal((v.switches.keywords[69 >> 2] >>> (6 - 2 * (69 & 3))) & 3, 0);
  // Approved ROP1-B279 (S02-04): the second-cycle retry restores 정은영 to
  // row 11, not row 12.
  assert.equal((v.switches.char[11 >> 2] >>> (6 - 2 * (11 & 3))) & 3, 1);
  assert.equal((v.switches.char[12 >> 2] >>> (6 - 2 * (12 & 3))) & 3, 0);
  assert.equal((v.switches.char[21 >> 2] >>> (6 - 2 * (21 & 3))) & 3, 1);
  assert.equal(v.clearCount, 1); // route flag survives the retry
});

test('GameOver kind 1 restarts map 105 with route 1 and a reset run', () => {
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '1201', '0e01'] });
  const s = synthSession(map, { profile: createProfile({ endings: [0b10, 0, 0] }) });
  s.game.itemSlots = [41];
  s.game.clearCount = 0;
  s.loadMap(105);
  driveToHandoff(s); // entry chunk0 -> F1 = 18[1]
  assert.equal(s.snapshot().wait, 'gameover');
  s.resolveGameOver();
  assert.equal(s.wait, 'loader');
  assert.deepEqual(s.pendingLoader, { kind: 6, reason: 'gameover-nextcycle', originMapId: 105, targetMapId: 105, route: 1 });
  assert.equal(s.game.clearCount, 0); assert.deepEqual(s.game.itemSlots, [41]);
  s.tick();
  const v = s.snapshot();
  assert.equal(v.mapId, 105);
  assert.equal(v.clearCount, 1);
  assert.deepEqual(v.inventory, []);
  assert.equal(s.hasEnding(1), true); // profile persists
});

test('GameOver kind 2 raises credits; kind 3 returns to menu without saving', () => {
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '1202', '0e01'] });
  const s = synthSession(map);
  s.loadMap(105);
  driveToHandoff(s);
  assert.equal(s.snapshot().wait, 'gameover');
  s.resolveGameOver();
  // 91c6e2c9 defers the credits request to the loader10 Process boundary.
  assert.equal(s.snapshot().wait, 'loader');
  s.tick();
  assert.equal(s.snapshot().wait, 'credits');
  assert.deepEqual(s.snapshot().pendingRequest, { type: 'credits', gameOverId: 2 });
  s.tick();
  assert.equal(s.snapshot().wait, 'credits'); // ticks never auto-finish credits
  s.returnToMenu();
  assert.equal(s.snapshot().mapId, null);
  assert.equal(s.snapshot().status, 'done');
  const map3 = synthMap({ id: 105, conds: ['01'], funcs: ['', '1203', '0e01'] });
  const t = synthSession(map3);
  t.loadMap(105);
  driveToHandoff(t);
  t.resolveGameOver();
  // d6e3840b2: kind 3 reserves loader5; the next Process installs the menu.
  assert.equal(t.snapshot().wait, 'loader');
  t.tick();
  assert.equal(t.snapshot().mapId, null);
  assert.equal(t.snapshot().status, 'done');
  assert.ok(!t.drainEffects().some((e) => e.type === 'profileSave'));
});

test('resolveGameOver validates state and kind; returnToMenu never aborts events', () => {
  const map = synthMap({ id: 105, conds: ['01'], funcs: ['', '0e03'] });
  const s = synthSession(map);
  s.loadMap(105);
  assert.throws(() => s.resolveGameOver(), /not waiting for game over/);
  assert.throws(() => s.returnToMenu(), /busy/);
  driveToIdle(s);
  s.returnToMenu(); // clean idle is allowed
  assert.equal(s.snapshot().mapId, null);
  const bad = synthMap({ id: 105, conds: ['01'], funcs: ['', '1209', '0e01'] });
  const t = synthSession(bad);
  t.loadMap(105);
  driveToHandoff(t);
  assert.equal(t.snapshot().wait, 'gameover');
  assert.throws(() => t.resolveGameOver(), GameHaltError); // kind 9 outside 0..3
});

// ---------- room checkpoint ----------

test('checkpoint exports stable idle rooms and resumes through map entry', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.inspect(2);
  // Busy rooms refuse export.
  assert.throws(() => session.exportCheckpoint(), /not idle/);
  const end = driveToIdle(session);
  assert.equal(end.status, 'done');
  assert.throws(() => session.exportCheckpoint({ timerRemainingMs: -5 }), RangeError);
  const cp = session.exportCheckpoint({ timerRemainingMs: 60000 });
  assert.equal(cp.version, CHECKPOINT_VERSION);
  assert.equal(cp.mapId, 0);
  assert.equal(cp.route, 0);
  assert.equal(cp.timerRemainingMs, 60000);
  assert.ok(!('profile' in cp), 'profile excluded from run checkpoint');
  // Mutate live state, then restore: entry re-runs from checkpoint banks.
  session.inspect(13);
  const restored = GameSession.importCheckpoint(JSON.parse(JSON.stringify(cp)), { mapsJson, spritesJson, imageDimensions });
  assert.equal(restored.snapshot().mapId, 0);
  assert.deepEqual(restored.snapshot().switches.events, end.switches.events);
  assert.deepEqual(restored.snapshot().inventory, end.inventory);
  assert.equal(restored.hasEnding(1), false); // profile independent and excluded
});

test('checkpoint import validates strictly; older checkpoints keep profile bits', () => {
  const session = fresh({ profile: createProfile({ endings: [0b10, 0, 0] }) });
  session.startNewGame();
  driveToIdle(session);
  const cp = session.exportCheckpoint();
  const bad = JSON.parse(JSON.stringify(cp));
  bad.route = 7;
  assert.throws(() => GameSession.importCheckpoint(bad, { mapsJson, spritesJson, imageDimensions }), RangeError);
  const bad2 = JSON.parse(JSON.stringify(cp));
  bad2.inventory = new Array(16).fill(1);
  assert.throws(() => GameSession.importCheckpoint(bad2, { mapsJson, spritesJson, imageDimensions }), RangeError);
  const bad3 = JSON.parse(JSON.stringify(cp));
  bad3.mapId = 4242;
  assert.throws(() => GameSession.importCheckpoint(bad3, { mapsJson, spritesJson, imageDimensions }), GameHaltError);
  assert.throws(() => GameSession.importCheckpoint({ version: 999 }, {}), TypeError);
  // A restored checkpoint carries no profile: the host's own profile keeps
  // its bits regardless of what the older checkpoint contains.
  const older = JSON.parse(JSON.stringify(cp));
  const restored = GameSession.importCheckpoint(older, { mapsJson, spritesJson, imageDimensions });
  assert.equal(restored.hasEnding(1), false); // checkpoint carries no profile...
  const hostProfile = createProfile({ endings: [0b10, 0, 0] });
  assert.deepEqual(mergeProfileEndings(hostProfile, { endings: [0, 0, 0] }), []);
  assert.equal(getSwitchEnd(hostProfile, 1), 1); // ...so the host profile keeps bit 1
});

// ---------- cursor position ----------

test('setCursorPos keeps pointer and VM cursor in one state', () => {
  const session = fresh();
  session.startNewGame();
  driveToIdle(session);
  session.setCursorPos(176, 152);
  assert.deepEqual([session.snapshot().cursor.x, session.snapshot().cursor.y], [176, 152]);
  assert.throws(() => session.setCursorPos(1.5, 2), TypeError);
});
