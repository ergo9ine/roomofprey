import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { loadRoP2Scenario } from '../src/game/rop2/scenario.js';
import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createEvtSprResolver } from '../src/render/rop2/effects.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';

function loadScenario() {
  const mapsJson = JSON.parse(fs.readFileSync('public/assets2/maps.json', 'utf8'));
  return loadRoP2Scenario(mapsJson);
}

function buildSession() {
  const scenario = loadScenario();
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({ ...scene, id: scene.sceneId, conditions: scene.conditions, functions: scene.functions, strings: scene.strings });
  }
  const spritesJson = JSON.parse(fs.readFileSync('public/assets2/sprites.json', 'utf8'));
  const manifest = JSON.parse(fs.readFileSync('public/assets2/manifest.json', 'utf8'));
  const payloads = new Map((spritesJson.sprites || []).map((entry) => [entry.name, entry.payloadHex]));
  const resolver = createEvtSprResolver({
    containerNames: new Set(manifest.records.map((record) => record.name)),
    parseDefinition: (name) => {
      const hex = payloads.get(name);
      if (!hex) return null;
      return parseSpriteRecord(Uint8Array.from(Buffer.from(hex, 'hex')), name);
    },
  });
  const session = new RoP2GameSession({
    maps,
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP2_PACK,
    clearCount: 0,
    evtSprResolver: resolver,
  });
  return { scenario, session };
}

/** Drive ticks until the session parks on dialogue (or the guard trips). Returns tick count. */
function driveToDialogue(session, limit = 500, note = null) {
  let ticks = 0;
  while (session.wait !== 'dialogue') {
    assert.ok(ticks < limit, `no dialogue park within ${limit} ticks (wait=${session.wait})`);
    assert.equal(session.wait === 'select' || session.wait === 'popup', false, `unexpected ${session.wait} wait`);
    session.tick();
    ticks += 1;
    if (note) note();
  }
  return ticks;
}

test('rop2 opening cinematic: op14 slots live and the fade completes at the first park', () => {
  const { scenario, session } = buildSession();
  session.loadMap(scenario.firstSceneId);
  // loadMap's pump runs op53 then parks on the op21 yield (the entry
  // dispatch runs from the next tick's postDrain) — the map is hidden.
  assert.equal(session.wait, 'yield');
  assert.deepEqual(session.mapDelete, { on: 1, color: 0 });
  const ticks = driveToDialogue(session);
  // f24 (cond 19): T1 op66 + op53 + op59[1,..,1] arm, T2..T3 its procEvt
  // frames, T4 op10[20], T24 op14 (one-frame yield), T25 op59[0,..,20] arm,
  // T26..T46 the 21-frame off-fade, T47 op10[30], T77 op37[88] parks.
  // [vm-parity] op10 is the tickMovie case-10 DELAY (@0x3df9c-0x3dfb4
  // `ldr r2,[ev,#4]; sub #1; str; cmp #0; bgt busy`): op10[N] executed on
  // frame F resumes on frame F+N (T4+20 = T24, T47+30 = T77). The old
  // one-frame yield gave 29.
  assert.equal(ticks, 77);
  assert.equal(session.dialogue.textId, 88);
  // Both op14 slots loop mot 0, centred, advanced once per event frame plus
  // the talk-double on the parking tick: the load frame T24 + T25..T77 (53)
  // + the talk-double = 55 advances. EVT_00 mot 0 has 28 cells (counter 55
  // → cell 55 % 28 = 27); EVT_01 mot 0 has 1 cell, and the SP overrun store
  // (drawn > max → store 0, then ++) pins its counter at 1, drawing cell 0 —
  // the native loop quirk. [vm-parity] 26 → 27 follows only from the op10
  // delay frames above (the advance rule is unchanged).
  assert.deepEqual(session.evtSpr, [
    { id: 0, mot: 0, mode: 1, pos: 4, frame: 27, loaded: true, drawnFrame: 25, drawnPasses: [25, 26] },
    { id: 1, mot: 0, mode: 1, pos: 4, frame: 1, loaded: true, drawnFrame: 1, drawnPasses: [1, 1] },
  ]);
  assert.equal(session.evtSprFlag, 1);
  // The off-fade completed: overlay off, level 0, no busy.
  assert.deepEqual(session.ptone, { on: 0, mode: 0, level: 0, color: 0, target: 100, step: 251, counter: 0 });
  assert.deepEqual(session.screenFx, { kind: 0, active: false });
  assert.deepEqual(session.mosaic, { level: 0, step: 0, counter: 0 });
});

test('rop2 op54: camera-state fade spans the native 10-frame in / 21-frame out ramps', () => {
  const { session } = buildSession();
  session.mapDelete.on = 1;

  session.setMapFadeInOut(0, 0, 10);
  assert.deepEqual(session.mapFade, { level: 1, step: 10, busy: true, dir: 0, param: 10 });
  assert.equal(session.mapDelete.on, 0, 'fade-in reveals the map beneath its opaque overlay immediately');
  assert.equal(session.camFx.state, 16);
  assert.equal(session.camFx.effOn, 1);
  const inLevels = [];
  while (session.mapFade.busy) {
    assert.ok(inLevels.length < 20, 'fade-in did not terminate');
    session.stepCameraFx();
    inLevels.push(session.mapFade.level);
  }
  assert.deepEqual(inLevels, [11, 21, 31, 41, 51, 61, 71, 81, 91, 100]);
  assert.equal(session.mapDelete.on, 0);
  assert.equal(session.camFx.state, 0);
  assert.equal(session.camFx.effOn, 0);

  session.setMapFadeInOut(1, 1, 20);
  assert.deepEqual(session.mapFade, { level: 100, step: 251, busy: true, dir: 1, param: 20 });
  assert.equal(session.mapDelete.color, 0x00ffffff);
  const outLevels = [];
  while (session.mapFade.busy) {
    assert.ok(outLevels.length < 30, 'fade-out did not terminate');
    session.stepCameraFx();
    outLevels.push(session.mapFade.level);
  }
  assert.equal(outLevels.length, 21);
  assert.deepEqual(outLevels.slice(0, 3), [95, 90, 85]);
  assert.deepEqual(outLevels.slice(-3), [5, 0, 0]);
  assert.equal(session.mapDelete.on, 1, 'fade-out hides the map on its terminal frame');
  assert.equal(session.camFx.state, 0);
  assert.equal(session.camFx.effOn, 0);
});

test('rop2 opening cinematic: EVT_23 logo holds through the native op54 ten-frame reveal', () => {
  const { scenario, session } = buildSession();
  session.loadMap(scenario.firstSceneId);
  for (const expected of [88, 89, 90, 91, 92, 93]) {
    driveToDialogue(session);
    assert.equal(session.dialogue.textId, expected);
    if (expected !== 93) session.advanceDialogue();
  }

  session.advanceDialogue();
  let guard = 0;
  while (!session.mapFadeWait) {
    assert.ok(guard++ < 500, `opening never armed the logo reveal (wait=${session.wait})`);
    assert.notEqual(session.dialogue?.textId, 94, 'dialogue 94 arrived before the op54 logo hold');
    session.tick();
  }
  assert.equal(session.evtSpr[0]?.id, 23);
  assert.deepEqual(session.mapFade, { level: 1, step: 10, busy: true, dir: 0, param: 10 });

  const levels = [];
  while (session.mapFadeWait) {
    assert.ok(levels.length < 20, 'opening logo reveal did not terminate');
    session.tick();
    levels.push(session.mapFade.level);
  }
  // [vm-parity] Ten procCamera steps, then ONE more park frame: tickMovie's
  // Map_isEffOn arm @0x3dfe4-0x3dff8 returns busy after the step that ends
  // the ramp (`bl Map_procCamera; mov r0,#1`); the script resumes on the
  // next frame, which starts with Map_isEffOn == 0 (@0x3dfec beq).
  assert.deepEqual(levels, [11, 21, 31, 41, 51, 61, 71, 81, 91, 100, 100]);
  assert.equal(session.wait, 'dialogue');
  assert.equal(session.dialogue.textId, 94);
});

test('rop2 opening cinematic: six textboxes park; op12 mots run 1..5; op11 clears', () => {
  const { scenario, session } = buildSession();
  session.loadMap(scenario.firstSceneId);
  const parks = [];
  const motTrail = [];
  let seenEffects = 0;
  const noteOp12 = () => {
    const fresh = session.effects.slice(seenEffects);
    seenEffects = session.effects.length;
    for (const effect of fresh) {
      if (effect.type === 'effectImage' && effect.opcode === 12) {
        motTrail.push([session.evtSpr[0] ? session.evtSpr[0].mot : null, session.evtSpr[1] ? session.evtSpr[1].mot : null]);
      }
    }
  };
  driveToDialogue(session, 500, noteOp12);
  for (const expected of [88, 89, 90, 91, 92, 93]) {
    assert.equal(session.wait, 'dialogue');
    assert.equal(session.dialogue.textId, expected);
    parks.push(expected);
    if (expected === 93) {
      // Single-cell play-once mots completed: frozen at frame 0, flag cleared.
      assert.equal(session.evtSpr[0].mode, 2);
      assert.equal(session.evtSpr[1].mode, 2);
      assert.equal(session.evtSprFlag, 0);
    }
    session.advanceDialogue();
    noteOp12();
    if (expected === 93) break;
    driveToDialogue(session, 500, noteOp12);
  }
  assert.deepEqual(parks, [88, 89, 90, 91, 92, 93]);
  // Past 93: op12[1,5,0], the 51-frame purple fade, the 21-frame mosaic,
  // then the first op11 — all before the next park.
  let guard = 0;
  for (;;) {
    assert.ok(guard++ < 500, 'first op11 never executes');
    const before = session.effects.length;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else session.tick();
    noteOp12();
    const fresh = session.effects.slice(before);
    if (fresh.some((effect) => effect.type === 'effectImage' && effect.opcode === 11)) break;
  }
  assert.deepEqual(motTrail, [[0, 1], [0, 2], [0, 3], [1, 3], [1, 4], [1, 5]]);
  // op11 frees the handles but keeps the stale slot bytes (count back to 0).
  assert.deepEqual(session.evtSpr, [
    { id: 0, mot: 1, mode: 2, pos: 4, frame: 0, loaded: false, drawnFrame: 0, drawnPasses: [0] },
    { id: 1, mot: 5, mode: 2, pos: 4, frame: 10, loaded: false, drawnFrame: 10, drawnPasses: [10] },
  ]);
  assert.equal(session.evtSprCount, 0);
  // The purple on-fade ended ON at full level; the mosaic pulse ended at 100.
  assert.equal(session.ptone.on, 1);
  assert.equal(session.ptone.level, 100);
  assert.equal(session.mosaic.level, 100);
  assert.equal(session.mapDelete.on, 1);
  // The next load reuses slot 0 and keeps its stale frame counter.
  guard = 0;
  for (;;) {
    assert.ok(guard++ < 500, 'op13[23] never executes');
    const before = session.effects.length;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else session.tick();
    const fresh = session.effects.slice(before);
    if (fresh.some((effect) => effect.type === 'effectImage' && effect.opcode === 13)) break;
  }
  // Stale frame 0 + the execution tick's own advance.
  assert.deepEqual(session.evtSpr[0], { id: 23, mot: 0, mode: 1, pos: 4, frame: 1, loaded: true, drawnFrame: 0, drawnPasses: [0] });
  assert.equal(session.evtSprCount, 1);
  // Slot 1 is reused later with frame reset to 0 (S04-V02 @0x72a1c), then advanced once to 1.
  guard = 0;
  for (;;) {
    assert.ok(guard++ < 2000, 'op13[24] never executes');
    const before = session.effects.length;
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick();
    const fresh = session.effects.slice(before);
    if (fresh.some((effect) => effect.type === 'effectImage' && effect.opcode === 13)) break;
  }
  assert.equal(session.evtSpr[1].id, 24);
  assert.equal(session.evtSpr[1].frame, 1);
  assert.equal(session.evtSprCount, 2);
});

test('rop2 opening cinematic: full walk to idle is 49 textboxes, one select, three popups', () => {
  const { scenario, session } = buildSession();
  session.loadMap(scenario.firstSceneId);
  // The headless playthrough oracle (tests/headless/rop2-host-play.mjs):
  // D88..D117, S2 (untimed op65, cursor seeds the drain's row-0 answer),
  // D119..D137, then profile 0/10 + keyword 7 popups, then room idle.
  const parks = [];
  let select = null;
  let guard = 0;
  for (;;) {
    assert.ok(guard++ < 20000, `opening never idles (wait=${session.wait})`);
    const wait = session.wait;
    if (wait === 'dialogue') {
      parks.push(`D${session.dialogue.textId}`);
      session.advanceDialogue();
    } else if (wait === 'select') {
      assert.equal(select, null, 'a second select waits in the opening');
      select = {
        options: session.select.options.map((o) => o.labelText),
        timer: session.select.timerSeconds,
        cursor: session.select.selected,
        opcode: session.select.opcode,
      };
      parks.push(`S${session.select.options.length}`);
      session.respondSelect(0);
    } else if (wait === 'popup') {
      parks.push(`P${session.popup.type}`);
      session.dismissPopup();
    } else if (wait === null || wait === undefined) {
      if (!session.busy) break;
      session.tick();
    } else {
      session.tick();
    }
  }
  const expected = [];
  for (let id = 88; id <= 117; id += 1) expected.push(`D${id}`);
  expected.push('S2');
  for (let id = 119; id <= 137; id += 1) expected.push(`D${id}`);
  expected.push('P3', 'P3', 'P2');
  assert.deepEqual(parks, expected);
  assert.equal(parks.filter((p) => p.startsWith('D')).length, 49);
  assert.deepEqual(select, { options: ['본다', '필요없다'], timer: 0, cursor: 0, opcode: 65 });
  assert.equal(session.mapId, 0);
  assert.deepEqual(session.mapDelete, { on: 0, color: 0 });
});
