/** [p2-F1] JOB P2-F1 host fidelity proofs — pack-2 lifecycle / idle keypad /
 *  restart reset / quick-row cells / situ zone / world quicksave modal / notify
 *  toasts / keypad convention.
 *
 * Two proof layers, no browser and no image ever opened:
 *  (1) STATE proofs — run the REAL pure/adapter code this job touched or now
 *      calls: the audio adapter suspend/resume pair, GameData_initForRestart
 *      (saves.js) + a full host loadRun({full:false}) through createRoP2SavesAdapter,
 *      Cursor_moveAndCheck (cursorStepRoP2) direction codes, the two-phase
 *      saveFlow (secondary.js), the _isSituOn gate (getEachMapSitu) and the
 *      situ-gated idle '*' zone (hitTestRoP2IdleBottom).
 *  (2) SOURCE-HOST wiring proofs — parse the freshly-edited src/app.js /
 *      src/ui/rop2/host/saves.js so the fix is proven to be WIRED AT THE SOURCE
 *      (fails closed on a shape change): the pack-2 lifecycle owner, the pump
 *      freeze, the idle keydown branch + tap cell dispatch, the quicksave modal
 *      gate placement + deferred write, and the inspect-gated toasts.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse } from 'acorn';

import {
  createRoP2AudioAdapter, createRoP2SavesAdapter,
  createRoP2GameOverAdapter, createRoP2CreditsAdapter,
} from '../src/ui/rop2/host/index.js';
import { initForRestart, applyLoad, encodeRunSave } from '../src/game/rop2/saves.js';
import { cursorStepRoP2, rop2MapViewRect, cursorInitRoP2, ROP2_DIR, ROP2_EDGE_NONE } from '../src/game/rop2/cursor2.js';
import { getEachMapSitu, setEachMapSitu } from '../src/game/rop2/state2.js';
import { saveFlowSelect, saveFlowTick, saveFlowGate } from '../src/ui/rop2/secondary.js';
import { hitTestRoP2IdleBottom, ROP2_HUD_DESCRIPTOR } from '../src/render/native-hud.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';

const ROOT = new URL('../', import.meta.url);
const appSrc = fs.readFileSync(new URL('src/app.js', ROOT), 'utf8');
const hostSavesSrc = fs.readFileSync(new URL('src/ui/rop2/host/saves.js', ROOT), 'utf8');

function sliceFunctionBody(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of ast.body) walk(item);
  if (!found) return null;
  return src.slice(found.start, found.end);
}

/* ------------------------------------------------ audio suspend/resume ----- */

test('p2c-no-background-hide: adapter suspend stops+retains BGM, resume replays it', () => {
  const players = [];
  const published = {};
  const adapter = createRoP2AudioAdapter({
    publish: (k, v) => { published[k] = v; },
    createPlayer: (src) => {
      const p = {
        src, loop: false, plays: 0, pauseCount: 0,
        play() { this.plays += 1; }, pause() { this.pauseCount += 1; },
      };
      players.push(p);
      return p;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'map', music: 3 });
  const bgm = players[0];
  assert.equal(bgm.plays, 1, 'a looping BGM player was created+played');
  assert.equal(adapter.status().suspended, false);

  assert.equal(adapter.suspend(), true);
  assert.equal(bgm.pauseCount >= 1, true, 'HideNotify SM_StopSound leg paused the BGM');
  assert.equal(adapter.status().bgmId, 3, 'the BGM id is RETAINED for replay (SM_PlayBg reads the current index)');
  assert.equal(adapter.status().suspended, true);
  assert.equal(published.rop2AudioSuspended, '1');

  assert.equal(adapter.resume({ owner: 'GameFrame' }), true);
  assert.equal(players.length, 2, 'ShowNotify SM_PlayBg(1) fresh-plays the retained id (MC_mdaPlay @0x7a60c)');
  assert.equal(players[1].plays, 1, 'the replay starts from offset 0 on a new element, never mid-track');
  assert.equal(bgm.plays, 1, 'the stopped element is never replayed');
  assert.equal(adapter.status().suspended, false);
  assert.equal(published.rop2AudioSuspended, '0');

  // Idempotent: double suspend/resume are no-ops on the already-set state.
  assert.equal(adapter.resume(), false, 'resume when not suspended is inert');
  adapter.suspend();
  assert.equal(adapter.suspend(), false, 'suspend when already suspended is inert');
  adapter.unmount();
});

/* ------------------------------------------------- idle keypad dir codes --- */

test('p2c-idle-keypad-inert: browser DOWN/UP resolve to native Cursor_moveAndCheck codes', () => {
  // cursor2.js is the Cursor_moveAndCheck @0x31c94 model: ROP2_DIR codes are the
  // native phone codes 0=UP,1=DOWN,2=LEFT,3=RIGHT (browser digits are inverted to
  // the PC numpad at the KEYBOARD boundary, then map to these native codes).
  assert.deepEqual({ UP: ROP2_DIR.UP, DOWN: ROP2_DIR.DOWN, LEFT: ROP2_DIR.LEFT, RIGHT: ROP2_DIR.RIGHT },
    { UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 });
  const view = rop2MapViewRect(240, 400); // small map: showW=240 scrollX 0
  const base = cursorInitRoP2(view, -1);
  const world = { doors: [], objects: [], zones: [], edgeMap: [] };
  const down = cursorStepRoP2(ROP2_DIR.DOWN, base, { x: 0, y: 0 }, view, world);
  const up = cursorStepRoP2(ROP2_DIR.UP, base, { x: 0, y: 0 }, view, world);
  const right = cursorStepRoP2(ROP2_DIR.RIGHT, base, { x: 0, y: 0 }, view, world);
  const left = cursorStepRoP2(ROP2_DIR.LEFT, base, { x: 0, y: 0 }, view, world);
  assert.ok(down.cursor.y > base.y, 'browser DOWN (2) -> ROP2_DIR.DOWN increases world y');
  assert.ok(up.cursor.y < base.y, 'browser UP (8) -> ROP2_DIR.UP decreases world y');
  assert.ok(right.cursor.x > base.x, 'RIGHT (6) increases world x');
  assert.ok(left.cursor.x < base.x, 'LEFT (4) decreases world x');
  assert.equal(down.cursor.lastDir, ROP2_DIR.DOWN, 'lastDir records the native code, never a raw browser digit');
}
);

/* ------------------------------------------------- initForRestart (reset) -- */

function staleRunGame() {
  return {
    clearCount: 0, compPercent: 5, heroChar: 2, teamIdx: 0,
    mapId: 37, collSwitch: 1,
    eventBytes: [9, 9, 9], charBytes: [3], keywordBytes: [7], profileSwitchBytes: [4],
    selectBytes: [8], situBytes: [8], eachMapSituBytes: [1, 1, 1, 1, 1, 1, 1], passCharBytes: [2],
    npcBytes: [5, 5], doorBytes: [6], doorSwitchBytes: [3], npcSwitches: { '1:0': 1 },
    keywordAccessStatus: [1, 1, 1, 1],
    itemSlots: [7, -126, -125, -124], // s8 of 130/131/132 kept across restart
    timer2: { limitMs: 99999, elapsedMs: 1000, paused: false, loaded: true, tickAlarmMinutes: 3, tickAlarmEventId: 4 },
    timer: { minutes: 5, running: true }, timerRemainingMs: 99999, timerTickTime: 3, timerTickEvtNum: 4,
  };
}

test('p2c-restart-no-reset: initForRestart zeroes the run banks + switch + timer, keeps bag/map/coll', () => {
  const g = staleRunGame();
  initForRestart(g);
  // Zeroed banks (GameData_initForRestart @0x42098 cmp loops + setSelectSituAllOff @0x40768).
  assert.deepEqual(g.eventBytes, [], 'event bank cleared');
  assert.deepEqual(g.npcBytes, [], 'npc bank cleared');
  assert.deepEqual(g.doorBytes, [], 'door bank cleared');
  assert.deepEqual(g.selectBytes, [], 'select bank cleared');
  assert.deepEqual(g.situBytes, [], 'situ bank cleared');
  assert.deepEqual(g.eachMapSituBytes, [0, 0, 0, 0, 0, 0, 0], 'per-map situ mirror cleared');
  assert.deepEqual(g.doorSwitchBytes, [], 'derived door container cleared');
  assert.equal(g.keywordAccessStatus[0], 0, 'keyword access reset @0x42234');
  assert.deepEqual(g.keywordAccessStatus, [0, 0, 0, 2]);
  // Chapter timer cleared (GameFrame_TimerInit @0x431fc), tick alarms disarmed (@0x42214).
  assert.equal(g.timer2.limitMs, 0);
  assert.equal(g.timer2.tickAlarmMinutes, -1);
  assert.equal(g.timerTickTime, -1);
  // NOT clobbered: bag (Item_removeAllExceptCollItem runs next), map, _switchColl.
  assert.deepEqual(g.itemSlots, [7, -126, -125, -124], 'live bag preserved for the coll-item filter');
  assert.equal(g.mapId, 37, 'mapId is the map-handoff’s, untouched here');
  assert.equal(g.collSwitch, 1, '_switchColl is not a run bank; kept');
  // The prologue @0x420d4-0x420ec strb #0 into _iCurPlayerIdx @0x97fa4 (hero)
  // and _iCurTeamIdx @0x97fa5 (team): a restarted run starts as char 0.
  assert.equal(g.heroChar, 0, 'hero reset by initForRestart (@0x420e4 strb r4,[_iCurPlayerIdx])');
  assert.equal(g.teamIdx, 0, 'team reset by initForRestart (@0x420ec strb r4,[_iCurTeamIdx])');
  // Object identity preserved (the session holds this.game).
  const same = g;
  assert.equal(initForRestart(g), same);
});

/* --------------------------------------------------- host loadRun restart --- */

function fakeStorage() {
  const map = new Map();
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('p2c-restart-no-reset: host loadRun({full:false}) resets banks THEN applies the six carry-overs', () => {
  const storage = fakeStorage();
  let game = staleRunGame();
  const ctx = {
    storage,
    storageKeys: { savePrefix: 'roomofprey2.save.' },
    publish: () => {},
    session: {
      saveGameState: () => game,
      saveItemState: () => ({ itemSlots: game.itemSlots ?? [], collSwitch: game.collSwitch ?? 0 }),
    },
  };
  const adapter = createRoP2SavesAdapter(ctx);
  adapter.mount();
  // Persist a checkpoint whose carry-overs DIFFER from the live (stale) values.
  game.clearCount = 0; game.compPercent = 12;
  game.keywordBytes = [1, 2, 3]; game.profileSwitchBytes = [9];
  game.listUpCharBytes = [1]; game.showHero = 5;
  adapter.saveRun();

  // Now abandon a NEW run state (the quit-to-menu stale scenario): dirty banks +
  // divergent carry-over scalars on the LIVE game.
  game = staleRunGame();
  game.mapId = 3; game.clearCount = 9; game.compPercent = 99; game.showHero = 0;
  game.itemSlots = [7, -126, -125, -124];
  ctx.session.saveGameState = () => game;

  const restarted = adapter.loadRun({ full: false });
  assert.ok(restarted, 'restart load decoded');
  // Banks were RESET before the overlay (would be [9,9,9] etc. otherwise).
  assert.deepEqual(game.eventBytes, [], 'stale event bank cleared');
  assert.deepEqual(game.npcBytes, [], 'stale npc bank cleared');
  // The SIX carry-overs restored from the RECORD (not the stale live 9/99/0).
  assert.equal(game.clearCount, 0, 'clearCount carry-over from the saved record');
  assert.equal(game.compPercent, 12, 'compPercent carry-over (was stale 99)');
  assert.deepEqual(game.showHero, 5, 'showHero carry-over (was stale 0)');
  // The record lane is fixed 42B (saves.js 'keywordBytes' @0x011 width 42): the
  // restart overlay restores the lane, padded — first bytes from the RECORD, not
  // the stale live [7].
  assert.equal(game.keywordBytes.length, 42, 'keyword lane restored at native width 42');
  assert.deepEqual(game.keywordBytes.slice(0, 3), [1, 2, 3], 'keyword carry-over from the saved record');
  // mapId NOT restored by restart (stale live 3 kept), coll kept.
  assert.equal(game.mapId, 3, 'restart restores no map (@0x42798)');
  assert.equal(game.collSwitch, 1);
});

test('p2c-restart-no-reset: Continue (full:true) must NOT reset — it restores the map', () => {
  const storage = fakeStorage();
  let game = staleRunGame();
  const ctx = { storage, storageKeys: { savePrefix: 'roomofprey2.save.' }, publish: () => {}, session: { saveGameState: () => game, saveItemState: () => ({ itemSlots: game.itemSlots ?? [], collSwitch: game.collSwitch ?? 0 }) } };
  const adapter = createRoP2SavesAdapter(ctx);
  adapter.mount();
  game.mapId = 61; game.clearCount = 1;
  adapter.saveRun();
  game = { ...staleRunGame(), mapId: 0 }; // a fresh-ish live state, different map
  ctx.session.saveGameState = () => game;
  adapter.loadRun({ full: true });
  // full:true restores the map (@0x423a4 strh -> _mapToLoad); a reset would leave it stale.
  assert.equal(game.mapId, 61, 'Continue restores the map (full path; initForRestart must NOT run)');
  assert.notDeepEqual(game.eventBytes, [], 'Continue does not zero the event bank (it restores it)');
});

/* ------------------------------------------------- two-phase save flow ------ */

test('p2c-world-quicksave-no-modal: saveFlow stands 저장중 with no write, writes at saving->done, gates input', () => {
  const open = saveFlowSelect(0, false); // idle -> pending
  assert.ok(open.popup && open.popup.id === 14, '저장중 (T_SYS[14]) popup on open, nothing written');
  const f1 = saveFlowTick(open.step, false); // pending -> saving (still no write)
  assert.equal(f1.effect, null, 'frame 1 writes nothing');
  assert.equal(f1.popup, null, '저장중 stands');
  const f2 = saveFlowTick(f1.step, false); // saving -> done + write + 완료
  assert.equal(f2.effect, 'save', 'the write happens at frame 2 (GameData_SaveGame)');
  assert.ok(f2.popup && f2.popup.id === 15, '저장완료 (T_SYS[15]) popup, dismiss');
  // Modal input gate: pending/saving swallow with no ack; done swallows AND acks.
  assert.deepEqual(saveFlowGate(open.step), { swallow: true, ack: false });
  assert.deepEqual(saveFlowGate(f1.step), { swallow: true, ack: false });
  assert.deepEqual(saveFlowGate(f2.step), { swallow: true, ack: true });
  assert.equal(saveFlowGate(0).swallow, false, 'idle passes');
});

/* --------------------------------------------------- situ gate + zone ------- */

test('p2c-situ-zone-never-armed: the idle "*" zone arms only on the _isSituOn (getEachMapSitu) bit', () => {
  const state = { eachMapSituBytes: [] };
  const zone = ROP2_HUD_DESCRIPTOR.idleZones.find((z) => z.action === 'situ-event');
  assert.ok(zone && zone.situGated === true, 'the "*" idle zone is situ-gated');
  const zx = zone.x0 + 2, zy = zone.y0 + 2;
  // mapIndex 4 situ OFF -> zone skipped (falls through, null).
  setEachMapSitu(state, 4, 0);
  assert.equal(getEachMapSitu(state, 4), 0);
  assert.equal(hitTestRoP2IdleBottom(zx, zy, ROP2_HUD_DESCRIPTOR, { situOn: false }), null,
    'default situOn=false leaves the zone inert (the old port bug)');
  // mapIndex 4 situ ON -> armed, dispatches key '*'.
  setEachMapSitu(state, 4, 1);
  assert.equal(getEachMapSitu(state, 4), 1, 'per-map situ mirror is the _isSituOn gate');
  const hit = hitTestRoP2IdleBottom(zx, zy, ROP2_HUD_DESCRIPTOR, { situOn: true });
  assert.ok(hit && hit.action === 'situ-event' && hit.key === '*');
});

test('p2c-quickrow-cells-consume-noop: quick cells carry their native key+action labels', () => {
  const byKey = Object.fromEntries(ROP2_HUD_DESCRIPTOR.idleZones.map((z) => [z.key, z.action]));
  assert.equal(byKey['1'], 'cursor-reset', "cell '1' -> initUseChar+changeCursor");
  assert.equal(byKey['3'], 'item-menu', "cell '3' -> QuickMenu surface");
  assert.equal(byKey['0'], 'quicksave', "cell '0' -> world quicksave");
  assert.equal(byKey['*'], 'situ-event', "cell '*' -> situ event");
});

/* ------------------------------------------------ source-host wiring -------- */

test('p2c-no-background-hide: startRoP2 owns a lifecycle listener + a pump freeze (source)', () => {
  const body = sliceFunctionBody(appSrc, 'startRoP2');
  assert.ok(body, 'startRoP2 parseable');
  // The lifecycle owner registers via an event array + a loop (so blur/focus and
  // visibilitychange/pagehide/pageshow all route to the same token-gated pair).
  assert.match(body, /\['visibilitychange', rop2VisibilityRoute\]/, 'visibilitychange owner');
  assert.match(body, /\['pagehide', rop2OnAppHide\]/, 'pagehide owner');
  assert.match(body, /\['pageshow', rop2OnAppShow\]/, 'pageshow owner');
  // v6 focus loss: method 244 @0x3dacc returns without a guest callback.
  // User browser-adaptive policy (2026-10-12): visible blur does not pause.
  assert.match(body, /window\.addEventListener\('blur', \(\) => \{\s*if \(shouldSkipVisibleBlurForFocusLoss\(\)\) return;\s*rop2OnAppHide\(\);/, 'visible-blur guard; genuine hide still owns pause');
  assert.match(body, /window\.addEventListener\('focus', rop2OnAppShow\)/, 'focus owner');
  assert.match(body, /document\.addEventListener\(evt, fn\)/, 'the visibility/pagehide loop');
  assert.match(body, /rop2Host\.audio\.suspend\(\)/, 'hide stops the BGM');
  assert.match(body, /rop2Host\.audio\.resume\(\)/, 'show replays the BGM');
  assert.match(body, /let rop2AppHidden = false/, 'pump freeze flag');
});

test('p2c-no-background-hide: rop2Pump freezes game slice + paint while hidden (source)', () => {
  const body = sliceFunctionBody(appSrc, 'rop2Pump');
  assert.ok(body);
  assert.match(body, /if \(rop2AppHidden\) \{/, 'hidden guard first');
  assert.ok(body.indexOf('requestAnimationFrame(rop2Pump)') >= 0);
  // The freeze returns BEFORE the one-shot owner runs rop2GameSlice, so the
  // TimerPause/PlaytimePause(1) model holds.
  assert.ok(body.indexOf('rop2AppHidden') < body.indexOf('rop2FrameOwnerOnce('),
    'freeze check precedes the game slice (timer/playtime frozen while hidden)');
});

test('p2c-idle-keypad-inert + situ: idle keydown branch and tap cells dispatch the native verbs (source)', () => {
  const body = sliceFunctionBody(appSrc, 'startRoP2');
  assert.match(body, /rop2IdleCursorStep\(ROP2_DIR\.UP\)/);
  assert.match(body, /rop2IdleCursorStep\(ROP2_DIR\.DOWN\)/);
  assert.match(body, /rop2IdleCursorStep\(ROP2_DIR\.LEFT\)/);
  assert.match(body, /rop2IdleCursorStep\(ROP2_DIR\.RIGHT\)/);
  assert.match(body, /rop2IdlePressOk\(\)/, "OK routes to Cursor_pressOkKey");
  assert.match(body, /rop2IdleCursorReset\(\)/, "'1' routes to Cursor_changeCursor(0)");
  assert.match(body, /rop2IdleSituEvent\(\)/, "'*' routes to checkAndDoEvent(-1,11)");
  assert.match(body, /rop2WorldInputOpenAtIdle\(\)/, 'idle routing honours the banner/camera gate');
  assert.match(body, /hitTestRoP2IdleBottom\(lx, ly, rop2Hud, \{ situOn: rop2SituOn\(\) \}\)/,
    'the idle tap hit test now passes the situ gate (was never armed)');
});

test('p2c-world-quicksave-no-modal: write deferred to the pump frame, both input paths gated (source)', () => {
  const quick = sliceFunctionBody(appSrc, 'rop2WorldQuikSave');
  assert.match(quick, /saveFlowSelect\(rop2WorldSaveStep, false\)/);
  assert.doesNotMatch(quick, /saves\.saveRun\(\)/, 'the open step must NOT write (no instant saveRun)');
  const advance = sliceFunctionBody(appSrc, 'rop2WorldSaveAdvance');
  assert.match(advance, /saveFlowTick\(rop2WorldSaveStep, false\)/);
  assert.match(advance, /out\.effect === 'save'[\s\S]*saves\.saveRun\(\)/, 'the write happens only at the saving->done frame');
  assert.match(appSrc, /rop2WorldSaveAdvance\(\); \/\/ \[p2-F1\]/, 'the pump drives the ProcessSave frame step');
  // The modal gate sits in BOTH the game keydown listener and the tap router.
  const tap = sliceFunctionBody(appSrc, 'routeRoP2LogicalTap');
  const key = sliceFunctionBody(appSrc, 'startRoP2');
  // S22-11: QuikSave_OnMsgOpen installs ElementPointXY, so touches are stored
  // into rop2KeyLatch and evaluated after ProcessSave (rop2SaveTouchFrameHead).
  assert.match(tap, /rop2SetTouchPoint\(rop2KeyLatch, lx, ly\)/, 'touches latched for the modal frame');
  assert.ok((key.match(/rop2WorldSaveModalInput\(\)/g) || []).length >= 1, 'keys swallowed by the modal');
});

test('p2c-restart-no-reset: host loadRun resets banks first on restart, not on continue (source)', () => {
  assert.match(hostSavesSrc, /if \(!full\) initForRestart\(game\);/, 'reset before applyLoad, restart only');
  assert.match(hostSavesSrc, /import \{[\s\S]*initForRestart[\s\S]*\} from '\.\.\/\.\.\/\.\.\/game\/rop2\/saves\.js'/);
});

test('p2c-notify-toasts: pack-2 gameplay toasts route through the inspect-gated rop2Status (source)', () => {
  assert.doesNotMatch(appSrc, /notify\('검은방 2 —/, 'no raw gameplay toast with notify(');
  assert.doesNotMatch(appSrc, /notify\(`검은방 2 —/, 'no raw gameplay toast with notify(`');
  assert.match(appSrc, /const rop2Status = \(message\) => \{ if \(INSPECT\) notify\(message\); \}/,
    'rop2Status gates to ?inspect=1');
  assert.match(appSrc, /rop2Status\(['`]검은방 2 —/, 'gameplay toasts converted to rop2Status');
  // The pre-game loading line is a boot progress surface, not a transition toast — kept.
  assert.match(appSrc, /notify\('검은방 2 자료를/, 'boot loading line stays a normal status');
});

test('P2-TC-01: two result-cue handles dispatch two SFX plays (no same-effect suppression in the dispatch)', () => {
  const players = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const p = { src, plays: 0, play() { this.plays += 1; } };
      players.push(p);
      return p;
    },
  });
  adapter.mount();
  // MiniGame_SetPop @0x65bbc → SM_PlayEff(0,0) @0x7156c → PlayEffSound @0x714f8
  // → MC_mdaPlay @0x7a60c → clipPlaySoundEx @0x7dca0: the native dispatch
  // plays every request, so back-to-back result cues must both sound.
  const first = adapter.handle({ type: 'minigame', phase: 'pop' });
  const second = adapter.handle({ type: 'minigame', phase: 'pop' });
  assert.deepEqual(first, [{ play: 'sfx', id: 0 }]);
  assert.deepEqual(second, [{ play: 'sfx', id: 0 }]);
  assert.equal(players.length, 2, 'each cue request mints its own player');
  assert.deepEqual(players.map((p) => p.plays), [1, 1]);
});

test('P2-TC-01: rop2MiniStep drains a counted result-cue backlog — one host request per changed SetPop(1|2) (source)', () => {
  const body = sliceFunctionBody(appSrc, 'rop2MiniStep');
  assert.ok(body, 'rop2MiniStep parseable');
  assert.match(body, /s\.sfxCount/, 'the step reads the reducer-owned cue count');
  assert.match(body, /sfxCount = 0/, 'the host consumes the backlog (drainable, not latched)');
  assert.match(body, /for \(let i = 0; i < \w+; i \+= 1\)/,
    'a counted loop issues one minigame/pop request per banked event');
  assert.match(body, /phase: 'pop'/, 'each iteration dispatches the result cue');
  assert.ok(!body.includes('sfxSent'), 'the mount boolean latch is gone (it collapsed the double cue)');
});

test('P2-TC-02: show charges the hidden gap to the TIMED minigame feed; the pump freeze and room clock stand (source)', () => {
  const hide = sliceFunctionBody(appSrc, 'rop2OnAppHide');
  const frame = sliceFunctionBody(appSrc, 'rop2FrameOwnerOnce');
  assert.ok(hide && frame, 'the token-gated hide/frame pair parse');
  // Native HideNotify @0x43158 stops sound + GameFrame TimerPause(1) /
  // PlaytimePause(1) but never calls MiniGame_TimerPause @0x64ccc (its xrefs
  // are TimerSet, SetPop, the intro-dismiss resume): the slot-4 ctx block
  // (+0x40/+0x48/+0x50/+0x58) accrues through the hidden interval while the
  // GameFrame fields (+0x14/+0x18/+0x20/+0x28) freeze.
  assert.match(hide, /rop2MiniHiddenAt/, 'hide records the hide timestamp');
  assert.match(frame, /rop2MiniHiddenAt/, 'resumed frame reads the hide timestamp');
  assert.match(frame, /rop2Mini\.clockMs \+=/, 'resumed frame charges the hidden gap to the minigame feed');
  assert.match(frame, /state\.timer/, 'the charge applies to a timed mount');
  assert.ok(!frame.includes('minigameAdvanceClock'),
    'the room clock is NOT charged (the GameFrame TimerPause(1) leg stands)');
  const pump = sliceFunctionBody(appSrc, 'rop2Pump');
  assert.match(pump, /if \(rop2AppHidden\) \{/, 'the hidden pump freeze still stands');
});

test('ORIGINAL-BUG P2-S02-03: EventMgr hide/show no-ops leave event clocks running across background hide', () => {
  // EventMgr_HideNotify @0x39958 and ShowNotify @0x3995c are empty bx lr;
  // EventMgr_OnMsgEvent @0x39b9c installs them as the active owner callbacks.
  // STimer (drawSTimer @0x3d484) and GameFrame_PlaytimePause @0x42f98 are never paused by EventMgr.
  const hide = sliceFunctionBody(appSrc, 'rop2OnAppHide');
  const frame = sliceFunctionBody(appSrc, 'rop2FrameOwnerOnce');
  assert.ok(hide && frame);
  assert.match(hide, /rop2EventHiddenAt = Date\.now\(\);/, 'hide records event hidden timestamp');
  assert.match(frame, /ORIGINAL-BUG P2-S02-03/, 'resumed frame carries original bug marker comment');
  assert.match(frame, /rop2\.session\.advanceSelectClock\(whole,\s*\{\s*commit:\s*false\s*\}\);/, 'resumed frame advances select clock by hidden gap without committing on show');
  assert.match(frame, /rop2VmFn\('accruePlayTime'\)\.call\(rop2\.session, whole\);/, 'resumed frame accrues playtime by hidden gap');
  assert.match(frame, /rop2VmFn\('accrueChapterTime'\)\.call\(rop2\.session, whole\);/, 'resumed frame accrues unpaused chapter timer by hidden gap');
});

test('ORIGINAL-BUG P2-S02-R2-V01: the op48 map-title banner is an ACTIVE EventMgr owner — a hide gap still charges chapter + playtime', async () => {
  // EventMgr_OnMsgEvent @0x39b9c installs MainFrame_GameHideNotifySM @0x5c01c
  // / GameShowNotifySM @0x5bfe8 while an event owns the frame; those are
  // sound-only, so an op48 banner (EventMgr_onFunctions case 0x30 @0x3ec18 ->
  // vm-rop2 wait 'title') keeps the inherited GameFrame clocks running:
  // GameFrame_getCurRemainTime @0x43058 subtracts wall time and
  // GameFrame_PlaytimePause @0x42f98 only folds on an explicit pause call.
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = 'title'; // vm-rop2 op48 arm (@0x3ec18 writes [em+0x370] := 0)
  session.game.titleBannerStep = 0;
  session.game.playTimeMs = 12350;
  session.game.timer2 = {
    limitMs: 1200000, elapsedMs: 12350, paused: false, loaded: true,
    tickAlarmMinutes: 8, tickAlarmEventId: 17,
  };
  let clock = 500000;
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2AppHidden: false,
    rop2HostBoundary: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: null,
    rop2Host: { audio: { suspend: () => {}, resume: () => {} } },
    canvas: { dataset: {} },
    rop2Mini: null,
    rop2GameStarted: true,
    rop2Menu: { isOpen: () => false },
    rop2Qm: { open: false },
    rop2WorldSaveStep: 0,
    rop2OptOverlay: null,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    getRoP2FrameSliceMs: () => 50,
    rop2GameSlice: () => true,
    rop2AccrueInheritedMenuPlaytime: () => {},
    rop2MenuInheritsPlaytime: () => false,
    rop2ResumeInputFrameDone: () => {},
    rop2: { session },
    rop2VmFn: (name) => {
      const fn = session?.[name];
      if (typeof fn !== 'function') throw new Error(`rop2 world input MISSING: ${name}`);
      return fn;
    },
    Date: { now: () => clock },
    setRoP2FrameSliceMs: () => 50,
    Math,
    Number,
  };
  const hideSrc = sliceFunctionBody(appSrc, 'rop2OnAppHide');
  const showSrc = sliceFunctionBody(appSrc, 'rop2OnAppShow');
  const frameSrc = sliceFunctionBody(appSrc, 'rop2FrameOwnerOnce');
  const handlers = new Function('scope', `with (scope) {\n${hideSrc}\n${showSrc}\n${frameSrc}\nreturn { hide: rop2OnAppHide, show: rop2OnAppShow, frame: rop2FrameOwnerOnce };\n}`)(scope);
  const before = session.snapshot();
  assert.equal(before.wait, 'title', 'the op48 banner owns the frame');
  handlers.hide();
  clock += 60000;
  handlers.show();
  await handlers.frame(clock);
  assert.equal(session.game.timer2.elapsedMs, 72350, 'chapter clock: the whole hidden interval is charged');
  assert.equal(session.game.playTimeMs, 72350, 'playtime: the whole hidden interval is charged');
  assert.equal(session.game.timer2.paused, false, 'no TimerPause owner exists on the banner');
  assert.deepEqual([session.game.timer2.tickAlarmMinutes, session.game.timer2.tickAlarmEventId], [8, 17],
    'the inherited alarm bytes are untouched by the hide');
  assert.ok(!/snap\.wait !== 'title'/.test(frameSrc), 'the banner wait is not excluded from the gap charge');
});

test('S02-03 runtime lifecycle: hidden select accrues gap without commit on show, allows pre-render row move, evaluates expiry on first render', () => {
  // EventMgr_HideNotify @0x39958 and ShowNotify @0x3995c are empty bx lr.
  // Active EventMgr clocks stay anchored to wall time.
  // On show, opcode 65 select must remain phase 0 / bit0=0 with row moves allowed;
  // first drawSelect reads phase 0 (open) and commits bit0 with the updated row.
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = 'select';
  session.select = {
    bodyTextId: 0,
    options: [{ labelText: 'Option 1' }, { labelText: 'Option 2' }],
    selected: 0,
    id: 'select:test:s02-03',
    opcode: 65,
    timerTotalSec: 15,
    timerLimitMs: 15000,
    timerElapsedMs: 0,
    timerPaused: false,
    displaySeconds: 15,
    closePhase: 0,
    timeoutFrame: false,
    selectIds: [40, 41],
    confirmed: false,
    confirmedIndex: null,
  };

  // 15,000 ms hide/show
  session.advanceSelectClock(15000, { commit: false });

  // On show: must remain phase 0, unconfirmed
  assert.equal(session.select.closePhase, 0, 'phase remains 0 after show');
  assert.equal(session.select.confirmedIndex, null, 'unconfirmed on show');

  // Pre-render row change must be accepted
  const moveResult = session.moveSelectCursor(1);
  assert.equal(moveResult.moved, true, 'pre-render row move accepted');
  assert.equal(session.select.selected, 1, 'selected row moved to 1');

  // First resumed tick: paints open expiry frame (paintPhase 0) and commits timeout for row 1
  session.tick(50);
  assert.equal(session.select.confirmedIndex, 1, 'first render commits updated row 1');
  assert.equal(session.select.timeoutFrame, true, 'first render marks timeoutFrame');
  const snap = session.snapshot();
  assert.equal(snap.select.paintPhase, 0, 'first render paints phase 0 (open)');

  // Second resumed tick: close fade begins at phase 1/2
  session.tick(50);
  assert.equal(session.select.timeoutFrame, false, 'subsequent ticks clear timeoutFrame');
  assert.ok(session.select.closePhase >= 1, 'subsequent ticks advance close fade');
});

test('S02-03 runtime lifecycle: terminal EventMgr owners (gameover/credits) fold hidden gap into playtime respecting real pause flags', async () => {
  // Native loaded gameover (0x3fb80 -> 0x3fcec) and staff roll (0x3fb88 -> 0x3fce0) retain EventMgr callbacks.
  // Gameover pre-modal runs PlaytimePause(0) @0x3fcd0: 15000ms hidden folds into playtime.
  // QuikSave_OnMsgOpen @0x45b48 pauses playtime once (playtimePaused: true) on entering modal (frame 57).
  // Next frame (frame 58) QuikSave_Render @0x4667c -> EventMgr_Render @0x3fcd0 resumes PlaytimePause(0).
  // Standing modal (frame 58/59/60/80, saveStep: 1) has playtimePaused: false, so 15000ms hidden folds into playtime.
  // Credits roll retains EventMgr callbacks and never pauses playtime: gap is added.
  const whole = 15000;

  function createHideShowRunner({ session, host, initialTime = 100000, customAppSrc = appSrc }) {
    let clock = initialTime;
    const scope = {
      gate: { isCurrent: () => true },
      token: 1,
      rop2AppHidden: false,
      rop2HostBoundary: null,
      rop2MiniHiddenAt: null,
      rop2EventHiddenAt: null,
      rop2PumpLastTs: 0,
      rop2PumpCarry: 0,
      rop2Host: host || {},
      canvas: { dataset: {} },
      rop2Mini: null,
      rop2GameStarted: true,
      rop2Menu: { isOpen: () => false },
      rop2Qm: { open: false },
      rop2WorldSaveStep: 0,
      rop2OptOverlay: null,
      rop2ResumeShowPending: false,
      rop2ResumeAudioPending: false,
      rop2ResumeInputHeld: false,
      rop2ResumeFrameActive: false,
      rop2VisibilityGen: 0,
      rop2FrameBusy: false,
      rop2FrameDue: 0,
      rop2FrameLastSample: 0,
      getRoP2FrameSliceMs: () => 50,
      rop2GameSlice: () => true,
      rop2AccrueInheritedMenuPlaytime: () => {},
      rop2MenuInheritsPlaytime: () => false,
      rop2ResumeInputFrameDone: () => {},
      rop2WorldNav: { view: { showY: 0 } },
      setRoP2NetworkCadence: () => {},
      rop2: { session },
      rop2VmFn: (name) => {
        const fn = session?.[name];
        if (typeof fn !== 'function') throw new Error(`rop2 world input MISSING: ${name}`);
        return fn;
      },
      Date: { now: () => clock },
      setRoP2FrameSliceMs: () => 50,
      Math,
      Number,
    };
    const hideSrc = sliceFunctionBody(customAppSrc, 'rop2OnAppHide');
    const showSrc = sliceFunctionBody(customAppSrc, 'rop2OnAppShow');
    const frameSrc = sliceFunctionBody(customAppSrc, 'rop2FrameOwnerOnce');
    const fn = new Function('scope', `with (scope) {\n${hideSrc}\n${showSrc}\n${frameSrc || ''}\nreturn { hide: rop2OnAppHide, show: rop2OnAppShow, frame: typeof rop2FrameOwnerOnce === 'function' ? rop2FrameOwnerOnce : null };\n}`);
    const handlers = fn(scope);
    return {
      runHideShow: async (gapMs) => {
        const priorPlay = session.game.playTimeMs;
        handlers.hide();
        clock += gapMs;
        handlers.show();
        if (handlers.frame) await handlers.frame(clock);
        return {
          addedPlaytime: session.game.playTimeMs - priorPlay,
        };
      },
    };
  }

  // 1. Gameover adapter lifecycle across frames and all 5 speeds
  const SPEEDS = [142, 100, 76, 62, 52];
  for (const speed of SPEEDS) {
    const sGo = new RoP2GameSession({
      maps: [], sprites: [], imageDimensions: new Map(),
      gamePack: ROP2_PACK, clearCount: 0,
    });
    sGo.wait = 'gameover';
    sGo.game.playTimeMs = 1000;
    sGo.game.timer2.loaded = true;
    sGo.game.timer2.limitMs = 600000;
    sGo.game.timer2.elapsedMs = 1000;
    sGo.game.timer2.paused = false;

    const goCtx = {
      gameTickMs: 50,
      content: () => null,
      assets: () => ({}),
      session: {
        gameoverChapterFrame: (ms) => sGo.accrueChapterTime(ms),
        gameoverPlayFrame: (ms) => sGo.accruePlayTime(ms),
        gameoverFlushEndings: () => {},
        gameoverResolve: () => {},
        gameoverFinish: () => {},
      },
    };
    const goAdapter = createRoP2GameOverAdapter(goCtx);
    goAdapter.mount({ endingId: 7 });

    const runner = createHideShowRunner({ session: sGo, host: { gameover: goAdapter } });

    // Pre-modal frame 10: PlaytimePause(0)
    for (let f = 0; f < 10; f++) goAdapter.stepFrame(speed);
    assert.equal(goAdapter.status().frame, 10);
    assert.equal(goAdapter.status().playtimePaused, false);
    assert.equal((await runner.runHideShow(whole)).addedPlaytime, 15000, `pre-modal gameover at speed ${speed} folds hidden gap`);

    // Advance to frame 57 (modal-open edge): QuikSave_OnMsgOpen @0x45b48 pauses playtime
    for (let f = 10; f < 57; f++) goAdapter.stepFrame(speed);
    assert.equal(goAdapter.status().frame, 57);
    assert.equal(goAdapter.status().playtimePaused, true);
    assert.equal((await runner.runHideShow(whole)).addedPlaytime, 0, `modal-open edge at speed ${speed} adds 0 ms`);

    // Frame 58: QuikSave_Render @0x4667c -> EventMgr_Render @0x3fcd0 resumes PlaytimePause(0)
    goAdapter.stepFrame(speed);
    assert.equal(goAdapter.status().frame, 58);
    assert.equal(goAdapter.status().playtimePaused, false);
    assert.equal((await runner.runHideShow(whole)).addedPlaytime, 15000, `resumed modal at speed ${speed} frame 58 adds 15000 ms`);

    // Frame 59
    goAdapter.stepFrame(speed);
    assert.equal(goAdapter.status().frame, 59);
    assert.equal((await runner.runHideShow(whole)).addedPlaytime, 15000, `resumed modal at speed ${speed} frame 59 adds 15000 ms`);

    // Frame 60 (standing saved modal: saveStep reaches 1)
    goAdapter.stepFrame(speed);
    assert.equal(goAdapter.status().frame, 60);
    assert.equal(goAdapter.status().saveStep, 1);
    assert.equal((await runner.runHideShow(whole)).addedPlaytime, 15000, `standing saved modal at speed ${speed} frame 60 adds 15000 ms`);

    // Frame 80
    for (let f = 60; f < 80; f++) goAdapter.stepFrame(speed);
    assert.equal(goAdapter.status().frame, 80);
    assert.equal((await runner.runHideShow(whole)).addedPlaytime, 15000, `standing saved modal at speed ${speed} frame 80 adds 15000 ms`);
  }

  // 2. Credits roll adapter: retains EventMgr callbacks and never pauses playtime
  const sCr = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  sCr.wait = 'credits';
  sCr.game.playTimeMs = 2000;
  sCr.game.timer2.loaded = true;
  sCr.game.timer2.limitMs = 600000;
  sCr.game.timer2.elapsedMs = 2000;
  sCr.game.timer2.paused = false;

  const crCtx = {
    gameTickMs: 50,
    content: () => null,
    assets: () => ({}),
    session: {
      creditsFinished: () => {},
      creditsChapterFrame: (ms) => sCr.accrueChapterTime(ms),
      creditsPlayFrame: (ms) => sCr.accruePlayTime(ms),
    },
  };
  const crAdapter = createRoP2CreditsAdapter(crCtx);
  crAdapter.mount({ text: 'Line 1\nLine 2' });

  for (let f = 0; f < 10; f++) crAdapter.stepFrame(50);
  const crRunner = createHideShowRunner({ session: sCr, host: { credits: crAdapter } });
  assert.equal((await crRunner.runHideShow(whole)).addedPlaytime, 15000, 'credits roll folds hidden gap into playtime');

  // 3. Negative regression verification: reverting the production guard to base saveStep modal check reproduces base defect (adds 0 at frame 60)
  const revertedAppSrc = appSrc.replace('playtimePaused === true', 'saveStep !== null');
  const sGoRevert = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  sGoRevert.wait = 'gameover';
  sGoRevert.game.playTimeMs = 1000;
  const goCtxRevert = {
    gameTickMs: 50,
    content: () => null,
    assets: () => ({}),
    session: {
      gameoverChapterFrame: (ms) => sGoRevert.accrueChapterTime(ms),
      gameoverPlayFrame: (ms) => sGoRevert.accruePlayTime(ms),
      gameoverFlushEndings: () => {},
      gameoverResolve: () => {},
      gameoverFinish: () => {},
    },
  };
  const goAdapterRevert = createRoP2GameOverAdapter(goCtxRevert);
  goAdapterRevert.mount({ endingId: 7 });
  for (let f = 0; f < 60; f++) goAdapterRevert.stepFrame(50);
  const revertedRunner = createHideShowRunner({
    session: sGoRevert,
    host: { gameover: goAdapterRevert },
    customAppSrc: revertedAppSrc,
  });
  const revertedResult = await revertedRunner.runHideShow(whole);
  assert.equal(revertedResult.addedPlaytime, 0, 'reverting the production guard adds 0 at standing modal (reproduces base defect)');
});

test('app.js and host/saves.js still parse after the edits (source-host shape guard)', () => {
  parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module' });
  parse(hostSavesSrc, { ecmaVersion: 'latest', sourceType: 'module' });
  assert.ok(!appSrc.includes('\uFFFD'), 'no U+FFFD in app.js');
});

/* ---------------------------------------- S18-04 / S18-10 menu lifecycle --- */

function menuLifecycleScope(session, { menuOpen, selectPopup, qmOpen, eventHiddenAt = 90000, clock = 110000 }) {
  const scope = {
    gate: { isCurrent: () => true },
    token: 1,
    rop2AppHidden: true,
    rop2HostBoundary: null,
    rop2MiniHiddenAt: null,
    rop2EventHiddenAt: eventHiddenAt,
    rop2PumpLastTs: 0,
    rop2PumpCarry: 0,
    rop2Host: { audio: { resume() {} } },
    canvas: { dataset: {} },
    rop2Mini: null,
    rop2GameStarted: true,
    rop2Menu: { isOpen: () => menuOpen, snapshot: () => ({ selectPopup }) },
    rop2Qm: { open: qmOpen },
    rop2WorldSaveStep: 0,
    rop2OptOverlay: null,
    rop2ResumeShowPending: false,
    rop2ResumeAudioPending: false,
    rop2ResumeInputHeld: false,
    rop2ResumeFrameActive: false,
    rop2VisibilityGen: 0,
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    getRoP2FrameSliceMs: () => 50,
    rop2GameSlice: () => true,
    rop2ResumeInputFrameDone: () => {},
    rop2: { session },
    rop2VmFn: (name) => session[name],
    Date: { now: () => clock },
    Math,
    Number,
  };
  return scope;
}

const MENU_LIFECYCLE_FALLBACK = `
function rop2MenuInheritsPlaytime() {
  if (!rop2Menu.isOpen()) return false;
  try { return rop2Menu.snapshot().selectPopup === true; } catch { return false; }
}
function rop2AccrueInheritedMenuPlaytime(deltaMs) {
  if (!rop2MenuInheritsPlaytime()) return false;
  try { rop2VmFn('accruePlayTime').call(rop2.session, deltaMs); return true; } catch { return false; }
}`;

/** Extract the real host menu-lifecycle functions. `fallbackHelpers` lets the
 *  S18-04 show test run against the base host, which has neither helper and
 *  no menu/QuickMenu branch: the behavioural assertion (playtime across the
 *  hidden gap) must fail there, not the extraction. */
function extractMenuLifecycle(appSrc, { fallbackHelpers = false } = {}) {
  const helperBodies = ['rop2MenuInheritsPlaytime', 'rop2AccrueInheritedMenuPlaytime']
    .map((name) => sliceFunctionBody(appSrc, name));
  const showBody = sliceFunctionBody(appSrc, 'rop2OnAppShow');
  const frameBody = sliceFunctionBody(appSrc, 'rop2FrameOwnerOnce');
  if (!showBody) return null;
  const missing = helperBodies.some((body) => !body);
  if (missing && !fallbackHelpers) return null;
  const helpers = missing ? MENU_LIFECYCLE_FALLBACK : helperBodies.join('\n');
  return new Function('scope', `with (scope) {\n${helpers}\n${showBody}\n${frameBody || ''}\nreturn { show: rop2OnAppShow, frame: typeof rop2FrameOwnerOnce === 'function' ? rop2FrameOwnerOnce : null, accrue: typeof rop2AccrueInheritedMenuPlaytime === 'function' ? rop2AccrueInheritedMenuPlaytime : null };\n}`);
}

test('S18-04: hide/show keeps inherited playtime under QuickMenu and choice-origin menus, not GameFrame menus', async () => {
  const build = extractMenuLifecycle(appSrc, { fallbackHelpers: true });
  assert.ok(build, 'rop2OnAppShow parses in the host');
  const run = async (opts) => {
    const session = new RoP2GameSession({
      maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
    });
    session.game.playTimeMs = 1000;
    const scope = menuLifecycleScope(session, opts);
    const m = build(scope);
    m.show();
    if (m.frame) await m.frame(scope.Date.now());
    return session.game.playTimeMs - 1000;
  };
  // QuickMenu_OnMsgOpen @0x7090c installs MainFrame_GameHide/ShowNotifySM
  // (sound only); its '3' arm paused the chapter, never playtime.
  assert.equal(await run({ menuOpen: false, selectPopup: false, qmOpen: true }), 20000,
    'QuickMenu inherits the running playtime clock across the hidden gap');
  // EventMgr_KeyPressed @0x3d44c pauses STimer + chapter only; the notebook
  // opened over the choice keeps playtime running.
  assert.equal(await run({ menuOpen: true, selectPopup: true, qmOpen: false }), 20000,
    'choice-origin notebook inherits running playtime');
  // GameFrame_KeyProc @0x44ec8 applied PlaytimePause(1) before the menu.
  assert.equal(await run({ menuOpen: true, selectPopup: false, qmOpen: false }), 0,
    'a GameFrame-origin menu keeps its explicit playtime pause');
});

test('S18-10: the pump accrues playtime for a menu opened over a live choice only', () => {
  const build = extractMenuLifecycle(appSrc);
  assert.ok(build, 'the per-frame menu playtime helper exists in the host');
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.game.playTimeMs = 1000;
  const choice = build(menuLifecycleScope(session, { menuOpen: true, selectPopup: true, qmOpen: false }));
  for (let i = 0; i < 10; i += 1) assert.equal(choice.accrue(50), true);
  assert.equal(session.game.playTimeMs, 1500, 'EventMgr_KeyPressed never pauses playtime: 10 frames bank 500 ms');
  const gf = build(menuLifecycleScope(session, { menuOpen: true, selectPopup: false, qmOpen: false }));
  for (let i = 0; i < 10; i += 1) assert.equal(gf.accrue(50), false);
  assert.equal(session.game.playTimeMs, 1500, 'a GameFrame-origin menu banks nothing');
  assert.match(appSrc, /rop2AccrueInheritedMenuPlaytime\(sliceMs\);/,
    'the pump menu branch runs the helper every frame');
});
