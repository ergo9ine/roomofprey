/** S16-01 (Round 3): Returning to the main menu retains an already-playing BGM
 *  across MenuFrame_OnMsgOpen AND across intervening hide/show/stop/free calls
 *  until playback of a replacement handle starts (e.g. MenuFrame_Render).
 *
 *  Native ground (libroomofprey2.arm32 + classes.dex):
 *  - MenuFrame_OnMsgOpen @0x63bb0: calls SM_loadBgSoundClip(0) @0x63bb8-0x63bbc
 *    and clears MainFrame+0x58 = 0 @0x63bd0 without calling StopBgmSound,
 *    FreeBGMSound, or SM_PlayBg. MenuFrame_SetElementFunc @0x633c4 installs
 *    MainFrame_Null @0x5b884 as hide/show callbacks.
 *  - SM_loadBgSoundClip @0x7187c: tails directly to LoadBGMSound @0x717a0
 *    (not res_loadBGMSound @0x71880). LoadBGMSound allocates a new handle B via
 *    MC_mdaClipCreate @0x717fc, overwrites _pBgmClip @0x7180c, and stores
 *    _currentBgmClipIdx @0x71850 and _iBgIdx @0x71858. DEX AudioBridge.putMusic
 *    @0x3bca4 (@0x3bcb8-0x3bcc4) releases musicPlayer only when putMusic's
 *    handle equals playingMusicHandle, so the older handle A stays audible.
 *  - MainFrame_HideNotify @0x5c0a8 tails at @0x5c0f4 to Stop @0x714f0 ->
 *    StopBgmSound @0x71484, passing only _pBgmClip (handle B) to MC_mdaStop
 *    @0x71498-0x714a4 -> DEX AudioBridge.stopMusic(J) @0x3bf2c. At @0x3bf34-0x3bf40,
 *    stopMusic compares playingMusicHandle (A) with B and returns -1 at @0x3bf52
 *    without stopping or releasing A. FreeBGMSound @0x7141c-0x71428 ->
 *    AudioBridge.freeMusic(J) @0x3baa0-0x3baa8 and MainFrame_ShowNotify @0x5c094 ->
 *    ResumeSound @0x7127c-0x71288 -> AudioBridge.resumeMusic(J) @0x3beb4-0x3bec0
 *    likewise ignore handle B when playingMusicHandle is A.
 *  - MenuFrame_Render @0x63e24: tests MainFrame+0x58 @0x63e2c-0x63e40, calls
 *    SM_PlayBg(1) @0x63fac-0x63fb0, and sets MainFrame+0x58 = 1 @0x63fbc.
 *    DEX AudioBridge.playMusic @0x3bbe4 (@0x3bc0e-0x3bc3c) sees B != A,
 *    calls releaseMusicPlayer() @0x3bc3c (stopping A), and starts B from 0.
 *  - Reachability: Title -> MenuFrame -> StartMenu -> Collection -> CharMenu
 *    (@0x744b0, no registration-count gate), hide/show + two CheckPlayBGM frames
 *    (CharMenu_OnMsgOpen @0x2fabc ungated MainFrame_ShowNotifySM @0x5c014 starts
 *    BGM 0 on handle A), then CLR (@0x2fcf0) -> CLR (@0x752c4) -> CLR (@0x75110)
 *    back to MenuFrame_OnMsgOpen between scheduled callbacks.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'acorn';

import { createRoP2TitleAdapter } from '../src/ui/rop2/host/title.js';
import { createRoP2CollectionHubAdapter } from '../src/ui/rop2/host/collection-hub.js';
import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { resolveRoP2InstalledElementOwner } from '../src/ui/rop2/host/index.js';
import { bgmSrc } from '../src/resources/rop2/audio-manifest.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);

function sliceVarDeclarator(src, name) {
  const ast = parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
  let found = null;
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'VariableDeclarator' && node.id?.name === name) found = node;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) value.forEach(walk);
      else if (value && typeof value === 'object') walk(value);
    }
  };
  for (const item of ast.body) walk(item);
  if (!found) throw new Error(`Missing variable ${name} in src/app.js`);
  return `const ${src.slice(found.start, found.end)};`;
}

function makeEmptyCatalogContent() {
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
  return {
    ...content,
    keywordById: new Map((content.keywords ?? []).map((r) => [r.id, r])),
    charById: new Map((content.chars ?? []).map((r) => [r.id, r])),
    profileById: new Map((content.profiles ?? []).map((r) => [r.id, r])),
    itemById: new Map((content.items ?? []).map((r) => [r.id, r])),
    roomTitleByMap: new Map((content.roomTitles ?? []).map((r) => [r.mapId ?? r.id, r])),
  };
}

test('S16-01 native words: MenuFrame_OnMsgOpen @0x63bbc -> SM_loadBgSoundClip @0x7187c -> LoadBGMSound @0x717a0 (no stop/free)', () => {
  assert.equal(u32(0x63bb8), 0xe3a00000, 'mov r0, #0 @0x63bb8');
  assert.equal(u32(0x63bbc), 0xeb00372e, 'bl SM_loadBgSoundClip @0x63bbc');
  assert.equal(u32(0x63bd0), 0xe5c03058, 'strb r3, [r0, #0x58] @0x63bd0');
  assert.equal(u32(0x7187c), 0xeaffffc7, 'SM_loadBgSoundClip @0x7187c: b LoadBGMSound @0x717a0');
  assert.equal(u32(0x717fc), 0xeb0024af, 'LoadBGMSound @0x717fc: bl MC_mdaClipCreate');
  assert.equal(u32(0x7180c), 0xe5870000, 'LoadBGMSound @0x7180c: str r0, [_pBgmClip]');
  assert.equal(u32(0x71850), 0xe5c25000, 'LoadBGMSound @0x71850: strb r5, [_currentBgmClipIdx]');
  assert.equal(u32(0x71858), 0xe5c35000, 'LoadBGMSound @0x71858: strb r5, [_iBgIdx]');
  assert.equal(u32(0x63fac), 0xe3a00001, 'MenuFrame_Render @0x63fac: mov r0, #1');
  assert.equal(u32(0x63fb0), 0xeb003598, 'MenuFrame_Render @0x63fb0: bl SM_PlayBg');
  // MainFrame_HideNotify @0x5c0f4 -> Stop @0x714f0 -> StopBgmSound @0x71484 passes only _pBgmClip:
  assert.equal(u32(0x5c0f4), 0xea0054fd, 'MainFrame_HideNotify @0x5c0f4: b Stop @0x714f0');
  assert.equal(u32(0x714f0), 0xeaffffe3, 'Stop @0x714f0: b StopBgmSound @0x71484');
  assert.equal(u32(0x71498), 0xe5930000, 'StopBgmSound @0x71498: ldr r0, [_pBgmClip]');
  assert.equal(u32(0x7149c), 0xe3500000, 'StopBgmSound @0x7149c: cmp r0, #0');
  assert.equal(u32(0x714a4), 0xeb002406, 'StopBgmSound @0x714a4: bl MC_mdaStop @0x7a4c4');
  // FreeBGMSound @0x7141c-0x71428 and MainFrame_ShowNotify @0x5c094 -> ResumeSound @0x71268 likewise pass _pBgmClip:
  assert.equal(u32(0x7141c), 0xe5940000, 'FreeBGMSound @0x7141c: ldr r0, [_pBgmClip]');
  assert.equal(u32(0x71420), 0xe3500000, 'FreeBGMSound @0x71420: cmp r0, #0');
  assert.equal(u32(0x71428), 0xeb002a33, 'FreeBGMSound @0x71428: bl MC_mdaClipFree @0x7bcfc');
  assert.equal(u32(0x5c094), 0xea005473, 'MainFrame_ShowNotify @0x5c094: b ResumeSound @0x71268');
  assert.equal(u32(0x7127c), 0xe5930000, 'ResumeSound @0x7127c: ldr r0, [_pBgmClip]');
  assert.equal(u32(0x71280), 0xe3500000, 'ResumeSound @0x71280: cmp r0, #0');
  assert.equal(u32(0x71288), 0xeb0024ab, 'ResumeSound @0x71288: bl MC_mdaResume @0x7a53c');
});

test('S16-01 shipped CharMenu -> CLR/CLR/CLR -> MenuFrame_OnMsgOpen retains live BGM 0 until MenuFrame_Render replaces the player', () => {
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  const sessionDecl = sliceVarDeclarator(appSrc, 'rop2Session');

  const dataset = {};
  const players = [];
  let hubRef = null;
  let titleRef = null;

  const audio = createRoP2AudioAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    inGame: () => false,
    elementOwner: () => resolveRoP2InstalledElementOwner({
      rop2GameStarted: false,
      rop2CollectionHub: hubRef,
      rop2Title: titleRef,
    }),
    createPlayer: (src) => {
      const el = {
        src,
        initialSrc: src,
        loop: false,
        volume: 1,
        plays: 0,
        pauses: 0,
        active: false,
        onended: null,
        onerror: null,
        play() {
          this.plays += 1;
          this.active = true;
          return Promise.resolve();
        },
        pause() {
          this.pauses += 1;
          this.active = false;
        },
      };
      players.push(el);
      return el;
    },
  });
  audio.mount();
  audio.noteGesture();

  const scope = {
    canvas: { dataset },
    window: { close: () => {} },
    setTimeout: () => {},
    location: { pathname: '/', assign: () => {} },
    rop2KeyLatch: { code: 0 },
    rop2TakeTouchPoint: () => null,
    rop2: { session: { gameFrameCount: 0, wait: null, mapId: 0 } },
    rop2Host: {
      audio,
      saves: {
        hasRunSave: () => false,
        peekRun: () => null,
        reloadTitleRun: () => {},
        loadItemRecord: () => false,
        saveItemRecord: () => false,
      },
      title: { unmount: () => {} },
    },
    rop2StartInFlight: false,
    rop2GameStarted: false,
    openRoP2CollectionHub: () => { hubRef.mount(); },
    openRoP2TitleOptions: async () => {},
    startRoP2Run: async () => {},
    projectRoP2RunRecord: () => ({}),
    insertCollectionItem: () => {},
    setCollSwitch: (v) => v,
  };

  const rop2Session = new Function(
    'scope',
    `with (scope) {\n${sessionDecl}\nreturn rop2Session;\n}`,
  )(scope);

  const catalog = makeEmptyCatalogContent();
  const hub = createRoP2CollectionHubAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    content: () => catalog,
    session: rop2Session,
  });
  hubRef = hub;

  const title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    session: rop2Session,
  });
  titleRef = title;
  scope.rop2Host.title = title;

  // 1. Title -> Main Menu -> Start (row 0) -> Collection (row 3) -> CharMenu (row 1):
  title.mount();
  for (let g = 0; g < 120 && title.status().phase !== 'title'; g += 1) title.tick(50);
  for (let g = 0; g < 20 && title.status().phase !== 'menu'; g += 1) {
    title.handleKey('OK');
    title.tick(50);
  }
  assert.equal(title.status().phase, 'menu');
  assert.equal(audio.status().bgmId, 0);

  // Select Start (row 0): MenuFrame_selectMainMenu @0x638ac frees BGM.
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  assert.equal(audio.status().bgmId, null);

  // Move StartMenu cursor to Collection (row 3) and open Collection hub:
  for (let g = 0; g < 10 && title.status().startSel !== 3; g += 1) title.handleKey('down');
  assert.equal(title.status().startSel, 3);
  title.handleKey('OK');
  assert.equal(hub.status().mounted, true);
  assert.equal(hub.status().view, 'main');

  // Move Collection hub cursor to row 1 (캐릭터 파일) and enter CharMenu (@0x744b0):
  hub.handleKey('down');
  assert.equal(hub.status().cursor, 1);
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'char');

  // 2. Hide/show + two scheduled CheckPlayBGM frames start BGM 0 via ungated ShowNotifySM:
  assert.equal(audio.suspend(), true);
  assert.equal(audio.resume(), true);
  audio.handle({ type: 'bgmCheck' });
  audio.handle({ type: 'bgmCheck' });

  const liveActiveSrcs = () => players.filter((p) => p.active).map((p) => path.posix.basename(p.initialSrc));
  assert.deepEqual(liveActiveSrcs(), [path.posix.basename(bgmSrc(0))]);
  const charMenuPlayer = players.find((p) => p.active);
  assert.ok(charMenuPlayer);
  assert.equal(charMenuPlayer.pauses, 0);

  // 3. CLR (CharMenu -> Collection) -> CLR (Collection -> StartMenu) -> CLR (StartMenu -> MenuFrame)
  //    between scheduled callbacks:
  hub.handleKey('CLR');
  assert.equal(hub.status().view, 'main');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg'], 'CharMenu CLR keeps BGM 0 audible');

  hub.handleKey('CLR');
  assert.equal(hub.status().mounted, false);
  assert.equal(title.status().phase, 'start');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg'], 'Collection CLR keeps BGM 0 audible');

  // Third CLR invokes StartMenu backToMenu -> titleOnPhase('menu') -> MenuFrame_OnMsgOpen:
  title.handleKey('CLR');
  assert.equal(title.status().phase, 'menu');
  assert.deepEqual(
    liveActiveSrcs(),
    ['b547cbbe.ogg'],
    'MenuFrame_OnMsgOpen @0x63bbc must retain the already-audible player until MenuFrame_Render',
  );
  assert.equal(charMenuPlayer.pauses, 0, 'old handle is not stopped on MenuFrame_OnMsgOpen');
  assert.equal(audio.status().bgmId, 0);
  assert.equal(dataset.rop2AudioBgm, 'bgm:0');

  // 4. Next scheduled MenuFrame_Render @0x63fac-0x63fb0 calls SM_PlayBg(1),
  //    releasing the old player and starting the newly loaded handle from offset 0:
  title.tick(50);
  assert.equal(charMenuPlayer.pauses, 1, 'MenuFrame_Render releases the old handle');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg'], 'new handle is now audible');
  const menuRenderPlayer = players.find((p) => p.active);
  assert.notEqual(menuRenderPlayer, charMenuPlayer, 'MenuFrame_Render starts a distinct replacement player');
  assert.equal(menuRenderPlayer.plays, 1);
  assert.equal(menuRenderPlayer.loop, true);

  // Subsequent MenuFrame_Render frames keep +0x58 == 1 and coalesce onto the new handle:
  title.tick(50);
  assert.equal(players.filter((p) => p.active)[0], menuRenderPlayer);
  assert.equal(menuRenderPlayer.plays, 1);
});

test('S16-01 lifecycle edge: hide/show and stop/free before first MenuFrame_Render address newly loaded handle B and keep unmatched old player A audible until B plays', () => {
  // Native & DEX citations:
  // - LoadBGMSound @0x717fc/@0x7180c overwrites _pBgmClip with handle B while AudioBridge.playingMusicHandle stays A.
  // - MainFrame_HideNotify @0x5c0f4 -> StopBgmSound @0x71498-0x714a4 -> AudioBridge.stopMusic(B) DEX @0x3bf34-0x3bf40:
  //   compares playingMusicHandle (A) with B and returns -1 at @0x3bf52 without stopping or releasing A.
  // - MainFrame_ShowNotify @0x5c094 -> ResumeSound @0x7127c-0x71288 -> AudioBridge.resumeMusic(B) DEX @0x3beb4-0x3bec0:
  //   ignores B when playingMusicHandle is A; MenuFrame uses MainFrame_Null @0x5b884.
  // - res_freeBGMSound @0x714dc -> FreeBGMSound @0x7141c-0x71428 -> AudioBridge.freeMusic(B) DEX @0x3baa0-0x3baa8:
  //   skips releaseMusicPlayer() when B != playingMusicHandle (A).
  // - MenuFrame_Render @0x63fac-0x63fb0 -> SM_PlayBg(1) -> AudioBridge.playMusic(B, true) DEX @0x3bc0e-0x3bc3c:
  //   releases A and starts B from offset 0.
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  const sessionDecl = sliceVarDeclarator(appSrc, 'rop2Session');

  const dataset = {};
  const players = [];
  let hubRef = null;
  let titleRef = null;

  const audio = createRoP2AudioAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    inGame: () => false,
    elementOwner: () => resolveRoP2InstalledElementOwner({
      rop2GameStarted: false,
      rop2CollectionHub: hubRef,
      rop2Title: titleRef,
    }),
    createPlayer: (src) => {
      const el = {
        src,
        initialSrc: src,
        loop: false,
        volume: 1,
        plays: 0,
        pauses: 0,
        active: false,
        onended: null,
        onerror: null,
        play() {
          this.plays += 1;
          this.active = true;
          return Promise.resolve();
        },
        pause() {
          this.pauses += 1;
          this.active = false;
        },
      };
      players.push(el);
      return el;
    },
  });
  audio.mount();
  audio.noteGesture();

  const scope = {
    canvas: { dataset },
    window: { close: () => {} },
    setTimeout: () => {},
    location: { pathname: '/', assign: () => {} },
    rop2KeyLatch: { code: 0 },
    rop2TakeTouchPoint: () => null,
    rop2: { session: { gameFrameCount: 0, wait: null, mapId: 0 } },
    rop2Host: {
      audio,
      saves: {
        hasRunSave: () => false,
        peekRun: () => null,
        reloadTitleRun: () => {},
        loadItemRecord: () => false,
        saveItemRecord: () => false,
      },
      title: { unmount: () => {} },
    },
    rop2StartInFlight: false,
    rop2GameStarted: false,
    openRoP2CollectionHub: () => { hubRef.mount(); },
    openRoP2TitleOptions: async () => {},
    startRoP2Run: async () => {},
    projectRoP2RunRecord: () => ({}),
    insertCollectionItem: () => {},
    setCollSwitch: (v) => v,
  };

  const rop2Session = new Function(
    'scope',
    `with (scope) {\n${sessionDecl}\nreturn rop2Session;\n}`,
  )(scope);

  const catalog = makeEmptyCatalogContent();
  const hub = createRoP2CollectionHubAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    content: () => catalog,
    session: rop2Session,
  });
  hubRef = hub;

  const title = createRoP2TitleAdapter({
    publish: (k, v) => { dataset[k] = String(v); },
    assets: () => ({}),
    session: rop2Session,
  });
  titleRef = title;
  scope.rop2Host.title = title;

  const liveActiveSrcs = () => players.filter((p) => p.active).map((p) => path.posix.basename(p.initialSrc));

  // Reach CharMenu, run hide/show + two CheckPlayBGM frames to start handle A:
  title.mount();
  for (let g = 0; g < 120 && title.status().phase !== 'title'; g += 1) title.tick(50);
  for (let g = 0; g < 20 && title.status().phase !== 'menu'; g += 1) {
    title.handleKey('OK');
    title.tick(50);
  }
  assert.equal(title.status().phase, 'menu');
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  for (let g = 0; g < 10 && title.status().startSel !== 3; g += 1) title.handleKey('down');
  title.handleKey('OK');
  hub.handleKey('down');
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'char');

  assert.equal(audio.suspend(), true);
  assert.equal(audio.resume(), true);
  audio.handle({ type: 'bgmCheck' });
  audio.handle({ type: 'bgmCheck' });
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg']);
  const handleA = players.find((p) => p.active);
  assert.ok(handleA);

  // CLR/CLR/CLR back to MenuFrame_OnMsgOpen (loads handle B without stopping A):
  hub.handleKey('CLR');
  hub.handleKey('CLR');
  title.handleKey('CLR');
  assert.equal(title.status().phase, 'menu');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg'], 'beforeHide keeps handle A audible');
  assert.equal(handleA.pauses, 0);

  // 1. Hide before first MenuFrame_Render targets handle B only; handle A stays audible while hidden:
  assert.equal(audio.suspend(), true);
  assert.deepEqual(
    liveActiveSrcs(),
    ['b547cbbe.ogg'],
    'MainFrame_HideNotify -> StopBgmSound(B) -> AudioBridge.stopMusic @0x3bf34 keeps unmatched handle A audible while hidden',
  );
  assert.equal(handleA.pauses, 0);

  // 2. Show on MenuFrame (MainFrame_Null + ResumeSound(B)) keeps handle A audible without starting B yet:
  const countBeforeShow = players.length;
  assert.equal(audio.resume(), true);
  assert.deepEqual(
    liveActiveSrcs(),
    ['b547cbbe.ogg'],
    'MainFrame_ShowNotify -> ResumeSound(B) -> AudioBridge.resumeMusic @0x3beb4 keeps unmatched handle A audible immediately after show',
  );
  assert.equal(handleA.pauses, 0);
  assert.equal(players.length, countBeforeShow, 'ShowNotify on MenuFrame mints no replacement player yet');

  // 3. First resumed MenuFrame_Render + timerCB CheckPlayBGM plays B and releases A once:
  title.tick(50);
  audio.handle({ type: 'bgmCheck' });
  assert.equal(handleA.pauses, 1, 'MenuFrame_Render SM_PlayBg(1) -> AudioBridge.playMusic(B) @0x3bc3c releases handle A');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg']);
  const handleB = players.find((p) => p.active);
  assert.notEqual(handleB, handleA, 'handle B is a distinct replacement player');
  assert.equal(handleB.plays, 1);
  assert.equal(handleB.loop, true);

  // 4. Repeat reachable setup to verify stop+free (res_freeBGMSound) on unmatched handle D also preserves audible handle C:
  title.handleKey('OK'); // enter StartMenu (stops matching handle B)
  assert.deepEqual(liveActiveSrcs(), []);
  for (let g = 0; g < 10 && title.status().startSel !== 3; g += 1) title.handleKey('down');
  title.handleKey('OK');
  hub.handleKey('down');
  hub.handleKey('OK');
  assert.equal(hub.status().view, 'char');
  assert.equal(audio.suspend(), true);
  assert.equal(audio.resume(), true);
  audio.handle({ type: 'bgmCheck' });
  audio.handle({ type: 'bgmCheck' });
  const handleC = players.find((p) => p.active);
  assert.ok(handleC);
  assert.notEqual(handleC, handleB);

  hub.handleKey('CLR');
  hub.handleKey('CLR');
  title.handleKey('CLR'); // MenuFrame_OnMsgOpen loads handle D while handle C plays
  assert.equal(title.status().phase, 'menu');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg']);

  // Enter StartMenu before MenuFrame_Render: MenuFrame_selectMainMenu @0x638ac -> res_freeBGMSound(D):
  title.handleKey('OK');
  assert.equal(title.status().phase, 'start');
  assert.deepEqual(
    liveActiveSrcs(),
    ['b547cbbe.ogg'],
    'res_freeBGMSound(D) -> FreeBGMSound @0x71428 -> AudioBridge.freeMusic @0x3baa0 leaves unmatched handle C audible',
  );
  assert.equal(handleC.pauses, 0);

  // Hide/show on StartMenu with _pBgmClip == NULL also leaves orphan handle C audible:
  assert.equal(audio.suspend(), true);
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg']);
  assert.equal(audio.resume(), true);
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg']);
  assert.equal(handleC.pauses, 0);

  // Returning CLR -> MenuFrame_OnMsgOpen (loads handle E) -> MenuFrame_Render plays E and finally releases C:
  title.handleKey('CLR');
  assert.equal(title.status().phase, 'menu');
  assert.equal(handleC.pauses, 0);
  title.tick(50);
  assert.equal(handleC.pauses, 1, 'playing handle E finally releases orphan handle C');
  assert.deepEqual(liveActiveSrcs(), ['b547cbbe.ogg']);
});

test('S16-01 production app.js: visibilitychange hide/show after CharMenu -> CLR/CLR/CLR before next scheduled MenuFrame_Render retains live BGM 0', { timeout: 120000 }, async () => {
  const rawContent = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
  const rawManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/manifest.json'), 'utf8'));
  const imageDims = new Map(rawManifest.images.map((img) => [img.src, [img.width, img.height]]));
  const dimsFor = (src) => {
    if (imageDims.has(src)) return imageDims.get(src);
    for (const [key, dim] of imageDims) {
      if (String(src).endsWith(key) || String(key).endsWith(String(src))) return dim;
    }
    return [8, 8];
  };

  const elements = new Map();
  class FakeContext {
    constructor() {
      this.fillStyle = ''; this.strokeStyle = ''; this.globalAlpha = 1; this.lineWidth = 1;
      this.textAlign = ''; this.font = ''; this.imageSmoothingEnabled = false;
    }
    save() {} restore() {} beginPath() {} rect() {} clip() {} translate() {} scale() {} arc() {}
    fill() {} strokeRect() {} fillRect() {} drawImage() {} fillText() {} putImageData() {}
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
    createImageData(w, h) { return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }; }
  }
  class FakeElement {
    constructor(id) {
      this.id = id; this.children = []; this.listeners = new Map(); this.hidden = false;
      this.disabled = false; this.textContent = ''; this.innerHTML = ''; this.parentNode = null; this.dataset = {};
    }
    setAttribute() {} getAttribute() { return null; }
    append(...nodes) { for (const n of nodes) { if (n == null) continue; n.parentNode = this; this.children.push(n); } }
    addEventListener(kind, fn) { if (!this.listeners.has(kind)) this.listeners.set(kind, []); this.listeners.get(kind).push(fn); }
    getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
  }
  class FakeCanvas extends FakeElement {
    constructor() { super('game'); this.width = 240; this.height = 400; this.context2d = new FakeContext(); this.context2d.canvas = this; }
    getContext() { return this.context2d; }
  }

  const canvas = new FakeCanvas();
  const docListeners = new Map();
  const store = new Map();
  const rafCallbacks = [];
  const audioPlayers = [];
  const doc = {
    getElementById: (id) => {
      if (id === 'game') return canvas;
      if (!elements.has(id)) elements.set(id, new FakeElement(id));
      return elements.get(id);
    },
    createElement: (tag) => (tag === 'canvas' ? new FakeCanvas() : new FakeElement(tag)),
    createTextNode: (text) => ({ text, parentNode: null }),
    addEventListener: (kind, fn) => {
      if (!docListeners.has(kind)) docListeners.set(kind, []);
      docListeners.get(kind).push(fn);
    },
    hidden: false,
    querySelector: () => null,
    exitFullscreen: () => Promise.resolve(),
    fullscreenElement: null,
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };

  const origNow = Date.now;
  let wall = origNow();
  Date.now = () => wall;
  try {
    globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
    globalThis.document = doc;
    globalThis.window = { addEventListener: () => {}, close: () => {} };
    globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
    globalThis.localStorage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    };
    globalThis.fetch = async (url) => {
      const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
      const local = path.join(ROOT, 'public', pathname.replace(/^\/+/, ''));
      if (pathname.endsWith('/content.json')) {
        return { ok: true, status: 200, json: async () => rawContent };
      }
      let data;
      try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
      return {
        ok: true,
        status: 200,
        json: async () => JSON.parse(data.toString('utf8')),
        arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      };
    };
    globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
    globalThis.Image = class {
      constructor() { this.width = 0; this.height = 0; this.onload = null; this.onerror = null; }
      set src(v) {
        const [w, h] = dimsFor(v);
        this.width = w; this.height = h;
        queueMicrotask(() => this.onload?.());
      }
    };
    globalThis.Audio = class {
      constructor(src) {
        this.src = src;
        this.initialSrc = src;
        this.loop = false;
        this.volume = 1;
        this.plays = 0;
        this.pauses = 0;
        this.active = false;
        this.onended = null;
        this.onerror = null;
        audioPlayers.push(this);
      }
      pause() {
        this.pauses += 1;
        this.active = false;
      }
      play() {
        this.plays += 1;
        this.active = true;
        return Promise.resolve();
      }
    };

    await import('../src/app.js');
    let now = 1000;
    const pump = async (n) => {
      for (let i = 0; i < n; i += 1) {
        const pending = rafCallbacks.splice(0, rafCallbacks.length);
        now += 60;
        wall += 60;
        for (const cb of pending) cb(now);
        await new Promise((done) => setTimeout(done, 0));
      }
    };
    const key = (k) => {
      const ev = { key: k, target: null, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    };
    const fireVisibility = (hidden) => {
      doc.hidden = hidden;
      for (const fn of docListeners.get('visibilitychange') ?? []) fn();
    };
    const poll = async (cond, label) => {
      for (let i = 0; i < 200; i += 1) {
        if (cond()) return;
        await pump(2);
      }
      throw new Error(`timed out waiting for ${label} (phase=${canvas.dataset.rop2TitlePhase} view=${canvas.dataset.rop2CollectionView} bgm=${canvas.dataset.rop2AudioBgm})`);
    };
    const activeSrcs = () => audioPlayers.filter((p) => p.active).map((p) => path.posix.basename(p.initialSrc));

    // Boot -> Title -> Main Menu -> Start -> Collection -> CharMenu (row 1):
    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    await poll(() => canvas.dataset.rop2TitlePhase === 'menu', 'main menu');
    key('Enter');
    await poll(() => canvas.dataset.rop2TitlePhase === 'start', 'start menu');
    assert.deepEqual(activeSrcs(), []);

    for (let i = 0; i < 8 && canvas.dataset.rop2TitleSel !== 'start:3'; i += 1) {
      key('ArrowDown');
      await pump(1);
    }
    key('Enter');
    await poll(() => canvas.dataset.rop2CollectionView === 'main', 'collection hub main');
    key('ArrowDown');
    await pump(1);
    key('Enter');
    await poll(() => canvas.dataset.rop2CollectionView === 'char', 'collection char view');

    // CharMenu hide/show + two timer slices start BGM 0 on handle A:
    fireVisibility(true);
    fireVisibility(false);
    await poll(() => activeSrcs().length === 1, 'CharMenu BGM 0 active');
    assert.deepEqual(activeSrcs(), ['b547cbbe.ogg']);
    const charMenuPlayer = audioPlayers.find((p) => p.active);
    assert.ok(charMenuPlayer);
    assert.equal(charMenuPlayer.pauses, 0);

    // Send CLR/CLR/CLR between scheduled frames (no pump) -> MenuFrame_OnMsgOpen loads handle B:
    key('Escape');
    key('Escape');
    key('Escape');
    assert.equal(canvas.dataset.rop2TitlePhase, 'menu');
    assert.deepEqual(activeSrcs(), ['b547cbbe.ogg'], 'beforeHide keeps CharMenu handle A active');
    assert.equal(charMenuPlayer.pauses, 0);

    // Hide before the next 50ms scheduled render (rop2OnAppHide -> audio.suspend()):
    fireVisibility(true);
    assert.equal(canvas.dataset.rop2Hidden, '1');
    assert.deepEqual(activeSrcs(), ['b547cbbe.ogg'], 'hidden keeps CharMenu handle A active');
    assert.equal(charMenuPlayer.pauses, 0);

    // Show (rop2OnAppShow -> audio.resume()):
    fireVisibility(false);
    assert.equal(canvas.dataset.rop2Hidden, '0');
    assert.deepEqual(activeSrcs(), ['b547cbbe.ogg'], 'immediately shown keeps CharMenu handle A active');
    assert.equal(charMenuPlayer.pauses, 0);

    // Pump the next scheduled frame (MenuFrame_Render + timerCB CheckPlayBGM):
    await pump(2);
    assert.equal(charMenuPlayer.pauses, 1, 'resumed MenuFrame_Render releases handle A');
    assert.deepEqual(activeSrcs(), ['b547cbbe.ogg']);
    const replacement = audioPlayers.find((p) => p.active);
    assert.notEqual(replacement, charMenuPlayer, 'resumed MenuFrame_Render starts replacement handle B');
    assert.equal(replacement.plays, 1);
    assert.equal(replacement.loop, true);
  } finally {
    Date.now = origNow;
  }
});
