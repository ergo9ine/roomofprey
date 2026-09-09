/** Pack-2 S16-03 (round 3): timerCB CheckPlayBGM runs after render-tail touch and flush.
 *
 * Native ARM32 ELF (libroomofprey2.arm32):
 *  - timerCB @0x68c60 runs MainFrame_Process (@0x68c80), MainFrame_Render (@0x68c84),
 *    CUSTOM_grpFlushLcd (@0x68cb0), and THEN CheckPlayBGM (@0x68cb4 -> @0x71968).
 *  - StartMenu_Render @0x73f68 draws the Start rows and GameMenu_drawCancel (@0x74058)
 *    before MainFrame_isTouchState (@0x7405c) -> StartMenu_checkTouchPoint (@0x74078).
 *    Tapping cancel (215, 395) calls MenuFrame_selectClear -> StartMenu_KeyPressed(CLR)
 *    (@0x7510c-0x75110) -> MenuFrame_OnMsgOpen (@0x63bb0), which prepares BGM 0 via
 *    SM_loadBgSoundClip(0) (@0x63bbc -> @0x7187c -> LoadBGMSound @0x717a0). Because
 *    timerCB's CheckPlayBGM @0x68cb4 executes AFTER MainFrame_Render + flush, its
 *    unarmed+loaded branch (@0x718d4-0x71900) starts snd/S_BG_00.ogg at that SAME
 *    callback tail while the StartMenu frame remains presented.
 *  - OptMenu_Render (@0x49110 -> @0x4957c -> OptMenu_checkTouchPoint @0x474cc)
 *    tab-away touch calls GameMenu_select (@0x4753c) and SM_PlayBg(1) (@0x47544) on
 *    the freed NULL clip; the same-frame timerCB CheckPlayBGM @0x68cb4 reloads the
 *    armed NULL clip (@0x71938) so playback resumes on the very next callback even
 *    for leaves without their own render watchdog (e.g. KeywordMenu tab 2).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2KeyLatch, rop2SetTouchPoint, rop2TakeTouchPoint } from '../src/ui/rop2/keylatch.js';
import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { createRoP2NativeMenu } from '../src/ui/rop2/menu.js';
import { createRoP2Options, synchOptions, ifChangeThenSave } from '../src/game/rop2/options.js';
import { ROP2_DRAW_BACK, rop2DrawBackStep } from '../src/render/rop2/menu.js';
import { parseSpriteRecord } from '../src/render/rop2/sprite.js';
import { createBitmapFont } from '../src/render/font.js';
import { layoutRoP2Text, drawRoP2Page } from '../src/render/rop2/text.js';
import { loadRoP2Content } from '../src/resources/rop2/catalogs2.js';
import { bgmSrc } from '../src/resources/rop2/audio-manifest.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;

const appSrc = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
const appAst = parse(appSrc, { ecmaVersion: 'latest', sourceType: 'module' });
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'manifest.json'), 'utf8'));
const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'sprites.json'), 'utf8'));
const glyphsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'font-glyphs.json'), 'utf8'));

function payloadRec(name) {
  const entry = spritesJson.sprites.find((x) => x.name === name);
  return parseSpriteRecord(
    Uint8Array.from(entry.payloadHex.match(/../g), (hh) => Number.parseInt(hh, 16)),
    name,
  );
}

function bankStubs(name) {
  const rec = manifest.records.find((r) => r.name === name);
  return rec.imageIds.map((id) => {
    const img = manifest.images.find((x) => x.id === id);
    return {
      width: img.width,
      height: img.height,
      px: new Uint8ClampedArray(img.width * img.height * 4),
    };
  });
}

const hostAssets = {
  banks: {
    CMENU: bankStubs('i/IMG_CMENU'),
    PRESS: bankStubs('i/IMG_PRESS'),
    GRADE: bankStubs('i/IMG_GRADE_12'),
    I: bankStubs('i/IMG_I'),
  },
  sprites: {
    M_SUB: payloadRec('s/SPR_M_SUB'),
    TITLE: payloadRec('s/SPR_TITLE'),
    MAIN: payloadRec('s/SPR_MAIN'),
    CONN: payloadRec('s/SPR_CONN'),
  },
  spriteImages: {
    M_SUB: bankStubs('i/IMG_M_SUB'),
    TITLE: bankStubs('i/IMG_TITLE'),
    MAIN: bankStubs('i/IMG_MAIN'),
    CONN: bankStubs('i/IMG_CONN'),
  },
  font: { font: createBitmapFont(glyphsJson), layout: layoutRoP2Text, drawPage: drawRoP2Page },
};

function extractFunction(name) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'FunctionDeclaration' && node.id?.name === name) {
      found = node;
      return;
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(appAst);
  assert.ok(found, `Function ${name} not found in src/app.js`);
  return appSrc.slice(found.start, found.end);
}

function extractMethodFromRop2Session(methodName) {
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object' || found) return;
    if (node.type === 'Property' && node.method && node.key?.name === methodName) {
      found = node;
      return;
    }
    for (const v of Object.values(node)) {
      if (Array.isArray(v)) v.forEach(walk);
      else if (v && typeof v === 'object') walk(v);
    }
  };
  walk(appAst);
  assert.ok(found, `Method ${methodName} not found in src/app.js`);
  return `function ${methodName}${appSrc.slice(found.value.start, found.value.end)}`;
}

function makeStub2DContext() {
  let alpha = 1;
  let fill = '#000000';
  return {
    canvas: { width: 240, height: 400 },
    get globalAlpha() { return alpha; },
    set globalAlpha(v) { alpha = v; },
    get fillStyle() { return fill; },
    set fillStyle(v) { fill = v; },
    strokeStyle: '#000000',
    font: '11px sans-serif',
    textBaseline: 'top',
    textAlign: 'left',
    save() {},
    restore() {},
    setTransform() {},
    beginPath() {},
    rect() {},
    roundRect() {},
    fill() {},
    stroke() {},
    clip() {},
    translate() {},
    scale() {},
    rotate() {},
    clearRect() {},
    fillRect() {},
    strokeRect() {},
    fillText() {},
    drawImage() { return true; },
    getImageData(_x, _y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData() {},
    measureText(str) { return { width: String(str ?? '').length * 8 }; },
  };
}

test('S16-03 native words: timerCB runs Process -> Render -> flush -> CheckPlayBGM after StartMenu/OptMenu render-tail touch', (t) => {
  if (!BIN) return t.skip('RoP2 native binary not staged');
  // timerCB @0x68c60: Process @0x68c80, Render @0x68c84, CUSTOM_grpFlushLcd @0x68cb0, CheckPlayBGM @0x68cb4
  assert.equal(BIN.readUInt32LE(0x68c80), 0xebffccc5, 'timerCB @0x68c80: bl MainFrame_Process (0x5bf9c)');
  assert.equal(BIN.readUInt32LE(0x68c84), 0xebffcae0, 'timerCB @0x68c84: bl MainFrame_Render (0x5b80c)');
  assert.equal(BIN.readUInt32LE(0x68cb0), 0xebff08d8, 'timerCB @0x68cb0: bl CUSTOM_grpFlushLcd (0x2b018)');
  assert.equal(BIN.readUInt32LE(0x68cb4), 0xeb00232b, 'timerCB @0x68cb4: bl CheckPlayBGM (0x71968)');

  // StartMenu_Render @0x73f68: GameMenu_drawCancel @0x74058, isTouchState @0x7405c, tail b StartMenu_checkTouchPoint @0x74078
  assert.equal(BIN.readUInt32LE(0x74058), 0xebff4ccb, 'StartMenu_Render @0x74058: bl GameMenu_drawCancel (0x4738c)');
  assert.equal(BIN.readUInt32LE(0x7405c), 0xebff9fbf, 'StartMenu_Render @0x7405c: bl MainFrame_isTouchState (0x5bf60)');
  assert.equal(BIN.readUInt32LE(0x74078), 0xeaffff75, 'StartMenu_Render @0x74078: b StartMenu_checkTouchPoint (0x73e54)');

  // OptMenu_checkTouchPoint @0x474cc: GameMenu_select @0x4753c, mov r0,#1 @0x47540, bl SM_PlayBg @0x47544
  assert.equal(BIN.readUInt32LE(0x4753c), 0xebffffbd, 'OptMenu_checkTouchPoint @0x4753c: bl GameMenu_select (0x47438)');
  assert.equal(BIN.readUInt32LE(0x47540), 0xe3a00001, 'OptMenu_checkTouchPoint @0x47540: mov r0, #1');
  assert.equal(BIN.readUInt32LE(0x47544), 0xeb00a833, 'OptMenu_checkTouchPoint @0x47544: bl SM_PlayBg (0x71618)');
});

function makeHostFrameHarness() {
  const dataset = {};
  const ctx2d = makeStub2DContext();
  const latch = createRoP2KeyLatch();
  const timeline = [];
  const players = [];
  let nowMs = 1000;
  let mainFrameCount = 0;

  let rawSandbox = null;
  let title = null;
  let audio = null;
  let collectionHub = null;

  const menu = createRoP2NativeMenu({
    keyLatch: latch,
    onClearTouchPoint: () => rop2TakeTouchPoint(latch),
  });

  const hostCtx = {
    ctx: ctx2d,
    publish(k, v) { dataset[k] = String(v); },
    gameTickMs: 50,
    gameplayCadence: () => 50,
    content: () => content,
    assets: () => hostAssets,
    globalFrame: () => mainFrameCount,
    subTitlePhase: { cell: 0 },
    keyLatch: latch,
    onClearTouchPoint: () => { rop2TakeTouchPoint(latch); },
    onMenuFrameRenderHead: () => { rawSandbox.rop2PreGameTouchFrameHead?.({ menuHead: true }); },
    createPlayer(src) {
      const p = {
        src,
        loop: false,
        volume: 1,
        paused: true,
        playCalls: 0,
        onended: null,
        onerror: null,
        play() {
          this.paused = false;
          this.playCalls += 1;
          timeline.push({ op: 'play', src: path.basename(this.src) });
          return Promise.resolve();
        },
        pause() {
          this.paused = true;
          timeline.push({ op: 'pause', src: path.basename(this.src) });
        },
      };
      players.push(p);
      return p;
    },
    session: {
      titleActivate() {},
      titleHasSave: () => false,
      titleOnPhase(phase, opts) {
        return rawSandbox.titleOnPhase(phase, opts);
      },
      saveGameState: () => ({ itemSlots: [], collSwitch: 0 }),
      saveProfileState: () => ({ endings: [0, 0, 0, 0] }),
      collectionMainFrame: () => mainFrameCount,
    },
  };

  audio = createRoP2AudioAdapter(hostCtx);
  title = createRoP2TitleAdapter(hostCtx);
  collectionHub = createRoP2CollectionHubAdapter(hostCtx);

  const origTitlePaint = title.paint.bind(title);
  const wrappedTitle = Object.freeze({
    ...title,
    paint(opts) {
      const st = title.status();
      const res = origTitlePaint(opts);
      timeline.push({ op: 'paint-title', phase: st.phase, kind: res?.kind ?? null });
      return res;
    },
  });

  rawSandbox = {
    Number,
    String,
    Math,
    Promise,
    Array,
    Date: { now: () => nowMs },
    gate: { isCurrent: () => true },
    token: 1,
    canvas: { dataset, width: 240, height: 400 },
    document: { getElementById: () => null },
    renderer: {
      ctx: ctx2d,
      present() {
        timeline.push({ op: 'present' });
      },
    },
    rop2KeyLatch: latch,
    rop2SetTouchPoint,
    rop2TakeTouchPoint,
    rop2GameStarted: false,
    rop2SoftkeyStarted: true,
    rop2FrameBusy: false,
    rop2FrameDue: 0,
    rop2FrameLastSample: 0,
    rop2RepaintChain: Promise.resolve(),
    rop2MenuTailPending: Promise.resolve(),
    rop2SessionTickedThisSlice: false,
    rop2EventReturnFrame: false,
    rop2MenuAnimPending: false,
    rop2MenuTouchBusy: false,
    rop2MenuOpt: null,
    rop2WorldSaveStep: 0,
    rop2CollSaveStep: 0,
    rop2WorldSaveModalInput: () => false,
    rop2WorldSaveAdvance() {},
    rop2CollectionSaveAdvance() {},
    rop2ConsumeMenuHandoff() { return false; },
    rop2EventTouchFrameHead() {},
    rop2FinishWorldDispatchJournal() {},
    syncRoP2SurfaceTransitions() {},
    getRoP2FrameSliceMs: () => 50,
    ROP2_DRAW_BACK,
    rop2DrawBackStep,
    createRoP2Options,
    synchOptions,
    ifChangeThenSave,
    persistRoP2Profile() {},
    rop2OptOverlay: null,
    rop2TitleOptionsTap: () => 'none',
    paintRoP2TitleOptions() {},
    paintRoP2MiniFrame() {},
    paintRoP2Overlays() {},
    rop2Mini: null,
    rop2Qm: { open: false },
    rop2Menu: menu,
    rop2MenuScheduledStep() {},
    executeRoP2MenuIntent: async () => {},
    installRoP2DefaultFrameRate() {},
    renderRoP2MenuFrame: async () => { timeline.push({ op: 'paint-room-after-menu-close' }); },
    rop2RepaintScheduled() {
      const run = async () => {
        timeline.push({ op: 'paint-menu', tab: menu.snapshot().installed ?? menu.snapshot().tab });
      };
      const next = rawSandbox.rop2RepaintChain.then(run, run);
      rawSandbox.rop2RepaintChain = next.catch(() => {});
      return next;
    },
    rop2Fx: { seen: 0, lastMap: undefined },
    sceneMusicByte: () => 255,
    rop2Hud: { eventZonesOf: () => ({}) },
    hitTestRoP2IdleBottom: () => null,
    rop2AccrueInheritedMenuPlaytime: () => false,
    rop2VmFn: (fn) => (fn === 'stepMainFrame'
      ? function stepMainFrame() { mainFrameCount = (mainFrameCount + 1) % 1002; }
      : function noop() {}),
    rop2: {
      dialogueInputBlocked: () => false,
      advanceRoomTick: () => false,
      session: {
        get gameFrameCount() { return mainFrameCount; },
        mapId: 1,
        effects: [],
        getRoP2Options: () => [1, 1, 1, 4, 0, 1, 0, 0],
        snapshot: () => ({ wait: null, queue: [], mapId: 1 }),
      },
    },
    rop2Host: {
      title: wrappedTitle,
      saves: { reloadTitleRun() {} },
      select: { tick() {} },
      acquisition: { tick() {} },
      gameover: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      credits: { status: () => ({ mounted: false, running: false }), stepFrame() {}, paint() {} },
      audio,
    },
    rop2CollectionHub: collectionHub,
  };

  const fns = [
    extractMethodFromRop2Session('titleOnPhase'),
    extractFunction('drainRoP2Audio'),
    extractFunction('rop2SyncMenuOptLeaf'),
    extractFunction('rop2MenuTouchFrame'),
    extractFunction('rop2MenuRenderTailTouch'),
    extractFunction('rop2PreGameTouchFrameHead'),
    extractFunction('routeRoP2LogicalTap'),
    extractFunction('rop2PaintFrame'),
    extractFunction('rop2GameSlice'),
    extractFunction('rop2FrameOwnerOnce'),
  ];
  const ctx = vm.createContext(rawSandbox);
  vm.runInContext(
    `${fns.join('\n\n')}
this.titleOnPhase = titleOnPhase;
this.rop2SyncMenuOptLeaf = rop2SyncMenuOptLeaf;
this.routeRoP2LogicalTap = routeRoP2LogicalTap;
this.rop2FrameOwnerOnce = rop2FrameOwnerOnce;
`,
    ctx,
  );

  return {
    dataset,
    latch,
    timeline,
    players,
    title: wrappedTitle,
    audio,
    menu,
    rawSandbox,
    liveBgmPlayers() {
      return players.filter((p) => !p.paused && p.src);
    },
    async tap(x, y) {
      await rawSandbox.routeRoP2LogicalTap(x, y);
    },
    async stepFrame(deltaMs = 50) {
      nowMs += deltaMs;
      const ran = await rawSandbox.rop2FrameOwnerOnce(nowMs);
      assert.equal(ran, true, `frame at +${deltaMs}ms must be admitted`);
    },
  };
}

test('S16-03: StartMenu cancel touch at (215, 395) starts BGM 0 at that same timerCB tail while presenting StartMenu', async () => {
  const h = makeHostFrameHarness();
  const expectedBgm0 = path.basename(bgmSrc(0));

  // Fresh boot -> Title -> Main Menu -> Start (row 0).
  h.audio.mount();
  h.title.mount();
  await h.stepFrame(); // Title_Render plays BGM 0 (setting _currentEffClipIdx = 1)
  assert.equal(h.audio.status().bgmId, 0);

  h.title.handlePointer(120, 200); // intro -> idle
  h.title.handlePointer(120, 200); // idle -> exit
  h.title.handlePointer(120, 200); // exit -> pending LoadFrame(5)
  await h.stepFrame(); // LoadFrame_Process(5) -> MenuFrame_OnMsgOpen + CheckPlayBGM
  assert.equal(h.title.status().phase, 'menu');
  assert.equal(h.audio.status().bgmId, 0);

  // Enter StartMenu (row 0): MenuFrame_selectMainMenu @0x638ac frees BGM.
  assert.equal(h.title.handleKey('OK'), 'activate-start-menu');
  assert.equal(h.title.status().phase, 'start');
  assert.equal(h.audio.status().bgmId, null, 'StartMenu opens silent');
  await h.stepFrame();
  assert.equal(h.audio.status().bgmId, null);

  // Park cancel tap at logical (215, 395). Nothing plays before the scheduled callback.
  h.timeline.length = 0;
  const playersBeforeTapFrame = h.players.length;
  await h.tap(215, 395);
  assert.equal(h.dataset.rop2SoftkeyTap, '215,395:title:touch-pending');
  assert.equal(h.audio.status().bgmId, null, 'before timerCB: still silent');

  // Execute ONE admitted timerCB frame via rop2FrameOwnerOnce.
  await h.stepFrame();
  const atTouchFrameEnd = h.audio.status().bgmId;
  assert.equal(
    atTouchFrameEnd,
    0,
    'timerCB @0x68cb4 CheckPlayBGM runs after StartMenu_Render tail touch + flush, starting BGM 0 atTouchFrameEnd',
  );
  assert.equal(h.title.status().phase, 'menu', 'StartMenu_Render tail consumed cancel and opened MenuFrame');
  assert.deepEqual(
    h.timeline,
    [
      { op: 'paint-title', phase: 'start', kind: 'rop2-start-menu' },
      { op: 'present' },
      { op: 'play', src: expectedBgm0 },
    ],
    'StartMenu frame is painted and presented before timerCB @0x68cb4 starts snd/S_BG_00.ogg',
  );
  assert.equal(h.players.length, playersBeforeTapFrame + 1);

  // Next admitted frame paints MenuFrame and coalesces onto the already-playing BGM 0 without restarting.
  h.timeline.length = 0;
  await h.stepFrame();
  assert.equal(h.audio.status().bgmId, 0);
  assert.equal(h.players.length, playersBeforeTapFrame + 1, 'MenuFrame_Render coalesces without creating a duplicate player');
  assert.deepEqual(
    h.timeline,
    [
      { op: 'paint-title', phase: 'menu', kind: 'rop2-main-menu' },
      { op: 'present' },
    ],
  );
});

test('S16-03: render-tail OptMenu tab-away touch to KeywordMenu (tab 2) reloads the armed NULL clip in the same timerCB', async () => {
  const h = makeHostFrameHarness();
  const expectedBgm5 = path.basename(bgmSrc(5));

  h.audio.mount();
  h.rawSandbox.rop2GameStarted = true;
  h.rawSandbox.rop2Fx.lastMap = 1;
  h.audio.handle({ type: 'map', music: 5 });
  assert.equal(h.audio.status().bgmId, 5, 'room BGM 5 is playing');

  // Open in-game notebook directly on OptMenu (tab 4): OptMenu_OnMsgOpen frees BGM and latches _iRealBg = 5.
  h.menu.open(4);
  h.rawSandbox.rop2SyncMenuOptLeaf();
  assert.equal(h.audio.status().bgmId, null, 'OptMenu frees BGM');
  assert.equal(h.audio.status().policy.bgmClipLoaded, false);
  assert.equal(h.audio.status().policy.optionsRealBgIdx, 5);

  // Park render-tail touch on KeywordMenu tab 2 at (96, 20) — a leaf with NO render-owned CheckPlayBGM.
  h.timeline.length = 0;
  await h.tap(96, 20);
  assert.deepEqual(h.latch.touch, { x: 96, y: 20 });

  // Touch-consuming frame: paints tab 4 first, tail switches to tab 2 + SM_PlayBg(1) (@0x47544),
  // present flushes, and same-frame timerCB @0x68cb4 CheckPlayBGM reloads clip 5 (@0x71938).
  await h.stepFrame();
  assert.equal(h.menu.snapshot().installed, 2, 'OptMenu_checkTouchPoint switched installed leaf to KeywordMenu (tab 2)');
  assert.equal(h.audio.status().bgmId, null, 'two-step reload: touch frame reloads NULL clip without playing yet');
  assert.equal(
    h.audio.status().policy.bgmClipLoaded,
    true,
    'same-frame timerCB @0x68cb4 CheckPlayBGM reloaded clip 5 after OptMenu render-tail touch',
  );
  assert.deepEqual(
    h.timeline,
    [
      { op: 'paint-menu', tab: 4 },
      { op: 'present' },
    ],
  );

  // Very next callback plays the reloaded clip 5 (not 2 callbacks later).
  h.timeline.length = 0;
  await h.stepFrame();
  assert.equal(h.audio.status().bgmId, 5, 'reloaded room BGM 5 resumes on the very next callback');
  assert.deepEqual(
    h.timeline,
    [
      { op: 'paint-menu', tab: 2 },
      { op: 'present' },
      { op: 'play', src: expectedBgm5 },
    ],
  );
});
