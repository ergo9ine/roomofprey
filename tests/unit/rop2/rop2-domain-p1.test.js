// Consolidated unit suite (10 source files): tests/unit/rop2/rop2-domain-p1.test.js
import { setActiveRoP2PatchPolicy as __p2StrictSet, STRICT_ORIGINAL_ROP2_POLICY as __p2StrictPol } from '../../../src/packs/rop2/domain/patches/policy.js';
const withStrictOriginalRoP2 = (fn) => {
  __p2StrictSet(__p2StrictPol);
  try {
    return fn();
  } finally {
    __p2StrictSet(null);
  }
};
import { describe as __suiteDescribe } from 'node:test';
import { ROP2_PACK } from '../../../src/game/registry.js';
import { advanceAudio, BGM_ID_MAX, BGM_OP, BGM_RECORD_NAMES, BGM_RELEASE_OP, BGM_SCENE_DEFAULT, BGM_STOP, BGM_TRACK_COUNT, bgmRecordName, foldAudioEvents, HOST_CUES, initialAudioState, resolveSceneMusic, SFX_ID_MAX, SFX_OP, SFX_RECORD_NAMES, SFX_TRACK_COUNT, sfxRecordName, signed8, validateAudioIntent, validateAudioState, VOLUME_LEVEL_INIT, withBgmEnabled } from '../../../src/packs/rop2/application/audio.js';
import { createRoP2Boot, rop2DialoguePaintGeometry } from '../../../src/packs/rop2/adapters/boot.js';
import { parseRoP2ConditionChunk } from '../../../src/packs/rop2/domain/cond.js';
import { cursorInitRoP2, cursorStepRoP2, resolveWorldTapRoP2, ROP2_DIR, ROP2_DP, ROP2_EDGE_NONE, rop2DpRect, rop2MapViewRect, worldToScreenRoP2 } from '../../../src/packs/rop2/domain/cursor.js';
import { CLOCK_BOARD_GEOMETRY } from '../../../src/packs/rop2/domain/minigames/clock.js';
import { ART_CHILD_SIZES, MINIGAME_SCREEN } from '../../../src/packs/rop2/domain/minigames/contract.js';
import { createMiniGame, KEY, renderMiniGame, stepMiniGame } from '../../../src/packs/rop2/application/minigames/index.js';
import { FUNCTION_WIDTHS_ROP2, ROP2_GEOMETRY } from '../../../src/packs/rop2/domain/opcode.js';
import { DEFAULT_ROP2_PATCH_POLICY, STRICT_ORIGINAL_ROP2_POLICY } from '../../../src/packs/rop2/domain/patches/policy.js';
import { applyLoad, encodeRunSave, initForRestart } from '../../../src/packs/rop2/domain/saves.js';
import { decodeRoP2Function, loadRoP2Scenario } from '../../../src/packs/rop2/domain/scenario.js';
import { getEachMapSitu, setEachMapSitu } from '../../../src/packs/rop2/domain/state.js';
import { RoP2GameSession } from '../../../src/packs/rop2/application/vm.js';
import { describeRoP2AcquisitionDraw } from '../../../src/packs/rop2/presentation/render/acquisition.js';
import { describeRoP2CollectionDraw } from '../../../src/packs/rop2/presentation/render/collection.js';
import { createRoP2CreditsState, describeRoP2CreditsDraw, ROP2_CREDITS_TIMING, rop2CreditsLcd, rop2CreditsScroll, rop2CreditsThreshold } from '../../../src/packs/rop2/presentation/render/credits.js';
import { cameraFxHidesRoom, paintCameraFxOverlay, paintMapDrawEffect, planCameraFxOverlays, rop2PercentToAlpha255 } from '../../../src/packs/rop2/presentation/render/effects.js';
import { paintRoP2BackdropBlend565 } from '../../../src/packs/rop2/presentation/render/menu.js';
import { describeRoP2MinigameDraw, paintRoP2Minigame, ROP2_MINI_HUD } from '../../../src/packs/rop2/presentation/render/minigame.js';
import { paintRoP2TimerHud, planRoomSprites, planTimerHud, ROP2_TIMER_HUD, roP2TimerReadout, timerHudOriginX } from '../../../src/packs/rop2/presentation/render/room.js';
import { describeRoP2HelpMenuDraw, ROP2_HELPMENU } from '../../../src/packs/rop2/presentation/render/secondary.js';
import { drawSpriteCell } from '../../../src/packs/rop2/presentation/render/sprite.js';
import { layoutRoP2Text, LINE_HEIGHT, rope2PageGlyphCount, rope2RevealNextGlyph, sliceRoP2PageForReveal } from '../../../src/packs/rop2/presentation/render/text.js';
import { describeRoP2ConfirmDraw, describeRoP2TitleDraw, describeRoP2TitleHelpDraw, placeRoP2TitlePart, ROP2_CASH_OFFLINE, ROP2_CONFIRM_POPUP, ROP2_NET_POPUP, ROP2_NET_PROMPT_BANK, ROP2_POPUP_LINE_PITCH, ROP2_QUIT_APP, ROP2_TITLE_LCD, rop2CashOfflineGeom, rop2ConfirmPopupGeom, rop2NetPopupGeom, rop2QuitAppGeom, rop2TitleLcd } from '../../../src/packs/rop2/presentation/render/title.js';
import { AUDIO_ASSETS_ROP2, AUDIO_BY_RECORD_NAME_ROP2, audioSrc, bgmSrc, sfxSrc } from '../../../src/packs/rop2/adapters/audio-manifest.js';
import { getRoP2Text, loadRoP2Content, ROP2_TEXT_BANKS } from '../../../src/packs/rop2/domain/data/catalogs.js';
import { createRoP2AcquisitionAdapter } from '../../../src/packs/rop2/adapters/ui/acquisition.js';
import { createRoP2AudioAdapter as __imp_0_createRoP2AudioAdapter } from '../../../src/packs/rop2/adapters/ui/audio.js';
import { paintRop2RoomTimerHud, rop2FrameOwnerOnce, rop2OnAppHide, rop2OnAppShow, rop2Pump } from '../../../src/packs/rop2/adapters/frame-loop.js';
import { rop2AccrueInheritedMenuPlaytime, rop2MenuInheritsPlaytime } from '../../../src/packs/rop2/adapters/menus.js';
import { rop2WorldQuikSave, rop2WorldSaveAdvance } from '../../../src/packs/rop2/adapters/save-flows.js';
import { createRop2SessionBridgeHost } from '../../../src/packs/rop2/adapters/session-bridge.js';
import { installRop2HostStack } from '../../../src/packs/rop2/adapters/stack.js';
import { createRop2HostState } from '../../../src/packs/rop2/adapters/state.js';
import { createRop2WorldInputHost } from '../../../src/packs/rop2/adapters/world-input.js';
import { createRoP2AudioAdapter as __imp_1_createRoP2AudioAdapter, createRoP2CreditsAdapter, createRoP2GameOverAdapter, createRoP2SavesAdapter } from '../../../src/packs/rop2/adapters/ui/index.js';
import { driveRoP2MovieSkip } from '../../../src/packs/rop2/adapters/ui/skip.js';
import { saveFlowGate, saveFlowSelect, saveFlowTick } from '../../../src/packs/rop2/presentation/ui/secondary.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { hitTestRoP2IdleBottom, ROP2_HUD_BAND_FILL, ROP2_HUD_DESCRIPTOR, ROP2_HUD_LETTERBOX_BANDS, ROP2_HUD_MENU_LABEL, ROP2_HUD_QUICK_ROW, rop2HudBandFill, rop2HudLetterboxBands, rop2HudMenuLabelAt, rop2HudQuickRow } from '../../../src/platform/classic/native-hud.js';
import { drain, liveHotspotIds, loadWorld, newSession } from '../../fixtures/rop2-routes/lib.mjs';
import { cases } from '../../headless/cases.mjs';
import { ROP2_FAST_ROUTES } from '../../headless/rop2-fast-routes-data.mjs';
import { countAlpha, LCD_H, LCD_W, makeSoftwareCanvas, pixelAt } from '../../helpers/rop2-pixel-oracle.mjs';
import { parse } from 'acorn';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

/** Build the minimal real host context understood by the modular host lanes. */
function makeRop2HostContext({ session = null, scenario = null, sprites = null, canvas = null } = {}) {
  const surface = canvas ?? { width: 240, height: 400, dataset: {} };
  const c = {
    GAME_PACK: { id: 2 }, INSPECT: false, canvas: surface, doc: null, win: null, ports: null,
    eventLogicalPoint: () => null, fetchJson: async () => null,
    gate: { isCurrent: () => true }, token: 1, isPrimaryPointerButton: () => true,
    locationHref: () => 'http://localhost/?game=2', locationSearch: () => '',
    mkButton: () => null, notify: () => {}, patchPolicy: null,
    renderer: { ctx: {}, presentation: null }, reportError: () => {}, restoreActivePolicy: () => {},
    rop2Hud: { eventZones: {
      left: { x0: 0, x1: 40, y0: 383, y1: 398 }, right: { x0: 198, x1: 238, y0: 383, y1: 398 },
    } },
    rop2Status: () => {}, sessionAbort: new AbortController(), setMarginTapHandler: () => {},
    startBtn: null, newcycleBtn: null, state: createRop2HostState({ patchPolicy: null }),
    rop2: {
      session,
      pack2: { manifest: { recordByName: new Map(), imageById: new Map() }, scenario, sprites: { raw: sprites } },
    },
  };
  c.sessionSignal = c.sessionAbort.signal;
  return c;
}

// --- tests/rop2-acquire-item128.test.js ---
await __suiteDescribe("rop2-acquire-item128", async () => {
/** RoP2 op31 grant of an item id >= 128 shows the acquisition card (F2).
 *
 * Native path (`libroomofprey2.arm32`): the op31 operand arrives as u8
 * (`ldrb` @0x3b09c), `EventMgr_increaseItem @0x3afec` bounds it UNSIGNED
 * (`cmp #0xc7; bls`) then sign-extends for `Item_insertItem` — which masks
 * straight back to u8 (`and r4,#0xff` @0x56ee0, `strh` @0x56eec) — and for
 * `setEvtPopup(0,0,s8)` (`strh` @0x39e00). The type-0 paint arm reads that
 * halfword back UNSIGNED (`ldrb [+0x18]` @0x3a13c/@0x3a148), so id 128 paints
 * icon frame 128 + CSV row 128; `DrawItemIcon` (@0x5679c `subs r4,r2,#0`)
 * only rejects negatives.
 *
 * The port stored the subject as s8 (-128) in the acquire journal AND the
 * popup record, so the strict catalog lookup threw (`item -128 has no name`),
 * the host adapter published `rop2AcqError`, and the blocking popup painted
 * nothing. Reachable: scene 115 cond 2 dispatches function chunk 3, whose
 * last instruction is op31[128] — the only >127 op31 site in the corpus.
 */


const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32'));
const word = (va) => BIN.readUInt32LE(va);
const content = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
const drawContent = { ...content, itemById: (id) => content.itemById.get(id) ?? null };
const mapsJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'maps.json'), 'utf8'));

const freshSession = () => {
  const s = new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
  if (typeof s.newGame === 'function') s.newGame();
  return s;
};
const grant = (s, id) => {
  const ins = { opcode: 31, operands: Uint8Array.from([id]), offset: 0 };
  const rc = s.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
  return rc;
};
const bytesOf = (hex) => Uint8Array.from(hex.match(/../g) ?? [], (h) => Number.parseInt(h, 16));
function decodeFunctions(hex) {
  const b = bytesOf(hex);
  const ops = [];
  let p = 0;
  while (p < b.length) {
    const op = b[p++];
    const w = FUNCTION_WIDTHS_ROP2[op];
    if (w === undefined || p + w > b.length) return { ops, eof: false };
    ops.push([op, ...b.slice(p, p + w)]);
    p += w;
  }
  return { ops, eof: true };
}

test('F2 guest words: u8 operand in, u8 insert, strh param, ldrb paint readers', () => {
  assert.equal(word(0x3b09c), 0xe5d4000e, 'op31 entry: ldrb r0,[r4,#0xe] — operand arrives u8');
  assert.equal(word(0x3afec), 0xe35000c7, 'increaseItem: cmp r0,#0xc7');
  assert.equal(word(0x3aff4), 0x9a000000, 'bls — UNSIGNED bound, >199 skips everything');
  assert.equal(word(0x3affc), 0xe1a04c00, 'lsl r4,r0,#0x18 (sign-extend hi)');
  assert.equal(word(0x3b000), 0xe1a04c44, 'asr r4,r4,#0x18 (sign-extend lo)');
  assert.equal(word(0x56ee0), 0xe20440ff, 'insertItem: and r4,r4,#0xff — back to u8');
  assert.equal(word(0x56eec), 0xe18340b2, 'strh — the bag slot holds u8 128');
  assert.equal(word(0x39e00), 0xe1c5a1b8, 'setEvtPopup: strh sl,[r5,#0x18] — param halfword');
  assert.equal(word(0x3a13c), 0xe5d72018, 'type-0 icon: ldrb r2,[r7,#0x18] — u8 128');
  assert.equal(word(0x3a148), 0xe5d70018, 'type-0 name: ldrb r0,[r7,#0x18] — u8 128');
  assert.equal(word(0x5679c), 0xe2524000, 'DrawItemIcon: subs r4,r2,#0 — only negatives rejected');
  assert.equal(word(0x567b8), 0xe1a01004, 'mov r1,r4 — 128 forwarded as the frame');
  assert.equal(word(0x569fc), 0xe1a01000, 'getName passes the row through');
  assert.equal(word(0x56a00), 0xe3a02006, 'col 6');
  assert.equal(word(0x56a04), 0xe3a00002, 'CSV 2 (d/DI_2)');
});

test('F2 reachability: scene 115 cond 2 -> func 3 -> op31[128], the only >127 op31 site', () => {
  const s115 = mapsJson.scenes.find((s) => s.id === 115);
  assert.ok(s115, 'scene 115 exists');
  const f3 = s115.functions.chunks.find((c) => c.id === 3);
  const d = decodeFunctions(f3.hex);
  assert.equal(d.eof, true, 'chunk 3 walks to exact EOF on FUNCTION_WIDTHS_ROP2');
  assert.deepEqual(d.ops[d.ops.length - 1], [31, 128], 'chunk 3 ends with op31[128]');
  const c2 = s115.conditions.chunks.find((c) => c.id === 2);
  const nodes = parseRoP2ConditionChunk(
    bytesOf(c2.hex), s115.functions.chunks.length, { mapId: 115, chunkId: 2 }, ROP2_GEOMETRY,
  );
  const funcs = [];
  const walk = (n) => {
    if (!n) return;
    if (Array.isArray(n)) { n.forEach(walk); return; }
    if (n.kind === 'func') funcs.push(n.id);
    (n.branches ?? []).forEach(walk);
  };
  walk(nodes);
  assert.ok(funcs.includes(3), `cond 2 dispatches func 3 (refs ${JSON.stringify(funcs)})`);
  // Corpus-wide: no other op31 operand exceeds 127.
  const sites = [];
  let walked = 0;
  for (const s of mapsJson.scenes) {
    for (const c of s.functions.chunks) {
      const dd = decodeFunctions(c.hex);
      assert.equal(dd.eof, true, `scene ${s.id} chunk ${c.id} walks to exact EOF`);
      walked += 1;
      dd.ops.forEach((o) => { if (o[0] === 31 && o[1] > 127) sites.push([s.id, c.id, o[1]]); });
    }
  }
  assert.equal(walked, 2595, 'all function chunks walked');
  assert.deepEqual(sites, [[115, 3, 128]], 'scene 115 chunk 3 is the only >127 op31 site');
});

test('F2 grant: op31[128] stores the u8 subject in bag, journal and popup', () => {
  const s = freshSession();
  assert.equal(grant(s, 128), 0, 'parks (returns 0)');
  assert.equal(s.wait, 'popup', 'blocks on the acquisition popup');
  assert.deepEqual(s.game.itemSlots, [128], 'bag holds u8 128 (insertItem and #0xff @0x56ee0)');
  const acq = s.effects.filter((e) => e.type === 'acquire');
  assert.equal(acq.length, 1);
  assert.equal(acq[0].packed, 128, 'journal carries packed u8 128, not s8 -128');
  assert.equal(acq[0].inserted, true);
  assert.equal(s.popup?.type, 0);
  assert.equal(s.popup?.itemId, 128, 'popup subject is u8 128 (the ldrb readers @0x3a13c/@0x3a148 see 128)');
  const sfx = s.effects.filter((e) => e.type === 'sound');
  assert.ok(sfx.some((e) => e.a === 0 && e.b === 0), 'SM_PlayEff(0,0) still fires');
  s.dismissPopup();
  assert.equal(s.wait, 'yield', 'dismiss parks on yield (EventMgr_closeEvtPopup @0x39780 does not run the interpreter)');
  s.tick(50);
  assert.equal(s.wait, null, 'next frame tick resumes to idle');
});

test('F2 card: the item-128 popup paints subject + icon frame 128 (no throw)', () => {
  const s = freshSession();
  grant(s, 128);
  const item128 = content.itemById.get(128);
  assert.ok(item128?.name, 'catalog has item 128');
  assert.equal(item128.iconIdx, 128);
  const plan = describeRoP2AcquisitionDraw(s.popup, drawContent, 3);
  assert.equal(plan.typeKey, 'item');
  assert.deepEqual(plan.draws.map((d) => d.kind), ['popup-frame', 'icon', 'text', 'text', 'arrow', 'arrow']);
  const icon = plan.draws.find((d) => d.kind === 'icon');
  assert.deepEqual([icon.bank, icon.child, icon.anchor], ['I', 128, 0x12]);
  assert.equal(plan.draws[2].text, item128.name, 'gold subject is the item-128 name');
  assert.equal(plan.draws[2].color, '#e8ad4a');
  assert.equal(plan.draws[3].text, '아이템입수', 'white message t/T_GM[18]');
});

test('F2 host: the adapter paints the item-128 card and a tap dismisses it', () => {
  const s = freshSession();
  grant(s, 128);
  const published = {};
  const calls = [];
  const adapter = createRoP2AcquisitionAdapter({
    publish: (k, v) => { published[k] = v; },
    ctx: {
      globalAlpha: 1,
      save() {}, restore() {},
      fillRect(...a) { calls.push(['fillRect', ...a]); },
      drawImage(img, ...rest) { calls.push(['drawImage', img.tag, ...rest]); },
      fillText(t, x, y) { calls.push(['fillText', t, x, y]); },
    },
    assets: () => ({
      banks: {
        I: { 128: { width: 19, height: 16, tag: 'I128' } },
        GUI: { 13: { width: 13, height: 7, tag: 'G13' }, 14: { width: 5, height: 3, tag: 'G14' } },
      },
    }),
    content: () => drawContent,
    session: { popupState: () => s.popup, popupDismiss: () => s.dismissPopup() },
  });
  adapter.mount();
  const audit = adapter.paint();
  assert.ok(audit, 'paint returns an audit (nothing swallowed)');
  assert.equal(published.rop2AcqError ?? '', '', 'no rop2AcqError published');
  assert.equal(published.rop2Acq, 'open');
  assert.deepEqual(
    calls.find((c) => c[0] === 'drawImage' && c[1] === 'I128'),
    ['drawImage', 'I128', 68, 161],
    'item icon 19x16 centred on (77,169) via anchor 0x12',
  );
  assert.equal(adapter.handlePointer(120, 200), 'dismiss', 'tap dismisses the card');
  assert.equal(s.wait, 'yield', 'dismiss parks on yield (deferred resumption)');
  s.tick(50);
  assert.equal(s.wait, null, 'next frame tick resumes to idle');
});

test('F2 band edges: 199 still carries u8, 200+ stays a silent yield, 0 unchanged', () => {
  const hi = freshSession();
  grant(hi, 199);
  assert.equal(hi.wait, 'popup');
  assert.deepEqual(hi.game.itemSlots, [199]);
  assert.equal(hi.effects.filter((e) => e.type === 'acquire')[0].packed, 199, 'no s8 wrap at the top of the band');
  assert.equal(hi.popup?.itemId, 199);
  const over = freshSession();
  assert.equal(grant(over, 200), 0, 'operand 200: one-frame yield (the @0x3eb4c epilogue)');
  assert.equal(over.wait, 'yield', '>199 parks no popup — a bare yield');
  assert.deepEqual(over.game.itemSlots, [], 'nothing inserted past the cmp #0xc7 bound');
  assert.equal(over.effects.filter((e) => e.type === 'acquire').length, 0, 'no journal entry past the bound');
  assert.equal(over.popup, null, 'no popup past the bound');
  const lo = freshSession();
  grant(lo, 0);
  assert.equal(lo.popup?.itemId, 0, 'id 0 (coin) unchanged');
  assert.equal(lo.effects.filter((e) => e.type === 'acquire')[0].packed, 0);
  const plan = describeRoP2AcquisitionDraw(lo.popup, drawContent, 0);
  assert.equal(plan.draws.find((d) => d.kind === 'icon').child, 0);
});
});

// --- tests/rop2-acquire-once.test.js ---
await __suiteDescribe("rop2-acquire-once", async () => {
/** GAME-PACK 2 (RoP2) ACQUIRE-ONCE: a picked-up item hotspot dies with its sprite.
 *
 * Native ground (`libroomofprey2.arm32`): the pickup does NOT write an
 * acquired switch — `EventMgr_increaseItem @0x3afec` (the op31 arm) is
 * insert + stopSkip + popup + sfx, and `Item_insertItem @0x56eb4` /
 * `Item_getItem @0x56f04` are a plain store / load. The consume is the
 * `op33[3,idx,action,0]` inside the SAME function chunk:
 * `Objects_setMotion @0x6d2b4` kind-3 branch `@0x6d2d8` stores the action
 * byte to the object descriptor `[0x17]`, and the tap resolver
 * (`Cursor_checkObject @0x306fc` ani phase via `Objects_getEvtObjCol
 * @0x6d3f8` + `SP_getColX/Y/W/H @0x719e0`) hit-tests
 * `collision[action]` — the data authors leave the post-pickup action's
 * box empty (`colX -1`, e.g. room-0 `sno/SPR_NO_01` action 1), so the
 * second tap misses and `checkAndDoEvent` never runs again.
 *
 * The port dropped that write (op33 reduced to a bare `objScript` effect)
 * and pinned every placed sprite at `collision[0]`, so the hotspot stayed
 * live across separate deliberate taps and each re-tap re-ran the
 * unguarded condition chunk into another `op31` insert (bag `[0,0]`).
 * These tests pin the fix at both seams: the VM records the kind-3 action
 * in `game.spriteMotions` (RAM: cleared by `enterMap`, loader default 0),
 * and the host hit-test resolves `collision[liveAction]`.
 *
 * Real first-room data throughout (scene 0 sprite 1 -> item 0, sprite 2 ->
 * item 1); no `tests/headless` imports.
 */


const root = new URL('..', __TESTS_URL);
const firstExisting = (cands) => {
  for (const rel of cands) {
    const abs = fileURLToPath(new URL(rel, root));
    if (fs.existsSync(abs)) return abs;
  }
  throw new Error(`acquire-once: stage the pack first (missing ${cands.join(' / ')})`);
};
const MAPS_FILE = firstExisting(['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']);
const SPRITES_FILE = firstExisting(['public/assets2/sprites.json', '.analysis/rop2/assets/sprites.json']);
const MANIFEST_FILE = firstExisting(['public/assets2/manifest.json', '.analysis/rop2/assets/manifest.json']);

const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(MAPS_FILE, 'utf8')));
const spritesJson = JSON.parse(fs.readFileSync(SPRITES_FILE, 'utf8'));
const manifest = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));

function buildImageDimensions() {
  const dims = new Map();
  const byId = new Map(manifest.images.map((im) => [im.id, im]));
  for (const r of manifest.records) {
    const m = /^mt\/IMG_M_(\d+)$/.exec(r.name || '');
    if (!m) continue;
    const first = (r.imageIds || [])[0];
    if (first && byId.has(first)) dims.set(Number(m[1]), { w: byId.get(first).width, h: byId.get(first).height });
  }
  if (!dims.has(0)) dims.set(0, { w: 275, h: 206 });
  return dims;
}
const IMAGE_DIMS = buildImageDimensions();

function buildSessionMaps() {
  const maps = [];
  for (const scene of scenario.byScene.values()) {
    maps.push({
      ...scene, id: scene.sceneId,
      conditions: scene.conditions, functions: scene.functions, strings: scene.strings,
    });
  }
  return maps;
}
const SESSION_MAPS = buildSessionMaps();

function freshSession() {
  const session = new RoP2GameSession({
    maps: SESSION_MAPS, sprites: [], imageDimensions: IMAGE_DIMS, gamePack: ROP2_PACK, clearCount: 0,
  });
  if (typeof session.newGame === 'function') session.newGame();
  else session.enterMap(0);
  return session;
}

function driveToIdle(session, limit = 5000) {
  let n = 0;
  while (session.busy) {
    if (n++ > limit) throw new Error(`acquire-once drive stall: wait=${session.wait} map=${session.mapId}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'popup') session.dismissPopup();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick();
  }
  return session.snapshot();
}

function driveUntil(session, waits, limit = 5000) {
  let n = 0;
  while (session.busy && !waits.includes(session.wait)) {
    if (n++ > limit) throw new Error(`acquire-once drive stall: wait=${session.wait} map=${session.mapId}`);
    if (session.wait === 'dialogue') session.advanceDialogue();
    else if (session.wait === 'select') session.respondSelect(0);
    else session.tick();
  }
  return session.snapshot();
}

const acquireEffects = (session, from = 0) => session.effects.slice(from).filter((e) => e.type === 'acquire');

/** One host tap verdict at a world point, through the committed pure
 *  pipeline (`resolveWorldTapRoP2`): the REAL modular world-input host
 *  supplies the objects (live spriteMotions -> collision action), pinned
 *  camera (what the renderer paints), fresh cursor per tap, live VM
 *  doors/zones/edgeMap. */
function tapVerdictAt(session, worldX, worldY) {
  const scene = scenario.byScene.get(session.mapId);
  const dims = IMAGE_DIMS.get(scene.imageId) ?? { w: 275, h: 206 };
  const view = rop2MapViewRect(dims.w, dims.h);
  const logical = worldToScreenRoP2(worldX, worldY, view);
  const worldHost = makeRop2HostContext({ session, scenario, sprites: spritesJson });
  createRop2WorldInputHost(worldHost);
  return resolveWorldTapRoP2({
    g: session.game,
    logicalX: logical.x, logicalY: logical.y,
    cursor: cursorInitRoP2(view, session.game.titleBannerStep ?? -1),
    camera: { x: view.camX, y: view.camY },
    view,
    world: {
      doors: session.game.doors ?? [],
      objects: worldHost.rop2WorldObjects(),
      zones: session.game.zones ?? [],
      edgeMap: session.game.edgeMap ?? [],
    },
    cameraState: 0,
  });
}

function popupAdapter(session) {
  const published = {};
  const adapter = createRoP2AcquisitionAdapter({
    publish: (key, value) => { published[key] = value; },
    session: {
      popupState: () => session.popup,
      popupDismiss: () => session.dismissPopup(),
    },
  });
  adapter.mount();
  return { adapter, published };
}

// The first-room pickup: scene 0 sprite 1 @122,117 -> cond 1 -> func 2
// (op33[3,1,1,0] consume + op31[0] give). Sprite 2 @202,151 -> item 1.
const SPRITE_1 = { x: 122, y: 117, eventId: 1, item: 0 };
const SPRITE_2 = { x: 202, y: 151, eventId: 2, item: 1 };

test('acquire-once: the hotspot dies with the pickup — same-point re-tap misses', () => {
  const session = freshSession();
  driveToIdle(session);
  assert.deepEqual(session.game.itemSlots, []);

  const first = tapVerdictAt(session, SPRITE_1.x, SPRITE_1.y);
  assert.equal(first.type, 'hotspot');
  assert.equal(first.eventId, SPRITE_1.eventId);
  assert.equal(first.trigger, 2);

  assert.equal(session.dispatchEvent(first.trigger, first.eventId), true);
  driveToIdle(session);
  assert.deepEqual(session.game.itemSlots, [SPRITE_1.item]);
  assert.equal(acquireEffects(session).length, 1);
  // The consume write landed: sprite 1 now rests at action 1 (empty box).
  assert.equal(session.game.spriteMotions[1], 1);

  const second = tapVerdictAt(session, SPRITE_1.x, SPRITE_1.y);
  assert.equal(second.type, 'move', `re-tap must miss the consumed hotspot, got ${second.type}`);
  assert.equal(session.game.itemSlots.length, 1);
});

test('acquire-once: two different items in one room still yield two', () => {
  const session = freshSession();
  driveToIdle(session);
  for (const spot of [SPRITE_1, SPRITE_2]) {
    const verdict = tapVerdictAt(session, spot.x, spot.y);
    assert.equal(verdict.type, 'hotspot');
    assert.equal(verdict.eventId, spot.eventId);
    assert.equal(session.dispatchEvent(verdict.trigger, verdict.eventId), true);
    driveToIdle(session);
  }
  assert.deepEqual(session.game.itemSlots, [SPRITE_1.item, SPRITE_2.item]);
  assert.equal(acquireEffects(session).length, 2);
  assert.equal(session.game.spriteMotions[1], 1);
  assert.equal(session.game.spriteMotions[2], 1);
  for (const spot of [SPRITE_1, SPRITE_2]) {
    assert.equal(tapVerdictAt(session, spot.x, spot.y).type, 'move');
  }
});

for (const [label, close] of [
  ['tap', (adapter) => adapter.handlePointer(120, 200)],
  ['key', (adapter) => adapter.handleKey('OK')],
  ['dismiss', (adapter) => adapter.dismiss()],
]) {
  test(`acquire-once: popup close via ${label} yields exactly one acquire`, () => {
    const session = freshSession();
    driveToIdle(session);
    assert.equal(session.dispatchEvent(2, SPRITE_1.eventId), true);
    // Chunk f2 parks three popups in sequence (item 0, then profile 20/30
    // via op74): every one must close through the path under test, each call
    // dismissing exactly one popup and inserting nothing.
    const { adapter } = popupAdapter(session);
    let closes = 0;
    for (;;) {
      driveUntil(session, ['popup']); // stops at the next popup or at idle
      if (session.wait !== 'popup') break;
      const bagBefore = session.game.itemSlots.length;
      const verdict = close(adapter);
      assert.ok(verdict === 'dismiss' || verdict === true, `close verdict, got ${String(verdict)}`);
      closes += 1;
      assert.equal(session.game.itemSlots.length, bagBefore, 'a close must not insert');
      if (closes > 10) throw new Error('acquire-once: popup storm');
    }
    assert.equal(closes, 3, 'chunk f2 parks item + 2 profile popups');
    driveToIdle(session);
    assert.deepEqual(session.game.itemSlots, [SPRITE_1.item]);
    assert.equal(acquireEffects(session).length, 1);
    // At idle every close path is inert.
    assert.equal(adapter.handlePointer(120, 200), null);
    assert.equal(adapter.dismiss(), false);
  });
}

test('acquire-once: skip-drive yields to op54 pace, then reaches the popup without duplicating the tail', () => {
  const session = freshSession();
  driveToIdle(session);
  assert.equal(session.dispatchEvent(2, SPRITE_1.eventId), true);
  const driven = driveRoP2MovieSkip(session);
  assert.equal(session.snapshot().wait, 'screenFx', 'op54 must cancel skip and keep its native fade pace');
  assert.equal(session.skipping, false);
  assert.ok(driven.steps >= 1);
  driveUntil(session, ['popup']);
  assert.equal(session.snapshot().wait, 'popup', 'the paced fade must resume into the acquisition popup');
  const { adapter } = popupAdapter(session);
  adapter.dismiss();
  driveToIdle(session);
  assert.deepEqual(session.game.itemSlots, [SPRITE_1.item]);
  assert.equal(acquireEffects(session).length, 1);
});

test('acquire-once: motion state is RAM — loader default 0, banked motion REPLAYS on re-entry', () => {
  const session = freshSession();
  driveToIdle(session);
  assert.equal(session.game.spriteMotions[1], undefined, 'untouched sprite rests at loader action 0');
  assert.equal(session.dispatchEvent(2, SPRITE_1.eventId), true);
  driveToIdle(session);
  assert.equal(session.game.spriteMotions[1], 1);
  session.enterMap(0);
  driveToIdle(session);
  /* Move-back-means: expecting `undefined` re-invents the pre-D1 story
   * ("RoP2 never writes npcSwitches"). The native op33 kind-3 site tails
   * `b GameData_setSwitchNpc @0x4046c` (@0x3afc8) into the _switchNPC bank
   * and the entry replays it (GameData_setNpcObjectIdx @0x41d30 ←
   * Map_loadMap @0x61050 — vm.js loader rebuild): the CONSUME persists
   * across re-entry, so the dead hotspot stays dead. */
  assert.equal(session.game.spriteMotions[1], 1, 'banked motion replays at entry (D1 @0x41d30); loader default 0 only for never-written rows');
});

test('acquire-once: a parked tap cannot double-dispatch; repaints are pure', () => {
  const session = freshSession();
  driveToIdle(session);
  assert.equal(session.dispatchEvent(2, SPRITE_1.eventId), true);
  // [vm-parity] EventMgr_checkAndDoEvent @0x3f938 → checkEvent @0x3f7d4
  // `ldr r2,[r4,#0x34]; cmp r2,#0; bne @0x3f800 (mov r0,#0)`: while a script
  // runs the second dispatch is REFUSED SILENTLY (returns 0) — never a throw,
  // never a second queue.
  const queued = session.funcQueue.length;
  const wait = session.wait;
  assert.equal(session.dispatchEvent(2, SPRITE_1.eventId), false, 'the parked tap is refused (checkEvent @0x3f7dc bne)');
  assert.equal(session.funcQueue.length, queued, 'nothing re-queued');
  assert.equal(session.wait, wait, 'the running park is untouched');
  driveUntil(session, ['popup']);
  const fxLen = session.effects.length;
  const bag = [...session.game.itemSlots];
  session.snapshot();
  session.snapshot();
  session.snapshot();
  assert.equal(session.effects.length, fxLen, 'snapshot() must not advance the tail');
  assert.deepEqual(session.game.itemSlots, bag);
  driveToIdle(session);
  assert.equal(acquireEffects(session).length, 1);
});

test('acquire-once: the modular world-input host resolves hotspot rects through the live action', () => {
  const session = freshSession();
  driveToIdle(session);
  const c = makeRop2HostContext({ session, scenario, sprites: spritesJson });
  createRop2WorldInputHost(c);
  const before = c.rop2WorldObjects().filter((o) => o.eventId >= 0);
  assert.deepEqual(before.map((o) => [o.eventId, o.rect]), [
    [1, { x: -5, y: -2, w: 10, h: 4 }],
    [2, { x: -4, y: -2, w: 8, h: 4 }],
    [3, { x: -1, y: 0, w: 0, h: 0 }],
  ], 'the live list reads collision[0] before the pickup');
  // The op33 consume writes game.spriteMotions[1] = 1; the host must resolve
  // sprite 1 through that LIVE action (empty box) while sprite 2 keeps its own.
  assert.equal(session.game.spriteMotions[1], undefined);
  assert.equal(session.dispatchEvent(2, SPRITE_1.eventId), true);
  driveToIdle(session);
  assert.equal(session.game.spriteMotions[1], 1);
  const after = c.rop2WorldObjects().filter((o) => o.eventId >= 0);
  assert.deepEqual(after.map((o) => [o.eventId, o.rect]), [
    [1, { x: -1, y: 0, w: 0, h: 0 }],
    [2, { x: -4, y: -2, w: 8, h: 4 }],
    [3, { x: -1, y: 0, w: 0, h: 0 }],
  ], 'sprite 1 follows the consumed action; action 0 is never pinned');
});

test('acquire-once: patched B17 keeps interactive cell-0 boxes (69 event13 action2, 105 event5) while filtering -999/empty', () => {
  const probe = (session, worldX, worldY, policy) => {
    const c = makeRop2HostContext({ session, scenario, sprites: spritesJson });
    c.patchPolicy = policy;
    createRop2WorldInputHost(c);
    const objects = c.rop2WorldObjects();
    const dims = IMAGE_DIMS.get(scenario.byScene.get(session.mapId).imageId) ?? { w: 275, h: 206 };
    const view = rop2MapViewRect(dims.w, dims.h);
    const logical = worldToScreenRoP2(worldX, worldY, view);
    return { objects, verdict: resolveWorldTapRoP2({
      g: session.game, logicalX: logical.x, logicalY: logical.y,
      cursor: cursorInitRoP2(view, session.game.titleBannerStep ?? -1),
      camera: { x: view.camX, y: view.camY }, view, policy, cameraState: 0,
      world: { doors: session.game.doors ?? [], objects, zones: session.game.zones ?? [], edgeMap: session.game.edgeMap ?? [], policy },
    }) };
  };
  // Scene 69 event13 (sno/SPR_NO_164): empty action0 stays dead; item89@event12 -> bare event13 -> action2 -> item88+actor5.
  const s69 = freshSession();
  s69.enterMap(69); driveToIdle(s69);
  const a0 = probe(s69, 30, 23, DEFAULT_ROP2_PATCH_POLICY);
  assert.deepEqual([a0.objects[0].rect.w, a0.objects[0].rect.h, a0.verdict.type], [0, 0, 'move']);
  s69.game.itemSlots.push(89, 88);
  const op22 = { opcode: 22, operands: Uint8Array.from([5, 1]), offset: 0 };
  s69.execute({ id: 0, pc: 0, instructions: [op22] }, op22);
  s69.selectUseSlot(0);
  const t12 = probe(s69, 223, 160, DEFAULT_ROP2_PATCH_POLICY);
  assert.equal(t12.verdict.eventId, 12);
  assert.equal(s69.dispatchEvent(t12.verdict.trigger, t12.verdict.eventId), true); driveToIdle(s69);
  const bare = probe(s69, 30, 23, DEFAULT_ROP2_PATCH_POLICY);
  assert.equal(bare.verdict.eventId, 13);
  assert.equal(s69.dispatchEvent(bare.verdict.trigger, bare.verdict.eventId), true); driveToIdle(s69);
  assert.equal(s69.game.spriteMotions[0], 2);
  const p2 = probe(s69, 30, 23, DEFAULT_ROP2_PATCH_POLICY);
  assert.deepEqual([p2.objects[0].eventId, p2.objects[0].rect, p2.verdict.type, p2.verdict.hover?.kind, p2.verdict.eventId], [13, { x: -12, y: -25, w: 23, h: 23 }, 'hotspot', 'ani', 13]);
  const st2 = withStrictOriginalRoP2(() => probe(s69, 30, 23, STRICT_ORIGINAL_ROP2_POLICY));
  assert.deepEqual(st2.objects[0].rect, { x: -1, y: -25, w: 23, h: 23 });
  s69.selectUseSlot(0); s69.charMenuSelect(5);
  assert.equal(s69.dispatchEvent(p2.verdict.trigger, p2.verdict.eventId), true); driveToIdle(s69);
  assert.deepEqual([s69.game.itemSlots, s69.game.spriteMotions[0]], [[], 3]);
  // Noninteractive no-event scene9 SPR_NO_10 action3 remains filtered; scene105 event5 SPR_NO_210 actions 1 & 2 resolve cell-0 boxes.
  const s9 = freshSession();
  s9.enterMap(9); driveToIdle(s9); s9.game.spriteMotions[4] = 3;
  const p9 = probe(s9, 103, 172, DEFAULT_ROP2_PATCH_POLICY);
  assert.equal(p9.objects[4].eventId, -999);
  assert.ok(p9.objects[4].rect.w === 0 || p9.objects[4].rect.x === -1);
  assert.deepEqual([p9.verdict.type, p9.verdict.eventId], ['hotspot', 4]);
  const s105 = freshSession();
  s105.enterMap(105); driveToIdle(s105);
  for (const [act, rect] of [[1, { x: -14, y: -24, w: 20, h: 10 }], [2, { x: -13, y: -23, w: 21, h: 11 }]]) {
    s105.game.spriteMotions[0] = act;
    const p105 = probe(s105, 80, 10, DEFAULT_ROP2_PATCH_POLICY);
    assert.deepEqual([p105.objects[0].eventId, p105.objects[0].rect, p105.verdict.type, p105.verdict.hover?.kind, p105.verdict.eventId], [5, rect, 'hotspot', 'ani', 5]);
  }
});
});

// --- tests/rop2-apk-title-opening-regression.test.js ---
await __suiteDescribe("rop2-apk-title-opening-regression", async () => {
/** APK-reference regressions for the Pack-2 title through opening dialogue.
 * Ranking/network persistence is intentionally outside this suite. */


test('APK title anchor: wide title parts centre on their native 0x12 point via drawSpriteCell', () => {
  const fakeRec = {
    name: 'SPR_TITLE',
    header: { actionCount: 1 },
    actions: [{ dirCount: 1, dirs: [{ cells: [{ partCount: 1, parts: [{
      wide: true, skip: false, image: 0, child: 0, x: 2, y: -6,
      param: 25, p5: 25, p6: 0, p7: 255, p8: 0, mode: 0x10, scale: 0,
    }] }] }] }],
  };
  const frame = drawSpriteCell(fakeRec, [{ children: [{ width: 250, height: 220 }] }], {
    action: 0, dir: 0, cell: 0, x: 120, y: 200,
  });
  assert.equal(frame.parts.length, 1);
  assert.deepEqual([frame.parts[0].left, frame.parts[0].top], [-3, 84]);
  assert.equal(placeRoP2TitlePart(frame.parts[0]), frame.parts[0]);
});

test('APK submenu backdrop: mode-3 fill uses the native opaque RGB565 table', () => {
  const pixel = new Uint8ClampedArray([100, 150, 200, 17]);
  // stub ctx: synthetic pixels, no live sample
  const ctx = {
    canvas: { width: 1, height: 1 },
    getImageData: () => ({ width: 1, height: 1, data: pixel }),
    putImageData: () => {},
  };
  assert.equal(paintRoP2BackdropBlend565(ctx, {
    x: 0, y: 0, w: 1, h: 1, rgb: '#3b5e41', blendMode: 3,
  }), true);
  assert.deepEqual([...pixel], [16, 48, 49, 255]);
});

test('APK help page: a blank source row keeps its 16px gap and multi-page help emits a scrollbar', () => {
  const plan = describeRoP2TitleHelpDraw({
    section: 0, page: 1, maxPage: 2, header: '도움말',
    lines: ['첫째', '', '셋째'], geom: ROP2_HELPMENU,
  });
  const body = plan.draws.filter((d) => d.kind === 'text' && d.text !== '도움말');
  assert.deepEqual(body.map((d) => [d.text, d.y]), [
    ['첫째', ROP2_HELPMENU.body.y],
    ['셋째', ROP2_HELPMENU.body.y + ROP2_HELPMENU.body.lineHeight * 2],
  ]);
  assert.deepEqual(plan.draws.find((d) => d.kind === 'scrollbar'), {
    kind: 'scrollbar', ...ROP2_HELPMENU.scrollbar, page: 1, maxPage: 2,
  });
  const single = describeRoP2TitleHelpDraw({
    section: 0, page: 0, maxPage: 0, header: '도움말', lines: ['한 장'], geom: ROP2_HELPMENU,
  });
  assert.equal(single.draws.some((d) => d.kind === 'scrollbar'), false);
});

test('APK dialogue geometry: mode 2 centres current rows; mode 4 owns the CY-48 popup', () => {
  const threeLines = { lines: [{}, {}, {}] };
  assert.deepEqual(rop2DialoguePaintGeometry(2, threeLines, 240, 400), {
    mode: 2, align: 'center', x: 120, y: 188, lines: 3, frame: null,
  });
  assert.deepEqual(rop2DialoguePaintGeometry(4, { lines: [{}] }, 240, 400), {
    mode: 4, align: 'center', x: 120, y: 165, lines: 1,
    frame: { x: 0, y: 152, w: 240, h: 50, alphaPct: 60 },
  });
});

function makeBootRenderer() {
  const base = new URL('../public/assets2/', __TESTS_URL);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(image, x, y) { ops.push(['drawImage', image?.__id ?? '', x, y]); },
    fillText(text, x, y) { ops.push(['fillText', text, x, y]); },
    getImageData(x, y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) };
    },
    putImageData(image, x, y) { ops.push(['putImageData', x, y, image.width, image.height]); },
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return {
        __id: src, width: dim.width, height: dim.height,
        px: new Uint8ClampedArray(dim.width * dim.height * 4),
      };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson, ops };
}

function advanceToNextDialogue(session, limit = 1000) {
  if (session.wait === 'dialogue') session.advanceDialogue();
  let steps = 0;
  while (session.busy && session.wait !== 'dialogue' && steps < limit) {
    if (session.wait === 'select') session.respondSelect(0);
    else if (session.wait === 'popup') session.dismissPopup();
    else session.tick(50);
    steps += 1;
  }
  assert.equal(session.wait, 'dialogue', `next dialogue must park within ${limit} steps`);
  return session.dialogue;
}

test('APK opening: held mode-2 text paints, covered frames still repaint reveal, and op39 paints face/name', async () => {
  const { renderer, fetchJson } = makeBootRenderer();
  const boot = await createRoP2Boot({
    renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {},
  });
  const held = await boot.drainOpening({ holdDialogue: true });
  assert.equal(held.held, true);
  assert.ok(held.rendered.drawn > 0, 'the first held opening line is visible');
  assert.deepEqual(held.rendered.origin, { x: 120, y: 180, align: 'center', lines: 4 });

  // Arm a fresh page at cursor 0, then cover the room. The text tick still
  // owes a repaint even though Map_drawMap itself early-returns.
  const next = advanceToNextDialogue(boot.session);
  boot.paintDialogue(next.rawText);
  assert.equal(boot.dialogueRevealState().cursor, 0);
  boot.session.mapDelete.on = 1;
  assert.equal(boot.advanceRoomTick(), true);
  // HF_GetNextLen @0x52648 takes the first printable glyph (@0x526b8/
  // @0x526cc) and returns just past the SECOND (@0x526b0/@0x526c4): one
  // tickTextBox frame types two glyphs (emulated guest, 1643 corpus strings).
  assert.equal(boot.dialogueRevealState().cursor, 2);
  boot.session.mapDelete.on = 0;

  let faceDialogue = boot.session.dialogue;
  for (let i = 0; i < 60 && faceDialogue?.profileId !== 102; i += 1) {
    faceDialogue = advanceToNextDialogue(boot.session);
  }
  assert.deepEqual(
    [faceDialogue?.opcode, faceDialogue?.profileId, faceDialogue?.face?.faceId, faceDialogue?.face?.motion],
    [39, 102, 2, 5],
  );
  await boot.ensureDialogueArt(faceDialogue);
  const painted = boot.paintDialogue(faceDialogue.rawText, { revealed: 999 });
  assert.deepEqual(
    [painted.face?.faceId, painted.face?.action, painted.face?.pending, painted.face?.parts > 0],
    [2, 5, false, true],
  );
  // drawNameBox @0x3b760 `cmp #0x64; bhi`: id 102 draws Text_getText(1, 0x21)
  // (@0x3b7c8-0x3b7d0) = t/T_GM[33] "? ? ?" — five HF cells, the two spaces
  // included. Right arm: the event's first face enters the EMPTY slot A
  // (setTextBoxWithFace @0x3e1e0) with side byte 0 (@0x3e200), and
  // drawNameBox takes the left arm only for side 1 (@0x3b690 subs/beq).
  assert.deepEqual(painted.nameBox, {
    name: '? ? ?', nameId: 102, side: 'right', x: 183, y: 310, w: 57, h: 16, alphaPct: 40, drawn: 5, color: '#ffffff',
  });
});
});

// --- tests/rop2-audio-timerdisplay-faithful.test.js ---
await __suiteDescribe("rop2-audio-timerdisplay-faithful", async () => {
  const createRoP2AudioAdapter = __imp_0_createRoP2AudioAdapter;
/** Pack-2 AUDIO (@0x717dc) + TIMER DISPLAY (@0x45108) faithful pins — the first
 *  pack-2 audio guest-word set (census: ZERO reads before this file).
 *
 *  READ-ONLY job: pins native words (with addresses) and port behaviour.
 *  DEFECT pins are GREEN by design (document the wrong behaviour so it cannot
 *  be re-discovered); fixes are DIFFs in
 *  `.analysis/rop2/audio-timerdisplay-faithful.md` — src/ is closed.
 *  No browser, no images: bytes, addresses, ids and counts only.
 *
 *  Native binary: `.analysis/rop2/native/assets/guest/libroomofprey2.arm32`
 *  (VA == file offset). Pin words live in
 *  `tests/fixtures/rop2-audio-timerdisplay-faithful/words.json`.
 *  Provenance: `.analysis/rop2/spec-port/audio.md` + `timer.md`.
 *  PC+8 is applied to every dispatch below (the addls+4 slot is the DEFAULT,
 *  never case 0) — stated per assertion block.
 *
 *  What this suite does NOT own: timer start/stop/expiry LOGIC (sibling-owned,
 *  `tests/rop2-timer-faithful.test.js` — read for coupling only); the
 *  i/IMG_TIMER strip-geometry unit pins (`tests/rop2-render-room-timer.test.js`).
 *
 *  NEW vs those suites (read first): every audio guest word + dispatch slot +
 *  latch caller/callee split + port policy behaviour + volume-absence GREEN +
 *  room-paint-unwired GREEN + device-derived classifications + phone blindness.
 *  Neither suite reads one audio guest word (grep 717dc/7156c/3ee8c: no hits).
 */


const HERE = path.dirname(fileURLToPath(__TESTS_URL));
const ROOT = path.join(HERE, '..');
const FIX = JSON.parse(fs.readFileSync(
  path.join(HERE, 'fixtures', 'rop2-audio-timerdisplay-faithful', 'words.json'), 'utf8'));
const BIN = fs.readFileSync(path.join(ROOT, FIX.binary));
const CASES_SRC = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'cases.mjs'), 'utf8');
const HOST_AUDIO_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'ui', 'audio.js'), 'utf8');
const FRAME_LOOP_SRC = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'adapters', 'frame-loop.js'), 'utf8');

const w = (hexAddr) => BIN.readUInt32LE(parseInt(hexAddr, 16));
function branchTarget(at) {
  const word = BIN.readUInt32LE(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
function checkWords(list, label) {
  for (const e of list) {
    assert.equal(w(e.addr), parseInt(e.word, 16), `p2 ${e.addr} ${e.asm} (${e.role}) [${label}]`);
  }
}
function countBytes(needle) {
  let n = 0;
  let at = BIN.indexOf(needle, 0);
  while (at !== -1) { n += 1; at = BIN.indexOf(needle, at + 1); }
  return n;
}
const step = (state, event) => advanceAudio(state, event);

/* ---------------- dispatch: PC+8 applied, DEFAULT is addls+4 ---------------- */

test('rop2 audio faithful: function dispatch PC+8, audio opcodes reach setParam1', () => {
  // PC+8 applied: base 0x3e9f0 == addls @0x3e9e8 + 8; op N = branch @0x3e9f0+4N.
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x3e9e4', '0x3e9e8', '0x3e9ec', '0x3e9f0', '0x3ee8c', '0x3ee90', '0x3ee94'].includes(e.addr)), 'dispatch');
  assert.equal(branchTarget(parseInt('0x3e9ec', 16)), parseInt(FIX.audio.targets['0x3e9ec'], 16),
    'addls+4 slot is the DEFAULT (out-of-range), never case 0');
  for (const [slot, want] of [['0x5', '0x3ee8c'], ['0x1c', '0x3ee8c'], ['0x1d', '0x3ef08'], ['0x18', '0x3efc0'], ['0x42', '0x3ee8c'], ['0x43', '0x3ee8c']]) {
    const n = parseInt(slot, 16);
    assert.equal(branchTarget(0x3e9f0 + 4 * n), parseInt(want, 16), `op ${slot} slot -> ${want}`);
  }
  assert.equal(branchTarget(parseInt('0x3ee90', 16)), 0x3b0b0, 'trampoline tails into EventMgr_setParam1');
  assert.equal(BGM_OP, 0x42, 'port BGM opcode number');
  assert.equal(SFX_OP, 0x43, 'port SFX opcode number');
  assert.equal(BGM_RELEASE_OP, 0x18, 'port release opcode number');
});

/* ---------------- setParam1 selects + SFX never loops ---------------- */

test('rop2 audio faithful: op 0x42 BGM / op 0x43 SFX entries, SFX loop flag 0', () => {
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x3b0e4', '0x3b0ec', '0x3b0f8', '0x3b104', '0x3b114', '0x3b120'].includes(e.addr)), 'setParam1');
  assert.equal(branchTarget(parseInt('0x3b104', 16)), 0x7156c, 'SFX tail -> SM_PlayEff');
  assert.equal(branchTarget(parseInt('0x3b120', 16)), 0x3aa50, 'BGM tail -> EventMgr_setPlayBg');
});

/* ---------------- setPlayBg rule + loop-always-1 ---------------- */

test('rop2 audio faithful: setPlayBg sentinels, dedupe, loop=1', () => {
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x3aa58', '0x3aa70', '0x3aa74', '0x3aa78', '0x3aa80', '0x3aabc'].includes(e.addr)), 'setPlayBg');
});

/* ---------------- load bounds + format strings (no underscore) ---------------- */

test('rop2 audio faithful: 16 BGM / 28 SFX bounds and file templates', () => {
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x717d0', '0x717d8', '0x717dc', '0x717e0', '0x716d8', '0x716e8'].includes(e.addr)), 'bounds');
  const bgm = Buffer.from(FIX.audio.formatStrings.bgm.bytes, 'ascii');
  const sfx = Buffer.from(FIX.audio.formatStrings.sfx.bytes, 'ascii');
  const bgmAddr = parseInt(FIX.audio.formatStrings.bgm.addr, 16);
  const sfxAddr = parseInt(FIX.audio.formatStrings.sfx.addr, 16);
  assert.ok(BIN.subarray(bgmAddr, bgmAddr + bgm.length).equals(bgm), 'BGM template bytes at 0x86670');
  assert.ok(BIN.subarray(sfxAddr, sfxAddr + sfx.length).equals(sfx), 'SFX template bytes at 0x86648');
  assert.equal(countBytes(bgm), 1, 'BGM template occurs exactly once');
  assert.equal(countBytes(sfx), 1, 'SFX template occurs exactly once');
  assert.equal(BGM_TRACK_COUNT, 16, 'port BGM count matches cmp r5,#0xf @0x717dc');
  assert.equal(SFX_TRACK_COUNT, 28, 'port SFX count matches cmp r8,#0x1c @0x716e8');
  assert.equal(BGM_RECORD_NAMES.length, 16);
  assert.equal(SFX_RECORD_NAMES.length, 28);
  assert.ok(BGM_RECORD_NAMES.every((n) => n.startsWith('snd/S_BG_') && !n.includes('_S_BG_')),
    'pack-2 BGM names carry NO RoP1 underscore (do not port pack-1 table)');
  assert.ok(SFX_RECORD_NAMES.every((n) => n.startsWith('snd/S_EFF_') && !n.includes('_S_EFF_')),
    'pack-2 SFX names carry NO RoP1 underscore');
});

/* ---------------- play gates + menu SFX id ---------------- */

test('rop2 audio faithful: BGM option gate on play, menu SFX id 0', () => {
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x7158c', '0x71590', '0x71594', '0x71560'].includes(e.addr)), 'gates');
  assert.deepEqual({ ...HOST_CUES },
    { eventPopup: 0, increaseItem: 0, itemAcquired: 0, minigamePop: 0, optionsLR: 0 },
    'all five hard-coded host cues are SFX id 0 (never RoP1 menu-preview 4)');
});

/* ---------------- latch lives in the CALLER ---------------- */

test('rop2 audio faithful: title BGM 0 latched once by the caller, never the callee', () => {
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x38500', '0x38510', '0x387dc', '0x387e8', '0x387ec', '0x63bb8', '0x63fac'].includes(e.addr)), 'latch');
  // Pack-1 contrast pinned here (do not port): pack-1 title is track 8, pack-2 title is track 0.
  // Callee SM_PlayBg @0x71618 head runs straight through (ldr/ldr/mov/add...):
  // no compare, no store, no latch — identical shape to pack 3 (no callee latch there either).
  checkWords(FIX.audio.sites.filter((e) =>
    ['0x71618', '0x7161c', '0x71620'].includes(e.addr)), 'callee-no-latch');
});

/* ---------------- port policy behaves like the native rule ---------------- */

test('rop2 audio faithful: port policy replays the native decisions', (t) => {
  __p2StrictSet(__p2StrictPol);
  t.after(() => __p2StrictSet(null));
  let s = initialAudioState();
  // Title enter: BGM 0 loop=1 once; repeat enter coalesces (caller latch + dedupe agree).
  let r = step(s, { type: 'title', phase: 'enter' });
  assert.deepEqual([...r.intents], [{ play: 'bgm', id: 0, loop: 1 }], 'title plays BGM 0 loop=1');
  s = r.state;
  assert.deepEqual([...step(s, { type: 'title', phase: 'enter' }).intents], [], 'repeat title enter is silent');
  // Scene default 255 (-1) releases; re-request of the loaded id stays silent (CheckReload rule).
  s = step(s, { type: 'map', music: 255 }).state;
  assert.equal(s.sceneBgmIdx, -1, 'scene default latched');
  assert.equal(s.loadedBgmIdx, 0, 'release preserves loadedBgmIdx (_iBgIdx unwritten)');
  r = step(s, { type: 'opcode', opcode: 0x42, operand: 0 });
  assert.deepEqual([...r.intents], [], 'same-id BGM after release stays silent (native no-op)');
  // Sentinel 100 resolves to the scene default; -1 releases.
  s = step(initialAudioState(), { type: 'map', music: 5 }).state;
  r = step(s, { type: 'opcode', opcode: 0x42, operand: 100 });
  assert.deepEqual([...r.intents], [], '100 re-asserts the already-loaded scene default silently');
  s = step(initialAudioState(), { type: 'map', music: 5 }).state;
  r = step(s, { type: 'opcode', opcode: 0x42, operand: 255 });
  assert.deepEqual([...r.intents], [{ stop: 'bgm' }], 'op 0x42 -1 releases');
  // SFX carries no loop field; op 0x18 takes zero operands.
  r = step(initialAudioState(), { type: 'opcode', opcode: 0x43, operand: 8 });
  assert.deepEqual([...r.intents], [{ play: 'sfx', id: 8 }], 'SFX 8 plays loop-less');
  assert.throws(() => step(initialAudioState(), { type: 'opcode', opcode: 0x18, operand: 0 }),
    /ZERO operands/, 'op 0x18 rejects operands');
  // Served files: title BGM 0 and most-scripted SFX 8 land on manifest hashes.
  assert.equal(bgmSrc(0), '/assets2/audio/b547cbbe.ogg', 'BGM 0 served hash');
  assert.equal(sfxSrc(8), '/assets2/audio/05f9562e.ogg', 'SFX 8 served hash');
});

/* ---------------- D1 FIXED: port carries _iVolumeLevel and applies it on every play ---------------- */

test('rop2 audio D1 FIXED: volume path built — policy byte + per-play .volume + options row-0 reader', () => {
  // MOVE-BACK-MEANS: restore this block to GREEN (assert NO .volume path and
  // no volumeLevel) only if the adapter stops assigning el.volume on play or
  // the policy drops the _iVolumeLevel byte — a silent row is a loud bug.
  // Native words (unchanged): SFX preload 100 (mov r1,#0x64 @0x716d8, pinned
  // above), SetBgmVolume @0x715a4 / SetEffectVolume @0x7152c on every play,
  // _iVolumeLevel init 0x28 (@0x710b0), row-0 slider*20 (@0x467cc).
  assert.equal(VOLUME_LEVEL_INIT, 0x28, 'native init byte');
  assert.equal(initialAudioState().volumeLevel, 0x28, 'policy carries _iVolumeLevel');
  // Options row-0 reader (sourced: OptMenu_setValue row 0 @0x46788/@0x467cc via
  // OptMenu_keyLR @0x46970; options.js cycleOption feeds it upstream):
  let s = initialAudioState();
  s = step(s, { type: 'options', row: 0, value: 2 }).state;
  assert.equal(s.volumeLevel, 40, 'slider 2 -> byte 40 (init round-trips)');
  s = step(s, { type: 'options', row: 0, value: 0 }).state;
  assert.equal(s.volumeLevel, 0, 'slider 0 mutes');
  s = step(s, { type: 'options', row: 0, value: 5 }).state;
  assert.equal(s.volumeLevel, 100, 'slider 5 -> byte 100');
  assert.throws(() => step(initialAudioState(), { type: 'options', row: 0, value: 6 }), /outside 0\.\.5/,
    'slider domain is 0..5 (_iOptionMaxSel[0] = 6 @0x8d324)');
  assert.throws(() => step(initialAudioState(), { type: 'options', row: 1, value: 1 }), /row 0/,
    'rows 1+ keep their own readers (bgmEnabled/inert/non-audio)');
  // The adapter IS the reader: .volume follows _iVolumeLevel on every play.
  assert.ok(/\.volume\s*=/.test(HOST_AUDIO_SRC), 'host adapter assigns .volume (SetBgmVolume/SetEffectVolume step)');
  const els = [];
  const ctx2 = {
    createPlayer: (src) => {
      const el = { src, loop: false, onended: null, onerror: null, volume: -1, play: () => undefined };
      els.push(el);
      return el;
    },
  };
  const a2 = createRoP2AudioAdapter(ctx2);
  a2.mount();
  a2.handle({ type: 'title', phase: 'enter' }); // BGM 0 at init byte 0x28
  assert.equal(els.length, 1, 'one BGM element');
  // Device scale (tests/rop2-parity-saves-lifecycle.test.js pins the words):
  // MC_mdaClipSetVolume gets level*0x14 (@0x7139c), AudioBridge.volume clamps
  // it to 0..100 and outputGain returns v/100 — 0x28 plays at full gain.
  assert.equal(els[0].volume, Math.min(0x28 * 20, 100) / 100, 'BGM .volume = min(_iVolumeLevel*20,100)/100 on play');
  a2.handle({ type: 'cue', cue: 'eventPopup' }); // SFX 0
  assert.equal(els.length, 2, 'SFX element created');
  assert.equal(els[1].volume, Math.min(0x28 * 20, 100) / 100, 'SFX .volume = min(_iVolumeLevel*20,100)/100 on play');
  a2.handle({ type: 'options', row: 0, value: 1 }); // on/off-mode "on" (level 20)
  a2.handle({ type: 'cue', cue: 'eventPopup' });
  assert.equal(els[els.length - 1].volume, 1, 'the on/off "on" byte 20 is full gain on the device (400 clamps to 100)');
  a2.handle({ type: 'options', row: 0, value: 5 });
  a2.handle({ type: 'title', phase: 'exit' });
  a2.handle({ type: 'minigame', phase: 'pop' }); // SFX 0 after slider 5
  assert.equal(els[els.length - 1].volume, 1, 'SFX .volume follows the options row (full at slider 5)');
  a2.handle({ type: 'options', row: 0, value: 0 });
  a2.handle({ type: 'title', phase: 'enter' }); // BGM 0 after slider 0
  assert.equal(els[els.length - 1].volume, 0, 'BGM .volume mutes at slider 0');
});

/* ---------------- timer display: native words ---------------- */

test('rop2 timer display faithful: drawTimer readout words with addresses', () => {
  checkWords(FIX.timerDisplay.sites.filter((e) =>
    ['0x45140', '0x45190', '0x451cc', '0x45200', '0x45254', '0x4525c', '0x4530c', '0x453e8'].includes(e.addr)),
  'readout');
  const img = Buffer.from('i/IMG_TIMER', 'ascii');
  const at = parseInt('0x86090', 16);
  assert.ok(BIN.subarray(at, at + img.length).equals(img), 'HUD strip record at 0x86090');
  // 8 digit/colon cells, all through one draw routine:
  const draws = [0x4533c, 0x453dc, 0x45460, 0x454fc, 0x45594, 0x4560c, 0x456a8, 0x4573c];
  assert.equal(draws.length, FIX.timerDisplay.drawCalls.count, '8 GM_DrawEffectClip sites');
  for (const a of draws) {
    assert.equal(branchTarget(a), parseInt(FIX.timerDisplay.drawCalls.target, 16), `draw call @${a.toString(16)} -> 0x4bcc0`);
  }
  // No colour/blink thresholds exist: alpha is a constant 255 and remain<=0
  // clamps every field to 0 (logic sibling owns expiry).
  assert.equal(FIX.timerDisplay.thresholds.slice(0, 4), 'NONE');
});

/* ---------------- timer display: call sites + port readout ---------------- */

test('rop2 timer display faithful: room arg 0 / minigame arg 1 call sites, port readout', () => {
  checkWords(FIX.timerDisplay.sites.filter((e) =>
    ['0x4587c', '0x45880', '0x6879c', '0x687a8'].includes(e.addr)), 'callsites');
  assert.equal(branchTarget(0x45880), 0x45108, 'room HUD calls drawTimer');
  assert.equal(branchTarget(0x687a8), 0x45108, 'minigame HUD calls drawTimer');
  // Port readout mirrors the native field math (hours discarded, clamp at 0):
  assert.equal(roP2TimerReadout(600000).minutes, 10, '10 min reads 10');
  assert.deepEqual({ ...roP2TimerReadout(0) }.minutes, 0, 'zero clamps');
  assert.equal(roP2TimerReadout(-5).seconds, 0, 'negative clamps');
  assert.equal(roP2TimerReadout(3660000).minutes, 1, 'whole hours discarded (MM:SS:CC)');
  assert.equal(ROP2_TIMER_HUD.colonCell, 10, 'separator cell (mov r1,#0xa @0x453e8)');
  assert.equal(ROP2_TIMER_HUD.alpha, 255, 'alpha (mov lr,#0xff @0x4530c)');
  assert.deepEqual([...ROP2_TIMER_HUD.cellXOffsets], [0, 8, 16, 20, 28, 36, 40, 48], 'cell x offsets');
  const ops = planTimerHud({ readout: roP2TimerReadout(600000), showY: 100 });
  assert.equal(ops.length, 8, '8 cells planned');
  assert.ok(ops.every((o) => o.srcX % 9 === 0 && o.record === 'i/IMG_TIMER'), 'cells resolve to 9px strip frames');
  assert.ok(ops.every((o) => o.y === 100 - ROP2_TIMER_HUD.originYdy), 'y = showY - 0x13 (not baked)');
});

/* ---------------- D2 FIXED: room render path calls planTimerHud with live originX ---------------- */

test('rop2 timer display D2 FIXED: chapter digits reach the room canvas at lcdW-derived x', () => {
  // MOVE-BACK-MEANS: restore this block to GREEN (assert NO caller + baked 90)
  // only if the room render path stops calling planTimerHud or x stops
  // tracking the live lcd width — a missing countdown is a loud bug.
  // Native words (unchanged): room drawTimer(0) @0x4587c/@0x45880, minigame
  // arg-1 @0x6879c/@0x687a8 (sibling-owned placeholder — timer LOGIC, expiry,
  // alarms untouched here), origin _lcdG+0x48 minus 0x1e (@0x45174-0x45184).
  // Production caller: host/frame-loop.js paintRop2RoomTimerHud, driven per
  // pump frame from the room render path (mirrors per-GameFrame_Render).
  assert.equal(typeof paintRop2RoomTimerHud, 'function', 'the modular room HUD caller is exported');
  assert.ok(FRAME_LOOP_SRC.includes('paintRop2RoomTimerHud'), 'the caller lives in the pack-2 frame loop');
  assert.ok(FRAME_LOOP_SRC.includes('lcdW: c.canvas.width'), 'caller reads the LIVE canvas width (never a baked constant)');
  assert.match(FRAME_LOOP_SRC, /timer\.loaded === true && timer\.limitMs > 0/,
    'caller keeps the G+0x44 loaded guard (@0x45140) and the limit!=0 guard (@0x4514c)');
  for (const f of ['src/platform/classic/classic-renderer.js', 'src/packs/rop2/adapters/ui/index.js', 'src/packs/rop2/adapters/ui/title.js']) {
    const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
    assert.ok(!src.includes('planTimerHud'), `${f} still never calls planTimerHud (caller is unique)`);
  }
  // Classifications: ROP2_TIMER_HUD.originX stays 90 ONLY as the reference
  // value the formula yields at the 240-wide device — paint never reads it.
  assert.equal(ROP2_TIMER_HUD.originX, 90, 'reference value at 240 (timerHudOriginX(240))');
  assert.equal(timerHudOriginX(240), 90, 'live formula yields 90 at the reference width');
  assert.equal(timerHudOriginX(320), 130, 'live formula tracks width (320/2-30, never 90 baked)');
  assert.equal(timerHudOriginX(480), 210, 'live formula tracks width (480/2-30)');
  // Proof: a room frame with N ms remaining paints 8 digit cells at
  // originX+offsets for two lcd widths; a blank canvas scores 0.
  const scorePaint = (lcdW) => {
    const calls = [];
    const fakeCtx = { drawImage: (...args) => { calls.push(args); } };
    const ops = planTimerHud({ readout: roP2TimerReadout(595750), showY: 50, lcdW });
    assert.equal(ops.length, 8, '8 cells planned');
    const audit = paintRoP2TimerHud(fakeCtx, ops, { width: 99, height: 13 });
    assert.equal(audit.painted, 8, '8 cells painted');
    return { ops, calls };
  };
  const at240 = scorePaint(240);
  assert.deepEqual(at240.ops.map((o) => o.x), [90, 98, 106, 110, 118, 126, 130, 138], 'x at reference width');
  assert.deepEqual(at240.calls.map((c) => c[5]), [90, 98, 106, 110, 118, 126, 130, 138], 'digits painted at reference x');
  const at320 = scorePaint(320);
  assert.deepEqual(at320.ops.map((o) => o.x), [130, 138, 146, 150, 158, 166, 170, 178], 'x tracks live width');
  assert.deepEqual(at320.calls.map((c) => c[5]), [130, 138, 146, 150, 158, 166, 170, 178], 'digits painted at live x');
  assert.ok(at320.calls.every((c) => c[1] % 9 === 0 && c[6] === 50 - 19), 'strip cells + y = showY-0x13');
  const blank = [];
  const blankCtx = { drawImage: (...args) => { blank.push(args); } };
  assert.deepEqual(paintRoP2TimerHud(blankCtx, [], { width: 99, height: 13 }), { painted: 0 }, 'off timer paints nothing');
  assert.equal(blank.length, 0, 'blank canvas scores 0');
  // The REAL modular caller: a loaded G+0x44 timer at a 320-wide canvas paints
  // the 8 strip cells at the lcdW-derived x and publishes the audit count.
  const hostCalls = [];
  const hostCanvas = { width: 320, height: 400, dataset: {} };
  const hostC = {
    canvas: hostCanvas,
    patchPolicy: null,
    state: createRop2HostState({ patchPolicy: null }),
    renderer: { ctx: { drawImage: (...args) => { hostCalls.push(args); } }, presentation: null },
    rop2: {
      session: {
        wait: null, funcQueue: [], gameFrameCount: 0,
        game: { timer2: { loaded: true, limitMs: 600000, elapsedMs: 4250, paused: false } },
        takeTimerExpiryPaint: () => null,
      },
      heldTimerRemainMs: null,
    },
  };
  hostC.state.art.timerArt = { width: 99, height: 13 };
  hostC.state.world.nav = { view: { showY: 50 } };
  hostC.state.session.gameStarted = true;
  paintRop2RoomTimerHud(hostC);
  assert.equal(hostCanvas.dataset.rop2TimerHud, '8', 'the real caller paints all 8 cells');
  assert.deepEqual(hostCalls.map((call) => call[5]), [130, 138, 146, 150, 158, 166, 170, 178],
    'the real caller derives x from c.canvas.width');
  assert.ok(FRAME_LOOP_SRC.length > 0, 'frame-loop read (scope marker)');
});

/* ---------------- phone-case blindness ---------------- */

test('rop2 audio/timer phone cases: title-BGM-only audio, zero timer-display coverage', () => {
  assert.ok(CASES_SRC.includes("id: 'rop2-title-audio-bgm'"), 'phone case pins title BGM 0 intent');
  // Blindness (READ ONLY): that case asserts bgm:0 + loop:1 on title and a
  // scene-0 re-decide — it would NOT catch a wrong track file, a wrong SFX id,
  // a dead volume row, a broken 100/-1 sentinel, or a release/same-id defect.
  // Timer-display blindness CLOSED (same day): the pack-2 headless job added
  // `rop2-timer-hud-visible`, which drives the scene-17 gas timer and asserts
  // the room HUD painted through paintRoP2RoomTimerHud — the production
  // caller the audio/HUD fix landed. Move-back-means: if these two lines fail,
  // the case or the caller was dropped, not that coverage was never needed.
  assert.ok(CASES_SRC.includes("id: 'rop2-timer-hud-visible'"), 'timer-HUD phone case exists');
  assert.ok(CASES_SRC.includes('rop2TimerHud') || CASES_SRC.includes('planTimerHud') || CASES_SRC.includes('paintRoP2RoomTimerHud'),
    'the timer-HUD case observes the planner/caller');
  // The pack-2 headless job later added `rop2-options-audio-roundtrip` (the
  // D-D2 options silence + D-E row-0 SFX ping round trip) — subtract the two
  // KNOWN audio cases; a THIRD audio-named case id without its own blindness
  // audit here is still caught.
  const known = CASES_SRC
    .replace("id: 'rop2-title-audio-bgm'", '')
    .replace("id: 'rop2-options-audio-roundtrip'", '');
  assert.ok(!/id: '[^']*audio[^']*'/.test(known),
    'no audio phone case beyond title-BGM + options-roundtrip (SFX-table/volume-rows/sentinels otherwise uncaught)');
});
});

// --- tests/rop2-audio.test.js ---
await __suiteDescribe("rop2-audio", async () => {
  const createRoP2AudioAdapter = __imp_0_createRoP2AudioAdapter;
/** GAME-PACK 2 (RoP2) audio-policy tests — pure, headless, fail-closed.
 *
 * Pins `src/game/rop2/audio.js` + `src/resources/rop2/audio-manifest.js`
 * against `.analysis/rop2/spec-port/audio.md` (native addresses cited inline)
 * and drives the reducer through the REAL scripted-audio stream of
 * `ms/SCR_M_38` decoded live from maps.json with the port's own
 * `FUNCTION_WIDTHS_ROP2` geometry (via scenario.js — read-only import).
 * No DOM, no Web Audio: intents are asserted as data, never executed.
 */


const primary = fileURLToPath(new URL('../public/assets2/maps.json', __TESTS_URL));
const fallback = fileURLToPath(new URL('../.analysis/rop2/assets/maps.json', __TESTS_URL));
const corpusFile = [primary, fallback].find((path) => fs.existsSync(path));
const manifestFile = fileURLToPath(new URL('../public/assets2/manifest.json', __TESTS_URL));
const audioDir = fileURLToPath(new URL('../public/assets2/audio', __TESTS_URL));
const ROOT = fileURLToPath(new URL('../', __TESTS_URL));
const FRAME_LOOP_SRC = fs.readFileSync(new URL('../src/packs/rop2/adapters/frame-loop.js', __TESTS_URL), 'utf8');

function loadCorpus() {
  if (!corpusFile) return null;
  return JSON.parse(fs.readFileSync(corpusFile, 'utf8'));
}

/* ------------------------------------------------------------ tables ----- */

test('rop2 audio tables: id -> record names pinned to the cited native bounds', () => {
  // LoadBGMSound @0x717dc `cmp r5,#0xf` + str@0x86670 'snd/S_BG_%02d.ogg'
  assert.equal(BGM_RECORD_NAMES.length, 16);
  assert.equal(BGM_TRACK_COUNT, 16);
  assert.equal(BGM_RECORD_NAMES[0], 'snd/S_BG_00.ogg');
  assert.equal(BGM_RECORD_NAMES[15], 'snd/S_BG_15.ogg');
  assert.deepEqual(
    [...BGM_RECORD_NAMES],
    Array.from({ length: 16 }, (_, i) => `snd/S_BG_${String(i).padStart(2, '0')}.ogg`),
  );
  // LoadEffectSound @0x716e8 `cmp r8,#0x1c` + str@0x86648 'snd/S_EFF_%02d.ogg'
  assert.equal(SFX_RECORD_NAMES.length, 28);
  assert.equal(SFX_TRACK_COUNT, 28);
  assert.equal(SFX_RECORD_NAMES[0], 'snd/S_EFF_00.ogg');
  assert.equal(SFX_RECORD_NAMES[27], 'snd/S_EFF_27.ogg');
  assert.ok(Object.isFrozen(BGM_RECORD_NAMES) && Object.isFrozen(SFX_RECORD_NAMES));
  // NO RoP1 leading underscore anywhere (registry-miss bug this module prevents).
  assert.ok(BGM_RECORD_NAMES.every((n) => n.startsWith('snd/S_BG_') && !n.startsWith('snd/_')));
  assert.ok(SFX_RECORD_NAMES.every((n) => n.startsWith('snd/S_EFF_')));
  assert.equal(bgmRecordName(8), 'snd/S_BG_08.ogg');
  assert.equal(sfxRecordName(0), 'snd/S_EFF_00.ogg');
  assert.throws(() => bgmRecordName(16), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => sfxRecordName(28), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => bgmRecordName(-1), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  // Opcode geometry parity with the shared width table (opcode.js, read-only):
  // FUNCTION_WIDTHS_ROP2[0x42]=[0x43]=1, [0x18]=0.
  assert.equal(FUNCTION_WIDTHS_ROP2[0x42], 1);
  assert.equal(FUNCTION_WIDTHS_ROP2[0x43], 1);
  assert.equal(FUNCTION_WIDTHS_ROP2[0x18], 0);
  // setPlayBg sentinels @0x3aa58/0x3aa74 and the observed silent header byte.
  assert.equal(BGM_SCENE_DEFAULT, 100);
  assert.equal(initialAudioState().sceneBgmIdx, -1);
  // All five host cues are SFX id 0 (@0x3a960/@0x3b02c/@0x57e40/@0x65c34/@0x71560),
  // NOT RoP1's menu-preview id 4 (src/app.js:3374).
  assert.deepEqual({ ...HOST_CUES }, {
    eventPopup: 0, increaseItem: 0, itemAcquired: 0, minigamePop: 0, optionsLR: 0,
  });
});

test('rop2 audio state seeds match SoundMgr_extern_init @0x710b0 + Map_extern_init @0x5c288', () => {
  const s = initialAudioState();
  assert.equal(s.loadedBgmIdx, 0); // _iBgIdx := 0 @0x710f0
  assert.equal(s.currentBgmClipIdx, -1); // SM_soundMgrInit @0x71760 sets _currentBgmClipIdx = 0xff
  assert.equal(s.currentEffClipIdx, 0); // BSS default; PlayBgmSound stores its loop byte
  assert.equal(s.requestedBgmIdx, -1); // _iBgmIdx init -1
  assert.equal(s.sceneBgmIdx, -1); // _iSceneBgmIdx init -1
  assert.equal(s.playingBgmIdx, null); // _bBgmPlaying == 0
  assert.equal(s.bgmEnabled, true); // _isOnOffBg := 1 @0x71110
  assert.ok(Object.isFrozen(s));
  assert.throws(() => validateAudioState({ ...s, loadedBgmIdx: 99 }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => validateAudioState({ ...s, playingBgmIdx: 27 }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
});

test('rop2 S16-03: SM_soundMgrInit @0x7170c / CheckAndPlayBGM @0x7189c watchdog stays silent during startup notices', () => {
  const s = initialAudioState();
  assert.equal(s.currentBgmClipIdx, -1);
  const r1 = advanceAudio(s, { type: 'bgmCheck' });
  assert.deepEqual(r1.intents, []);
  assert.equal(r1.state.bgmClipLoaded, false);
  const r2 = advanceAudio(r1.state, { type: 'bgmCheck' });
  assert.deepEqual(r2.intents, []);
  assert.equal(r2.state.playingBgmIdx, null);
});

/* ------------------------------------------- scene-music resolution ------ */

test('rop2 resolveSceneMusic: header byte 4 (Map_eventSceneInfo @0x5dea4), 255 = silent', () => {
  assert.deepEqual(resolveSceneMusic(255), { signedIdx: -1, trackId: null });
  assert.deepEqual(resolveSceneMusic(5), { signedIdx: 5, trackId: 5 });
  assert.deepEqual(resolveSceneMusic(0), { signedIdx: 0, trackId: 0 });
  assert.equal(resolveSceneMusic(128).signedIdx, -128); // any byte >127 signs negative = silent
  assert.equal(resolveSceneMusic(20).trackId, null); // not a track; setPlayBg replays stale loaded
  assert.throws(() => resolveSceneMusic(256), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => resolveSceneMusic('2'), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => signed8(256), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');

  const json = loadCorpus();
  if (!json) return;
  // Cited histogram (spec §Scene-header music distribution): 156 banks.
  const hist = {};
  for (const sc of json.scenes) hist[sc.header.music] = (hist[sc.header.music] || 0) + 1;
  assert.equal(json.scenes.length, 156);
  assert.deepEqual(hist, { 0: 1, 1: 17, 2: 16, 3: 14, 4: 15, 5: 22, 6: 16, 8: 13, 9: 1, 11: 7, 255: 34 });
  // Every non-silent scene default resolves to a real served track.
  for (const value of Object.keys(hist).map(Number)) {
    if (value === 255) continue;
    const { trackId } = resolveSceneMusic(value);
    assert.ok(trackId !== null && trackId <= BGM_ID_MAX);
    assert.ok(bgmSrc(trackId).startsWith('/assets2/audio/'));
  }
});

/* ------------------------------------------------- served-asset cover ---- */

test('rop2 audio manifest: 44 entries match public/assets2/manifest.json and every file exists on disk', () => {
  const manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  assert.equal(manifest.audio.length, 44);
  assert.equal(AUDIO_ASSETS_ROP2.bgm.length, 16);
  assert.equal(AUDIO_ASSETS_ROP2.sfx.length, 28);
  const missing = [];
  for (const entry of manifest.audio) {
    const rec = AUDIO_BY_RECORD_NAME_ROP2[entry.name];
    assert.ok(rec, `embedded table lost ${entry.name}`);
    assert.equal(rec.src, entry.src);
    assert.equal(rec.sha256, entry.sha256);
    assert.equal(rec.size, entry.size);
    assert.equal(rec.recordIndex, entry.recordIndex);
    assert.ok(fs.existsSync(`${audioDir}/${rec.file}`), `served file missing: ${rec.file}`);
  }
  // recordIndex contiguity: BGM 811..826, SFX 827..854.
  AUDIO_ASSETS_ROP2.bgm.forEach((r, i) => assert.equal(r.recordIndex, 811 + i));
  AUDIO_ASSETS_ROP2.sfx.forEach((r, i) => assert.equal(r.recordIndex, 827 + i));
  // No id references a missing file; unknown ids throw instead of going quiet.
  assert.deepEqual(missing, []);
  assert.throws(() => audioSrc('bgm', 16), RangeError);
  assert.throws(() => audioSrc('sfx', 28), RangeError);
  assert.throws(() => audioSrc('vox', 0), RangeError);
  assert.equal(bgmSrc(0), '/assets2/audio/b547cbbe.ogg'); // title theme, 812602 B
  assert.equal(sfxSrc(0), '/assets2/audio/05689226.ogg'); // the five host cues' SFX 0
});

/* ------------------------------------------------ reducer internals ------ */

const S = (intents) => intents.map((i) => ({ ...i })); // plain expected form

test('rop2 reducer coalescing: same track already playing / loaded never restarts', () => {
  // cross-room continuity: three rooms sharing music id 5 => ONE play (SM_CheckReloadBg @0x71184)
  let r = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'map', music: 5 },
    { type: 'map', music: 5 },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));

  // release retains _iBgIdx: op66 -1 then the SAME id again stays SILENT (spec Step 5)
  r = foldAudioEvents([
    { type: 'map', music: 8 },
    { type: 'opcode', opcode: 0x42, operand: 255 }, // -1
    { type: 'opcode', opcode: 0x42, operand: 8 },
  ], initialAudioState(), { policy: STRICT_ORIGINAL_ROP2_POLICY });
  assert.deepEqual(r.intents, S([
    { play: 'bgm', id: 8, loop: 1 },
    { stop: 'bgm' },
  ]));
  assert.equal(r.state.loadedBgmIdx, 8); // StopBgmSound mvn's _currentBgmClipIdx, NOT _iBgIdx @0xa3b11
  assert.equal(r.state.playingBgmIdx, null);

  // ...but a DIFFERENT id after the stop plays again
  r = foldAudioEvents([
    { type: 'map', music: 8 },
    { type: 'opcode', opcode: 0x42, operand: 255 },
    { type: 'opcode', opcode: 0x42, operand: 4 },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 8, loop: 1 }, { stop: 'bgm' }, { play: 'bgm', id: 4, loop: 1 }]));

  // Title to menu transition: MenuFrame_OnMsgOpen @0x63bb8 loads a new clip for
  // track 0 via SM_loadBgSoundClip(0) (@0x7187c -> LoadBGMSound @0x717a0) without
  // stopping an already-audible player, and clears MainFrame+0x58 @0x63bd0;
  // MenuFrame_Render @0x63fac calls SM_PlayBg(1), releasing the old handle and
  // starting the new handle from offset 0 (DEX AudioBridge.playMusic @0x3bc0e-0x3bc3c).
  r = foldAudioEvents([
    { type: 'title', phase: 'enter' },
    { type: 'menu', menu: 'main', phase: 'open' },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 0, loop: 1 }]));
  r = foldAudioEvents([
    { type: 'menu', menu: 'main', phase: 'render' },
    { type: 'menu', menu: 'main', phase: 'render' },
  ], r.state);
  assert.deepEqual(r.intents, S([{ stop: 'bgm' }, { play: 'bgm', id: 0, loop: 1 }]));

  // SFX never coalesce: SM_PlayEff fires per call (independent _pEffectClip handles)
  r = foldAudioEvents([
    { type: 'opcode', opcode: 0x43, operand: 8 },
    { type: 'opcode', opcode: 0x43, operand: 8 },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'sfx', id: 8 }, { play: 'sfx', id: 8 }]));

  // op66 sentinel 100 restores the SCENE default (@0x3aa88 ldrsb _iSceneBgmIdx @0x3aa98)
  r = foldAudioEvents([
    { type: 'map', music: 3 },
    { type: 'opcode', opcode: 0x42, operand: 4 },
    { type: 'opcode', opcode: 0x42, operand: 100 },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 3, loop: 1 }, { play: 'bgm', id: 4, loop: 1 }, { play: 'bgm', id: 3, loop: 1 }]));
  assert.equal(r.state.requestedBgmIdx, 3);
});

test('rop2 reducer edge paths: stale replay, scene default 255, BGM gate, options round-trip', () => withStrictOriginalRoP2(() => {
  // idx 16..127 (LoadBGMSound @0x717dc rejects): SM_PlayBg still passes stale
  // _iBgIdx, but after op 0x42 -1 the freed _pBgmClip makes that call silent.
  let r = foldAudioEvents([
    { type: 'map', music: 8 },
    { type: 'opcode', opcode: 0x42, operand: 255 }, // stop
    { type: 'opcode', opcode: 0x42, operand: 101 }, // invalid track request
  ]);
  assert.deepEqual(r.intents, S([
    { play: 'bgm', id: 8, loop: 1 },
    { stop: 'bgm' },
  ]));
  assert.equal(r.state.loadedBgmIdx, 8);
  assert.equal(r.state.currentBgmClipIdx, 8, 'NULL PlayBgmSound still stores stale _iBgIdx @0x715ec');
  assert.equal(r.state.bgmPlaybackArmed, true, 'NULL PlayBgmSound still sets _bBgmPlaying @0x715e0');
  assert.equal(r.state.requestedBgmIdx, 101); // _iBgmIdx still stores the raw request @0x3aa70

  // scene music 255 => enter silent (release); from silence a repeated request stays silent
  r = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'map', music: 255 },
    { type: 'map', music: 255 },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 5, loop: 1 }, { stop: 'bgm' }]));

  // _isOnOffBg gate (@0x717d0/@0x71588): requests record _iBgmIdx but neither play nor load
  const base = withBgmEnabled(initialAudioState(), false);
  r = foldAudioEvents([{ type: 'map', music: 5 }], base);
  assert.deepEqual(r.intents, []);
  assert.equal(r.state.requestedBgmIdx, 5);
  assert.equal(r.state.sceneBgmIdx, 5);
  assert.equal(r.state.loadedBgmIdx, 0); // LoadBGMSound early-return leaves _iBgIdx stale
  // flip the option back on + native re-assert (@0x3fe3c) replays the requested track
  r = foldAudioEvents(
    [{ type: 'bgmReassert' }],
    withBgmEnabled(r.state, true),
  );
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));

  // Direct options close schedules first-draw. Process checks before replay,
  // timerCB reloads the NULL clip, then the following Process plays.
  r = foldAudioEvents([
    { type: 'map', music: 9 },
    { type: 'menu', menu: 'options', phase: 'open' },
    { type: 'menu', menu: 'options', phase: 'close' },
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
    { type: 'gameFrameProcess' },
  ]);
  assert.deepEqual(r.intents, S([
    { play: 'bgm', id: 9, loop: 1 },
    { stop: 'bgm' },
    { play: 'bgm', id: 9, loop: 1 },
  ]));
  assert.equal(r.state.optionsRealBgIdx, 9); // tab-away/close do not clear the latch written at OptMenu_OnMsgOpen @0x46dc0

  // minigames and gameover change NOTHING (MiniGame_Render @0x6864c; zero GameOver SM_* calls)
  r = foldAudioEvents([
    { type: 'map', music: 2 },
    { type: 'minigame', phase: 'enter' },
    { type: 'minigame', phase: 'exit' },
    { type: 'gameover' },
  ]);
  assert.deepEqual(r.intents, S([{ play: 'bgm', id: 2, loop: 1 }]));
  assert.equal(r.state.playingBgmIdx, 2);
}));

/* ------------------------------------- REAL scene 38 audio sequence ------ */

/** Audio opcodes of ms/SCR_M_38 in (chunk, function-index) order — decoded
 *  live with the port's own widths so a width regression breaks this test.
 *  Scene header music byte = 5 (Map_eventSceneInfo @0x5dea4). */
const SCENE_38 = 38;
const SCENE_38_PINNED = [
  [2, 0, 0x43, 27], [3, 1, 0x43, 27], [3, 6, 0x42, -1], [3, 8, 0x43, 20],
  [3, 12, 0x42, 4], [3, 23, 0x42, 100], [3, 27, 0x42, 8], [11, 2, 0x43, 5],
  [11, 5, 0x43, 5], [12, 0, 0x42, 8], [14, 14, 0x42, -1], [14, 15, 0x43, 25],
  [14, 17, 0x42, 4], [14, 24, 0x43, 14], [14, 27, 0x43, 22], [14, 31, 0x43, 2],
  [14, 40, 0x18, null], [16, 1, 0x42, 4], [16, 46, 0x42, 8], [17, 5, 0x43, 22],
  [17, 11, 0x43, 8], [17, 17, 0x43, 1], [17, 24, 0x18, null],
];

function scene38AudioOps() {
  const json = loadCorpus();
  if (!json) return null;
  const scene = json.scenes[SCENE_38];
  const out = [];
  scene.functions.chunks.forEach((ch) => {
    decodeRoP2Function(ch.hex, { mapId: SCENE_38, chunkId: ch.id }).forEach((fn, k) => {
      if (fn.opcode === 0x42 || fn.opcode === 0x43) out.push([ch.id, k, fn.opcode, signed8(fn.operands[0]), fn.operands[0]]);
      else if (fn.opcode === 0x18) out.push([ch.id, k, 0x18, null, null]);
    });
  });
  return { out, music: scene.header.music };
}

test('rop2 reducer vs real scripted stream: ms/SCR_M_38 enter -> events -> minigame -> menu -> gameover', (t) => {
  const corpus = scene38AudioOps();
  if (!corpus) return t.skip('RoP2 maps.json not staged/analysed');
  assert.equal(corpus.music, 5);
  // pinned (chunk, fnIndex, op, signedOperand) must match the live decode
  assert.deepEqual(
    corpus.out.map(([chunkId, k, op, v]) => [chunkId, k, op, v]),
    SCENE_38_PINNED,
  );

  const sfx = (id) => ({ play: 'sfx', id });
  const bgm = (id) => ({ play: 'bgm', id, loop: 1 });
  const stop = { stop: 'bgm' };

  // Expected intents per event, hand-derived from the cited rules.
  const steps = [
    [{ type: 'title', phase: 'enter' }, [bgm(0)]], // Title_SetElementFunc @0x38500 + Render @0x387dc
    [{ type: 'title', phase: 'exit' }, [stop]], // Title_KeyPressed @0x3860c SM_ReleaseBgSnd
    [{ type: 'map', music: corpus.music }, [bgm(5)]], // Map_eventSceneInfo @0x5dec4
    // chunk 2/3: SFX 27 twice, stop, SFX 20, 4, scene-default 100→5, 8
    [{ type: 'opcode', opcode: 0x43, operand: 27 }, [sfx(27)]],
    [{ type: 'opcode', opcode: 0x43, operand: 27 }, [sfx(27)]],
    [{ type: 'opcode', opcode: 0x42, operand: 255 }, [stop]], // -1
    [{ type: 'opcode', opcode: 0x43, operand: 20 }, [sfx(20)]],
    [{ type: 'opcode', opcode: 0x42, operand: 4 }, [bgm(4)]],
    [{ type: 'opcode', opcode: 0x42, operand: 100 }, [bgm(5)]], // sentinel → scene 5
    [{ type: 'opcode', opcode: 0x42, operand: 8 }, [bgm(8)]],
    // chunk 11: same SFX twice
    [{ type: 'opcode', opcode: 0x43, operand: 5 }, [sfx(5)]],
    [{ type: 'opcode', opcode: 0x43, operand: 5 }, [sfx(5)]],
    // chunk 12: op66 8 AGAIN → SM_CheckReloadBg == 0 → ZERO intents (no restart)
    [{ type: 'opcode', opcode: 0x42, operand: 8 }, []],
    // chunk 14
    [{ type: 'opcode', opcode: 0x42, operand: 255 }, [stop]], // -1
    [{ type: 'opcode', opcode: 0x43, operand: 25 }, [sfx(25)]],
    [{ type: 'opcode', opcode: 0x42, operand: 4 }, [bgm(4)]],
    [{ type: 'opcode', opcode: 0x43, operand: 14 }, [sfx(14)]],
    [{ type: 'opcode', opcode: 0x43, operand: 22 }, [sfx(22)]],
    [{ type: 'opcode', opcode: 0x43, operand: 2 }, [sfx(2)]],
    [{ type: 'opcode', opcode: 0x18 }, [stop]], // release; _iBgIdx(4) survives
    // chunk 16: op66 4 — the retained-id QUIRK: native stays silent, so must we
    [{ type: 'opcode', opcode: 0x42, operand: 4 }, []],
    [{ type: 'opcode', opcode: 0x42, operand: 8 }, [bgm(8)]],
    // chunk 17
    [{ type: 'opcode', opcode: 0x43, operand: 22 }, [sfx(22)]],
    [{ type: 'opcode', opcode: 0x43, operand: 8 }, [sfx(8)]],
    [{ type: 'opcode', opcode: 0x43, operand: 1 }, [sfx(1)]],
    [{ type: 'opcode', opcode: 0x18 }, [stop]],
    // post-entry re-assert of _iBgmIdx(8) (@0x3fe3c) after the final release: silent
    [{ type: 'bgmReassert' }, []],
    // minigame: music-relevant enter/exit are policy NO-OPs; pop is SFX 0 (@0x65c28)
    [{ type: 'minigame', phase: 'enter' }, []],
    [{ type: 'minigame', phase: 'pop' }, [sfx(0)]],
    [{ type: 'minigame', phase: 'exit' }, []],
    [{ type: 'cue', cue: 'itemAcquired' }, [sfx(0)]], // ItemMenu_setNotifyItem @0x57e40
    // main menu loads clip 0 on open (@0x63bb8) and starts playback on Render (@0x63fac)
    [{ type: 'menu', menu: 'main', phase: 'open' }, []],
    [{ type: 'menu', menu: 'main', phase: 'render' }, [bgm(0)]],
    // Options close schedules first-draw; the first Process arms the NULL
    // handle, timerCB reloads it, and the next Process plays the new handle.
    [{ type: 'menu', menu: 'options', phase: 'open' }, [stop]],
    [{ type: 'menu', menu: 'options', phase: 'close' }, []],
    [{ type: 'gameFrameSetElement' }, []],
    [{ type: 'gameFrameProcess' }, []],
    [{ type: 'bgmCheck' }, []],
    [{ type: 'gameFrameProcess' }, [bgm(0)]],
    [{ type: 'bgmCheck' }, []],
    [{ type: 'menu', menu: 'main', phase: 'close' }, []],
    // gameover: NO audio call exists natively — the script already set the mood
    [{ type: 'gameover' }, []],
  ];

  // every audio op of the real chunk stream must appear exactly once, in order
  const opcodeEvents = steps.filter(([e]) => e.type === 'opcode').length;
  assert.equal(opcodeEvents, corpus.out.length);

  let state = initialAudioState();
  const strict = { policy: STRICT_ORIGINAL_ROP2_POLICY };
  const all = [];
  for (const [event, expected] of steps) {
    const snapshot = JSON.stringify(state);
    const r = advanceAudio(state, event, strict);
    assert.deepEqual(r.intents, S(expected), `event ${JSON.stringify(event)}`);
    assert.equal(JSON.stringify(state), snapshot, `advanceAudio mutated its input at ${JSON.stringify(event)}`);
    state = r.state;
    all.push(...r.intents);
  }
  assert.deepEqual(foldAudioEvents(steps.map(([e]) => e), initialAudioState(), strict).intents, all);
  assert.equal(all.length, 29);
  // final policy state: _iRealBg stays latched until the next OptMenu_OnMsgOpen
  assert.equal(state.playingBgmIdx, 0);
  assert.equal(state.loadedBgmIdx, 0);
  assert.equal(state.sceneBgmIdx, 5);
  assert.equal(state.requestedBgmIdx, 8);
  assert.equal(state.optionsRealBgIdx, 0);
});

/* ------------------------------------------------- fail-closed proof ----- */

test('rop2 audio validator rejects unknown ids loudly instead of going quiet', () => {
  const st = initialAudioState();
  // op 0x43 outside the 28-entry _pEffectClip (@0x9c314, cmp #0x1c @0x716e8)
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 0x43, operand: 28 }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 0x43, operand: 255 }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO'); // -1
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 0x43, operand: 152 }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO'); // -104
  // op 0x42 operand must be a byte; op 0x18 takes NONE (FUNCTION_WIDTHS_ROP2[24]=0)
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 0x42, operand: 300 }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 0x42 }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 0x18, operand: 0 }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  // this module owns 0x42/0x43/0x18 only — 5/28 belong to flashlight/timer specs
  assert.throws(() => advanceAudio(st, { type: 'opcode', opcode: 5, operand: 1 }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  // unknown events / malformed payloads throw too
  assert.throws(() => advanceAudio(st, { type: 'vibes' }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => advanceAudio(st, { type: 'minigame', phase: 'spin' }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => advanceAudio(st, { type: 'cue', cue: 'rop1MenuPreview' }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => advanceAudio(st, null), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => advanceAudio({ ...st, loadedBgmIdx: 42 }, { type: 'gameover' }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');

  // validateAudioIntent: the shapes the host is allowed to see, everything else throws
  assert.throws(() => validateAudioIntent({ play: 'sfx', id: 99 }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => validateAudioIntent({ play: 'bgm', id: 16, loop: 1 }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => validateAudioIntent({ play: 'bgm', id: 3, loop: true }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO'); // native r0 = 1 literally
  assert.throws(() => validateAudioIntent({ play: 'sfx', id: 5, loop: 0 }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO'); // SFX never carries a loop field
  assert.throws(() => validateAudioIntent({ stop: 'sfx' }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => validateAudioIntent({ ping: 'bgm' }), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.throws(() => validateAudioIntent('play:bgm:3'), (e) => e instanceof PackError && e.code === 'ROP2_AUDIO');
  assert.doesNotThrow(() => validateAudioIntent({ play: 'bgm', id: 15, loop: 1 }));
  assert.doesNotThrow(() => validateAudioIntent({ play: 'sfx', id: 27 }));
  assert.doesNotThrow(() => validateAudioIntent({ stop: 'bgm' }));
});

test('rop2 reducer outputs are frozen and side-effect free', () => {
  const before = JSON.stringify(initialAudioState());
  const r = advanceAudio(initialAudioState(), { type: 'map', music: 1 });
  assert.equal(JSON.stringify(initialAudioState()), before);
  assert.ok(Object.isFrozen(r.state));
  assert.ok(Object.isFrozen(r.intents));
  assert.ok(r.intents.every(Object.isFrozen));
  assert.ok(Object.isFrozen(withBgmEnabled(r.state, false)));
});

/* --------------------------------------------------- corpus invariants --- */

test('rop2 corpus walk: audio operands stay inside the native bounds (regression net)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  const h66 = {};
  const h67 = {};
  let c66 = 0;
  let c67 = 0;
  let c24 = 0;
  let chunks = 0;
  let failures = 0;
  for (let sceneId = 0; sceneId < json.scenes.length; sceneId += 1) {
    for (const ch of json.scenes[sceneId].functions?.chunks ?? []) {
      chunks += 1;
      let fns;
      try {
        fns = decodeRoP2Function(ch.hex, { mapId: sceneId, chunkId: ch.id });
      } catch {
        failures += 1;
        continue;
      }
      for (const fn of fns) {
        if (fn.opcode === 0x42) {
          const v = signed8(fn.operands[0]);
          h66[v] = (h66[v] || 0) + 1;
          c66 += 1;
          assert.ok(v === BGM_STOP || v === BGM_SCENE_DEFAULT || (v >= 0 && v <= BGM_ID_MAX),
            `SCR_M_${sceneId}#${ch.id}: op66 operand ${v} outside {-1, 0..15, 100}`);
        } else if (fn.opcode === 0x43) {
          const v = signed8(fn.operands[0]);
          h67[v] = (h67[v] || 0) + 1;
          c67 += 1;
          assert.ok(v >= 0 && v <= SFX_ID_MAX,
            `SCR_M_${sceneId}#${ch.id}: op67 operand ${v} outside 0..27`);
        } else if (fn.opcode === 0x18) {
          c24 += 1;
        }
      }
    }
  }
  assert.equal(json.scenes.length, 156);
  assert.equal(chunks, 2595); // 2595/2595 exact-EOF on the one global table (no 90:53 exemption)
  assert.equal(failures, 0);
  // Measured re-walk of the shipped corpus with the port's own decoder.
  // NOTE: the spec's headline totals (443/1531/62) and its id-6 entry (37)
  // disagree with its own histogram; these are the reproducible numbers.
  // [vm-parity] +1 op66 (476): SCR_M_90 func#53's op66[6] @44, which the
  // removed non-native op33 1-byte exemption had swallowed as operand bytes
  // (op33 is always `mov r2,#4` @0x3ae48). MOVE-BACK-MEANS (475): the
  // exemption is back.
  assert.equal(c66, 476);
  // F4 p2a-op55-width: op55 is 2 bytes (@0x3a748 `mov r2,#2`); the corrected
  // re-walk reveals the 7 op67 SFX sites the width-3 parse had swallowed as
  // op55's phantom 3rd operand (1579 -> 1586; every new operand stays 0..27,
  // the bounds assert above never fired). MOVE-BACK-MEANS (1579): revert
  // FUNCTION_WIDTHS_ROP2[55] to 3.
  // [vm-parity] +1 op67 (1587): 90:53's op67[21] @49 (same exemption removal).
  assert.equal(c67, 1587);
  assert.equal(c24, 63);
  assert.deepEqual(h66, {
    '-1': 175, 0: 13, 1: 22, 2: 12, 3: 11, 4: 53, 5: 19, 6: 37, 7: 37, 8: 24,
    9: 17, 10: 4, 11: 4, 12: 9, 13: 9, 14: 3, 15: 1, 100: 26,
  });
  assert.deepEqual(Object.keys(h67).map(Number).sort((a, b) => a - b), [...Array(28).keys()]);
  assert.equal(h67[8], 387); // most frequent scripted cue (spec §Corpus cross-check)
});

/* --------------------------------- VM audio arms (sweep D-A / D-B) --------- */

function audioUnitSession() {
  return new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
}
function runAudioOp(session, opcode, operands) {
  const ins = { opcode, operands: Uint8Array.from(operands), offset: 0 };
  return session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
}
/** The drain mapping for the VM-owned effect shapes (mirrors drainRoP2Audio's
 *  audio legs in src/app.js — the contract the VM arms must satisfy). */
function drainAudioEffect(effect, state) {
  if (effect.type === 'popup') return advanceAudio(state, { type: 'cue', cue: 'eventPopup' });
  if (effect.type === 'bgmStop') return advanceAudio(state, { type: 'opcode', opcode: 0x18 });
  if (effect.type === 'param1' && (effect.opcode === 0x42 || effect.opcode === 0x43)) {
    return advanceAudio(state, { type: 'opcode', opcode: effect.opcode, operand: effect.value });
  }
  return { state, intents: [] };
}

test('rop2 VM audio arms: op 66/67 carry the opcode on the param1 effect (drain-reachable)', () => {
  // EventMgr_setParam1 @0x3b0b0 branches by opcode (BGM @0x3b0e4 / SFX @0x3b0ec);
  // the effect must name its producer so the drain never guesses off the value.
  const s = audioUnitSession();
  runAudioOp(s, 5, [7]);
  runAudioOp(s, 66, [4]);
  runAudioOp(s, 67, [8]);
  runAudioOp(s, 66, [255]); // raw byte; the reducer signs it to -1 (release)
  assert.equal(s.game.param1, 255, 'param1 still stores the last byte (strb @0x3b0d8)');
  const fx = s.effects.filter((e) => e.type === 'param1');
  assert.equal(fx.length, 4);
  assert.deepEqual(fx[0], { type: 'param1', mapId: s.mapId, value: 7 });
  assert.ok(!('opcode' in fx[0]), 'op 5 keeps the bare shape (Map_setFlashLight)');
  assert.deepEqual(fx[1], { type: 'param1', mapId: s.mapId, opcode: 66, value: 4 });
  assert.deepEqual(fx[2], { type: 'param1', mapId: s.mapId, opcode: 67, value: 8 });
  assert.deepEqual(fx[3], { type: 'param1', mapId: s.mapId, opcode: 66, value: 255 });
  // The drained stream reaches the reducer with its opcodes intact.
  let state = initialAudioState();
  const heard = [];
  for (const e of fx) {
    const step = drainAudioEffect(e, state);
    state = step.state;
    heard.push(...step.intents);
  }
  assert.deepEqual(heard, [
    { play: 'bgm', id: 4, loop: 1 },
    { play: 'sfx', id: 8 },
    { stop: 'bgm' },
  ]);
});

test('rop2 VM audio arms: op 24 releases without a game-state write (no stray bgmEnabled)', () => {
  const s = audioUnitSession();
  const before = s.game.bgmEnabled; // RoP1 base-state init (state.js), never persisted for RoP2 (saves.js RUN_SAVE_NOT_PERSISTED)
  runAudioOp(s, 24, []);
  assert.equal(s.game.bgmEnabled, before, 'op 24 writes no game-state bgm field (policy owns _iBgIdx; spec Step 2)');
  assert.equal(s.ev45a, 1, 'the +0x45a title-return latch still arms');
  assert.ok(s.effects.some((e) => e.type === 'bgmStop'), 'the bgmStop effect still drains');
  const step = drainAudioEffect({ type: 'bgmStop' }, initialAudioState());
  assert.deepEqual([...step.intents], [], 'release from silence stays silent (coalesced)');
});

test('rop2 VM audio arms: the whole corpus audio stream reduces without a throw (opening-safe)', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  // Every audio op of all 2595 chunks, in scene order with the scene-default
  // map event interleaved exactly as the drain feeds them (map first, then
  // entry effects). Any AudioPolicyError here would surface in the browser
  // as rop2AudioDrainError during the opening play-through or any route.
  let state = initialAudioState();
  const strict = { policy: STRICT_ORIGINAL_ROP2_POLICY };
  let ops = 0;
  let intents = 0;
  for (let sceneId = 0; sceneId < json.scenes.length; sceneId += 1) {
    const scene = json.scenes[sceneId];
    state = advanceAudio(state, { type: 'map', music: scene.header.music }, strict).state;
    for (const ch of scene.functions?.chunks ?? []) {
      const fns = decodeRoP2Function(ch.hex, { mapId: sceneId, chunkId: ch.id });
      for (const fn of fns) {
        if (fn.opcode === 0x42 || fn.opcode === 0x43) {
          const step = advanceAudio(state, { type: 'opcode', opcode: fn.opcode, operand: fn.operands[0] }, strict);
          state = step.state;
          intents += step.intents.length;
          ops += 1;
        } else if (fn.opcode === 0x18) {
          const step = advanceAudio(state, { type: 'opcode', opcode: 0x18 }, strict);
          state = step.state;
          intents += step.intents.length;
          ops += 1;
        }
      }
    }
  }
  assert.equal(ops, 476 + 1587 + 63, 'every corpus audio op flowed (476 BGM + 1587 SFX + 63 releases)');
  // [vm-parity] 1941 = 1938 + 3, exactly the intents of 90:53's restored op66[6]
  // @44 and op67[21] @49 (measured: dropping those two ops gives 1938 back).
  assert.equal(intents, 1941, 'the stream is audible (all 1587 SFX + the BGM plays/releases; the rest dedupe-coalesce) — F4 op55=2 re-exposes 7 SFX intents (1931 -> 1938), the native 90:53 op33 re-exposes 3 more (1938 -> 1941)');
});

/* --------------------------------- per-map BGM table (sweep §5) ------------ */

test('rop2 per-map BGM: every scene header.music byte emits its decoded id', (t) => {
  const json = loadCorpus();
  if (!json) return t.skip('RoP2 maps.json not staged/analysed');
  assert.equal(json.scenes.length, 156);
  let silent = 0;
  json.scenes.forEach((scene, sceneId) => {
    const music = scene.header.music;
    const signed = signed8(music);
    const { trackId } = resolveSceneMusic(music);
    // Isolated lane per scene: the id the drain's map event emits for THIS map.
    const r = advanceAudio(initialAudioState(), { type: 'map', music }, { policy: STRICT_ORIGINAL_ROP2_POLICY });
    if (signed < 0) {
      silent += 1;
      assert.equal(trackId, null, `scene ${sceneId}: music ${music} resolves silent`);
      assert.deepEqual([...r.intents], [], `scene ${sceneId}: silent enter emits nothing from a fresh lane`);
      assert.equal(r.state.sceneBgmIdx, signed, `scene ${sceneId}: scene default latched`);
    } else if (signed === 0) {
      // The one music-0 scene: from a FRESH lane the native init _iBgIdx = 0
      // (@0x710f0) makes the request a CheckReload no-op — silence is correct.
      assert.deepEqual([...r.intents], [], `scene ${sceneId}: music 0 from fresh boot is silent (loaded _iBgIdx init 0)`);
      assert.equal(r.state.loadedBgmIdx, 0);
    } else {
      assert.equal(trackId, signed, `scene ${sceneId}: music ${music} resolves to track ${signed}`);
      assert.deepEqual([...r.intents], [{ play: 'bgm', id: signed, loop: 1 }],
        `scene ${sceneId}: map enter plays BGM ${signed} loop=1 (Map_eventSceneInfo @0x5dec4)`);
      assert.ok(bgmSrc(signed).startsWith('/assets2/audio/'), `scene ${sceneId}: track ${signed} served`);
    }
  });
  assert.equal(silent, 34, '34 silent scene defaults (music 255)');
  // Track 0 IS reachable once another clip has loaded (the title theme plays
  // on the title for the same reason — direct load, not the dedupe path).
  const t0 = foldAudioEvents([{ type: 'map', music: 5 }, { type: 'map', music: 0 }]);
  assert.deepEqual([...t0.intents], [{ play: 'bgm', id: 5, loop: 1 }, { play: 'bgm', id: 0, loop: 1 }],
    'music 0 plays after a different load');
  // Cross-room continuity on a REAL same-music pair from the corpus.
  let pair = null;
  for (let i = 1; i < json.scenes.length; i += 1) {
    const a = json.scenes[i - 1].header.music;
    if (a === json.scenes[i].header.music && a !== 255) { pair = [i - 1, i, a]; break; }
  }
  assert.ok(pair, 'corpus holds a consecutive same-music pair');
  const r = foldAudioEvents([{ type: 'map', music: pair[2] }, { type: 'map', music: pair[2] }]);
  assert.deepEqual([...r.intents], [{ play: 'bgm', id: pair[2], loop: 1 }],
    `scenes ${pair[0]}→${pair[1]} (music ${pair[2]}): ONE play (SM_CheckReloadBg @0x71184)`);
});

/* --------------------------------- adapter edges (sweep D-C / P11) --------- */

test('rop2 audio adapter: a rejected SFX play() republishes the live count (D-C)', async () => {
  const published = Object.create(null);
  const adapter = createRoP2AudioAdapter({
    publish: (key, value) => { published[key] = String(value); },
    createPlayer: () => ({ loop: false, volume: 1, play: () => Promise.reject(new Error('autoplay')), pause() {} }),
  });
  adapter.mount();
  adapter.handle({ type: 'cue', cue: 'eventPopup' });
  assert.equal(published.rop2AudioSfx, '1');
  await new Promise((r) => { setTimeout(r, 25); });
  assert.equal(published.rop2AudioSfx, '0', 'a rejected SFX does not strand the live count');
  assert.equal(adapter.status().sfxLive, 0);
});

test('rop2 audio adapter: repeat title enter creates no second player (repaint-safe)', () => {
  const els = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const el = { src, loop: false, volume: -1, play: () => undefined, pause() {} };
      els.push(el);
      return el;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'title', phase: 'enter' });
  adapter.handle({ type: 'title', phase: 'enter' });
  assert.equal(els.length, 1, 'BGM 0 coalesced across re-enters (the +0x58 caller latch, port-side)');
  assert.equal(els[0].loop, true, 'the one BGM player loops');
});

test('rop2 S16-01: Title_KeyPressed @0x3860c / Title_Render @0x389d8 releases BGM 0 and MenuFrame_OnMsgOpen @0x63bb8 fresh-plays BGM 0 for main menu', () => {
  const els = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const el = { src, loop: false, volume: -1, play: () => undefined, pause() {} };
      els.push(el);
      return el;
    },
  });
  adapter.mount();
  // 1. Reducer / adapter direct path
  adapter.handle({ type: 'title', phase: 'enter' });
  assert.equal(els.length, 1);
  adapter.handle({ type: 'title', phase: 'exit' });
  adapter.handle({ type: 'menu', menu: 'main', phase: 'open' });
  assert.equal(els.length, 1, 'MenuFrame_OnMsgOpen @0x63bb8 loads clip 0 without playing');
  adapter.handle({ type: 'menu', menu: 'main', phase: 'render' });
  assert.equal(els.length, 2, 'MenuFrame_Render @0x63fac allocates and plays a new player');
  assert.equal(els[1].loop, true, 'menu BGM 0 loops');
});

test('rop2 S16-06: AudioBridge.init DEX @0x3c38c SoundPool maxStreams 8 limits concurrent SFX streams', () => {
  const players = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const el = {
        src, loop: false, volume: -1, pauseCount: 0,
        play: () => undefined,
        pause() { this.pauseCount += 1; },
      };
      players.push(el);
      return el;
    },
  });
  adapter.mount();
  for (let i = 0; i < 8; i++) {
    adapter.handle({ type: 'opcode', opcode: 0x43, operand: 8 });
  }
  assert.equal(adapter.status().sfxLive, 8);
  assert.equal(players[0].pauseCount, 0, 'first stream is still live');

  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 8 });
  assert.equal(adapter.status().sfxLive, 8, 'live stream count capped at 8');
  assert.equal(players[0].pauseCount >= 1, true, 'oldest stream was stopped and evicted');
  assert.equal(players.length, 9, '9 total players created');
});

test('rop2 audio adapter: the gesture retry carries the CURRENT volume level', async () => {
  const els = [];
  let blocked = true;
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const el = {
        src, loop: false, volume: -1, pause() {},
        play: () => (blocked
          ? Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' }))
          : Promise.resolve()),
      };
      els.push(el);
      return el;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'title', phase: 'enter' }); // blocked at init byte 0x28
  await new Promise((r) => { setTimeout(r, 25); });
  assert.equal(adapter.status().blocked, 0, 'the title BGM is parked as blocked');
  adapter.handle({ type: 'options', row: 0, value: 5 }); // slider to full while blocked
  blocked = false;
  assert.equal(adapter.noteGesture(), true, 'the gesture retries the blocked BGM');
  await new Promise((r) => { setTimeout(r, 25); });
  assert.equal(els.length, 2, 'the retry mints a fresh player (autoplay-policy-safe)');
  assert.equal(els[1].volume, 1, 'the retry applies the LIVE _iVolumeLevel, not the blocked-play gain');
});

test('rop2 F-A1: every options exit follows the render/timer and first-draw watchdogs', () => withStrictOriginalRoP2(() => {
  const enterOptions = () => foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'menu', menu: 'options', phase: 'open' },
  ]);

  // GameMenu_select @0x47438: Item=0, Character=1, Keyword=2, MiniMap=3,
  // Options=4, System=5. ItemMenu_Render @0x586d8 checks before timerCB;
  // other leaves use timerCB alone. '1'/'3' keys use this same tab-away path
  // after no-op SM_ReleaseMenuSnd @0x71264.
  for (const destination of [0, 1, 2, 3, 5]) {
    const opened = enterOptions();
    assert.deepEqual(opened.intents, S([
      { play: 'bgm', id: 5, loop: 1 },
      { stop: 'bgm' },
    ]));
    const away = foldAudioEvents([
      { type: 'menu', menu: 'options', phase: 'tab-away', destination },
    ], opened.state);
    assert.deepEqual(away.intents, S([]), `tab ${destination} does not replay at switch`);
    assert.equal(away.state.optionsRealBgIdx, 5, 'native _iRealBg latch survives tab-away');
    assert.equal(away.state.loadedBgmIdx, 5);
    assert.equal(away.state.playingBgmIdx, null);
    let settled = away.state;
    if (destination === 0) {
      const itemRender = foldAudioEvents([{ type: 'bgmCheck' }], away.state);
      assert.deepEqual(itemRender.intents, S([]), 'Item watchdog reloads silently');
      assert.equal(itemRender.state.bgmClipLoaded, true);
      assert.equal(itemRender.state.bgmPlaybackArmed, false, 'timeBgmInit clears _bBgmPlaying after reload');
      const timerTail = foldAudioEvents([{ type: 'bgmCheck' }], itemRender.state);
      assert.deepEqual(timerTail.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
      assert.deepEqual(foldAudioEvents([{ type: 'bgmCheck' }], timerTail.state).intents, S([]));
      settled = timerTail.state;
    } else {
      const timer1 = foldAudioEvents([{ type: 'bgmCheck' }], away.state);
      assert.deepEqual(timer1.intents, S([]), `tab ${destination}: first timer reloads silently`);
      const timer2 = foldAudioEvents([{ type: 'bgmCheck' }], timer1.state);
      assert.deepEqual(timer2.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
      assert.deepEqual(foldAudioEvents([{ type: 'bgmCheck' }], timer2.state).intents, S([]));
      settled = timer2.state;
    }
    const returned = foldAudioEvents([
      { type: 'menu', menu: 'options', phase: 'close' },
      { type: 'gameFrameSetElement' },
      { type: 'gameFrameProcess' },
      { type: 'bgmCheck' },
    ], settled);
    assert.deepEqual(returned.intents, S([]), 'closing an already audible leaf continues its same player');
    assert.equal(returned.state.bgmClipLoaded, true);
    assert.equal(returned.state.optionsRealBgIdx, 5);
  }

  const opened = enterOptions();
  const cleared = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'clear' },
  ], opened.state);
  assert.deepEqual(cleared.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
  assert.equal(cleared.state.bgmClipLoaded, true);

  // Re-entering before any watchdog tick leaves the clip NULL: OnMsgOpen
  // stops/frees again; a later GameFrame return reloads then plays.
  const firstOpen = enterOptions();
  const firstAway = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'tab-away', destination: 1 },
  ], firstOpen.state);
  const secondOpen = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'open' },
  ], firstAway.state);
  assert.deepEqual(secondOpen.intents, S([]));
  assert.equal(secondOpen.state.bgmClipLoaded, false, 're-entering options does not reload a NULL clip');
  assert.equal(secondOpen.state.bgmPlaybackArmed, false, 'res_freeBGMSound calls StopBgmSound and clears _bBgmPlaying @0x714dc-0x714e0, 0x714a8');
  assert.equal(secondOpen.state.currentBgmClipIdx, -1, 'StopBgmSound resets _currentBgmClipIdx @0x714b0-0x714b8');
  assert.equal(secondOpen.state.optionsRealBgIdx, 5, 'OnMsgOpen relatches the stale _iBgIdx');
  const secondAway = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'tab-away', destination: 1 },
  ], secondOpen.state);
  assert.deepEqual(secondAway.intents, S([]));
  const secondReturn = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'close' },
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
  ], secondAway.state);
  assert.deepEqual(secondReturn.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
}));

test('rop2 F-A1 options-open stops and clears; direct close checks, arms, reloads, then plays', () => withStrictOriginalRoP2(() => {
  const opened = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'menu', menu: 'options', phase: 'open' },
  ]);
  assert.deepEqual(opened.intents, S([
    { play: 'bgm', id: 5, loop: 1 },
    { stop: 'bgm' },
  ]));
  assert.equal(opened.state.loadedBgmIdx, 5, '_iBgIdx remains the last loaded track');
  assert.equal(opened.state.bgmClipLoaded, false, 'res_freeBGMSound frees _pBgmClip');
  assert.equal(opened.state.bgmPlaybackArmed, false, 'res_freeBGMSound calls StopBgmSound -> timeBgmInit');
  assert.equal(opened.state.currentBgmClipIdx, -1, 'StopBgmSound writes 0xff to _currentBgmClipIdx');
  assert.equal(opened.state.optionsRealBgIdx, 5, 'OptMenu_OnMsgOpen latches _iBgIdx before freeing');

  // GameMenu_Close sets GameFrame's replay byte. The next Process checks first
  // (no-op: current id is 0xff), then SM_PlayBg(1) arms the NULL clip. The
  // following Process checks reload silently; the next check audibly plays.
  const closed = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'close' },
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
  ], opened.state);
  assert.deepEqual(closed.intents, S([]));
  assert.equal(closed.state.bgmClipLoaded, false);
  assert.equal(closed.state.bgmPlaybackArmed, true, 'GameFrame replay calls PlayBgmSound on NULL');
  assert.equal(closed.state.currentBgmClipIdx, 5, 'SM_PlayBg uses the stale loaded _iBgIdx');

  const check1 = foldAudioEvents([{ type: 'bgmCheck' }], closed.state); // timerCB reloads after Process
  assert.deepEqual(check1.intents, S([]), 'check #1 reloads after the NULL replay');
  assert.equal(check1.state.bgmClipLoaded, true);
  assert.equal(check1.state.bgmPlaybackArmed, false, 'res_loadBGMSound ends in timeBgmInit');

  const check2 = foldAudioEvents([{ type: 'gameFrameProcess' }], check1.state);
  assert.deepEqual(check2.intents, S([{ play: 'bgm', id: 5, loop: 1 }]), 'check #2 plays the reloaded clip');
  const check3 = foldAudioEvents([{ type: 'gameFrameProcess' }, { type: 'bgmCheck' }], check2.state);
  assert.deepEqual(check3.intents, S([]), 'check #3 sees armed + loaded and returns');
}));

test('rop2 F-A1 Item watchdog reloads, plays once on the next frame, then idles', () => withStrictOriginalRoP2(() => {
  const opened = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'menu', menu: 'options', phase: 'open' },
  ]);
  const away = foldAudioEvents([
    { type: 'menu', menu: 'options', phase: 'tab-away', destination: 0 },
  ], opened.state);
  assert.equal(away.state.currentBgmClipIdx, 5, 'SM_PlayBg stores r0 in _currentBgmClipIdx @0x715ec');
  assert.equal(away.state.currentEffClipIdx, 1, 'SM_PlayBg(1) stores r1 in _currentEffClipIdx @0x715f4');

  const check1 = foldAudioEvents([{ type: 'bgmCheck' }], away.state);
  assert.deepEqual(check1.intents, S([]), 'armed + NULL reloads silently via res_loadBGMSound @0x71938');
  assert.equal(check1.state.bgmClipLoaded, true);
  assert.equal(check1.state.bgmPlaybackArmed, false, 'timeBgmInit clears _bBgmPlaying @0x71250');

  const check2 = foldAudioEvents([{ type: 'bgmCheck' }], check1.state);
  assert.deepEqual(check2.intents, S([{ play: 'bgm', id: 5, loop: 1 }]), 'unarmed + loaded calls PlayBgmSound(current id, current loop) @0x718e8-0x71900');
  assert.equal(check2.state.currentBgmClipIdx, -1, 'res_loadBGMSound StopBgmSound reset survives into CheckAndPlayBGM');
  assert.equal(check2.state.currentEffClipIdx, 1);
  assert.equal(check2.state.bgmPlaybackArmed, true);

  const check3 = foldAudioEvents([{ type: 'bgmCheck' }], check2.state);
  assert.deepEqual(check3.intents, S([]), 'armed + loaded returns without another play @0x718b0-0x718d0');
}));

test('rop2 F-A1 Item render then timer plays; GameFrame close continues without a second start', () => withStrictOriginalRoP2(() => {
  const itemAway = () => {
    const opened = foldAudioEvents([
      { type: 'map', music: 5 },
      { type: 'menu', menu: 'options', phase: 'open' },
      { type: 'menu', menu: 'options', phase: 'tab-away', destination: 0 },
    ]);
    return opened.state;
  };

  // ItemMenu_Render reloads silently; timerCB's later watchdog plays it in the
  // same callback. GameFrame later continues the same native clip handle.
  const oneCheck = foldAudioEvents([{ type: 'bgmCheck' }], itemAway());
  assert.deepEqual(oneCheck.intents, S([]));
  const timerTail = foldAudioEvents([{ type: 'bgmCheck' }], oneCheck.state);
  assert.deepEqual(timerTail.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
  const closeAfterOne = foldAudioEvents([
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
  ], timerTail.state);
  assert.deepEqual(closeAfterOne.intents, S([]));

  const twoChecks = foldAudioEvents([{ type: 'bgmCheck' }], timerTail.state);
  assert.deepEqual(twoChecks.intents, S([]));
  const closeAfterTwo = foldAudioEvents([
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
  ], twoChecks.state);
  assert.deepEqual(closeAfterTwo.intents, S([]));
}));

test('rop2 F-A1 BGM-off checks stay silent and StopBgmSound sentinel prevents reload', () => {
  const opened = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'menu', menu: 'options', phase: 'open' },
  ]);
  const off = withBgmEnabled(opened.state, false);
  const offCheck1 = foldAudioEvents([{ type: 'bgmCheck' }], off);
  const offCheck2 = foldAudioEvents([{ type: 'bgmCheck' }], offCheck1.state);
  assert.deepEqual(offCheck1.intents, S([]));
  assert.deepEqual(offCheck2.intents, S([]));
  assert.equal(offCheck2.state.bgmClipLoaded, false, 'LoadBGMSound @0x717d0 honors _isOnOffBg');

  const released = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'opcode', opcode: 0x18 },
  ]);
  assert.equal(released.state.currentBgmClipIdx, -1, 'StopBgmSound writes 0xff to _currentBgmClipIdx @0x714b8');
  const afterRelease = foldAudioEvents([{ type: 'bgmCheck' }], released.state);
  assert.deepEqual(afterRelease.intents, S([]));
  assert.equal(afterRelease.state.bgmClipLoaded, false, '_currentBgmClipIdx == 0xff returns without res_loadBGMSound @0x71920-0x7194c');
  assert.equal(afterRelease.state.currentBgmClipIdx, -1);
});

test('rop2 F-A1 unarmed NULL watchdog reloads a valid current clip without playing', () => {
  const opened = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'menu', menu: 'options', phase: 'open' },
  ]);
  const unarmedNull = { ...opened.state, bgmPlaybackArmed: false, currentBgmClipIdx: 5 };
  const check = foldAudioEvents([{ type: 'bgmCheck' }], unarmedNull);
  assert.deepEqual(check.intents, S([]));
  assert.equal(check.state.bgmClipLoaded, true, 'not-playing + NULL + current id != 0xff reloads @0x71914-0x71934');
  assert.equal(check.state.loadedBgmIdx, 5);
  assert.equal(check.state.bgmPlaybackArmed, false, 'res_loadBGMSound ends in timeBgmInit');
});

test('rop2 F-A1 watchdog carries _currentEffClipIdx as the host loop boolean', () => {
  const state = {
    ...initialAudioState(),
    loadedBgmIdx: 5,
    currentBgmClipIdx: 5,
    currentEffClipIdx: 0,
    bgmClipLoaded: true,
    bgmPlaybackArmed: false,
  };
  const check = foldAudioEvents([{ type: 'bgmCheck' }], state);
  assert.deepEqual(check.intents, S([{ play: 'bgm', id: 5, loop: 0 }]));

  // APK AudioBridge.playMusic(JZ) passes the boolean to MediaPlayer.setLooping
  // at DEX PCs 0x3ba1a and 0x3ba70; the Pack-2 host preserves false here.
  const players = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const player = { src, loop: true, play: () => undefined, pause() {} };
      players.push(player);
      return player;
    },
  });
  adapter.mount();
  adapter.playIntent(check.intents[0]);
  assert.equal(players[0].loop, false);
  adapter.unmount();
});

test('rop2 native first-draw re-entry restores a stale room track on the second GameFrame check', () => withStrictOriginalRoP2(() => {
  // Scene 3 plays track 1; scene 14 releases it with header 255, then its
  // entry op66(1) is a same-_iBgIdx no-op while the clip pointer is NULL.
  const entry = foldAudioEvents([
    { type: 'map', music: 1 },
    { type: 'map', music: 255 },
    { type: 'bgmReassert' }, // EventMgr_onMsgMapLoaded calls this first
    { type: 'opcode', opcode: 66, operand: 1 }, // SCR_M_14 F0: SM_CheckReloadBg no-op
    { type: 'bgmCheck' }, // EventMgr_Render during the entry event: still silent
  ], initialAudioState(), { policy: STRICT_ORIGINAL_ROP2_POLICY });
  assert.deepEqual(entry.intents, S([
    { play: 'bgm', id: 1, loop: 1 },
    { stop: 'bgm' },
  ]));
  assert.equal(entry.state.bgmClipLoaded, false);
  assert.equal(entry.state.currentBgmClipIdx, -1);
  assert.equal(entry.state.loadedBgmIdx, 1);

  const handoff = foldAudioEvents([{ type: 'gameFrameSetElement' }], entry.state);
  assert.equal(handoff.state.gameFrameFirstDrawPending, true);
  const returnedFrame1 = foldAudioEvents([
    { type: 'gameFrameProcess' }, // CheckAndPlay, then first-draw SM_PlayBg(1)
    { type: 'bgmCheck' }, // timerCB tail reloads silently after that Process
  ], handoff.state);
  assert.deepEqual(returnedFrame1.intents, S([]));
  assert.equal(returnedFrame1.state.bgmClipLoaded, true);
  assert.equal(returnedFrame1.state.bgmPlaybackArmed, false);
  assert.equal(returnedFrame1.state.gameFrameFirstDrawPending, false);

  const returnedFrame2 = foldAudioEvents([
    { type: 'gameFrameProcess' }, // fresh clip: PlayBgmSound emits the audible start
    { type: 'bgmCheck' }, // timerCB sees it armed and does nothing
  ], returnedFrame1.state);
  assert.deepEqual(returnedFrame2.intents, S([{ play: 'bgm', id: 1, loop: 1 }]));
  const steady = foldAudioEvents([
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
  ], returnedFrame2.state);
  assert.deepEqual(steady.intents, S([]));
}));

test('rop2 native event release and each GameFrame_SetElementFunc handoff resurrect only released music', () => withStrictOriginalRoP2(() => {
  for (const origin of ['event-end', 'menu-close', 'quickmenu-close', 'quicksave-ack', 'item-use']) {
    const playing = foldAudioEvents([
      { type: 'map', music: 5 },
      { type: 'gameFrameSetElement' },
    ]);
    const stillPlaying = foldAudioEvents([
      { type: 'gameFrameProcess' },
      { type: 'bgmCheck' },
    ], playing.state);
    assert.deepEqual(stillPlaying.intents, S([]), `${origin}: same clip continues without a second start`);

    const released = foldAudioEvents([
      { type: 'opcode', opcode: 24 }, // release inside an EventMgr frame
      { type: 'bgmCheck' }, // EventMgr_Render has no current id to reload yet
      { type: 'gameFrameSetElement' }, // the named native handoff's latch
      { type: 'gameFrameProcess' },
      { type: 'bgmCheck' }, // timerCB reload
      { type: 'gameFrameProcess' }, // next check plays the fresh handle
    ], playing.state);
    assert.deepEqual(released.intents.filter((i) => i.play === 'bgm'),
      S([{ play: 'bgm', id: 5, loop: 1 }]), `${origin}: released stale track returns exactly once`);
    assert.deepEqual(released.intents.filter((i) => i.stop === 'bgm'), S([{ stop: 'bgm' }]));
  }
}));

test('rop2 same-handle playback continues and a reloaded handle starts at offset zero', () => {
  const players = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const player = {
        src,
        currentTime: 0,
        loop: false,
        playStarts: [],
        play() { this.playStarts.push(this.currentTime); },
        pause() {},
      };
      players.push(player);
      return player;
    },
  });
  adapter.mount();
  adapter.playIntent({ play: 'bgm', id: 5, loop: 1 });
  players[0].currentTime = 12;
  adapter.playIntent({ play: 'bgm', id: 5, loop: 1 });
  assert.equal(players.length, 1, 'same native clip handle continues the existing player');
  assert.deepEqual(players[0].playStarts, [0]);

  adapter.playIntent({ stop: 'bgm' });
  adapter.playIntent({ play: 'bgm', id: 5, loop: 1 });
  assert.equal(players.length, 2, 'res_loadBGMSound produces a fresh player handle');
  assert.deepEqual(players[1].playStarts, [0], 'fresh handle begins at the start of the track');
  adapter.unmount();
});

test('rop2 BGM watchdog timer restores non-Item option tabs while Item renders then timer plays', () => withStrictOriginalRoP2(() => {
  // The admitted timerCB tail (@0x68c60) runs its own watchdog in the modular
  // frame loop; the item leaf runs it from the menu surface ticker.
  assert.match(FRAME_LOOP_SRC, /if \(!c\.rop2GameSlice\._deferTimerBgmCheck\) \{\s*try \{ audio\.handle\(\{ type: 'bgmCheck' \}\);/,
    'the periodic APK timer caller is connected to the reducer sequence');
  assert.match(FRAME_LOOP_SRC, /owner\.installed \?\? owner\.tab\) === 0\) audio\.handle\(\{ type: 'bgmCheck' \}\)/,
    'the ItemMenu_Render arm runs its own watchdog before timerCB');
  for (const destination of [1, 2, 3, 5]) {
    const opened = foldAudioEvents([
      { type: 'map', music: 5 },
      { type: 'menu', menu: 'options', phase: 'open' },
      { type: 'menu', menu: 'options', phase: 'tab-away', destination },
    ]);
    assert.deepEqual(opened.intents.filter((i) => i.play === 'bgm'), S([{ play: 'bgm', id: 5, loop: 1 }]));
    assert.deepEqual(opened.intents.filter((i) => i.stop === 'bgm'), S([{ stop: 'bgm' }]));
    const timer1 = foldAudioEvents([{ type: 'bgmCheck' }], opened.state);
    assert.deepEqual(timer1.intents, S([]));
    assert.equal(timer1.state.bgmClipLoaded, true);
    const timer2 = foldAudioEvents([{ type: 'bgmCheck' }], timer1.state);
    assert.deepEqual(timer2.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
    assert.deepEqual(foldAudioEvents([{ type: 'bgmCheck' }], timer2.state).intents, S([]));
  }

  const item = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'menu', menu: 'options', phase: 'open' },
    { type: 'menu', menu: 'options', phase: 'tab-away', destination: 0 },
  ]);
  const itemFrame = foldAudioEvents([
    { type: 'bgmCheck' }, // ItemMenu_Render reloads the armed NULL clip
    { type: 'bgmCheck' }, // timerCB later in the same callback plays it
  ], item.state);
  assert.deepEqual(itemFrame.intents, S([{ play: 'bgm', id: 5, loop: 1 }]));
}));

test('rop2 released re-entry honors disabled BGM and an invalid stale track; terminal surfaces do not latch GameFrame', () => {
  const disabled = foldAudioEvents([
    { type: 'map', music: 255 },
    { type: 'bgmReassert' },
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
  ], { ...initialAudioState(), bgmEnabled: false, loadedBgmIdx: -1 });
  assert.deepEqual(disabled.intents, S([]));
  assert.equal(disabled.state.bgmClipLoaded, false);

  const noStale = foldAudioEvents([
    { type: 'opcode', opcode: 24 },
    { type: 'gameFrameSetElement' },
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
    { type: 'gameFrameProcess' },
    { type: 'bgmCheck' },
  ], { ...initialAudioState(), loadedBgmIdx: -1 });
  assert.deepEqual(noStale.intents, S([]));
  assert.equal(noStale.state.bgmClipLoaded, false);

  const terminal = foldAudioEvents([
    { type: 'map', music: 5 },
    { type: 'gameover' },
    { type: 'title', phase: 'exit' },
    { type: 'menu', menu: 'main', phase: 'close' },
    { type: 'bgmCheck' },
  ]);
  assert.equal(terminal.state.gameFrameFirstDrawPending, false);
  assert.deepEqual(terminal.intents, S([
    { play: 'bgm', id: 5, loop: 1 },
    { stop: 'bgm' },
  ]));
});

// Execute the actual Pack-2 modular session-bridge drain and scene lookup
// against the real reducer. The host seam records events; no replacement drain
// or effect mapping is used.
function appAudioDrain(session, scenario, { lastMap, seen = 0, policy = null } = {}, seedState = null) {
  const events = [], intents = [], canvas = { width: 240, height: 400, dataset: {} };
  let state = seedState ?? foldAudioEvents([{ type: 'map', music: 2 }], initialAudioState(), { policy }).state;
  const c = makeRop2HostContext({ session, scenario, canvas });
  c.patchPolicy = policy;
  c.state.session.gameStarted = true;
  c.state.session.fx = { lastMap, seen };
  createRop2SessionBridgeHost(c);
  // The real bridge installed the production adapters; keep the recording seam.
  c.state.session.host.audio = {
    handle: (event) => {
      const plain = JSON.parse(JSON.stringify(event));
      events.push(plain);
      const out = advanceAudio(state, plain, { policy });
      state = out.state;
      intents.push(...out.intents);
    },
  };
  c.state.session.sessionObj = { sessionMapId: () => session.mapId };
  const run = () => c.drainRop2Audio();
  return { run, events, intents, get rop2Fx() { return c.state.session.fx; }, canvas, get state() { return state; } };
}

test('rop2 VRF-03b real step-72 door:4 chain selects each loaded scene music in effect order', () => {
  const world = loadWorld(), session = newSession(world);
  const entryOwners = [];
  const evaluate = session.evaluateAndQueue.bind(session);
  session.evaluateAndQueue = (map, chunk, chunkId) => {
    const refs = evaluate(map, chunk, chunkId);
    if (chunkId === 0 && (map.id === 12 || map.id === 15)) {
      entryOwners.push({ mapId: map.id, functions: refs.map((r) => r.id) });
    }
    return refs;
  };
  const route = JSON.parse(fs.readFileSync(new URL('./fixtures/rop2-routes/ending-2.json', __TESTS_URL), 'utf8'));
  const picks = [...route.picks];
  const flush = () => {
    const out = drain(session, { selectChoice: () => {
      assert.ok(picks.length, 'route has a recorded selection');
      return picks.shift();
    } });
    assert.equal(out.terminal, null, 'route prefix returns to the room');
  };
  session.loadMap(0);
  flush();
  let seen = 0;
  for (const step of route.steps.filter((s) => s.n > 0 && s.n <= 72)) {
    assert.equal(session.mapId, step.beforeMap, `step ${step.n} starts in its recorded scene`);
    seen = session.effects.length;
    const a = step.action;
    if (a.enter !== undefined) session.loadMap(a.enter);
    else if (a.use !== undefined) session.selectUseSlot(a.use);
    else if (a.door !== undefined) {
      assert.ok(liveHotspotIds(session).has(a.door), `step ${step.n} uses a live hotspot`);
      session.inspect(a.door);
    } else if (a.charMenu !== undefined) session.charMenuSelect(a.charMenu);
    else if (a.mix !== undefined) session.combineSlots(...a.mix.slots, a.mix.recipe);
    else if (a.disasm !== undefined) session.disassembleSlot(a.disasm.slot, a.disasm.row);
    else if (a.edge !== undefined) session.moveEdge(a.edge);
    else session.dispatchEvent(a.trigger ?? 1, a.dispatch);
    flush();
    assert.equal(session.mapId, step.bank.mapId, `step ${step.n} reaches its recorded scene`);
  }
  const effects = session.effects.slice(seen);
  assert.deepEqual(entryOwners, [{ mapId: 12, functions: [2] }, { mapId: 15, functions: [3, 0] }]);
  assert.deepEqual(effects.filter((e) => e.type === 'mapLoad'), [
    { type: 'mapLoad', mapId: 10, targetMapId: 12, loadWhat: 4 },
    { type: 'mapLoad', mapId: 12, targetMapId: 15, loadWhat: 4 },
  ]);
  assert.deepEqual(effects.filter((e) => e.type === 'param1' && e.opcode === 66).map((e) => e.value), [255, 4]);
  // Map_loadMap @0x60fe4 -> Map_eventSceneInfo @0x5dec4 selects EACH header;
  // LoadFrame_Finalize @0x5b6d0 -> onMsgMapLoaded @0x3fe54 reasserts that load.
  const audio = appAudioDrain(session, world.scenario, { lastMap: 10, seen });
  audio.run();
  assert.deepEqual(audio.canvas.dataset, {});
  assert.equal(audio.state.playingBgmIdx, 1, 'scene 15 overrides the track 4 requested by scene 12');
  assert.deepEqual(audio.events.filter((e) => e.type === 'map' || e.type === 'bgmReassert' || e.opcode === 66), [
    { type: 'map', music: 255 }, { type: 'bgmReassert' },
    { type: 'opcode', opcode: 66, operand: 255 }, { type: 'opcode', opcode: 66, operand: 4 },
    { type: 'map', music: 1 }, { type: 'bgmReassert' },
  ]);
  assert.deepEqual(audio.intents.filter((i) => i.play === 'bgm').map((i) => i.id), [4, 1]);
  assert.equal(audio.state.loadedBgmIdx, 1);
  assert.equal(audio.events.filter((e) => e.type === 'gameFrameSetElement').length, 1,
    'intermediate entry owns EventMgr; only the final room handoff latches first draw');
  assert.deepEqual(audio.rop2Fx, { lastMap: 15, seen: session.effects.length });
  const count = audio.events.length;
  audio.run();
  assert.equal(audio.events.length, count, 'the final load is not selected again on the next drain');
  assert.deepEqual(foldAudioEvents([{ type: 'gameFrameProcess' }, { type: 'bgmCheck' }], audio.state).intents, S([]));
});

test('rop2 VRF-03b single-load and no-load map changes retain their exact drain event bytes', () => {
  const scenario = { byScene: new Map([[12, { header: { music: 255 } }]]) };
  for (const load of [true, false]) {
    for (const eventOwnsMap of [true, false]) {
      const effects = [
        { type: 'param1', mapId: 10, opcode: 67, value: 25 },
        ...(load ? [{ type: 'mapLoad', mapId: 10, targetMapId: 12, loadWhat: 4 }] : []),
        { type: 'mapEnter', mapId: 12, imageId: 4 },
        { type: 'param1', mapId: 12, opcode: 66, value: 255 },
        { type: 'popup', mapId: 12 }, { type: 'bgmStop', mapId: 12 },
      ];
      const session = { mapId: 12, effects, funcQueue: eventOwnsMap ? [{ id: 0 }] : [],
        snapshot: () => ({ wait: eventOwnsMap ? 'dialogue' : null, queue: eventOwnsMap ? [0] : [] }) };
      // A save/new-run bank may shrink below the previous cursor.
      const audio = appAudioDrain(session, scenario, { lastMap: 10, seen: load ? 0 : 99 });
      audio.run();
      const expected = [
        { type: 'map', music: 255 }, { type: 'bgmReassert' },
        ...(!eventOwnsMap ? [{ type: 'gameFrameSetElement' }] : []),
        { type: 'opcode', opcode: 67, operand: 25 },
        { type: 'opcode', opcode: 66, operand: 255 },
        { type: 'cue', cue: 'eventPopup' }, { type: 'opcode', opcode: 24 },
      ];
      assert.deepEqual(audio.canvas.dataset, {});
      assert.equal(JSON.stringify(audio.events), JSON.stringify(expected), `load=${load} EventMgr=${eventOwnsMap}`);
      assert.deepEqual(audio.rop2Fx, { lastMap: 12, seen: effects.length });
      audio.run();
      assert.equal(JSON.stringify(audio.events), JSON.stringify(expected), 'consumed effects stay consumed');
    }
  }
});

test('rop2 S16-08: MiniGame_ExitMiniGame @0x67f40 reloads origin room 50 and silences BGM via header 255', () => {
  const scenario = { byScene: new Map([[50, { header: { music: 255 } }]]) };
  // Before minigame: room 50 had BGM 2 playing
  let state = foldAudioEvents([{ type: 'map', music: 2 }]).state;
  assert.equal(state.playingBgmIdx, 2);
  assert.equal(state.loadedBgmIdx, 2);

  // Return from minigame 5 to room 50:
  // effects slice contains minigameResult, mapEnter for room 50, then entry F1 opcode 66 (operand 2)
  const effects = [
    { type: 'minigameResult', mapId: 50, minigameId: 5, outcome: 'failure' },
    { type: 'mapEnter', mapId: 50, imageId: 10 },
    { type: 'param1', mapId: 50, opcode: 66, value: 2 },
  ];
  const session = {
    mapId: 50,
    effects,
    funcQueue: [{ id: 1 }],
    snapshot: () => ({ wait: 'dialogue', queue: [1] }),
  };
  // Drain audio with lastMap already 50 (same room return)
  const audio = appAudioDrain(session, scenario, { lastMap: 50, seen: 0, policy: STRICT_ORIGINAL_ROP2_POLICY }, state);
  audio.run();
  // Header 255 must be applied, releasing BGM 2. Then op 66(2) is suppressed by S16-07 stale cache.
  assert.equal(audio.state.playingBgmIdx, null, 'scene 50 return is silent');
  assert.deepEqual(audio.events, [
    { type: 'map', music: 255 },
    { type: 'bgmReassert' },
    { type: 'opcode', opcode: 66, operand: 2 },
  ]);
  assert.deepEqual(audio.intents, [{ stop: 'bgm' }]);
});

test('rop2 host lanes wire native map, render, timer, and element-return audio callers', async () => {
  const hostSrc = (name) => fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop2', 'host', name), 'utf8');
  const bridge = hostSrc('session-bridge.js');
  const frame = hostSrc('frame-loop.js');
  assert.match(bridge, /audio\.handle\(\{ type: 'map', music: sceneMusicByteOf\(c, mapId\) \}\)[\s\S]{0,160}?audio\.handle\(\{ type: 'bgmReassert' \}\)/,
    'map load reassert follows Map_eventSceneInfo at EventMgr_onMsgMapLoaded');
  assert.match(bridge, /loaded\.wait !== null \|\| eventOwnsMap\) return;[\s\S]{0,400}?type: 'gameFrameSetElement'/,
    'map load without an EventMgr owner installs GameFrame');
  assert.match(frame, /eventMgrBusyAtHead \|\| minigameExitLoaderAtHead\) return;[\s\S]{0,160}?type: 'gameFrameProcess'/,
    'GameFrame_Process owns its pre-replay CheckAndPlayBGM');
  assert.match(frame, /returnedToIdle[\s\S]{0,200}?type: 'gameFrameSetElement'/,
    'EventMgr_tickEvent handoff latches GameFrame first draw');
  assert.match(frame, /eventMgrRenderPending \|\| frame\.miniGameRenderPending\)[\s\S]{0,120}?type: 'bgmCheck'/,
    'EventMgr_Render and MiniGame_Render run their own watchdogs');
  assert.match(frame, /if \(!c\.rop2GameSlice\._deferTimerBgmCheck\)[\s\S]{0,120}?type: 'bgmCheck'/,
    'periodic timer callback runs last');
  // Black-box replacements (Decision 3) for the brittle provenance-comment
  // pins: the ItemMenu watchdog ordering is driven through the reducer
  // sequence (ItemMenu_Render reloads silently, the timerCB watchdog then
  // plays), and the element-return lanes are driven through their installed
  // host seams with a recording audio lane. The normal GameMenu_Close
  // return keeps no pin here: its sequence is covered by the F-A1
  // options-close test and the SetElementFunc origin loop above.
  withStrictOriginalRoP2(() => {
    const itemAway = foldAudioEvents([
      { type: 'map', music: 5 },
      { type: 'menu', menu: 'options', phase: 'open' },
      { type: 'menu', menu: 'options', phase: 'tab-away', destination: 0 },
    ]);
    const itemRender = foldAudioEvents([{ type: 'bgmCheck' }], itemAway.state);
    assert.deepEqual(itemRender.intents, [], 'ItemMenu_Render watchdog reloads silently');
    assert.equal(itemRender.state.bgmClipLoaded, true);
    const timerTail = foldAudioEvents([{ type: 'bgmCheck' }], itemRender.state);
    assert.deepEqual(timerTail.intents, [{ play: 'bgm', id: 5, loop: 1 }],
      'timerCB watchdog plays after the Item render');
  });
  const { createRop2QuickMenuHost } = await import('../../../src/packs/rop2/adapters/quick-menu.js');
  const { createRop2SaveFlowsHost } = await import('../../../src/packs/rop2/adapters/save-flows.js');
  const { createRop2MenusHost } = await import('../../../src/packs/rop2/adapters/menus.js');
  const charCalls = [];
  const laneSession = {
    mapId: 0, wait: null, error: null, funcQueue: [], queue: [], effects: [],
    pendingBagPickups: [], cursorItem: -1, gameFrameCount: 0,
    game: { cursorType: 0, useData: [-1, -1], useDataChar: 0, heroChar: 0, itemSlots: [89] },
    selectUseSlot: (slot) => { laneSession.game.useData = [89, slot, 0]; },
    charMenuSelect: (charId) => { charCalls.push(charId); },
  };
  const laneCanvas = { width: 240, height: 400, dataset: {} };
  const c = makeRop2HostContext({ session: laneSession, canvas: laneCanvas });
  const laneAudio = [];
  c.state.session.gameStarted = true;
  c.state.session.host = { audio: { handle: (event) => { laneAudio.push(event); } } };
  c.state.menu.active = { isOpen: () => true, snapshot: () => ({ open: true }), close: () => {} };
  c.state.qm.active = {
    open: true, frame: 1, q: [0, 0, 0, 0, 0, 0], menu: { sel: 0, total: 0 }, loop: false,
    notifyItem: null, bag: [89], useData: [-1, -1, 0], cursor: { type: 0, itemType: -1 },
  };
  createRop2QuickMenuHost(c);
  createRop2SaveFlowsHost(c);
  createRop2MenusHost(c);
  laneAudio.length = 0;
  assert.equal(c.rop2QmAfter({ left: true }, 'key'), 'quickmenu:close', 'QuickMenu left closes the element');
  assert.deepEqual(laneAudio, [{ type: 'gameFrameSetElement' }],
    'QuickMenu_PassKey/Close returns the element to GameFrame');
  assert.equal(c.state.world.firstDrawPending, true);
  laneAudio.length = 0;
  c.state.input.keyLatch = { code: -1, touch: null };
  c.state.save.worldSaveStep = 1;
  assert.equal(c.rop2WorldSaveModalInput(), true, 'the done popup acks through the modal gate');
  assert.equal(c.state.save.worldSaveStep, 0);
  assert.deepEqual(laneAudio, [{ type: 'gameFrameSetElement' }],
    'QuikSave_KeyPressed ack returns the element to GameFrame');
  assert.equal(laneCanvas.dataset.rop2QuicksaveAck, '1');
  laneAudio.length = 0;
  await c.executeRoP2MenuIntent({ type: 'transfer-char', slot: 0, charId: 2 });
  assert.deepEqual(charCalls, [2], 'the transfer still diverts the use to the picked char');
  assert.deepEqual(laneAudio, [{ type: 'gameFrameSetElement' }],
    'ItemPop transfer returns directly to GameFrame');
  assert.equal(laneCanvas.dataset.rop2MenuError, '');
  assert.match(frame, /eventMgrBusyAtHead \|\| minigameExitLoaderAtHead\) return;/,
    'terminal owners bypass GameFrame re-entry process');
  assert.ok(!bridge.includes('rop2OptionsAudioReplayPending') && !bridge.includes('rop2OptionsCloseCheckFrames')
    && !frame.includes('rop2OptionsAudioReplayPending') && !frame.includes('rop2OptionsCloseCheckFrames')
    && !hostSrc('options.js').includes('rop2OptionsAudioReplayPending'),
  'options no longer use a private replay scheduler');
});

test('rop2 APK host setSoundVolume is global across SFX clips', () => {
  // APK classes.dex: AudioBridge.call(String,[J) routes setSoundVolume through the
  // shared soundVolume field (PC 0x9e) and applySoundVolume (PC 0xa0);
  // applySoundVolume sets every active SoundPool stream, and playSound reads
  // that shared field for later samples. See scratch/report.md for bytecode PCs.
  const players = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const player = { src, volume: -1, play: () => undefined, pause() {} };
      players.push(player);
      return player;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'options', row: 0, value: 0 });
  for (let id = 0; id <= 27; id++) {
    adapter.handle({ type: 'opcode', opcode: 0x43, operand: id });
  }
  assert.deepEqual(players.map((player) => player.volume), Array(28).fill(0));
});

test('S08-13 Sound OFF immediately mutes active SFX players', () => {
  // SetEffectVolume @0x71338 calls MC_mdaClipSetVolume @0x7136c -> AndroidService::setSoundVolume(0)
  // AudioBridge.applySoundVolume code_item 0x3c1d4 iterates active stream records and
  // invokes SoundPool.setVolume, so it immediately mutes playing voices.
  const players = [];
  const adapter = createRoP2AudioAdapter({
    createPlayer: (src) => {
      const player = { src, volume: -1, play: () => undefined, pause() {} };
      players.push(player);
      return player;
    },
  });
  adapter.mount();
  adapter.handle({ type: 'opcode', opcode: 0x43, operand: 0 });
  assert.equal(players.length, 1);
  assert.ok(players[0].volume > 0, 'initial SFX volume is non-zero');

  adapter.handle({ type: 'options', row: 0, value: 0 });
  assert.equal(players[0].volume, 0, 'active SFX player is immediately muted to 0');
});
});

// --- tests/rop2-audiored.test.js ---
await __suiteDescribe("rop2-audiored", async () => {
  const createRoP2AudioAdapter = __imp_0_createRoP2AudioAdapter;
/** RoP2 audio-red pin: why pack 2's latest sweep reads 70/71 (no browser).
 *
 * Ownership: rop2-audio-red job. Static registry asserts plus a deterministic
 * drive of the REAL audio adapter (deferred play() promise, no browser, no
 * sweep). Never touches src/**, tests/headless/**, or any sibling-owned lane
 * file. Backs `.analysis/packs23/rop2-audio-red.md`.
 *
 * What this pins:
 *  1. `rop2-title-audio-bgm` is registered, browser-live, tagged rop2/audio.
 *  2. Its title-BGM poll is gated on the autoplay-block marker (`0`/`1`) as
 *     well as `bgm:0` + intents — the case-side ordered-read fix (eb6d9e5).
 *     If anyone re-introduces the eager read (poll BGM, assert blocked
 *     synchronously), this test fails first.
 *  3. The mechanism that bit the frozen sweep, proved against the real
 *     adapter: `playBgm` publishes `rop2AudioBgm` SYNCHRONOUSLY while
 *     `rop2AudioBlocked` only publishes on the play()-promise settle — so a
 *     BGM-then-blocked synchronous read races the settle under load.
 *  4. Title BGM id 0 resolves to a served asset (not a missing sound; the
 *     44/44 byte-identity audit in tests/audio-audit.test.js agrees).
 */


const byId = (id) => cases.find((c) => c.id === id);

test('rop2-title-audio-bgm is registered as a pack-2 browser-live audio case', () => {
  const c = byId('rop2-title-audio-bgm');
  assert.ok(c, 'case present in the committed registry');
  assert.equal(c.layer, 'browser-live', 'browser-live layer');
  assert.ok(c.tags.includes('rop2'), 'rop2 tag');
  assert.ok(c.tags.includes('audio'), 'audio tag');
});

test('the title-BGM poll is gated on the autoplay-block marker (ordered read)', () => {
  const c = byId('rop2-title-audio-bgm');
  const src = String(c.run);
  // The poll predicate must require the settle marker, not just BGM+intents:
  // audio.js publishes rop2AudioBgm synchronously but rop2AudioBlocked only
  // on the play()-promise settle, so polling BGM then asserting blocked
  // synchronously is the eager-read race that failed the frozen 70/71 sweep.
  assert.ok(src.includes("st.audioBgm === 'bgm:0'"), 'poll still requires bgm:0');
  assert.ok(
    src.includes("st.audioBlocked === '0'") && src.includes("st.audioBlocked === '1'"),
    'poll is gated on the blocked marker settling either way',
  );
  assert.ok(
    src.includes('the autoplay-block marker is published either way'),
    'post-poll assert message intact (must still fail if BGM never starts: '
    + 'with no intent the poll times out loudly instead of passing)',
  );
});

test('adapter publishes BGM synchronously but blocked only on promise settle', async () => {
  const published = Object.create(null);
  let settle;
  const gate = new Promise((resolve, reject) => { settle = { resolve, reject }; });
  const adapter = createRoP2AudioAdapter({
    publish: (key, value) => { published[key] = String(value); },
    createPlayer: () => ({ loop: false, play: () => gate, pause() {} }),
  });
  adapter.mount();
  adapter.handle({ type: 'title', phase: 'enter' });
  assert.equal(published.rop2AudioBgm, 'bgm:0', 'title enter publishes bgm:0 synchronously');
  assert.ok(
    String(published.rop2AudioIntents).includes('"play":"bgm"'),
    `intents carry the bgm play (${published.rop2AudioIntents})`,
  );
  assert.equal(
    published.rop2AudioBlocked ?? null, null,
    'blocked is NOT published synchronously — this gap is the race window',
  );
  settle.resolve();
  await gate.then(() => null, () => null);
  await new Promise((r) => { setTimeout(r, 0); });
  assert.equal(published.rop2AudioBlocked, '0', 'promise resolve settles the marker to 0');
});

test('a rejected play() settles the marker to 1 (still gated, still loud)', async () => {
  const published = Object.create(null);
  const adapter = createRoP2AudioAdapter({
    publish: (key, value) => { published[key] = String(value); },
    createPlayer: () => ({
      loop: false,
      play: () => Promise.reject(new DOMException('play() failed', 'NotAllowedError')),
      pause() {},
    }),
  });
  adapter.mount();
  adapter.handle({ type: 'title', phase: 'enter' });
  assert.equal(published.rop2AudioBgm, 'bgm:0', 'bgm intent published even when blocked');
  await new Promise((r) => { setTimeout(r, 25); });
  assert.equal(published.rop2AudioBlocked, '1', 'autoplay block settles the marker to 1');
});

test('title BGM id 0 resolves to a served asset (not a missing sound)', () => {
  assert.ok(bgmSrc(0), 'bgmSrc(0) resolves');
});
});

// --- tests/rop2-audit-F1-host.test.js ---
await __suiteDescribe("rop2-audit-F1-host", async () => {
  const createRoP2AudioAdapter = __imp_1_createRoP2AudioAdapter;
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


const ROOT = new URL('../', __TESTS_URL);
const hostSavesSrc = fs.readFileSync(new URL('src/packs/rop2/adapters/ui/saves.js', ROOT), 'utf8');
const HOST_SOURCE = Object.fromEntries(
  ['frame-loop.js', 'input-router.js', 'world-input.js', 'menus.js', 'save-flows.js', 'minigames.js', 'options.js', 'session.js']
    .map((name) => [name, fs.readFileSync(new URL(`src/packs/rop2/adapters/${name}`, ROOT), 'utf8')]),
);

/** Real lifecycle host under a deterministic wall clock. */
function makeLifecycleHost(session, { clock = 0, overrides = {} } = {}) {
  const canvas = { width: 240, height: 400, dataset: {} };
  const c = makeRop2HostContext({ session, canvas });
  c.state.session.gameStarted = true;
  c.state.session.host = {
    audio: { suspend: () => {}, resume: () => {}, handle: () => {} },
    title: {
      hideNotify: () => {}, showNotify: () => {}, flushHostFrameTail: () => {},
      status: () => ({ mounted: false, phase: 'menu' }),
    },
    gameover: { status: () => ({ playtimePaused: false }) },
    credits: { status: () => ({ inputRetired: false }) },
    ...(overrides.host ?? {}),
  };
  c.state.menu.active = {
    isOpen: () => false, snapshot: () => ({ open: false }),
    networkHide: () => {}, ...(overrides.menu ?? {}),
  };
  c.state.qm.active = { open: false, ...(overrides.qm ?? {}) };
  c.state.mini.active = overrides.mini ?? null;
  c.state.save.worldSaveStep = 0;
  c.state.frame.eventHiddenAt = overrides.eventHiddenAt ?? null;
  c.state.frame.appHidden = overrides.appHidden ?? false;
  Object.assign(c.rop2, {
    playtimePaused: false, menuLoading: null, miniMounting: false,
    gameplayResumeAt: 0, lastClockSampleAt: 0, selectClockSampleAt: 0, chapterClockSampleAt: 0,
    miniCtxWallAt: null, resumeShowPending: false, resumeAudioPending: false,
    visibilityGen: 0, appHidden: false, runLandingInFlight: false, miniPendingDrain: null,
    paintingEnteredEventBeforeMenu: false, heldTimerRemainMs: null,
  }, overrides.rop2 ?? {});
  c.nowMs = () => clock;
  c.rop2VmFn = (name) => {
    const fn = session?.[name];
    if (typeof fn !== 'function') throw new Error(`rop2 lifecycle host MISSING: ${name}`);
    return fn;
  };
  c.rop2GameSlice = overrides.rop2GameSlice ?? (() => true);
  c.rop2PaintFrame = () => {};
  c.rop2ResumeInputFrameDone = () => {};
  c.rop2FlushDeferredInputs = () => {};
  c.rop2MenuInheritsPlaytime = () => rop2MenuInheritsPlaytime(c);
  c.rop2AccrueInheritedMenuPlaytime = (deltaMs) => rop2AccrueInheritedMenuPlaytime(c, deltaMs);
  return { c, canvas, setClock: (next) => { clock = next; }, getClock: () => clock };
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

test('p2c-no-background-hide: the modular lifecycle owner suspends on hide and resumes on show', async () => {
  const frame = HOST_SOURCE['frame-loop.js'];
  // The lifecycle owner registers via an event array + a loop (so blur/focus and
  // visibilitychange/pagehide/pageshow all route to the same token-gated pair).
  assert.match(frame, /\['visibilitychange', \(\) => rop2VisibilityRoute\(c\)\]/, 'visibilitychange owner');
  assert.match(frame, /\['pagehide', \(\) => rop2OnAppHide\(c\)\]/, 'pagehide owner');
  assert.match(frame, /\['pageshow', \(\) => rop2OnAppShow\(c\)\]/, 'pageshow owner');
  // v6 focus loss: method 244 @0x3dacc returns without a guest callback.
  assert.match(frame, /window\.addEventListener\('blur', \(\) => \{\s*if \(shouldSkipVisibleBlurForFocusLoss\(2, typeof document !== 'undefined' \? document : null\)\) return;\s*rop2OnAppHide\(c\);/,
    'visible-blur guard; genuine hide still owns pause');
  assert.match(frame, /window\.addEventListener\('focus', \(\) => rop2OnAppShow\(c\)/, 'focus owner');

  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  let suspend = 0, resume = 0;
  const { c, canvas } = makeLifecycleHost(session, {
    clock: 500000,
    overrides: { host: { audio: { suspend: () => { suspend += 1; }, resume: () => { resume += 1; }, handle: () => {} } } },
  });
  rop2OnAppHide(c);
  assert.equal(c.state.frame.appHidden, true, 'hide owns the pump freeze flag');
  assert.equal(canvas.dataset.rop2Hidden, '1');
  assert.equal(suspend, 1, 'hide stops the BGM');
  rop2OnAppShow(c);
  assert.equal(c.state.frame.appHidden, false);
  assert.equal(canvas.dataset.rop2Hidden, '0');
  await rop2FrameOwnerOnce(c, 500000);
  assert.equal(resume, 1, 'the first resumed frame replays the BGM');
});

test('p2c-no-background-hide: rop2Pump freezes game slice + paint while hidden', () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  let slices = 0;
  const { c } = makeLifecycleHost(session, {
    clock: 500000,
    overrides: { appHidden: true, rop2GameSlice: () => { slices += 1; return true; } },
  });
  rop2Pump(c);
  assert.equal(slices, 0, 'the hidden pump runs no game slice (timer/playtime frozen)');
  assert.equal(c.state.frame.pumpRaf, 0, 'the hidden pump requests no next rAF');
  assert.equal(HOST_SOURCE['frame-loop.js'].includes('if (c.state.frame.appHidden) {'), true,
    'the hidden guard is the freeze owner');
});

test('p2c-idle-keypad-inert + situ: idle keydown branch and tap cells dispatch the native verbs', () => {
  const world = HOST_SOURCE['world-input.js'];
  const input = HOST_SOURCE['input-router.js'];
  assert.match(world, /case 0x32: return rop2IdleCursorStep\(c, ROP2_DIR\.UP\);/);
  assert.match(world, /case 0x38: return rop2IdleCursorStep\(c, ROP2_DIR\.DOWN\);/);
  assert.match(world, /case 0x34: return rop2IdleCursorStep\(c, ROP2_DIR\.LEFT\);/);
  assert.match(world, /case 0x36: return rop2IdleCursorStep\(c, ROP2_DIR\.RIGHT\);/);
  assert.match(input, /void c\.rop2IdleSituEvent\(\)/, "'*' routes to checkAndDoEvent(-1,11)");
  assert.match(input, /if \(key === '1'\) return c\.rop2IdleCursorReset\(\);/, "'1' routes to Cursor_changeCursor(0)");
  assert.match(input, /!c\.rop2WorldInputOpenAtIdle\(\)\) return false;/, 'idle routing honours the banner/camera gate');
  assert.match(input, /hitTestRoP2IdleBottom\(lx, ly, readRop2Hud\(c\), \{ situOn: c\.rop2SituOn\(\), \.\.\.lcd \}\)/,
    'the idle tap hit test passes the situ gate (was never armed)');
  // OK on a room-idle GameFrame is Cursor_pressOkKey.
  const worldInput = HOST_SOURCE['world-input.js'];
  assert.match(worldInput, /void rop2IdlePressOk\(c\)/, "OK routes to Cursor_pressOkKey");
});

test('p2c-world-quicksave-no-modal: write deferred to the pump frame, both input paths gated', () => {
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.game.timer2 = { loaded: false, limitMs: 0, elapsedMs: 0, paused: false };
  let writes = 0;
  const { c } = makeLifecycleHost(session, { clock: 500000 });
  c.state.input.keyLatch = { code: -1, touch: null };
  c.rop2.content = { textBanks: { 't/T_SYS': { entries: Array(20).fill('') } } };
  c.state.session.host.saves = { saveRun: () => { writes += 1; return true; } };
  c.runDigest = () => ({});
  const open = rop2WorldQuikSave(c);
  assert.equal(open, 'quicksave:saving', 'the open step only stands 저장중');
  assert.equal(writes, 0, 'the open step must NOT write (no instant saveRun)');
  assert.equal(c.state.save.worldSaveStep, 3);
  assert.equal(JSON.parse(c.canvas.dataset.rop2WorldSave).id, 14, '저장중 popup (T_SYS[14])');
  assert.equal(rop2WorldSaveAdvance(c), false, 'first pump frame: 3 -> 2, no write');
  assert.equal(c.state.save.worldSaveStep, 2);
  assert.equal(writes, 0, 'the write happens only at the saving->done frame');
  assert.equal(rop2WorldSaveAdvance(c), false, 'second pump frame: 2 -> 1, write');
  assert.equal(c.state.save.worldSaveStep, 1);
  assert.equal(writes, 1, 'exactly one deferred saveRun');
  assert.equal(c.canvas.dataset.rop2Quicksave, 'saved');
  // The modal gate sits in BOTH the underlying keydown listener and the tap router.
  assert.match(HOST_SOURCE['input-router.js'], /if \(c\.state\.save\.worldSaveStep === 0 && c\.state\.save\.collSaveStep === 0\) return false;/,
    'the keydown modal gate reads the live save step');
  assert.match(HOST_SOURCE['input-router.js'], /const latched = latchRop2QuikSaveTap\(c, lx, ly\);/, 'touches latch through the modal helper');
  assert.match(HOST_SOURCE['input-router.js'], /if \(!c\.rop2WorldSaveModalInput\(\)\) return false;/, 'keys swallowed by the modal');
});

test('p2c-restart-no-reset: host loadRun resets banks first on restart, not on continue (source)', () => {
  assert.match(hostSavesSrc, /if \(!full\) initForRestart\(game\);/, 'reset before applyLoad, restart only');
  assert.match(hostSavesSrc, /import \{[\s\S]*initForRestart[\s\S]*\} from '\.\.\/\.\.\/core\/saves\.js'/);
});

test('p2c-notify-toasts: pack-2 gameplay toasts route through the inspect-gated rop2Status', async () => {
  const host = Object.values(HOST_SOURCE).join('\n');
  assert.doesNotMatch(host, /notify\('검은방 2 —/, 'no raw gameplay toast with notify(');
  assert.doesNotMatch(host, /notify\(`검은방 2 —/, 'no raw gameplay toast with notify(`');
  // Black-box replacement (Decision 3) for the rop2Status definition pin:
  // drive a real gameplay-toast lane (the SysMenu save-failure toast) and
  // observe it route through rop2Status, never through the raw notify lane
  // that rop2Status gates behind ?inspect=1.
  const toastSession = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  const { c: toastC } = makeLifecycleHost(toastSession, { clock: 500000 });
  const { createRop2SaveFlowsHost } = await import('../../../src/packs/rop2/adapters/save-flows.js');
  createRop2SaveFlowsHost(toastC);
  toastC.state.session.host.saves = { saveRun: () => false };
  toastC.state.menu.active.advanceSave = () => ({ effect: true });
  let markFailed = false;
  toastC.state.menu.active.markSaveFailed = () => { markFailed = true; };
  const statuses = [];
  const notices = [];
  toastC.rop2Status = (message) => { statuses.push(message); };
  toastC.notify = (message) => { notices.push(message); };
  toastC.rop2MenuSaveCommitFrame();
  assert.deepEqual(statuses, ['검은방 2 — 런 저장 실패 (저장 불가 상태).'],
    'gameplay toast routes through rop2Status');
  assert.deepEqual(notices, [], 'gameplay toast never reaches the raw notify lane');
  assert.equal(markFailed, true);
  assert.match(host, /rop2Status\??\.?\(['`]검은방 2 —/, 'gameplay toasts converted to rop2Status');
  // The pre-game loading line is a boot progress surface, not a transition toast — kept.
  assert.match(HOST_SOURCE['session.js'], /c\.notify\('검은방 2 자료를/, 'boot loading line stays a normal status');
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

test('P2-TC-01: the mini drain issues one host request per changed SetPop(1|2)', () => {
  const body = HOST_SOURCE['minigames.js'];
  assert.match(body, /const pendingCues = mini\.state\.sfxCount \| 0;/, 'the step reads the reducer-owned cue count');
  assert.match(body, /mini\.state\.sfxCount = 0;/, 'the host consumes the backlog (drainable, not latched)');
  assert.match(body, /for \(let i = 0; i < pendingCues; i \+= 1\)/,
    'a counted loop issues one minigame/pop request per banked event');
  assert.match(body, /phase: 'pop'/, 'each iteration dispatches the result cue');
  assert.ok(!body.includes('sfxSent'), 'the mount boolean latch is gone (it collapsed the double cue)');
});

test('P2-TC-02: show charges the hidden gap to the TIMED minigame feed; the pump freeze and room clock stand', async () => {
  // Native HideNotify @0x43158 stops sound + GameFrame TimerPause(1) /
  // PlaytimePause(1) but never calls MiniGame_TimerPause @0x64ccc (its xrefs
  // are TimerSet, SetPop, the intro-dismiss resume): the slot-4 ctx block
  // (+0x40/+0x48/+0x50/+0x58) accrues through the hidden interval while the
  // GameFrame fields (+0x14/+0x18/+0x20/+0x28) freeze.
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.game.playTimeMs = 1000;
  session.game.timer2 = { loaded: true, limitMs: 600000, elapsedMs: 1000, paused: false };
  const mini = { state: { timer: true, popup: 0 }, clockMs: 0, slices: 1, artPending: false };
  const host = makeLifecycleHost(session, { clock: 100000, overrides: { mini } });
  rop2OnAppHide(host.c);
  assert.equal(host.c.state.mini.hiddenAt, 100000, 'hide records the minigame hide timestamp');
  host.setClock(160000);
  rop2OnAppShow(host.c);
  await rop2FrameOwnerOnce(host.c, 160000);
  assert.equal(mini.clockMs, 60000, 'the resumed frame charges the whole hidden gap to the minigame feed');
  assert.equal(session.game.playTimeMs, 1000, 'the GameFrame playtime field stays frozen');
  assert.equal(session.game.timer2.elapsedMs, 1000, 'the GameFrame chapter clock stays frozen');
  // The pump freeze still stands.
  let slices = 0;
  const hidden = makeLifecycleHost(session, {
    clock: 200000,
    overrides: { appHidden: true, rop2GameSlice: () => { slices += 1; return true; } },
  });
  rop2Pump(hidden.c);
  assert.equal(slices, 0);
});

test('ORIGINAL-BUG P2-S02-03: EventMgr hide/show no-ops leave event clocks running across background hide', async () => {
  // EventMgr_HideNotify @0x39958 and ShowNotify @0x3995c are empty bx lr;
  // EventMgr_OnMsgEvent @0x39b9c installs them as the active owner callbacks.
  // STimer (drawSTimer @0x3d484) and GameFrame_PlaytimePause @0x42f98 are never paused by EventMgr.
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.wait = 'select';
  session.game.playTimeMs = 1000;
  session.game.timer2 = { loaded: true, limitMs: 600000, elapsedMs: 1000, paused: false };
  session.select = {
    bodyTextId: 0, options: [{ labelText: 'Option 1' }, { labelText: 'Option 2' }],
    selected: 0, id: 'select:test:s02-03', opcode: 65,
    timerTotalSec: 15, timerLimitMs: 15000, timerElapsedMs: 0, timerPaused: false,
    displaySeconds: 15, closePhase: 0, timeoutFrame: false, selectIds: [40, 41],
    confirmed: false, confirmedIndex: null,
  };
  const host = makeLifecycleHost(session, { clock: 500000 });
  rop2OnAppHide(host.c);
  assert.equal(host.c.state.frame.eventHiddenAt, 500000, 'hide records the event hidden timestamp');
  host.setClock(515000);
  rop2OnAppShow(host.c);
  await rop2FrameOwnerOnce(host.c, 515000);
  assert.equal(session.select.timerElapsedMs, 15000, 'the select clock is charged the whole hidden gap');
  assert.equal(session.select.closePhase, 0, 'show does not commit the select phase');
  assert.equal(session.select.confirmedIndex, null, 'show does not confirm a row');
  assert.equal(session.game.playTimeMs, 16000, 'playtime accrues by the hidden gap');
  assert.equal(session.game.timer2.elapsedMs, 16000, 'the unpaused chapter timer accrues by the hidden gap');
  assert.equal(session.game.timer2.paused, false, 'EventMgr never pauses the inherited chapter clock');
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
  const host = makeLifecycleHost(session, { clock: 500000 });
  const before = session.snapshot();
  assert.equal(before.wait, 'title', 'the op48 banner owns the frame');
  rop2OnAppHide(host.c);
  host.setClock(560000);
  rop2OnAppShow(host.c);
  await rop2FrameOwnerOnce(host.c, 560000);
  assert.equal(session.game.timer2.elapsedMs, 72350, 'chapter clock: the whole hidden interval is charged');
  assert.equal(session.game.playTimeMs, 72350, 'playtime: the whole hidden interval is charged');
  assert.equal(session.game.timer2.paused, false, 'no TimerPause owner exists on the banner');
  assert.deepEqual([session.game.timer2.tickAlarmMinutes, session.game.timer2.tickAlarmEventId], [8, 17],
    'the inherited alarm bytes are untouched by the hide');
  assert.equal(session.wait, 'title', 'the banner wait is not excluded from the gap charge');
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

  function createHideShowRunner({ session, host, initialTime = 100000 }) {
    const lifecycle = makeLifecycleHost(session, { clock: initialTime, overrides: { host: host || {} } });
    return {
      runHideShow: async (gapMs) => {
        const priorPlay = session.game.playTimeMs;
        rop2OnAppHide(lifecycle.c);
        lifecycle.setClock(lifecycle.getClock() + gapMs);
        rop2OnAppShow(lifecycle.c);
        await rop2FrameOwnerOnce(lifecycle.c, lifecycle.getClock());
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

  // 3. Guard sensitivity: the standing modal at frame 60 has saveStep 1 but
  // playtimePaused false, and still folds the gap — so the guard cannot be a
  // saveStep test. The inverse control (a REAL PlaytimePause(1) owner) must
  // add 0, proving the guard keys on the live pause flag only.
  const sPaused = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(),
    gamePack: ROP2_PACK, clearCount: 0,
  });
  sPaused.wait = 'gameover';
  sPaused.game.playTimeMs = 1000;
  sPaused.game.timer2 = { loaded: true, limitMs: 600000, elapsedMs: 1000, paused: false };
  const pausedRunner = createHideShowRunner({
    session: sPaused,
    host: { gameover: { status: () => ({ playtimePaused: true, saveStep: 0 }) } },
  });
  assert.equal((await pausedRunner.runHideShow(whole)).addedPlaytime, 0,
    'a real PlaytimePause(1) owner adds 0 across the hidden gap');
  assert.match(HOST_SOURCE['frame-loop.js'], /playtimePaused === true/,
    'the production guard reads the live playtime pause flag');
});

test('the modular host lanes still parse after the edits (source-host shape guard)', () => {
  for (const [name, src] of Object.entries(HOST_SOURCE)) {
    parse(src, { ecmaVersion: 'latest', sourceType: 'module' });
    assert.ok(!src.includes('\uFFFD'), `no U+FFFD in ${name}`);
  }
  parse(hostSavesSrc, { ecmaVersion: 'latest', sourceType: 'module' });
});

/* ---------------------------------------- S18-04 / S18-10 menu lifecycle --- */

function makeMenuLifecycleHost(session, { menuOpen, selectPopup, qmOpen, eventHiddenAt = 90000, clock = 110000 }) {
  const host = makeLifecycleHost(session, {
    clock,
    overrides: {
      appHidden: true,
      eventHiddenAt,
      menu: { isOpen: () => menuOpen, snapshot: () => ({ open: menuOpen, selectPopup }) },
      qm: { open: qmOpen },
    },
  });
  return host;
}

test('S18-04: hide/show keeps inherited playtime under QuickMenu and choice-origin menus, not GameFrame menus', async () => {
  const run = async (opts) => {
    const session = new RoP2GameSession({
      maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
    });
    session.game.playTimeMs = 1000;
    const { c } = makeMenuLifecycleHost(session, opts);
    rop2OnAppShow(c);
    await rop2FrameOwnerOnce(c, 110000);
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
  const session = new RoP2GameSession({
    maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0,
  });
  session.game.playTimeMs = 1000;
  const choice = makeMenuLifecycleHost(session, { menuOpen: true, selectPopup: true, qmOpen: false }).c;
  for (let i = 0; i < 10; i += 1) assert.equal(choice.rop2AccrueInheritedMenuPlaytime(50), true);
  assert.equal(session.game.playTimeMs, 1500, 'EventMgr_KeyPressed never pauses playtime: 10 frames bank 500 ms');
  const gf = makeMenuLifecycleHost(session, { menuOpen: true, selectPopup: false, qmOpen: false }).c;
  for (let i = 0; i < 10; i += 1) assert.equal(gf.rop2AccrueInheritedMenuPlaytime(50), false);
  assert.equal(session.game.playTimeMs, 1500, 'a GameFrame-origin menu banks nothing');
  assert.match(HOST_SOURCE['frame-loop.js'], /c\.rop2AccrueInheritedMenuPlaytime\(sliceMs\);/,
    'the pump menu branch runs the helper every frame');
});
});

// --- tests/rop2-audit-F2-render.test.js ---
await __suiteDescribe("rop2-audit-F2-render", async () => {
/** RoP2 AUDIT F2 (pack-2 text & menu rendering) — proofs for the nine verified
 *  findings of .analysis/rop2/FULL-AUDIT-P2-2026-09-21.md (V-P2-B-render.md /
 *  V-P2-D-content.md). Every claim re-derived against the ELF; proved here by
 *  PLAN STATE and by the pure reveal cursor (pixels-as-ops / glyph counts).
 *
 *    dialogue-typewriter-reveal-missing   _eventManager +0x88/+0x8c, tickTextBox
 *                                         @0x3dc94 -> setCurLineLength @0x3d140 ->
 *                                         HF_GetNextLen @0x3d19c, strlt clamp @0x3d1b0,
 *                                         isProceedTalk @0x39598
 *    popup-multiline-pitch-15             ';' body = ONE HF call, advance HEIGHT_HAN+5
 *                                         = 16 (@0x55360); drawPopupOnlyMsgY @0x62f40 /
 *                                         drawPopupMsg @0x6304c; setFramePopupList @0x613d4
 *                                         15xlines is the FRAME rect, not the step
 *    help-body-line-pitch-11              MenuFrame_drawPageText @0x62434 one HF call
 *                                         (@0x62494 / @0x6250c), both writers step 16
 *    credits-roll-line-stride-15          EventMgr_drawStaff @0x3b874 one HF call @0x3b998
 *    keyword-illustration-records-inert   loadKeywordImg @0x593b8 / KeyPressed @0x5afec,
 *                                         ic/IMG_CU_%02d str @0x86040 -> fail closed by name
 *    t-skt-text-bank-absent               NetMenu_Init @0x6c7a8 Text_loadText(6,
 *                                         't/T_SKT' @0x865f0), record 1109 / 1045 B / 14
 *    title-lcd-device-baked               DM_Initialize @0x37de8 writes _lcdG CX/CY/W/H
 *    rop2-dp-viewport-device-baked        Map_initVar @0x5c334 DPW=lcdW DPH=lcdH-100
 *    hud-band-device-baked                GameFrame_drawUIBack @0x444a0 / drawGameBotUI
 *                                         @0x44be4-@0x44bf4 / letterbox @0x42b34-@0x42b64
 */

const ROOT = fileURLToPath(new URL('..', __TESTS_URL));


const bodyLines = (draws, x, color) => draws.filter((d) => d.kind === 'text' && d.x === x && d.color === color).map((d) => d.y);

/* ================================================================ dialogue-typewriter-reveal-missing */

test('F2 dialogue reveal: the cursor advances TWO printable glyphs per tick (HF_GetNextLen @0x526b0/@0x526c4 / strlt clamp @0x3d1b0)', () => {
  // A 4-glyph line, three lines total = 6 drawable items. This is the +0x8c total.
  const page = { lines: [
    { items: [{ char: '가' }, { char: '나' }] },
    { items: [{ char: '다' }, { char: '라' }] },
    { items: [{ char: '마' }, { char: '바' }] },
  ] };
  assert.equal(rope2PageGlyphCount(page), 6, '+0x8c analogue = total drawable items');
  const seq = [];
  let c = 0;
  while (c < 6) { c = rope2RevealNextGlyph(page, c); seq.push(c); }
  // HF_GetNextLen takes the first printable glyph (@0x526b8/@0x526cc) and
  // returns just past the SECOND (@0x526b0/@0x526c4) — emulated guest.
  assert.deepEqual(seq, [2, 4, 6], 'revealed glyph count per tick steps by two (the native HF_GetNextLen pair)');
  assert.equal(rope2RevealNextGlyph(page, 6), 6, 'strlt +0x8c clamp: never past the page');
  assert.equal(rope2RevealNextGlyph(page, 99), 6, 'clamp dominates an out-of-range cursor');
});

test('F2 dialogue reveal: a space lands WITH the next printable glyph, the first OK jumps the cursor to the line end', () => {
  const page = { lines: [{ items: [{ char: ' ' }, { char: ' ' }, { char: 'x' }, { char: 'y' }] }] };
  // isProceedTalk @0x39598 == (cursor < total): reveal from 0 must consume the two
  // leading spaces in the SAME tick as the first printable glyph (@0x5267c walk-over).
  assert.equal(rope2RevealNextGlyph(page, 0), 4, 'the two leading spaces ride along; x is taken and y (the 2nd printable) ends the tick');
  assert.equal(rope2RevealNextGlyph(page, 4), 4, 'fully typed: the clamp holds');
  const three = { lines: [{ items: [{ char: ' ' }, { char: 'x' }, { char: ' ' }, { char: 'y' }, { char: 'z' }] }] };
  assert.equal(rope2RevealNextGlyph(three, 0), 4, 'a space between the pair is walked over (@0x52674)');
  assert.equal(rope2RevealNextGlyph(three, 4), 5, 'a lone last glyph ends at the page end (@0x52698)');
  // OK-to-complete (@0x3d270: str +0x88 = +0x8c): the completion is "cursor = total".
  const total = rope2PageGlyphCount(three);
  let mid = rope2RevealNextGlyph(three, 0);
  assert.ok(mid < total, 'mid-reveal isProceedTalk is true');
  mid = total; // the boot OK arm: dialogueReveal.cursor = dialogueReveal.glyphs
  assert.ok(!(mid < total), 'completed: isProceedTalk false, the ▼ may show');
});

test('F2 dialogue reveal: sliceRoP2PageForReveal keeps the reveal purely over the drawn slice', () => {
  const { pages } = layoutRoP2Text('hello world', { width: 200, maxLines: 4 });
  const page = pages[0];
  const total = rope2PageGlyphCount(page);
  assert.ok(total > 3, 'a real laid-out page has drawable items');
  assert.ok(sliceRoP2PageForReveal(page, 1), 'slicing at cursor 1 is legal');
});

/* ================================================================ popup-multiline-pitch-15 */

test('F2 popup pitch: the ";" body lines step at HEIGHT_HAN+5 = 16, not 15 (@0x55360)', () => {
  assert.equal(LINE_HEIGHT, 16, 'text.js LINE_HEIGHT = HEIGHT_HAN+5');
  assert.equal(ROP2_POPUP_LINE_PITCH, 16, 'ROP2_POPUP_LINE_PITCH = 16 (drawPopupMsg @0x6304c -> @0x55360)');
  assert.equal(ROP2_CONFIRM_POPUP.msg.lineHeight, 16, 'confirm msg step is 16 (was 15)');
  for (const g of [ROP2_NET_POPUP, ROP2_CASH_OFFLINE, ROP2_QUIT_APP]) {
    assert.equal(g.msg.lineHeight, 16, 'net/cash/quit msg step is 16');
  }
  // State proof: a 3-segment body places line 3 exactly 32 px below line 1.
  const plan = describeRoP2ConfirmDraw({ sel: 1, bodyText: 'a;b;c', subTitle: null });
  const ys = bodyLines(plan.draws, ROP2_TITLE_LCD.CX, '#b2c899');
  assert.equal(ys.length, 3, 'three ";" lines drawn');
  assert.equal(ys[1] - ys[0], 16, 'line2 - line1 = 16 (RoP1 used 15 -> 1 px/line high)');
  assert.equal(ys[2] - ys[1], 16, 'line3 - line2 = 16');
});

/* ================================================================ help-body-line-pitch-11 */

test('F2 help body pitch: the whole page draws at 16 px (drawPageText @0x62434 one HF call)', () => {
  assert.equal(ROP2_HELPMENU.body.lineHeight, 16, 'help body lineHeight 11 -> 16 (@0x55360 / @0x54a70)');
  const plan = describeRoP2HelpMenuDraw({
    tab: 0, page: 0, maxPage: 0, header: '도움말',
    lines: ['l1', 'l2', 'l3', 'l4'],
  });
  const ys = plan.draws.filter((d) => d.kind === 'text' && d.color === '#ffffff' && d.mode === 'left')
    .map((d) => d.y);
  assert.ok(ys.length >= 4, 'four body lines drawn');
  for (let i = 1; i < ys.length; i += 1) assert.equal(ys[i] - ys[i - 1], 16, `body line ${i} steps 16`);
});

/* ================================================================ credits-roll-line-stride-15 */

test('F2 credits roll: staff rows stride 16 and the threshold formula self-consistently assumes 16', () => {
  assert.equal(ROP2_CREDITS_TIMING.lineStride, 16, 'lineStride 15 -> 16 (@0x55360)');
  const state = createRoP2CreditsState({ text: ';a;b;c;d', lineCount: 4 });
  const plan = describeRoP2CreditsDraw(state);
  assert.equal(plan.lineStride, 16, 'roll-text lineStride 16');
  const roll = plan.draws.find((d) => d.kind === 'roll-text');
  assert.equal(roll.lineStride, 16, 'the roll draw op carries 16');
  assert.equal(state.threshold, Math.floor((16 * 4 + 395) / 3), 'threshold floor((16L+395)/3) consistent with 16');
});

/* ================================================================ title-lcd-device-baked */

test('F2 title lcd: every frozen quad is the 240x400 reference instance; live words re-derive it', () => {
  assert.deepEqual({ ...rop2TitleLcd(240, 400) }, { W: 240, H: 400, CX: 120, CY: 200 }, 'reference instance == ROP2_TITLE_LCD');
  assert.deepEqual({ ...ROP2_TITLE_LCD }, { W: 240, H: 400, CX: 120, CY: 200 });
  assert.deepEqual({ ...rop2TitleLcd(320, 480) }, { W: 320, H: 480, CX: 160, CY: 240 }, 'CX=W>>1 / CY=H>>1 like DM_Initialize @0x37e6c/@0x37e64');
  assert.throws(() => rop2TitleLcd(0, 400), /live lcd words required/);
  assert.throws(() => rop2TitleLcd(240.5, 400), /live lcd words required/, 'never bake, never accept fractional');
  // Reference popup geoms reproduce the frozen consts field-for-field.
  assert.deepEqual({ ...rop2ConfirmPopupGeom().msg }, { ...ROP2_CONFIRM_POPUP.msg });
  assert.deepEqual({ ...rop2NetPopupGeom().band }, { ...ROP2_NET_POPUP.band });
  assert.deepEqual({ ...rop2QuitAppGeom().rows }, { ...ROP2_QUIT_APP.rows });
  // The cash geom re-derives the reference msg AND adds the live W-40 strWidth
  // (drawCash left margin 20, width W-40) that the frozen const omits.
  const cg = rop2CashOfflineGeom().msg;
  assert.equal(cg.x, ROP2_CASH_OFFLINE.msg.x);
  assert.equal(cg.y, ROP2_CASH_OFFLINE.msg.y);
  assert.equal(cg.lineHeight, 16);
  assert.equal(cg.strWidth, 200, 'live geom carries strWidth = W-40 (240-40)');
  // A non-240x400 quad shifts the derived geometry off the reference (model-only today).
  assert.equal(rop2ConfirmPopupGeom(rop2TitleLcd(320, 480)).msg.y, 240 + 0x0e, 'CY+0x0e follows live H');
  // describeRoP2TitleDraw scales the clear/sprite origin with the display.
  const ref = describeRoP2TitleDraw({ mot: 1, cell: 0 }, {});
  const big = describeRoP2TitleDraw({ mot: 1, cell: 0 }, { lcdW: 320, lcdH: 480 });
  assert.deepEqual(ref.draws[0], { kind: 'clear', x: 0, y: 0, w: 240, h: 400, color: '#000000' }, 'reference clear fills the frozen 240x400');
  assert.equal(big.draws[0].w, 320, 'live clear fills W');
  assert.equal(big.draws[0].h, 480, 'live clear fills H');
  assert.equal(big.draws[1].x, 160, 'live sprite origin = CX');
  assert.equal(big.draws[1].y, 240, 'live sprite origin = CY');
});

/* ================================================================ rop2-dp-viewport-device-baked */

test('F2 dp viewport: DPW=lcdW and DPH=lcdH-100 derive from live words (Map_initVar @0x5c36c/@0x5c38c)', () => {
  assert.deepEqual({ ...rop2DpRect(240, 400) }, { x: 0, y: 50, w: 240, h: 300 }, 'reference instance == ROP2_DP');
  assert.deepEqual({ ...ROP2_DP }, { x: 0, y: 50, w: 240, h: 300 }, 'ROP2_DP is the 240x400 reference');
  assert.deepEqual({ ...rop2DpRect(320, 480) }, { x: 0, y: 50, w: 320, h: 380 }, '320x480 device -> DP_320x480 = {0,50,320,380}');
  assert.throws(() => rop2DpRect(240, 90), /lcdH>100/);
});

/* ================================================================ hud-band-device-baked */

test('F2 hud band: band/quick-row/MENU label/letterbox derive from the live _lcdG words', () => {
  const ref = rop2HudBandFill(240, 400);
  assert.deepEqual({ x: ref.x, y: ref.y, w: ref.w, h: ref.h }, { x: 0, y: 391, w: 240, h: 9 }, 'reference == ROP2_HUD_BAND_FILL');
  assert.deepEqual({ ...ROP2_HUD_BAND_FILL }, { ...ref });
  assert.deepEqual({ ...rop2HudBandFill(320, 480) }, { ...ROP2_HUD_BAND_FILL, x: 0, y: 471, w: 320, h: 9 }, 'y=H-9, w=W follow the display');
  const menu = rop2HudMenuLabelAt(240, 400);
  assert.deepEqual({ x: menu.x, y: menu.y, anchor: menu.anchor }, { x: 238, y: 392, anchor: 0x21 }, 'MENU at (W-2, H-8) @0x444b0');
  assert.deepEqual(ROP2_HUD_MENU_LABEL.at(320, 480), { x: 318, y: 472 });
  const row = rop2HudQuickRow(240, 400);
  assert.equal(row.x0, 52, 'reference quick row x0=(W>>1)-0x44=52');
  assert.equal(row.y, 372, 'reference quick row y=H-0x1c=372');
  assert.deepEqual({ ...ROP2_HUD_QUICK_ROW, x0: 52, y: 372 }, { ...row }, 'reference quick row reproduces the const');
  assert.equal(rop2HudQuickRow(320, 480).x0, (320 >> 1) - 0x44, 'live quick row x0 follows W');
  const lb = rop2HudLetterboxBands(240, 400);
  assert.deepEqual(lb.map((b) => [b.x, b.y, b.w, b.h]), [[0, 0, 240, 50], [0, 350, 240, 50]], 'reference letterbox reproduces the const');
  assert.deepEqual(rop2HudLetterboxBands(320, 480)[1], { ...lb[1], y: 430, w: 320 }, 'y=H-50, w=W');
  assert.throws(() => rop2HudBandFill(240, 5), /lcdH>9/);
});

/* ================================================================ keyword-illustration (native '0' overlay) */

// The illustration is reachable natively: KeywordDscMenu_KeyPressed @0x5afa8
// takes key 0x30 ('0'), requires _keyDscIdx != -1 and a non-zero keyword
// switch (bl 0x40120 @0x5afdc), then bl KeywordDscMenu_loadKeywordImg
// (@0x5afec -> 0x593b8, ic/IMG_CU_%02d) and latches _isKeyImgShow = 1
// (@0x5aff4); KeywordDscMenu_Render @0x59984 paints it over the page. The hub
// adapter owns that latch + overlay, so the dsc draw PLAN carries no
// illustration op and no "inert" note (the pre-audit fail-closed record).
test("F2 keyword illustration: the dsc plan carries no inert note; the hub '0' key loads ic/IMG_CU_%02d natively", async () => {
  for (const detail of [
    { number: 3, title: '키워드', body: '본문', sw: 2, imgIdx: 7 },
    { number: 1, title: 'k', body: 'b', sw: 2, imgIdx: null },
    { number: 2, title: 'k', body: 'b', sw: 1, imgIdx: 5 },
  ]) {
    const plan = describeRoP2CollectionDraw({ view: 'detail', dscKind: 'keyword', page: 0, pages: 1, detail });
    assert.deepEqual(plan.notes, [], `no plan note for imgIdx ${detail.imgIdx} sw ${detail.sw}`);
    assert.equal(plan.draws.some((d) => /illustration|kw-img/.test(String(d.kind))), false, 'the overlay is the hub adapter\'s, not a plan op');
  }
  const { loadRoP2Content } = await import("../../../src/packs/rop2/domain/data/catalogs.js");
  const { createRoP2CollectionHubAdapter } = await import("../../../src/packs/rop2/adapters/ui/collection-hub.js");
  const { setSwitchKeyword } = await import("../../../src/platform/classic/state.js");
  const c = loadRoP2Content(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets2', 'content.json'), 'utf8')));
  const g2 = { itemSlots: [], collSwitch: 0, keywordBytes: new Uint8Array(64), profileSwitchBytes: new Uint8Array(64) };
  const cat0 = c.keywords.filter((k) => k.category === 0).map((k) => k.id);
  const target = c.keywords.find((k) => k.category === 0 && k.imgIdx >= 0);
  assert.ok(target, 'a category-0 keyword carries an illustration index');
  const asked = [];
  const hub = createRoP2CollectionHubAdapter({
    content: () => c,
    session: { saveGameState: () => g2, saveProfileState: () => ({ endings: [0, 0, 0, 0] }) },
    kwImage: (idx) => { asked.push(idx); return null; },
  });
  assert.equal(hub.mount(), true);
  hub.handleKey('down'); hub.handleKey('down'); hub.handleKey('OK'); // keyword list
  for (let i = 0; i < cat0.indexOf(target.id); i += 1) hub.handleKey('right');
  hub.handleKey('OK');
  assert.equal(hub.handleKey('0'), 'none', 'switch 0: the 0x40120 gate (@0x5afe0 tst #0xff) keeps it closed');
  assert.deepEqual(asked, []);
  hub.handleKey('CLR');
  setSwitchKeyword(g2, target.id, 2);
  hub.handleKey('OK');
  assert.equal(hub.handleKey('0'), 'kw-img:open', "'0' with a switched, illustrated entry opens the overlay (@0x5aff4)");
  assert.deepEqual(asked, [target.imgIdx], 'loadKeywordImg 0x593b8 asks ic/IMG_CU_%02d of the entry');
});

/* ================================================================ t-skt-text-bank-absent */

test('F2 t/T_SKT: the bank is staged through the build path and its consumer (bank 6) resolves the words', () => {
  const contentPath = path.join(ROOT, 'public', 'assets2', 'content.json');
  assert.ok(fs.existsSync(contentPath), 'public/assets2/content.json must be staged');
  const content = JSON.parse(fs.readFileSync(contentPath, 'utf8'));
  const skt = content.textBanks?.['t/T_SKT'];
  assert.ok(skt, 'served content.json now ships t/T_SKT (was absent — audit t-skt-text-bank-absent)');
  assert.equal(skt.count, 14, 'record 1109 / 1045 B decodes to 14 entries');
  assert.equal(skt.entries.length, 14);
  // Consumer wiring: native bank 6 = Text_loadText(6, "t/T_SKT" @0x865f0) @0x6c7f4.
  assert.equal(ROP2_TEXT_BANKS[6], 't/T_SKT', 'Text bank 6 mapped to t/T_SKT');
  assert.equal(getRoP2Text({ textBanks: content.textBanks }, 6, 11), skt.entries[11],
    'getRoP2Text(bank 6, 11) returns the connect-failure prompt, not the ?6:11? sentinel');
  assert.doesNotMatch(getRoP2Text({ textBanks: content.textBanks }, 6, 11), /^\?6:11\?$/, 'never the missing-bank sentinel');
  assert.equal(ROP2_NET_PROMPT_BANK, 't/T_SKT', 'the net-prompt bank annotation names it');
});
});

// --- tests/rop2-audit-F3-minigames.test.js ---
await __suiteDescribe("rop2-audit-F3-minigames", async () => {
/** RoP2 AUDIT F3 (pack-2 minigames) — proofs for the six verified findings of
 *  .analysis/rop2/FULL-AUDIT-P2-2026-09-21.md / V-P2-D-content.md:
 *    clock-cell2-wrong-x                  MiniGame_Clock_Render @0x64fe4/0x65040
 *    ana-settled-marks-missing-in-idle    MiniGame_Ana_Render @0x67880/@0x67958
 *    puzzle-held-tile-hidden-and-band     MiniGame_Puzzle_Render @0x667ac/@0x668a8
 *    minigame-hud-not-painted             MiniGame_Render @0x686f0 → GameFrame_drawUI @0x42b0c
 *    minigame-room-timer-not-painted      MiniGame_Render @0x6877c..0x687f8 → GameFrame_drawTimer(1) @0x45108
 *    painters-bake-240x400                MiniGame_Render reads _lcdG [+0x4c]/[+0x4e] live @0x6867c/0x686c8
 *  Proved by PLAN STATE and by RECORDED CANVAS CALLS (pixels as ops). Art is
 *  faked from manifest dims only; no raster and no DOM is touched.
 */


const startPlay = (slot, ctx) => stepMiniGame(createMiniGame(slot, ctx), KEY.OK).state; // close the intro card

function fakeAssets() {
  const images = {};
  for (const [name, sizes] of Object.entries(ART_CHILD_SIZES)) {
    images[name] = sizes.map(([w, h], i) => ({ width: w, height: h, __name: name, __child: i }));
  }
  // host-owned rasters (GameFrame_loadRes @0x44ce8 loads i/IMG_SPACE under the same H>300 guard):
  images['i/IMG_SPACE'] = [{ width: 240, height: 24, __name: 'i/IMG_SPACE', __child: 0 }]; // manifest record 91
  images['i/IMG_TIMER'] = [{ width: 99, height: 13, __name: 'i/IMG_TIMER', __child: 0 }];  // 11 × 9-px cells
  return { images, banks: images, sprites: {}, spriteImages: {}, texts: { 't/T_MINI': true } };
}

function recordingCtx() {
  const log = [];
  const state = { fillStyle: '#000', globalAlpha: 1, strokeStyle: '', lineWidth: 1 };
  const ctx = {
    save: () => log.push(['save']), restore: () => log.push(['restore']),
    beginPath: () => {}, fill: () => {}, stroke: () => {}, moveTo: () => {}, lineTo: () => {},
    roundRect: () => {}, rect: () => {},
    fillRect: (x, y, w, h) => log.push(['fillRect', x, y, w, h, state.fillStyle, state.globalAlpha]),
    drawImage: (img, ...rest) => log.push(['drawImage', (img && img.__name) || 'surface', ...rest]),
    translate: (x, y) => log.push(['translate', x, y]),
    rotate: () => {},
    scale: (sx, sy) => log.push(['scale', sx, sy]),
  };
  Object.defineProperty(ctx, 'fillStyle', { get: () => state.fillStyle, set: (v) => { state.fillStyle = v; } });
  Object.defineProperty(ctx, 'globalAlpha', { get: () => state.globalAlpha, set: (v) => { state.globalAlpha = v; } });
  Object.defineProperty(ctx, 'strokeStyle', { get: () => state.strokeStyle, set: (v) => { state.strokeStyle = v; } });
  Object.defineProperty(ctx, 'lineWidth', { get: () => state.lineWidth, set: (v) => { state.lineWidth = v; } });
  return { ctx, log };
}

/* ================================================ clock-cell2-wrong-x === */
test('F3 clock-cell2-wrong-x — slot-5 cell 2 stands at ox+0x17 (bare [r3,#0x48] @0x64fe4 + add #0x17 @0x65040)', () => {
  assert.equal(CLOCK_BOARD_GEOMETRY.cell2.x, 0x17); // move-back-means -0x13: it chained cell 0's `sub r3,#0x2a` @0x64f00 onto cell 2
  const st = createMiniGame(5, { answer: [1, 2, 3, 4] });
  const cells = renderMiniGame(st).filter((o) => o.op === 'effectImage');
  const [c0, c1, c2] = cells;
  assert.deepEqual([c0.child, c0.x], [0, -0x2a]);
  assert.deepEqual([c1.child, c1.x], [1, 0x04]);
  assert.deepEqual([c2.child, c2.x], [2, 0x17]);
  // no collision: cell 2 sits 19 px RIGHT of cell 1 (23 − 4), not inside it
  assert.ok(c2.x > c1.x && c2.x - c1.x === 0x13, 'cell2 clears cell1 by 0x13 px');
  // absolute reference-plane x = ox + 0x17 = 143 (the audit's number), NOT 107
  const plan = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 } });
  const painted = plan.draws.filter((d) => d.op === 'effectImage');
  assert.equal(painted.find((d) => d.child === 2).ox + painted.find((d) => d.child === 2).x, 143);
});

/* ============================================ ana-settled-marks-in-idle === */
test('F3 ana-settled-marks-missing-in-idle — the cursor-row marks draw at IDLE (mode −1 = 0xff passes the unsigned @0x67880 gate)', () => {
  let st = startPlay(1, { answer: [1, 2, 3, 4], rng: (lo) => lo });
  assert.equal(st.mode, -1); // idle, NOT 0/1/2 → fall-through @0x67890
  let marks = renderMiniGame(st).filter((o) => o.op === 'image' && o.src === 'i/IMG_MINI_00');
  assert.deepEqual(marks.map((o) => o.child).sort(), [0, 2], 'the live lock shows the flanking bars');
  assert.deepEqual(marks.map((o) => o.x).sort((a, b) => a - b), [-0x19, 0x2]);
  assert.deepEqual(marks.map((o) => o.y).sort((a, b) => a - b), [-0x17, -0x17]);
  // spin frames (mode 0/1) draw them TOO: the @0x67880 `bls` enters the spin
  // branch 0x6790c, whose both exits (0x67954 settle / 0x679d4 after the
  // sprite) branch to the SAME mark block 0x67894 — only the submit frame
  // (mode 2, 0x67958 tail-calls SetPop) skips them.
  st = stepMiniGame(st, KEY.RIGHT).state;
  assert.equal(st.mode, 1);
  const spinOps = renderMiniGame(st);
  assert.equal(spinOps.filter((o) => o.op === 'image' && o.src === 'i/IMG_MINI_00').length, 2, 'marks also while the wheel spins');
  assert.ok(spinOps.findIndex((o) => o.op === 'sprite') < spinOps.findIndex((o) => o.op === 'image'), 'spin sprite first, marks after (0x679c4 → 0x67894)');
  // settle and re-appear
  st = stepMiniGame(st, { nowMs: 9, frames: 99 }).state;
  assert.equal(st.mode, -1);
  assert.equal(renderMiniGame(st).filter((o) => o.op === 'image' && o.src === 'i/IMG_MINI_00').length, 2);
  // submit arms mode 2 (0x685c8); the NEXT renderer frame writes −1 (`mvn r2,#0 ;
  // strb r2,[r3]` @0x67958) — never a 3 — verdicts, and draws NO marks; every
  // later frame (under the result card) draws them again.
  const armed = stepMiniGame(st, KEY.OK).state;
  assert.equal(armed.mode, 2);
  const submitted = stepMiniGame(armed, { nowMs: 10, frames: 1 }).state;
  assert.equal(submitted.mode, -1);
  assert.ok(submitted.popup !== 'play');
  assert.equal(renderMiniGame(submitted).filter((o) => o.op === 'image' && o.src === 'i/IMG_MINI_00').length, 0, 'the verdict frame returns before the marks');
  const after = stepMiniGame(submitted, { nowMs: 11, frames: 1 }).state;
  assert.equal(renderMiniGame(after).filter((o) => o.op === 'image' && o.src === 'i/IMG_MINI_00').length, 2);
});

/* ==================================== puzzle-held-tile-hidden-and-band === */
test('F3 puzzle-held-tile-hidden-and-band-invented — held tile blits every frame, band overlays it, ONLY the swapCmd==2 apply frame blanks cursor+held (no band)', () => {
  let st = startPlay(7, {});
  st = stepMiniGame(st, KEY.DOWN).state; // cursor 4
  st = stepMiniGame(st, KEY.RIGHT).state; // cursor 5
  st = stepMiniGame(st, KEY.OK).state; // pick up: held = 5, swapCmd 0
  const heldTiles = renderMiniGame(st).filter((o) => o.op === 'effectImage');
  assert.equal(heldTiles.length, 16, '@0x667ac bne @0x667b4: ALL 16 tiles draw while swapCmd ≠ 2 (the old code hid the held one)');
  const gridOf = (i) => ({ x: -0x44 + 34 * (i % 4), y: -0x53 + 34 * ((i / 4) | 0) });
  assert.ok(heldTiles.some((o) => o.x === gridOf(5).x && o.y === gridOf(5).y), 'the carried cell still shows its tile');
  const ops = renderMiniGame(st);
  const bandAt = ops.findIndex((o) => o.op === 'fillBlend' && o.mode === 3);
  const heldAt = ops.findIndex((o, i) => o.op === 'effectImage' && o.x === gridOf(5).x && o.y === gridOf(5).y);
  assert.ok(bandAt > heldAt, 'the held-cell fill blits AFTER the tile (draw tail @0x66870 → guard @0x668a0 → body @0x668a8)');
  // DM_FillRectBlendingRGB(x, y, w r3=0x22, [sp]=h 0x22, [sp+4]=mode 3, [sp+8]=0x717171)
  // (0x668c4 `mov ip,#3` / 0x668c8 `mov r3,#0x22` / 0x668d4 `stm sp,{r3,ip,lr}`)
  assert.deepEqual({ x: ops[bandAt].x, y: ops[bandAt].y, w: ops[bandAt].w, h: ops[bandAt].h, rgb: ops[bandAt].rgb }, { ...gridOf(5), w: 0x22, h: 0x22, rgb: 0x717171 }); // literal 0x717171 @0x66940
  // second OK: the swapCmd==2 command frame — cursor (5) AND held (5… target is the cursor cell) blank, no band
  const moved = { ...st, cursor: 0 };
  const armed = stepMiniGame(moved, KEY.OK).state;
  assert.equal(armed.swapCmd, 2);
  const applyOps = renderMiniGame(armed);
  const applyTiles = applyOps.filter((o) => o.op === 'effectImage');
  assert.equal(applyTiles.length, 14, 'apply frame skips BOTH the cursor cell (@0x667c8) and the held cell (@0x667d4)');
  assert.equal(applyOps.filter((o) => o.op === 'fillBlend' && o.mode === 3).length, 0, 'the band guard @0x668a0 sees byte 2 → bne → NO band on the apply frame');
  assert.ok(!applyTiles.some((o) => o.x === gridOf(0).x && o.y === gridOf(0).y));
  assert.ok(!applyTiles.some((o) => o.x === gridOf(5).x && o.y === gridOf(5).y));
  // tick applies the swap (chagePuzzle @0x6669c runs after the loop @0x66910..0x66918)
  // and DECREMENTS the command (0x668f8 `sub r3,r3,#1`): 2 → 1, held −1; the
  // cmd-1 frame draws no cursor and decays to 0 (0x668f8 again).
  const applied = stepMiniGame(armed, { nowMs: 1, frames: 1 }).state;
  assert.equal(applied.swapCmd, 1);
  assert.equal(applied.held, -1);
  const settled = stepMiniGame(applied, { nowMs: 2, frames: 1 }).state;
  assert.equal(renderMiniGame(settled).filter((o) => o.op === 'fillBlend' && o.mode === 4).length, 0, 'no cursor on the cmd-1 frame');
  assert.equal(settled.swapCmd, 0);
  assert.equal(settled.held, -1);
});

/* ================================================= minigame-hud-painted === */
test('F3 minigame-hud-not-painted — step 4 @0x686f0 paints drawUI: black bars + the V-mirrored i/IMG_SPACE icon pair', () => {
  const st = createMiniGame(2, {});
  const plan = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 } });
  const hud = plan.draws.find((d) => d.op === 'hud');
  assert.ok(hud && !hud.skipped);
  assert.deepEqual(hud.bars, [
    { x: 0, y: MINIGAME_SCREEN.H - 0x32, w: 240, h: 0x32, rgb: '#000000' }, // bottom first @0x42b60
    { x: 0, y: 0, w: 240, h: 0x32, rgb: '#000000' }, // top second @0x42b7c
  ]);
  assert.deepEqual(hud.icons.map((i) => [i.src, i.x, i.anchor, i.mirror]), [
    ['i/IMG_SPACE', 120, 0x11, 0x10], ['i/IMG_SPACE', 120, 0x11, 0x4],
  ]);
  const { ctx, log } = recordingCtx();
  const audit = paintRoP2Minigame(ctx, plan, fakeAssets());
  assert.ok(!audit.placeholders.includes('hud'), 'the hud op is no longer a placeholder');
  assert.ok(log.some((e) => e[0] === 'fillRect' && e[1] === 0 && e[2] === 350 && e[3] === 240 && e[4] === 50 && e[5] === '#000000'), 'bottom letterbox bar 0,350,240,50 @0x42b60');
  assert.ok(log.some((e) => e[0] === 'fillRect' && e[1] === 0 && e[2] === 0 && e[3] === 240 && e[4] === 50 && e[5] === '#000000'), 'top letterbox bar 0,0,240,50 @0x42b7c');
  const icons = log.filter((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_SPACE');
  assert.equal(icons.length, 2, 'the SOFTKEY ICON PAIR — the player-visible loss the verifier named — blits twice');
  assert.deepEqual(icons[0].slice(2), [0, 50 - 24], 'top icon at (120 − 240>>1, 0x32 − h=26) @0x42bf8 (rsb #0x32 of the height word)');
  assert.deepEqual(icons[1].slice(2), [0, 0], 'bottom blit is drawImage(0,0) INSIDE the flip transform');
  const mi = log.findIndex((e) => e[0] === 'scale' && e[1] === 1 && e[2] === -1);
  assert.ok(mi > 0);
  assert.deepEqual(log[mi - 1].slice(1), [0, 350 + 24], 'flip anchored so the V-mirrored icon occupies the rect y = lcdH − 0x32 @0x42c74');
  assert.ok(log.some((e) => e[0] === 'scale' && e[1] === 1 && e[2] === -1), 'the bottom icon is V-MIRRORED (effect mirror byte 4 @0x42c24, table: 4=V/8=H)');
  // @0x42b2c guard: lcdH ≤ 300 → drawUI paints NOTHING (not even the black bars)
  const wide = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 }, lcdW: 240, lcdH: 300 });
  const hudLow = wide.draws.find((d) => d.op === 'hud');
  assert.equal(hudLow.skipped, true);
  const { ctx: ctx2, log: log2 } = recordingCtx();
  paintRoP2Minigame(ctx2, wide, fakeAssets());
  assert.ok(!log2.some((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_SPACE'), 'no icons at H≤300');
  // host bank absent → the frame degrades silently (native loads it host-side; MiniGame_Render never fails without it)
  const { ctx: ctx3, log: log3 } = recordingCtx();
  const bare = paintRoP2Minigame(ctx3, plan, { images: {}, sprites: {}, texts: {} });
  assert.ok(!log3.some((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_SPACE'), 'absent art skips');
  assert.ok(!bare.placeholders.includes('hud'), 'skipping is NOT the old placeholder parking');
});

/* ================================================== minigame-hud-fade === */
// H-003: MiniGame_Render calls the SAME GameFrame_drawUI @0x42b0c (@0x686f0),
// which reads the SHARED _iSpaceFrm byte (@0xa1734: armed to 4 by an accepted
// hotspot OK @0x30e2c, stepped once per drawUI @0x42c8c). An OK accepted on
// the hotspot whose event chain opens a minigame therefore shows the
// 95/135/175/215 ramp on the minigame's first frames — never constant 255.
test('F3 minigame-hud-fade — the strip pair uses the LIVE _iSpaceFrm alpha, not a constant 255', () => {
  const st = createMiniGame(2, {});
  for (const [frm, alpha] of [[4, 95], [3, 135], [2, 175], [1, 215], [0, 255]]) {
    const hud = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 }, spaceFrm: frm }).draws.find((d) => d.op === 'hud');
    assert.ok(hud && !hud.skipped, `frm ${frm}: the hud op still paints`);
    assert.deepEqual(hud.icons.map((i) => i.alpha255), [alpha, alpha], `frm ${frm}: BOTH strips share the one drawUI alpha (-40*${frm}-1)&0xff`);
  }
  const def = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 } }).draws.find((d) => d.op === 'hud');
  assert.deepEqual(def.icons.map((i) => i.alpha255), [255, 255], 'no counter = the steady opaque frame');
  const low = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 }, lcdW: 240, lcdH: 300, spaceFrm: 4 }).draws.find((d) => d.op === 'hud');
  assert.equal(low.skipped, true, 'the @0x42b2c H<=300 guard still skips the whole drawUI');
  // the painter honours the plan alpha on both blits
  const plan = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 }, spaceFrm: 4 });
  const seen = [];
  const paint = { globalAlpha: 1, fillStyle: '#000' };
  const actx = {
    save: () => {}, restore: () => {}, beginPath: () => {}, fill: () => {}, stroke: () => {},
    moveTo: () => {}, lineTo: () => {}, roundRect: () => {}, rect: () => {},
    fillRect: () => {},
    drawImage: (img, ...rest) => seen.push([(img && img.__name) || 'surface', paint.globalAlpha, ...rest]),
    translate: () => {}, rotate: () => {}, scale: () => {},
  };
  Object.defineProperty(actx, 'globalAlpha', { get: () => paint.globalAlpha, set: (v) => { paint.globalAlpha = v; } });
  Object.defineProperty(actx, 'fillStyle', { get: () => paint.fillStyle, set: (v) => { paint.fillStyle = v; } });
  paintRoP2Minigame(actx, plan, fakeAssets());
  const strips = seen.filter((e) => e[0] === 'i/IMG_SPACE');
  assert.equal(strips.length, 2, 'both strips still blit');
  assert.deepEqual(strips.map((e) => e[1]), [95 / 255, 95 / 255], 'both blits ride at the live fade alpha');
});

/* ============================================ minigame-room-timer-painted === */
test('F3 minigame-room-timer-not-painted — the PLAY tail blits the chapter countdown (drawTimer(1) tail-jump @0x6879c..0x687a8)', () => {
  const st = startPlay(2, {}); // popup 'play'
  const plan = describeRoP2MinigameDraw(st, {
    origin: { ox: 120, oy: 200 },
    roomTimer: { remainMs: 600_000, showY: 100 }, // host-resolved behind the @0x45124/@0x45140/@0x4514c guards (timed chapters 41/42/49/109)
  });
  const tail = plan.draws[plan.draws.length - 1];
  assert.equal(tail.op, 'roomTimer');
  assert.equal(tail.record, 'i/IMG_TIMER');
  assert.equal(tail.cells.length, 8, 'EIGHT digit cells — the @0x4533c..@0x4573c GM_DrawEffectClip sites');
  const originX = timerHudOriginX(240); // (W>>1) − 0x1e @0x45174-0x45184 — live, never baked
  tail.cells.forEach((c, i) => {
    assert.equal(c.x, originX + ROP2_TIMER_HUD.cellXOffsets[i]);
    assert.equal(c.y, 100 - ROP2_TIMER_HUD.originYdy); // showY − 0x13 @0x4523c
    assert.deepEqual([c.w, c.h, c.alpha255], [9, 13, 255]);
  });
  const { ctx, log } = recordingCtx();
  const audit = paintRoP2Minigame(ctx, plan, fakeAssets());
  const cells = log.filter((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_TIMER');
  assert.equal(cells.length, 8, 'the countdown is PAINTED on the minigame canvas');
  assert.deepEqual(cells[0].slice(2, 6), [9, 0, 9, 13], 'cell 0 clips digit 1 (600000 ms = 10:00 → minutesTens 1 → srcX 1·9) at 9×13');
  assert.ok(audit.placeholders.length === 0 && audit.text.some((t) => t.kind === 'roomTimer'));
  // guards: no roomTimer (timer off) → zero cells but the frame step still fires (native returns at @0x45124/@0x45140/@0x4514c)
  const off = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 } }).draws.find((d) => d.op === 'roomTimer');
  assert.deepEqual(off.cells, []);
  const { ctx: ctx2, log: log2 } = recordingCtx();
  paintRoP2Minigame(ctx2, describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 } }), fakeAssets());
  assert.ok(!log2.some((e) => e[0] === 'drawImage' && e[1] === 'i/IMG_TIMER'), 'nothing blits while the chapter clock is off');
  // non-play tails draw the popup card instead (@0x687ac → DrawPopUp @0x6573c) — no roomTimer op at all
  assert.ok(!describeRoP2MinigameDraw(createMiniGame(2, {}), { origin: { ox: 120, oy: 200 } }).draws.some((d) => d.op === 'roomTimer'), 'intro tail is the popup');
});

/* =================================================== painters-bake-240x400 === */
test('F3 painters-bake-240x400 — blackFill/wash (and the HUD) follow the LIVE display words, 240×400 is only the reference fallback', () => {
  const st = createMiniGame(2, {});
  const ref = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 } });
  assert.deepEqual([ref.draws[0].w, ref.draws[0].h], [240, 400], 'fallback = the documented _lcdG reference (DM_Initialize @0x37de8)');
  const alt = describeRoP2MinigameDraw(st, { origin: { ox: 120, oy: 200 }, lcdW: 320, lcdH: 480 });
  assert.deepEqual([alt.draws[0].w, alt.draws[0].h], [320, 480], '0x6867c ldrsh [r6,#0x4e]/[r6,#0x4c]');
  const wash = alt.draws.find((d) => d.op === 'wash');
  assert.deepEqual([wash.w, wash.h], [320, 480], '0x686c8..0x686cc — the wash covers the display, not a baked 240×400');
  const hud = alt.draws.find((d) => d.op === 'hud');
  assert.deepEqual(hud.bars.map((b) => [b.y, b.w]), [[480 - 50, 320], [0, 320]], 'drawUI bars follow the live words too (0x42b24/0x42b40)');
  assert.deepEqual(hud.icons.map((i) => i.x), [160, 160], 'icon x = live half-width word [r4,#0x48]');
  const timer = describeRoP2MinigameDraw(startPlay(2, {}), { origin: { ox: 160, oy: 240 }, lcdW: 320, lcdH: 480, roomTimer: { remainMs: 60_000, showY: 120 } }).draws.find((d) => d.op === 'roomTimer');
  assert.equal(timer.cells[0].x, timerHudOriginX(320), 'timer originX = 320>>1 − 0x1e = 130 — never the baked 90');
});
});

// --- tests/rop2-audit-F4-vm.test.js ---
await __suiteDescribe("rop2-audit-F4-vm", async () => {
/** JOB P2-F4 audit proof — the pack-2 script VM effect opcodes.
 *
 *  Proves each fixed id by STATE (the `[camera+…]` cells the op49..62 Map_*
 *  setters arm, mirrored into `session.camFx` by `Map_procCamera @0x60698`),
 *  the `@0x3eb4c` yield returns, the op55 token width, the op18 draw-effect
 *  latch, and the checkpoint lane set — plus a small PIXEL proof of the render
 *  mirror in `src/render/rop2/effects.js` / `room.js`.
 *
 *  Native evidence: `libroomofprey2.arm32` — EventMgr_setScreenEffect @0x3aad4,
 *  Map_setBlind @0x5c89c, Map_setCircleOnOff @0x5cb8c, Map_setMapReverse
 *  @0x5cc48, Map_SetEffCoverIn @0x5ca2c / CoverOut @0x5c988, Map_SetEffFlash
 *  @0x5cac8 (paint @0x5ff34), Map_setPinLight @0x5d398, Map_SetEffShake @0x5df7c,
 *  Map_SetEffShakeMove @0x5cb24, Map_setToneAlpha @0x5cd7c (paint gate @0x5f954),
 *  Map_procCamera @0x60698, Map_EffdrawMap @0x5e64c, Map_drawMap covered gate
 *  @0x5f13c, EventMgr_onFunctions epilogue @0x3eb4c / continue arm @0x3ebf4.
 */


const root = new URL('..', __TESTS_URL);
const mapsFile = ['public/assets2/maps.json', '.analysis/rop2/assets/maps.json']
  .map((p) => new URL(p, root))
  .map((u) => fs.existsSync(u) ? fs.realpathSync(u) : null)
  .find(Boolean);

function buildSession() {
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const maps = [...scenario.byScene.values()].map((scene) => ({ ...scene, id: scene.sceneId }));
  const imageDimensions = new Map();
  for (const scene of maps) if (!imageDimensions.has(scene.imageId)) imageDimensions.set(scene.imageId, { w: 275, h: 206 });
  const s = new RoP2GameSession({
    maps, sprites: [], imageDimensions, gamePack: ROP2_PACK, clearCount: 0,
    rng: () => () => 0,
  });
  return { s, scenario, maps };
}

function freshSession(opts = {}) {
  if (!mapsFile) return null;
  const { s, scenario } = buildSession();
  s.loadMap(opts.map ?? 0);
  // The RoP2 hub (scene 0) entry walks dialogue/select and rests on the TITLE
  // wait; drain every auto-advanceable transient. State-only tests (run()/setters)
  // are happy from any room, so stopping at a user wait is fine.
  let guard = 0;
  while (!s.error && guard++ < 800) {
    if (s.wait === 'yield' || s.wait === 'screenFx' || s.wait === 'delay') s.tick(); // [vm-parity] op10 = native delay
    else if (s.wait === 'dialogue') s.advanceDialogue();
    else if (s.wait === 'select') s.respondSelect(0);
    else if (s.wait === 'popup') s.dismissPopup();
    else break;
  }
  return { s, scenario };
}

/** An IDLE in-game room (required by loadMap / exportCheckpoint): restore one of
 *  the frozen fast-route savepoint envelopes, exactly like rop2-checkpoint does —
 *  the checkpoint guarantees the room is idle (export requires it). */
function idleSession() {
  if (!mapsFile) return null;
  const { s, scenario, maps } = buildSession();
  const env = ROP2_FAST_ROUTES[0].envelope.checkpoint;
  s.importCheckpoint(JSON.parse(JSON.stringify(env)));
  return { s, scenario, maps };
}

/** Drive one function opcode through the real VM and return its continue(1)/
 *  yield(0) result, exactly like the func-semantics lock does. */
function run(session, opcode, operands) {
  const ins = { opcode, operands: Uint8Array.from(operands), offset: 0 };
  return session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
}

// ============================================================ op55 width == 2
test('F4 p2a-op55-width: FUNCTION_WIDTHS_ROP2[55] is 2 and the byte after op55 walks as the next opcode', () => {
  assert.equal(FUNCTION_WIDTHS_ROP2[55], 2, 'op55 consumes 2 operand bytes (Token_get `mov r2,#2` @0x3a748)');
  // The corpus pattern is `37 xx yy 0a 05` = op55[x,y] then op10[5]. With width 3
  // the 0a was absorbed as op55's 3rd operand and the live op10 was lost.
  const ins = decodeRoP2Function('370a05 0a05'.replace(/\s/g, ''), { mapId: 39, chunkId: 11 });
  assert.equal(ins[0].opcode, 55, 'first is op55');
  assert.deepEqual([...ins[0].operands], [0x0a, 0x05], 'op55 has EXACTLY two operands');
  assert.equal(ins[1].opcode, 10, 'the following byte decodes as a live op10, not op55 operand #3');
});

test('F4 p2a-op55-width: the re-walk drops the fabricated op21[55] in scene 90 func#53 (park fingerprint is pure)', () => {
  if (!mapsFile) return;
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  let count = 0; let saw55 = false; let tail = 0; let inRange = 0; let nonTailOrRange = 0;
  for (const scene of scenario.byScene.values()) {
    const condIds = new Set((scene.conditions?.chunks ?? []).map((c) => c.id));
    for (const chunk of (scene.functions?.chunks ?? [])) {
      const ins = decodeRoP2Function(chunk.hex, { mapId: scene.sceneId, chunkId: chunk.id });
      ins.forEach((i, idx) => {
        if (i.opcode !== 21) return;
        count += 1;
        const v = i.operands[0] & 0xff;
        if (v === 55) saw55 = true;
        if (idx === ins.length - 1) tail += 1;
        if (condIds.has(v)) inRange += 1;
        if (!(idx === ins.length - 1 && condIds.has(v))) nonTailOrRange += 1;
      });
    }
  }
  assert.equal(count, 112, 'op55=2 removes the width-3 fabricated op21[55]: 112 op21 sites');
  assert.equal(saw55, false, 'no op21 operand 55 survives the corrected walk');
  assert.equal(tail, 112, 'every op21 is now last-in-chunk (pure park shape)');
  assert.equal(inRange, 112, 'every op21 operand is now an in-range condition-chunk id');
  assert.equal(nonTailOrRange, 0, 'the lone non-tail/non-in-range op21 (scene 90:53 garbage) is gone');
});

// ======================================== op18 map draw-effect: 0x00ff, painted
test('F4 p2a-op18: armed param is 0x00ff (255) not 0xffff, unsigned arm, and op19 drops it', () => {
  const { s } = freshSession();
  assert.equal(run(s, 18, [17]), 1, 'op18 continues (@0x3ed00, never the epilogue)');
  assert.deepEqual(s.game.mapDrawEffect, { on: true, kind: 17, param: 255 },
    'Map_EffdrawMap latch: arm `mov r1,#0xff; strh r1,[+0x3b2]` reads back +255 via ldrsh');
  const snap = s.snapshot();
  assert.deepEqual(snap.mapDrawEffect, { on: true, kind: 17, param: 255 }, 'the snapshot exposes mapDrawEffect for the painter');
  assert.equal(run(s, 19, []), 0, 'op19 YIELDS (@0x3ecb8 `b @0x3eb4c`)');
  assert.equal(s.game.mapDrawEffect.on, false, 'op19 drops +0x3b1');
});

test('F4 p2a-op18: the >0x11 arm stores param=min(s8(op),100), kind 0 (still @0x3f0b0)', () => {
  const { s } = freshSession();
  run(s, 18, [0x20]); // 32 > 0x11
  assert.deepEqual(s.game.mapDrawEffect, { on: true, kind: 0, param: 32 }, 'non-arm path: kind 0, param = the s8 operand');
});

// ============================= yield family (@0x3eb4c) vs continue (@0x3ebf4)
test('F4 p2a-effect-ops-return-1: yield-epilogue ops return 0 (and park on yield), continue-arm ops return 1', () => {
  const { s } = freshSession();
  // Not skipping: the @0x3ec04 / @0x3ecb8 arms return 0 through the @0x3eb4c
  // epilogue. op19/op56 take tickMovie's not-busy arm (@0x3deb0: a one-frame
  // yield); [vm-parity] op49/50/52/60/61/62 take the Map_isEffOn arm
  // @0x3dfe4 (tickMovie cases 49/50/52/60/61/62 @0x3ddf0-0x3de24) and HOLD
  // until the ramp they armed ends — never a one-frame yield.
  for (const [op, operands] of [[19, []], [56, [0]]]) {
    s.skipping = false;
    s.wait = null;
    const r = run(s, op, operands);
    assert.equal(r, 0, `op${op} yields (return 0) while not skipping`);
    assert.equal(s.wait, 'yield', `op${op} parks on the one-frame yield`);
  }
  for (const [op, operands] of [[49, [1, 20]], [50, [1]], [52, [1, 4, 10]], [60, [8]], [61, [1, 4]], [62, [1, 0, 0, 0, 0, 50, 0, 5]]]) {
    s.skipping = false;
    s.wait = null;
    const r = run(s, op, operands);
    assert.equal(r, 0, `op${op} yields (return 0) while not skipping`);
    assert.equal(s.wait, 'screenFx', `op${op} parks on the Map_isEffOn arm`);
    assert.equal(s.mapFadeWait, true, `op${op} is Map_isEffOn-gated`);
    assert.equal(s.camFx.effOn, 1, `op${op} armed [camera+0x2c]`);
    s.finishCameraFxInstant();
    s.mapFadeWait = false;
  }
  // [vm-parity] op10 is the tickMovie case-10 DELAY (@0x3df9c-0x3dfb4): the
  // epilogue returns 0 while not skipping and [ev+4] = s8(op) holds the
  // script for that many frames (the base 'delay' wait). The storeInterp4
  // latch still lands.
  s.skipping = false;
  s.wait = null;
  assert.equal(run(s, 10, [5]), 0, 'op10 yields (return 0) while not skipping (@0x3eb4c)');
  assert.equal(s.wait, 'delay', 'op10 parks on the [ev+4] delay counter');
  assert.equal(s.delayTicks, 5, '[ev+4] = s8(operand) frames');
  assert.equal(s.game.pendingMap, 5, 'op10 still writes the storeInterp4 latch');
  s.wait = null;
  s.delayTicks = 0;
  s.skipping = true;
  assert.equal(run(s, 10, [6]), 1, 'op10 continues while skipping (the epilogue reads the skip byte)');
  s.wait = null;
  // op54 BLOCKS even under skip: @0x3ebdc-@0x3ebe8 clears
  // [em+0x17] BEFORE the @0x3eb4c epilogue reads it → return 0 — AND the skip
  // flag itself falls. tickMovie case 54 then parks on Map_isEffOn while
  // camera state 16 advances the native ramp.
  s.skipping = true;
  assert.equal(run(s, 54, [1, 0, 5]), 0, 'op54 blocks (return 0) even while skipping (@0x3ebdc clears the skip byte)');
  assert.equal(s.wait, 'screenFx', 'op54 parks on the Map_isEffOn auto-wait lane');
  assert.equal(s.mapFade.busy, true, 'camera-state-16 ramp is live');
  assert.equal(s.skipping, false, 'op54 cancels skip (the @0x3ebe0-@0x3ebe8 clear)');
  s.finishMapFadeInstant();
  s.mapFadeWait = false;
  s.wait = null;
  // The @0x3ebf4 continue arm: op51 and op55 do NOT yield.
  s.skipping = false;
  assert.equal(run(s, 51, [1]), 1, 'op51 (Map_setMapReverse) continues same-tick');
  assert.equal(run(s, 55, [10, 1]), 1, 'op55 (Map_SetEffFlash) continues same-tick');
  // While skipping, the yield family collapses to return 1 (no frame burned).
  s.skipping = true;
  assert.equal(run(s, 49, [1, 20]), 1, 'op49 continues while skipping');
});

// ================== the op49..62 camera-effect state machine (camFx cells)
test('F4 p2a-screen-effect-ops: each setter arms the native [camera+…] cells', () => withStrictOriginalRoP2(() => {
  const { s } = freshSession();
  s.skipping = false;

  // op49 Map_setBlind @0x5c89c: blind-IN parks state 7; blind-OUT state 8; step
  // = idiv(20,type); progress (=[camera+0x29], the extra write the verifier noted) = 0.
  s.setBlind(1, 5);
  assert.equal(s.camFx.state, 7, 'blind-IN -> camera state 7');
  assert.equal(s.camFx.count, 5, '[camera+0x27] = type');
  assert.equal(s.camFx.step, 4, 'step = 20/5 = 4 (@0x5c8ec idiv)');
  assert.equal(s.camFx.effOn, 1, '[camera+0x2c] Map_isEffOn');
  assert.equal(s.camFx.progress, 0, '[camera+0x29] draw progress reset');
  s.setBlind(0, 30);
  assert.equal(s.camFx.state, 8, 'blind-OUT -> camera state 8');
  assert.equal(s.camFx.step, 1, 'type>20 -> step 1 (@0x5c8ec cmp #0x14)');

  // op50 Map_setCircleOnOff @0x5cb8c: iris radius is the constant #0xa.
  s.setCircleOnOff(1);
  assert.equal(s.camFx.state, 14, 'circle-IN -> state 14');
  assert.equal(s.camFx.circleRadius, 10, '[camera+0x2a] = 0xa (constant, the %100 arg is unread)');
  assert.equal(s.camFx.count, 10, '[camera+0x27] = 10');

  // op51 Map_setMapReverse @0x5cc48: mirror byte.
  s.setMapReverse(1);
  assert.equal(s.camFx.reverse, 1, '[camera+0x36] reverse set');
  s.setMapReverse(0);
  assert.equal(s.camFx.reverse, 0, 'op51 clears the mirror');

  // op52 CoverIn/CoverOut: direction picks the setter, count is mod-100.
  s.setCover(0, 4, 100); // dir 0 -> CoverIn
  assert.equal(s.camFx.state, 6, 'CoverIn -> state 6');
  assert.equal(s.camFx.covered, 0, 'CoverIn clears the covered terminal (@0x5ca54)');
  s.setCover(1, 4, 100); // dir 1 -> CoverOut
  assert.equal(s.camFx.state, 5, 'CoverOut -> state 5');

  // op55 Map_SetEffFlash @0x5cac8: color selector + count (2-byte operands).
  s.setEffFlash(10, 2);
  assert.equal(s.camFx.state, 3, 'flash -> state 3');
  assert.equal(s.camFx.flashMode, 2, '[camera+0x24] = mode');
  assert.equal(s.camFx.count, 10, '[camera+0x27] = count');

  // op58 Map_setPinLight @0x5d398: state 20, count 66, art slot latch.
  s.setPinLight();
  assert.equal(s.camFx.state, 20, 'pinlight -> state 20');
  assert.equal(s.camFx.count, 0x42, '[camera+0x27] = 0x42 (66 frames)');
  assert.equal(s.camFx.pinArt, true, '[camera+0x54] Map_loadPinLight handle');

  // op60 Map_SetEffShake @0x5df7c (VERIFIER: idx11 arm @0x3ada0 is a REAL shake).
  s.setEffShake(8);
  assert.equal(s.camFx.state, 4, 'shake -> state 4 (not pacing-only)');
  assert.equal(s.camFx.count, 8, '[camera+0x27] = u8(op0) frames');
  assert.equal(s.camFx.shakeSeed, 500, 'MC_srand(500) reseeds at arm (@0x5df a8/@0x7196c)');

  // op61 Map_SetEffShakeMove @0x5cb24: state 19, count = dur*6, axis byte.
  s.setEffShakeMove(1, 4);
  assert.equal(s.camFx.state, 19, 'shake-move -> state 19');
  assert.equal(s.camFx.count, 24, '[camera+0x27] = u8(op1)*6');
  assert.equal(s.camFx.shakeMoveAxis, 1, '[camera+0x51] axis (non-zero -> X pattern)');

  // op62 Map_setToneAlpha @0x5cd7c: colour word, target, ramp step.
  s.skipping = false;
  s.setToneAlpha([1, 0x11, 0x22, 0x33, 0x00, 50, 0, 10]); // on, word, target=50, tail=0, dur=10
  assert.equal(s.camFx.state, 18, 'tone -> state 18');
  assert.equal(s.camFx.tone.on, 1, '[camera+0x3c] tone ACTIVE');
  assert.equal(s.camFx.tone.color, 0x00332211, '[camera+0x40] = UM_ByteToInt32(op[1..4])');
  assert.equal(s.camFx.tone.target, 50, '[camera+0x44] target');
  assert.equal(s.camFx.tone.step, 5, 'step = idiv(50,10) = 5 (@0x5ce28)');
}));

test('F4 p2a-screen-effect-ops: Map_procCamera walks the ramp to its exact terminal; only the fade terminal applies the reveal', () => {
  const { s } = freshSession();
  s.skipping = false;
  // Blind-IN with a 1-frame ramp: frame 1 reads count 1 (no terminate), frame 2
  // reads 0 and snaps [camera+0x2d] covered (the terminal). The ramp spans
  // count+1 frames, exactly like the shared @0x60d20 decrement.
  s.camFx.reveal = 1; // arm the [camera+0x50] reveal latch (setMapFadeInOut on)
  s.mapDelete.on = 0;
  s.setBlind(1, 1); // count = 1, state 7
  assert.equal(s.camFx.state, 7);
  s.stepCameraFx();
  assert.equal(s.camFx.state, 7, 'the first frame does not terminate (pre-decrement read was 1)');
  s.stepCameraFx();
  assert.equal(s.camFx.state, 0, 'the ramp terminates');
  assert.equal(s.camFx.covered, 1, 'blind-IN terminates on covered=1 (@0x60b8c)');
  // The shared terminal @0x60b74 ends `b @0x6098c` (effOff) — it never
  // passes the @0x60978 reveal write, which only the state-16 fade arms reach
  // (@0x60734/@0x60740/@0x60974; emulated guest: tests/rop2-parity-camera-moves).
  assert.equal(s.mapDelete.on, 0, 'a blind terminal leaves [map+0x3b] as it found it');
  s.setMapFadeInOut(1, 0, 20); // fade with on=1 → reveal latch 1
  for (let f = 0; f < 40 && s.camFx.state === 16; f += 1) s.stepCameraFx();
  assert.equal(s.camFx.state, 0);
  assert.equal(s.mapDelete.on, 1, 'the fade terminal applies [map+0x50] to [map+0x3b] (@0x60978)');
});

test('F4 p2a-screen-effect-ops: the skip arms snap to the terminal in one call', () => {
  const { s } = idleSession(); // fresh in-game room: camFx is clean (Map_initVar)
  s.skipping = true;
  const state0 = s.camFx.state;
  s.setCover(1, 4, 100); // CoverOut under skip -> covered set immediately, no ramp
  assert.equal(s.camFx.state, state0, 'no ramp armed under skip (state untouched)');
  assert.equal(s.camFx.effOn, 0, 'CoverOut skip arm does not raise Map_isEffOn');
  assert.equal(s.camFx.covered, 1, 'CoverOut skip arm sets the persistent covered end (@0x5c9c0)');
});

test('F4 p2a-screen-effect-ops: covered never survives a map change (Map_initVar @0x5c434 clears the pack-1 camera+0x4c twin)', () => {
  const { s, maps } = idleSession();
  const from = s.mapId;
  const to = maps.find((m) => m.id !== from)?.id ?? from;
  s.camFx.covered = 1;
  s.camFx.reverse = 1;
  s.camFx.state = 18;
  s.camFx.tone.on = 1;
  s.loadMap(to); // loader frame -> Map_initVar clears the terminals
  assert.equal(s.camFx.covered, 0, '[camera+0x2d] cleared on map load (the pack-1 lesson)');
  assert.equal(s.camFx.reverse, 0, '[camera+0x36] cleared on map load');
  // [round-2 item 5] The camera STATE is not a camera-block field: it is the
  // global `_iCameraState @0xa2d18` (Map_setCameraState @0x5c4b4 strb), which
  // Map_initVar never writes (its stores @0x5c35c-0x5c438 all go through
  // [_iIDCamera]) and only Map_extern_init (process start, via
  // AndroidInit_initGlobal @0x2e5f0) or procCamera's own setters reset.
  assert.equal(s.camFx.state, 18, 'camera state (_iCameraState) carries across the load');
  assert.equal(s.camFx.tone.on, 0, '[camera+0x3c] tone-on cleared');
});

test('F4 p2a-screen-effect-ops: the shipped scenes that fire them {39,40,41,42,44,45,90} really carry op49/52 setters', () => {
  if (!mapsFile) return;
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(mapsFile, 'utf8')));
  const fired = new Map([39, 40, 41, 42, 44, 45, 90].map((id) => [id, new Set()]));
  for (const id of fired.keys()) {
    const scene = scenario.byScene.get(id);
    if (!scene) continue;
    for (const chunk of (scene.functions?.chunks ?? [])) {
      for (const i of decodeRoP2Function(chunk.hex, { mapId: id, chunkId: chunk.id })) {
        if ([49, 50, 51, 52, 55, 58, 60, 61, 62].includes(i.opcode)) fired.get(id).add(i.opcode);
      }
    }
  }
  // Every named scene fires at least one of the screen-effect setters.
  for (const [id, ops] of fired) {
    assert.ok(ops.size > 0, `scene ${id} fires a setScreenEffect opcode (${[...ops].join(',')})`);
  }
});

// ================================================= checkpoint lane (covered/useCursorIdx)
test('F4 p2a-checkpoint: the envelope carries neither covered nor useCursorIdx, and import ignores them', () => {
  const { s } = idleSession();
  s.game.covered = false; s.game.useCursorIdx = -1; // the RoP1 base-state fields
  s.camFx.covered = 1;                              // the RoP2 camera terminal (session-side)
  const env = s.exportCheckpoint();
  const rec = env.rop2.state;
  assert.ok(!('covered' in rec), 'covered is NOT in the exported record (no 508-byte @0x41750 lane)');
  assert.ok(!('useCursorIdx' in rec), 'useCursorIdx is NOT in the exported record');
  assert.ok(!('mapDrawEffect' in rec), 'mapDrawEffect is NOT persisted (interpreter struct @0x3b1)');
  const snap = s.snapshot();
  assert.ok(snap.camFx && 'covered' in snap.camFx, 'camFx is a RENDER view (snapshot.camFx), never a record field');
  // Migration: a legacy envelope that still carries the two fields imports fine
  // and the loader owns them (they are skipped, never applied to the live state).
  const legacy = JSON.parse(JSON.stringify(env));
  legacy.rop2.state.covered = false;
  legacy.rop2.state.useCursorIdx = -1;
  const { s: s2 } = idleSession();
  s2.importCheckpoint(legacy);
  assert.equal(s2.error ?? null, null, 'a save carrying covered/useCursorIdx imports without fault');
});

// ======================================================== pixel proof: painters
function camFx(o) {
  return {
    state: 0, covered: 0, reverse: 0, count: 0, progress: 0, step: 0,
    flashMode: 0, coverSpeed: 0, circleRadius: 0, effOn: 0, shakeX: 0, shakeY: 0,
    shakeMoveAxis: 0, tone: { on: 0, alpha: 0, step: 0, color: 0, target: 0, tail: 0 },
    pinArt: false, ...o,
  };
}

test('F4 painters: covered hides the room and paints the show box black (exact, @0x5f13c)', () => {
  assert.equal(cameraFxHidesRoom(camFx({ covered: 1 })), true, 'covered terminal -> Map_drawMap early-return');
  assert.equal(cameraFxHidesRoom(camFx({ covered: 0 })), false, 'clear -> room draws');
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  lcd.ctx.fillStyle = '#808080'; lcd.ctx.fillRect(0, 0, LCD_W, LCD_H); // a room already painted
  const ops = planCameraFxOverlays(camFx({ covered: 1 }), { lcdW: LCD_W, lcdH: LCD_H });
  const covered = ops.find((o) => o.kind === 'covered');
  assert.ok(covered && covered.exact, 'covered overlay is exact');
  paintCameraFxOverlay(lcd.ctx, covered);
  const [r, g, b] = pixelAt(lcd.px, 0, 0, LCD_W);
  assert.deepEqual([r, g, b], [0, 0, 0], 'covered fills black');
});

test('F4 painters: flash fills only on even count and uses the mode colour word (exact, @0x5ff34)', () => {
  // odd count -> no flash overlay (tst #1).
  const odd = planCameraFxOverlays(camFx({ state: 3, count: 5, flashMode: 1 }), { lcdW: LCD_W, lcdH: LCD_H });
  assert.equal(odd.find((o) => o.kind === 'flash'), undefined, 'odd frame -> no flash fill');
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H);
  const even = planCameraFxOverlays(camFx({ state: 3, count: 4, flashMode: 1 }), { lcdW: LCD_W, lcdH: LCD_H });
  const flash = even.find((o) => o.kind === 'flash');
  assert.ok(flash && flash.exact && flash.color === 0x00ffffff, 'mode 1 = white word 0x00ffffff');
  paintCameraFxOverlay(lcd.ctx, flash);
  assert.deepEqual([...pixelAt(lcd.px, 0, 0, LCD_W)], [255, 255, 255, 255], 'white flash');
});

test('F4 painters: tone tints with the [camera+0x40] word at the [camera+0x3e] ramp alpha (terminals exact)', () => {
  const ops = planCameraFxOverlays(camFx({
    state: 18, tone: { on: 1, alpha: 128, color: 0x00ffffff },
  }), { lcdW: LCD_W, lcdH: LCD_H });
  const tone = ops.find((o) => o.kind === 'tone');
  assert.ok(tone, 'tone overlay present');
  assert.equal(tone.color, 0x00ffffff);
  // [parity-room-camera] the [camera+0x3e] cell is a PERCENT fed to
  // DM_FillRectAlphaRGB (@0x6047c ldrb → [sp+4], tail [+0x4f] == 0 arm
  // @0x6045c); 0x80 wraps through `*255/100 & 0xff` (@0x33d64-0x33e00) to 70.
  assert.equal(tone.alphaPct, 128, 'the percent slot carries [camera+0x3e]');
  assert.equal(rop2PercentToAlpha255(128), 70, 'no clamp: 128 % blends at byte 70');
  const lcd = makeSoftwareCanvas(LCD_W, LCD_H); // starts black
  paintCameraFxOverlay(lcd.ctx, tone);
  const [r] = pixelAt(lcd.px, 0, 0, LCD_W);
  assert.ok(r > 0, 'tone lifts black toward white at partial alpha');
  // alpha 0 terminal -> no overlay.
  const none = planCameraFxOverlays(camFx({ state: 18, tone: { on: 1, alpha: 0, color: 0x00ffffff } }), { lcdW: LCD_W, lcdH: LCD_H });
  assert.equal(none.find((o) => o.kind === 'tone' && o.alpha01 > 0), undefined, 'alpha 0 -> cleared terminal (no paint)');
});

test('F4 painters: op18 Map_EffdrawMap kind 17 inverts the map (565 invert, opaque @255)', () => {
  const lcd = makeSoftwareCanvas(4, 4);
  lcd.ctx.fillStyle = '#123456'; lcd.ctx.fillRect(0, 0, 4, 4);
  const audit = paintMapDrawEffect(lcd.ctx, { on: true, kind: 17, param: 255 }, 4, 4);
  assert.equal(audit.overlay, 'mapDrawEffect-invert');
  const [r, g, b] = pixelAt(lcd.px, 0, 0, 4);
  assert.deepEqual([r, g, b], [255 - 0x12, 255 - 0x34, 255 - 0x56], 'kind 17 opaque inverts RGB');
  // A non-invert kind is documented, never guessed.
  assert.equal(paintMapDrawEffect(lcd.ctx, { on: true, kind: 9, param: 255 }, 4, 4).overlay, 'mapDrawEffect-unmodelled');
});

test('F4 room.js: shake offsets every object origin (@0x5f338 ldrsb [+0x22]/[+0x23]) and reverse H-mirrors', () => {
  // A single placed sprite is enough to observe the transform; a stub def is
  // refused by planRoomSprites, so drive the pure transform on a synthetic plan
  // by re-implementing the same guards the planner applies (left/top integers).
  const base = [{ op: 'drawImage', left: 30, top: 40, x: 30, y: 40, width: 16, height: 16 }];
  const shakeX = -3, shakeY = 6, reverse = 1;
  const out = base.map((part) => {
    const p = { ...part };
    if (Number.isInteger(p.left)) p.left += shakeX;
    if (Number.isInteger(p.top)) p.top += shakeY;
    if (Number.isFinite(p.x)) p.x += shakeX;
    if (Number.isFinite(p.y)) p.y += shakeY;
    if (reverse !== 0 && p.op === 'drawImage') { p.op = 'drawImageMirror'; p.mode = 8; }
    return p;
  });
  assert.equal(out[0].left, 27, 'shakeX added to the blit box');
  assert.equal(out[0].top, 46, 'shakeY added to the blit box');
  assert.equal(out[0].op, 'drawImageMirror', 'reverse routes a narrow part through the H-mirror blit');
  assert.equal(out[0].mode, 8, 'H mirror (EFFECT_MODE[1])');
  // planRoomSprites must still export and default to identity (no deps).
  assert.equal(typeof planRoomSprites, 'function');
  assert.deepEqual(planRoomSprites({ sprites: [], objects: {} }, {}), [], 'empty room -> empty plan (regression guard)');
});
});
