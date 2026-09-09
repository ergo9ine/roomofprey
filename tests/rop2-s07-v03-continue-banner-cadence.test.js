/** S07-V03 (round 4, fix): Continue advances the room-title banner before
 *  painting and resumes one callback early.
 *
 *  Native libroomofprey2.arm32:
 *   - LoadFrame_Process @0x5b6f8: Continue runs GameData_LoadGame(1) @0x5b798,
 *     GameFrame_loadRes @0x5b7d4, and EventMgr_onMsgMapLoaded @0x3fe58,
 *     which runs SCR_M_0 function 1 up to opcode 48 (_iTitleBannerStep = 0).
 *   - GameFrame_drawTitle @0x43d44: reads banner byte at 0x43dd4. Step 0 paints
 *     20% black wash and skips card (@0x43e68). Tail @0x4405c..0x44060 increments
 *     the byte. At entry step 25, 0x43e14..0x43e28 frees the banner (strb -1 @0x43e24)
 *     without painting.
 *   - EventMgr_tickMovie @0x3dcf8: opcode-48 arm @0x3df70..0x3df80 tests bit 0x80.
 *     Callbacks 1..25 paint steps 0..24 (busy), callback 26 sees step 25 (busy) and
 *     frees banner to -1, and callback 27 sees step -1 and resumes the script.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { APP_SRC, extractFunction } from './helpers/rop2-host-test-harness.js';
import { createLoaderHandoffRig, makeMemoryStorage } from './helpers/rop2-loader-handoff.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');

function makeMockCtx() {
  const target = {
    canvas: { width: 240, height: 400 },
    fillStyle: '',
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    fill() {},
    fillRect() {},
    drawImage() {},
    fillText() {},
    measureText() { return { width: 0 }; },
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData() {},
    createImageData(w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
  };
  return new Proxy(target, {
    get(t, p) { return p in t ? t[p] : (() => {}); },
    set(t, p, v) { t[p] = v; return true; },
  });
}

function stubDocument(ctx) {
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') throw new Error(`unexpected element ${tag}`);
      return { width: 0, height: 0, getContext: () => ctx };
    },
  };
}

function branchTarget(buf, va) {
  const word = buf.readUInt32LE(va);
  let off = word & 0x00ffffff;
  if (off & 0x00800000) off -= 0x01000000;
  return (va + 8 + off * 4) >>> 0;
}

test('S07-V03 native words: GameFrame_drawTitle reads banner byte, increments at tail, frees at 25, and tickMovie checks bit 0x80', { skip: !fs.existsSync(BIN_PATH) }, () => {
  const bin = fs.readFileSync(BIN_PATH);
  // GameFrame_drawTitle @0x43d4c reads banner step
  assert.equal(branchTarget(bin, 0x43d4c), 0x5d2c4, 'bl @0x43d4c in GameFrame_drawTitle reads banner step');
  // At step 25, GameFrame_drawTitle @0x43e1c calls GameFrame_freeTitle @0x43d0c and @0x43e24 stores -1
  assert.equal(branchTarget(bin, 0x43e1c), 0x43d0c, 'bl GameFrame_freeTitle @0x43e1c');
  assert.equal(bin.readUInt32LE(0x43e20), 0xe3e03000, 'mvn r3, #0 @0x43e20 (r3 = -1)');
  assert.equal(bin.readUInt32LE(0x43e24), 0xe5c63370, 'strb r3, [r6, #0x370] @0x43e24 (store -1)');

  // Step increment at tail: add r3, r3, #1 @0x4405c; strb r3, [r2, #0x370] @0x44060
  assert.equal(bin.readUInt32LE(0x4405c), 0xe2833001, 'add r3, r3, #1 @0x4405c');
  assert.equal(bin.readUInt32LE(0x44060), 0xe5c23370, 'strb r3, [r2, #0x370] @0x44060');

  // EventMgr_tickMovie opcode-48 arm: tst r3, #0x80 @0x3df78
  assert.equal(bin.readUInt32LE(0x3df78), 0xe3130080, 'tst r3, #0x80 @0x3df78 in EventMgr_tickMovie');
});

test('S07-V03 unit: VM opcode 48 title wait walks steps 0..24, step 25 frees to -1 while busy, and resumes on callback 27', async () => {
  const mockCtx = makeMockCtx();
  stubDocument(mockCtx);
  const renderer = {
    canvas: { width: 240, height: 400 },
    ctx: mockCtx,
    worldCtx: mockCtx,
    uiCtx: mockCtx,
    bgCtx: mockCtx,
    present: () => true,
    dirty: () => {},
    loadImage: async () => ({ width: 8, height: 8 }),
  };

  const boot = await createRoP2Boot({
    renderer,
    fetchJson: async (url) => {
      const p = path.join(ROOT, 'public', 'assets2', String(url).replace(/^\/+/, ''));
      return JSON.parse(fs.readFileSync(p, 'utf8'));
    },
    href: 'http://localhost/?game=2',
    setStatus: () => {},
  });

  // Enter scene 52 (which executes opcode 48 via driveToTitle)
  boot.enterScene(52);
  const s = boot.session;

  // Drive up to opcode 48
  for (let i = 0; i < 50; i += 1) {
    if (s.wait === 'title') break;
    if (s.wait === 'dialogue') s.respondDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    else s.tick(50);
  }

  assert.equal(s.wait, 'title', 'parked on opcode 48');
  assert.equal(s.game.titleBannerStep, 0, 'initial banner step is 0');

  // Callback 1 (loader callback): paints step 0 with no prior tick
  const r1 = await boot.renderRoom();
  assert.ok(r1.order.includes('title'), 'callback 1 paints banner step 0');
  assert.equal(r1.title.step, 0, 'rendered banner step is 0');

  // Callbacks 2..25: tick advances step to 1..24, then render paints that step
  for (let step = 1; step <= 24; step += 1) {
    s.tick(50);
    assert.equal(s.game.titleBannerStep, step, `callback ${step + 1} banner step is ${step}`);
    assert.equal(s.wait, 'title', `callback ${step + 1} wait remains title`);
    const r = await boot.renderRoom();
    assert.ok(r.order.includes('title'), `callback ${step + 1} paints banner step ${step}`);
    assert.equal(r.title.step, step, `rendered banner step is ${step}`);
  }

  // Callback 26: tick frees banner to -1 (strb -1 @0x43e24) while tickMovie remains busy
  s.tick(50);
  assert.equal(s.game.titleBannerStep, -1, 'callback 26 freed banner to -1');
  assert.equal(s.wait, 'title', 'callback 26 still busy (wait remains title)');
  const r26 = await boot.renderRoom();
  assert.ok(!r26.order.includes('title'), 'callback 26 does not paint banner');

  // Callback 27: tick sees -1 (bit 0x80 set @0x3df78), clears wait, and resumes script
  s.tick(50);
  assert.equal(s.wait, null, 'callback 27 clears wait and resumes script');
});

test('S07-V03 host: applyRoP2RunLanding skips premature tick(0) when landing on wait title', async () => {
  let tickCalls = 0;
  const session = {
    snapshot: () => ({ wait: 'title' }),
    tick: () => { tickCalls += 1; },
  };
  let enteredMap = null;
  const scope = {
    canvas: { dataset: {} },
    Date: { now: () => 1000 },
    Math,
    rop2FrameLastSample: 0,
    rop2GameStarted: false,
    installRoP2DefaultFrameRate: () => {},
    rop2Status: () => {},
    ensureRoP2TimerArt: async () => ({}),
    importRoP2RunRecord: () => {},
    rop2VmFn: (name) => session[name],
    rop2: {
      session,
      enterScene: (mapId) => { enteredMap = mapId; },
    },
  };
  const body = `${extractFunction(APP_SRC, 'applyRoP2RunLanding')}\nreturn applyRoP2RunLanding;`;
  const fn = new Function('scope', `with (scope) {\n${body}\n}`);
  await fn(scope)({ run: { mapId: 24, timerRemainingMs: 0 } }, {});
  assert.equal(enteredMap, 24, 'entered scene 24');
  assert.equal(tickCalls, 0, 'applyRoP2RunLanding does not execute tick(0) when landing wait is title');
});

test('S07-V03 host: Continue paints banner steps 0..24 on callbacks 1..25, frees while busy on 26, and resumes on 27', async () => {
  const storage = makeMemoryStorage();
  const seed = await createLoaderHandoffRig({ storage });
  seed.boot.enterScene(seed.boot.pack2.scenario.firstSceneId);
  const s = seed.session;
  for (let frames = 0; frames < 4000; frames += 1) {
    const snap = s.snapshot();
    if (snap.wait === null && !(snap.queue?.length) && !s.funcQueue?.length) break;
    if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    s.tick(50);
  }
  assert.ok(seed.saves.saveRun(), 'saved opening run');

  const cont = await createLoaderHandoffRig({ storage });
  const painted = [];
  const orig = cont.boot.renderRoom;
  cont.boot.renderRoom = async (...args) => {
    const before = cont.session.game.titleBannerStep;
    const r = await orig(...args);
    painted.push({ before, paint: r.title?.step ?? null, post: cont.session.game.titleBannerStep });
    return r;
  };

  cont.advanceToStartMenu();
  cont.title.handleKey('OK'); // Select Continue
  cont.title.handleKey('OK'); // Confirm Yes

  const callbacks = [];
  for (let n = 1; n <= 28; n += 1) {
    const last = painted.length;
    await cont.stepCallback();
    callbacks.push({
      n,
      step: cont.session.game.titleBannerStep,
      wait: cont.session.wait,
      state: cont.scope.canvas.dataset.rop2State,
      painted: painted.slice(last),
    });
  }

  // Callback 1 (loader callback): paints step 0, wait is 'title'
  assert.equal(callbacks[0].painted.length, 1, 'callback 1 painted');
  assert.equal(callbacks[0].painted[0].paint, 0, 'callback 1 paints step 0');
  assert.equal(callbacks[0].step, 0, 'callback 1 post-render banner step is 0');
  assert.equal(callbacks[0].wait, 'title', 'callback 1 wait is title');

  // Callbacks 2..25: paint steps 1..24, wait is 'title'
  for (let i = 1; i < 25; i += 1) {
    const cb = callbacks[i];
    assert.equal(cb.painted.length, 1, `callback ${cb.n} painted`);
    assert.equal(cb.painted[0].paint, i, `callback ${cb.n} paints step ${i}`);
    assert.equal(cb.step, i, `callback ${cb.n} banner step is ${i}`);
    assert.equal(cb.wait, 'title', `callback ${cb.n} wait is title`);
  }

  // Callback 26: step frees to -1, paints nothing, still busy (wait: 'title')
  assert.equal(callbacks[25].step, -1, 'callback 26 freed banner to -1');
  assert.equal(callbacks[25].painted[0].paint, null, 'callback 26 does not paint banner');
  assert.equal(callbacks[25].wait, 'title', 'callback 26 remains busy on title wait');

  // Callback 27: tick sees -1 (high bit set), clears wait and resumes script to idle
  assert.equal(callbacks[26].wait, null, 'callback 27 clears wait');
  assert.equal(callbacks[26].state, 'idle', 'callback 27 resumes script to idle');
});
