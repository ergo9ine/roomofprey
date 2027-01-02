// Consolidated unit suite (23 source files): tests/unit/rop1/rop1-vm-host-p6.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { isRoomIdle } from '../../../src/packs/rop1/application/player-actions.js';
import { ROP2_PACK, ROP3_PACK } from '../../../src/game/registry.js';
import { decodeFunctionChunk, parseConditionChunk } from '../../../src/platform/classic/script.js';
import { getSwitchEvent } from '../../../src/platform/classic/state.js';
import { GameSession, TIMER_EVENT_BIT as __imp_3_TIMER_EVENT_BIT, TIMER_EVENT_CHUNK } from '../../../src/packs/rop1/application/vm.js';
import { createMiniGameController } from '../../../src/packs/rop1/presentation/minigames/controller.js';
import { MiniGameSession } from '../../../src/packs/rop1/domain/minigames/session.js';
import { createSteamVisual, paintSteamImageAlpha, steamVisualAdvanceAfterPaint } from '../../../src/packs/rop1/domain/minigames/steam.js';
import { mountMiniGame } from '../../../src/packs/rop1/presentation/minigames/view.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { RoP3GameSession } from '../../../src/packs/rop3/application/vm.js';
import { RoP4GameSession } from '../../../src/packs/rop4/application/vm.js';
import { createBitmapFont } from '../../../src/platform/classic/font.js';
import { describeNativeMenuDraw } from '../../../src/packs/rop1/presentation/render/native-menu.js';
import { createRecordingAdapter, helpPlan, optionsPlan, paintPlan } from '../../../src/packs/rop1/presentation/render/native-secondary-menu.js';
import { composeStartupSplashFrame, validateStartupSplashDecoded, validateStartupSplashItems } from '../../../src/packs/rop1/presentation/render/native-startup-splash.js';
import { HEADING_CONFIRM, nogameNotebookOps, NOTEBOOK_CONFIRM } from '../../../src/packs/rop1/presentation/render/native-title-menu.js';
import { Renderer } from '../../helpers/legacy-canvas2d-renderer.js';
import { planTitleDrawList } from '../../../src/platform/classic/scene-plan.js';
import { layoutText } from '../../../src/platform/classic/text.js';
import { TITLE_FRAME_COUNT, TITLE_PROMPT, TITLE_VERSION, titleDrawList, titleLayout } from '../../../src/packs/rop1/presentation/render/title.js';
import { viewportGeometry } from '../../../src/platform/classic/viewport.js';
import { groupChildren, loadManifest } from '../../../src/resources/assets.js';
import { getProfileName, loadCatalogs } from '../../../src/resources/catalogs.js';
import { getRtcm } from '../../../src/resources/native-menu-text.js';
import { directionParts, loadSprites, safeDirectionParts } from '../../../src/resources/sprites.js';
import { choiceTabAvailable, createNativeMenu } from '../../../src/packs/rop1/presentation/ui/native-menu.js';
import { CANCEL_GLYPH, CANCEL_ZONE, cancelGlyphOf, cancelZoneOf, createOptionsMenu, isCancelTouch, LOGICAL_HEIGHT, LOGICAL_WIDTH, OPTION_GEOMETRY, optionApplyIntents, optionGeometryOf, optionRowY, optionRowZone, optionSelectedLeft, optionsTouch } from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import * as model from '../../../src/packs/rop1/presentation/ui/native-secondary-menu.js';
import { createStartupSplash, SPLASH_CADENCE_MS, SPLASH_COUNTER_LIMIT, splashTickDue } from '../../../src/packs/rop1/presentation/ui/native-startup-splash.js';
import { createAudioOwner } from '../../../src/packs/rop1/adapters/audio.js';
import { createRop1HostContext, disposeRop1HostContext, makeStubCtx, readRop1HostLaneSources, readRop1HostSources } from '../../helpers/rop1-host-test-harness.js';
import { extractHostFunctions, readRop1HostSources as readAuditHostSources } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createSoftwareCanvas, sha } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../../../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { runEntryPixelAudit } from '../../../tools/rop-audit/rop1-entry-pixel-cpu-audit.mjs';
import { mainframeCommands } from '../../../tools/rop-audit/rop1-mainframe-cpu-audit.mjs';
import { readReviewedNative } from '../../../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { extractRoomHost, loadRoomModules, makeRecordingRenderer, makeRoomHost } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { runSpriteBankAudit, spriteBankCommands, verifySpriteNative } from '../../../tools/rop-audit/rop1-sprite-bank-cpu-audit.mjs';
import { spriteClipCommands } from '../../../tools/rop-audit/rop1-sprite-clip-cpu-audit.mjs';
import { createRasterMiniEnvironment } from '../../../tools/rop-audit/rop1-ui-cpu-audit.mjs';
import { guardHolds } from '../../fixtures/rop1-routes/guards.mjs';
import { dispatchOptions, endingSites, GATE_CODES, itemGranters, loadWorld, MINIGAME_SUCCESS_FLAGS, needsOfFunc, producersOf, refsToFunc, starterInventory, TIMER_EVENT_BIT as __imp_0_TIMER_EVENT_BIT } from '../../fixtures/rop1-routes/lib.mjs';
import { isTimeoutTerminalSnap } from '../../headless/fresh-ending0-route.mjs';
import { isEnding8TimeoutTerminalSnap } from '../../headless/fresh-ending8-route.mjs';
import { parse as __imp_1_parse } from 'acorn';
import { parse as __imp_2_parse } from 'espree';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs, { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path, { resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

// --- tests/rop1-sprite-bank-gamma.test.js ---
await __suiteDescribe("rop1-sprite-bank-gamma", async () => {
const ROOT = resolve(__TESTS_DIR, '..');
const execute = (s, opcode, operands) => s.execute({ id: 0, pc: 0 },
  { opcode, offset: 0, operands: Uint8Array.from(operands) });

// The CPU audit boots the original ARM artifact and renders 54+ software-canvas
// frames (the approved sprite-1 bank draws real art), so it needs a longer
// per-test budget than the runner default; the assertions are unchanged.
test('original ARM effect-bank lifetime18 draws and map0/3/105 entry36 frames match with independent negative controls', { timeout: 900_000 }, async () => {
  const output = resolve(mkdtempSync(resolve(tmpdir(), 'rop1-sprite-bank-')), 'audit.json');
  const result = await runSpriteBankAudit(ROOT, output);
  assert.equal(result.bank.rows.length, 18);
  // Approved ROP1-B12 (S03-05) / ROP1-B74 (S19-01). SS_LoadSprite 0x5db50..0x5db78
  // fills _imgEffect only for s/RMES0. SS_DrawSpriteFrame 0x5d3e0..0x5d414 then
  // blits that bank when r0 is _sprEvt+4, and MI_DrawImage 0x5264c (via the miss
  // at 0x5d358) when the sprite is the MI group from MI_LoadImageAll 0x52400.
  // different_pixels is the port against that corrected ARM frame.
  // apk_different_pixels is the raw shared-bank frame, which still matches
  // effect 0 and differs for effect 1.
  const shared = result.bank.rows.filter(r => !r.approved_own_bank);
  const own = result.bank.rows.filter(r => r.approved_own_bank);
  const bankApproved = result.bank.rows.filter(r => r.approved_rop1_b74);
  assert.equal(shared.length, 9);
  assert.equal(own.length, 9);
  assert.equal(bankApproved.length, 9);
  assert.ok(bankApproved.every(r => r.image_bank === 1 && r.apk_different_pixels > 0));
  assert.deepEqual(own.map(r => r.different_pixels), [0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(own.every(r => r.apk_different_pixels > 0));
  assert.ok(shared.every(r => r.different_pixels === 0 && r.apk_different_pixels === 0));
  assert.deepEqual(result.bank.own_effect_bank_ids, [1, 1, 1, 1, 1, 1, 1, 1, 1]);
  assert.equal(result.entry.rows.length, 36);
  const entryOwn = result.entry.rows.filter(r => r.painted_effect?.id === 1);
  const entryOther = result.entry.rows.filter(r => r.painted_effect?.id !== 1);
  assert.equal(entryOwn.length, 15);
  assert.deepEqual(entryOwn.map(r => r.different_pixels), Array(15).fill(0));
  assert.ok(entryOwn.every(r => r.painted_effect.imageBankId === 1
    && r.effect_sprite_id === 1 && r.effect_image_bank === 1 && r.apk_different_pixels > 0));
  assert.equal(entryOther.length, 21);
  // Approved ROP1-B268 (S04-01, round 25): map-3 entry frames 9/10 land on
  // title fade counters 21/20; the port fades the badge/left-divider while the
  // APK keeps them opaque, so those two rows differ by the banner box only.
  assert.ok(entryOther.filter(r => !r.approved_rop1_b268).every(r => r.different_pixels === 0 && r.apk_different_pixels === 0));
  assert.deepEqual(entryOther.filter(r => r.approved_rop1_b268)
    .map(r => `${r.supplied_map}:${r.frame}:${r.different_pixels}:${r.apk_different_pixels}`),
    ['3:9:126:0', '3:10:126:0']);
  const displaced = result.bank.controls.filter(r => r.control === 'displaced-+17+11');
  assert.equal(displaced.length, 3);
  assert.ok(displaced.every(r => r.different_pixels > 0 && r.reference === 'corrected'));
  assert.ok(result.bank.controls.filter(r => r.control !== 'displaced-+17+11').every(r => r.different_pixels > 0));
  const entryShift = result.entry.rows.filter(r => r.displaced_control);
  assert.equal(entryShift.length, 1);
  assert.ok(entryShift[0].displaced_control.different_pixels > 0 && entryShift[0].different_pixels === 0);
  assert.deepEqual(result.entry.own_effect_bank_ids, Array(15).fill(1));
  // Approved ROP1-B140 (S09-01, commit 6eaa748f4): opening framed-dialogue
  // birth frames (0:11 and 105:10) suppress EventMgr_drawDnArrow's 23-pixel
  // continue arrow at (219,377) until pageFullyRevealed; s/RMES1 contributes
  // 1647 pixels and the suppressed birth arrow contributes 23 pixels (1670 vs APK).
  assert.deepEqual(result.entry.no_birth_arrow_skips, [{ x: 219, y: 377 }, { x: 219, y: 377 }]);
  assert.deepEqual(result.entry.rows.filter(r => r.approved_rop1_b140)
    .map(r => `${r.supplied_map}:${r.frame}:${r.different_pixels}:${r.apk_birth_arrow_pixels}:${r.apk_different_pixels}`),
    ['0:11:0:23:1670', '105:10:0:23:1670']);
  assert.ok(result.entry.rows.filter(r => !r.approved_rop1_b140).every(r => r.apk_birth_arrow_pixels === 0));
  // 28440 + 252 (126 banner pixels on each of 3:9/3:10) per Approved ROP1-B268.
  assert.equal(result.gamma_control.rows.filter(r => r.supplied_map === 3).reduce((n, r) => n + r.different_pixels, 0), 28692);
  assert.equal(result.native_artifacts_unchanged, true);
  const native = JSON.parse(readFileSync(result.native_artifacts[0].path));
  const wrongApk = structuredClone(native); wrongApk.apk_sha256 = '0'.repeat(64);
  assert.throws(() => verifySpriteNative(ROOT, wrongApk, spriteBankCommands()));
  const wrongCommands = spriteBankCommands(); wrongCommands.find(c => c.call === 'EventMgr_onFunctions').args[1].token_hex = '0001';
  assert.throws(() => verifySpriteNative(ROOT, native, wrongCommands));
});

test('bank state survives snapshot/continuation, releases with completed mode0, and remains Pack1-only', async () => {
  const m = await loadRoomModules(ROOT), fresh = pack => {
    const s = new m.core.GameSession({ ...m.originalContext, ...(pack ? { gamePack: { id: pack } } : {}) });
    s.loadMap(105);
    // Handler/continuation seam: exclude the original C0 queue, which
    // legitimately loads a new ID1 as soon as mode0 resumes its script.
    // The separate36-frame CPU comparison executes genuine C0 unchanged.
    s.funcQueue = []; s.wait = null; return s;
  };
  const s = fresh();
  // Approved ROP1-B12 (S03-05) / ROP1-B74 (S19-01): SS_LoadSprite 0x5db50..0x5db78
  // would leave sprite 1 on a null or retained RMES0 bank. imageBankId follows the loaded effect id.
  execute(s, 15, [1, 1]); assert.equal(s.effectSprite.imageBankId, 1);
  execute(s, 15, [0, 1]); execute(s, 15, [1, 1]);
  assert.equal(s.snapshot().effectSprite.imageBankId, 1);
  const snapshot = s.snapshot(); snapshot.effectSprite.imageBankId = null;
  assert.equal(s.effectSprite.imageBankId, 1, 'Snapshot never mutates live bank');
  const restored = m.core.GameSession.deserialize(s.serialize(), m.originalContext);
  assert.equal(restored.effectSprite.imageBankId, 1);
  execute(restored, 15, [1, 1]); assert.equal(restored.effectSprite.imageBankId, 1);
  execute(restored, 21, [0, 0]);
  for (let n = 0; n < 8; n++) restored.didRender();
  restored.releaseFinishedSprite(); assert.equal(restored.effectSprite, null);
  execute(restored, 15, [1, 1]); assert.equal(restored.effectSprite.imageBankId, 1);
  restored.enterMap(8); assert.equal(restored.effectSprite, null);
  execute(restored, 15, [1, 1]); assert.equal(restored.effectSprite.imageBankId, 1);
  for (const pack of [2, 3, 4]) {
    const other = fresh(pack); execute(other, 15, [0, 1]); execute(other, 15, [1, 1]);
    assert.equal(Object.hasOwn(other.effectSprite, 'imageBankId'), false);
  }
});

test('GBM bounds skip is explicit and cannot hide holes in ordinary image banks', () => {
  const env = createSoftwareCanvas(ROOT);
  try {
    const r = new Renderer(env.createCanvas(240, 400)), im = env.createCanvas(1, 1);
    im.getContext('2d').fillStyle = '#fff'; im.getContext('2d').fillRect(0, 0, 1, 1);
    const parts = [{ image: 8, x: 0, y: 0 }, { image: 0, x: 2, y: 3 }];
    assert.throws(() => r.drawSpriteParts([im], parts, 0, 0), /missing/);
    r.drawSpriteParts([im], parts, 0, 0, 1, false, true);
    assert.equal(r.ctx.getImageData(2, 3, 1, 1).data[3], 255);
    assert.equal(r.ctx.getImageData(0, 0, 1, 1).data[3], 0);
    assert.throws(() => r.drawSpriteParts([undefined], [{ image: 0, x: 0, y: 0 }], 0, 0, 1, false, true), /missing/);
  } finally { env.restore(); }
});

test('native PNG gamma option belongs only to opted-in Pack1 map sprites', async () => {
  const env = createSoftwareCanvas(ROOT);
  try {
    const r = new Renderer(env.createCanvas(240, 400)), calls = [];
    r.loadImage = async (url, format, opts) => {
      calls.push({ url, opts }); return env.createCanvas(1, 1);
    };
    const map = { background: { url: 'bg', format: 'png' }, mapW: 240, mapH: 296,
      sprites: [{ images: [{ url: 'sprite', format: 'png' }], parts: [], x: 0, y: 0 }], markers: [] };
    for (const native of [false, true]) {
      calls.length = 0;
      await r.resolveSceneAssets({ map: { ...map, nativePngGamma: native } });
      assert.equal(calls.find(c => c.url === 'sprite').opts.discardGamma, native);
      assert.equal(calls.find(c => c.url === 'bg').opts, undefined, 'Background policy stays unchanged');
    }
  } finally { env.restore(); }
});
});

// --- tests/rop1-sprite-lcd-clip.test.js ---
await __suiteDescribe("rop1-sprite-lcd-clip", async () => {
const root = resolve(__TESTS_DIR, '..');
function fixture(run) {
  const env = createSoftwareCanvas(root);
  try {
    const canvas = env.createCanvas(240,400), renderer = new Renderer(canvas);
    const image = (w,h,color) => { const c = env.createCanvas(w,h), ctx = c.getContext('2d'); ctx.fillStyle=color; ctx.fillRect(0,0,w,h); return c; };
    const background = image(206,206,'#000'), part = image(2,2,'#fff');
    const sprite = { nativeLcdClip:true, x:0, y:206, parts:[{image:0,x:0,y:0}] };
    const paint = (s = sprite, options = {}) => { renderer.clear(); renderer.paintMap(viewportGeometry(206,206),background,[[part]],[s],[],options); };
    const pixel = (x,y) => [...canvas.getContext('2d').getImageData(x,y,1,1).data];
    run({renderer,background,part,sprite,paint,pixel});
  } finally { env.restore(); }
}
test('Placed sprite stays clipped to the room rect at rest (ROP1-B380); legacy shapes match', () => fixture(({sprite,paint,pixel}) => {
  paint(); assert.deepEqual(pixel(17,303),[0,0,0,255]);
  paint({...sprite,nativeLcdClip:false}); assert.deepEqual(pixel(17,303),[0,0,0,255]);
  const {nativeLcdClip,...legacy} = sprite; paint(legacy); assert.deepEqual(pixel(17,303),[0,0,0,255]);
}));
test('LCD sprite opt-in does not widen cursor clipping or move background clipping', () => fixture(({paint,pixel,part,renderer,background}) => {
  paint({nativeLcdClip:true,x:0,y:206,parts:[]},{cursor:{kind:'sprite',images:[part],parts:[{image:0,x:0,y:0}],x:0,y:206}});
  assert.deepEqual(pixel(17,303),[0,0,0,255]);
  // A displaced room background still cannot leak beyond the still show rect.
  renderer.clear(); const geometry = {...viewportGeometry(206,206),originY:98};
  background.getContext('2d').fillStyle='#fff'; background.getContext('2d').fillRect(0,0,206,206);
  renderer.paintMap(geometry,background,[],[],[],{});
  assert.deepEqual(pixel(17,302),[255,255,255,255]); assert.deepEqual(pixel(17,303),[0,0,0,255]);
}));
test('Pack1 focus keeps the clipped sprite margin black in hold, spot, and cancel phases (ROP1-B380)', () => fixture(({paint,pixel,part}) => {
  // Each phase uses radius60 (hold counter0, spot, cancel counter5) with the
  // focus centre at world (59,206) -> screen (76,303), so the margin pixel
  // (17,303) at distance59 sits on the alpha-200 band (DM_MaskShape 0x3473c
  // LCD extents, band 0x34a30). Sprite checks stay black under both flags
  // (B380 sprite clip); the LCD cursor edge below distinguishes the masks.
  for (const focusSpot of [
    { phase:'hold', counter:0, x:59, y:206 },
    { phase:'spot', x:59, y:206 },
    { phase:'cancel', counter:5, x:59, y:206 },
  ]) {
    paint(undefined,{focusSpot,nativeFocusLcdClip:true});
    assert.deepEqual(pixel(17,303),[0,0,0,255],`${focusSpot.phase} sprite LCD`);
    paint(undefined,{focusSpot});
    assert.deepEqual(pixel(17,303),[0,0,0,255],'sprite clipped before the map-only mask (B380)');
    paint(undefined,{focusSpot,nativeFocusLcdClip:false});
    assert.deepEqual(pixel(17,303),[0,0,0,255],'explicit legacy mask; sprite clipped (B380)');
    // Independent LCD cursor pixel in the margin (not clipped by B380):
    // full-LCD mask dims it to the band, room mask leaves it white.
    const empty={nativeLcdClip:true,x:0,y:206,parts:[]};
    const cursor={kind:'sprite',images:[part],parts:[{image:0,x:0,y:0}],x:0,y:206};
    paint(empty,{focusSpot,nativeFocusLcdClip:true,nativeCursorBoundary:true,cursor});
    assert.deepEqual(pixel(17,303),[48,52,48,255],`${focusSpot.phase} cursor dimmed by LCD mask`);
    paint(empty,{focusSpot,nativeFocusLcdClip:false,nativeCursorBoundary:true,cursor});
    assert.deepEqual(pixel(17,303),[255,255,255,255],`${focusSpot.phase} cursor white under room mask`);
  }
}));
test('Clipped sprite margin stays black under LCD focus edge bands (ROP1-B380)', () => fixture(({paint,pixel,part}) => {
  // Original band alpha=200 at distance59 inside radius60, but the sprite
  // margin pixel is already clipped to the room rect, so it stays black.
  const focusSpot={phase:'hold',counter:0,x:59,y:206};
  paint(undefined,{focusSpot,nativeFocusLcdClip:true});
  assert.deepEqual(pixel(17,303),[0,0,0,255]);
  paint(undefined,{focusSpot});
  assert.deepEqual(pixel(17,303),[0,0,0,255]);
  // Same geometry, LCD cursor proves the mask distinction the sprite
  // black alone cannot: [48,52,48] under LCD, [255,255,255] under room.
  const empty={nativeLcdClip:true,x:0,y:206,parts:[]};
  const cursor={kind:'sprite',images:[part],parts:[{image:0,x:0,y:0}],x:0,y:206};
  paint(empty,{focusSpot,nativeFocusLcdClip:true,nativeCursorBoundary:true,cursor});
  assert.deepEqual(pixel(17,303),[48,52,48,255]);
  paint(empty,{focusSpot,nativeFocusLcdClip:false,nativeCursorBoundary:true,cursor});
  assert.deepEqual(pixel(17,303),[255,255,255,255]);
}));
test('LCD focus opt-in does not widen the cursor or cover rendering', () => fixture(({paint,pixel,part}) => {
  const focusSpot={phase:'spot',spotX:0,spotY:206,x:0,y:206};
  paint({nativeLcdClip:true,x:0,y:206,parts:[]},{focusSpot,nativeFocusLcdClip:true,
    cursor:{kind:'sprite',images:[part],parts:[{image:0,x:0,y:0}],x:0,y:206}});
  assert.deepEqual(pixel(17,303),[0,0,0,255]);
  paint(undefined,{covered:true,focusSpot,nativeFocusLcdClip:true});
  assert.deepEqual(pixel(17,303),[0,0,0,255]);
}));
test('persistent cover and caller-owned clip remain authoritative over ordinary sprites', () => fixture(({paint,pixel,renderer}) => {
  paint(undefined,{covered:true}); assert.deepEqual(pixel(17,303),[0,0,0,255]);
  renderer.ctx.save(); renderer.ctx.beginPath(); renderer.ctx.rect(0,0,240,303); renderer.ctx.clip();
  paint(); assert.deepEqual(pixel(17,303),[0,0,0,255]); renderer.ctx.restore();
}));
test('failed flipped-background and sprite paints restore every owned context', () => fixture(({paint,renderer}) => {
  const ctx=renderer.ctx,save=ctx.save.bind(ctx),restore=ctx.restore.bind(ctx),draw=ctx.drawImage.bind(ctx);
  let depth=0,calls=0,failAt=0;
  ctx.save=()=>{depth++;save();};ctx.restore=()=>{depth--;restore();};
  ctx.drawImage=(...args)=>{if(calls++===failAt)throw new Error('fixture decode failure');return draw(...args);};
  assert.throws(()=>paint(undefined,{flipH:true}),/fixture decode failure/);assert.equal(depth,0);
  calls=0;failAt=1;
  assert.throws(()=>paint(),/fixture decode failure/);assert.equal(depth,0);
}));
test('original packed path clips using framebuffer info, not a room rectangle', () => {
  const n = readReviewedNative(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')));
  const branch = (at,target) => { const w=n.read(at,4).readUInt32LE(); assert.equal(w>>>24,0xeb); assert.equal(at+8+((w<<8)>>8)*4,target); };
  branch(0x5d1b8,0x3f094); // special placed banks -> Gbm_DrawGbmImg
  branch(0x46818,0x31ca8); // GM_DrawImageMirrorClip565 -> DM_GET_FRAME_BUFFER_INFO
  branch(0x46884,0x3f698); // clip helper, supplied framebuffer extents
  assert.equal(n.read(0x31ce4,4).readUInt32LE(),0xe88400a0);
});
test('counter and sprite CPU plans contain real process calls and no state writes', () => {
  const n = readReviewedNative(readFileSync(resolve(root,'.analysis/rop4/native/libroomofprey1.arm32')));
  for (const [at,word] of [[0x4e408,0xe3530ffa],[0x4e40c,0xe2833001],[0x4e410,0xe5803000],
    [0x4e418,0xda000002],[0x4e420,0xe3a03000],[0x4e424,0xe5803000]])
    assert.equal(n.read(at,4).readUInt32LE(),word,`MainFrame compare-before-increment ${at.toString(16)}`);
  const counter = mainframeCommands();
  assert.equal(counter.filter(c=>c.call==='MainFrame_Process').length,1004);
  assert.equal(counter.filter(c=>c.read).length,6);
  assert.ok(counter.every(c=>!c.write && !c.frame));
  const clips = spriteClipCommands();
  assert.equal(clips.filter(c=>c.frame).length,36);
  assert.deepEqual(clips.filter(c=>c.call==='onMsgLoadMap').map(c=>c.args[0]),[20,107,115]);
  assert.ok(clips.every(c=>!c.write));
});
test('entry capture rejects missing, duplicate, fractional and out-of-range screenshot frames before any CPU work', async () => {
  const output=resolve(root,`scratch/invalid-entry-shot-${process.pid}-${Date.now()}.json`);
  for (const shotFrames of [[],[0,0],[-1],[12],[1.5],[NaN]])
    await assert.rejects(runEntryPixelAudit(root,output,{shotFrames}),/Invalid screenshot frames/);
});
});

// --- tests/rop1-startup-splash-cadence.test.js ---
await __suiteDescribe("rop1-startup-splash-cadence", async () => {
// Controlled actual host functions: clock/paint boundaries, not an APK replay.
const sectionRoot = resolve(__TESTS_DIR, '..');
const sectionCatalogs = loadCatalogs(JSON.parse(readFileSync(resolve(sectionRoot, 'public/assets/catalogs.json'), 'utf8')));
const sectionManifest = loadManifest(JSON.parse(readFileSync(resolve(sectionRoot, 'public/assets/manifest.json'), 'utf8')));
const sectionSprites = loadSprites(JSON.parse(readFileSync(resolve(sectionRoot, 'public/assets/sprites.json'), 'utf8')));
try { globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; } catch { /* storage seam unavailable */ }
function fixture(pack=1,start=100000){
 let now=start;const calls=[],pending=[],control={failCompose:false,failPresent:false,retireOnCompose:false,surface:null,titlePaints:[],titleResult:'painted',gateLive:true,onRender:null,menuPaints:0,rankingPaints:0};
 const splash=createStartupSplash({token:1});
 const docStub={createElement(tag){
   if(control.failCompose)throw new Error('compose failed');
   if(control.retireOnCompose)splash.retire();
   const sc=makeStubCtx(); sc.canvas={width:240,height:400};
   return {width:240,height:400,getContext:()=>sc};
 }};
 let c;
 const renderer={invalidate(){},present(){},async render(state){
   const phase=c.titleFrame;control.titlePaints.push(phase);
   if(control.onRender)await control.onRender();
   if(control.titleResult==='painted')control.surface='title-'+phase;
   return control.titleResult;
  },ctx:{save(){},restore(){},fillRect(x,y,w,h){assert.deepEqual([x,y,w,h],[0,0,240,400]);assert.equal(this.fillStyle,'#000000');control.surface='loader-black';},drawImage(){if(control.failPresent)throw new Error('present failed');calls.push(splash.counter);control.surface='splash-'+splash.counter;}}};
 c=createRop1HostContext({GAME_PACK:{id:pack},session:{gamePack:{id:pack}},request:1,screen:'splash',splash,splashArt:{ea:{width:10,height:10},mobile:{width:10,height:10}},splashTitleReady:false,
  lastSplashTick:0,lastTick:0,lastPlaytimeTick:0,appHidden:false,
  gameFrame:0,titleFrame:0,titleMenu:null,titleMount:null,rankingOverlay:null,pendingNativeTitleDismiss:null,pendingNativeTitleContinue:null,gate:{issue:()=>1,isCurrent:token=>control.gateLive&&token===1},
  manifest:sectionManifest,sprites:sectionSprites,catalogs:sectionCatalogs,linkedText:{},doc:docStub,renderer,
  paintTitleMenuOverlay:async()=>{control.menuPaints++;},
  paintRankingOverlay:async()=>{control.rankingPaints++;},
  dom:{startBtn:{disabled:true}},INSPECT:false,lastPanelSig:null,notify(){},syncChrome(){},
  performance:{now:()=>now},Date:{now:()=>now},gameTouchClock:()=>now,requestAnimationFrame:()=>1,
  ports:{createPlayer:(src)=>({src,readyState:4,currentTime:0,volume:1,play:()=>Promise.resolve(),pause(){},load(){},removeAttribute(){this.src='';}})},
  reportError:error=>{throw error;}});
 const draw=c.drawTitle;c.drawTitle=(...args)=>{const result=draw(...args);pending.push(result);return result;};
 return {c,splash,calls,control,flush:()=>Promise.all(pending.splice(0)),set:time=>{now=time;},paint:()=>c.commitSplashPaint(1),tick:time=>{now=time;c.frameLoop(time);},stale:()=>{control.gateLive=false;}};
}
for(const origin of [0,100000])test(`startup loader2/3 finishes on two Process ticks before HandsOn at ${origin}`,()=>{
 const f=fixture(1,origin);f.splash.loadWhat=2;f.c.lastSplashTick=origin;f.c.splashTitleReady=true;
 assert.equal(f.c.paintStartupLoader(1),'painted');assert.equal(f.control.surface,'loader-black');
 assert.equal(f.paint(),'not-ready');assert.equal(f.splash.presented,false);
 f.tick(origin+55);assert.equal(f.splash.loadWhat,3);assert.equal(f.c.gameFrame,1);assert.equal(f.control.surface,'loader-black');assert.deepEqual(f.calls,[]);
 f.tick(origin+110);assert.equal(f.splash.loadWhat,0);assert.equal(f.c.gameFrame,0);assert.equal(f.splash.counter,0);assert.equal(f.control.surface,'splash-0');
 f.tick(origin+165);assert.equal(f.splash.counter,1);
});
test('startup title loading keeps NullKey owner and black frame until its asset stage can finish',()=>{
 const f=fixture();f.splash.loadWhat=2;f.c.lastSplashTick=100000;
 f.tick(100055);f.tick(100110);assert.equal(f.splash.loadWhat,3);assert.equal(f.splash.presented,false);
 assert.equal(f.control.surface,'loader-black');assert.equal(f.c.screen,'splash');
 f.c.splashTitleReady=true;f.tick(100165);assert.equal(f.splash.loadWhat,0);assert.deepEqual(f.calls,[0]);
});
for(const anchor of [0,100000])for(const delta of [40,41,49,50,55])test(`first accepted paint at ${anchor} anchors actual RAF delta ${delta}`,()=>{
 const f=fixture(1,anchor);assert.equal(f.paint(),'painted');assert.equal(f.c.lastSplashTick,anchor);
 f.tick(anchor+delta);assert.equal(f.splash.counter,delta<50?0:1);assert.equal(f.calls.length,delta<50?1:2);
});
test('late preflight starts at its first successful paint, not earlier unpainted RAFs',()=>{
 const f=fixture();f.c.splashArt=null;f.tick(100055);f.tick(100110);assert.equal(f.splash.counter,0);
 f.set(100200);f.c.splashArt={ea:{width:10,height:10},mobile:{width:10,height:10}};assert.equal(f.paint(),'painted');assert.equal(f.c.lastSplashTick,100200);
 f.tick(100249);assert.equal(f.splash.counter,0);f.tick(100250);assert.equal(f.splash.counter,1);
});
for(const failure of ['failCompose','failPresent','retireOnCompose'])test(`failed/stale initial ${failure} cannot start the splash cadence`,()=>{
 const f=fixture();f.control[failure]=true;assert.equal(f.paint(),'stale');assert.equal(f.splash.presented,false);assert.equal(f.c.lastSplashTick,0);
});
test('a stale owner before composition cannot start the splash cadence',()=>{
 const f=fixture();f.stale();assert.equal(f.paint(),'not-ready');assert.equal(f.splash.presented,false);assert.equal(f.c.lastSplashTick,0);
});
test('repainting the same accepted splash does not move its first cadence anchor',()=>{
 const f=fixture();f.paint();f.set(100040);f.paint();assert.equal(f.c.lastSplashTick,100000);
 f.tick(100050);assert.equal(f.splash.counter,1);assert.equal(f.c.lastSplashTick,100050);
 f.set(100090);f.paint();assert.equal(f.c.lastSplashTick,100050);
});
for(const pack of [2,3,4,5,6])test(`Pack${pack} retains first-RAF anchor behavior`,()=>{
 const f=fixture(pack);f.paint();assert.equal(f.c.lastSplashTick,0);f.tick(100055);
 assert.equal(f.c.lastSplashTick,100055);assert.equal(f.splash.counter,0);f.tick(100105);assert.equal(f.splash.counter,1);
});

test('handoff retains the final accepted splash and first paints phase0 at the next due RAF',async()=>{
 const f=fixture();f.paint();f.c.splashTitleReady=true;
 for(let tick=1;tick<=51;tick++)f.tick(100000+tick*50);
 assert.equal(f.splash.retired,true);assert.equal(f.c.splash,null);assert.equal(f.c.screen,'title');
 assert.equal(f.c.titleFrame,0);assert.equal(f.c.lastTick,102550);assert.equal(f.control.surface,'splash-51');assert.deepEqual(f.control.titlePaints,[]);
 f.tick(102599);assert.equal(f.c.titleFrame,0);assert.equal(f.control.surface,'splash-51');
 f.tick(102600);assert.equal(f.c.titleFrame,0);await f.flush();
 assert.equal(f.c.titleFrame,1);assert.equal(f.control.surface,'title-0');assert.deepEqual(f.control.titlePaints,[0]);
});

test('handoff from origin zero preserves 51 real ticks and the next phase0 RAF',async()=>{
 const f=fixture(1,0);f.paint();f.c.splashTitleReady=true;
 for(let tick=1;tick<=51;tick++)f.tick(tick*50);
 assert.equal(f.c.screen,'title');assert.equal(f.c.lastTick,2550);assert.equal(f.control.surface,'splash-51');
 f.tick(2599);assert.equal(f.c.titleFrame,0);f.tick(2600);await f.flush();
 assert.equal(f.c.titleFrame,1);assert.deepEqual(f.control.titlePaints,[0]);
});

test('handoff waits for title preflight while keeping the final splash visible',()=>{
 const f=fixture();f.paint();
 for(let tick=1;tick<=51;tick++)f.tick(100000+tick*50);
 assert.equal(f.c.screen,'splash');assert.equal(f.splash.counter,51);assert.equal(f.control.surface,'splash-51');assert.deepEqual(f.control.titlePaints,[]);
 f.c.splashTitleReady=true;f.tick(102600);assert.equal(f.c.screen,'title');assert.equal(f.control.surface,'splash-52');assert.deepEqual(f.control.titlePaints,[]);
});

test('handoff rejects a stale accepted splash owner without creating or painting title',()=>{
 const f=fixture();f.paint();for(let tick=1;tick<=51;tick++){f.splash.advance();f.paint();}
 f.c.splashTitleReady=true;f.stale();assert.equal(f.c.handoffSplashToTitle(1),false);
 assert.equal(f.c.screen,'splash');assert.equal(f.splash.retired,false);assert.deepEqual(f.control.titlePaints,[]);
});

test('handoff preserves Pack2 immediate title painting and legacy next-RAF anchor',async()=>{
 const f=fixture(2);f.paint();f.c.splashTitleReady=true;
 for(let tick=1;tick<=51;tick++){f.splash.advance();f.paint();}
 assert.equal(f.c.handoffSplashToTitle(1),true);await Promise.resolve();
 assert.equal(f.c.lastTick,0);assert.equal(f.control.surface,'title-0');assert.deepEqual(f.control.titlePaints,[0]);
 f.tick(100055);assert.equal(f.c.titleFrame,0);f.tick(100105);assert.equal(f.c.titleFrame,1);
});

test('title animation advances only after actual drawTitle accepts a painted receipt',async()=>{
 const f=fixture();f.c.screen='title';let release;f.control.onRender=()=>new Promise(resolve=>{release=resolve;});
 const paint=f.c.drawTitle(1);assert.equal(f.c.titleFrame,0);assert.deepEqual(f.control.titlePaints,[0]);
 release();await paint;assert.equal(f.c.titleFrame,1);
});
for(const result of ['stale',null])test(`title animation does not advance after a ${result} renderer receipt`,async()=>{
 const f=fixture();f.c.screen='title';f.control.titleResult=result;await f.c.drawTitle(1);assert.equal(f.c.titleFrame,0);
});
test('title animation does not advance when actual renderer rejects',async()=>{
 const f=fixture();f.c.screen='title';f.control.onRender=()=>{throw new Error('title paint failed');};
 await assert.rejects(f.c.drawTitle(1),/title paint failed/);assert.equal(f.c.titleFrame,0);
});
for(const change of ['token','screen'])test(`title animation does not advance when ${change} changes during paint`,async()=>{
 const f=fixture();f.c.screen='title';f.control.onRender=()=>{if(change==='token')f.control.gateLive=false;else f.c.screen='game';};
 await f.c.drawTitle(1);assert.equal(f.c.titleFrame,0);
});
test('title animation is not advanced while main menu owns scheduled renders',async()=>{
 const f=fixture();f.c.screen='title';f.c.lastTick=100000;f.c.titleFrame=7;f.c.titleMenu={state:{view:'main'}};
 f.tick(100050);await Promise.resolve();assert.equal(f.c.titleFrame,7);assert.equal(f.control.menuPaints,1);assert.deepEqual(f.control.titlePaints,[]);
});

for(const [netState,needsSummaryPaint] of [[5,false],[0,true]])test(`pending ranking page ${netState} owns the due title render`,async()=>{
 // MainFrame_Render 0x4e3d8..0x4e3e0 dispatches the installed Render.
 // NetMenu_Render 0x5935c..0x59364 reads rank data, selects page0, then
 // finishes the loading paint at 0x58be8; summary belongs to the next Render.
 const f=fixture();f.c.screen='title';f.c.lastTick=100000;f.c.titleFrame=7;f.c.titleMenu={state:{view:'main'}};
 f.c.rankingOverlay={controller:{state:{netState}},needsSummaryPaint};
 f.tick(100049);assert.equal(f.control.rankingPaints,0);
 f.tick(100050);await Promise.resolve();
 assert.equal(f.control.rankingPaints,1);assert.equal(f.control.menuPaints,0);
 assert.equal(f.c.titleFrame,7);assert.deepEqual(f.control.titlePaints,[]);
});
test('title animation wraps after accepting phase40 and next paints phase0',async()=>{
 const f=fixture();f.c.screen='title';f.c.titleFrame=40;
 await f.c.drawTitle(1);assert.equal(f.c.titleFrame,0);await f.c.drawTitle(1);
 assert.deepEqual(f.control.titlePaints,[40,0]);assert.equal(f.c.titleFrame,1);
});
for(const pack of [2,3,4,5,6])test(`title animation Pack${pack} preserves pre-render scheduled increment`,async()=>{
 const f=fixture(pack);f.c.screen='title';f.c.lastTick=100000;f.tick(100050);
 assert.equal(f.c.titleFrame,1);await Promise.resolve();assert.equal(f.c.titleFrame,1);assert.deepEqual(f.control.titlePaints,[1]);
});
});

// --- tests/rop1-startup-splash-gamma.test.js ---
await __suiteDescribe("rop1-startup-splash-gamma", async () => {
// Actual app preflight + actual decoder/painter. No APK execution or whole-game credit.

const root=resolve(__TESTS_DIR,'..');
const manifest=loadManifest(JSON.parse(readFileSync(resolve(root,'public/assets/manifest.json'),'utf8')));
function host(pack,loadImage,splashLive=()=>true){
 const splash=createStartupSplash({token:1});
 if (!splashLive()) splash.retire();
 const c=createRop1HostContext({GAME_PACK:{id:pack},session:{gamePack:{id:pack},snapshot:()=>({})},manifest,renderer:{loadImage},
  screen:'splash',splash,gate:{issue:()=>1,isCurrent:()=>true},request:1});
 return () => c.preflightStartupSplashArt(1);
}
const decoded=groupChildren(manifest,'p/RMH').slice(4,6).map(x=>({width:x.width,height:x.height}));

test('actual Pack1 splash preflight opts both original children into native gamma decoding',async()=>{
 const calls=[];const result=await host(1,(url,format,options)=>{calls.push({url,format,options});return decoded[calls.length-1];})('boot');
 assert.equal(calls.length,2);assert.ok(calls.every(x=>x.format==='png'&&x.options?.discardGamma===true));
 assert.equal(result.ea,decoded[0]);assert.equal(result.mobile,decoded[1]);
});

for(const pack of [2,3,4,5,6])test(`Pack${pack} splash preflight preserves the previous gamma policy`,async()=>{
 const calls=[];await host(pack,(url,format,options)=>{calls.push({url,format,options});return decoded[calls.length-1];})('boot');
 assert.equal(calls.length,2);assert.ok(calls.every(x=>x.options?.discardGamma!==true));
});

test('actual splash preflight still rejects a superseded owner after decoding',async()=>{
 let loads=0;await assert.rejects(host(1,()=>decoded[loads++],()=>false)('stale'),/startup-splash superseded/);
 assert.equal(loads,2);
});

test('actual splash preflight still propagates a decode failure without a composed result',async()=>{
 await assert.rejects(host(1,()=>Promise.reject(new Error('controlled decoder failure')))('boot'),/controlled decoder failure/);
});

test('actual Pack1 app loader and painter match the recorded original splash RGB565; legacy decode is a negative control',async()=>{
 // Original ARM HandsOn counter0, raw SHA in native-first.json of
 // scratch/rop1-audit-results/id6-normal-aligned-91c6e2c9f-20261004-v1.
 const native='353fca9a7fef5ea2485d5ec3ea501cad90ba49954301709c3e9c0d703fc8a885';
 const old='ab3c8ccf6bf2e58b7c5bef863acce98e175d84ce6732997369d570ab07220cc0';
 const env=createSoftwareCanvas(root);
 try{
  for(const [pack,expected] of [[1,native],[2,old]]){
   const renderer=new Renderer(env.createCanvas(240,400));
   const art=await host(pack,(...args)=>renderer.loadImage(...args))('boot');
   const canvas=composeStartupSplashFrame(globalThis.document,art.ea,art.mobile);
   const rgba=canvas.getContext('2d').getImageData(0,0,240,400).data,words=Buffer.alloc(192000);
   for(let p=0;p<96000;p++){assert.equal(rgba[p*4+3],255);words.writeUInt16LE((rgba[p*4]>>3)<<11|(rgba[p*4+1]>>2)<<5|(rgba[p*4+2]>>3),p*2);}
   assert.equal(sha(words),expected);
  }
 }finally{env.restore();}
});
});

// --- tests/rop1-static-reach.test.js ---
await __suiteDescribe("rop1-static-reach", async () => {
  const TIMER_EVENT_BIT = __imp_0_TIMER_EVENT_BIT;
/** Pack-1 static reachability: are any of the 8 advisory endings DEAD?
 *
 * Pack 1 is 12 of 18 certifiable; the remaining eight (4, 6, 7, 9, 10, 11,
 * 12, 13) are advisory, previously movable only by 929-2,400 s browser
 * chains. Pack 3's static deriver found four of ITS endings DEAD (E1, E2,
 * E3, E6: verb-time gates on zero-source items). This test asks the same
 * question of pack 1 with the minimal static deriver in
 * `tests/fixtures/rop1-routes/` (modelled on pack 3's, fingerprinted for
 * pack 1: op25 transitions, trigger 1, timer chunk 11 / bit 110, cond-0
 * edge writer, op54 terminals, quest-writing choices, op23/op24 + mix /
 * disasm item closure).
 *
 * Method per ending: take the FIRST gate on the ladder (the dominating
 * preds of the op54 func reference) and test it for satisfiability — does
 * the gate's predicate have ANY producer (item granter, starter-inventory
 * entry, reachable switch writer, select answer, catalog mix/disasm
 * source, minigame latch)?
 *
 * Verdicts used here (pack-3 convention):
 *   DEAD            — a writable first-gate need with zero producers across
 *                     every mechanism. Carries the chain that kills it.
 *   STILL-UNPROVEN  — every writable need has >= 1 producer. Writer-present
 *                     is NOT gate-satisfiable, so this is never "reachable".
 * A future move of this pin means exactly one of: a new frozen/cold-replay
 * route for a gap, or a gap re-proven DEAD with a zero-source chain at the
 * pack-3 bar (sole writer + sole gate pred + raw byte scan + starter
 * inventory + guard semantics + FULL item-closure including mix/disasm).
 * Anything else is drift.
 *
 * Result pinned here: 0 DEAD, 8 STILL-UNPROVEN, 0 reachable. The pack-3
 * death pattern does not reproduce: every demanded event/under/quest has
 * script writers, every demanded item has an op23/op24/mix/disasm source,
 * and the only sourceless items (4, 55) are demanded by NO gate.
 *
 * Static only: chunk offsets, op sites, writer lists, catalog rows. No
 * derivation runs, no browser, no src/ writes. Note: creating
 * `tests/fixtures/rop1-routes/` trips the absence assertion in
 * `tests/rop1-contentaudit.test.js` ("no rop1 step-route fixture exists") —
 * that assertion predates this static (non-step-route) corpus and needs a
 * wording update by its owner; see `.analysis/rop1/static-reach.md` §7.
 */

const world = loadWorld();
const SITES = endingSites(world);
const ADVISORY = [4, 6, 7, 9, 10, 11, 12, 13];

const site1 = (id) => {
  const s = SITES.get(id);
  assert.ok(s && s.length === 1, `ending ${id}: exactly one op54 site expected`);
  return s[0];
};

/** Writable bank kinds: only these can kill a ladder when producer-less.
 *  cursor arming, item arming, clearCount (second cycle), trigger type and
 *  useData character are player-state, satisfiable by play, never by writers. */
const WRITABLE = new Set(['event', 'under', 'quest', 'char', 'keyword', 'item', 'timer']);

const verdictOf = (id) => {
  const site = site1(id);
  const needs = needsOfFunc(world, site.scene, site.funcChunk);
  const starved = needs.filter((n) => WRITABLE.has(n.kind) && producersOf(world, n).length === 0);
  return { site, needs, starved, verdict: starved.length ? 'DEAD' : 'STILL-UNPROVEN' };
};

test('sites: all eight advisory endings have exactly one op54 terminal', () => {
  assert.deepEqual(
    ADVISORY.map((id) => [id, site1(id).scene, site1(id).funcChunk, site1(id).byteOffset]),
    [
      [4, 102, 7, 68],
      [6, 112, 0, 73],
      [7, 114, 0, 170],
      [9, 115, 0, 60],
      [10, 109, 3, 167],
      [11, 108, 1, 155],
      [12, 26, 0, 102],
      [13, 31, 15, 114],
    ],
  );
});

test('first gates: single dominating pred per terminal (E13: two item-use variants)', () => {
  const gates = new Map(ADVISORY.map((id) => {
    const site = site1(id);
    return [id, needsOfFunc(world, site.scene, site.funcChunk)];
  }));
  assert.deepEqual(gates.get(4), [{ kind: 'quest', id: 15, value: 1, condChunk: 3 }]);
  assert.deepEqual(gates.get(6), [{ kind: 'quest', id: 19, value: 1, condChunk: 0 }]);
  assert.deepEqual(gates.get(7), [{ kind: 'quest', id: 21, value: 1, condChunk: 0 }]);
  assert.deepEqual(gates.get(9), [{ kind: 'quest', id: 24, value: 1, condChunk: 0 }]);
  assert.deepEqual(gates.get(10), [{ kind: 'quest', id: 30, value: 1, condChunk: 2 }]);
  assert.deepEqual(gates.get(11), [{ kind: 'quest', id: 32, value: 1, condChunk: 0 }]);
  assert.deepEqual(gates.get(12), [{ kind: 'quest', id: 33, value: 1, condChunk: 0 }]);
  // E13: two chunk-7 refs (OR): cursor==1 + events {1,2} + item-use 53 | item-use 52.
  const g13 = gates.get(13).map((n) => `${n.kind}:${n.id ?? n.value}`);
  assert.deepEqual(g13, ['cursor:1', 'event:1', 'event:2', 'item:53', 'useitemArm:53', 'item:52', 'useitemArm:52']);
  assert.ok(gates.get(13).every((n) => n.condChunk === 7));
});

test('E12 is STILL-UNPROVEN: quest33 <- M26/F5 opt2 <- event135 <- M109/F4 <- quest29', () => {
  const { site } = verdictOf(12);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset], [26, 0, 102]);
  // Rung 0: quest33==1 has exactly one producer: the M26/F5 choice, opt2.
  const q33 = producersOf(world, { kind: 'quest', id: 33, value: 1 });
  assert.equal(q33.length, 1, 'quest33 has exactly one writer');
  assert.deepEqual([q33[0].scene, q33[0].funcChunk, q33[0].opt, q33[0].mechanism], [26, 5, 2, 'select-answer']);
  assert.deepEqual(q33[0].dispatch, [{ kind: 'door', ev: 2 }], 'M26/F5 fires on the door-2 hotspot');
  // Rung 1: M26/F5 waits on event135 (chunk 2, single pred).
  assert.deepEqual(refsToFunc(world).get(26)?.get(5), [
    { condChunk: 2, offset: 19, preds: [{ code: 11, operands: [135, 255, 255] }] },
  ]);
  // Rung 2: event135 has exactly one writer: M109/F4 (op55).
  const e135 = producersOf(world, { kind: 'event', id: 135 });
  assert.equal(e135.length, 1, 'event135 has exactly one writer');
  assert.deepEqual([e135[0].scene, e135[0].funcChunk, e135[0].condChunk, e135[0].mechanism], [109, 4, 2, 'op55']);
  // Rung 3: M109/F4 waits on quest29, which has a select-answer producer.
  assert.deepEqual(needsOfFunc(world, 109, 4), [{ kind: 'quest', id: 29, value: 1, condChunk: 2 }]);
  const q29 = producersOf(world, { kind: 'quest', id: 29, value: 1 });
  assert.ok(q29.length > 0 && q29.every((p) => p.mechanism === 'select-answer'), 'quest29 has select-answer producers');
  // First gate has a producer, so the ladder is satisfiable at rung 0: unproven, not dead.
  assert.equal(verdictOf(12).verdict, 'STILL-UNPROVEN');
});

test('E11 is STILL-UNPROVEN: quest32 <- M26/F5 opt1 (same select, other option)', () => {
  const { site } = verdictOf(11);
  assert.deepEqual([site.scene, site.funcChunk, site.byteOffset], [108, 1, 155]);
  // Rung 0: quest32==1 has exactly one producer: the SAME M26/F5 choice, opt1.
  const q32 = producersOf(world, { kind: 'quest', id: 32, value: 1 });
  assert.equal(q32.length, 1, 'quest32 has exactly one writer');
  assert.deepEqual([q32[0].scene, q32[0].funcChunk, q32[0].opt, q32[0].mechanism], [26, 5, 1, 'select-answer']);
  // Same rung-1 gate (event135) and rung-2 writer (M109/F4) as E12: one shared ladder, two options.
  assert.deepEqual(needsOfFunc(world, 26, 5), [{ kind: 'event', id: 135, condChunk: 2 }]);
  assert.equal(producersOf(world, { kind: 'event', id: 135 }).length, 1);
  // The two endings need different options of one 3-way choice: mutually
  // exclusive per play, each satisfiable in its own play. Unproven, not dead.
  assert.equal(verdictOf(11).verdict, 'STILL-UNPROVEN');
});

test('remaining first gates all have producers (still-unproven, never reachable)', () => {
  // E4: quest15 <- M102/F5 opt0 (gated Q13) | M116/F25 opt0 (gated Q14, timer chunk 11).
  const q15 = producersOf(world, { kind: 'quest', id: 15, value: 1 });
  assert.deepEqual(q15.map((p) => [p.scene, p.funcChunk, p.mechanism]).sort(), [[102, 5, 'select-answer'], [116, 25, 'select-answer']]);
  // E6: quest19 <- M50/F0 opt1 | M50/F4 opt1 | M112/F1 opt2 (same-scene, entry).
  const q19 = producersOf(world, { kind: 'quest', id: 19, value: 1 });
  assert.equal(q19.length, 3);
  assert.ok(q19.some((p) => p.scene === 112 && p.funcChunk === 1 && p.opt === 2));
  // E7: quest21 <- M50/F7 opt0 | M113/F0 opt1 (entry).
  const q21 = producersOf(world, { kind: 'quest', id: 21, value: 1 });
  assert.equal(q21.length, 2);
  // E9: quest24 <- M17/F4 opt0 alone (entry, gated event125 + clear>=1).
  const q24 = producersOf(world, { kind: 'quest', id: 24, value: 1 });
  assert.equal(q24.length, 1);
  assert.deepEqual([q24[0].scene, q24[0].funcChunk, q24[0].opt], [17, 4, 0]);
  assert.deepEqual(needsOfFunc(world, 17, 4).map((n) => `${n.kind}:${n.id ?? n.value}`), ['event:125', 'clear:1']);
  // E10: quest30 <- M109/F0 opt1 alone (same scene as the terminal, clear>=1).
  const q30 = producersOf(world, { kind: 'quest', id: 30, value: 1 });
  assert.equal(q30.length, 1);
  assert.deepEqual([q30[0].scene, q30[0].funcChunk, q30[0].opt], [109, 0, 1]);
  // E13: item52 granted twice (M29/F9, M31/F14); item53 via combine(48+52)
  // with 48 <- disassemble(47 <- M27/F22); events 1/2 have op55 writers.
  assert.deepEqual(itemGranters(world, 53), [], 'item 53 has zero op23/op24 granters');
  const i53 = producersOf(world, { kind: 'item', id: 53 });
  assert.deepEqual(i53.map((p) => p.mechanism), ['combine(48+52)'], 'item 53 comes only from the combine menu');
  assert.deepEqual(itemGranters(world, 48), [], 'item 48 has zero op23/op24 granters');
  const i48 = producersOf(world, { kind: 'item', id: 48 });
  assert.deepEqual(i48.map((p) => p.mechanism), ['disassemble(47)', 'disassemble(53)']);
  assert.ok(itemGranters(world, 47).length > 0, 'item 47 (disassembled into 48) is granted');
  assert.ok(producersOf(world, { kind: 'event', id: 1 }).length > 0);
  assert.ok(producersOf(world, { kind: 'event', id: 2 }).length > 0);
  for (const id of [4, 6, 7, 9, 10, 13]) assert.equal(verdictOf(id).verdict, 'STILL-UNPROVEN');
});

test('corpus-wide: no pack-3-style zero-source death (and the two sourceless items are undemanded)', () => {
  // Every event bit demanded by any cond-11 gate has an op55 setter or a
  // minigame/timeout latch; every under bit an op59 setter.
  const demanded = { event: new Set(), under: new Set(), quest: new Map(), item: new Set() };
  // Raw census straight from the condition bytes (fingerprint, not via lib).
  const toS8 = (b) => (b >= 0x80 ? b - 256 : b);
  for (const scene of world.byScene.values()) {
    for (const chunk of scene.conditions.chunks) {
      if (!chunk.hex) continue;
      let nodes;
      try {
        nodes = parseConditionChunk(Buffer.from(chunk.hex, 'hex'), scene.functions.chunks.length, { mapId: scene.sceneId, chunkId: chunk.id });
      } catch { continue; }
      const walk = (list) => {
        for (const n of list) {
          if (n.kind === 'cond') {
            if (n.code === 11) for (const v of n.operands) if (v !== 255) demanded.event.add(v);
            if (n.code === 12) for (const v of n.operands) if (v !== 255) demanded.under.add(v);
            if (n.code === 10) demanded.quest.set(n.operands[0] & 0xff, n.operands[1] & 3);
            if (n.code === 8) demanded.item.add(toS8(n.operands[0]));
            if (n.code === 14) demanded.item.add(n.operands[0] & 0xff);
          } else if (n.kind === 'branch') for (const b of n.branches) walk(b);
        }
      };
      walk(nodes);
    }
  }
  const mgBits = new Set(MINIGAME_SUCCESS_FLAGS.filter((v) => v !== null));
  mgBits.add(TIMER_EVENT_BIT);
  for (const ev of demanded.event) {
    const has = producersOf(world, { kind: 'event', id: ev }).length > 0;
    assert.ok(has, `demanded event ${ev} has a producer`);
  }
  for (const un of demanded.under) {
    assert.ok(producersOf(world, { kind: 'under', id: un }).length > 0, `demanded under ${un} has a producer`);
  }
  for (const [q, v] of demanded.quest) {
    assert.ok(producersOf(world, { kind: 'quest', id: q, value: v }).length > 0, `demanded quest${q}==${v} has a producer`);
  }
  // Item closure: op23/op24 grants, mix results (inputs recursively
  // sourced), disasm outputs (parent sourced). Computed here, not via lib,
  // so the lib's closure is cross-checked, not self-compared.
  const direct = new Set();
  {
    for (const scene of world.byScene.values()) {
      for (const chunk of scene.functions.chunks) {
        if (!chunk.hex) continue;
        const ins = decodeFunctionChunk(Buffer.from(chunk.hex, 'hex'), {});
        for (const i of ins) {
          if (i.opcode === 23 && i.operands[0] <= 199) direct.add(i.operands[0] % 100);
          if (i.opcode === 24) for (const p of i.operands) if (p <= 199) direct.add(p % 100);
        }
      }
    }
  }
  const mix = world.mix; // result -> [in0, in1]
  const disasmParents = new Map(); // out -> [parents]
  for (const [parent, outs] of world.disasm) for (const o of outs) {
    if (!disasmParents.has(o)) disasmParents.set(o, []);
    disasmParents.get(o).push(parent);
  }
  const sourced = (id, seen = new Set()) => {
    if (direct.has(id)) return true;
    if (seen.has(id)) return false;
    seen.add(id);
    if (mix.has(id) && mix.get(id).every((x) => sourced(x, seen))) return true;
    if ((disasmParents.get(id) ?? []).some((p) => sourced(p, new Set(seen)))) return true;
    return false;
  };
  const unsourced = [...demanded.item].filter((id) => !sourced(id));
  assert.deepEqual(unsourced, [], `every demanded item has a closure source (demanded: ${[...demanded.item].sort((a, b) => a - b).join(',')})`);
  // Items 4 and 55 have no source anywhere, but no gate demands them either.
  assert.ok(!direct.has(4) && !mix.has(4) && ![...disasmParents.keys()].includes(4), 'item 4: zero sources');
  assert.ok(!direct.has(55) && !mix.has(55) && ![...disasmParents.keys()].includes(55), 'item 55: zero sources');
  assert.ok(!demanded.item.has(4) && !demanded.item.has(55), 'items 4/55 are demanded by no cond-8/14 gate: undemanded, not killing');
});

test('ground rules: empty starter, minigame latch table, armed-not-held guard', () => {
  assert.deepEqual(starterInventory(), [], 'starter inventory is empty (createGameState itemSlots: [])');
  assert.deepEqual([...MINIGAME_SUCCESS_FLAGS], [104, 105, 106, null, 108, 109, 109], 'success latch table (id 3 never succeeds)');
  assert.equal(TIMER_EVENT_BIT, 110, 'timeout/timer-expiry bit');
  assert.ok(GATE_CODES.includes(14) && !GATE_CODES.includes(0), 'cond-14 is a gate; cond-0 edge writer is not');
  // The pack-3 trap pin: holding an item is NOT arming it.
  const opening = { char: [], cursorType: 0, clearCount: 0, inventory: [52], useData: [52, 0, -1], quest: [], events: [], under: [], triggerType: 255 };
  assert.equal(guardHolds({ code: 8, operands: [52] }, opening), true, 'cond-8: possession holds');
  assert.equal(guardHolds({ code: 14, operands: [52] }, opening), false, 'cond-14: held-but-unarmed fails');
  assert.equal(
    guardHolds({ code: 14, operands: [52] }, { ...opening, cursorType: 1, useData: [52, 0, 0] }),
    true,
    'cond-14: only cursor==1 with useData[0]==id holds',
  );
});

test('honest tally: 0 dead, 8 still-unproven, 0 reachable', () => {
  const verdicts = ADVISORY.map((id) => verdictOf(id).verdict);
  assert.deepEqual(verdicts, Array(8).fill('STILL-UNPROVEN'));
  assert.ok(!verdicts.includes('DEAD'), 'nothing proven dead');
  assert.ok(!verdicts.includes('REACHABLE'), 'none classified reachable: writer-present is not gate-satisfiable');
});
});

// --- tests/rop1-steam-alpha-parity.test.js ---
await __suiteDescribe("rop1-steam-alpha-parity", async () => {
function context(width, height, pixels) {
  const bytes = Uint8ClampedArray.from(pixels), calls = [];
  return { canvas: { width, height }, bytes, calls,
    getImageData(x, y, w, h) {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
        const start = ((y + row) * width + x + col) * 4;
        data.set(bytes.subarray(start, start + 4), (row * w + col) * 4);
      }
      calls.push(['get', x, y, w, h]); return { data, width: w, height: h };
    },
    putImageData(image, x, y) {
      for (let row = 0; row < image.height; row++) for (let col = 0; col < image.width; col++) {
        const start = (row * image.width + col) * 4;
        bytes.set(image.data.subarray(start, start + 4), ((y + row) * width + x + col) * 4);
      }
      calls.push(['put', x, y]);
    },
  };
}

test('original RGB565 alpha arithmetic is pinned to the reviewed ARM path', () => {
  const n = readReviewedNative(readFileSync(new URL('../.analysis/rop4/native/libroomofprey1.arm32', __TESTS_URL)));
  for (const [at, word] of [[0x33a48, 0xe264c0ff], [0x33a68, 0xe0080894],
    [0x33a7c, 0xe1a091c9], [0x33a88, 0xe1a02442], [0x33a98, 0xe1a082a8],
    [0x33aa0, 0xe2022b3e], [0x33aac, 0xe1827da7]]) {
    assert.equal(n.read(at, 4).readUInt32LE(), word);
  }
});

test('all three steam alphas truncate RGB565 source and destination before /256 blending', () => {
  for (const alpha of [40, 110, 180]) for (const src of [0, 7, 8, 63, 128, 247, 248, 255]) {
    for (const dst of [0, 3, 4, 65, 127, 200, 252, 255]) {
      const ctx = context(1, 1, [dst, dst, dst, 255]);
      paintSteamImageAlpha(ctx, { w: 1, h: 1, data: [src, src, src, 255] }, 0, 0, alpha);
      const quantized = bits => Math.floor((Math.floor(src / 2 ** bits) * 2 ** bits * alpha
        + Math.floor(dst / 2 ** bits) * 2 ** bits * (255 - alpha)) / 256 / 2 ** bits) * 2 ** bits;
      assert.deepEqual([...ctx.bytes], [quantized(3), quantized(2), quantized(3), 255]);
    }
  }
});

test('transparent PNG keys preserve destination and explicit clipping preserves outside pixels', () => {
  const original = [15, 29, 47, 255, 120, 160, 200, 255];
  const ctx = context(2, 1, original);
  paintSteamImageAlpha(ctx, { w: 3, h: 1, data: [20, 20, 20, 255, 255, 0, 255, 0, 200, 200, 200, 255] }, -1, 0, 40);
  assert.deepEqual([...ctx.bytes.slice(0, 4)], original.slice(0, 4));
  assert.deepEqual(ctx.calls, [['get', 0, 0, 2, 1], ['put', 0, 0]]);
  const before = [...ctx.bytes];
  paintSteamImageAlpha(ctx, { w: 1, h: 1, data: [255, 255, 255, 255] }, 2, 0, 180);
  paintSteamImageAlpha(ctx, { w: 1, h: 1, data: [255, 255, 255, 255] }, 0, 0, 0);
  assert.deepEqual([...ctx.bytes], before);
});

test('native tool cadence advances after every fourth render, not each input repaint', () => {
  let state = createSteamVisual();
  const states = [];
  for (let i = 0; i < 8; i++) {
    state = steamVisualAdvanceAfterPaint(state, state.toolFrame);
    states.push(state.toolFrame);
  }
  assert.deepEqual(states, [0, 0, 0, 1, 1, 1, 1, 2]);
});
});

// --- tests/rop1-surface-census.test.js ---
await __suiteDescribe("rop1-surface-census", async () => {
/** Pack-1 surface census: the native dispatch is pinned, and no surface can drop off silently.
 *
 * READ-ONLY census job (no src/, no headless, no browser). Pack 1's top-level
 * state dispatch is LoadFrame_setLoadWhat @0x4d330 in
 * .analysis/rop4/native/libroomofprey1.arm32 (VA == file offset):
 *   sub r2,r2,#1 @0x4d3e0, cmp r2,#9 @0x4d3e4,
 *   addls pc,pc,r2,lsl#2 @0x4d3e8 -> table base 0x4d3f0 == PC+8.
 * The addls+4 fall-through slot @0x4d3ec is the DEFAULT (out-of-range -> @0x4d428,
 * bx lr, nextFrame unwritten) -- it is NOT case 0. Ten cases: loadWhat 1..10 ->
 * nextFrame {1,1,UNCHANGED,2,2,3,3,4,5,6}. Evidenced handoffs: lw2 (onStartApp
 * @0x569e4) -> NF1 title; lw5 (GameOver_StepRelease @0x3def4) -> NF2 main menu;
 * lw6 arm @0x4d774 calls initSwitch @0x3bbd8 (save/init path).
 *
 * The companion step driver @0x4d5fc (addls @0x4d630, base 0x4d638 = PC+8, 6
 * steps, step2 -> Finalize @0x4d674) and Finalize @0x4d674 (addls @0x4d6fc, base
 * 0x4d704 = PC+8, 9 arms) are pinned the same way. Every surface row lives in
 * tests/fixtures/rop1-surface-census/surfaces.json with status
 * COMPARED / NAMED / UNCOMPARED; this file pins the dispatch words and asserts
 * each row names at least one test file that exists on disk.
 */

const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const P1BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const u32 = (va) => P1BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

test('census dispatch: LoadFrame_setLoadWhat @0x4d330 table (PC+8, +4 slot is DEFAULT)', () => {
  assert.equal(u32(0x4d3e0), 0xe2422001, 'sub r2,r2,#1 @0x4d3e0 (index = loadWhat-1)');
  assert.equal(u32(0x4d3e4), 0xe3520009, 'cmp r2,#9 @0x4d3e4 (loadWhat 1..10)');
  assert.equal(u32(0x4d3e8), 0x908ff102, 'addls pc,pc,r2,lsl#2 @0x4d3e8 (table base 0x4d3f0 = PC+8)');
  assert.equal(u32(0x4d3ec), 0xea00000d, 'fall-through @0x4d3ec (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x4d3ec), 0x4d428, 'DEFAULT -> @0x4d428 (bx lr, nextFrame unwritten)');
  assert.equal(u32(0x4d428), 0xe12fff1e, 'bx lr @0x4d428');
});

test('census dispatch: loadWhat -> nextFrame arms (10 cases)', () => {
  assert.equal(branchTarget(0x4d3f0), 0x4d42c, 'lw1 -> @0x4d42c');
  assert.equal(branchTarget(0x4d3f8), 0x4d428, 'lw3 -> @0x4d428 (UNCHANGED, same as default)');
  assert.equal(branchTarget(0x4d3fc), 0x4d440, 'lw4 -> @0x4d440');
  assert.equal(branchTarget(0x4d400), 0x4d440, 'lw5 -> @0x4d440 (menu path)');
  assert.equal(branchTarget(0x4d404), 0x4d454, 'lw6 -> @0x4d454');
  assert.equal(branchTarget(0x4d40c), 0x4d468, 'lw8 -> @0x4d468');
  assert.equal(branchTarget(0x4d410), 0x4d47c, 'lw9 -> @0x4d47c');
  assert.equal(u32(0x4d434), 0xe3a02001, 'mov r2,#1 @0x4d434 (lw1/2 -> NF1 title)');
  assert.equal(u32(0x4d448), 0xe3a02002, 'mov r2,#2 @0x4d448 (lw4/5 -> NF2 menu)');
  assert.equal(u32(0x4d45c), 0xe3a02003, 'mov r2,#3 @0x4d45c (lw6/7 -> NF3)');
  assert.equal(u32(0x4d470), 0xe3a02004, 'mov r2,#4 @0x4d470 (lw8 -> NF4)');
  assert.equal(u32(0x4d484), 0xe3a02005, 'mov r2,#5 @0x4d484 (lw9 -> NF5)');
  assert.equal(u32(0x4d420), 0xe3a02006, 'mov r2,#6 @0x4d420 (lw10 -> NF6)');
});

test('census dispatch: step driver @0x4d5fc + Finalize @0x4d674 (PC+8 both)', () => {
  assert.equal(u32(0x4d628), 0xe2433001, 'sub r3,r3,#1 @0x4d628');
  assert.equal(u32(0x4d62c), 0xe3530005, 'cmp r3,#5 @0x4d62c (6 steps)');
  assert.equal(u32(0x4d630), 0x908ff103, 'addls @0x4d630 (base 0x4d638 = PC+8)');
  assert.equal(branchTarget(0x4d634), 0x4d654, 'DEFAULT @0x4d634 -> @0x4d654 (sentinel store)');
  assert.equal(branchTarget(0x4d63c), 0x4d674, 'step2 -> Finalize @0x4d674');
  assert.equal(u32(0x4d6f4), 0xe2433002, 'sub r3,r3,#2 @0x4d6f4');
  assert.equal(u32(0x4d6f8), 0xe3530008, 'cmp r3,#8 @0x4d6f8 (9 arms)');
  assert.equal(u32(0x4d6fc), 0x908ff103, 'addls @0x4d6fc (base 0x4d704 = PC+8)');
  assert.equal(branchTarget(0x4d700), 0x4d740, 'DEFAULT @0x4d700 -> @0x4d740');
});

test('census dispatch: EventMgr + KeyProc + movieSkip tables (PC+8, sibling of the census)', () => {
  assert.equal(u32(0x388bc), 0x908ff100, 'addls @0x388bc (base @0x388c4 = PC+8)');
  assert.equal(branchTarget(0x388c0), 0x389b8, '+4 slot @0x388c0 is DEFAULT -> @0x389b8');
  assert.equal(u32(0x38cd8), 0x908ff100, 'addls @0x38cd8 (base @0x38ce0 = PC+8)');
  assert.equal(branchTarget(0x38cdc), 0x38d40, '+4 slot @0x38cdc is DEFAULT -> @0x38d40');
  assert.equal(u32(0x3d7c4), 0x908ff103, 'addls @0x3d7c4 (base @0x3d7cc = PC+8)');
  assert.equal(branchTarget(0x3d7cc), 0x3d8f4, 'case0 (key -16) -> @0x3d8f4 pause pair + menu open');
  assert.equal(u32(0x37a78), 0x908ff102, 'addls @0x37a78 (movieSkip per-op table)');
  assert.equal(u32(0x3898c), 0xea00001d, 'op50 slot @0x3898c');
  assert.equal(branchTarget(0x3898c), 0x38a08, 'op50 -> @0x38a08');
  assert.equal(branchTarget(0x38990), 0x38a08, 'op51 -> @0x38a08');
  assert.equal(branchTarget(0x38a08), 0x36c74, 'bl @0x38a08 -> EventMgr_setSelect @0x36c74');
});

test('census: every surface row names at least one test file that exists', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop1-surface-census', 'surfaces.json'), 'utf8'));
  assert.ok(Array.isArray(fixture.surfaces) && fixture.surfaces.length >= 20,
    `census lists a full surface set (got ${fixture.surfaces?.length})`);
  const seen = new Set();
  for (const row of fixture.surfaces) {
    assert.ok(row.id && row.entry && row.status, `row has id/entry/status (${row.id})`);
    assert.ok(['COMPARED', 'NAMED', 'UNCOMPARED'].includes(row.status), `${row.id}: known status`);
    assert.ok(Array.isArray(row.tests), `${row.id}: tests is a list`);
    if (row.status === 'UNCOMPARED') {
      assert.equal(row.tests.length, 0, `${row.id}: UNCOMPARED rows name no test (loud, not silent)`);
    } else {
      assert.ok(row.tests.length > 0, `${row.id}: ${row.status} rows name >=1 test`);
    }
    for (const t of row.tests) {
      assert.ok(fs.existsSync(path.join(ROOT, t)), `${row.id}: test file exists (${t})`);
    }
    assert.ok(!seen.has(row.id), `surface id unique (${row.id})`);
    seen.add(row.id);
  }
  const uncompared = fixture.surfaces.filter((r) => r.status === 'UNCOMPARED').map((r) => r.id);
  assert.ok(uncompared.length > 0, 'census keeps its UNCOMPARED rows loud');
});

test('census: dispatch tables fixture matches the words pinned above', () => {
  const fixture = JSON.parse(fs.readFileSync(
    path.join(ROOT, 'tests', 'fixtures', 'rop1-surface-census', 'surfaces.json'), 'utf8'));
  const byName = Object.fromEntries(fixture.dispatch.tables.map((t) => [t.name, t]));
  assert.equal(byName['LoadFrame_setLoadWhat @0x4d330'].addls, '0x4d3e8');
  assert.equal(byName['LoadFrame_setLoadWhat @0x4d330'].base, '0x4d3f0');
  assert.deepEqual(byName['LoadFrame_setLoadWhat @0x4d330'].mapping,
    { 1: 1, 2: 1, 3: 'UNCHANGED (arm @0x4d428, same as default)', 4: 2, 5: 2, 6: 3, 7: 3, 8: 4, 9: 5, 10: 6 });
  assert.ok(fixture.dispatch.appliedPcPlus8.includes('addls address + 8'), 'PC+8 application stated');
});
});

// --- tests/rop1-sweep-live-region.test.js ---
await __suiteDescribe("rop1-sweep-live-region", async () => {
  const parse = __imp_1_parse;
// SWEEP-RULE: the pack-1 #dialogue-live mirror carries only the in-frame
// text. The native popup close path EventMgr_KeyPressed 0x379b4..0x379cc ->
// EventMgr_closeEvtPopup 0x354dc (three strb, bx lr) and the native
// textbox path EventMgr_keyPressedInTextBox 0x35450 draw no close
// instruction and no page counter, and the ELF strings carry neither
// "닫으세요" nor "대사". Packs 2-6 keep the port's full sentences.
// The room-idle branch is silent in pack 1 for the same reason:
// GameFrame_Render 0x3dad4 calls only MainFrame_isTouchState,
// GameFrame_checkTouchPoint 0x3c700, drawMap, GameFrame_drawGameOutUI
// 0x3c4fc (DM_FillRectRGB / MI_DrawImageFB only),
// GameFrame_drawGameBotUI 0x3da8c (drawGameLBack / drawGameRBack) and
// GameFrame_drawTimer, with no HF_* text call; the room name is drawn
// only by Map_drawMapTitle 0x4f65c while its title counter runs.
// Packs 2-6 keep the port's "탐색 중" idle sentence.
// This test executes the ACTUAL production syncChrome over the modular
// host stack with controlled host seams, drives the popup and dialogue
// branches, and reads the live element for pack 1 and pack 2.

const sectionCatalogs = loadCatalogs(JSON.parse(readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8')));
const NOW = 1700000000000;
function fakeButton() {
  return { hidden: false, disabled: false, tabIndex: 0, textContent: '', setAttribute() {} };
}

function fixture({ packId, wait, popupModel = null } = {}) {
  const liveEl = { textContent: '' };
  const lastSnap = {
    error: null, wait, queue: [], mapId: 17, effectSprite: null,
    popup: popupModel ? { type: 0, itemId: 13 } : null,
    dialogue: wait === 'dialogue' ? { mode: 1, profileId: null, face: null, rawText: '첫 페이지 대사', textId: 7 } : null,
  };
  const c = createRop1HostContext({
    dom: {
      live: liveEl,
      titleBtn: fakeButton(), startBtn: fakeButton(), newcycleBtn: fakeButton(),
      nextBtn: fakeButton(), soundBtn: fakeButton(), fullBtn: fakeButton(),
      pauseBtn: fakeButton(), bagBtn: fakeButton(), charsBtn: fakeButton(),
      keywordsBtn: fakeButton(), quicksaveBtn: fakeButton(), minimapBtn: fakeButton(),
    },
    screen: 'game', halt: null, paused: false, INSPECT: false,
    GAME_PACK: { id: packId }, catalogs: sectionCatalogs, titleMenu: null,
    session: { gamePack: { id: packId }, snapshot: () => lastSnap },
    gameTouchClock: () => NOW,
    performance: { now: () => NOW }, Date: { now: () => NOW },
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    lastSnap,
    maps: new Map([[17, { floor: '2F', name: '테스트 방' }]]),
    pageIndex: 0, revealShown: 9999,
    pagesForDialogue: () => ['첫 페이지 대사', '두 번째 페이지 대사'],
    laidOutPageText: (s) => s, slicePageForReveal: (s) => s,
  });
  c.syncChrome();
  return liveEl.textContent;
}

test('pack 1 popup mirror carries only the in-frame heading and subject', () => {
  const text = fixture({ packId: 1, wait: 'popup', popupModel: { heading: '아이템 입수', subject: '커터칼' } });
  assert.equal(text, '아이템 입수: 커터칼');
  assert.ok(!text.includes('닫으세요'), 'no close instruction in pack 1');
});

test('pack 1 model-less popup mirror is silent', () => {
  assert.equal(fixture({ packId: 1, wait: 'popup', popupModel: null }), '');
});

test('pack 1 dialogue mirror carries only the laid-out page text', () => {
  const text = fixture({ packId: 1, wait: 'dialogue' });
  assert.equal(text, '첫 페이지 대사');
  assert.ok(!text.startsWith('대사 '), 'no page counter in pack 1');
});

test('pack 2 keeps the full popup sentence and page counter', () => {
  assert.equal(
    fixture({ packId: 2, wait: 'popup', popupModel: { heading: '아이템 입수', subject: '커터칼' } }),
    '아이템 입수: 커터칼. 터치나 Enter 키로 닫으세요.',
  );
  assert.equal(fixture({ packId: 2, wait: 'dialogue' }), '대사 1/2: 첫 페이지 대사');
});

test('pack 1 room idle writes nothing to #dialogue-live', () => {
  // GameFrame_Render 0x3dad4 has no HF_* text call at room idle.
  assert.equal(fixture({ packId: 1, wait: null }), '');
});

test('pack 2 keeps the room-idle sentence', () => {
  assert.equal(
    fixture({ packId: 2, wait: null }),
    '탐색 중: 2F 테스트 방. 핫스팟을 터치하거나 방향키로 조사하세요.',
  );
});
});

// --- tests/rop1-system-menu-retiring.test.js ---
await __suiteDescribe("rop1-system-menu-retiring", async () => {
const sectionRoot = resolve(__TESTS_DIR, '..');
const sectionManifest = loadManifest(JSON.parse(readFileSync(resolve(sectionRoot, 'public/assets/manifest.json'), 'utf8')));
const sectionSprites = loadSprites(JSON.parse(readFileSync(resolve(sectionRoot, 'public/assets/sprites.json'), 'utf8')));
const loadGroup = name => groupChildren(sectionManifest, name).map(item => ({ url: item.src, format: item.format, width: 1, height: 1 }));
const [rmgmG, rmniG, rmntG, rmiG, rmgcG, rpt1G, rmnoG, rmkwG, rmpfG] = [
  loadGroup('p/RMGM'), loadGroup('p/RMNI'), loadGroup('p/RMNT'), loadGroup('p/RMI'),
  loadGroup('p/RMGC'), loadGroup('c/RPT1'), loadGroup('s/RMNO'), loadGroup('p/RMKW'), loadGroup('p/RMPF'),
];
const menuAssets = {
  noteImages: rmnoG, noteParts: safeDirectionParts(sectionSprites.get('s/RCNO'), 0, 0, 1),
  rmgm: rmgmG, rmni: rmniG, rmnt: rmntG, rmi: rmiG, rmgc: rmgcG, rpt1: rpt1G,
};
const secondaryGroups = {
  'p/RMGM': rmgmG, 'p/RMNI': rmniG, 'p/RMNT': rmntG, 'p/RMI': rmiG,
  'p/RMGC': rmgcG, 'p/RMKW': rmkwG, 'p/RMPF': rmpfG, 'c/RPT1': rpt1G, 's/RMNO': rmnoG,
};

function fixture(kind, { tab = kind === 'options' ? 3 : 4, phase = 'ingame' } = {}) {
  const owner = model.createMenuOwner('system-retiring');
  const leaf = kind === 'options'
    ? model.createOptionsMenu({ options: [5, 0, 1, 3, 0], endings: [0, 0, 0], selectedRow: 4, owner, phase })
    : model.createHelpMenu({ topic: 1, page: 2, renderCached: true, owner, phase });
  const target = { kind, phase, owner, leaf, detail: null, renderPoint: { x: 20, y: 100 } };
  const menu = createNativeMenu(); menu.open(tab); const live = menu.snapshot();
  const trace = [], anchoredCalls = [];
  const stubCtx = makeStubCtx();
  stubCtx.canvas = { width: 240, height: 400 };
  const renderer = {
    ctx: stubCtx,
    font: createBitmapFont(JSON.parse(readFileSync(resolve(sectionRoot, 'public/assets/font.json'), 'utf8'))),
    loadImage: async (url, format) => ({ url, format, width: 1, height: 1 }),
    clear() {}, drawSpriteParts() {},
    drawAnchored(img, x, y, anchor) { anchoredCalls.push({ img, x, y, anchor }); },
    drawRunText() {},
    present() { trace.push({ presentedRow: target.leaf.selectedRow, tab: menu.snapshot().tab }); },
  };
  const c = createRop1HostContext({
    GAME_PACK: { id: 1 }, nativeMenu: menu, secondary: target,
    session: { gamePack: { id: 1 }, snapshot: () => ({ mapId: 0, wait: null }) },
    request: 1, lastSnap: { mapId: 0, wait: null },
    manifest: sectionManifest, sprites: sectionSprites, renderer,
    pendingNativeQuitSave: null,
    menuAcquireGen: 0, menuAcquireQueue: [], lastPanelSig: null,
    menuPaintIdentity: { epoch: -1, rev: -1, seq: 0 },
    gate: { issue: () => 1, isCurrent: t => t === 1 },
    syncChrome() {}, notify(message) { throw new Error(message); },
  });
  const prepared = { ...live, acquireGen: 0, acquireHead: null, acquire: null,
    secondary: target, notice: null, assets: menuAssets, texts: {},
    ops: describeNativeMenuDraw(live, {}, null, { activeSecondary: { kind } }),
    secondaryPre: { status: 'ready', live: owner, groups: secondaryGroups } };
  return { c, target, menu, trace, prepared, anchoredCalls };
}

// OptionMenu_Render 0x5af0c draws drawNote before drawBg(1); drawBg
// checks the touch at 0x5aed4..0x5aee8 before the row marker at 0x5aeb0.
// GMenuFrame_Initialize 0x3b22c -> OptionMenu_init 0x5b4ac -> setMenu
// 0x5152c resets row0 when a different tab installs the next callback.
test('S08-05: retiring options body uses row0 under the old tab3 base', () => {
  const h = fixture('options');
  const point = h.c.secondaryRenderPoint();
  assert.equal(point.result.state.selectedRow, 0);
  assert.equal(h.target.leaf.selectedRow, 4, 'planning preserves the live owner until presentation');
  assert.equal(h.c.commitMenuComposition(h.prepared, 1, true), 'painted');
  assert.equal(h.prepared.ops.tab, 3);
  assert.ok(h.anchoredCalls.some(({ x, y }) => x === 87 && y === 130),
    'retiring options marker (p/RMGM child3) painted at row0 (87,130)');
  assert.equal(h.trace.find(t => 'presentedRow' in t).presentedRow, 4);
  assert.equal(h.c.secondary, null, 'retiring options commits back to tab 0 and closes the leaf');
  assert.equal(h.menu.snapshot().tab, 0);
});

// HelpMenu_Render 0x49d70/0x4a018 processes the point BEFORE
// GMenuFrame_drawNote(5) at 0x49d88. drawNoteBg 0x3ada8..0x3ae2c
// reads the new outer tab for its five icons and marker.
test('S08-05: retiring Help retains its body with the new tab0 notebook icons', () => {
  const h = fixture('help');
  assert.equal(h.c.commitMenuComposition(h.prepared, 1, true), 'painted');
  const base = h.prepared.ops;
  assert.equal(base.tab, 4, 'prepared under retired tab3 base; commit repaint uses tab0 icons');
  assert.deepEqual(h.anchoredCalls.filter(({ x }) => x === 19).map(({ img }) => rmniG.indexOf(img)), [5, 1, 2, 3, 4]);
  assert.ok(h.anchoredCalls.some(({ x, y }) => x === 17 && y === 97), 'tab marker at y97');
  assert.equal(rmntG.indexOf(h.anchoredCalls.find(({ x, y }) => x === 179 && y === 89)?.img), 5);
  assert.ok(h.anchoredCalls.length > 0, 'help body painted');
  assert.equal(h.target.leaf.topic, 1);
  assert.equal(h.menu.snapshot().tab, 0, 'retiring Help lands on tab0 after the successful paint');
  assert.equal(h.c.secondary, null);
});

test('S08-05: same options icon preserves row4 and title options have no notebook tabs', () => {
  const same = fixture('options'); same.target.renderPoint = { x: 20, y: 168 };
  assert.equal(same.c.secondaryRenderPoint().result.state.selectedRow, 4);
  const title = fixture('options', { phase: 'nogame' });
  assert.equal(title.c.secondaryRenderPoint().result.state.selectedRow, 4);
});
});

// --- tests/rop1-system-volume-original.test.js ---
await __suiteDescribe("rop1-system-volume-original", async () => {

// Approved ROP1-B23 (S08-13): OptionMenu_SetValue 0x5afb0 scales level by 20; SetEffectVolume
// 0x5c4c0 and SetBgmVolume 0x5c4fc scale again. classes.dex
// AudioBridge.volume method158/code0x3c030 clamps at 100; outputGain
// method142/code0x3b670 divides by 100. Port corrects double scaling to linear 0..5 steps.
for (const webAudio of [false, true]) test(`ROP1-B23 (S08-13): six stored volume levels scale linearly (${webAudio ? 'gain node' : 'media fallback'})`, () => {
  const gains = [], players = [];
  const owner = createAudioOwner({ nativeSoundPool: true,
    createPlayer(src) { const el = { src, readyState: 4, volume: 1, play: () => Promise.resolve(), pause() {}, load() {} }; players.push(el); return el; },
    ...(webAudio ? { createAudioContext: () => ({ state: 'running', destination: {},
      createMediaElementSource: () => ({ connect() {} }),
      createGain() { const node = { gain: { value: -1 }, connect() {} }; gains.push(node); return node; } }) } : {}),
  });
  const outputs = [];
  for (let level = 0; level <= 5; level++) {
    assert.equal(owner.setVolume(level), level);
    owner.playSfx(`effect-${level}`);
    outputs.push(webAudio ? gains.at(-1).gain.value : players.at(-1).volume);
  }
  assert.deepEqual(outputs, [0, 0.2, 0.4, 0.6, 0.8, 1]);
});

// SetEffectVolume 0x5c4b4 stores the scaled byte, then 0x5c4c4 multiplies by 20 again.
// Approved ROP1-B23 (S08-13): gainFor's first write is volumeLevel/5, the same value applyVolume stores.
test('ROP1-B23 (S08-13): the GainNode is created at volumeLevel/5', () => {
  const writes = [];
  const owner = createAudioOwner({
    nativeSoundPool: true,
    createPlayer(src) {
      const el = { src, readyState: 4, volume: 1, play: () => Promise.resolve(), pause() {}, load() {} };
      return el;
    },
    createAudioContext: () => ({
      state: 'running',
      destination: {},
      createMediaElementSource: () => ({ connect() {} }),
      createGain() {
        let value = -1;
        const node = { connect() {}, gain: {} };
        Object.defineProperty(node.gain, 'value', {
          get() { return value; },
          set(next) { writes.push(next); value = next; },
        });
        return node;
      },
    }),
  });
  assert.equal(owner.setVolume(2), 2);
  owner.playSfx('effect-mid');
  assert.equal(writes[0], 0.4, 'the first gain assignment is the linear level');
  assert.deepEqual(writes, [0.4, 0.4]);
});
});

// --- tests/rop1-text-arrow-raster.test.js ---
await __suiteDescribe("rop1-text-arrow-raster", async () => {
// Bounded renderer-leaf control, NOT app page-owner/lifecycle parity and NOT
// a newly executed original native frame. We supply descriptor.up ourselves.
// Corrected byte-proof receipt SHA256:
// fe3a8e334eb442b163c3f00a7064ab79e035f6ab2b15ba3e6326109ffc003540
// (rop1-choice-arrow-cause-2026-10-02-v2.json; not a runtime scratch dependency).
// Native EventMgr_drawDnArrow 0x36114 selects p/RMGC[4], anchor9. MainFrame
// modulo6==1 changes only Y by -1; it never turns the bitmap off. The 23
// literal opaque points/color below come from the pinned recovered original
// asset and saved native words, not the production blitter under test.

const ROOT = resolve(__TESTS_DIR, '..');
const WIDTH = 240, HEIGHT = 400, PIXELS = 96000, RGBA_BYTES = 384000;
const ARROW_SHA = 'ea4564a78cbfa4da19b722d769b5008c1e8f3022dd97949fbbe40212aaf2781e';
const ELF_SHA = 'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930';
const ARROW_RGBA = [231, 48, 24, 255], ARROW_WORD = 0xe183;
const BLACK_RGBA = [0, 0, 0, 255];
const INK = Object.freeze([
  [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1],
  [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2],
  [2, 3], [3, 3], [4, 3], [5, 3], [6, 3],
  [3, 4], [4, 4], [5, 4], [4, 5],
]);
// Approved ROP1-B142 (S20-01): genuine 0x0000 black palette entries in p/RMGC[4]
// (28 outline pixels) decode as opaque black instead of transparent; only the 12
// first-0xF81F magenta-key pixels stay transparent.
const BLACK_OUTLINE = Object.freeze([
  [0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [7, 0], [8, 0],
  [0, 1], [8, 1], [0, 2], [8, 2],
  [0, 3], [1, 3], [7, 3], [8, 3],
  [1, 4], [2, 4], [6, 4], [7, 4],
  [2, 5], [3, 5], [5, 5], [6, 5],
  [3, 6], [4, 6], [5, 6],
]);
const packedWord = (r, g, b) => ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3);

// Independent full-frame oracle. It does not call applyAnchor, drawAnchored,
// the renderer, the decoder, or any production bitmap/reveal helper.
function expectedFrame({ x = 219, y = 377, up = false, present = true } = {}) {
  const rgba = Buffer.alloc(RGBA_BYTES), words = new Uint16Array(PIXELS);
  for (let p = 0; p < PIXELS; p++) rgba[p * 4 + 3] = 255;
  let visibleInk = 0;
  if (present) for (const [dx, dy] of INK) {
    const px = x + dx, py = y - (up ? 1 : 0) + dy;
    if (px < 0 || px >= WIDTH || py < 0 || py >= HEIGHT) continue;
    const p = py * WIDTH + px;
    rgba.set(ARROW_RGBA, p * 4); words[p] = ARROW_WORD; visibleInk++;
  }
  return { rgba, words, visibleInk };
}
function actualFrame(renderer) {
  const rgba = Buffer.from(renderer.ctx.getImageData(0, 0, WIDTH, HEIGHT).data);
  assert.equal(rgba.length, RGBA_BYTES);
  const words = new Uint16Array(PIXELS);
  for (let p = 0; p < PIXELS; p++) words[p] = packedWord(rgba[p * 4], rgba[p * 4 + 1], rgba[p * 4 + 2]);
  return { rgba, words };
}
function assertFrame(renderer, expected, label = '') {
  const actual = actualFrame(renderer);
  assert.deepEqual(actual.words, expected.words, `${label}: every one of 96,000 RGB565 words`);
  assert.deepEqual(actual.rgba, expected.rgba, `${label}: every one of 384,000 RGBA bytes, including outside black/opaque pixels`);
  assert.equal(actual.words.filter(word => word === ARROW_WORD).length, expected.visibleInk, `${label}: literal visible ink count`);
  return actual;
}
async function withCanvas(run) {
  const env = createSoftwareCanvas(ROOT, { gammaControl: true });
  try { await run(env); } finally { env.restore(); }
}
function entryFor(env, child) {
  const record = env.manifest.records.find(row => row.name === 'p/RMGC');
  assert.ok(record && record.imageIds.length > child, 'original p/RMGC child order');
  const entry = env.manifest.images.find(row => row.id === record.imageIds[child]);
  assert.ok(entry); assert.equal(sha(readFileSync(resolve(ROOT, 'public', entry.src.slice(1)))), entry.id);
  return entry;
}
async function arrowAsset(env, renderer) {
  const entry = entryFor(env, 4);
  assert.equal(entry.id, ARROW_SHA); assert.deepEqual([entry.width, entry.height], [9, 7]);
  // Real production asset loading + actual software Canvas, not a dummy image.
  const image = await renderer.loadImage(entry.src, entry.format); await env.settle();
  assert.deepEqual([image.width, image.height], [9, 7]);
  return { image, entry };
}
function paint(renderer, image, descriptor = { x: 219, y: 377, up: false }, choice) {
  // Other layers are absent controls. The real clear/arrow/choice composition
  // executes; this test neither calls the app owner nor claims a whole route.
  const resolved = { state: { arrow: descriptor }, showMap: null, geometry: null, arrowImage: image };
  const result = renderer.paintComposedScene(resolved, { choice });
  assert.equal(result.status, 'painted');
}

test('original ELF arrow leaf selects child4/anchor9 and changes only Y on modulo6 phase1', () => {
  const native = readReviewedNative(readFileSync(resolve(ROOT, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(native.sha256, ELF_SHA);
  for (const [at, hex] of [
    [0x36134, '09e0a0e3'], // mov lr,#9: fifth argument (anchor), stored at sp below
    [0x3613c, '0610a0e3'], // mov r1,#6 in the reviewed remainder calculation
    [0x36158, '010053e3'], // cmp remainder,#1
    [0x3615c, '0530a011'], // movne r3,r5: ordinary Y
    [0x36160, '01304502'], // subeq r3,r5,#1: phase1 Y-only change
    [0x36164, '0420a0e1'], // mov r2,r4: X unchanged
    [0x36168, '0410a0e3'], // mov r1,#4: child4
    [0x3616c, '00e08de5'], // str lr,[sp]: anchor9 fifth argument
    [0x36170, 'c72300eb'], // BL Gbm_DrawGbmImg, not a line primitive
  ]) assert.equal(native.read(at, 4).toString('hex'), hex, `reviewed native @${at.toString(16)}`);
  const call = native.read(0x36170, 4).readUInt32LE();
  assert.equal(0x36170 + 8 + ((call << 8) >> 8) * 4, 0x3f094);
});

test('Approved ROP1-B142 (S20-01): decoded 9x7 asset has the literal 23 ink pixels, 28 opaque black outline pixels, and 12 transparent key pixels', () => withCanvas(async env => {
  const renderer = new Renderer(env.createCanvas(WIDTH, HEIGHT)), { image } = await arrowAsset(env, renderer);
  const data = image.getContext('2d').getImageData(0, 0, 9, 7).data;
  let count = 0, outlineCount = 0, transparentCount = 0;
  for (let y = 0; y < 7; y++) for (let x = 0; x < 9; x++) {
    const pixel = [...data.subarray((y * 9 + x) * 4, (y * 9 + x) * 4 + 4)];
    const ink = INK.some(([dx, dy]) => dx === x && dy === y);
    const outline = BLACK_OUTLINE.some(([dx, dy]) => dx === x && dy === y);
    if (ink) { assert.deepEqual(pixel, ARROW_RGBA); assert.equal(packedWord(...pixel), ARROW_WORD); count++; }
    else if (outline) { assert.deepEqual(pixel, BLACK_RGBA, `opaque black outline pixel ${x},${y}`); outlineCount++; }
    else { assert.equal(pixel[3], 0, `transparent magenta-key pixel ${x},${y}`); transparentCount++; }
  }
  assert.equal(count, 23);
  assert.equal(outlineCount, 28);
  assert.equal(transparentCount, 12);
}));

test('actual composed renderer matches literal native full-frame pixels for phases0..5 and 1000/1001/0 wrap descriptors', () => withCanvas(async env => {
  const renderer = new Renderer(env.createCanvas(WIDTH, HEIGHT)), { image } = await arrowAsset(env, renderer);
  const phases = [0, 1, 2, 3, 4, 5, 1000, 1001, 0], frames = [];
  for (const phase of phases) {
    // Explicit renderer-leaf descriptor control: this does NOT prove the app
    // advances/wraps MainFrame correctly or chooses whether an arrow exists.
    const descriptor = { x: 219, y: 377, up: phase % 6 === 1 };
    paint(renderer, image, descriptor);
    frames.push(assertFrame(renderer, expectedFrame(descriptor), `phase${phase}`));
  }
  for (const i of [2, 3, 4, 5, 6, 7, 8]) assert.deepEqual(frames[i].rgba, frames[0].rgba);
  let shiftedPixels = 0;
  for (let p = 0; p < PIXELS; p++) if (frames[0].words[p] !== frames[1].words[p]) shiftedPixels++;
  assert.equal(shiftedPixels, 14, 'same original bitmap, one-pixel Y shift, not an off phase');
}));

test('actual renderer clips the original ink at all framebuffer edges without changing any outside pixel', () => withCanvas(async env => {
  const renderer = new Renderer(env.createCanvas(WIDTH, HEIGHT)), { image } = await arrowAsset(env, renderer);
  for (const descriptor of [
    { x: -5, y: 10, up: false }, { x: 236, y: 10, up: false },
    { x: 10, y: -3, up: false }, { x: 10, y: 398, up: false },
    { x: 236, y: 398, up: false }, { x: -5, y: -3, up: true },
    { x: 10, y: 0, up: true }, { x: 240, y: 400, up: false },
    { x: -9, y: 10, up: false }, { x: 10, y: -7, up: false },
  ]) {
    paint(renderer, image, descriptor);
    assertFrame(renderer, expectedFrame(descriptor), JSON.stringify(descriptor));
  }
}));

test('an absent arrow or unavailable resolved image leaves the complete black/opaque framebuffer unchanged', () => withCanvas(async env => {
  const renderer = new Renderer(env.createCanvas(WIDTH, HEIGHT)), { image } = await arrowAsset(env, renderer);
  paint(renderer, image); // Seed a previous visible arrow: absence must really clear it.
  paint(renderer, image, null);
  assertFrame(renderer, expectedFrame({ present: false }), 'descriptor absent');
  paint(renderer, null);
  assertFrame(renderer, expectedFrame({ present: false }), 'resolved image absent');
}));

test('arrow is fully painted exactly once before the actual composition choice callback', () => withCanvas(async env => {
  const renderer = new Renderer(env.createCanvas(WIDTH, HEIGHT)), { image } = await arrowAsset(env, renderer), calls = [];
  const draw = renderer.drawAnchored.bind(renderer);
  renderer.drawAnchored = (...args) => { calls.push({ kind: 'arrow', image: args[0], x: args[1], y: args[2], anchor: args[3] }); return draw(...args); };
  paint(renderer, image, { x: 219, y: 377, up: false }, target => {
    calls.push({ kind: 'choice' });
    assert.equal(target, renderer);
    assertFrame(target, expectedFrame(), 'complete arrow must exist upon choice callback entry');
    // A visible callback marker proves there is no later arrow repaint that
    // could restore the original orange pixel or duplicate the callback.
    target.ctx.fillStyle = 'rgb(0,255,0)'; target.ctx.fillRect(220, 378, 1, 1);
  });
  assert.deepEqual(calls.map(c => c.kind), ['arrow', 'choice']);
  assert.equal(calls[0].image, image); assert.deepEqual([calls[0].x, calls[0].y, calls[0].anchor], [219, 377, 9]);
  const expected = expectedFrame();
  expected.rgba.set([0, 255, 0, 255], (378 * WIDTH + 220) * 4); expected.words[378 * WIDTH + 220] = 0x07e0; expected.visibleInk--;
  assertFrame(renderer, expected, 'callback remains above arrow, once only');
}));

test('independent whole-frame oracle detects wrong child, color, Y phase and always-arrow negative controls', () => withCanvas(async env => {
  const renderer = new Renderer(env.createCanvas(WIDTH, HEIGHT)), { image } = await arrowAsset(env, renderer);
  const wrongEntry = entryFor(env, 3), wrongChild = await renderer.loadImage(wrongEntry.src, wrongEntry.format); await env.settle();
  const wrongColor = env.createCanvas(9, 7), colorCtx = wrongColor.getContext('2d');
  colorCtx.drawImage(image, 0, 0);
  const pixels = colorCtx.getImageData(0, 0, 9, 7);
  for (let i = 0; i < pixels.data.length; i += 4) if (pixels.data[i + 3]) pixels.data[i] = 232;
  colorCtx.putImageData(pixels, 0, 0);
  const mutants = [
    { name: 'wrong child3', source: wrongChild, descriptor: { x: 219, y: 377, up: false }, expected: expectedFrame() },
    { name: 'wrong RGB565 red channel', source: wrongColor, descriptor: { x: 219, y: 377, up: false }, expected: expectedFrame() },
    { name: 'missing phase1 Y shift', source: image, descriptor: { x: 219, y: 377, up: false }, expected: expectedFrame({ up: true }) },
    { name: 'always arrow despite absent descriptor', source: image, descriptor: { x: 219, y: 377, up: false }, expected: expectedFrame({ present: false }) },
  ];
  for (const mutant of mutants) {
    paint(renderer, mutant.source, mutant.descriptor);
    const actual = actualFrame(renderer);
    assert.notDeepEqual(actual.words, mutant.expected.words, `${mutant.name}: RGB565 oracle must reject`);
    assert.notDeepEqual(actual.rgba, mutant.expected.rgba, `${mutant.name}: RGBA oracle must reject`);
    assert.throws(() => assertFrame(renderer, mutant.expected, mutant.name), assert.AssertionError);
  }
}));
});

// --- tests/rop1-text-raw-completion.test.js ---
await __suiteDescribe("rop1-text-raw-completion", async () => {
const root = resolve(__TESTS_DIR, '..');
const host = extractHostFunctions(readAuditHostSources(root), HOST_NAMES), modules = await loadDialogueChoiceModules(root);
const textOp = [37, 255, 7], noop = () => {};
function make(text, { command = textOp, textMode = 'basic', candidate = host } = {}) {
  const h = makeDialogueChoiceHost(candidate, modules, { opcode: 37, text, command, textMode }), c = h.ctx;
  Object.assign(c, { request: 1, pendingActions: [], paintBusy: false,
    quickSaveOwnsInput: () => false, runAction: (_label, action) => action(1), consumeEntryEffects: noop });
  const paintOwner = c.runtime.paintOwner ?? (typeof c.api.paintOwner === 'function' ? c.api.paintOwner() : c.api.paintOwner);
  paintOwner.busy = () => c.paintBusy;
  c.paintOwner = paintOwner;
  h.paint(); return h;
}

test('original escape/raw-step and distinct center/right anchor branches remain hash-pinned', () => {
  const n = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const branch = at => { const w = n.read(at, 4).readUInt32LE(); assert.equal(w >>> 24, 0xeb); return at + 8 + ((w << 8) >> 8) * 4; };
  for (const [at, target] of [[0x37334, 0x472c0], [0x37370, 0x47178], [0x472ec, 0x47084],
    [0x47b90, 0x47490], [0x47ff4, 0x47490], [0x47f20, 0x470d8]]) assert.equal(branch(at), target);
  assert.equal(n.read(0x472e0, 4).readUInt32LE(), 0xe3530020, 'basic raw step skips spaces');
  assert.equal(n.read(0x47094, 4).readUInt32LE(), 0xe3500026, 'ampersand is a raw escape');
});

test('page raw ranges preserve UTF-16 source indices and invisible page-end characters', () => {
  const raw = '}가;나;다;&|라&';
  const pages = layoutText(raw, { width: 218, maxLines: 3 }).pages;
  assert.deepEqual(pages.map(p => [p.rawStart, p.rawEnd]), [[0, 7], [7, raw.length]]);
  assert.equal(raw.slice(pages[0].rawStart, pages[0].rawEnd), '}가;나;다;');
  const supplementary = layoutText('😀A&').pages[0];
  assert.deepEqual(supplementary.lines[0].items.map(i => i.rawIndex), [0, 2]);
  assert.equal(supplementary.rawEnd, 4, 'metadata is UTF-16, not an original byte count');
});

for (const suffix of ['&', '&|{}$\\', ';', ';&|', '   ']) {
  test(`terminal raw controls complete with the last glyph: ${JSON.stringify(suffix)}`, () => {
    const h = make('}가나' + suffix), c = h.ctx;
    const total = ('}가나' + suffix).length;
    assert.equal(h.step().revealed, 1);
    const lastGlyph = h.step();
    // Approved ROP1-B298 (S01-R27-02): the APK spends one more tick on the tail; the port absorbs it on the last-glyph tick, so the arrow is already up.
    assert.equal(lastGlyph.revealed, c.flatPageItems(c.pagesCache.pages[0]).length);
    assert.equal(c.pagesCache.nativeRawOffset, total); assert.equal(lastGlyph.arrow, true);
    h.paint(); h.paint(); assert.equal(c.pagesCache.nativeRawOffset, total, 'repaints cannot move the completed offset');
    const settled = h.step(); assert.equal(settled.revealed, lastGlyph.revealed); assert.equal(settled.arrow, true);
    assert.equal(c.pagesCache.nativeRawOffset, total);
  });
}

test('ordinary last printable character is complete immediately, without a synthetic delay', () => {
  const h = make('AB'); assert.equal(h.step().arrow, false); assert.equal(h.step().arrow, true);
});

test('empty and all-control pages initialize their raw range without inventing a glyph', () => {
  for (const raw of ['', '&|;', '   ']) {
    const h = make(raw, { command: [14, 1, ...textOp] });
    // Approved ROP1-B140 (S09-01): unconsumed control/space pages suppress birth arrow until rawEnd is reached; '' is 0/0 revealed.
    assert.equal(h.step().arrow, raw.length === 0, 'newborn unconsumed raw range suppresses birth arrow');
    assert.equal(h.step().revealed, 0); assert.equal(h.paints.at(-1).arrow, true);
    assert.equal(h.ctx.pagesCache.nativeRawOffset, raw.length);
  }
});

test('word mode absorbs trailing escapes after a punctuation delimiter on the same tick', () => {
  const word = make('가나&|', { textMode: 'word' });
  assert.equal(word.step().revealed, 2); assert.equal(word.paints.at(-1).arrow, true);
  const punctuation = make('가나.&|', { textMode: 'word' });
  // Approved ROP1-B298 (S01-R27-02): the APK needs one more word tick for the tail after the delimiter; the port absorbs it, so the arrow is up at once.
  assert.equal(punctuation.step().revealed, 3); assert.equal(punctuation.paints.at(-1).arrow, true);
  assert.equal(punctuation.step().arrow, true);
});

test('a completed trailing page advances with one click', () => {
  const h = make('AB&', { command: [...textOp, 14, 10] });
  h.step(); const last = h.step();
  // Approved ROP1-B298 (S01-R27-02): the second tick already absorbs the tail; one OK retires instead of spending a first OK on the empty tick.
  assert.equal(last.arrow, true); assert.equal(h.ctx.pagesCache.nativeRawOffset, 3);
  // Pack1 queue-and-schedule: the click only reserves proceed; the next natural dialogue tick retires it.
  h.ctx.advanceInput(); assert.equal(h.session.wait, 'dialogue'); assert.equal(h.session.hasPendingNativeWaitAck(), true);
  assert.equal(h.paints.at(-1).arrow, true); assert.equal(h.ctx.pagesCache.nativeRawOffset, 3);
  h.step(); assert.equal(h.session.wait, 'delay');
});

test('later-page raw offsets reset to that page, while the birth-arrow latch stays false', () => {
  const h = make('A;B;C;D&'), c = h.ctx;
  for (let i = 0; i < 2; i++) h.step(); assert.equal(h.paints.at(-1).arrow, false);
  // Approved ROP1-B298 (S01-R27-02): the first page's trailing ';' is absorbed on its last glyph, so the arrow is up after three ticks.
  h.step(); assert.equal(h.paints.at(-1).arrow, true);
  // Each click reserves proceed; the following natural tick turns the completed page.
  c.advanceInput(); assert.equal(c.pageIndex, 0); assert.equal(h.paints.at(-1).arrow, true);
  h.step(); assert.equal(c.pageIndex, 1); assert.equal(c.pagesCache.nativeRawOffset, 6);
  assert.equal(c.pagesCache.nativePagePending, false); assert.equal(h.paints.at(-1).arrow, false);
  // Approved ROP1-B298 (S01-R27-02): the second page's trailing '&' is absorbed on its only glyph tick.
  assert.equal(h.step().revealed, 1); assert.equal(c.pageIndex, 1); assert.equal(c.pagesCache.nativeRawOffset, 8);
  assert.equal(h.paints.at(-1).arrow, true);
});

test('same-key textbox replacement and serialized session replacement reset raw progress independently', () => {
  const h = make('AB&', { command: [...textOp, ...textOp] }), c = h.ctx;
  // Queue-and-schedule: the birth click is retained across the reveal, then each later click turns on its tick.
  c.advanceInput(); h.step(); h.step(); const old = h.session.dialogue; c.advanceInput(); h.step();
  assert.notEqual(h.session.dialogue, old); assert.equal(c.pagesCache.nativeRawOffset, 0);
  assert.equal(h.step().revealed, 1);
  const saved = h.session.serialize();
  c.session = modules.core.GameSession.deserialize(JSON.parse(JSON.stringify(saved)), {
    maps: h.session.mapsById, sprites: modules.sprites, imageDimensions: Object.fromEntries(h.session.imageDims),
  });
  c.lastSnap = c.session.snapshot(); h.paint();
  assert.equal(c.pagesCache.nativeRawOffset, 0); assert.equal(c.revealShown, 0);
  assert.equal(c.pagesCache.textbox, c.session.dialogue);
});

test('a queued click on a completed trailing page cannot move raw state early', () => {
  const h = make('A&'), c = h.ctx;
  // Approved ROP1-B298 (S01-R27-02): the first tick already absorbs the tail, so the queued OK retires instead of spending a tick on it.
  h.step(); assert.equal(c.pagesCache.nativeRawOffset, 2); c.paintBusy = true;
  c.advanceInput(); assert.equal(c.pendingActions.length, 1); assert.equal(c.pagesCache.nativeRawOffset, 2);
  c.renderGame(2); h.paint(); assert.equal(c.pagesCache.nativeRawOffset, 2);
  // The released thunk only reserves proceed; the next natural tick retires the completed box.
  c.paintBusy = false; c.pendingActions.shift().thunk(); assert.equal(c.pagesCache.nativeRawOffset, 2);
  assert.equal(h.session.hasPendingNativeWaitAck(), true); h.step(); assert.equal(c.pagesCache.nativeRawOffset, 2);
  assert.equal(h.session.wait, null);
});

test('pack2/3 caller controls retain the existing glyph-only reveal policy', () => {
  for (const id of [2, 3]) {
    const h = make('A&'); h.session.gamePack = { ...h.session.gamePack, id };
    assert.equal(h.step().revealed, 1); assert.equal(h.paints.at(-1).arrow, true);
  }
});

test('Pack1 caption fixes each line to its full width without changing generic right or center policy', () => {
  const h = makeDialogueChoiceHost(host, modules, { opcode: 38, text: 'ABCD;WXYZ' }); h.paint();
  const x = []; for (let i = 0; i < 4; i++) x.push(h.step().glyphs[0].x);
  assert.deepEqual(x, [201, 201, 201, 201]);
  const page = layoutText('ABCD').pages[0], c = h.ctx;
  assert.notEqual(c.slicePageForReveal(page, 1, { align: 'right', rightEdge: 230 }).lines[0].items[0].x,
    c.slicePageForReveal(page, 4, { align: 'right', rightEdge: 230 }).lines[0].items[0].x);
  assert.notEqual(c.slicePageForReveal(page, 1, { align: 'center', wrapWidth: 218, nativeFullLineRight: true }).lines[0].items[0].x,
    c.slicePageForReveal(page, 4, { align: 'center', wrapWidth: 218, nativeFullLineRight: true }).lines[0].items[0].x);
});

test('negative control removing raw completion gating restores premature terminal-arrow display', () => {
  const needle = '&& (session?.gamePack?.id !== 1 || state.screen.pagesCache.nativeRawOffset >= page.rawEnd)';
  assert.equal(readRop1HostSources().split(needle).length, 2);
  // Approved ROP1-B298 (S01-R27-02): 'A&' now completes on the first glyph tick even with the gate,
  // so the gate is pinned on a control-only page's newborn birth frame instead.
  // Behavioral mutant (world-touch-paint precedent): flipping the session pack
  // id makes the gate's pack-1 clause pass, exactly as removing the clause did.
  const gated = make('&|;', { command: [14, 1, ...textOp] });
  const ungated = make('&|;', { command: [14, 1, ...textOp] });
  ungated.session.gamePack = { ...ungated.session.gamePack, id: 2 };
  assert.equal(ungated.step().arrow, true, 'without the gate the birth frame shows the terminal arrow');
  assert.equal(gated.step().arrow, false, 'with the gate the birth frame hides it until rawEnd is reached');
});
});

// --- tests/rop1-timer-gate.test.js ---
await __suiteDescribe("rop1-timer-gate", async () => {
  const TIMER_EVENT_BIT = __imp_3_TIMER_EVENT_BIT;
/** Pack-1 never-started timer gate probe (headless engine only, no browser).
 *
 * The E0 freeze job reported as an aside that "a non-running timer expires
 * without complaint" and called it a potential facade. This file pins the
 * probe the way the E0 job did: fresh session, no timer start, drive to
 * expiry, observe.
 *
 * Verdict pinned here: REAL DEFECT at the VM seam `GameSession.fireTimerExpiry`
 * (`src/game/vm.js:1087-1096`, read-only). It sets event bit 110 and dispatches
 * trigger 255 / chunk 11 unconditionally. The native reader
 * `GameFrame_drawTimer @0x3d240` returns without firing when the timer was
 * never armed: `[G+0x34]==0 -> return @0x3d27c-0x3d298` (HUD/loaded flag) and
 * `limit [G+0x8]+[G+0xc]==0 -> return @0x3d288-0x3d298`. A never-started timer
 * has both zero, so the native never reaches the expiry tail `@0x3d620`
 * (`setSwitchEvent(110,1)` + `TimerOff @0x3d1e8` + room branch
 * `checkAndDoEvent(-1,11) @0x3d63c-0x3d64c` / minigame branch
 * `GameOver_OnMsgOpen(0) @0x3d6a8`). Full disassembly notes live in
 * `.analysis/rop1/timer-gate.md`.
 *
 * Scope note: the HOST clock path (`tickTimer` in the frame-loop lane, read-only) IS
 * gated on `timerRun.running`, so the certified browser chains — which wait
 * naturally from a `{minutes:10,running:true}` prefix receipt with E110 clear
 * and falling countdown samples — still prove a timer ran. The hole is the VM
 * seam itself, which RoP2 (`src/packs/rop2/application/vm.js:1347`) and RoP3
 * (`src/packs/rop3/application/vm.js:1654`) both gate with a `has not reached zero`
 * throw, while RoP4 refuses outright (`halt ... unmapped`). RoP2 is the model
 * for the fix (diff in `.analysis/rop1/timer-gate.md`, NOT applied).
 *
 * Tests:
 * - `probe ...` (GREEN): demonstrate the defect; passes on today's code and
 *   must be re-pinned once the gate lands.
 * - `RED-BY-DESIGN ...` (RED): the desired gate; fails today, goes green with
 *   the fix. Run greens alone with
 *   `node --test --test-name-pattern="probe|sibling|terminal" tests/rop1-timer-gate.test.js`.
 * - `sibling ...` (GREEN): packs 2/3/4 do not have this hole.
 * - `terminal ...` (GREEN): endings 0/8's certified terminal predicates pin
 *   "timer stopped", which a never-started timer also satisfies — the smallest
 *   closing assertion is quoted in the analysis file, not applied.
 */

/** Minimal synthetic pack-1 map: chunk 11 enqueues F1, which sets bit 39. */
function synthMap({ id = 900, conds = null, funcs = null } = {}) {
  const c = conds ?? Object.assign(Array.from({ length: 12 }, () => ''), { 11: '02' });
  return {
    id,
    imageId: 0,
    doors: [],
    conditions: { chunks: c.map((hex, i) => ({ id: i, hex })) },
    functions: { chunks: (funcs ?? ['', '1605', '372701']).map((hex, i) => ({ id: i, hex })) },
  };
}
const synthSession = (map) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
});

function driveToIdle(session, limit = 300000) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return v;
    if (n++ > limit) throw new Error(`drive stall wait=${v.wait} func=${v.funcId} pc=${v.pc}`);
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else session.tick();
  }
}

test('probe: pack-1 constants are pack 1\'s own (chunk 11 / bit 110)', () => {
  assert.equal(TIMER_EVENT_CHUNK, 11);
  assert.equal(TIMER_EVENT_BIT, 110);
});

test('FIXED (was the defect probe): a never-started pack-1 timer no longer expires', () => {
  // This test used to assert the DEFECT: it drove a fresh session with the
  // timer never started, called fireTimerExpiry(), and pinned that the seam
  // accepted it -- setting event bit 110, running chunk 11 and publishing a
  // timerExpiry effect out of nothing. That was real: the port fired where
  // GameFrame_drawTimer @0x3d240 returns early twice ([G+0x34] == 0 @0x3d27c,
  // limit [G+0x8]+[G+0xc] == 0 @0x3d288) and never reaches its expiry tail.
  //
  // The gate is now in src/game/vm.js, so the defect assertions are inverted
  // into fix assertions: NOTHING may move.
  const s = synthSession(synthMap());
  s.loadMap(900);
  driveToIdle(s);
  assert.deepEqual(s.snapshot().timer, { minutes: 0, running: false });
  assert.equal(getSwitchEvent(s.game, TIMER_EVENT_BIT), 0, 'E110 clear before the probe');
  assert.throws(
    () => s.fireTimerExpiry(),
    /never started/,
    'the seam refuses a timer that was never started',
  );
  const end = driveToIdle(s);
  assert.equal(getSwitchEvent(s.game, TIMER_EVENT_BIT), 0, 'event bit 110 still clear -- nothing fired');
  assert.equal(((end.switches.events[4] ?? 0) & 0b10000000), 0, 'chunk 11 did NOT run');
  assert.ok(
    !s.effects.some((e) => e.type === 'timerExpiry'),
    'no timerExpiry effect published',
  );
  // A move back -- this test failing because the call SUCCEEDS -- means the
  // gate was removed and pack 1 can again fire a clock that never ran.
});

test('fireTimerExpiry refuses a never-started timer (RoP2/RoP3 model) -- was red-by-design, now GREEN', () => {
  const s = synthSession(synthMap());
  s.loadMap(900);
  driveToIdle(s);
  assert.deepEqual(s.snapshot().timer, { minutes: 0, running: false });
  assert.throws(
    () => s.fireTimerExpiry(),
    /has not reached zero|not running|never started/i,
    'the seam must gate on a genuinely running-and-expired clock',
  );
});

test('sibling pack 2 gates this correctly (model for the fix)', () => {
  const s = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  assert.throws(() => s.fireTimerExpiry(), /has not reached zero/);
});

test('sibling pack 3 gates this correctly', () => {
  const map = {
    id: 0,
    imageId: 0,
    doors: [],
    conditions: { count: 1, chunks: [{ id: 0, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '1f3c0000' }] },
    strings: { count: 0, entries: [] },
  };
  const g = new RoP3GameSession({
    maps: [map],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK,
    clearCount: 0,
    endSections: null,
  });
  g.enterMap(0);
  assert.throws(() => g.fireTimerExpiry(), /has not reached zero/);
});

test('sibling pack 4 has no silent hole (refuses outright)', () => {
  const s = new RoP4GameSession({
    maps: [{
      id: 990,
      imageId: 0,
      doors: [],
      functions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      conditions: { count: 1, chunks: [{ id: 0, hex: '00' }] },
      strings: { count: 0, entries: [] },
    }],
    sprites: [],
    imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: { id: 4 },
    clearCount: 0,
  });
  s.mapId = 990;
  assert.throws(() => s.fireTimerExpiry(), /unmapped/i);
});

function e0Snap(overrides = {}) {
  const events = new Array(14).fill(0);
  events[13] = 64; // E110 set
  return {
    mapId: 19,
    funcId: 29,
    wait: 'gameover',
    pendingRequest: { type: 'gameover', id: 0 },
    timer: { minutes: 0, running: false },
    clearCount: 0,
    switches: { events },
    ...overrides,
  };
}

function e8Snap(overrides = {}) {
  const events = new Array(17).fill(0);
  events[13] = 64; // E110
  events[15] = 128; // E127
  events[16] = 1; // E128
  return {
    mapId: 21,
    funcId: 0,
    wait: 'gameover',
    pendingRequest: { type: 'gameover', id: 0 },
    switches: { events },
    timer: { minutes: 0, running: false },
    clearCount: 0,
    ...overrides,
  };
}

test('terminal: ending0 predicate passes on never-started timer values (stopped != ran)', () => {
  // Quote of the assertion under test
  // (`tests/headless/fresh-ending0-route.mjs:274`):
  //   if (snap.timer?.minutes !== 0 || snap.timer?.running !== false) {
  //     return { ok:false, reason: `timer not stopped (...)` };
  //   }
  // {minutes:0,running:false} is both "stopped after a run" AND "never started":
  // the predicate cannot tell them apart.
  assert.deepEqual(isTimeoutTerminalSnap(e0Snap()), { ok: true });
  assert.deepEqual(
    isTimeoutTerminalSnap(e0Snap({ timer: { minutes: 10, running: true } })).ok,
    false,
    'only a still-running timer is rejected',
  );
});

test('terminal: ending8 predicate passes on never-started timer values (stopped != ran)', () => {
  // Quote of the assertion under test
  // (`tests/headless/fresh-ending8-route.mjs:219`):
  //   if (snap.timer?.minutes !== 0 || snap.timer?.running !== false) {
  //     return { ok:false, reason: `timer not stopped (...)` };
  //   }
  assert.deepEqual(isEnding8TimeoutTerminalSnap(e8Snap()), { ok: true });
  const running = e8Snap();
  running.timer = { minutes: 10, running: true };
  assert.equal(isEnding8TimeoutTerminalSnap(running).ok, false, 'only a still-running timer is rejected');
});
});

// --- tests/rop1-timer-pause-zero-expiry.test.js ---
await __suiteDescribe("rop1-timer-pause-zero-expiry", async () => {
// Pack-1 room timer: pausing an armed clock at (or past) zero must not lose
// the room timeout, and the expiry seam must stay unreachable early.
//
// Native ground truth (libroomofprey1.arm32): GameFrame_TimerPause(1)
// @0x3d0cc accumulates elapsed into [G+0x18] (0x3d10c-0x3d128) and stores the
// pause byte at [G+0x20] (0x3d0f8); the PAUSED GameFrame_drawTimer path
// @0x3d268-0x3d278 reuses that stored elapsed, passes the loaded/limit gates
// @0x3d27c/@0x3d288, draws the digits, then runs the same unsigned-64
// elapsed>=limit compare (high words @0x3d60c/0x3d614/0x3d618, low words
// @0x3d6b8-0x3d6c4) whose tail @0x3d620 sets bit 110, runs TimerOff, and
// routes checkAndDoEvent(-1,11) / GameOver(0). GameFrame_Process @0x3dde4
// auto-unpauses via TimerPause(0) without touching accumulated elapsed, so
// the first running draw after a pause fires too.
//
// Real play that reaches the pause-at-zero defect: map 17 (F14 op22[10]
// arms the 10-minute gas clock at the wall-break; the ending-0/8 routes
// carry {minutes:10,running:true} with chunk-11 maps in the corpus) with
// the deadline passed but the zero receipt not yet consumed by a successful
// room paint, then a menu-notebook key, app-hide, or confirm-pause admitted
// in that window. The port used to snapshot remainingMs=0 and stop, hiding
// the strip and making resume/expiry impossible.
//
// What is real here: the extracted host functions (pauseTimer,
// buildSceneState, finishNativeRoomTimerPaint, stopTimer, timerRemainingMs),
// real GameSession VMs with a synthetic chunk-11 map, the real public-asset
// manifest (timer strip), and the real isRoomIdle predicate. Clock,
// menus, paint ownership, and audio/chrome syncs are explicit doubles. The
// full renderGame transaction cannot run on machines without the shared
// .analysis records, so the receipt-issuance half is pinned by a narrow
// source-shape assertion plus behavioral halves on both sides of it.

const root = resolve(__TESTS_DIR, '..');
const host = extractHostFunctions(readAuditHostSources(root), HOST_NAMES);
const modules = await loadDialogueChoiceModules(root);
const noop = () => {};

/** Minimal synthetic pack-1 map: chunk 11 enqueues F1, which sets bit 39. */
function synthMap({ id = 900 } = {}) {
  const conds = Object.assign(Array.from({ length: 12 }, () => ''), { 11: '02' });
  return {
    id,
    imageId: 0,
    doors: [],
    conditions: { chunks: conds.map((hex, i) => ({ id: i, hex })) },
    functions: { chunks: ['', '1605', '372701'].map((hex, i) => ({ id: i, hex })) },
  };
}

function synthSession(map) {
  const session = new GameSession({
    mapsJson: { maps: [map] },
    spritesJson: { sprites: [] },
    imageDimensions: { 0: { w: 275, h: 206 } },
  });
  assert.equal(session.gamePack.id, 1, 'precondition: pack-1 session');
  session.loadMap(map.id);
  return session;
}

function driveToIdle(session, limit = 300000) {
  let n = 0;
  for (;;) {
    const v = session.snapshot();
    if (v.status !== 'waiting') return v;
    if (n++ > limit) throw new Error(`drive stall wait=${v.wait} func=${v.funcId} pc=${v.pc}`);
    if (v.wait === 'dialogue') session.advanceDialogue();
    else if (v.wait === 'popup') session.dismissPopup();
    else if (v.wait === 'select') session.respondSelect(0);
    else session.tick();
  }
}

/** Arm the VM clock the honest way: opcode 22 through the real VM. */
function armVmTimer(session, minutes) {
  session.execute({ id: 0, pc: 0 }, { opcode: 22, offset: 0, operands: Uint8Array.of(minutes) });
  session.drainEffects();
  assert.deepEqual(session.snapshot().timer, { minutes, running: minutes !== 0 });
}

function tinyTimerCtx({ packId = 1, now = 1000 } = {}) {
  const state = { now };
  const c = createRop1HostContext({
    session: { gamePack: { id: packId } },
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    timerExpired: false,
    pendingNativeQuickSave: null,
    pendingNativeMenuOpen: null,
    pendingRoomTimerResume: null,
    GAME_PACK: { id: packId },
    Date: { now: () => state.now },
    performance: { now: () => state.now },
  });
  return { c, clock: value => { state.now = value; } };
}

test('T1: pack-1 pause at zero keeps an expired-while-paused latch (was: silent loss)', () => {
  const h = tinyTimerCtx();
  h.c.startTimer(1, 1);
  h.clock(1000 + 60000); // deadline reached, zero receipt not yet consumed
  assert.equal(h.c.timerRemainingMs(), 0);
  h.c.pauseTimer(); // menu key / app-hide / confirm admitted in that window
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRun.remainingMs, 0);
  assert.equal(h.c.timerRun.minutes, 1, 'still armed: minutes is the configured limit');
  assert.equal(h.c.timerRun.expiredWhilePaused, true,
    'native TimerPause(1) keeps elapsed>=limit pending for the next room draw');
});

test('T1 guard: pause with remaining time latches nothing and preserves the remainder', () => {
  const h = tinyTimerCtx();
  h.c.startTimer(10, 1);
  h.clock(1000 + 4000);
  h.c.pauseTimer();
  assert.equal(h.c.timerRun.running, false);
  assert.equal(h.c.timerRun.remainingMs, 600000 - 4000);
  assert.equal(h.c.timerRun.expiredWhilePaused ?? false, false);
});

test('T1 guard: other packs keep byte-identical legacy pause scalars (latch unread there)', () => {
  const h = tinyTimerCtx({ packId: 2 });
  h.c.startTimer(1, 1);
  h.clock(1000 + 60000);
  h.c.pauseTimer();
  // Spread out of the vm realm: strict deepEqual also compares prototypes.
  const { running, endsAt, remainingMs, minutes } = h.c.timerRun;
  assert.deepEqual({ running, endsAt, remainingMs, minutes },
    { running: false, endsAt: 61000, remainingMs: 0, minutes: 1 });
  // The latch may be recorded, but no pack-2..6 path reads it: the HUD,
  // receipt, and finish consumers are all pack-1-gated (see below).
});

function sceneFixture() {
  const h = makeDialogueChoiceHost(host, modules, { opcode: 37 });
  const c = h.ctx;
  const session = synthSession(synthMap());
  driveToIdle(session);
  armVmTimer(session, 1);
  const idle = session.snapshot();
  assert.equal(isRoomIdle(idle), true, 'precondition: idle room owns the frame');
  let now = 1000;
  Object.assign(c, {
    session,
    lastSnap: idle,
    GAME_PACK: { id: 1 },
    Date: { now: () => now },
    performance: { now: () => now },
  });
  return { c, session, clock: value => { now = value; } };
}

test('T1: the returned room draws the zero strip while expiry is pending (was: hidden)', () => {
  const h = sceneFixture();
  // Host state exactly as pauseTimer leaves it after the T1 pause-at-zero.
  h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 1, expiredWhilePaused: true };
  const scene = h.c.buildSceneState(h.c.lastSnap);
  assert.deepEqual({ ...scene.timer }, { remainingMs: 0, paused: true },
    'native paused drawTimer draws zero digits before the tail fires');
  assert.ok(scene.timerStrip?.url, 'zero strip art resolves for the pending paint');
});

test('T1 guard: a disarmed stopped-zero clock stays hidden', () => {
  const h = sceneFixture();
  h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 0 };
  const scene = h.c.buildSceneState(h.c.lastSnap);
  assert.equal(scene.timer, null);
  assert.equal(scene.timerStrip, null);
});

test('T1 guard: other packs hide a stopped-zero clock even if the field is present', () => {
  const h = sceneFixture();
  h.c.GAME_PACK = { id: 3 };
  h.c.timerRun = { running: false, endsAt: 0, remainingMs: 0, minutes: 1, expiredWhilePaused: true };
  const scene = h.c.buildSceneState(h.c.lastSnap);
  assert.equal(scene.timer, null);
  assert.equal(scene.timerStrip, null);
});

function finishFixture({ packId = 1 } = {}) {
  const session = synthSession(synthMap());
  driveToIdle(session);
  armVmTimer(session, 1);
  assert.equal(isRoomIdle(session.snapshot()), true, 'precondition: idle room owns the frame');
  if (packId !== 1) session.gamePack = { ...session.gamePack, id: packId };
  const c = createRop1HostContext({
    session,
    request: 1,
    gate: { issue: () => 1, isCurrent: token => token === 1 },
    timerRun: { running: false, endsAt: 0, remainingMs: 0, minutes: 1, expiredWhilePaused: true },
    timerExpired: false,
    halt: false,
    paused: false,
    mg: null,
    nativeMenu: { isOpen: () => false },
    minimapController: { isOpen: () => false },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    pendingNativeQuickSave: null,
    pendingNativeMenuOpen: null,
    lastSnap: session.snapshot(),
    syncPlacedBank: noop,
    ensureTrack: noop,
    trackKeyFor: () => null,
    syncChrome: noop,
  });
  const receipt = {
    session, request: 1, timer: c.timerRun, mapId: 900, remainingMs: 0, consumed: false,
  };
  return { c, session, receipt };
}

test('T1: the first returned idle-room paint consumes the latch as a zero receipt', () => {
  const h = finishFixture();
  assert.equal(getSwitchEvent(h.session.game, 110), 0, 'E110 clear before the paint');
  // Receipt shaped exactly as renderGame issues it: same session/request/
  // timer identity, the painted map, and the drawn zero.
  const fired = h.c.finishNativeRoomTimerPaint(h.receipt);
  assert.equal(fired, true, 'latched zero consumes without requiring running');
  assert.equal(h.receipt.consumed, true);
  assert.equal(getSwitchEvent(h.session.game, 110), 1, 'native tail sets bit 110');
  assert.deepEqual({ ...h.c.timerRun }, { running: false, endsAt: 0, remainingMs: 0, minutes: 0 },
    'native tail runs TimerOff');
  assert.ok(h.session.effects.some(e => e.type === 'timerExpiry'));
  const end = driveToIdle(h.session);
  assert.equal(((end.switches.events[4] ?? 0) & 0b10000000), 0b10000000,
    'chunk 11 ran (bit 39 set by F1)');
});

test('T1 guard: a re-armed clock invalidates the old latched receipt', () => {
  const h = finishFixture();
  h.c.timerRun = { running: true, endsAt: 61000, remainingMs: 60000, minutes: 1 };
  const fired = h.c.finishNativeRoomTimerPaint(h.receipt);
  assert.equal(fired, false);
  assert.equal(getSwitchEvent(h.session.game, 110), 0);
});

test('T3/F-01 contract pin: the host cannot fire early through its only pack-1 path', () => {
  // The native tail requires elapsed>=limit (@0x3d60c-0x3d6c8); the pack-1
  // VM is clockless by design, so the host enforces it with the zero
  // receipt. This pins that the seam stays unreachable early: a nonzero
  // (early) receipt never fires, before and after the T1 change.
  const h = finishFixture();
  h.c.timerRun = { running: true, endsAt: 61000, remainingMs: 60000, minutes: 1 };
  const early = {
    session: h.session, request: 1, timer: h.c.timerRun, mapId: 900,
    remainingMs: 60000, consumed: false,
  };
  const fired = h.c.finishNativeRoomTimerPaint(early);
  assert.equal(fired, false);
  assert.equal(early.consumed, false);
  assert.equal(getSwitchEvent(h.session.game, 110), 0, 'E110 stays clear on early receipt');
  assert.deepEqual(h.session.snapshot().timer, { minutes: 1, running: true }, 'clock still armed');
});

test('T1: renderGame issues the zero receipt for the latched clock, not only for running ones', () => {
  // Narrow source-shape pin: the full renderGame transaction needs the
  // shared .analysis records, so it cannot run on every machine. The
  // behavioral halves (latch set, zero drawn, latched receipt consumed)
  // are proven above against the real functions; this pins the remaining
  // issuance condition between them.
  assert.match(readRop1HostSources(), /run\.running \|\| run\.expiredWhilePaused === true/,
    'roomTimerPaint admits the expired-while-paused clock');
});
});

// --- tests/rop1-title-options-fixed.test.js ---
await __suiteDescribe("rop1-title-options-fixed", async () => {
/** Proof test: pack 1 title options UI fix.
 *
 * Verifies:
 * 1. Native ARM disassembly words from libroomofprey1.arm32:
 *    - OptionMenu_drawBg @0x5abec reads CX = W >> 1, CY = H >> 1
 *    - nogame: labelX = CX - 50, baseY = CY - 46, separatorX = CX + 20, barStartX = CX + 5, markerX = CX - 30
 *    - ingame: labelX = 67, baseY = CY - 80, separatorX = 137, barStartX = 122, markerX = 87
 *    - pitch = 24, markerY = rowY + 10, marker anchor = 0x11, child 3
 *    - volume row 0: subs r3, r3, #0; movne r3, #1 (any non-zero is ON/1, 0 is OFF/0)
 *    - GMenuFrame_drawNote: notebook s/RCNO at (CX, CY), heading p/RMMT[3] at (CX + 62, CY - 75) anchor 0x21
 *    - drawCancel: c/RPT1[9] at (W, H) anchor 0x24, zone (W - 52, H - 32, 50, 30)
 * 2. Exact geometry at 240x400 (faithful backward compatibility):
 *    - nogame: 70, 154, 140, 125, 90
 *    - ingame: 67, 120, 137, 122, 87
 * 3. Exact geometry at 320x480 (display-aware scaling without hardcoded coordinates):
 *    - nogame: 110, 194, 180, 165, 130
 *    - ingame: 67, 160, 137, 122, 87
 * 4. Volume robustness: optionSelectedLeft(0, v) and optionApplyIntents(0, v) for arbitrary values
 * 5. Full plan paint: verify ops and positions at both resolutions.
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const nativeBinaryPath = path.join(here, '..', '.analysis', 'rop4', 'native', 'libroomofprey1.arm32');
const RTCM = Array.from({ length: 15 }, (_, i) => getRtcm(i));

const sprites = loadSprites(JSON.parse(
  fs.readFileSync(path.join(here, '..', 'public', 'assets', 'sprites.json'), 'utf8'),
));
const rcno = sprites.get('s/RCNO');

test('native words: libroomofprey1.arm32 OptionMenu_drawBg and related routines', () => {
  const buf = fs.readFileSync(nativeBinaryPath);

  // Helper to read 32-bit LE word at file offset
  const readWord = (addr) => buf.readUInt32LE(addr);

  // 1. OptionMenu_drawBg @0x5abec:
  // 0x5ac10: ldr r2, [r3, #0x50] -> CY
  assert.equal(readWord(0x5ac10), 0xe5932050, 'ldr r2, [r3, #0x50] (CY)');
  // 0x5ac1c: ldreq r8, [r3, #0x4c] -> CX
  assert.equal(readWord(0x5ac1c), 0x0593804c, 'ldreq r8, [r3, #0x4c] (CX)');
  // 0x5ac20: sub r5, r2, #0x50 -> CY - 80
  assert.equal(readWord(0x5ac20), 0xe2425050, 'sub r5, r2, #0x50 (CY - 80)');
  // 0x5ac24: movne sl, #0x8e -> 142
  assert.equal(readWord(0x5ac24), 0x13a0a08e, 'movne sl, #0x8e (142)');
  // 0x5ac28: addeq sl, r8, #0x19 -> CX + 25
  assert.equal(readWord(0x5ac28), 0x0288a019, 'addeq sl, r8, #0x19 (CX + 25)');
  // 0x5ac2c: movne r8, #0x43 -> 67
  assert.equal(readWord(0x5ac2c), 0x13a08043, 'movne r8, #0x43 (67)');
  // 0x5ac30: subeq r5, r2, #0x2e -> CY - 46
  assert.equal(readWord(0x5ac30), 0x0242502e, 'subeq r5, r2, #0x2e (CY - 46)');
  // 0x5ac34: subeq r8, r8, #0x32 -> CX - 50
  assert.equal(readWord(0x5ac34), 0x02488032, 'subeq r8, r8, #0x32 (CX - 50)');
  // 0x5ac50: add r0, r8, #0x14 -> markerX = labelX + 20
  assert.equal(readWord(0x5ac50), 0xe2880014, 'add r0, r8, #0x14 (markerX = labelX + 20)');
  // 0x5ac5c: sub ip, sl, #0x14 -> barStartX = sl - 20
  assert.equal(readWord(0x5ac5c), 0xe24ac014, 'sub ip, sl, #0x14 (barStartX = sl - 20)');
  // 0x5ac64: sub sl, sl, #5 -> separatorX = sl - 5
  assert.equal(readWord(0x5ac64), 0xe24aa005, 'sub sl, sl, #5 (separatorX = sl - 5)');
  // 0x5ad88: add r5, r5, #0x18 -> row pitch 24
  assert.equal(readWord(0x5ad88), 0xe2855018, 'add r5, r5, #0x18 (row pitch 24)');
  // 0x5aec0: add r3, r5, #0xa -> markerY = rowY + 10
  assert.equal(readWord(0x5aec0), 0xe285300a, 'add r3, r5, #0xa (markerY = rowY + 10)');
  // 0x5aeb4: mov ip, #0x11 -> anchor 0x11
  assert.equal(readWord(0x5aeb4), 0xe3a0c011, 'mov ip, #0x11 (anchor 0x11)');
  // 0x5aeb8: mov r1, #3 -> child 3
  assert.equal(readWord(0x5aeb8), 0xe3a01003, 'mov r1, #3 (child 3 of p/RMGM)');

  // 2. Volume check @0x5ae04: subs r3, r3, #0; movne r3, #1
  assert.equal(readWord(0x5ae04), 0xe2533000, 'subs r3, r3, #0');
  assert.equal(readWord(0x5ae08), 0x13a03001, 'movne r3, #1');

  // 3. drawCancel @0x3acc0:
  // 0x3acdc: mov lr, #0x24 (anchor 0x24)
  assert.equal(readWord(0x3acdc), 0xe3a0e024, 'mov lr, #0x24 (anchor 0x24)');
  // 0x3ace4: mov r1, #9 (child 9)
  assert.equal(readWord(0x3ace4), 0xe3a01009, 'mov r1, #9 (child 9)');
  // 0x3ace8: ldr r3, [r2, #0x48] (H)
  assert.equal(readWord(0x3ace8), 0xe5923048, 'ldr r3, [r2, #0x48] (H)');
  // 0x3acec: ldr r2, [r2, #0x44] (W)
  assert.equal(readWord(0x3acec), 0xe5922044, 'ldr r2, [r2, #0x44] (W)');

  // 4. GMenuFrame_drawNote @0x3af20 -> 0x3ad0c:
  // 0x3ae94: ldr r3, [r4, #0x4c] (CX)
  assert.equal(readWord(0x3ae94), 0xe594304c, 'ldr r3, [r4, #0x4c] (CX)');
  // 0x3aeb0: ldr r0, [r4, #0x4c] (CX)
  assert.equal(readWord(0x3aeb0), 0xe594004c, 'ldr r0, [r4, #0x4c] (CX)');
  // 0x3aec0: add r0, r0, #0x3e (CX + 62)
  assert.equal(readWord(0x3aec0), 0xe280003e, 'add r0, r0, #0x3e (CX + 62)');
  // 0x3aed0: mov ip, #0x21 (anchor 0x21)
  assert.equal(readWord(0x3aed0), 0xe3a0c021, 'mov ip, #0x21 (anchor 0x21)');
});

test('geometry at 240x400: exact faithful baseline match', () => {
  const nogame = optionGeometryOf('nogame', 240, 400);
  assert.equal(nogame.labelX, 70);
  assert.equal(nogame.baseY, 154);
  assert.equal(nogame.separatorX, 140);
  assert.equal(nogame.barStartX, 125);
  assert.equal(nogame.markerX, 90);

  const ingame = optionGeometryOf('ingame', 240, 400);
  assert.equal(ingame.labelX, 67);
  assert.equal(ingame.baseY, 120);
  assert.equal(ingame.separatorX, 137);
  assert.equal(ingame.barStartX, 122);
  assert.equal(ingame.markerX, 87);

  // OPTION_GEOMETRY frozen constants match exactly
  assert.deepEqual(OPTION_GEOMETRY.nogame, nogame);
  assert.deepEqual(OPTION_GEOMETRY.ingame, ingame);

  // Cancel glyph and zone
  assert.deepEqual(cancelGlyphOf(240, 400), { x: 240, y: 400, anchor: 0x24, image: 'c/RPT1', child: 9 });
  assert.deepEqual(cancelZoneOf(240, 400), { x: 188, y: 368, w: 50, h: 30 });
  assert.deepEqual(CANCEL_GLYPH, { x: 240, y: 400, anchor: 0x24, image: 'c/RPT1', child: 9 });
  assert.deepEqual(CANCEL_ZONE, { x: 188, y: 368, w: 50, h: 30 });

  // Notebook and heading
  const note = nogameNotebookOps(rcno, 3, 240, 400);
  assert.equal(note[0].x, 120);
  assert.equal(note[0].y, 200);
  assert.equal(note[1].x, 182);
  assert.equal(note[1].y, 125);
  assert.equal(note[1].anchor, 0x21);
  assert.equal(note[1].child, 3);
});

test('geometry at 320x480: display-aware native words (never bake 240/400)', () => {
  // CX = 160, CY = 240
  const nogame = optionGeometryOf('nogame', 320, 480);
  assert.equal(nogame.labelX, 160 - 50); // 110
  assert.equal(nogame.baseY, 240 - 46); // 194
  assert.equal(nogame.separatorX, 160 + 20); // 180
  assert.equal(nogame.barStartX, 160 + 5); // 165
  assert.equal(nogame.markerX, 110 + 20); // 130

  const ingame = optionGeometryOf('ingame', 320, 480);
  assert.equal(ingame.labelX, 67);
  assert.equal(ingame.baseY, 240 - 80); // 160
  assert.equal(ingame.separatorX, 137);
  assert.equal(ingame.barStartX, 122);
  assert.equal(ingame.markerX, 87);

  // Row Y positions
  for (let i = 0; i < 5; i++) {
    assert.equal(optionRowY('nogame', i, 320, 480), 194 + 24 * i);
    assert.equal(optionRowY('ingame', i, 320, 480), 160 + 24 * i);
  }

  // Row touch zones
  for (let i = 0; i < 5; i++) {
    // Approved ROP1-B220 (S05-T13): Pack 1 rows include the selected underline
    // (18 rows); packs 2-6 keep the native 15.
    const nz = optionRowZone('nogame', i, 320, 480, 1);
    assert.deepEqual(nz, { x: 110, y: 194 - 2 + 24 * i, w: 110, h: 18 });
    const iz = optionRowZone('ingame', i, 320, 480, 1);
    assert.deepEqual(iz, { x: 67, y: 160 - 2 + 24 * i, w: 110, h: 18 });
    assert.deepEqual(optionRowZone('nogame', i, 320, 480, 2), { x: 110, y: 194 - 2 + 24 * i, w: 110, h: 15 });
  }

  // Cancel glyph and zone at 320x480
  assert.deepEqual(cancelGlyphOf(320, 480), { x: 320, y: 480, anchor: 0x24, image: 'c/RPT1', child: 9 });
  assert.deepEqual(cancelZoneOf(320, 480), { x: 320 - 52, y: 480 - 32, w: 50, h: 30 });

  // Notebook and heading at 320x480
  const note = nogameNotebookOps(rcno, 3, 320, 480);
  assert.equal(note[0].x, 160);
  assert.equal(note[0].y, 240);
  assert.equal(note[1].x, 160 + 62); // 222
  assert.equal(note[1].y, 240 - 75); // 165
  assert.equal(note[1].anchor, 0x21);
});

test('volume robustness: optionSelectedLeft and optionApplyIntents accept arbitrary values', () => {
  // Native subs r3, r3, #0; movne r3, #1: 0 is false, any non-zero is true
  assert.equal(optionSelectedLeft(0, 0), false);
  assert.equal(optionSelectedLeft(0, 1), true);
  assert.equal(optionSelectedLeft(0, 2), true);
  assert.equal(optionSelectedLeft(0, 3), true);
  assert.equal(optionSelectedLeft(0, 4), true);
  assert.equal(optionSelectedLeft(0, 5), true);
  assert.equal(optionSelectedLeft(0, 100), true);

  // optionApplyIntents produces audio-volume = v * 20 without throwing
  for (const v of [0, 1, 2, 3, 4, 5]) {
    const intents = optionApplyIntents(0, v);
    assert.equal(intents[0].type, 'audio-volume');
    assert.equal(intents[0].value, v * 20);
  }
});

test('optionsPlan paints faithfully at 240x400 and 320x480 without blank canvas', () => {
  const state240 = createOptionsMenu({
    options: [5, 0, 0, 3, 0],
    endings: [0, 0, 0],
    phase: 'nogame',
    selectedRow: 0,
    lcdW: 240,
    lcdH: 400,
  });
  const plan240 = optionsPlan(state240, RTCM);
  const adapter240 = createRecordingAdapter();
  assert.equal(paintPlan(adapter240, plan240, 0), 'painted');
  assert.ok(adapter240.calls.length > 0, 'draw calls emitted at 240x400');

  // Verify marker at row 0 (nogame): x = 90, y = 154 + 10 = 164
  const marker240 = plan240.ops.find((op) => op.op === 'image' && op.art === 'p/RMGM');
  assert.deepEqual(marker240, { op: 'image', art: 'p/RMGM', child: 3, x: 90, y: 164, anchor: 0x11 });

  // Cancel glyph at (240, 400)
  const cancel240 = plan240.ops.find((op) => op.op === 'image' && op.art === 'c/RPT1');
  assert.deepEqual(cancel240, { op: 'image', art: 'c/RPT1', child: 9, x: 240, y: 400, anchor: 0x24 });

  // 320x480
  const state480 = createOptionsMenu({
    options: [5, 0, 0, 3, 0],
    endings: [0, 0, 0],
    phase: 'nogame',
    selectedRow: 0,
    lcdW: 320,
    lcdH: 480,
  });
  const plan480 = optionsPlan(state480, RTCM);
  const adapter480 = createRecordingAdapter();
  assert.equal(paintPlan(adapter480, plan480, 0), 'painted');
  assert.ok(adapter480.calls.length > 0, 'draw calls emitted at 320x480');

  // Verify marker at row 0 (nogame): x = 130, y = 194 + 10 = 204
  const marker480 = plan480.ops.find((op) => op.op === 'image' && op.art === 'p/RMGM');
  assert.deepEqual(marker480, { op: 'image', art: 'p/RMGM', child: 3, x: 130, y: 204, anchor: 0x11 });

  // Cancel glyph at (320, 480)
  const cancel480 = plan480.ops.find((op) => op.op === 'image' && op.art === 'c/RPT1');
  assert.deepEqual(cancel480, { op: 'image', art: 'c/RPT1', child: 9, x: 320, y: 480, anchor: 0x24 });
});
});

// --- tests/rop1-title-paint-faithful.test.js ---
await __suiteDescribe("rop1-title-paint-faithful", async () => {
/** Pack-1 title PAINT faithful vs native (READ-ONLY job; src/ closed).
 *
 * Native: TitleFrame_Render @0x5de7c (+ drawTitleBack @0x5ddc0,
 * KeyPressed @0x5e1e8) in .analysis/rop4/native/libroomofprey1.arm32
 * (VA == file offset). Port: titleDrawList/titleLayout (src/render/title.js)
 * + titleOps wiring (title-front lane) + ClassicRenderer.renderTitle.
 * NEVER opens images. Run alone: `node --test tests/rop1-title-paint-faithful.test.js`.
 *
 * Relation to committed tests (read as models, NOT edited, NOT duplicated):
 * - tests/title.test.js pins the PORT's titleDrawList geometry/order/blink.
 *   EVERY binary-word assertion below is NEW (title.test.js names no address).
 * - tests/title-audio-and-loader5.test.js (R21/R48/R49) pins INPUT + AUDIO
 *   (clip 8, 10-tick gate behaviour, loader-5). This file pins PAINT only;
 *   the gate/exit appear solely as the motion/state map with native words.
 * - tests/rop1-surface-census.test.js ranks title-paint-layout UNCOMPARED;
 *   this file closes that row (verdict: FAITHFUL).
 * - tests/boot-title-faithful.test.js is pack-2/3-only by construction.
 *
 * Verdict: FAITHFUL. Zero disagreements: same assets, positions, anchors,
 * alphas, order, blink, wrap, cadence, version-only (no badge/EA), cells not
 * container. Two documented nuances (both observably identical, NOT defects):
 * N1 the steady-cycle phase (native 1..41 vs port 0..40 paints the same
 * 41-frame multiset in the same order); N2 the exit immediate is loadWhat 4
 * (not the sibling packs' 5) while the port routes title-dismissed -> main
 * with no loadWhat concept (same visible five-row menu, clip 8 continuous).
 */

const here = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(here, '..');
const words = JSON.parse(fs.readFileSync(
  path.join(here, 'fixtures', 'rop1-title-paint-faithful', 'native-words.json'), 'utf8'));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey1.arm32'));
const u32 = (addr) => BIN.readUInt32LE(addr);
const cstr = (addr) => {
  const end = BIN.indexOf(0, addr);
  return BIN.subarray(addr, end);
};

/* ---------------- fixture cross-check (doc drift fails) ---------------- */

test('fixture names the native render and carries zero disagreements', () => {
  assert.equal(words.native_render, 'TitleFrame_Render @0x5de7c (ARM, libroomofprey1.arm32; VA == file offset)');
  assert.deepEqual(words.disagreements, []);
  assert.equal(words.parity_gate.split(' ')[0], 'ABSENT');
});

/* ---------------- native draw-list words, one per address ---------------- */

test('native sprite origin: x = CX+3, y = CY-10 (port 123,190)', () => {
  assert.equal(u32(0x5ded0), 0xe2877003); // add r7,r7,#3 @0x5ded0
  assert.equal(u32(0x5ded4), 0xe249a00a); // sub sl,sb,#0xa @0x5ded4
  assert.deepEqual({ ...titleLayout.spriteOrigin }, { x: 123, y: 190 });
});

test('native background: i/RTBP at (CX, CY+5+(CY>>2)) = (120,255) anchor 0x12, opaque', () => {
  assert.equal(u32(0x5dde0), 0xe2837005); // add r7,r3,#5 @0x5dde0
  assert.equal(u32(0x5dde4), 0xe0877143); // add r7,r7,r3,asr#2 @0x5dde4
  assert.equal(u32(0x5de1c), 0xa00000a); // beq -> opaque 0x341f8 arm when arg == 0xff
  assert.equal(u32(0x5de28), 0xe3a0c012); // mov ip,#0x12 (anchor) @0x5de28
  assert.deepEqual(
    { record: titleLayout.background.record, x: 120, y: 255, anchor: 0x12 },
    { record: 'i/RTBP', x: titleLayout.background.x, y: titleLayout.background.y, anchor: titleLayout.background.anchor },
  );
  // Literals both exist exactly once in .rodata (pack-1 spellings with underscore).
  const count = (n) => BIN.toString('latin1').split(n).length - 1;
  assert.equal(count('i/RTBP'), 1);
  assert.equal(count('s/RMT'), 1);
  assert.equal(count('s/RPA'), 1);
  assert.equal(count('s/RCT'), 1);
});

test('native flash arms: frames 4/10/13 at alpha 30, frame 7 at alpha 130 (port frameDirects identical)', () => {
  assert.equal(u32(0x5dec4), 0xe3a0001e); // mov r0,#0x1e (alpha 30) @0x5dec4
  assert.equal(u32(0x5df10), 0xe3a00082); // mov r0,#0x82 (alpha 130) @0x5df10
  assert.equal(u32(0x5df74), 0xe2491009); // sub r1,sb,#9 -> 191 @0x5df74
  assert.equal(u32(0x5df90), 0xe249103e); // sub r1,sb,#0x3e -> 138 @0x5df90
  assert.equal(u32(0x5df9c), 0xe1a03005); // mov r3,r5 (index = counter = 4 in this arm) @0x5df9c
  assert.equal(u32(0x5e15c), 0xe249102c); // sub r1,sb,#0x2c -> 156 @0x5e15c
  assert.equal(u32(0x5e180), 0xe2891064); // add r1,sb,#0x64 -> 300 @0x5e180
  assert.equal(u32(0x5df2c), 0xe2891037); // add r1,sb,#0x37 -> 255 @0x5df2c
  assert.equal(u32(0x5df48), 0xe2891002); // add r1,sb,#2 -> 202 @0x5df48
  assert.equal(u32(0x5df24), 0xe3a0c010); // mov ip,#0x10 (anchor) @0x5df24
  const f4 = titleDrawList(4).filter((o) => o.op === 'image' && o.alpha === 30 / 255);
  assert.deepEqual(f4.map((o) => [o.index, o.x, o.y, o.anchor]), [[3, 123, 191, 0x10], [4, 123, 138, 0x10]]);
  const f7 = titleDrawList(7).filter((o) => o.op === 'image' && o.alpha === 130 / 255);
  assert.deepEqual(f7.map((o) => [o.index, o.x, o.y, o.anchor]), [[3, 123, 255, 0x10], [4, 123, 202, 0x10]]);
  assert.deepEqual(titleDrawList(10).filter((o) => o.op === 'image').map((o) => [o.index, o.x, o.y]),
    [[3, 123, 156], [5, 120, 350]]);
  assert.deepEqual(titleDrawList(13).filter((o) => o.op === 'image').map((o) => [o.index, o.x, o.y]),
    [[4, 123, 300], [5, 120, 350]]);
});

test('native sprite calls: seq 2 @30, seq 1 @130, seq 0 opaque, all dir 1 (port order + alphas match)', () => {
  assert.equal(u32(0x5def0), 0xe3a01002); // mov r1,#2 (seq2) @0x5def0
  assert.equal(u32(0x5def4), 0xe3a02001); // mov r2,#1 (dir1) @0x5def4
  assert.equal(u32(0x5dfd8), 0xe3a01001); // mov r1,#1 (seq1) @0x5dfd8
  assert.equal(u32(0x5dffc), 0xe3a01000); // mov r1,#0 (seq0) @0x5dffc
  assert.equal(u32(0x5e000), 0xe3a02001); // mov r2,#1 (dir1) @0x5e000
  for (const f of [0, 4, 7, 10, 13]) {
    assert.deepEqual(titleDrawList(f).filter((o) => o.op === 'sprite').map((o) => [o.seq, o.alpha]),
      [[2, 30 / 255], [1, 130 / 255], [0, 1]], `frame ${f} sprite order/alphas`);
  }
  // Full per-frame op order (native: directs-30, seq2, directs-130, seq1, seq0, version, prompt?, bar, corner).
  const kinds = (f) => titleDrawList(f).map((o) => o.op);
  assert.deepEqual(kinds(0), ['sprite', 'sprite', 'sprite', 'text', 'text', 'image', 'corner']);
  assert.deepEqual(kinds(4), ['image', 'image', 'sprite', 'sprite', 'sprite', 'text', 'text', 'image', 'corner']);
  assert.deepEqual(kinds(7), ['sprite', 'image', 'image', 'sprite', 'sprite', 'text', 'text', 'image', 'corner']);
  assert.deepEqual(kinds(10), ['image', 'sprite', 'sprite', 'sprite', 'text', 'text', 'image', 'corner']);
  assert.deepEqual(kinds(13), ['image', 'sprite', 'sprite', 'sprite', 'text', 'text', 'image', 'corner']);
});

test('native texts: version 1.0.0 #999999 at (120,250), prompt #AC0012 at (120,300), width 1000 centered', () => {
  assert.equal(cstr(0x6e998).toString(), '1.0.0');
  assert.equal(u32(0x5e01c), 0xe3a00099); // mov r0,#0x99 (colour) @0x5e01c
  assert.equal(u32(0x5e03c), 0xe08aa14a); // add sl,sl,sl,asr#2 (y = 200+50 = 250) @0x5e03c
  assert.equal(u32(0x5e054), 0xe3a09ffa); // mov sb,#0x3e8 (width 1000) @0x5e054
  assert.equal(u32(0x5e09c), 0xe3a000ac); // mov r0,#0xac (prompt colour) @0x5e09c
  assert.equal(u32(0x5e0a4), 0xe3a02012); // mov r2,#0x12 (-> 0xAC0012) @0x5e0a4
  assert.equal(u32(0x5e080), 0xe3a0000d); // mov r0,#0xd (x13) @0x5e080
  assert.equal(u32(0x5e090), 0xe353000c); // cmp r3,#0xc (hide iff post%13==12) @0x5e090
  assert.equal(BIN.readUInt32LE(0x5e1b0), 0x4ec4ec4f); // divide-by-13 magic literal
  const nativePrompt = new TextDecoder('euc-kr').decode(cstr(0x6e9a0));
  assert.equal(TITLE_PROMPT, nativePrompt);
  assert.equal(TITLE_VERSION, '1.0.0');
  const v = titleDrawList(0).find((o) => o.id === 'version');
  const p = titleDrawList(0).find((o) => o.id === 'prompt');
  assert.deepEqual([v.x, v.y, v.color], [120, 250, '#999999']);
  assert.deepEqual([p.x, p.y, p.color], [120, 300, '#ac0012']);
  for (const f of [11, 24, 37]) {
    assert.deepEqual(titleDrawList(f).filter((o) => o.op === 'text').map((o) => o.id), ['version'],
      `frame ${f}: prompt hidden iff (frame+1)%13==12, the post-increment rule`);
  }
});

test('native bar + corner: s/RMT[5] at (120,350) anchor 0x11; s/RPA at (239,1) anchor 0x21', () => {
  assert.equal(u32(0x5e0e8), 0xe3a0c011); // mov ip,#0x11 @0x5e0e8
  assert.equal(u32(0x5e0ec), 0xe2822014); // add r2,r2,#0x14 (s/RMT group) @0x5e0ec
  assert.equal(u32(0x5e0f0), 0xe3a03005); // mov r3,#5 (bar child) @0x5e0f0
  assert.equal(u32(0x5e104), 0xe3a01001); // mov r1,#1 (corner y) @0x5e104
  assert.equal(u32(0x5e10c), 0xe2400001); // sub r0,r0,#1 (corner x = W-1) @0x5e10c
  assert.equal(u32(0x5e110), 0xe3a03021); // mov r3,#0x21 (anchor) @0x5e110
  assert.deepEqual(
    { index: titleLayout.bar.index, x: titleLayout.bar.x, y: titleLayout.bar.y, anchor: titleLayout.bar.anchor },
    { index: 5, x: 120, y: 350, anchor: 0x11 },
  );
  assert.deepEqual(
    { record: titleLayout.corner.record, x: titleLayout.corner.x, y: titleLayout.corner.y, anchor: titleLayout.corner.anchor },
    { record: 's/RPA', x: 239, y: 1, anchor: 0x21 },
  );
  // No version badge, no EA mark, no PRESS art on either side (packs 2/3 have
  // badges; pack 1 must not gain one). kinds stay within the native four.
  for (let f = 0; f < TITLE_FRAME_COUNT; f++) {
    for (const op of titleDrawList(f)) {
      assert.ok(['image', 'sprite', 'text', 'corner'].includes(op.op), `frame ${f}: no badge/EA op`);
      assert.ok(!/grade|press|ea/i.test(JSON.stringify(op)), `frame ${f}: no badge/EA payload`);
    }
  }
});

/* ---------------- no sibling rules: parity gate / tables / cadence ---------------- */

test('pack 1 has NO even-tick gate and NO jump table in the title path (PC+8 applied, none present)', () => {
  const range = (lo, hi) => {
    const out = [];
    for (let a = lo; a < hi; a += 4) out.push(BIN.readUInt32LE(a));
    return out;
  };
  const render = range(0x5de7c, 0x5e120);
  const key = range(0x5e1e8, 0x5e230);
  const isTst = (w) => ((w >>> 26) & 0x3) === 0 && ((w >>> 21) & 0xf) === 8;
  const isAddlsPc = (w) => (w & 0x0ffffff0) === 0x009ff100;
  for (const [name, arr] of [['render', render], ['key', key]]) {
    assert.equal(arr.filter(isTst).length, 0, `${name}: no tst (pack-2 @0x38718 gate has no pack-1 counterpart)`);
    assert.equal(arr.filter(isAddlsPc).length, 0, `${name}: no addls-pc table (no PC+8 DEFAULT to misread)`);
  }
  assert.equal(TITLE_FRAME_COUNT, 41);
  // Cadence: pack-1 menu timer is 20fps -> 50ms, same shape as pack 2.
  assert.equal(u32(0x56760), 0xe3a00014); // MyTimer_setFrameRateMenu mov r0,#0x14 @0x56760
});

test('s/RCT cells: 3 seqs x 41 frames paired with s/RMT; every tick paints new cells (no gate to skip)', () => {
  const sprites = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets', 'sprites.json'), 'utf8'));
  const rct = sprites.sprites.find((s) => s.name === 's/RCT');
  assert.equal(rct.status, 'parsed-exact-eof');
  assert.equal(rct.imageGroup, 's/RMT');
  assert.deepEqual(rct.parsed.sequences.map((s) => s.frameCount), [41, 41, 41]);
  const cells = (seq, frame) => directionParts(rct, seq, frame, 1).map((p) => [p.image, p.x, p.y]);
  assert.deepEqual(cells(2, 4), [[2, -87, -97]]);
  assert.deepEqual(cells(0, 0), [[1, -80, -110]]);
  assert.deepEqual(cells(0, 1), [[0, -69, -107]]);
  assert.notDeepEqual(cells(0, 0), cells(0, 1), 'cells advance on consecutive frames (ungated)');
  for (let f = 0; f < 41; f++) {
    for (const s of [0, 1, 2]) directionParts(rct, s, f, 1); // never out-of-range, never resets
  }
  // The port paints CELLS (part blits), never the raw container (pack-3 lesson).
  const appSrc = readRop1HostSources();
  assert.ok(appSrc.includes('directionParts(rct, op.seq, frame, 1)'), 'titleOps resolves sprite ops to s/RCT cells');
  assert.ok(appSrc.includes('x: titleLayout.spriteOrigin.x'), 'cells paint at the native origin');
  const spriteImg = { width: 10, height: 10 };
  const groupImg = { width: 8, height: 6 };
  const titleList = planTitleDrawList(
    { backgroundAnchor: { x: 0, y: 0, anchor: 9 }, ops: [
      { op: 'sprite', parts: [{ image: 0, x: 5, y: -3 }], x: 100, y: 100, alpha: 1 },
      { op: 'image', index: 0, x: 10, y: 20, anchor: 9, alpha: 1 },
    ] },
    { background: { width: 240, height: 400 }, group: [groupImg], corner: null, spriteImages: [[spriteImg]] },
  );
  const spriteBlit = titleList.ops.find((o) => o.op === 'blit' && o.image === spriteImg);
  assert.ok(spriteBlit, 'title sprite ops resolve to part blits (drawSpriteParts lane)');
  assert.equal(spriteBlit.x, 105);
  assert.equal(spriteBlit.y, 97);
  assert.equal(spriteBlit.nativeAlpha, true);
  const anchoredBlit = titleList.ops.find((o) => o.op === 'blit' && o.image === groupImg);
  assert.ok(anchoredBlit, 'title image ops resolve to anchored blits (drawAnchored lane)');
  assert.equal(anchoredBlit.x, 10);
  assert.equal(anchoredBlit.y, 20);
  assert.equal(anchoredBlit.nativeAlpha, true);
});

/* ---------------- motion/state map + exit ---------------- */

test('motion map: no motion byte; gated -> any-key/tap -> menu via loadWhat 4 (native word pinned)', () => {
  assert.equal(u32(0x5e1f8), 0xe3530009); // cmp r3,#9 (gate) @0x5e1f8
  assert.equal(u32(0x5e200), 0xca000000); // bgt -> live past counter 9 @0x5e200
  assert.equal(u32(0x5e224), 0xe3a00004); // mov r0,#4 (exit loadWhat) @0x5e224
  // fix means: if this word ever reads 5, pack 1 was overwritten with a
  // sibling pack's exit (packs 2/3 use 5); both reach the main menu (NF2),
  // so the defect would be word-level, invisible, and still must be fixed.
  assert.equal(words.exit.word, '0xe3a00004 (mov r0,#4 @0x5e224)');
});

/* ---------------- phone-case blindness (pinned, not fixed here) ---------------- */

test('phone cases cannot catch a title-paint defect (presence-only oracles)', () => {
  const cases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
  assert.ok(cases.includes('lit > 200'), 'boot-title oracle is nonblank-canvas presence');
  for (const token of ['titleDrawList', 'directionParts', 's/RMT', 'TITLE_PROMPT']) {
    assert.equal(cases.includes(token), false, `cases.mjs never names paint geometry (${token})`);
  }
  // Blindness name: PRESENT IS NOT FAITHFUL — any arrangement of cells at
  // any positions with any blink passes lit-pixels + status-text + control-mounted.
});
});

// --- tests/rop1-transfer-badge-position.test.js ---
await __suiteDescribe("rop1-transfer-badge-position", async () => {
// Original saved V8 rows6/14/25/35 isolate this sole defect: 124/124/110/112
// RGB565 words, all gray0xdefb ink vs black, exact same glyph translated +4X.
// Direct ARM proof4a0c3d19... and saved fullframe proofcde1e1fd... are recorded
// in scratch evidence, not runtime dependencies. Literal masks below come from
// native framebuffer words, NEVER from the production font/painter under test.
// These are renderer-leaf controls, not a new full-game/native/Android capture.
const ROOT=resolve(__TESTS_DIR,'..'), W=240,H=400,N=96000;
const BADGE_SHA='3bdd51f7ec0ae1e2e79b43f7daa52061f5d93715fca79fae10ca5e455f6f8882';
const KIM=[
  '....#####...#...#######.....#....#',
  '........#...#......#.....#######.#',
  '........#...#.....#.#.....#...#..##',
  '.......#....#...##...##....###...#',
  '....###.....#...............#....#',
  '............#.............########',
  '.....########..#########.........#',
  '.....#......#......#.......#',
  '.....#......#......#.......#',
  '.....########......#.......#######',
];
const IM=[
  '.....###....#....#.....#......#',
  '....#...#...#....#.....#...#######',
  '....#...#...#....#...###.....#.#',
  '....#...#...#...#.#....#....#...#',
  '.....###....#..#...#...#....#...#',
  '............#..........#.....###',
  '.....########.................#',
  '.....#......#...#.............#',
  '.....#......#...#.........#########',
  '.....########...########',
];
const HEO=[
  '......#.....#..#####..#...#####...#',
  '...#######..#......#..#...#...#...#',
  '.....#.#....#......#..##..#...#...#',
  '....#...#.###.....#...#...#...#...#',
  '....#...#...#..###....#...#####...#',
  '....#...#...#.........#...........#',
  '....#...#...#....#####',
  '....#...#...#...#.....#....#',
  '.....###....#...#.....#....#',
  '............#....#####.....########',
];
const CASES=[
  {row:6,name:'김주환',ink:101,wrong:124,mask:KIM,native:'6068c586c02874bfa9b1438de1548a3a64529885149379462546698b4aa4c23d'},
  {row:14,name:'김주환',ink:101,wrong:124,mask:KIM},
  {row:25,name:'임선호',ink:91,wrong:110,mask:IM},
  {row:35,name:'허강민',ink:99,wrong:112,mask:HEO},
];
const pack=(r,g,b)=>((r>>3)<<11)|((g>>2)<<5)|(b>>3);
function actualWords(renderer){
  const data=renderer.ctx.getImageData(0,0,W,H).data, words=new Uint16Array(N);
  for(let i=0;i<N;i++)words[i]=pack(data[i*4],data[i*4+1],data[i*4+2]);
  return words;
}
function oracle(mask,background,icon){
  const words=Uint16Array.from(background);
  // Icon pixels come directly from the pinned original asset, not a blitter.
  for(let y=0;y<12;y++)for(let x=0;x<10;x++){
    const i=(y*10+x)*4;if(!icon[i+3])continue;
    assert.equal(icon[i+3],255);words[(55+y)*W+4+x]=pack(icon[i],icon[i+1],icon[i+2]);
  }
  for(let y=0;y<mask.length;y++)for(let x=0;x<mask[y].length;x++)
    if(mask[y][x]==='#')words[(56+y)*W+14+x]=0xdefb;
  return words;
}
async function control(run){
  const env=createSoftwareCanvas(ROOT,{gammaControl:true});
  try{
    const font=createBitmapFont(JSON.parse(readFileSync(resolve(ROOT,'public/assets/font.json'))));
    const renderer=new Renderer(env.createCanvas(W,H),{font});
    // Use the same explicit font setter seam as the real renderer initialization.
    renderer.font=font;
    const record=env.manifest.records.find(r=>r.name==='p/_IMG_G_UI');
    const entry=env.manifest.images.find(r=>r.id===record.imageIds[0]);
    assert.equal(entry.id,BADGE_SHA);assert.deepEqual([entry.width,entry.height],[10,12]);
    assert.equal(sha(readFileSync(resolve(ROOT,'public',entry.src.slice(1)))),BADGE_SHA);
    const image=await renderer.loadImage(entry.src,entry.format);await env.settle();
    const iconCanvas=env.createCanvas(10,12);iconCanvas.getContext('2d').drawImage(image,0,0);
    const icon=iconCanvas.getContext('2d').getImageData(0,0,10,12).data;
    const base=env.createCanvas(W,H),ctx=base.getContext('2d');
    ctx.fillStyle='#000';ctx.fillRect(0,0,W,H);
    // Unrelated full-frame canaries: no crop or mask in the final comparison.
    ctx.fillStyle='rgb(40,84,136)';ctx.fillRect(0,97,W,230);
    ctx.fillStyle='rgb(176,52,88)';ctx.fillRect(0,360,W,40);
    const bg=ctx.getImageData(0,0,W,H).data,background=new Uint16Array(N);
    for(let i=0;i<N;i++)background[i]=pack(bg[i*4],bg[i*4+1],bg[i*4+2]);
    renderer.paintMap=()=>renderer.ctx.drawImage(base,0,0);
    const resolved=name=>({state:{badge:{name}},showMap:{background:{url:'unit:unchanged-base'}},
      geometry:{},background:base,badgeImage:image});
    await run({renderer,background,icon,image,resolved});
  }finally{env.restore();}
}

test('native ARM passes DPX+width(child0)+7 without adding icon-left4 to the text coordinate',()=>{
  const n=readReviewedNative(readFileSync(resolve(ROOT,'.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(n.sha256,'efbedbeca638108836ab7a01c1a9e56f9a88ef38626a4f6d6de07627a87ba930');
  for(const [at,hex]of[
    [0x4f5d0,'040084e2'], // icon separately: add r0,r4,#4
    [0x4f5d8,'dc00a0e3'], // HF_SetColor RGB220
    [0x4f604,'0010a0e3'], // MI_getWidth child0
    [0x4f608,'0070a0e1'], // r7=DPX
    [0x4f624,'087087e0'], // r7+=child0 width10, not icon x4
    [0x4f634,'071087e2'], // r1=textX=r7+7
    [0x4f638,'0030a0e1'], // name source in r3
    [0x4f63c,'042085e2'], // r2=textY=DPY+4
    [0x4f648,'1cecffea'], // tail ItemData_DrawText
  ])assert.equal(n.read(at,4).toString('hex'),hex,`original ARM @${at.toString(16)}`);
  const branch=n.read(0x4f648,4).readUInt32LE();
  assert.equal(0x4f648+8+((branch<<8)>>8)*4,0x4a6c0);
  assert.equal(0+10+7,17);assert.notEqual(4+10+7,17);
});

test('actual composed renderer draws badge icon4/55 first and original name17/56 once before HUD',()=>control(async({renderer,image,resolved})=>{
  const calls=[],text=renderer.drawRunText.bind(renderer),anchored=renderer.drawAnchored.bind(renderer);
  renderer.drawAnchored=(...args)=>{calls.push(['icon',...args]);return anchored(...args);};
  renderer.drawRunText=(...args)=>{calls.push(['name',...args]);return text(...args);};
  renderer.paintHudOuter=()=>calls.push(['hud']);
  const plan=resolved('김주환');plan.hud={outer:true};
  renderer.paintComposedScene(plan);
  assert.deepEqual(calls.map(c=>c[0]),['icon','name','hud']);
  assert.deepEqual(calls[0].slice(1),[image,4,55,9]);
  assert.deepEqual(calls[1].slice(1),['김주환',17,56,'rgb(220,220,220)','left']);
}));

test('all four literal original name rasters match every96k composed words and leave unrelated pixels unchanged',()=>control(async({renderer,background,icon,resolved})=>{
  for(const c of CASES){
    const expected=oracle(c.mask,background,icon);
    assert.equal(c.mask.join('').split('#').length-1,c.ink);
    renderer.paintComposedScene(resolved(c.name));
    const actual=actualWords(renderer);assert.deepEqual(actual,expected,`saved-row${c.row} literal native name`);
    for(let i=0;i<N;i++){
      const x=i%W,y=Math.floor(i/W),owned=(x>=4&&x<14&&y>=55&&y<67)||(x>=14&&x<85&&y>=54&&y<70);
      if(!owned)assert.equal(actual[i],background[i],`outside preservation row${c.row} pixel${i}`);
    }
  }
}));

test('old +4X coordinate is rejected by the original oracle with exact124/124/110/112 errors and no other changes',()=>control(async({renderer,background,icon,resolved})=>{
  const text=renderer.drawRunText.bind(renderer);
  renderer.drawRunText=(name,x,...rest)=>text(name,x+4,...rest);
  let total=0;
  for(const c of CASES){
    const expected=oracle(c.mask,background,icon);renderer.paintComposedScene(resolved(c.name));
    const wrong=actualWords(renderer);let changed=0;
    for(let i=0;i<N;i++)if(wrong[i]!==expected[i]){
      changed++;const x=i%W,y=Math.floor(i/W);assert.ok(x>=14&&x<85&&y>=54&&y<70);
    }
    assert.equal(changed,c.wrong);assert.notDeepEqual(wrong,expected);total+=changed;
  }
  assert.equal(total,470);
}));
});

// --- tests/rop1-transfer-badge-visibility.test.js ---
await __suiteDescribe("rop1-transfer-badge-visibility", async () => {
// Saved route row7 has a hidden item cursor and a still-active transfer
// recipient. These tests cover the actual host gate, independently of the
// already-tested badge renderer coordinates; they are not a new APK run.

const root = resolve(__TESTS_DIR, '..');
const host = extractHostFunctions(readAuditHostSources(root), [...HOST_NAMES, 'cursorForSnapshot']);
const modules = await loadDialogueChoiceModules(root);
const catalogs = loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));

function make() {
  const h = makeDialogueChoiceHost(host, modules, { opcode: 37 });
  Object.assign(h.ctx, { catalogs });
  const snap = h.session.snapshot();
  snap.useData = [0, 0, 1]; snap.cursor = { ...snap.cursor, type: 1, visible: false };
  return { ...h, snap };
}

test('original drawMap tests recipient/type/selection after cursor drawing, independently of visibility', () => {
  const n = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  assert.equal(createHash('sha256').update(n.read(325404, 3448)).digest('hex'),
    '679422ffbc14057c2f473842e1ce0701ac35705c7804b85a6fc3658ea6009141');
  for (const [at, bytes] of [
    [0x4fb38, 'd683ffeb'], // Cursor_drawCursor returns before badge predicate
    [0x4fb44, '0230d3e5'], [0x4fb48, '013083e2'], [0x4fb4c, 'ff3003e2'],
    [0x4fb50, '010053e3'], [0x4fb54, '0200009a'],
    [0x4fb58, '5181ffeb'], [0x4fb5c, '010050e3'], [0x4fb60, 'bd01000a'],
    [0x50268, '010073e3'], [0x5026c, '3cfeff0a'], [0x50270, 'd1fcffeb'],
  ]) assert.equal(n.read(at, 4).toString('hex'), bytes, at.toString(16));
});

test('actual scene keeps the transfer badge when the cursor itself is hidden', () => {
  const h = make(), before = JSON.stringify(h.snap);
  const scene = h.ctx.buildSceneState(h.snap);
  assert.equal(scene.map.cursor, null);
  assert.equal(scene.badge.name, '김주환');
  assert.equal(scene.badge.image.url.includes('3bdd51f7ec0ae1e2e79b43f7daa52061f5d93715fca79fae10ca5e455f6f8882'), true);
  assert.equal(JSON.stringify(h.snap), before, 'scene building cannot change selection or visibility');
});

test('invalid transfer selection, ordinary cursor and skipMap still suppress the badge', () => {
  for (const change of ['recipient', 'selection', 'type', 'skipMap', 'missing']) {
    const h = make();
    if (change === 'recipient') h.snap.useData[2] = 0;
    if (change === 'selection') h.snap.useData[0] = -1;
    if (change === 'type') h.snap.cursor.type = 0;
    if (change === 'skipMap') h.snap.dialogue.mode = 2;
    if (change === 'missing') h.snap.useData = null;
    assert.equal(h.ctx.buildSceneState(h.snap).badge, null, change);
  }
});

test('negative old cursor-visibility gate drops the proven hidden-cursor badge', () => {
  const needle = 'if (useData[0] < 0 || layout?.skipMap) return null;';
  assert.equal(readRop1HostSources().split(needle).length, 2);
  // Behavioral mutant (world-touch-paint precedent): reimpose the old
  // roomCursor !== null requirement on the built scene badge.
  const h = make();
  const origBuild = h.ctx.buildSceneState;
  h.ctx.buildSceneState = (snap, opts) => {
    const scene = origBuild(snap, opts);
    if (snap.cursor?.visible === false) scene.badge = null;
    return scene;
  };
  assert.equal(h.ctx.buildSceneState(h.snap).badge, null);
});
});

// --- tests/rop1-use-data-host.test.js ---
await __suiteDescribe("rop1-use-data-host", async () => {
  const parse = __imp_1_parse;
// Unit contracts for the exact modular helper/options and the backToTitle
// handoff ending at session=null. This is not an earned route or native/web execution.

const sectionRoot = resolve(__TESTS_DIR, '..');
const sectionCatalogs = loadCatalogs(JSON.parse(readFileSync(resolve(sectionRoot, 'public/assets/catalogs.json'), 'utf8')));
const sectionManifest = loadManifest(JSON.parse(readFileSync(resolve(sectionRoot, 'public/assets/manifest.json'), 'utf8')));
const sectionSprites = loadSprites(JSON.parse(readFileSync(resolve(sectionRoot, 'public/assets/sprites.json'), 'utf8')));
try { globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} }; } catch { /* storage seam unavailable */ }
const plain = value => value === undefined ? undefined : JSON.parse(JSON.stringify(value));
const mapsJson = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL)));
const spritesJson = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL)));

function context(pack = 1, session = null) {
  const sess = session && !session.gamePack ? { ...session, gamePack: { id: pack } } : session;
  return createRop1HostContext({
    GAME_PACK: { id: pack }, session: sess, request: 4,
    gate: { issue: () => 5, isCurrent: () => true },
    catalogs: sectionCatalogs, manifest: sectionManifest, sprites: sectionSprites, linkedText: {},
    mapsJsonRaw: mapsJson, spritesJsonRaw: spritesJson, imageDimensions: {},
    syncChrome: () => {}, notify: () => {},
    ports: { createPlayer: (src) => ({ src, readyState: 4, currentTime: 0, volume: 1, play: () => Promise.resolve(), pause() {}, load() {}, removeAttribute() { this.src = ''; } }) },
  });
}

function walk(node, visit) {
  if (!node || typeof node !== 'object') return;
  if (node.type) visit(node);
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) value.forEach(child => walk(child, visit));
    else if (value && typeof value === 'object') walk(value, visit);
  }
}

const constructors = [];
const loadCalls = [];
for (const { text } of readRop1HostLaneSources()) {
  const ast = parse(text, { ecmaVersion: 'latest', sourceType: 'module', range: true });
  for (const item of ast.body) {
    const fn = item.type === 'ExportNamedDeclaration' ? item.declaration : item;
    if (fn?.type !== 'FunctionDeclaration') continue;
    const declarators = new Map();
    walk(fn.body, node => {
      if (node.type === 'VariableDeclarator' && node.id?.name) declarators.set(node.id.name, node.init);
      if (node.type === 'NewExpression' && node.callee.name === 'GameSession') {
        assert.equal(node.arguments.length, 1, fn.id.name);
        constructors.push({ owner: fn.id.name, options: node.arguments[0] });
      }
      if (fn.id.name === 'restoreFromSlot' && node.type === 'CallExpression' && node.callee.name === 'loadGame') loadCalls.push({ node, declarators });
    });
  }
}
assert.deepEqual(constructors.map(r => r.owner).sort(), ['buildFallbackRestore', 'sessionStart', 'titleFreshFlow']);
assert.equal(loadCalls.length, 1);
const loadArg = loadCalls[0].node.arguments[2];
const contexts = [...constructors, { owner: 'restoreFromSlot loadGame context',
  options: loadArg.type === 'Identifier' ? loadCalls[0].declarators.get(loadArg.name) : loadArg }];
for (const row of contexts) {
  assert.equal(row.options.type, 'ObjectExpression');
  const properties = row.options.properties.filter(p => p.key?.name === 'nativeUseData');
  assert.equal(properties.length, 1, row.owner);
  assert.equal(properties[0].value.type, 'CallExpression', row.owner);
  assert.match(properties[0].value.callee.name, /^nativeUseDataFor/, row.owner);
  assert.equal(properties[0].value.arguments.length, 1, row.owner);
}

test('actual process initializer starts at [-1, -1, -1] and helper returns isolated cold/live tuples', () => {
  const c = context();
  const cold = c.nativeUseDataForSession();
  assert.deepEqual(plain(cold), [-1, -1, -1]);
  cold[0] = 99;
  assert.deepEqual(plain(c.nativeUseDataForSession()), [-1, -1, -1], 'caller cannot mutate process cache');
  const live = [29, 0, -1];
  c.session = { snapshot: () => ({ useData: live }) };
  const copy = c.nativeUseDataForSession();
  assert.deepEqual(plain(copy), live); assert.notEqual(copy, live);
  copy[1] = 7; assert.deepEqual(live, [29, 0, -1]);
  assert.deepEqual(plain(c.nativeUseDataForSession()), [29, 0, -1]);
});

test('all three actual constructor option expressions and load context preserve live bytes without shared staging arrays', () => {
  const live = [29, 0, -1], c = context(1, { snapshot: () => ({ useData: live }) });
  const sessionDeps = { mapsJson, spritesJson, imageDimensions: {} };
  for (const row of contexts) {
    const cold = context();
    assert.deepEqual(new GameSession({ ...sessionDeps, nativeUseData: cold.nativeUseDataForSession() }).snapshot().useData, [-1, -1, -1], `${row.owner} cold process`);
    const first = c.nativeUseDataForSession(), second = c.nativeUseDataForSession();
    assert.deepEqual(plain(first), live, row.owner);
    assert.notEqual(first, second, row.owner);
    assert.notEqual(first, live, row.owner);
    const a = new GameSession({ ...sessionDeps, nativeUseData: first }), b = new GameSession({ ...sessionDeps, nativeUseData: second });
    assert.deepEqual(a.snapshot().useData, [29, 0, -1], row.owner);
    first[0] = 77;
    a.game.useData[1] = -1;
    assert.deepEqual(b.snapshot().useData, [29, 0, -1], row.owner);
    assert.deepEqual(live, [29, 0, -1], row.owner);
    assert.deepEqual(plain(c.nativeUseDataForSession()), live, row.owner);
  }
});

// The modular backToTitle runs the full handoff (capture before session=null,
// then reset + title entry); only detach/snapshot ordering is traced here.
function installBackPrefix(c, reads) {
  Object.assign(c, { request: 4, gate: { issue: () => 5, isCurrent: () => true }, quickSaveGen: 2,
    quickSaveState: { old: true }, detachChoiceOwner: () => reads.push('detach'), screen: 'game' });
}

test('actual backToTitle prefix caches before session=null and later title reads stay isolated', () => {
  const reads = [], live = [29, 0, -1];
  const c = context(1, { snapshot() { assert.notEqual(c.session, null); reads.push('snapshot'); return { useData: live }; } });
  installBackPrefix(c, reads); c.backToTitle({ mainMenu: true });
  assert.deepEqual(reads, ['detach', 'snapshot']);
  assert.equal(c.session, null); assert.equal(c.screen, 'title');
  assert.equal(c.request, 5); assert.equal(c.quickSaveGen, 3); assert.equal(c.quickSaveState, null);
  live[0] = 99;
  assert.deepEqual(plain(c.nativeUseDataForSession()), [29, 0, -1], 'cache was copied before old session release');
  for (const row of contexts) assert.deepEqual(plain(c.nativeUseDataForSession()), [29, 0, -1], row.owner);
  c.backToTitle();
  assert.deepEqual(plain(c.nativeUseDataForSession()), [29, 0, -1], 'already-title call preserves cache');
  const output = c.nativeUseDataForSession(); output[2] = 0;
  assert.deepEqual(plain(c.nativeUseDataForSession()), [29, 0, -1]);
});

test('Pack2..6 helper/options stay undefined and title prefix never reads or caches the live tuple', () => {
  for (let pack = 2; pack <= 6; pack++) {
    const reads = [], c = context(pack, { snapshot() { throw Error('Other-pack nativeUseData read'); } });
    assert.equal(c.nativeUseDataForSession(), undefined, `pack${pack}`);
    for (const row of contexts) assert.equal(c.nativeUseDataForSession(), undefined, `pack${pack} ${row.owner}`);
    installBackPrefix(c, reads); c.backToTitle();
    assert.equal(c.session, null); assert.deepEqual(reads, ['detach']);
    assert.deepEqual(plain(c.state.session.retainedNativeUseData), [-1, -1, -1]);
    assert.equal(c.nativeUseDataForSession(), undefined);
  }
});

// L18-INT-01: backToTitle must take exactly one snapshot to preserve both process
// useData (_useData 0x8bd90) and live route (_cntClear 0x829c4, LoadFrame_Process 0x4d7dc).
test('L18-INT-01: backToTitle takes exactly one snapshot to cache both useData and live route', () => {
  const reads = [], live = [29, 0, -1];
  const c = context(1, {
    snapshot() {
      assert.notEqual(c.session, null);
      reads.push('snapshot');
      return { useData: live, clearCount: 1 };
    },
  });
  c.retainedLiveRoute = 0;
  installBackPrefix(c, reads);
  c.backToTitle({ mainMenu: true });
  assert.deepEqual(reads, ['detach', 'snapshot']);
  assert.equal(c.session, null);
  // The one snapshot cached clearCount=1 into retainedLiveRoute; the full
  // title entry then rebuilds the menu and, with no checkpoint in storage,
  // resets the retained route to the empty preview route (0).
  assert.equal(c.retainedLiveRoute, 0);
  assert.deepEqual(plain(c.nativeUseDataForSession()), [29, 0, -1]);
});
});

// --- tests/rop1-wall-native-pointer.test.js ---
await __suiteDescribe("rop1-wall-native-pointer", async () => {
// ID0 raw pointer observations: mini0-pointer-master-731b607-20261003-v1/native.json
// SHA256 33bc2002e01c35b986ddbc51fa6ad01a353280e3363ec0d56e347bf3f4ab3673.
// Seven saved callbacks/renders, not fresh-story or physical browser proof.
// Extra mixed-key/lifecycle/threshold tests below are ASM-derived unit contracts.

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));
const manifest = loadManifest(JSON.parse(readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL))));
const sprites = new Map(JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL))).sprites.map(sprite => [sprite.name, sprite]));
const key = digit => ({ key: String(digit), code: `Digit${digit}`, repeat: false });
function clock() {
  let now = 100050, next = 0;
  const pending = new Map();
  return { now: () => now,
    scheduler: { requestFrame(fn) { pending.set(++next, fn); return next; }, cancelFrame(id) { pending.delete(id); } },
    frame(dt = 55) { now += dt; const due = [...pending.values()]; pending.clear(); for (const fn of due) fn(now); } };
}
function unit({ id = 0, nativeKeyRender = true, popup = -1, index = 2 } = {}) {
  const session = new MiniGameSession({ id });
  if (popup === -1) session.dispatch({ type: 'confirm' });
  const time = clock(), points = [], paints = [], hits = [], exits = [];
  const controller = createMiniGameController(session, { nativeKeyRender, now: time.now, scheduler: time.scheduler,
    onNativeWallPoint(point) { points.push({ ...point }); return index; },
    onNativeWallHit(hit) { hits.push(hit); }, onPaint(snap) { paints.push(snap); }, onExit(result) { exits.push(result); } });
  time.frame(0);
  return { session, time, controller, points, paints, hits, exits };
}
const values = session => {
  const s = session.snapshot(); return { popup: s.popup, selected: s.selected, counters: s.counters };
};
async function mounted({ nativeKeyRender = true } = {}) {
  const env = createRasterMiniEnvironment(ROOT), time = clock();
  const parent = env.dom.document.createElement('div');
  const handle = mountMiniGame(parent, { id: 0, nativeKeyRender, now: time.now, scheduler: time.scheduler,
    assets: { groupChildren(name) { return groupChildren(manifest, name).map(item => ({ url: item.src, format: item.format })); },
      sprite(name) { return sprites.get(name); } } });
  await env.raster.settle(); time.frame(0);
  const find = predicate => env.support.walk(parent, predicate);
  const canvas = find(e => e.tagName === 'CANVAS' && (e.className ?? '').split(' ').includes('mg-wall'))[0];
  const confirm = find(e => e.tagName === 'BUTTON' && e.textContent === '확인')[0];
  assert.ok(canvas, 'persistent wall canvas exists during the instruction popup');
  assert.ok(confirm, 'instruction confirm control exists');
  assert.equal(find(e => (e.className ?? '').split(' ').includes('mg-wall-grid')).length, 0,
    'wall overlay grid is not attached until the instruction popup closes');
  const paints = [], originalPaint = handle.controller._paint.bind(handle.controller);
  handle.controller._paint = advance => { paints.push(advance === true); return originalPaint(advance); };
  const emit = (target, type, x, y, detail) => target.dispatchEvent({ type, pointerId: 7, bubbles: true,
    clientX: x, clientY: y, ...(detail === undefined ? {} : { detail }),
    preventDefault() { this.defaultPrevented = true; }, stopPropagation() { this.bubbles = false; } });
  return { ...handle, env, time, canvas, confirm, paints,
    get grid() {
      const grids = find(e => (e.className ?? '').split(' ').includes('mg-wall-grid'));
      assert.equal(grids.length, 1, 'one wall overlay grid is attached during active play');
      return grids[0];
    },
    point(type, x, y, target = canvas) { emit(target, type, x, y); },
    tap(x, y, target = canvas) { emit(target, 'pointerdown', x, y); emit(target, 'pointerup', x, y); },
    click(target, detail = 0) { emit(target, 'click', undefined, undefined, detail); },
    close() { handle.destroy(); env.restore(); } };
}

test('native wall point is first-positive-X, copied and consumed once at scheduled Render', () => {
  const h = unit();
  try {
    const before = values(h.session), paints = h.paints.length, p = { x: 90, y: 151 };
    assert.equal(h.controller.queueNativeWallPoint(p), true); p.x = 150;
    assert.equal(h.controller.queueNativeWallPoint({ x: 150, y: 199 }), false);
    assert.deepEqual(values(h.session), before); assert.equal(h.paints.length, paints);
    h.time.frame(); assert.deepEqual(h.points, [{ x: 90, y: 151 }]);
    assert.equal(h.session.snapshot().counters[2], 1); assert.equal(h.hits.length, 1);
    h.time.frame(); assert.equal(h.hits.length, 1);
  } finally { h.controller.destroy(); }
});

// Approved ROP1-B20 (S06-07): queueNativeWallPoint keeps pending X>=0.
// Negative X is still not consumed (MainFrame_isTouchState 0x4e028).
test('Approved ROP1-B20 (S06-07): X0 locks the wall slot; negative X is not consumed', () => {
  const h = unit({ index: null });
  try {
    h.controller.queueNativeWallPoint({ x: -1, y: 10 }); h.time.frame(); assert.deepEqual(h.points, []);
    assert.equal(h.controller.queueNativeWallPoint({ x: 0, y: 10 }), true);
    assert.equal(h.controller.queueNativeWallPoint({ x: 10, y: 10 }), false);
    assert.equal(h.controller.queueNativeWallPoint({ x: 90, y: 151 }), false);
    h.time.frame(); assert.deepEqual(h.points, [{ x: 0, y: 10 }]); assert.equal(h.hits.length, 0);
  } finally { h.controller.destroy(); }
});

test('Approved ROP1-B130 (S14-01): touch on popup acknowledges even with key latched; active direction uses touch-selected region', () => {
  const h = unit({ popup: 0 });
  try {
    h.controller.routeKeyEvent(key(6)); h.controller.queueNativeWallPoint({ x: 90, y: 151 }); h.time.frame();
    assert.equal(h.session.snapshot().popup, -1); assert.equal(h.hits.length, 0);
    h.controller.routeKeyUp(key(6));
    h.controller.routeKeyEvent(key(6)); h.controller.queueNativeWallPoint({ x: 90, y: 199 }); h.time.frame();
    assert.equal(h.session.snapshot().selected, 3); assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
  } finally { h.controller.destroy(); }
});

test('pending wall touch is discarded by pause/destroy and unavailable in other families or legacy mode', () => {
  for (const retire of ['pause', 'destroy']) {
    const h = unit();
    try {
      h.controller.queueNativeWallPoint({ x: 90, y: 151 }); h.controller[retire](); h.time.frame();
      if (retire === 'pause') { h.controller.resume(); h.time.frame(); }
      assert.deepEqual(h.points, []); assert.equal(h.hits.length, 0);
    } finally { h.controller.destroy(); }
  }
  for (const spec of [{ nativeKeyRender: false }, ...[1, 2, 3, 4, 5, 6].map(id => ({ id }))]) {
    const h = unit(spec);
    try { assert.equal(h.controller.queueNativeWallPoint({ x: 90, y: 151 }), false); }
    finally { h.controller.destroy(); }
  }
});

test('last touch hit reaches success through the same Render internal Process, never the callback', () => {
  const h = unit({ index: 5 });
  try {
    // Controlled precondition, not a newly earned original route.
    for (let index = 0; index < 6; index++) for (let n = 0; n < (index === 5 ? 14 : 15); n++)
      h.session.dispatch({ type: 'hit', index, deferSuccessToProcess: true });
    h.session.drainEffects();
    h.controller.queueNativeWallPoint({ x: 150, y: 247 });
    assert.equal(h.session.snapshot().popup, -1); assert.equal(h.session.snapshot().counters[5], 14);
    h.time.frame(); assert.equal(h.session.snapshot().counters[5], 15); assert.equal(h.session.snapshot().popup, 2);
    assert.equal(h.paints.at(-1).popup, 2); assert.equal(h.exits.length, 0);
  } finally { h.controller.destroy(); }
});

test('mounted canvas matches the seven literal native pointer states without callback paints', async () => {
  const h = await mounted();
  try {
    const zero = [0, 0, 0, 0, 0, 0];
    h.tap(10, 10); assert.deepEqual(values(h.session), { popup: 0, selected: 0, counters: zero });
    assert.equal(h.paints.length, 0); h.time.frame(); assert.equal(h.session.snapshot().popup, -1);
    h.tap(90, 151); assert.deepEqual(h.session.snapshot().counters, zero); assert.equal(h.paints.length, 1);
    h.time.frame(); assert.deepEqual(h.session.snapshot().counters, [1, 0, 0, 0, 0, 0]);
    h.tap(150, 151); h.tap(90, 199);
    assert.deepEqual(values(h.session), { popup: -1, selected: 0, counters: [1, 0, 0, 0, 0, 0] });
    assert.equal(h.paints.length, 2); h.time.frame();
    assert.deepEqual(values(h.session), { popup: -1, selected: 1, counters: [1, 1, 0, 0, 0, 0] });
    assert.deepEqual(h.paints, [true, true, true]);
  } finally { h.close(); }
});

test('Pack1 wall pointer truncates fractional coordinates before the strict 120x146 picture gate', async () => {
  const h = await mounted();
  try {
    h.click(h.confirm); h.time.frame();
    // Approved ROP1-B131 (S14-02): MiniGame_checkTouchRegion 0x52cbc..0x52cf4
    // includes x=origin+w. The port rejects x>=180 after Math.trunc, so the
    // truncated edge misses and the last interior pixel still hits region 1.
    h.tap(180.5, 151); h.time.frame();
    assert.equal(h.session.snapshot().counters[1], 0,
      'truncating x=180.5 to 180 misses the strict picture gate');
    h.tap(179.5, 151); h.time.frame();
    assert.equal(h.session.snapshot().counters[1], 1,
      'truncating x=179.5 to 179 hits region 1');
  } finally { h.close(); }
});

test('Pack1 wall pointer clamps scaled points to the native logical frame', async () => {
  const h = await mounted();
  try {
    const points = [];
    const queue = h.controller.queueNativeWallPoint.bind(h.controller);
    h.controller.queueNativeWallPoint = point => {
      points.push({ ...point });
      return queue(point);
    };
    h.point('pointerdown', 240.5, 400.5);
    assert.deepEqual(points, [{ x: 239, y: 399 }]);
  } finally { h.close(); }
});

test('actual wall overlay pointerdown reserves once; long-hold trailing click cannot hit twice', async () => {
  const h = await mounted();
  try {
    h.click(h.confirm); assert.equal(h.session.snapshot().popup, 0); h.time.frame();
    const button = h.grid.children[1];
    h.point('pointerdown', 150, 151, button); assert.equal(h.session.snapshot().counters[1], 0);
    h.time.frame(); assert.equal(h.session.snapshot().counters[1], 1);
    h.time.frame(10000); h.point('pointerup', 150, 151, button); h.click(button, 1); h.time.frame();
    assert.equal(h.session.snapshot().counters[1], 1);
    h.click(button, 0); assert.equal(h.session.snapshot().counters[1], 1); h.time.frame();
    assert.equal(h.session.snapshot().counters[1], 2, 'independent accessibility activation remains live');
  } finally { h.close(); }
});

test('popup overlay tap is deferred and its trailing click is not an active wall hit', async () => {
  const h = await mounted();
  try {
    h.point('pointerdown', 10, 10, h.confirm); assert.equal(h.session.snapshot().popup, 0);
    h.time.frame(); assert.equal(h.session.snapshot().popup, -1);
    h.point('pointerup', 10, 10, h.confirm); h.click(h.confirm, 1); h.time.frame();
    assert.deepEqual(h.session.snapshot().counters, [0, 0, 0, 0, 0, 0]);
    h.click(h.confirm, 0); h.time.frame(); assert.equal(h.session.snapshot().counters[0], 1);
  } finally { h.close(); }
});

test('legacy wall semantic clicks retain their immediate contract', async () => {
  const h = await mounted({ nativeKeyRender: false });
  try {
    h.click(h.confirm); assert.equal(h.session.snapshot().popup, -1);
    h.click(h.grid.children[4]); assert.equal(h.session.snapshot().counters[4], 1);
  } finally { h.close(); }
});

test('legacy wall pointer keeps fractional hit behavior when the Pack1 native route is disabled', async () => {
  const h = await mounted({ nativeKeyRender: false });
  try {
    h.click(h.confirm);
    h.point('pointerdown', 180.5, 151);
    assert.equal(h.session.snapshot().counters[1], 0,
      'non-native mounts must keep their existing floating-point hit behavior');
  } finally { h.close(); }
});
});

// --- tests/rop1-world-timer-expiry-render-boundary.test.js ---
await __suiteDescribe("rop1-world-timer-expiry-render-boundary", async () => {
// Actual app Process/Render/timer owners and real GameSession/Renderer.
// The recording canvas and isolated room-entry fixture are unit boundaries,
// not another native replay or an earned normal-story/pixel-parity claim.

const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root);
const noop = () => {};

function fixture() {
  const { ctx: c } = makeRoomHost(extractRoomHost(), modules, 230, 206);
  // Preserve the shipped room25 event11 -> F24 (cursor187,167 then text49).
  // Empty only C0 to isolate idle-room scheduling; the shipped C11/F24 and
  // original renderer data remain. This is not a claimed story entry.
  const originalMap = modules.originalContext.mapsJson.maps.find(map => map.id === 25);
  const isolatedMap = { ...originalMap, conditions: { ...originalMap.conditions,
    chunks: originalMap.conditions.chunks.map(chunk => chunk.id === 0 ? { ...chunk, hex: '' } : chunk) } };
  const session = new GameSession({ ...modules.originalContext, mapsJson: { maps: [isolatedMap] } });
  session.loadMap(25); session.drainEffects();
  const calls = [], paints = [], pending = [];
  let now = 1000, queuedFrame = null;
  Object.assign(c, modules.actions, {
    GAME_PACK: { id: 1 }, session, maps: session.mapsById,
    imageDimensions: modules.originalContext.imageDimensions,
    lastSnap: session.snapshot(), request: 1,
    screen: 'game', appHidden: false, paused: false, halt: false,
    nativeCursorOwner: null, pendingActions: [], secondary: null,
    pendingNativeMenuOpen: null, pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null, pendingRoomTimerResume: null,
    quickSaveState: null, menuRepaintWanted: null, miniLoaderOwner: null,
    gameTickMs: 55, lastTick: 1000, lastPlaytimeTick: 1000,
    lastMenuTick: 0, lastQuickRetry: 0, playtimeMs: 0, menuTickCount: 0,
    MENU_CADENCE_MS: 50, lastGeometry: null,
    timerRun: { running: false, minutes: 0, endsAt: 0, remainingMs: 0 }, timerExpired: false,
    Date: { now: () => now }, performance: { now: () => now },
    requestAnimationFrame: callback => { queuedFrame = callback; },
    gate: { isCurrent: token => token === c.request },
    quickSaveOwnsInput: () => false, frameErrorOwnsGameplay: () => false,
    terminalOwnsCanvas: () => false, hasTypedTerminalPending: () => false,
    nativeMenu: { isOpen: () => false, snapshot: () => ({ open: false }) },
    minimapController: { isOpen: () => false, getPlan: () => null },
    syncChrome: noop, notify: noop, paintSessionAcquisitionOverlay: async () => {},
    pauseWithBoundary: error => { throw error; }, reportError: error => { throw error; },
  });
  c.paintOwner = c.runtime.paintOwner;
  c.placedSprites = c.runtime.placedSprites;
  const rec = makeRecordingRenderer(modules); c.renderer = rec.renderer;
  const timerRecord = modules.assets.singleImage(modules.manifest, 'i/_IMG_TN');
  const realRender = c.renderer.render.bind(c.renderer);
  c.renderer.render = async scene => {
    paints.push({ frame: c.gameFrame, clock: now, timer: scene.timer, wait: session.wait });
    calls.push('render-start');
    const result = await realRender(scene);
    calls.push('render-finished');
    return result;
  };
  const actualTick = session.tick.bind(session);
  session.tick = (...args) => { calls.push('Process'); return actualTick(...args); };
  const actualExpiry = session.fireTimerExpiry.bind(session);
  session.fireTimerExpiry = (...args) => {
    calls.push({ expiry: true, digits: rec.ops.filter(o => o.op === 'image' && o.url === timerRecord.src).length,
      frame: c.gameFrame, wait: session.wait, eventBefore: getSwitchEvent(session.game, 110) });
    return actualExpiry(...args);
  };
  const actualPaint = c.renderGame;
  c.renderGame = (...args) => { const task = actualPaint(...args); pending.push(task); return task; };
  session.execute({ id: 0, pc: 0 }, { opcode: 22, offset: 0, operands: Uint8Array.of(1) });
  c.processEffects(session.drainEffects(), c.request); c.lastSnap = session.snapshot();
  c.requestAnimationFrame(c.frameLoop);
  const flush = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  const frame = time => {
    now = time; assert.equal(typeof queuedFrame, 'function');
    const callback = queuedFrame; queuedFrame = null; callback(time);
  };
  const clear = () => { calls.length = 0; paints.length = 0; rec.ops.length = 0; };
  return { c, session, calls, paints, rec, frame, flush, clear, timerRecord,
    time: time => { now = time; }, expiry: () => calls.filter(x => x?.expiry) };
}

test('room expiry keeps its scheduled Process and final eight timer digits before F24, with no early repaint', async () => {
  const h = fixture();
  h.frame(60999); await h.flush();
  assert.equal(h.c.timerRemainingMs(), 1);
  assert.equal(h.session.wait, null);
  const before = h.c.gameFrame; h.clear();
  h.frame(61054); await h.flush();
  assert.equal(h.calls.filter(x => x === 'Process').length, 1);
  assert.equal(h.c.gameFrame, before + 1, 'expiry may not consume the due frame before Process');
  assert.equal(h.paints.length, 1, 'no old-room/event repaint burst on expiry');
  assert.equal(h.paints[0].wait, null, 'the completed picture still belongs to the room');
  // GameFrame_drawTimer 0x3d270..0x3d384 retains signed remaining time.
  assert.equal(h.paints[0].timer.remainingMs, -54);
  assert.equal(h.expiry().length, 1);
  assert.equal(h.expiry()[0].digits, 8, 'all eight actual timer image draws precede event110');
  assert.equal(h.expiry()[0].eventBefore, 0);
  assert.ok(h.calls.indexOf('Process') < h.calls.indexOf('render-start'));
  assert.ok(h.calls.indexOf('render-finished') < h.calls.indexOf(h.expiry()[0]));
  assert.equal(getSwitchEvent(h.session.game, 110), 1);
  assert.equal(h.c.timerRun.minutes, 0);
  assert.equal(h.session.wait, 'cursor');
  assert.equal(h.session.snapshot().funcId, 24);
  assert.equal(h.session.snapshot().pc, 1);
  assert.equal(h.c.paintOwner.busy(), false);
});

test('elapsed clock and non-due RAF cannot expire or repaint without the scheduled room frame', async () => {
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  h.time(61000);
  assert.equal(h.expiry().length, 0); assert.equal(getSwitchEvent(h.session.game, 110), 0);
  h.frame(h.c.lastTick + 45); await h.flush(); // strict55ms deadline minus10
  assert.equal(h.calls.length, 0); assert.equal(h.paints.length, 0);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(getSwitchEvent(h.session.game, 110), 0);
});

for (const status of ['stale', 'failed']) test(`a ${status} room paint cannot consume the timer expiry`, async () => {
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  h.c.renderer.render = async () => ({ status });
  const before = h.c.gameFrame;
  h.frame(61054); await h.flush();
  assert.equal(h.c.gameFrame, before + 1, 'Process still runs independently of paint success');
  assert.equal(h.expiry().length, 0);
  assert.equal(getSwitchEvent(h.session.game, 110), 0);
  assert.equal(h.session.wait, null);
  assert.equal(h.c.timerRun.running, true);
  assert.equal(h.c.paintOwner.busy(), false);
});

test('in-flight room paint defers expiry and another RAF cannot add a Process or paint', async () => {
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  const actual = h.c.renderer.render.bind(h.c.renderer); let release;
  const latch = new Promise(resolve => { release = resolve; });
  h.c.renderer.render = async scene => { await latch; return actual(scene); };
  const before = h.c.gameFrame; h.frame(61054);
  assert.equal(h.c.gameFrame, before + 1);
  await Promise.resolve(); await Promise.resolve(); await Promise.resolve();
  assert.equal(h.c.paintOwner.busy(), true);
  assert.equal(h.expiry().length, 0); assert.equal(getSwitchEvent(h.session.game, 110), 0);
  h.frame(61109);
  assert.equal(h.calls.filter(x => x === 'Process').length, 1);
  release(); await h.flush();
  assert.equal(h.expiry().length, 1); assert.equal(h.paints.length, 1);
  assert.equal(getSwitchEvent(h.session.game, 110), 1);
});

test('a replaced request cannot expire from the old successful pending room paint', async () => {
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  const actual = h.c.renderer.render.bind(h.c.renderer); let release;
  const latch = new Promise(resolve => { release = resolve; });
  h.c.renderer.render = async scene => { await latch; return actual(scene); };
  h.frame(61054); h.c.request = 2;
  release(); await h.flush();
  assert.equal(h.expiry().length, 0);
  assert.equal(getSwitchEvent(h.session.game, 110), 0);
  assert.equal(h.session.wait, null);
  assert.equal(h.c.timerRun.running, true);
});

test('an incidental zero-timer repaint is not an expiry receipt', async () => {
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  const before = h.c.gameFrame;
  h.time(61054); await h.c.renderGame(h.c.request); await h.flush();
  assert.equal(h.paints[0].timer.remainingMs, -54);
  assert.equal(h.expiry().length, 0);
  assert.equal(h.c.gameFrame, before);
  assert.equal(getSwitchEvent(h.session.game, 110), 0);
  assert.equal(h.session.wait, null);
});

test('timer samples after map decode, so a preflight crossing the deadline draws and expires the overdue timer', async () => {
  const h = fixture();
  const actual = h.c.renderer.render.bind(h.c.renderer); let release;
  const latch = new Promise(resolve => { release = resolve; });
  h.c.renderer.render = async scene => { await latch; return actual(scene); };
  h.frame(60999); h.time(61054); release(); await h.flush();
  assert.equal(h.paints[0].timer.remainingMs, -54);
  assert.equal(h.expiry().length, 1);
  assert.equal(getSwitchEvent(h.session.game, 110), 1);
  assert.equal(h.session.wait, 'cursor');
});

test('Approved ROP1-B26 (S09-V01): an overdue room paint shows full 00:00.00 (all 8 digits) before firing expiry', async () => {
  // GameFrame_drawTimer 0x3d240 clamped remainingMs to 0 under ROP1-B26,
  // drawing all eight digits, then 0x3d620 fires expiry.
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  h.frame(62000); await h.flush();
  assert.equal(h.paints[0].timer.remainingMs, -1000);
  assert.equal(h.expiry().length, 1);
  assert.equal(h.expiry()[0].digits, 8);
  assert.ok(h.calls.indexOf('render-finished') < h.calls.indexOf(h.expiry()[0]));
  assert.equal(h.c.timerRun.minutes, 0);
});

test('rearming the timer while a zero paint is in flight invalidates the old receipt', async () => {
  const h = fixture();
  h.frame(60999); await h.flush(); h.clear();
  const actual = h.c.renderer.render.bind(h.c.renderer); let release;
  const latch = new Promise(resolve => { release = resolve; });
  h.c.renderer.render = async scene => { await latch; return actual(scene); };
  h.frame(61054); h.c.startTimer(1, h.c.request); const replacement = h.c.timerRun;
  release(); await h.flush();
  assert.equal(h.expiry().length, 0);
  assert.equal(getSwitchEvent(h.session.game, 110), 0);
  assert.equal(h.c.timerRun, replacement);
  assert.equal(h.c.timerRemainingMs(), 60000);
});

for (const pack of [2, 3, 4, 5, 6]) test(`Pack${pack} retains the legacy immediate tickTimer expiry path`, () => {
  // Branch-isolation unit: only tickTimer/stopTimer are actual here. Its VM
  // and repaint callback are explicit doubles, not another pack's game proof.
  const calls = [];
  const context = createRop1HostContext({
    GAME_PACK: { id: pack },
    timerRun: { running: true, minutes: 1, remainingMs: 1, endsAt: 1000 },
    Date: { now: () => 1001 }, performance: { now: () => 1001 }, timerExpired: false,
    nativeMenu: { isOpen: () => false }, quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false, halt: false, mg: null,
    pendingNativeQuickSave: null, pendingNativeMenuOpen: null,
    session: { gamePack: { id: pack }, snapshot: () => ({ wait: null, queue: [] }),
      fireTimerExpiry: () => calls.push('expiry') },
    syncPlacedBank: noop, ensureTrack: noop, trackKeyFor: () => null, syncChrome: noop,
    renderGame: () => calls.push('paint'),
  });
  context.tickTimer(1);
  assert.deepEqual(calls, ['expiry', 'paint']);
  assert.equal(context.timerRun.minutes, 0);
  disposeRop1HostContext(context);
});
});

// --- tests/rop1-zero-alpha-placed-phase.test.js ---
await __suiteDescribe("rop1-zero-alpha-placed-phase", async () => {
// Controlled actual app build/paint ownership regression; no game replay.
// Native EventMgr_drawMap (0x37884) skips drawMap when _screenAlpha == 0.

const root = resolve(__TESTS_DIR, '..');
const modules = await loadRoomModules(root);
const plain = value => JSON.parse(JSON.stringify(value));
const noop = () => {};

function fixture(pack = 1) {
  const { ctx: c, session } = makeRoomHost(extractRoomHost(), modules, 176, 206);
  const snap = session.snapshot();
  c.maps.get(snap.mapId).sprites = [{ resourceId: 33, x: 132, y: 32, eventId: 7 }];
  Object.assign(c, { GAME_PACK: { id: pack }, quickSaveState: null, request: 1,
    lastSnap: { ...snap, status: 'waiting', alpha: 0, wait: 'fade', queue: [{ id: 17, pc: 17 }],
      cursor: { ...snap.cursor, visible: false }, spriteMotions: { 0: 1 },
      fade: { kind: 1, alpha: 0, step: 0, phase: 'settle' } },
    nativeTitleReturnOwnsInput: () => false, quickSaveOwnsInput: () => false,
    menuRepaintWanted: null, pendingActions: [], nativeCursorPaintReceipt: () => null,
    syncChoiceOwner: () => null, syncChrome: noop, paintSessionAcquisitionOverlay: async () => {},
    pauseWithBoundary: error => { throw error; },
  });
  c.pack = { id: pack };
  if (typeof c.nativeMenu === 'function') c.nativeMenu = c.nativeMenu();
  // The owner snapshot and final renderer receipt are explicit boundaries;
  // actual buildSceneState, placed planning, and renderGame commit execute.
  session.nativeCursorInput = null;
  session.gamePack = { id: pack };
  session.snapshot = () => c.lastSnap;
  session.didRender = noop;
  let busy = false;
  const paints = [];
  const realOwner = c.runtime.paintOwner;
  realOwner.busy = () => busy;
  realOwner.begin = () => { busy = true; return true; };
  realOwner.isOwner = token => busy && token === 1;
  realOwner.finish = () => { busy = false; };
  c.paintOwner = realOwner;
  const tracker = c.createPlacedSpriteTracker();
  c.runtime.placedSprites = tracker;
  c.placedSprites = tracker;
  c.renderer = { async render(scene) {
    paints.push(scene); return { status: 'painted' };
  }, loadImage: async (url, format) => ({ url, format, width: 1, height: 1 }), present() {} };
  return { c, paints, async paint(alpha) { c.lastSnap.alpha = alpha; await c.renderGame(1); return paints.at(-1); } };
}

test('actual Pack1 alpha-zero scene omits the entire map and all placed advances', async () => {
  const h = fixture();
  h.c.placedSprites.commit(33, 13);
  for (let i = 0; i < 16; i++) {
    const scene = await h.paint(0);
    assert.equal(scene.map, null);
    assert.deepEqual(plain(scene.placedAdvances), []);
    assert.equal(h.c.placedSprites.storedFor(33), 14, 'hidden paints cannot change phase');
    assert.equal(scene.overlay.opacity, 1, 'the event overlay still paints');
  }
  const first = await h.paint(1);
  assert.deepEqual(plain(first.placedAdvances), [{ resourceId: 33, rendered: 14 }]);
  assert.deepEqual(plain(first.map.sprites[0].parts), [], 'frame14 is a real empty native frame');
  assert.equal(h.c.placedSprites.storedFor(33), 15);
  const next = await h.paint(255);
  assert.deepEqual(plain(next.placedAdvances), [{ resourceId: 33, rendered: 0 }]);
  assert.equal(next.map.sprites[0].parts[0].image, 3);
});

test('actual Pack1 nonzero/sentinel alpha keeps ordinary placed draw-and-commit', async () => {
  const h = fixture();
  for (const [index, alpha] of [-1, 1, 13, 31, 58, 98, 158, 218, 255].entries()) {
    const scene = await h.paint(alpha);
    assert.ok(scene.map);
    assert.deepEqual(plain(scene.placedAdvances), [{ resourceId: 33, rendered: index }]);
    assert.equal(h.c.placedSprites.storedFor(33), index + 1);
  }
});

test('other packs retain their existing alpha-zero scene planning and phase', async () => {
  const h = fixture(2);
  const scene = await h.paint(0);
  assert.ok(scene.map);
  assert.deepEqual(plain(scene.placedAdvances), [{ resourceId: 33, rendered: 0 }]);
  assert.equal(h.c.placedSprites.storedFor(33), 1);
});

test('actual idle GameFrame, notebook and quicksave render owners retain their map plans', async () => {
  for (const owner of ['idle', 'menu', 'quicksave']) {
    const h = fixture();
    if (owner === 'idle') Object.assign(h.c.lastSnap, { status: 'done', wait: null, queue: [] });
    if (owner === 'menu') {
      const menuOwner = typeof h.c.nativeMenu === 'function' ? h.c.nativeMenu() : h.c.nativeMenu;
      menuOwner.open(0);
    }
    if (owner === 'quicksave') h.c.quickSaveState = { nativePack1: true };
    h.c.processNativeQuitSaveRender = () => true;
    h.c.processQuickSaveRender = () => true;
    // The modular render owner builds its scene internally (no api seam to
    // stop at plan time); let the paint complete and read the plan from the
    // renderer receipt instead. Map present + one placed advance proves the
    // owner kept the ordinary (non-EventMgr-gated) map plan.
    await h.c.renderGame(1, null, true);
    const scene = h.paints.at(-1);
    assert.ok(scene?.map, owner);
    assert.equal(scene.placedAdvances.length, 1, owner);
  }
});

test('direct scene builds retain their existing default owner', () => {
  const h = fixture();
  const scene = h.c.buildSceneState(h.c.lastSnap);
  assert.ok(scene.map, 'minimap/direct builds do not opt into EventMgr gating');
  assert.equal(scene.placedAdvances.length, 1);
});
});

// --- tests/vm-skip-mode.test.js ---
await __suiteDescribe("vm-skip-mode", async () => {
/** Event skip mode (R06, native _bSkipEvent) and delay cutting (R31). */

function synthMap({ id = 900, conds = ['01'], funcs = [''], imageId = 0, strings = [] } = {}) {
  return {
    id, imageId, doors: [],
    conditions: { chunks: conds.map((h, i) => ({ id: i, hex: h })) },
    functions: { chunks: funcs.map((h, i) => ({ id: i, hex: h })) },
    strings: { entries: strings.map(([textId, text]) => ({ id: textId, text })) },
  };
}
const synthSession = (map) => new GameSession({
  mapsJson: { maps: [map] },
  spritesJson: { sprites: [] },
  imageDimensions: { 0: { w: 275, h: 206 } },
});

test('skip runs 5 textboxes + delay + fade to the acquisition popup', () => {
  const strings = [[1, 'a'], [2, 'b'], [3, 'c'], [4, 'd'], [5, 'e']];
  const func = '22012202220322042205' + '0e14' + '2f0005' + '350001';
  const s = synthSession(synthMap({ funcs: ['', func], strings }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'dialogue');
  assert.equal(s.isSkipping(), false);
  s.setSkipEvent(true);
  assert.equal(s.snapshot().skipping, true);
  // Input is dead while skipping (EventMgr_KeyPressed 0x37914..0x37920).
  s.advanceDialogue();
  assert.equal(s.snapshot().wait, 'dialogue');
  // One skip tick discards all boxes, zeroes the delay, and starts the
  // fade (44/47 wrappers clear skip first, so it runs in full).
  s.tick();
  assert.equal(s.isSkipping(), false);
  assert.equal(s.snapshot().wait, 'fade');
  let n = 0;
  while (s.snapshot().wait === 'fade') {
    if (n++ > 30) throw new Error('fade stall after skip');
    s.tick();
  }
  // Op53 stops the skip: acquisition popup waits, flag cleared.
  const v = s.snapshot();
  assert.equal(v.wait, 'popup');
  assert.equal(v.popup.type, 1);
  assert.equal(v.skipping, false);
  assert.equal(s.isSkipping(), false);
});

test('skip finishes the existing camera wait but a new title retains its next-tick barrier', () => {
  // Camera smooth + title + blind, then idle.
  const s = synthSession(synthMap({ funcs: ['', '020a000a001c290a'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'camera');
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.snapshot().wait, 'title');
  assert.equal(s.snapshot().skipping, true);
  s.tick();
  const v = s.snapshot();
  assert.equal(v.status, 'done');
  assert.equal(v.skipping, false);
});

test('real cold opening preserves each fresh-native image and mode0 sprite skip boundary', () => {
  const maps = JSON.parse(readFileSync(new URL('../public/assets/maps.json', __TESTS_URL)));
  const sprites = JSON.parse(readFileSync(new URL('../public/assets/sprites.json', __TESTS_URL)));
  const s = new GameSession({ mapsJson: maps, spritesJson: sprites });
  s.startNewGame();
  assert.equal(s.wait, 'delay');
  s.setSkipEvent(true);
  // Fresh ARM CPU: the first four skip Renders stop at one new op17;
  // the fifth stops at op21(mode0). No map-load reservation exists yet.
  for (const [offset, wait] of [[9, 'image'], [18, 'image'], [27, 'image'], [51, 'image'], [63, 'animation']]) {
    s.tick();
    assert.equal(s.mapId, 105);
    assert.equal(s.wait, wait);
    assert.equal(s.funcQueue[0].instructions[s.funcQueue[0].pc - 1].offset, offset);
    assert.equal(s.pendingMapId, null);
    assert.equal(s.pendingLoader, null);
    assert.equal(s.skipping, true);
  }
  assert.equal(s.effectSprite.seq, 1);
  assert.equal(s.effectSprite.counter, 0);
  s.tick();
  assert.equal(s.wait, 'image');
  assert.equal(s.effectImage.id, 10);
});

test('new opcode25 under skip reserves its map only after its own completion tick', () => {
  const s = synthSession(synthMap({ funcs: ['', '22011984'], strings: [[1, 'a']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, 'yield');
  assert.equal(s.pendingMapId, 132);
  assert.equal(s.pendingLoader, null);
  assert.equal(s.skipping, true);
});

test('event replacement clears skip before its target dialogue is dispatched', () => {
  const s = synthSession(synthMap({ conds: ['01', '', '02'], funcs: ['', '22011402', '2202'],
    strings: [[1, 'source'], [2, 'target']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, 'yieldTo');
  s.tick();
  assert.equal(s.wait, 'dialogue');
  assert.equal(s.dialogue.rawText, 'target');
  assert.equal(s.skipping, false);
});

// EventMgr_setScreenEffect 0x3827c..0x38288 drops newly skipped out-effects; Approved ROP1-B138 (S04-02) clears covered on skipped in-effects (0x4e7cc, 0x4e85c); Approved ROP1-B346 (S04-V01) applies the OUT arms (0x4e784, 0x4e90c) so a skipped OUT covers the room at the popup and the skipped IN clears it.
for (const opcode of ['29', '2d']) test(`new skipped map effect ${opcode} covers the room at the popup, IN clears it`, () => {
  const outOperand = opcode === '29' ? '69' : '6902';
  const inOperand = opcode === '29' ? '0a' : '0502';
  const s = synthSession(synthMap({ funcs: ['', `2201${opcode}${outOperand}3800022202${opcode}${inOperand}`], strings: [[1, 'a'], [2, 'b']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, 'popup');
  assert.equal(s.game.covered, true);
  assert.equal(s.game.blind, null);
  assert.equal(s.game.cover, null);
  assert.equal(s.drainEffects().some(e => e.type === 'blind' || e.type === 'cover'), false);
  s.dismissPopup();
  assert.equal(s.wait, 'dialogue');
  s.game.covered = true;
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, null);
  assert.equal(s.game.covered, false);
  assert.equal(s.game.blind, null);
  assert.equal(s.game.cover, null);
});

test('skipping an already running cover-out still completes its covered state', () => {
  const s = synthSession(synthMap({ funcs: ['', '2d6902'] }));
  s.loadMap(900);
  assert.equal(s.wait, 'mapEffect');
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, null);
  assert.equal(s.game.covered, true);
});

test('skip-gated inversion and inert opcode still continue before the next barrier', () => {
  const s = synthSession(synthMap({ funcs: ['', '22011b1d370101'], strings: [[1, 'a']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, null);
  assert.equal(s.game.bgInvertCount, 1);
});

for (const pack of [2, 3, 4]) test(`Pack${pack} shared-base skip retains its existing image drain`, () => {
  const s = synthSession(synthMap({ funcs: ['', '22011100002202'], strings: [[1, 'a'], [2, 'b']] }));
  s.gamePack = { ...s.gamePack, id: pack };
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.wait, null);
  assert.equal(s.skipping, false);
});

test('skip never produces popups itself and select clears the flag', () => {
  const strings = [[20, 'pick'], [21, 'a'], [22, 'b'], [23, 'c']];
  const s = synthSession(synthMap({ funcs: ['', '3214151617050607'], strings }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'select');
  assert.equal(s.isSkipping(), false);
  s.respondSelect(0);
  assert.equal(s.snapshot().status, 'done');
});

test('cutDelay zeroes an opcode-14 delay for the next tick', () => {
  const s = synthSession(synthMap({ funcs: ['', '0e14'] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'delay');
  assert.equal(s.snapshot().delayTicks, 20);
  s.cutDelay();
  const v = s.snapshot();
  assert.equal(v.wait, 'delay'); // completes on the NEXT tick (0x37ea4..0x37ec0)
  assert.equal(v.delayTicks, 0);
  s.tick();
  assert.equal(s.snapshot().status, 'done');
});

// Regression: the SKIP flag is PER-EVENT (native _bSkipEvent 0x8bbd8,
// cleared by EventMgr_initTemp 0x37fbc..0x37fe0 at ordinary event end).
// It must never survive the drain into room idle (the app render gate and
// the input arbiters hold while snapshot().skipping). A mid-event fade
// finishes in the skip tick (Approved ROP1-B162) instead of stalling.

test('skip-drain to idle clears the flag (text/delay/set event, no select/popup/fade)', () => {
  // op34 text, op14 delay, op58 quest set: ends by plain queue drain.
  const s = synthSession(synthMap({ funcs: ['', '22010e053a0101'], strings: [[1, 'a']] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'dialogue');
  s.setSkipEvent(true);
  s.tick();
  const v = s.snapshot();
  assert.equal(v.wait, null);
  assert.equal(v.status, 'done');
  assert.equal(v.skipping, false, 'skip must not persist into room idle');
  assert.equal(s.isSkipping(), false);
});

test('skip pressed repeatedly is idempotent and still terminates at idle', () => {
  const s = synthSession(synthMap({ funcs: ['', '22010e0522020e05'], strings: [[1, 'a'], [2, 'b']] }));
  s.loadMap(900);
  let v = null;
  for (let i = 0; i < 40; i += 1) {
    s.setSkipEvent(true); // repeated presses: idempotent, never blocks
    v = s.tick();
    if (v.wait === null) break;
  }
  assert.equal(v.error ?? null, null); // MAX_AUTO_STEPS budget never tripped
  assert.equal(v.wait, null);
  assert.equal(v.skipping, false);
  // Pressing skip once more at the idle room is cleared by the next tick.
  s.setSkipEvent(true);
  assert.equal(s.tick().skipping, false);
});

test('Approved ROP1-B162: skip pressed mid-fade finishes the fade and ends at idle', () => {
  // op34 text, op47 kind 0 dur 3 fade, op34 text, then EOF -> idle.
  const s = synthSession(synthMap({ funcs: ['', '22012f00032202'], strings: [[1, 'a'], [2, 'b']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick(); // discards the text; the 47 wrapper stops skip; wait='fade'
  assert.equal(s.snapshot().wait, 'fade');
  assert.equal(s.snapshot().skipping, false);
  s.setSkipEvent(true); // press lands DURING the running fade (host API)
  const start = s.snapshot().alpha;
  s.tick();
  // Base stepped once (alpha 22) and stayed on the fade. The port reaches the
  // end alpha and the skip pump discards the following text in this tick.
  assert.equal(s.snapshot().alpha, 255);
  assert.equal(s.snapshot().wait, null);
  assert.equal(s.snapshot().skipping, false);
  assert.ok(s.snapshot().alpha > start);
  let v = null;
  for (let i = 0; i < 60; i += 1) {
    v = s.tick();
    if (v.wait === null) break;
  }
  assert.equal(v.error ?? null, null);
  assert.equal(v.wait, null);
  assert.equal(v.skipping, false, 'the mid-fade press must not strand skip at idle');
});

test('skip pressed mid-fade44 keeps ticking and ends at idle', () => {
  // op34 text, op44 to-scene colored alpha (direction 1), then EOF.
  const s = synthSession(synthMap({ funcs: ['', '22012c0100000000'], strings: [[1, 'a']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  s.tick(); // text discarded, op44 wrapper clears skip, wait='fade44'
  assert.equal(s.snapshot().wait, 'fade44');
  s.setSkipEvent(true);
  let v = null;
  for (let i = 0; i < 120; i += 1) {
    v = s.tick();
    if (v.wait === null) break;
  }
  assert.equal(v.error ?? null, null);
  assert.equal(v.wait, null);
  assert.equal(v.skipping, false);
});

test('skip still STOPS at a select wait (flag retained, choice not drained)', () => {
  const strings = [[20, 'pick'], [21, 'a'], [22, 'b'], [23, 'c']];
  const s = synthSession(synthMap({ funcs: ['', '3214151617050607'], strings }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'select'); // the 50/51 wrappers stop skip at setup
  s.setSkipEvent(true); // host forces the flag onto the blocking choice
  const v = s.tick();
  assert.equal(v.wait, 'select');
  assert.equal(v.skipping, true, 'select keeps the skip-stop contract');
  assert.notEqual(v.select, null);
  s.setSkipEvent(false);
  s.respondSelect(1);
  assert.equal(s.snapshot().status, 'done');
});

test('skip at an acquisition popup clears the flag without draining the popup', () => {
  // op53 row 0 value 1 -> profile popup (type 1), interactive.
  const s = synthSession(synthMap({ funcs: ['', '350001'] }));
  s.loadMap(900);
  const shown = s.snapshot();
  assert.equal(shown.wait, 'popup');
  assert.equal(shown.popup.type, 1);
  s.setSkipEvent(true);
  const v = s.tick();
  assert.equal(v.wait, 'popup');
  // EventMgr_movieSkip 0x37bc4 calls EvetMgr_stopSkip 0x35570 even when
  // the ordinary NtPopup arm at 0x37da4 still finds a visible popup.
  assert.equal(v.skipping, false, 'acquisition wait clears skip before polling the popup');
  s.setSkipEvent(false);
  s.dismissPopup();
  assert.equal(s.snapshot().status, 'done');
});

test('skip survives into a terminal handoff: gameover clears the flag', () => {
  // op34 text, op18 gameover id 0: yieldTo fires under skip, the
  // GameOver owner then needs live input.
  const s = synthSession(synthMap({ funcs: ['', '22011200'], strings: [[1, 'a']] }));
  s.loadMap(900);
  s.setSkipEvent(true);
  let v = null;
  for (let i = 0; i < 10; i += 1) {
    v = s.tick();
    if (v.wait === 'gameover') break;
  }
  assert.equal(v.wait, 'gameover');
  assert.equal(v.skipping, false, 'skip must not persist into the terminal owner');
});

test('cutDelay is inert outside delay waits and while skipping', () => {
  const strings = [[1, 'a']];
  const s = synthSession(synthMap({ funcs: ['', '22010e05'], strings }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'dialogue');
  s.cutDelay();
  assert.equal(s.snapshot().wait, 'dialogue'); // no effect
  s.setSkipEvent(true);
  s.cutDelay(); // no-op while skipping
  assert.equal(s.snapshot().wait, 'dialogue');
  assert.equal(s.isSkipping(), true);
  s.setSkipEvent(false);
  s.advanceDialogue();
  assert.equal(s.snapshot().wait, 'delay');
});

test('skipped map flash (op48) writes no flash state or effect (setScreenEffect gate 0x3827c)', () => {
  // Native EventMgr_setScreenEffect returns before its setters while
  // skipping (0x3827c..0x38288), and Map_SetEffFlash re-gates at 0x4e998.
  const s = synthSession(synthMap({ funcs: ['', '2201307b'], strings: [[1, 'a']] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'dialogue');
  assert.equal(s.game.flash, null);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.snapshot().status, 'done');
  assert.equal(s.game.flash, null);
  assert.equal(s.drainEffects().some((e) => e.type === 'flash'), false);
});

test('skipped screen shake (op49) writes no shake state or effect (setScreenEffect gate 0x3827c)', () => {
  // Op49 dispatches through the same non-clearing wrapper (0x38a74) into
  // the same gated setScreenEffect, so a skipped shake is equally silent.
  const s = synthSession(synthMap({ funcs: ['', '22013103'], strings: [[1, 'a']] }));
  s.loadMap(900);
  assert.equal(s.snapshot().wait, 'dialogue');
  assert.equal(s.game.shake, null);
  s.setSkipEvent(true);
  s.tick();
  assert.equal(s.snapshot().status, 'done');
  assert.equal(s.game.shake, null);
  assert.equal(s.drainEffects().some((e) => e.type === 'shakeStart'), false);
});
});
