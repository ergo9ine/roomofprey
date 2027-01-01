// Consolidated unit suite (6 source files): tests/unit/rop6/rop6-core-fast-p2.test.js
import { describe as __suiteDescribe } from 'node:test';
import { createRoP6Boot, createRoP6PlayLoop, createRoP6TitleHosts, ROP6_FIELD_HOLD_FRAMES, rop6FieldRecord } from '../../../src/packs/rop6/host/boot.js';
import { createRoP6ScratchRaster } from '../../../src/packs/rop6/core/minigames/scratch.js';
import { getRoP6Cell, getRoP6Text, parseRoP6Tables } from '../../../src/packs/rop6/core/tables.js';
import { createRoP6SlmResolver, parseRoP6Field, parseRoP6SlmIndex, ROP6_SLM_DIR } from '../../../src/packs/rop6/render/field.js';
import { hudPaintOps, resolveRoP6SpriteFrames, ROP6_HUD_COUNT_MAX, ROP6_HUD_ICON_REST, ROP6_HUD_ICON_SIZE, ROP6_HUD_SLIDE_X } from '../../../src/packs/rop6/render/hud-paint.js';
import { createRoP6DialDigits, createRoP6GroupClock, paintRoP6InplayList, planRoP6ElementArt, planRoP6FormArt, planRoP6KeypadDigits, planRoP6LockpickWidgets, planRoP6PassDecodeWidgets, planRoP6RollWheels, planRoP6TalentTimer, ROP6_FORM_STATIC_SKINS, ROP6_INPLAY_IMAGE_SETS, ROP6_KEYPAD_DIGIT_DATA, ROP6_KEYPAD_EMPTY, ROP6_KEYPAD_EMPTY_CURSOR, ROP6_LOCKPICK_PIN_BASE, ROP6_PASSDECODE_INPUT_BASE, ROP6_PASSDECODE_OFFSETS, ROP6_PASSDECODE_RECORD_BASE, ROP6_PASSDECODE_TRY_GLYPHS, ROP6_ROLL_BANK, ROP6_ROLL_MODE_OFF, ROP6_SCRATCH_BG, ROP6_TALENT_RING, roP6DialDigitData, roP6DialVisible, roP6ElementSkin, roP6GroupFrame, roP6KeypadVisible, roP6ShopIconData, roP6TalentVisible, stepRoP6DialDigits } from '../../../src/packs/rop6/render/inplay-art.js';
import { invenPaintOps, rop6InvenFadeAlpha } from '../../../src/packs/rop6/render/inventory-painter.js';
import { loadRoP6MainMenuArt, paintRoP6MainMenu, planRoP6MainMenu } from '../../../src/packs/rop6/render/main-menu-painter.js';
import { paintRoP6MissionPlan, planRoP6MissionPaint } from '../../../src/packs/rop6/render/mission-paint.js';
import { rop6PaintScreenRateFrame, screenRateOps } from '../../../src/packs/rop6/render/screen-rate-painter.js';
import { rop6BlitSpriteData } from '../../../src/packs/rop6/render/ui-art-host.js';
import { paintRoP6FramePlanned, planRoP6Frame } from '../../../src/packs/rop6/render/frame.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { createRop6AssetLoader } from '../../../src/packs/rop6/resources/assets.js';
import { rop6UiFormElements } from '../../../src/packs/rop6/ui/binder.js';
import { parseRoP6Form, parseRoP6Forms } from '../../../src/packs/rop6/ui/forms.js';
import { hitsRoP6Hud, mountRoP6Hud, ROP6_HUD_BUTTONS, ROP6_HUD_CLOSE_MOTS, ROP6_HUD_FORM_ID, ROP6_HUD_TOGGLES, showRoP6Hud, stepRoP6Hud, tapRoP6Hud, visibleRoP6HudCells } from '../../../src/packs/rop6/ui/hud.js';
import { dragRoP6Inven, hitsRoP6Inven, invenDetail, keyRoP6Inven, mountRoP6Inven, ROP6_INVEN_DETAIL_ROWS, ROP6_INVEN_FORM_ID, ROP6_INVEN_FORM_POS, ROP6_INVEN_KEY, ROP6_INVEN_MERGE_SET, ROP6_INVEN_TINTS, ROP6_INVEN_TYPES, rop6InvenCheckPass, rop6InvenMergeRecipe, rop6InvenPassIdx, rop6InvenSlotCells, rop6InvenZoneIdx, showRoP6Inven, showRoP6InvenMergeFail, stepRoP6Inven, tapRoP6Inven, visibleRoP6InvenCells } from '../../../src/packs/rop6/ui/inventory-screen.js';
import { mountRoP6MainMenuHub, ROP6_MAINMENU_ARMS, ROP6_MAINMENU_BGM, ROP6_MAINMENU_BUTTONS, ROP6_MAINMENU_CONTENT, ROP6_MAINMENU_FORM, ROP6_MAINMENU_REFUSALS, ROP6_MAINMENU_SET07, ROP6_MAINMENU_TEXT_COLORS, roP6MainMenuContinueText, roP6MainMenuRate, roP6MainMenuVoiceMissing } from '../../../src/packs/rop6/ui/main-menu.js';
import { bindRoP6MissionInputs, createRoP6MissionModel, missionHintColor, missionHintFrame, missionReleaseOnHide, missionReleaseOnScroll, missionSubFrame, mountRoP6MissionScreen, ROP6_MISSION_BINDS, ROP6_MISSION_FORM_ID, ROP6_MISSION_HINT_LIST, ROP6_MISSION_HINT_PARTS, ROP6_MISSION_MEMBERS, ROP6_MISSION_TEXT, rop6MissionAlignDecode, rop6MissionHintRowRect, rop6MissionHintScroll, rop6MissionLocationForField } from '../../../src/packs/rop6/ui/mission.js';
import { mountRoP6Popup } from '../../../src/packs/rop6/ui/popup.js';
import { ROP6_SAVELOAD_MEMBERS } from '../../../src/packs/rop6/ui/save-load.js';
import { createRoP6ScreenRate, mountRoP6ScreenRate } from '../../../src/packs/rop6/ui/screen-rate.js';
import { ROP6_EP_ARROWS, ROP6_EP_CLOSE, ROP6_EP_LIST_AREA, ROP6_EP_OVERVIEW_TWINS, ROP6_EP_TABS, ROP6_EPISODE_ENTRY_RECTS, rop6AbsoluteRects } from '../../../src/packs/rop6/ui/screens.js';
import { rop6AdjustFormTree } from '../../../src/packs/rop6/ui/summary.js';
import { PackError } from '../../../src/platform/primitives/errors.js';
import { decodeFttEntry, parseFttContainer } from '../../../src/platform/primitives/ftt-container.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { before } from 'node:test';
import { fileURLToPath } from 'node:url';
const __TESTS_URL = new URL('../../__virtual__.test.js', import.meta.url).href;

const __TRACKED_GLOBALS = [
  'window', 'document', 'location', 'localStorage', 'sessionStorage', 'navigator',
  'fetch', 'Image', 'Audio', 'AudioContext', 'webkitAudioContext',
  'requestAnimationFrame', 'cancelAnimationFrame', 'createImageBitmap',
  'HTMLCanvasElement', 'HTMLElement', 'CustomEvent', 'Event', 'PointerEvent',
  'KeyboardEvent', 'MouseEvent', 'ResizeObserver', 'matchMedia',
  'devicePixelRatio', 'innerWidth', 'innerHeight', 'screen', 'history',
  'indexedDB', 'IDBKeyRange', 'performance',
];
function __snapshotGlobals() {
  const globals = new Map();
  for (const k of __TRACKED_GLOBALS) {
    globals.set(k, Object.getOwnPropertyDescriptor(globalThis, k) ?? null);
  }
  const env = { ...process.env };
  return { globals, env, dateNow: Date.now };
}
function __restoreGlobals(snap) {
  Date.now = snap.dateNow;
  for (const [k, desc] of snap.globals) {
    try {
      if (desc === null) delete globalThis[k];
      else Object.defineProperty(globalThis, k, desc);
    } catch { /* non-configurable builtin */ }
  }
  for (const k of Object.keys(process.env)) {
    if (!(k in snap.env)) delete process.env[k];
  }
  for (const [k, v] of Object.entries(snap.env)) {
    if (process.env[k] !== v) process.env[k] = v;
  }
}

// --- tests/rop6-hud.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop6-hud", async () => {
/** Pack-6 G8 HUD: form-1 state + taps + paint ops on the real shipped data.
 *
 * Real inputs: `public/assets6/blobs/gameui.png/1_0.bin` (the form),
 * `0.bin` (the name pool). Every rect/offset below is a blob fact; every
 * transition cites `IngameGame` in the main guest.
 */

const ROOT = path.dirname(path.dirname(fileURLToPath(__TESTS_URL)));
const FORM = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '1_0.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '0.bin')));

function mount() {
  return mountRoP6Hud(parseRoP6Form(FORM, { formIndex: 0 }), FORM, INFO);
}

test('rop6 hud: form 1 mounts 23 registered cells at pinned rects', () => {
  const m = mount();
  assert.equal(m.formId, ROP6_HUD_FORM_ID);
  assert.equal(Object.keys(m.cells).length, 23);
  // [P6-C18] cells are the OnResize-anchored rects (rop6AdjustFormTree =
  // Anchor2 writeback), not the authored blob rects: Item/Talk/Tog anchor
  // right (align 0x80/0x88), Back anchors bottom (align 0x78, 577,0 ->
  // 576,705), Menu is align-0 identity.
  assert.deepEqual(
    (({ x, y, w, h }) => ({ x, y, w, h }))(m.cells._pnlTMenuBut),
    { x: 0, y: 0, w: 119, h: 120 },
  );
  assert.deepEqual(
    (({ x, y, w, h }) => ({ x, y, w, h }))(m.cells._pnlTBackBut),
    { x: 576, y: 705, w: 128, h: 63 },
  );
  assert.deepEqual(
    (({ x, y, w, h }) => ({ x, y, w, h }))(m.cells._pnlTItemBut),
    { x: 1114, y: 0, w: 166, h: 86 },
  );
  // the co-located toggle twins (hud-toggle-twin-tie: disambiguated by state)
  assert.deepEqual(m.cells._pnlTItemTogOn, { ...m.cells._pnlTItemTogOn, x: 1215, y: 125, w: 65, h: 77 });
  assert.deepEqual(m.cells._pnlTItemTogOff, { ...m.cells._pnlTItemTogOff, x: 1215, y: 125, w: 65, h: 77 });
});

test('rop6 hud: anchored twins are pairwise disjoint (native fixture)', () => {
  // [P6-C18] On device the five hit twins never overlap, so a finger cannot
  // hit two buttons at once; the old authored cluster at the origin was a
  // port artefact. Reverse-z order is kept in tapRoP6Hud regardless.
  const m = mount();
  const twins = ['_pnlTMenuBut', '_pnlTItemBut', '_pnlTBackBut', '_pnlTTalk', '_pnlTItemTogOn'];
  const rects = twins.map((n) => ({ n, ...m.cells[n] }));
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      const a = rects[i]; const b = rects[j];
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      assert.equal(overlap, false, `${a.n} vs ${b.n}`);
    }
  }
});

test('rop6 hud: anchor refusal is loud, never an authored fallback [audit A-03]', () => {
  // The device has no authored-rect fallback (Anchor2 writes back
  // unconditionally @0x1b3afc); truncated form bytes must throw the
  // module error instead of silently returning the authored cluster.
  const form = parseRoP6Form(FORM, { formIndex: 0 });
  assert.throws(() => mountRoP6Hud(form, FORM.slice(0, 100), INFO), /rop6-hud:mount: anchor cascade refused/);
});

test('rop6 hud: button table pins the four Mot arms', () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(ROP6_HUD_BUTTONS).map(([b, s]) => [b, s.mot])),
    { menu: 4, item: 0, back: 1, talk: 2 },
  );
  assert.deepEqual(ROP6_HUD_CLOSE_MOTS, { menu: 1, item: 2, back: 3 });
  assert.equal(ROP6_HUD_TOGGLES.togOn.open, true);
  assert.equal(ROP6_HUD_TOGGLES.togOff.open, false);
});

test('rop6 hud: BackBut shows iff backFlag != -1 (@0x15e3c4-3cc)', () => {
  const neg = showRoP6Hud({ mount: mount(), backFlag: -1 });
  assert.ok(!neg.visible.includes('_sgBackBut'));
  assert.ok(!neg.hits.some((h) => h.button === 'back'));
  const zero = showRoP6Hud({ mount: mount(), backFlag: 0 });
  assert.ok(zero.visible.includes('_sgBackBut'));
  assert.ok(zero.hits.some((h) => h.button === 'back'));
});

test('rop6 hud: OnConstruct visibility — no items, nothing armed', () => {
  const st = showRoP6Hud({ mount: mount(), backFlag: -1 });
  // MenuBut alone: authored visible (0x400001), never touched; the timer is
  // authored hidden and IngameGame never shows it (hud-timer-show-writer).
  assert.deepEqual(st.visible, ['_sgMenuBut']);
  assert.equal(st.hits.length, 1); // menu twin only (toggle hitbox gated on armed item)
  assert.ok(!st.hits.some((h) => h.name === '_pnlTItemTogOff'));
});

test('rop6 hud: OnConstruct visibility — got items + use armed', () => {
  const st = showRoP6Hud({
    mount: mount(), gotCount: 3, useArmed: true, armedSlot: 1, armedItem: 12,
    talkScript: 2009, backFlag: 7,
  });
  for (const n of ['_sgItemBut', '_pnlItemDraw', '_pnlPassFace', '_pnlPassName',
    '_sgItemOnBack', '_sgItemTogOn', '_sgUsing', '_sgTalkBut', '_sgBackBut']) {
    assert.ok(st.visible.includes(n), `visible: ${n}`);
  }
  for (const n of ['_sgItemOffBack', '_sgItemTogOff', '_sgChecking']) {
    assert.ok(!st.visible.includes(n), `hidden: ${n}`);
  }
  assert.ok(st.hits.some((h) => h.name === '_pnlTItemTogOn'));
});

test('rop6 hud: OnConstruct visibility — armed slot without use flag', () => {
  const st = showRoP6Hud({ mount: mount(), gotCount: 1, armedSlot: 0, armedItem: 5 });
  for (const n of ['_sgItemOffBack', '_sgItemTogOff', '_sgChecking', '_pnlItemDraw']) {
    assert.ok(st.visible.includes(n), `visible: ${n}`);
  }
  assert.ok(!st.visible.includes('_sgItemOnBack'));
});

test('rop6 hud: taps arm Mot; a second tap is swallowed while armed', () => {
  const st = showRoP6Hud({ mount: mount() }); // menu owns the origin alone
  const r = tapRoP6Hud(st, 3, 3);
  assert.deepEqual(r.intent, { type: 'rop6-hud-mot', button: 'menu', mot: 4 });
  assert.equal(st.mot, 4);
  assert.deepEqual(tapRoP6Hud(st, 3, 3).intent, null);
  const c = stepRoP6Hud(st);
  assert.deepEqual(c.intent, { type: 'rop6-hud-close', button: 'menu', mot: 4 });
  assert.equal(st.mot, -1);
  assert.deepEqual(stepRoP6Hud(st).intent, null);
});

test('rop6 hud: each button arms its own Mot', () => {
  // [P6-C18] taps land at the anchored twin centres (native values above).
  const at = (st, name) => {
    const h = st.hits.find((x) => x.name === name);
    assert.ok(h, name);
    return tapRoP6Hud(st, h.x + (h.w >> 1), h.y + (h.h >> 1)).intent;
  };
  const item = showRoP6Hud({ mount: mount(), gotCount: 1 });
  assert.deepEqual(at(item, '_pnlTItemBut'), { type: 'rop6-hud-mot', button: 'item', mot: 0 });
  const back = showRoP6Hud({ mount: mount(), backFlag: 1 });
  assert.deepEqual(at(back, '_pnlTBackBut'), { type: 'rop6-hud-mot', button: 'back', mot: 1 });
  const talk = showRoP6Hud({ mount: mount(), talkScript: 2009 });
  assert.deepEqual(at(talk, '_pnlTTalk'), { type: 'rop6-hud-mot', button: 'talk', mot: 2 });
});

test('rop6 hud: anchored twins do not steal each other at the origin', () => {
  // [P6-C18] replaces the old authored-overlap precedence test: anchored
  // twins are disjoint, so the origin hits Menu alone even with Item/Talk
  // live, and each anchored centre hits only its own button. Reverse-z
  // resolution in tapRoP6Hud is unchanged for any host-origin overlap.
  const st = showRoP6Hud({ mount: mount(), gotCount: 2, talkScript: 2009, backFlag: 1 });
  assert.deepEqual(tapRoP6Hud(st, 3, 3).intent, { type: 'rop6-hud-mot', button: 'menu', mot: 4 });
  const st2 = showRoP6Hud({ mount: mount(), gotCount: 2, talkScript: 2009, backFlag: 1 });
  assert.deepEqual(tapRoP6Hud(st2, 60, 60).intent, { type: 'rop6-hud-mot', button: 'menu', mot: 4 });
  const st3 = showRoP6Hud({ mount: mount(), gotCount: 2, talkScript: 2009, backFlag: 1 });
  assert.deepEqual(tapRoP6Hud(st3, 640, 736).intent, { type: 'rop6-hud-mot', button: 'back', mot: 1 });
});

test('rop6 hud: toggle flips the panel and re-derives hits', () => {
  const st = showRoP6Hud({ mount: mount(), gotCount: 1, armedSlot: 0, armedItem: 9 });
  const tog = st.hits.find((h) => h.role === 'toggle');
  assert.equal(tog.name, '_pnlTItemTogOff');
  assert.deepEqual(tapRoP6Hud(st, tog.x + 1, tog.y + 1).intent, { type: 'rop6-hud-toggle', open: true });
  assert.ok(st.visible.includes('_sgItemOnBack'));
  assert.ok(st.hits.some((h) => h.name === '_pnlTItemTogOn'));
});

test('rop6 hud: paint ops carry the icon + count over visible art', () => {
  const st = showRoP6Hud({
    mount: mount(), gotCount: 2, useArmed: true, armedSlot: 1, armedItem: 12,
  });
  const ops = hudPaintOps(st, st.mount.cells, { x: 0, y: 0 }, 42);
  const icon = ops.find((o) => o.t === 'icon');
  assert.ok(icon);
  assert.equal(icon.slot, 1);
  assert.equal(icon.item, 12);
  assert.equal(icon.size, ROP6_HUD_ICON_SIZE); // fixed scale 90 @_pnlItemDraw__OnDraw @T 0x1aee4a
  assert.equal(icon.alpha, ROP6_HUD_ICON_REST); // shown-rest state-1 alpha 100 @T 0x1aee66
  assert.equal(icon.slideX, 0);
  assert.equal(ops.some((o) => o.t === 'num'), false); // _pnlItemDraw__OnDraw draws no digit
  const frames = ops.filter((o) => o.t === 'frame');
  const marks = ops.filter((o) => o.t === 'marker');
  // visible art -> resting frames, visible panels -> markers
  assert.equal(frames.length + marks.length, st.visible.length);
  assert.ok(frames.some((o) => o.panel === '_sgMenuBut' && o.state === 1));
  assert.ok(marks.some((o) => o.panel === '_pnlPassFace'));
  // numeric raster: ops must land pixels; an empty list must not
  const raster = (list) => {
    const px = new Uint8Array(1280 * 768);
    for (const o of list) {
      if (o.t === 'icon') {
        const r = o.size >> 1;
        for (let y = o.cy - r; y < o.cy + r; y += 1) {
          for (let x = o.cx - r; x < o.cx + r; x += 1) {
            if (x >= 0 && y >= 0 && x < 1280 && y < 768) px[y * 1280 + x] = 1;
          }
        }
      } else if (o.t === 'frame' || o.t === 'marker' || o.t === 'num') {
        const x0 = Math.max(0, o.x); const y0 = Math.max(0, o.y);
        const x1 = Math.min(1280, o.x + o.w); const y1 = Math.min(768, o.y + o.h);
        for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) px[y * 1280 + x] = 1;
      }
    }
    return px.reduce((a, b) => a + b, 0);
  };
  // floor re-based: the timer markers (never painted on device) are gone
  assert.ok(raster(ops) > 40000, `ops land pixels, got ${raster(ops)}`);
  assert.equal(raster([]), 0);
});

test('rop6 hud: paint omits the icon with no armed item', () => {
  const st = showRoP6Hud({ mount: mount(), gotCount: 1 });
  assert.equal(hudPaintOps(st).some((o) => o.t === 'icon'), false);
});

test('rop6 hud: origin offsets every hit', () => {
  const st = showRoP6Hud({ mount: mount(), origin: { x: 10, y: 20 } });
  const h = st.hits.find((x) => x.button === 'menu');
  assert.equal(h.x, st.mount.cells._pnlTMenuBut.x + 10);
  assert.equal(h.y, st.mount.cells._pnlTMenuBut.y + 20);
});

test('rop6 hud: backFlag defaults to the refused -1 (hidden Back)', () => {
  const st = showRoP6Hud({ mount: mount() });
  assert.equal(st.backFlag, -1);
  assert.ok(!st.visible.includes('_sgBackBut'));
});

test('rop6 hud: icon alpha/slideX fork on the OnBack bit15 (useArmed)', () => {
  // shown-rest (bit15 clear, state 1): fixed size 90, alpha 100, slideX 0, NO digit (@T 0x1aede4)
  const on = showRoP6Hud({
    mount: mount(), gotCount: 1, useArmed: true, armedSlot: 0, armedItem: 9,
  });
  const onIcon = hudPaintOps(on).find((o) => o.t === 'icon');
  assert.ok(onIcon);
  assert.equal(onIcon.size, ROP6_HUD_ICON_SIZE);
  assert.equal(onIcon.alpha, ROP6_HUD_ICON_REST);
  assert.equal(onIcon.slideX, 0);
  assert.equal(hudPaintOps(on).some((o) => o.t === 'num'), false);
  // hidden (bit15 set): fixed size 90, alpha = [0x108]*10, slideX = ROP6_HUD_SLIDE_X[[0x108]], no digit
  const off = showRoP6Hud({ mount: mount(), gotCount: 1, armedSlot: 0, armedItem: 9 });
  const hid = hudPaintOps(off, off.mount.cells, off.origin, 4);
  const hidIcon = hid.find((o) => o.t === 'icon');
  assert.ok(hidIcon);
  assert.equal(hidIcon.size, ROP6_HUD_ICON_SIZE);
  assert.equal(hidIcon.alpha, 40);
  assert.equal(hidIcon.slideX, ROP6_HUD_SLIDE_X[4]);
  assert.equal(hid.some((o) => o.t === 'num'), false);
  // hidden clamps 42 -> idx 9 (alpha 90, slideX ROP6_HUD_SLIDE_X[9])
  const big = hudPaintOps(off, off.mount.cells, off.origin, 42);
  const bigIcon = big.find((o) => o.t === 'icon');
  assert.equal(bigIcon.size, ROP6_HUD_ICON_SIZE);
  assert.equal(bigIcon.alpha, ROP6_HUD_COUNT_MAX * 10);
  assert.equal(bigIcon.slideX, ROP6_HUD_SLIDE_X[ROP6_HUD_COUNT_MAX]);
  assert.equal(big.some((o) => o.t === 'num'), false);
  // hidden + [0x108]<=0: alpha 0 omits the icon; no digit op
  for (const c of [0, -3]) {
    const ops = hudPaintOps(off, off.mount.cells, off.origin, c);
    assert.equal(ops.some((o) => o.t === 'num'), false);
    assert.equal(ops.some((o) => o.t === 'icon'), false);
  }
});

test('rop6 hud: pass panels show when armed, art only with a pass char', () => {
  const st = showRoP6Hud({
    mount: mount(), gotCount: 1, useArmed: true, armedSlot: 0, armedItem: 9,
  });
  assert.ok(st.visible.includes('_pnlPassFace'));
  assert.ok(st.visible.includes('_pnlPassName'));
  assert.equal(hudPaintOps(st).some((o) => o.t === 'passface'), false);
  const armed = showRoP6Hud({
    mount: mount(), gotCount: 1, useArmed: true, armedSlot: 0, armedItem: 9,
    passChar: 3, passName: '여울',
  });
  const ops = hudPaintOps(armed);
  const face = ops.find((o) => o.t === 'passface');
  assert.ok(face);
  assert.equal(face.char, 3);
  const pname = ops.find((o) => o.t === 'passname');
  assert.ok(pname);
  assert.equal(pname.text, '여울');
});

test('rop6 hud: resting frames are state-1 pair1 from the kind-4 tails', () => {
  const m = mount();
  assert.deepEqual(m.frames._sgMenuBut, { state: 1, set: 2, data: 0 });
  assert.deepEqual(m.frames._sgTimer, { state: 1, set: 8, data: 0 });
  assert.deepEqual(m.frames._sgItemBut, { state: 1, set: 13, data: 0 });
  assert.deepEqual(m.frames._sgBackBut, { state: 1, set: 6, data: 0 });
  assert.deepEqual(m.frames._sgTalkBut, { state: 1, set: 5, data: 0 });
  assert.deepEqual(m.frames._sgItemTogOn, { state: 1, set: 15, data: 10 });
  assert.deepEqual(m.frames._sgItemTogOff, { state: 1, set: 15, data: 6 });
  assert.deepEqual(m.frames._sgUsing, { state: 1, set: 15, data: 17 });
  assert.deepEqual(m.frames._sgChecking, { state: 1, set: 15, data: 14 });
});

test('rop6 hud: resting frames resolve real pixels through the loader', async () => {
  const fetchBytes = async (p) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', p)));
  const loader = createRop6AssetLoader({ fetchBytes });
  const load = {
    loadImage: (set, img) => loader.loadImage(set, img),
    fetchSpriteSet: (set) => fetchBytes(`blobs/sprite.png/1_${set}.bin`),
  };
  const st = showRoP6Hud({
    mount: mount(), gotCount: 2, useArmed: true, armedSlot: 1, armedItem: 12,
    talkScript: 2009, backFlag: 7,
  });
  const { inkByPanel } = await resolveRoP6SpriteFrames(load, hudPaintOps(st));
  for (const p of ['_sgMenuBut', '_sgItemBut', '_sgBackBut', '_sgTalkBut',
    '_sgItemTogOn', '_sgUsing']) {
    if (inkByPanel[p] === undefined) continue; // hidden in this arming
    assert.ok(inkByPanel[p] > 0, `${p} paints ink, got ${inkByPanel[p]}`);
  }
  // the panel backs rest transparent (their cut-0 frames reference the
  // transparent padding images) — device-true, asserted, not skipped
  assert.equal(inkByPanel._sgItemOnBack, 0);
  const off = showRoP6Hud({ mount: mount(), gotCount: 1, armedSlot: 0, armedItem: 9 });
  const { inkByPanel: offInk } = await resolveRoP6SpriteFrames(load, hudPaintOps(off));
  assert.equal(offInk._sgItemOffBack, 0);
  assert.ok(offInk._sgItemTogOff > 0);
  assert.ok(offInk._sgChecking > 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop6-id.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop6-id", async () => {
/** [p6-ID] MAP IDS >= 313 LOADED THE WRONG FIELD RECORD — the resolver proofs.
 *
 *  `slm.png/0.bin` = u32 count, u32 ids[count], u32 namesOff. The staged FILE
 *  `1_<i>.bin` is container child INDEX i; the map ID it carries is ids[i]
 *  (THEATER `cSLM_DataManager::LoadFieldData @0x2057b0` keys the blob of
 *  index i by ids[i] @0x2057d6; `cSlm::CreateField @0x2048a8` finds a map by
 *  id and returns NULL on a miss @0x20494a). ids[i] = i below 312 and i + 1
 *  from 312, so map id 312 has NO record and every id >= 313 lives one file
 *  lower. The port fetched `1_<id>.bin` — one band off for every id >= 313.
 *
 *  Everything below drives the SHIPPED bytes (public/assets6) through the repo's
 *  own modules; the only synthetic input is the 0.bin of the duplicate/malformed
 *  contract test (the device rule it mirrors is cited there). Ticks, never ms.
 */


const ROOT = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const rd = (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));
const INDEX = rd(`${ROP6_SLM_DIR}/0.bin`);
const RES = createRoP6SlmResolver(INDEX);
const SURFACE = { width: 1280, height: 768 };
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => rd(rel);
const uidOf = (bytes) => bytes[0x0e] | (bytes[0x0f] << 8);

/** A record reader keyed by MAP ID: 'id' = through the resolver (the fix),
 *  'old' = the pre-ID `1_<id>.bin` read (the bug). null = no such file. */
function reader(mode) {
  return (id) => {
    const rel = mode === 'id' ? (RES.fileOf(id).path ?? null) : `${ROP6_SLM_DIR}/1_${id}.bin`;
    return rel && fs.existsSync(path.join(ASSETS6, rel)) ? rd(rel) : null;
  };
}

test('ID: 0.bin is NOT the identity — 312 identity rows, 230 rows shifted +1, id 312 absent, max id 542, namesOff 2176 @2172', () => {
  const idx = parseRoP6SlmIndex(INDEX);
  assert.equal(idx.count, 542, 'u32@0 count (LoadResourceData @0x205620 -> mgr+8 @0x205624)');
  let identity = 0;
  let plusOne = 0;
  const other = [];
  idx.ids.forEach((id, i) => { if (id === i) identity += 1; else if (id === i + 1) plusOne += 1; else other.push([i, id]); });
  assert.deepEqual({ identity, plusOne, other }, { identity: 312, plusOne: 230, other: [] });
  assert.equal(idx.ids.findIndex((id, i) => id !== i), 312, 'the first shifted index is 312 (it carries id 313)');
  assert.equal(Math.max(...idx.ids), 542);
  assert.equal([...idx.ids].includes(312), false, 'no index carries map id 312');
  assert.equal(new DataView(INDEX.buffer, INDEX.byteOffset).getUint32(4 + 542 * 4, true), 2176, 'namesOff is the word at 4 + 4*count = 2172 (@0x20566e)');
  assert.equal(idx.namesOff, 2176);
  assert.equal(RES.count, 542);
  const files = fs.readdirSync(path.join(ASSETS6, ROP6_SLM_DIR)).filter((f) => /^1_\d+\.bin$/.test(f)).length;
  assert.equal(files, 542, 'one staged file per index 0..541');
});

test('ID: for EVERY id in 0.bin the resolver names the file whose uid u16@+0x0e == id (542/542), and the session reducer accepts it as that map', () => {
  let checked = 0;
  for (let i = 0; i < RES.count; i += 1) {
    const id = RES.ids[i];
    const f = RES.fileOf(id);
    assert.equal(f.refusal, undefined, `id ${id} resolves`);
    assert.deepEqual({ index: f.index, file: f.file, path: f.path }, { index: i, file: `1_${i}.bin`, path: `blobs/slm.png/1_${i}.bin` }, `id ${id} -> child index ${i}`);
    assert.equal(RES.indexOf(id), i);
    assert.equal(RES.idOf(i), id);
    const bytes = rd(f.path);
    assert.equal(uidOf(bytes), id, `${f.file} carries uid ${id}`);
    assert.equal(parseRoP6Field(bytes, id).header.uid, id);
    assert.equal(rop6FieldRecord(bytes, id).fieldNo, id, `rop6FieldRecord takes ${f.file} as map ${id}`);
    checked += 1;
  }
  assert.equal(checked, 542);
  // the ids >= 313 the story needs: spot the cited ones (census s6.2 / hub 322 / MC1 s10)
  assert.deepEqual([313, 322, 331, 393, 542].map((id) => RES.fileOf(id).file), ['1_312.bin', '1_321.bin', '1_330.bin', '1_392.bin', '1_541.bin']);
});

test('ID: an id with no record refuses BY NAME — 312 inside 0..542, 543, -1; a non-integer is invalid; lookups never throw', () => {
  const r312 = RES.fileOf(312);
  assert.equal(r312.refusal, 'rop6-slm-id-absent:312');
  assert.equal(r312.index, undefined, 'no file is guessed');
  assert.match(r312.cite, /CreateField @0x2048a8.*NULL \(@0x20494a\)/);
  assert.equal(RES.fileOf(543).refusal, 'rop6-slm-id-absent:543');
  assert.equal(RES.fileOf(-1).refusal, 'rop6-slm-id-absent:-1');
  for (const bad of [1.5, '331', null, undefined, NaN]) {
    assert.equal(RES.fileOf(bad).refusal, `rop6-slm-id-invalid:${String(bad)}`);
    assert.equal(RES.indexOf(bad), -1);
  }
  assert.equal(RES.indexOf(312), -1);
  for (const i of [-1, 542, 1.5]) assert.equal(RES.idOf(i), -1, `index ${i} is outside the table (freed @0x2057b8/@0x2057c4)`);
  // exactly ONE id inside 0..max has no record
  const absent = [];
  for (let id = 0; id <= 542; id += 1) if (RES.fileOf(id).refusal) absent.push(id);
  assert.deepEqual(absent, [312]);
});

test('ID: the device rules the resolver mirrors — a repeated id keeps its FIRST index (LoadFieldData frees the later blob @0x205800); a malformed 0.bin fails closed', () => {
  // synthetic 0.bin: count 4, ids [7, 9, 7, 10], namesOff 24 (+ a NUL name pool)
  const b = new Uint8Array(4 + 4 * 4 + 4 + 4);
  const dv = new DataView(b.buffer);
  dv.setUint32(0, 4, true);
  [7, 9, 7, 10].forEach((v, i) => dv.setUint32(4 + 4 * i, v, true));
  dv.setUint32(20, 24, true);
  const r = createRoP6SlmResolver(b);
  assert.equal(r.fileOf(7).index, 0, 'the first index of a repeated id wins');
  assert.equal(r.idOf(2), -1, 'the losing duplicate never enters the tree');
  assert.equal(r.fileOf(10).file, '1_3.bin');
  assert.equal(r.fileOf(8).refusal, 'rop6-slm-id-absent:8');
  assert.throws(() => createRoP6SlmResolver(new Uint8Array(3)));
  assert.throws(() => createRoP6SlmResolver('0.bin'));
  const over = new Uint8Array(8);
  new DataView(over.buffer).setUint32(0, 1000, true);
  assert.throws(() => createRoP6SlmResolver(over), 'a count that overruns the blob fails closed');
});

test('ID: the pre-ID read (1_<id>.bin taken as map id) is wrong for EVERY id >= 313 — 229 uid mismatches refused by name, 1_542.bin does not exist', () => {
  const old = reader('old');
  let mismatch = 0;
  const missing = [];
  for (let id = 313; id <= 542; id += 1) {
    const bytes = old(id);
    if (!bytes) { missing.push(id); continue; }
    assert.equal(uidOf(bytes), id + 1, `1_${id}.bin carries uid ${id + 1}`);
    assert.throws(() => rop6FieldRecord(bytes, id), /rop6-field-record-uid-mismatch \(read as map \d+, the record carries uid \d+/);
    mismatch += 1;
  }
  assert.deepEqual({ mismatch, missing }, { mismatch: 229, missing: [542] });
  // below 313 the old read happened to be right (identity), except 312 which has no record at all
  const r312 = old(312);
  assert.equal(uidOf(r312), 313, '1_312.bin is map 313, not 312');
});

test('ID: the H-CE10 location text (mission.js: 0.bin names base u32@(4+4*count) + the record desc s32@+0x2c) for a map >= 313 comes from ITS record — map 331 reads 1_330.bin, not map 332\'s 1_331.bin', () => {
  const hangul = (s) => [...s].some((ch) => ch.codePointAt(0) >= 0xac00 && ch.codePointAt(0) <= 0xd7a3);
  let own = 0;
  let differs = 0;
  for (let id = 313; id <= 541; id += 1) {
    const right = rop6MissionLocationForField(reader('id')(id), INDEX);
    const wrong = rop6MissionLocationForField(reader('old')(id), INDEX);
    assert.equal(right.includes(String.fromCharCode(0xfffd)), false, `map ${id} location decodes clean`);
    if (right !== '' && hangul(right)) own += 1;
    if (right !== wrong) differs += 1;
  }
  const loc331 = rop6MissionLocationForField(reader('id')(331), INDEX);
  assert.ok(loc331.length > 0 && hangul(loc331), `map 331 has its own Hangul location (${loc331})`);
  assert.notEqual(loc331, rop6MissionLocationForField(reader('old')(331), INDEX), 'the pre-ID read showed map 332\'s location on map 331');
  assert.ok(own > 0 && differs > 0, `ids 313..541: ${own} carry a Hangul location through the resolver, ${differs} differ from the pre-ID read`);
});

test('ID: the route verifier\'s retired hand formula (id < 312 ? id : id - 1; 312, < 0, > 542 none) names the same file as the resolver for every id -10..700 — its walks cannot move', () => {
  const retired = (mapNo) => (Number.isInteger(mapNo) && mapNo >= 0 && mapNo !== 312 && mapNo <= 542 ? (mapNo < 312 ? mapNo : mapNo - 1) : null);
  let same = 0;
  for (let id = -10; id <= 700; id += 1) {
    const f = RES.fileOf(id);
    assert.equal(f.refusal ? null : f.index, retired(id), `id ${id}`);
    same += 1;
  }
  assert.equal(same, 711);
});

/** Drive the loop like the browser host: every k:'map' event makes the record
 *  resident (preloadFieldBytes, the rop6PreloadRecord lane); verbs answer text/
 *  choice/popups only (never a verdict). Returns the block/field trail. */
function drive(loop, read, { maxTicks, stopWhen }) {
  const trail = [];
  const preloads = [];
  let last = null;
  let status = null;
  for (let t = 0; t < maxTicks; t += 1) {
    const r = loop.tick();
    status = r.status;
    for (const e of loop.events()) {
      if (e.k !== 'map') continue;
      const id = e.args?.[0];
      const bytes = read(id);
      const pr = bytes ? loop.preloadFieldBytes(bytes, id) : { refusal: `no-file:${id}` };
      preloads.push({ t, id, ok: !pr.refusal, refusal: pr.refusal ?? null });
    }
    const fs2 = loop.fieldState();
    if (loop.block !== last) { trail.push({ t, block: loop.block, field: fs2.fieldNo, band: fs2.band }); last = loop.block; }
    if (stopWhen && stopWhen(loop, t)) break;
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
    else if (w.includes('choice')) loop.answerChoice(0);
    else if (w.includes('printpopup')) loop.resolvePrintPopup();
    else if (w.includes('itempop')) loop.closePopup();
    if (['done', 'refused', 'seam'].includes(r.status)) break;
  }
  return { trail, preloads, status };
}

async function freshLoop() {
  const boot = await createRoP6Boot({ fetchJson, fetchBytes, surface: SURFACE });
  return createRoP6PlayLoop({ boot, tables: boot.tables, surface: SURFACE });
}

/** The mission-row tap (EpisodeMenu @0x188d10 -> StartGame TRUE arm @0x176424
 *  -> ShowField shows map 0 -> RunMapFirstScript fires the armed slot raw
 *  @0x177a42) — the same sequence the route verifier's startRow lane runs. */
function startRow(loop, read, epiNum, goalIdx) {
  const se = loop.startEpisode({ epiNum, goalIdx });
  assert.equal(se.refusal, null);
  const l0 = loop.loadFieldBytes(read(0), 0);
  assert.equal(l0.refusal, undefined, 'map 0 (index 0, band 1000) loads');
  return { se, mf: loop.mapFirstScript() };
}

test('ID regression: ladder row 233 (epi 5, block 1091 -> ChangeMap(331); census s6.2 serial 81, the spine hop into part 6) shows MAP 331 with band 331000 through the resolver', async () => {
  const loop = await freshLoop();
  const read = reader('id');
  const { se, mf } = startRow(loop, read, 5, 233);
  assert.equal(se.goal.firstScript, 1091);
  assert.equal(mf.fired, 1091, 'the armed slot fires raw');
  const d = drive(loop, read, { maxTicks: 400 });
  assert.deepEqual(d.preloads[0], { t: 0, id: 331, ok: true, refusal: null }, '1091 ChangeMap(331) -> the record for id 331 (1_330.bin) goes resident');
  assert.deepEqual(d.trail.slice(0, 2).map((x) => [x.block, x.field, x.band]), [[1091, 0, 1000], [331000, 331, 331000]],
    'the ShowField moment swaps to map 331 and arms ITS band (@0x177ad2): the band head 331000 fires');
  assert.equal(loop.crossState().staleFires, 0, 'no record-less ShowField fire');
  const fields = new Set(d.trail.map((x) => x.field));
  assert.ok(fields.has(328), 'the row plays on: 331004 shows under map 328 (op73, 1_327.bin)');
  assert.equal(d.status, 'done', `the row runs to its done (trail ${JSON.stringify(d.trail.map((x) => x.block))})`);
  assert.equal(loop.fieldState().fieldNo, 331);
  assert.equal(loop.fieldSwap().band, 331000);
  assert.equal(uidOf(read(331)), 331, 'the applied record carries uid 331');
});

test('ID regression control: the pre-ID host (1_<id>.bin) feeds 1_331.bin (uid 332) for map 331 —the loop records the refused bytes, the held moment reports rop6-field-load-failed:331:record and fires NOTHING (P6-C04: never map 0\'s band 1000); the ID host\'s bytes then fire band 331000', async () => {
  const loop = await freshLoop();
  const read = reader('old');
  startRow(loop, read, 5, 233);
  const d = drive(loop, read, { maxTicks: ROP6_FIELD_HOLD_FRAMES + 60 });
  assert.equal(d.preloads[0].id, 331);
  assert.match(String(d.preloads[0].refusal), /rop6-field-record-uid-mismatch \(read as map 331, the record carries uid 332/);
  assert.equal(d.status, 'seam', 'the drive stops on the load report, not on a fire');
  assert.equal(loop.refusal.name, 'rop6-field-load-failed:331:record');
  const cs = loop.crossState();
  assert.deepEqual(cs.path, ['map-first-slot:1091'], 'only the armed slot fired; no stale replay of map 0\'s band 1000');
  assert.equal(cs.staleFires, 0);
  assert.equal(loop.ingameArm(), 1, 'the moment stays owed');
  const st = loop.fieldLoadState(331);
  assert.equal(st.record, 'failed');
  assert.match(st.failure.why, /uid-mismatch \(read as map 331, the record carries uid 332/);
  assert.notEqual(loop.fieldState().fieldNo, 331, 'map 331 never shows on the wrong bytes');
  assert.equal(loop.preloadFieldBytes(reader('id')(331), 331).resident, true, 'the resolver\'s file lands');
  const r = loop.tick();
  assert.deepEqual({ status: r.status, block: r.block, via: r.via }, { status: 'cross', block: 331000, via: 'map-first' });
  assert.deepEqual({ fieldNo: loop.fieldState().fieldNo, band: loop.fieldState().band }, { fieldNo: 331, band: 331000 });
});

test('ID regression: the part-6 hub (SET_15 epi 5 hub = map 322, a frontier preload) shows 322 with band 322000 and its prologue walks maps 393, 323..330; the pre-ID read holds named-pending (P6-C04) instead', async () => {
  const hub = async (mode) => {
    const loop = await freshLoop();
    const read = reader(mode);
    assert.equal(loop.loadFieldBytes(read(1), 1).band, 2000, 'New Game shows map 1 (band 2000)');
    const se = loop.startEpisode({ epiNum: 5, goalIdx: -1 });
    assert.equal(se.hubMap, 322, 'the FALSE arm names hub 322 (SET_15 s16@+0x14 @0x17644e)');
    const pre = loop.preloadFieldBytes(read(322), 322);
    const mf = loop.mapFirstScript();
    return { loop, read, pre, mf };
  };
  const good = await hub('id');
  assert.deepEqual({ resident: good.pre.resident, band: good.pre.band }, { resident: true, band: 322000 });
  assert.equal(good.mf.fired, 322000, 'the hub band head fires (was 323000 in the AU steer file)');
  // [p6-VD] budget 1500 -> 1609 by the waits this walk crosses before map 330
  // shows (old: tick 1439 of 1500): 7 op121 waits of 1 s (SetDelayT @0x1b061c
  // x1000: 31 polls of the 33 ms clock instead of 1 -> +210) and 101 op120
  // waits (ProcDelayFrm @0x1b0774: N polls, not N+1 -> -101): 330 now shows at
  // tick 1439 + 109 = 1548, and the budget moves by the same +109 (61 ticks spare).
  // [p6-FAN] gap 5: the same pre-step cover poll (op167/168 wait leg @0x19881a)
  // holds this walk's 41 cover parks (299 cover-wait ticks instead of 41
  // same-tick releases: +258): map 330 shows at tick 1805 (was 1548, +257 —
  // 1-tick arrival-boundary residual of the t=0-indexed tick loop, recorded
  // not hidden), so the budget moves to 1805 + 61 = 1866 (same 61 spare).
  const d = drive(good.loop, good.read, { maxTicks: 1866, stopWhen: (lp) => lp.fieldState().fieldNo === 330 });
  const seen = d.trail.map((x) => x.field);
  for (const m of [322, 393, 323, 324, 325, 326, 327, 328, 329, 330]) assert.ok(seen.includes(m), `map ${m} shows (fields ${JSON.stringify([...new Set(seen)])})`);
  for (const x of d.trail) if (x.field >= 313) assert.equal(x.band, x.field * 1000, `map ${x.field} armed its own band`);
  assert.equal(good.loop.crossState().staleFires, 0);
  const bad = await hub('old');
  assert.match(String(bad.pre.refusal), /read as map 322, the record carries uid 323/);
  assert.deepEqual({ pending: bad.mf.pending, map: bad.mf.map, record: bad.mf.record, part: bad.mf.failed && bad.mf.failed.part }, { pending: true, map: 322, record: true, part: 'record' }, '[P6-C04] record-less: the verb holds (named-pending, the refused bytes reported); never map 1\'s band 2000');
  assert.match(bad.mf.failed.why, /read as map 322, the record carries uid 323/);
  assert.equal(bad.mf.fired, undefined, 'nothing fired');
  assert.equal(bad.loop.crossState().chases, 0);
  assert.equal(bad.loop.fieldState().fieldNo, 1, 'map 1 stays shown');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop6-inplay-art.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop6-inplay-art", async () => {
// P6-VPF2: unit tests for the in-play art tables + group clock + planners.
// All blob/XLS expectations re-derive from the staged trees (drift fails loudly).

const ROOT = path.dirname(path.dirname(fileURLToPath(__TESTS_URL)));
const A6 = path.join(ROOT, 'public', 'assets6');
const setCache = new Map();
function parsedSet(set) {
  if (!setCache.has(set)) {
    const b = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'sprite.png', `1_${set}.bin`)));
    setCache.set(set, parseRoP6SpriteSet(b, set));
  }
  return setCache.get(set);
}
const getSet = (s) => {
  try {
    return parsedSet(s);
  } catch {
    return null;
  }
};

test('image-set map matches every staged sprite-set header', () => {
  for (const [set, iset] of Object.entries(ROP6_INPLAY_IMAGE_SETS)) {
    assert.equal(parsedSet(Number(set)).header.imageSetNo, iset, `set ${set}`);
  }
});

test('keypad digit table: 12 entries, d0->28, d1-9->17+d, markers 16/17', () => {
  assert.equal(ROP6_KEYPAD_DIGIT_DATA.length, 12);
  assert.equal(ROP6_KEYPAD_DIGIT_DATA[0], 28);
  for (let d = 1; d <= 9; d += 1) assert.equal(ROP6_KEYPAD_DIGIT_DATA[d], 17 + d, `d${d}`);
  assert.equal(ROP6_KEYPAD_DIGIT_DATA[10], 27);
  assert.equal(ROP6_KEYPAD_DIGIT_DATA[11], 29);
  assert.equal(ROP6_KEYPAD_EMPTY_CURSOR, 16);
  assert.equal(ROP6_KEYPAD_EMPTY, 17);
  // Every tabled data exists in set 24.
  for (const data of [...ROP6_KEYPAD_DIGIT_DATA, 16, 17]) {
    assert.ok(data < parsedSet(24).spriteDatas.length, `24/${data} in range`);
  }
});

test('passdecode offsets: 1-9 -> 0-8, 0 -> 9, # -> 11', () => {
  for (let d = 1; d <= 9; d += 1) assert.equal(ROP6_PASSDECODE_OFFSETS[String(d)], d - 1);
  assert.equal(ROP6_PASSDECODE_OFFSETS['0'], 9);
  assert.equal(ROP6_PASSDECODE_OFFSETS['#'], 11);
  assert.equal(ROP6_PASSDECODE_OFFSETS['*'], 10);
  assert.equal(ROP6_PASSDECODE_INPUT_BASE, 21);
  assert.equal(ROP6_PASSDECODE_RECORD_BASE, 74);
});

test('try-count glyphs: 0-9 -> 82-91, / -> 92', () => {
  for (let d = 0; d <= 9; d += 1) assert.equal(ROP6_PASSDECODE_TRY_GLYPHS[d], 82 + d);
  assert.equal(ROP6_PASSDECODE_TRY_GLYPHS['/'], 92);
});

test('dial param map: 1/2/3 direct, 4/5/6 banked, else 0', () => {
  assert.equal(roP6DialDigitData(1, 7), 1);
  assert.equal(roP6DialDigitData(2, 7), 2);
  assert.equal(roP6DialDigitData(3, 7), 3);
  assert.equal(roP6DialDigitData(4, 7), 11);
  assert.equal(roP6DialDigitData(5, 7), 21);
  assert.equal(roP6DialDigitData(6, 7), 45);
  assert.equal(roP6DialDigitData(0, 7), 0);
  assert.equal(roP6DialDigitData(9, 7), 0);
});

test('roll banks + shop icon +1 + talent ring + lockpick bases', () => {
  assert.deepEqual([...ROP6_ROLL_BANK], [46, 54, 62, 70]);
  assert.equal(roP6ShopIconData(31), 32);
  assert.deepEqual({ ...ROP6_TALENT_RING }, { set: 145, data: 0 });
  assert.deepEqual([...ROP6_LOCKPICK_PIN_BASE], [9, 12, 15]);
});

test('group clock: advance-then-paint intro then rest; state 2 hides; kind-3 loops', () => {
  const clock = createRoP6GroupClock();
  // The keypad cancel button (142/1 cc9 -> 142/0 cc1 -> 142/2). ProcessTick
  // precedes Draw, so each call advances first: calls 1-8 paint intro cuts
  // 1-8 and call 9 (the wrap) already paints the rest pair at cut 0.
  const slots = [
    { set: 142, data: 1 }, { set: 142, data: 0 }, { set: 142, data: 2 },
    { set: 142, data: 3 }, { set: -1, data: -1 },
  ];
  let last = null;
  for (let f = 0; f < 8; f += 1) {
    last = roP6GroupFrame(clock, 'btn', slots, true, getSet);
    assert.ok(last, `frame ${f} paints`);
    assert.equal(last.set, 142);
    assert.equal(last.data, 1, `frame ${f} still intro`);
    assert.equal(last.cut, f + 1, `frame ${f} paints the post-tick cut`);
  }
  last = roP6GroupFrame(clock, 'btn', slots, true, getSet);
  assert.equal(last.data, 0, 'rest paints on the wrap call after the 9-cut intro');
  assert.equal(last.cut, 0);
  // Rest (cc1) holds forever.
  for (let f = 0; f < 5; f += 1) {
    last = roP6GroupFrame(clock, 'btn', slots, true, getSet);
    assert.equal(last.data, 0);
  }
  // Hide then re-show replays the intro (Show(1) -> ChangeState(0)).
  assert.equal(roP6GroupFrame(clock, 'btn', slots, false, getSet), null);
  last = roP6GroupFrame(clock, 'btn', slots, true, getSet);
  assert.equal(last.data, 1, 're-show replays the intro');
  // State 2 plays once then hides.
  last = roP6GroupFrame(clock, 'fx', slots, true, getSet, 2);
  assert.ok(last && last.data === 2, 'one-shot starts');
  let sawNull = false;
  for (let f = 0; f < 40; f += 1) {
    if (roP6GroupFrame(clock, 'fx', slots, true, getSet) === null) {
      sawNull = true;
      break;
    }
  }
  assert.ok(sawNull, 'state 2 hides at wrap');
  // Kind-3 (keypad key 24/2, cc1): steady = last cut = 0, no clock needed.
  const skin3 = { idWord: 1, slots: [{ set: 24, data: 2 }] };
  for (let f = 0; f < 3; f += 1) {
    const a = planRoP6ElementArt(clock, 'key', 3, skin3, true, getSet);
    assert.deepEqual(a, { set: 24, data: 2, cut: 0 });
  }
  // Kind-3 multi-cut, auto-started mode-0: advance-then-paint, looping at
  // the end (cflUiSprite::ProcessTick @0x2445bd). The settled 45-tick
  // frames pin it exactly: keypad glow 24/34 (cc38) at cut 7 = 45 mod 38,
  // passdecode glow 794/87 (cc28) at cut 17 = 45 mod 28 — never the last cut.
  for (const [set, data, at45] of [[24, 34, 7], [794, 87, 17], [333, 27, 5]]) {
    const parsed = getSet(set);
    const cc = parsed.spriteDatas[data].cuts.length;
    assert.ok(cc > 1, `${set}/${data} is multi-cut`);
    assert.equal(at45, 45 % cc, `${set}/${data} 45-tick cut is the loop residue`);
    const skin = { idWord: 0, slots: [{ set, data }] };
    let a = planRoP6ElementArt(clock, `k3-${set}`, 3, skin, true, getSet);
    assert.deepEqual(a, { set, data, cut: 1 }, `${set}/${data} first paint is post-tick cut 1`);
    for (let f = 1; f < 45; f += 1) a = planRoP6ElementArt(clock, `k3-${set}`, 3, skin, true, getSet);
    assert.equal(a.cut, at45, `${set}/${data} after 45 ticks`);
  }
  // Talent _sgBotLight group (144/7 cc9 intro -> 144/6 cc30 rest): after 45
  // advances the settled talent frame stands at rest cut 6.
  {
    const botSlots = [{ set: 144, data: 7 }, { set: 144, data: 6 }, { set: 144, data: 8 }];
    let b = null;
    for (let f = 0; f < 45; f += 1) b = roP6GroupFrame(clock, 'botlight', botSlots, true, getSet);
    assert.deepEqual({ set: b.set, data: b.data, cut: b.cut }, { set: 144, data: 6, cut: 6 });
  }
  // Never-started (bit23 set): frozen at cut 0.
  const ns = planRoP6ElementArt(clock, 'k3-ns', 3, { idWord: 0x800000, slots: [{ set: 24, data: 34 }] }, true, getSet);
  assert.deepEqual(ns, { set: 24, data: 34, cut: 0 });
  // Visibility is model-owned: model-hidden -> null even with a clear static
  // word; static bit15 set + model visible -> PAINTS (runtime Show clears bit15
  // @0x1ba4a0; e.g. talent YesBut/NoBut are blob-hidden and paint on select).
  assert.equal(planRoP6ElementArt(clock, 'hid', 3, { idWord: 1, slots: [{ set: 24, data: 2 }] }, false, getSet), null);
  const shown = planRoP6ElementArt(clock, 'shown', 3, { idWord: 0x8001, slots: [{ set: 24, data: 2 }] }, true, getSet);
  assert.deepEqual(shown, { set: 24, data: 2, cut: 0 });
});

test('kind-3 audit: every VPF2-form sprite is auto-started mode-0 (looping clock)', () => {
  // Guards the planRoP6ElementArt kind-3 branch: modes 1/2 and bit23-set must
  // not appear in the VPF2 forms (forms 8/9/10/11/12/13/42/23/26/27/30).
  // skin.idWord is the TRUE [el+0x14] word (u32 at the record start @0x242a0e).
  let count = 0;
  for (const fid of [8, 9, 10, 11, 12, 13, 42, 23, 26, 27, 30]) {
    const fb = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', `1_${fid - 1}.bin`)));
    const form = parseRoP6Form(fb, { formIndex: fid - 1 });
    const walk = (c) => {
      if (c.kindName === 'Sprite') {
        count += 1;
        const skin = roP6ElementSkin(fb, c.offset);
        assert.equal((skin.idWord >>> 23) & 1, 0, `form ${fid} bit23 clear`);
        assert.equal((skin.idWord >>> 24) & 3, 0, `form ${fid} mode 0`);
      }
      for (const ch of c.children) walk(ch);
    };
    for (const c of form.children) walk(c);
  }
  assert.ok(count > 50, `audited ${count} kind-3 sprites`);
});

test('form-art walk: blob order, intro first then rest (form 11 cancel)', () => {
  const info = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
  const fb = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_10.bin')));
  const form = parseRoP6Form(fb, { formIndex: 10 });
  const elements = rop6UiFormElements(fb, info, form);
  const byName = new Map(elements.map((e) => [e.name, e]));
  const ctx = {
    formId: 11,
    elements,
    rectOf: (n) => byName.get(n)?.rect ?? null,
    skinOf: (n) => {
      const el = byName.get(n);
      return el ? roP6ElementSkin(fb, el.offset) : null;
    },
    clocks: createRoP6GroupClock(),
    getSet,
  };
  const vis = (n) => n === 'm_sgCancelBtn';
  const first = planRoP6FormArt(ctx, vis);
  // The unnamed blob-visible skins (BG 24/0, glow 24/34, keys BG 24/1) paint
  // alongside the one visible named element, in blob-offset order.
  assert.deepEqual(first.sprites.map((s) => s.key), ['skinBg11', 'skinGlow11', 'skinKeys11', 'm_sgCancelBtn']);
  const cancel0 = first.sprites.find((s) => s.key === 'm_sgCancelBtn');
  assert.equal(cancel0.set, 142);
  assert.equal(cancel0.data, 1, 'intro first (post-tick cut 1)');
  assert.equal(first.sprites.find((s) => s.key === 'skinGlow11').cut, 1, 'glow advances on the first tick');
  assert.deepEqual(first.missingSets, []);
  for (let f = 0; f < 9; f += 1) planRoP6FormArt(ctx, vis);
  const rest = planRoP6FormArt(ctx, vis);
  assert.equal(rest.sprites.find((s) => s.key === 'm_sgCancelBtn').data, 0, 'rest after intro');
  assert.equal(rest.sprites.find((s) => s.key === 'skinGlow11').cut, 11, 'glow at tick 11 (45-tick frame: cut 7)');
  // Blob order: the cancel button paints after the keys and the skins.
  const all = planRoP6FormArt(ctx, () => true);
  const keys = all.sprites.filter((s) => s.key.indexOf('m_sprKeyPush_') === 0).map((s) => s.key);
  assert.ok(keys.length >= 14, `normal keys walk, got ${keys.length}`);
  const idx = (k) => all.sprites.findIndex((s) => s.key === k);
  assert.ok(idx('skinBg11') < idx('skinGlow11') && idx('skinGlow11') < idx('skinKeys11') && idx('skinKeys11') < idx('m_sgCancelBtn'), 'skins and cancel in blob order');
});

test('minigame cancel visibility: play mode only (keypad/dial touch panels)', () => {
  // Bare pre-__Init snaps carry no play mode (keypad refused shell, dial
  // mode 3 intro): the settled bare frames paint no cancel on forms 11/13,
  // while roll/passdecode/scratch cancels paint from the bare frame on.
  assert.equal(roP6KeypadVisible({ mode: 3 })('m_sgCancelBtn'), false);
  assert.equal(roP6KeypadVisible({})('m_sgCancelBtn'), false);
  assert.equal(roP6KeypadVisible({ mode: 0 })('m_sgCancelBtn'), true);
  assert.equal(roP6KeypadVisible({ mode: 1 })('m_sgCancelBtn'), false);
  assert.equal(roP6DialVisible({ mode: 3, count: 3 })('m_sgCancelBtn'), false);
  assert.equal(roP6DialVisible({ mode: 0, count: 3 })('m_sgCancelBtn'), true);
  // The dial count gate still selects exactly one number BG in play.
  const dial = roP6DialVisible({ mode: 0, count: 3 });
  assert.equal(dial('m_sgNumberBG_3Digit'), true);
  assert.equal(dial('m_sgNumberBG_2Digit'), false);
  // Static skins: every minigame form with a bare board carries its unnamed
  // blob-visible skins, keyed in strictly increasing blob-offset order.
  for (const fid of [8, 9, 10, 11, 12, 13, 42]) {
    const skins = ROP6_FORM_STATIC_SKINS[fid];
    assert.ok(skins && skins.length >= 1, `form ${fid} static skins`);
    for (let i = 1; i < skins.length; i += 1) assert.ok(skins[i].offset > skins[i - 1].offset, `form ${fid} skin offsets increase`);
  }
});

test('dial digits: fresh data 1, wheel 0 settles to 3, preview banks, commit', () => {
  const m = createRoP6DialDigits();
  const snap = { count: 3, wheelIdx: 0, r5: 0, dialled: [0, 0, 0], done: false };
  let r = stepRoP6DialDigits(m, snap, getSet);
  assert.equal(r.digits.length, 6);
  assert.ok(r.digits.every((d) => d.data === 1), 'fresh wheels show data 1');
  for (let f = 0; f < 30; f += 1) r = stepRoP6DialDigits(m, snap, getSet);
  const w0 = r.digits.filter((d) => d.wheel === 0);
  const w1 = r.digits.filter((d) => d.wheel === 1);
  assert.ok(w0.every((d) => d.data === 3), 'current wheel settles to data 3');
  assert.ok(w1.every((d) => d.data === 1), 'future wheels hold data 1');
  // Preview 23 on wheel 0: tens (5,2)->data 16, ones (5,3)->data 17, then bank38.
  const p = { count: 3, wheelIdx: 0, r5: 23, dialled: [0, 0, 0], done: false };
  r = stepRoP6DialDigits(m, p, getSet);
  r = stepRoP6DialDigits(m, p, getSet);
  const tens = r.digits.find((d) => d.wheel === 0 && d.digit === 0);
  const ones = r.digits.find((d) => d.wheel === 0 && d.digit === 1);
  assert.ok(tens.data === 16 || tens.data === 40, `tens bank14->38, got ${tens.data}`);
  assert.ok(ones.data === 17 || ones.data === 41, `ones bank14->38, got ${ones.data}`);
  for (let f = 0; f < 5; f += 1) r = stepRoP6DialDigits(m, p, getSet);
  assert.equal(r.digits.find((d) => d.wheel === 0 && d.digit === 0).data, 40);
  // Commit wheel 0: wheel 0 retains its committed digits (40/41); newly active wheel 1 activates to (3,-1).
  const c = { count: 3, wheelIdx: 1, r5: 23, dialled: [23, 0, 0], done: false };
  r = stepRoP6DialDigits(m, c, getSet);
  assert.deepEqual(r.digits.filter((d) => d.wheel === 0).map((d) => d.data), [40, 41], 'committed wheel 0 keeps its digits');
  assert.ok(r.digits.filter((d) => d.wheel === 1).every((d) => d.data === 3), 'newly active wheel 1 activates to data 3');
});

test('keypad digits: cursor 16 at end, 17 beyond, typed map to bank', () => {
  const area = { x: 100, y: 200, w: 355, h: 97 };
  const base0 = { x: 100, y: 200, w: 59, h: 86 };
  const base1 = { x: 153, y: 200, w: 59, h: 86 };
  const fresh = planRoP6KeypadDigits({ input: [], len: 4 }, area, base0, base1, 'normal', null);
  assert.equal(fresh.sprites.length, 4);
  assert.equal(fresh.sprites[0].data, 16, 'cursor at slot 0');
  assert.ok(fresh.sprites.slice(1).every((s) => s.data === 17), 'empties beyond');
  const typed = planRoP6KeypadDigits({ input: ['1', '0'], len: 4 }, area, base0, base1, 'normal', null);
  assert.equal(typed.sprites[0].data, 18, "'1' -> 18");
  assert.equal(typed.sprites[1].data, 28, "'0' -> 28");
  assert.equal(typed.sprites[2].data, 16, 'cursor follows');
  // Centred type-1 layout: x0 = ((1-4)*-6 + 355 - 4*59)/2 = (18+355-236)/2 = 68.5 -> 68.
  assert.equal(typed.sprites[0].x, 168);
  assert.equal(typed.sprites[1].x - typed.sprites[0].x, 53, 'pitch = digitW + gap');
  // Morse adds the BG skin sprite.
  const morse = planRoP6KeypadDigits({ input: [], len: 4 }, area, base0, base1, 'morse', { x: 0, y: 0, w: 978, h: 769 });
  assert.ok(morse.sprites.some((s) => s.key === 'morsebg' && s.set === 877 && s.data === 0));
});

test('roll wheels: live values + duo bank; passdecode input/records/try', () => {
  const panels = [{ x: 1, y: 2, w: 87, h: 214 }, { x: 3, y: 4, w: 87, h: 214 }];
  const roll = planRoP6RollWheels({ wheels: [3, 7], duo: true }, panels);
  assert.equal(roll.sprites.length, 4);
  assert.deepEqual(roll.sprites[0], { key: 'wheel0a', set: 25, data: 3, cut: 0, x: 1, y: 2, clip: { x: 1, y: 2, w: 87, h: 214 } });
  assert.equal(roll.sprites[1].data, 46);
  assert.equal(roll.sprites[3].data, 54);
  const numRects = [{ x: 314, y: 146, w: 53, h: 84 }, { x: 367, y: 146, w: 53, h: 84 }, { x: 420, y: 146, w: 53, h: 84 }];
  const pd = planRoP6PassDecodeWidgets(
    { input: ['4', '8', '1'], count: 3, tries: 0, maxTries: 9, attempts: [{ input: ['4', '8', '2'], results: [] }] },
    numRects, { x: 0, y: 0, w: 120, h: 40 }, [{ x: 246, y: 315, w: 127, h: 62 }], 41,
  );
  const ins = pd.sprites.filter((s) => s.key[0] === 'i');
  assert.deepEqual(ins.map((s) => s.data), [24, 28, 21], "'481' -> 21+{3,7,0}");
  assert.deepEqual(ins.map((s) => s.x), [314, 367, 420], 'explicit Num panels');
  assert.equal(pd.specials.filter((s) => s.kind === 'passcursor').length, 0, 'no cursor when full');
  assert.deepEqual(pd.specials.filter((s) => s.kind === 'trycount').map((s) => s.str), ['01/09']);
  const recs = pd.sprites.filter((s) => s.key.indexOf('rec') === 0);
  assert.deepEqual(recs.map((s) => s.data), [77, 81, 75], "record '482' -> 74+{3,7,1}");
  assert.deepEqual(recs.map((s) => s.x), [246, 287, 328], 'record pitch 41');
});

test('talent timer + lockpick widgets plan from the model', () => {
  const v = { select: { phase: 'open', digit: 9, ring: 12 } };
  const t = planRoP6TalentTimer(v, { x: 100, y: 100, w: 100, h: 100 });
  assert.equal(t.sprites.length, 2);
  assert.deepEqual(t.sprites[0], { key: 'ring', set: 145, data: 0, cut: 12, x: 150, y: 150 });
  assert.deepEqual(t.sprites[1], { key: 'digit', set: 145, data: 9, cut: 0, x: 150, y: 150 });
  const closed = planRoP6TalentTimer({ select: { phase: 'out', digit: 9, ring: 1 } }, { x: 0, y: 0, w: 1, h: 1 });
  assert.equal(closed.sprites.length, 0);
  const snap = {
    mode: 0, pos: 10, posY: 20, won: false, pickFrame: 4, pickCut: 0, winCut: 0,
    pins: [{ slot: 0, type: 1, rec7: 0, cut: 5, box: { x: 30, y: 40, w: 1, h: 1 } }],
  };
  const lp = planRoP6LockpickWidgets(snap, { x: 800, y: 280, w: 74, h: 71 }, 7);
  const pin = lp.sprites.find((s) => s.key === 'pin0');
  assert.deepEqual(pin, { key: 'pin0', set: 22, data: 12, cut: 5, x: 30, y: 40 });
  assert.ok(lp.sprites.some((s) => s.key === 'pick' && s.data === 4 && s.x === 10 && s.y === 20));
  assert.ok(lp.sprites.some((s) => s.key === 'fx8' && s.data === 8 && s.cut === 7));
  assert.ok(!lp.sprites.some((s) => s.key === 'winanim'), 'no win anim mid-play');
  const win = planRoP6LockpickWidgets({ ...snap, mode: 1, won: true, winCut: 3 }, { x: 800, y: 280, w: 74, h: 71 }, 9);
  assert.ok(win.sprites.some((s) => s.key === 'winanim' && s.data === 18 && s.cut === 3 && s.x === 837 && s.y === 315));
});

test('measured widget art boxes match the staged pixels', async () => {
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const man = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const assets = createRop6AssetLoader({ fetchBytes, manifest: man });
  async function frameBox(set, dataIdx, cutIdx) {
    const p = parsedSet(set);
    const f = p.spriteDatas[dataIdx].cuts[cutIdx].frame;
    const fr = p.frames[f];
    let x0 = Infinity; let y0 = Infinity; let x1 = -Infinity; let y1 = -Infinity;
    for (const pt of fr.parts) {
      const im = await assets.loadImage(p.header.imageSetNo, pt.image);
      x0 = Math.min(x0, pt.dx); y0 = Math.min(y0, pt.dy);
      x1 = Math.max(x1, pt.dx + im.w); y1 = Math.max(y1, pt.dy + im.h);
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  assert.deepEqual(await frameBox(794, 21, 0), { x: 0, y: 0, w: 53, h: 84 }, 'passdecode digit = Num panel');
  assert.deepEqual(await frameBox(794, 74, 0), { x: 0, y: 0, w: 45, h: 62 }, 'record digit = Num panel');
  assert.deepEqual(await frameBox(24, 18, 0), { x: 0, y: 0, w: 59, h: 86 }, 'keypad digit = base area');
  assert.deepEqual(await frameBox(145, 0, 0), { x: -51, y: -51, w: 103, h: 102 }, 'ring centred');
  assert.deepEqual(await frameBox(26, 14, 0), { x: 10, y: 20, w: 29, h: 32 }, 'dial digit fits the 39x67 panel');
  assert.deepEqual(await frameBox(25, 0, 0), { x: 0, y: 0, w: 87, h: 214 }, 'roll wheel');
  assert.deepEqual(await frameBox(22, 4, 0), { x: -742, y: 0, w: 742, h: 44 }, 'pick extends left of the tip');
  const g = await assets.loadImage(1135, 82);
  assert.deepEqual([g.w, g.h], [19, 38], "try-count '0'");
});

test('roll mode offset: spriteA = value + {0,10,20,30}[mode]', () => {
  assert.deepEqual([...ROP6_ROLL_MODE_OFF], [0, 10, 20, 30]);
  const panels = [{ x: 0, y: 0, w: 87, h: 214 }];
  assert.equal(planRoP6RollWheels({ wheels: [3] }, panels).sprites[0].data, 3, 'no mode -> 0');
  assert.equal(planRoP6RollWheels({ wheels: [3], mode: 2 }, panels).sprites[0].data, 23);
  assert.equal(planRoP6RollWheels({ wheels: [3], mode: 9 }, panels).sprites[0].data, 33, 'clamped to 3');
  assert.ok(33 < parsedSet(25).spriteDatas.length, '25/33 in range');
});

test('passdecode records skip untyped (0) slots; live input too', () => {
  const numRects = [{ x: 0, y: 0, w: 53, h: 84 }];
  const rows = [{ x: 0, y: 0, w: 127, h: 62 }];
  const pd = planRoP6PassDecodeWidgets(
    { input: ['4'], count: 1, tries: 1, maxTries: 9, attempts: [{ input: ['4', 0, 0], results: [] }] },
    numRects, null, rows, 41,
  );
  assert.deepEqual(pd.sprites.filter((s) => s.key.indexOf('rec') === 0).map((s) => s.data), [77], "only the typed '4'");
  const live = planRoP6PassDecodeWidgets(
    { input: ['4', 0], count: 2, tries: 0, maxTries: 9, attempts: [] }, numRects, null, rows, 41,
  );
  assert.deepEqual(live.sprites.filter((s) => s.key[0] === 'i').map((s) => s.key), ['in0']);
});

test('talent visibility: info strips ride select, restart/title/cancel gated, skip never', () => {
  const base = { alive: true, dark: false, card: null, gauge: null, select: null, talk: null, box: 'hidden', cancel: false };
  assert.equal(roP6TalentVisible(null)('_sgYesBut0'), false);
  assert.equal(roP6TalentVisible({ ...base, select: { pair: 0 } })('_sgYesBut0'), true);
  assert.equal(roP6TalentVisible({ ...base, select: { pair: 0 } })('_sgYesBut1'), false);
  assert.equal(roP6TalentVisible({ ...base, select: { pair: 1 } })('_sgNoBut1'), true);
  assert.equal(roP6TalentVisible({ ...base, select: { pair: 0 } })('_sgTrueInfo'), true);
  assert.equal(roP6TalentVisible({ ...base, select: { pair: 1 } })('_sgLieInfo'), true);
  assert.equal(roP6TalentVisible(base)('_sgTrueInfo'), false);
  assert.equal(roP6TalentVisible({ ...base, card: { kind: 'restart' } })('_sgRestartInfo'), true);
  assert.equal(roP6TalentVisible({ ...base, card: { kind: 'start' } })('_sgRestartInfo'), false);
  assert.equal(roP6TalentVisible({ ...base, card: { kind: 'start' } })('_sgTitleGaugeEmpty0'), true);
  assert.equal(roP6TalentVisible({ ...base, card: { kind: 'start' } })('_sprTitleGaugeChg3'), true);
  assert.equal(roP6TalentVisible(base)('_sgTitleGaugeFull0'), false);
  assert.equal(roP6TalentVisible({ ...base, cancel: true })('_sgCancelBut'), true);
  assert.equal(roP6TalentVisible(base)('_sgCancelBut'), false);
  assert.equal(roP6TalentVisible({ ...base, card: { kind: 'start' } })('_sgSkipBut'), false);
  assert.equal(roP6TalentVisible({ ...base, gauge: 3 })('_sgGaugeFull2'), true);
  assert.equal(roP6TalentVisible({ ...base, gauge: 3 })('_sgGaugeFull3'), false);
  assert.equal(roP6TalentVisible({ ...base, gauge: 3 })('_sgGaugeEmpty3'), true);
});

test('executor paints sprites + rawimg and reports drew boxes', async () => {
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const man = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const assets = createRop6AssetLoader({ fetchBytes, manifest: man });
  const images = new Map();
  const p24 = parsedSet(24);
  const iset24 = p24.header.imageSetNo;
  for (const pt of p24.frames[p24.spriteDatas[18].cuts[0].frame].parts) {
    images.set(`${iset24}:${pt.image}`, await assets.loadImage(iset24, pt.image));
  }
  images.set('32:2', await assets.loadImage(32, 2));
  const calls = [];
  const fills = [];
  const saveStack = [];
  const pctx = {
    fillStyle: '', globalAlpha: 1,
    save() { saveStack.push({ fillStyle: this.fillStyle, globalAlpha: this.globalAlpha }); },
    restore() { const s = saveStack.pop(); if (s) { this.fillStyle = s.fillStyle; this.globalAlpha = s.globalAlpha; } },
    translate() {}, rotate() {},
    fillRect(...args) { fills.push({ args, fillStyle: this.fillStyle, globalAlpha: this.globalAlpha }); },
    drawImage(src, ...rest) { calls.push([src.width, src.height, ...rest]); },
  };
  const host = {
    sets: new Map([[24, p24]]),
    images,
    ensureSet() {}, ensureImage() {},
    imageSetOf: (s) => (s === 24 ? iset24 : null),
    makeCanvas() { throw new Error('unused'); },
    frame: 0,
    scratch: new Map(),
  };
  const r = paintRoP6InplayList(
    pctx,
    [{ key: 'digit0', set: 24, data: 18, cut: 0, x: 100, y: 200 }],
    [{ kind: 'rawimg', key: 'bg0', iset: 32, img: 2, x: 0, y: 0 }],
    host,
  );
  assert.equal(r.drawn, 2);
  assert.equal(r.missing, false);
  // Set 24 rides the minigame dim veil (ROP6_MINIGAME_DIM_LEAD 128): the
  // genuine fullscreen dim paints alongside the sprites/rawimg.
  assert.deepEqual(fills, [{ args: [0, 0, 1280, 768], fillStyle: '#000000', globalAlpha: 128 / 255 }], 'dim veil fillRect with traced alpha');
  assert.equal(pctx.globalAlpha, 1, 'dim save/restore leaves the ctx alpha untouched');
  assert.ok(calls.length >= 2, 'parts reached drawImage');
  const byKey = new Map(r.boxes.map((b) => [b.key, b]));
  assert.deepEqual(byKey.get('digit0'), { key: 'digit0', x0: 100, y0: 200, x1: 159, y1: 286 });
  assert.deepEqual(byKey.get('bg0'), { key: 'bg0', x0: 0, y0: 0, x1: 100, y1: 300 });
  // Missing set/image refuses without drawing.
  const r2 = paintRoP6InplayList(pctx, [{ key: 'x', set: 25, data: 0, cut: 0, x: 0, y: 0 }], [], host);
  assert.equal(r2.drawn, 0);
  assert.equal(r2.missing, true);
  assert.deepEqual(r2.boxes, []);
});

test('executor blits carry real dims (dims rides the planner arg)', async () => {
  // Regression: dims passed as a second planRoP6Frame argument is silently
  // ignored (it takes one object), resolving every part to 0x0 — invisible
  // blits that still claimed the legacy cover (the lockpick/talent black
  // holes). Every blit must carry the cached image dims.
  const p22 = parsedSet(22);
  const iset22 = p22.header.imageSetNo;
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const man = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const assets = createRop6AssetLoader({ fetchBytes, manifest: man });
  const frame = p22.frames[p22.spriteDatas[9].cuts[7].frame];
  const images = new Map();
  for (const pt of frame.parts) {
    images.set(`${iset22}:${pt.image}`, await assets.loadImage(iset22, pt.image));
  }
  const calls = [];
  const fills = [];
  const saveStack = [];
  const pctx = {
    fillStyle: '', globalAlpha: 1,
    save() { saveStack.push({ fillStyle: this.fillStyle, globalAlpha: this.globalAlpha }); },
    restore() { const s = saveStack.pop(); if (s) { this.fillStyle = s.fillStyle; this.globalAlpha = s.globalAlpha; } },
    translate() {}, rotate() {}, scale() {},
    fillRect(...args) { fills.push({ args, fillStyle: this.fillStyle, globalAlpha: this.globalAlpha }); },
    drawImage(src, ...rest) { calls.push([src.width, src.height, ...rest]); },
  };
  const host = {
    sets: new Map([[22, p22]]),
    images,
    ensureSet() {}, ensureImage() {},
    imageSetOf: (s) => (s === 22 ? iset22 : null),
    makeCanvas() { throw new Error('unused'); },
    frame: 0,
    scratch: new Map(),
  };
  const r = paintRoP6InplayList(
    pctx,
    [{ key: 'pin1', set: 22, data: 9, cut: 7, x: 392, y: 336 }],
    [],
    host,
  );
  assert.equal(r.drawn, 1);
  assert.equal(r.missing, false);
  // Set 22 rides the same minigame dim veil (lead alpha 128): the veil
  // paints under the lockpick parts, never instead of them.
  assert.deepEqual(fills, [{ args: [0, 0, 1280, 768], fillStyle: '#000000', globalAlpha: 128 / 255 }], 'dim veil fillRect with traced alpha');
  assert.equal(calls.length, frame.parts.length);
  for (const c of calls) {
    assert.ok(c[4] > 0 && c[5] > 0, `no 0x0 blit (${c.join(',')})`);
  }
  assert.equal(r.boxes.length, 1);
  assert.equal(r.boxes[0].key, 'pin1');
});

test('executor try-count image font centres 5 glyphs in the area', async () => {
  const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
  const man = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const assets = createRop6AssetLoader({ fetchBytes, manifest: man });
  const images = new Map();
  for (let img = 82; img <= 92; img += 1) images.set(`1135:${img}`, await assets.loadImage(1135, img));
  const calls = [];
  const pctx = {
    save() {}, restore() {}, translate() {}, rotate() {},
    drawImage(src, ...rest) { calls.push([src.width, src.height, ...rest]); },
  };
  const host = {
    sets: new Map(), images, ensureSet() {}, ensureImage() {}, imageSetOf: () => null,
    makeCanvas() { throw new Error('unused'); }, frame: 0, scratch: new Map(),
  };
  const area = { x: 434, y: 108, w: 132, h: 38 };
  const r = paintRoP6InplayList(pctx, [], [{ kind: 'trycount', key: 'try', str: '01/09', area }], host);
  assert.equal(r.drawn, 1);
  assert.equal(r.parts, 5, 'one part per glyph');
  assert.equal(r.missing, false);
  assert.equal(calls.length, 5);
  assert.equal(r.boxes.length, 1);
  const b = r.boxes[0];
  assert.equal(b.key, 'try');
  assert.ok(b.x0 >= area.x && b.x1 <= area.x + area.w, `centred in the area (${b.x0}-${b.x1})`);
  assert.ok(b.x0 > area.x, 'not left-aligned: the two-pass plan centres');
});

test('bootstrap: select-open talent view queues pad/info/gauge sets on empty caches', () => {
  // MUST-FIX 1 (V-VPF2): visibility — not the static id-word bit15 — drives
  // loading. Every form-23 sprite element is blob-hidden (bit15=1: the device
  // clears it at runtime on Show, ClrFlag @0x149612); gating the missing-set
  // queue on static bit15 queues nothing forever (sprites=0 AND missing=[]),
  // so pads/cards/stops never fetch. Red before the fix, green after.
  const info = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
  const fb = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_22.bin')));
  const form = parseRoP6Form(fb, { formIndex: 22 });
  const elements = rop6UiFormElements(fb, info, form);
  const byName = new Map(elements.map((e) => [e.name, e]));
  const view = { alive: true, dark: true, select: { phase: 'open', digit: 9, pair: 0 }, gauge: 3 };
  const vis = roP6TalentVisible(view);
  assert.ok(vis('_sgYesBut0', byName.get('_sgYesBut0')), 'both pads visible in the view');
  assert.ok(vis('_sgNoBut0', byName.get('_sgNoBut0')), 'both pads visible in the view');
  const ctx = {
    formId: 23,
    elements,
    rectOf: (n) => byName.get(n)?.rect ?? null,
    skinOf: (n) => { const el = byName.get(n); return el ? roP6ElementSkin(fb, el.offset) : null; },
    clocks: createRoP6GroupClock(),
    getSet: () => null, // empty caches: nothing parsed yet
  };
  const r = planRoP6FormArt(ctx, vis);
  assert.equal(r.sprites.length, 0, 'nothing paints without parsed sets');
  for (const s of [137, 143, 146, 147, 148, 149]) {
    assert.ok(r.missingSets.includes(s), `set ${s} queued for the select-open view (got [${r.missingSets}])`);
  }
});

// [p6-C24] scratchfg paint derives FG alpha from the model's ONE raster
// (native r=35 disk + soft ring), rebuilt only on raster-version moves.
test('executor scratchfg reveals native foreground RGB with alpha equal to the shared mask', () => {
  if (typeof globalThis.ImageData !== 'function') {
    globalThis.ImageData = class ImageData { constructor(data, w, h) { this.data = data; this.width = w; this.height = h; } };
  }
  const makeCanvas = (w, h) => {
    const data = new Uint8ClampedArray(w * h * 4);
    const canvas = { width: w, height: h, data, puts: 0 };
    const blit = (src, sw, dx, dy) => {
      for (let y = 0; y < src.length / (sw * 4); y += 1) {
        for (let x = 0; x < sw; x += 1) {
          const si = (y * sw + x) * 4;
          const di = ((dy + y) * w + dx + x) * 4;
          if (di >= 0 && di + 3 < data.length) data.set(src.subarray(si, si + 4), di);
        }
      }
    };
    canvas.getContext = () => ({
      clearRect(x, y, cw, ch) { for (let j = y; j < y + ch; j += 1) data.fill(0, (j * w + x) * 4, (j * w + x + cw) * 4); },
      putImageData(id, dx, dy) { canvas.puts += 1; blit(id.data, id.width, dx, dy); },
      getImageData(x, y, cw, ch) {
        const out = new Uint8ClampedArray(cw * ch * 4);
        for (let j = 0; j < ch; j += 1) out.set(data.subarray(((y + j) * w + x) * 4, ((y + j) * w + x + cw) * 4), j * cw * 4);
        return new ImageData(out, cw, ch);
      },
      drawImage(src, dx, dy) { blit(src.data, src.width, dx, dy); },
    });
    return canvas;
  };
  const tile = () => {
    const rgba = new Uint8ClampedArray(100 * 300 * 4);
    for (let i = 0; i < rgba.length; i += 4) { rgba[i] = 10; rgba[i + 1] = 20; rgba[i + 2] = 30; rgba[i + 3] = 255; }
    return { w: 100, h: 300, rgba };
  };
  const host = {
    sets: new Map(),
    images: new Map([['32:2', tile()], ['32:3', tile()]]),
    ensureSet() {}, ensureImage() {}, imageSetOf: () => null,
    makeCanvas, frame: 0, scratch: new Map(),
  };
  const calls = [];
  const pctx = { save() {}, restore() {}, translate() {}, rotate() {}, drawImage(...a) { calls.push(a); } };
  const area = { x: 363, y: 236, w: 548, h: 300 };
  const raster = createRoP6ScratchRaster();
  raster.dab(50, 150); // one native dab at tile-0 centre
  const special = () => ({ kind: 'scratchfg', key: 'scratch:test', area, raster });
  const alphaAt = (x, y) => host.scratch.get('scratch:test').canvas.data[(y * 548 + x) * 4 + 3];

  const r = paintRoP6InplayList(pctx, [], [special()], host);
  assert.equal(r.drawn, 1);
  assert.equal(r.missing, false);
  assert.equal(alphaAt(50, 150), 255, 'disk centre: native max-raises FG alpha to 255');
  assert.equal(alphaAt(80, 150), 127, 'ring dx=30: native FG alpha is 127');
  assert.equal(alphaAt(90, 150), 0, 'outside the disk: native initial FG alpha stays zero');
  assert.equal(alphaAt(498, 150), 0, 'tile 1 untouched');
  assert.equal(alphaAt(200, 150), 0, 'the gap carries no FG pixels');
  const cv = host.scratch.get('scratch:test').canvas;
  const puts = cv.puts;
  paintRoP6InplayList(pctx, [], [special()], host);
  assert.equal(cv.puts, puts, 'same raster version paints from cache (no rebuild)');

  raster.dab(498, 150); // tile-1 centre: version moves -> rebuild
  paintRoP6InplayList(pctx, [], [special()], host);
  assert.ok(cv.puts > puts, 'version move rebuilds');
  assert.equal(alphaAt(498, 150), 255);
  assert.deepEqual([...cv.data.subarray((150 * 548 + 498) * 4, (150 * 548 + 498) * 4 + 4)], [10, 20, 30, 255], 'revealed RGB stays intact');

  const fresh = createRoP6ScratchRaster(); // a new park's raster resets the surface
  paintRoP6InplayList(pctx, [], [{ kind: 'scratchfg', key: 'scratch:test', area, raster: fresh }], host);
  assert.equal(alphaAt(50, 150), 0, 'fresh raster -> transparent FG (native __Init, identity reset)');
  paintRoP6InplayList(pctx, [], [{ kind: 'scratchfg', key: 'scratch:test', area }], host);
  assert.equal(alphaAt(498, 150), 0, 'missing raster also restores native initial alpha');
});

test('scratch BG uses the native image0/image1 halves across all 548 pixels', async () => {
  // __Init @0x1fa410-43c; __OnDraw @0x1f9b6a-9ba2. Widths from set 32.
  assert.deepEqual(ROP6_SCRATCH_BG, [{ img: 0, x: 0 }, { img: 1, x: 274 }]);
  const man = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const assets = createRop6AssetLoader({ manifest: man, fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  for (const t of ROP6_SCRATCH_BG) {
    const im = await assets.loadImage(32, t.img);
    assert.deepEqual([im.w, im.h], [274, 300]);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop6-inven.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop6-inven", async () => {
      const parseRoP6FormPopup = parseRoP6Form;
/** Pack-6 G8 inventory: form-14 state + taps + merge + paint on real data.
 *
 * Real inputs: `public/assets6/blobs/gameui.png/1_13.bin` (form),
 * `0.bin` (name pool), `public/assets6/blobs/xlsx.png/container.bin`
 * (SET_11 items + SET_12 recipes). Every transition cites `InvenGame` /
 * `Item` in the main guest.
 */

const ROOT = path.dirname(path.dirname(fileURLToPath(__TESTS_URL)));
const FORM = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '1_13.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '0.bin')));
const XLSX = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'xlsx.png', 'container.bin')));
const TABLES = parseRoP6Tables(XLSX);

function mount() {
  return mountRoP6Inven(parseRoP6Form(FORM, { formIndex: 13 }), FORM, INFO);
}

function fffd(s) {
  return [...s].filter((c) => c === '�').length;
}

test('rop6 inven: form 14 mounts 133 registered cells at pinned rects', () => {
  const m = mount();
  assert.equal(m.formId, ROP6_INVEN_FORM_ID);
  assert.equal(Object.keys(m.cells).length, 133);
  const r = (n) => {
    const c = m.cells[n];
    return { x: c.x, y: c.y, w: c.w, h: c.h };
  };
  // [P6-C18] anchored rects (rop6AdjustFormTree = Anchor2 writeback):
  // raw x=-313 anchors to 327 (x+half(pw) leg; unity-zoom raw store), GoGame to 1162.
  assert.deepEqual(r('_pnlSlotBase'), { x: 327, y: 110, w: 213, h: 213 });
  assert.deepEqual(r('_pnlTUse0'), { x: 338, y: 122, w: 189, h: 188 });
  assert.deepEqual(r('_pnlTAdd0'), { x: 450, y: 130, w: 65, h: 69 });
  assert.deepEqual(r('_pnlTSelect0'), { x: 332, y: 115, w: 200, h: 200 });
  assert.deepEqual(r('_pnlTDrag'), { x: 331, y: 115, w: 602, h: 601 });
  assert.deepEqual(r('_pnlTItemDrag'), { x: 17, y: 115, w: 1245, h: 601 });
  assert.deepEqual(r('_pnlTPassBut0'), { x: 19, y: 317, w: 200, h: 260 });
  assert.deepEqual(r('_pnlTPassDrag0'), { x: 19, y: 317, w: 200, h: 260 });
  assert.deepEqual(r('_pnlTPassDrag1'), { x: 1059, y: 317, w: 200, h: 260 });
  assert.deepEqual(r('_sgGoGame'), { x: 1162, y: 0, w: 118, h: 118 });
});

test('rop6 inven: default origin is (0,0) over anchored cells [P6-C18]', () => {
  // Native centres the resized 1280x768 form at (0,0); the old (320,0)
  // default double-shifted the anchored rects (USE0 would sit at 648).
  assert.deepEqual(ROP6_INVEN_FORM_POS, { x: 0, y: 0 });
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1], selected: 0 });
  assert.deepEqual(st.origin, { x: 0, y: 0 });
  const use = st.hits.find((h) => h.name === '_sgUseBut0');
  assert.deepEqual({ x: use.x, y: use.y, w: use.w, h: use.h }, { x: 327, y: 110, w: 215, h: 75 });
  // the device USE0 centre (434,147) fires; the old port centre (115,147) does not
  assert.deepEqual(tapRoP6Inven(st, 434, 147).intent, { type: 'rop6-inven-use-armed', slot: 0, item: 12 });
  // [audit codex A-01] native BeenHit edge fixture (THEATER Construct
  // executed at zoom 1.0): the left edge (327,147) is inside USE0
  // (327,110,215,75); one px past the right edge (542,147) is outside.
  const edgeIn = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1], selected: 0 });
  assert.deepEqual(tapRoP6Inven(edgeIn, 327, 147).intent, { type: 'rop6-inven-use-armed', slot: 0, item: 12 });
  const edgeOut = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1], selected: 0 });
  assert.deepEqual(tapRoP6Inven(edgeOut, 542, 147).intent, null);
});

test('rop6 inven: anchor refusal is loud, never an authored fallback [audit A-03]', () => {
  const form = parseRoP6Form(FORM, { formIndex: 13 });
  assert.throws(() => mountRoP6Inven(form, FORM.slice(0, 100), INFO), /rop6-inven:mount: anchor cascade refused/);
});

test('rop6 inven: slot-cell map has SlotBase only on slots 0..3 (blob fact)', () => {
  for (let s = 0; s < 9; s += 1) {
    const c = rop6InvenSlotCells(s);
    assert.equal(c.slotBase === null, s >= 4, `slot ${s}`);
    if (s <= 3) assert.ok(mount().cells[c.slotBase], c.slotBase);
  }
  assert.throws(() => rop6InvenSlotCells(9), /outside 0\.\.8/);
});

test('rop6 inven: rows resolve real names/descs/scripts/icons, UTF-8 clean', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(st.rows[0].name, '빈 커터');
  assert.equal(st.rows[0].desc, '날이 없는 공업용 커터 껍데기');
  assert.equal(st.rows[0].useScript, 16);
  assert.deepEqual(st.rows[0].icon, { set: 518, img: 0 });
  assert.equal(st.rows[1].name, '커터 날');
  assert.equal(st.rows[1].useScript, 17);
  assert.equal(st.rows[2].item, -1);
  for (const row of st.rows) {
    assert.equal(fffd(row.name), 0, row.name);
    assert.equal(fffd(row.desc), 0, row.desc);
  }
});

test('rop6 inven: name inks follow the even/odd/selected rule', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, 13, 11, -1, -1, -1, -1, -1, -1], selected: 2 });
  assert.equal(st.rows[0].tint, ROP6_INVEN_TINTS.even);
  assert.equal(st.rows[1].tint, ROP6_INVEN_TINTS.odd);
  assert.equal(st.rows[2].tint, ROP6_INVEN_TINTS.evenSelected);
  const st2 = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1], selected: 1 });
  assert.equal(st2.rows[1].tint, ROP6_INVEN_TINTS.oddSelected);
});

test('rop6 inven: type swaps Use/Ok art and the GoGame cell', () => {
  const slots = [12, -1, -1, -1, -1, -1, -1, -1, -1];
  // slot art shows on select (SetSelectedItem @0x159148), so select first
  const use = showRoP6Inven({
    mount: mount(), tables: TABLES, type: ROP6_INVEN_TYPES.USE, slots, selected: 0,
  });
  const ok = showRoP6Inven({
    mount: mount(), tables: TABLES, type: ROP6_INVEN_TYPES.OK, slots, selected: 0,
  });
  assert.ok(use.visible.includes('_sgUseBut0'));
  assert.ok(!use.visible.includes('_sgOkBut0'));
  assert.ok(use.visible.includes('_sgGoGame'));
  assert.ok(ok.visible.includes('_sgOkBut0'));
  assert.ok(!ok.visible.includes('_sgUseBut0'));
  assert.ok(!ok.visible.includes('_sgGoGame'));
  assert.ok(ok.visible.includes('_sgOption'));
  assert.throws(() => showRoP6Inven({ mount: mount(), type: 2 }), /type must be 0\/1/);
});

test('rop6 inven: merge recipe 0 is the cutter pair, either order', () => {
  const fwd = rop6InvenMergeRecipe(TABLES, 13, 12);
  assert.ok(fwd);
  assert.equal(fwd.row, 0);
  assert.deepEqual(fwd.results, [11, -1, -1]);
  assert.equal(fwd.script, 15);
  const rev = rop6InvenMergeRecipe(TABLES, 12, 13);
  assert.deepEqual(rev, fwd);
  assert.equal(rop6InvenMergeRecipe(TABLES, 12, 12), null);
  assert.equal(TABLES.sheets.SET_12.count, 78);
  assert.equal(ROP6_INVEN_MERGE_SET, 12);
});

test('rop6 inven: use routes via the shown 215x75 sprite; twins are dead', () => {
  const st = showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1], selected: 0,
  });
  assert.deepEqual(
    (({ x, y, w, h }) => ({ x, y, w, h }))(st.mount.cells._sgUseBut0),
    { x: 327, y: 110, w: 215, h: 75 },
  );
  // inside the shown UseBut0 sprite (anchored 327,110) -> use-armed (D6: sprite-only)
  assert.deepEqual(tapRoP6Inven(st, 330, 120).intent, { type: 'rop6-inven-use-armed', slot: 0, item: 12 });
  // (460,150) sits inside the SHOWN use0 sprite too -> use fires again
  // (the twin adds nothing: TAdd0 has no handler anywhere in the guest)
  assert.deepEqual(tapRoP6Inven(st, 460, 150).intent, { type: 'rop6-inven-use-armed', slot: 0, item: 12 });
  // (460,190): inside the TAdd0 twin (451,130,65,69) but below the sprite
  // (bottom 185) -> the tap bubbles to the drag surface -> null (not an add)
  assert.deepEqual(tapRoP6Inven(st, 460, 190).intent, null);
  // TUse0 ring outside the sprite (bit14-clear -> transparent @0x1b838e) -> null
  assert.deepEqual(tapRoP6Inven(st, 340, 250).intent, null);
  // slot-band taps outside the shown art run the drag legs, not sprites
  assert.deepEqual(tapRoP6Inven(st, 20, 200).intent, null);
});

test('rop6 inven: empty slots take no taps (hidden sprites fail BeenHit)', () => {
  const st = showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1], selected: 0,
  });
  assert.deepEqual(tapRoP6Inven(st, 330, 120).intent, { type: 'rop6-inven-use-armed', slot: 0, item: 12 });
  assert.deepEqual(tapRoP6Inven(st, 730, 120).intent, null); // UseBut2 region (727,110), slot 2 empty
  assert.deepEqual(tapRoP6Inven(st, 852, 135).intent, null); // TAdd2 region (850,130), slot 2 empty
});

test('rop6 inven: item 0 carries scripts -1/-1 (row bytes ffffffff)', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [0, -1, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(st.rows[0].name, 'none');
  assert.equal(st.rows[0].useScript, -1);
  assert.equal(st.rows[0].passScript, -1);
});

test('rop6 inven: [round 11] USE on a script--1 item emits the close-branch tuple', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [1, -1, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(st.rows[0].useScript, -1, 'item 1 carries no USE script (SET_11 census)');
  dragRoP6Inven(st, 0, st.mount.cells._pnlTDrag.x + 100, st.mount.cells._pnlTDrag.y + 10);
  assert.equal(st.selected, 0);
  const h = st.hits.find((x) => x.name === '_sgUseBut0');
  assert.deepEqual(tapRoP6Inven(st, h.x + 2, h.y + 2).intent, { type: 'rop6-inven-use-armed', slot: 0, item: 1 });
  assert.deepEqual(stepRoP6Inven(st).intent, { type: 'rop6-inven-use', slot: 0, item: 1, script: -1 });
});

test('rop6 inven: select/use/add/pass/option/gogame taps yield intents', () => {
  const st = showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1],
    passCount: 2, passChars: [9, 9], passNames: ['여울', '도윤'],
  });
  const at = (name) => {
    const h = st.hits.find((x) => x.name === name);
    return tapRoP6Inven(st, h.x + 2, h.y + 2).intent;
  };
  assert.deepEqual(dragRoP6Inven(st, 0, st.mount.cells._pnlTDrag.x + 100, st.mount.cells._pnlTDrag.y + 10).intent, { type: 'rop6-inven-select', slot: 0 });
  assert.equal(st.selected, 0);
  assert.equal(st.detail.text, '날이 없는 공업용 커터 껍데기');
  assert.deepEqual(at('_sgAddBut1'), { type: 'rop6-inven-add', from: 0, to: 1 });
  assert.deepEqual(at('_sgUseBut0'), { type: 'rop6-inven-use-armed', slot: 0, item: 12 });
  const fire = stepRoP6Inven(st).intent;
  assert.deepEqual(fire, { type: 'rop6-inven-use', slot: 0, item: 12, script: 16 });
  assert.deepEqual(at('_sgPassBut1'), {
    type: 'rop6-inven-pass-armed', char: 1, slot: 0, item: 12,
  });
  const pfire = stepRoP6Inven(st).intent;
  assert.equal(pfire.type, 'rop6-inven-pass');
  assert.equal(pfire.char, 1);
  assert.equal(pfire.item, 12);
  // (10,10): inside _sgOption (0,0,147,102; GoGame anchors to 1162,0)
  assert.deepEqual(tapRoP6Inven(st, 10, 10).intent, { type: 'rop6-inven-option', mode: 0 });
  // (1164,10): inside _sgGoGame (1162,0,118,118)
  assert.deepEqual(tapRoP6Inven(st, 1164, 10).intent, { type: 'rop6-inven-gogame' });
  assert.deepEqual(stepRoP6Inven(st).intent, { type: 'rop6-inven-close' });
});

test('rop6 inven: detail falls back to the static prompt with no selection', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1], prompt: '고르시오' });
  assert.deepEqual(invenDetail(st), { text: '고르시오', from: -1, kind: 'static', fmtRow: -1, names: [] });
});

test('rop6 inven: zone math grids _pnlTDrag 3x3, clamps, -1 outside', () => {
  const z = mount().cells._pnlTDrag; // [P6-C18] anchored 331,115,602,601
  assert.equal(rop6InvenZoneIdx(z, 331, 115), 0);
  assert.equal(rop6InvenZoneIdx(z, 331 + 200, 115), 1);
  assert.equal(rop6InvenZoneIdx(z, 331 + 400, 115 + 200), 5);
  assert.equal(rop6InvenZoneIdx(z, 331 + 601, 115 + 600), 8);
  assert.equal(rop6InvenZoneIdx(z, 0, 0), -1);
  // trunc-cell rows (device idiv by trunc(602/3)=200, trunc(601/3)=200)
  assert.equal(rop6InvenZoneIdx(z, 332, 315), 3);
  assert.equal(rop6InvenZoneIdx(z, 332, 515), 6);
  // upper edges inclusive (bgt @0x158a32/38), clamped to 2
  assert.equal(rop6InvenZoneIdx(z, 331 + 602, 115), 2);
  assert.equal(rop6InvenZoneIdx(z, 331, 115 + 601), 6);
  assert.equal(rop6InvenZoneIdx(z, 331 + 602, 115 + 601), 8);
  assert.equal(rop6InvenZoneIdx(z, 331 + 603, 115), -1);
});

test('rop6 inven: drag-release resolves select / merge-add / pass / null', () => {
  const st = showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1], passCount: 2,
  });
  const z = st.mount.cells._pnlTDrag;
  const same = dragRoP6Inven(st, 0, z.x + 100, z.y + 10);
  assert.deepEqual(same.intent, { type: 'rop6-inven-select', slot: 0 });
  const other = dragRoP6Inven(st, 0, z.x + 300, z.y + 10);
  assert.deepEqual(other.intent, { type: 'rop6-inven-add', from: 0, to: 1 });
  const pass = dragRoP6Inven(st, 0, 1061, 320); // inside drag1 only (1059..1259, outside drag0 19..219)
  assert.deepEqual(pass.intent, { type: 'rop6-inven-pass-armed', char: 1, slot: 0, item: 12 });
  assert.deepEqual(dragRoP6Inven(st, 0, -2000, -2000).intent, null);
});

test('rop6 inven: pass zones hit 0/1, -1 outside', () => {
  const m = mount();
  const zs = [m.cells._pnlTPassDrag0, m.cells._pnlTPassDrag1];
  assert.equal(rop6InvenPassIdx(zs, 25, 320), 0);
  assert.equal(rop6InvenPassIdx(zs, 1061, 320), 1); // [P6-C18] drag1 anchors to 1059,317
  assert.equal(rop6InvenPassIdx(zs, 500, 500), -1);
});

test('rop6 inven: dim shows iff fade state <= 1 (@0x15937c-8c)', () => {
  const open = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(open.ani.state, 2);
  assert.equal(invenPaintOps(open).some((o) => o.t === 'dim'), false);
  open.ani.state = 0;
  const dim = invenPaintOps(open).find((o) => o.t === 'dim');
  assert.ok(dim);
  assert.equal(dim.alpha, rop6InvenFadeAlpha(0));
  assert.equal(rop6InvenFadeAlpha(3), 32);
});

test('rop6 inven: paint ops dim + icons + centred names + detail', () => {
  const st = showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1], selected: 0,
  });
  st.ani.state = 0;
  const ops = invenPaintOps(st);
  const dim = ops.find((o) => o.t === 'dim');
  assert.ok(dim);
  assert.equal(dim.alpha, rop6InvenFadeAlpha(0));
  const icons = ops.filter((o) => o.t === 'icon');
  assert.equal(icons.length, 2);
  assert.deepEqual([icons[0].set, icons[0].img], [518, 0]);
  assert.equal(icons[0].size, 100); // movs 0x64 @0x15895e
  const texts = ops.filter((o) => o.t === 'text');
  // [p6-TXT] RC2-04/RC2-08: names = font slot 1 = 28 px (theater InvenGame::
  // DrawItem @0x1a9688: SetNOLFontColor(1,..) @0x1a96c4; DrawString(.., 0x12)
  // @0x1a9718-20) in the _pnlItemName{n} panels - the old 18 was the align 0x12.
  assert.ok(texts.some((o) => o.str === '빈 커터' && o.align === 'center' && o.size === 28 && /^_pnlItemName\d$/.test(o.panel)));
  const detail = texts.find((o) => o.panel === '_pnlItemUseTxt');
  assert.ok(detail && detail.str === '날이 없는 공업용 커터 껍데기');
  assert.equal(detail.size, 28); // slot 1 (_pnlItemUseTxt__OnDraw theater @0x1a93c8-de)
  assert.equal(detail.color, 0xffc7d2d9); // movw/movt @0x15859c-5a0
  for (const o of texts) assert.equal(fffd(o.str), 0, o.str);
  // numeric raster: ops must land pixels; an empty list must not
  const px = new Uint8Array(1280 * 768);
  for (const o of ops) {
    if (o.t === 'icon') {
      for (let y = o.cy - 20; y < o.cy + 20; y += 1) {
        for (let x = o.cx - 20; x < o.cx + 20; x += 1) {
          if (x >= 0 && y >= 0 && x < 1280 && y < 768) px[y * 1280 + x] = 1;
        }
      }
    } else if (o.t === 'text') {
      const x0 = Math.max(0, o.cx - 40); const y0 = Math.max(0, o.cy - 9);
      const x1 = Math.min(1280, o.cx + 40); const y1 = Math.min(768, o.cy + 9);
      for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) px[y * 1280 + x] = 1;
    } else if (o.t === 'frame' || o.t === 'marker' || o.t === 'dim') {
      const x0 = Math.max(0, o.x); const y0 = Math.max(0, o.y);
      const x1 = Math.min(1280, o.x + o.w); const y1 = Math.min(768, o.y + o.h);
      for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) px[y * 1280 + x] = 1;
    }
  }
  const n = px.reduce((a, b) => a + b, 0);
  assert.ok(n > 100000, `ops land pixels, got ${n}`);
});

test('rop6 inven: empty slots and missing tables refuse closed, never throw', () => {
  const st = showRoP6Inven({ mount: mount(), slots: [999, -1, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(st.rows[0].item, -1);
  assert.ok(st.rows[0].refused);
  assert.deepEqual(tapRoP6Inven(st, -2000, -2000).intent, null);
  assert.deepEqual(hitsRoP6Inven(st).length > 0, true);
  assert.deepEqual(visibleRoP6InvenCells(st).includes('_sgInvenBack'), true);
});

test('rop6 inven: open shows icons+names only; buttons show on select', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1] });
  assert.ok(st.visible.includes('_pnlIcon0'));
  assert.ok(st.visible.includes('_pnlItemName0'));
  assert.ok(!st.visible.includes('_sgUseBut0'));
  assert.ok(!st.visible.includes('_sgAddBut1'));
  assert.ok(!st.visible.includes('_sgSelect0'));
  dragRoP6Inven(st, 0, st.mount.cells._pnlTDrag.x + 100, st.mount.cells._pnlTDrag.y + 10);
  assert.ok(st.visible.includes('_sgUseBut0'));
  assert.ok(st.visible.includes('_sgSelect0'));
  assert.ok(st.visible.includes('_sgAddBut1'));
  assert.ok(!st.visible.includes('_sgAddBut0')); // the selected slot's own add stays hidden
});

test('rop6 inven: press/move/release keys select, add and pass (@0x159b8c)', () => {
  const show = () => showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1], passCount: 2,
  });
  const z = mount().cells._pnlTDrag;
  const c0 = { x: z.x + 100, y: z.y + 10 };
  const c1 = { x: z.x + 300, y: z.y + 10 };
  // select: press + release on zone 0 (SetState(3) @0x159e94)
  let st = show();
  assert.deepEqual(keyRoP6Inven(st, ROP6_INVEN_KEY.PRESS, c0.x, c0.y).intent, null);
  assert.deepEqual(keyRoP6Inven(st, ROP6_INVEN_KEY.RELEASE, c0.x, c0.y).intent,
    { type: 'rop6-inven-select', slot: 0 });
  assert.equal(st.ani.state, 3);
  // add: press 0, move to zone 1, release (AddItem tail @0x159c70)
  st = show();
  keyRoP6Inven(st, ROP6_INVEN_KEY.PRESS, c0.x, c0.y);
  assert.deepEqual(keyRoP6Inven(st, ROP6_INVEN_KEY.MOVE, c1.x, c1.y).intent, null);
  assert.equal(st.sel.a47d, 1);
  assert.equal(st.sel.a47c, 0);
  assert.deepEqual(keyRoP6Inven(st, ROP6_INVEN_KEY.RELEASE, c1.x, c1.y).intent,
    { type: 'rop6-inven-add', from: 0, to: 1 });
  // pass: press 0, move to pass panel 1, release (PassItem tail @0x159e0a)
  st = show();
  keyRoP6Inven(st, ROP6_INVEN_KEY.PRESS, c0.x, c0.y);
  keyRoP6Inven(st, ROP6_INVEN_KEY.MOVE, 1061, 320);
  assert.equal(st.sel.a481, 1);
  const pass = keyRoP6Inven(st, ROP6_INVEN_KEY.RELEASE, 1061, 320).intent;
  assert.deepEqual(pass, { type: 'rop6-inven-pass-armed', char: 1, slot: 0, item: 12 });
  assert.deepEqual(stepRoP6Inven(st).intent.type, 'rop6-inven-pass');
  // move with nothing armed ([0x47b]==-1 @0x159bd4) and press on empty -> null
  st = show();
  assert.deepEqual(keyRoP6Inven(st, ROP6_INVEN_KEY.MOVE, c1.x, c1.y).intent, null);
  const z8 = { x: z.x + 1000, y: z.y + 10 };
  assert.deepEqual(keyRoP6Inven(st, ROP6_INVEN_KEY.PRESS, z8.x, z8.y).intent, null);
  assert.equal(st.sel.a47a, -1);
});

test('rop6 inven: drag visuals hide the source icon and whiten the target', () => {
  const st = showRoP6Inven({ mount: mount(), tables: TABLES, slots: [12, 13, -1, -1, -1, -1, -1, -1, -1] });
  const z = st.mount.cells._pnlTDrag;
  keyRoP6Inven(st, ROP6_INVEN_KEY.PRESS, z.x + 100, z.y + 10);
  keyRoP6Inven(st, ROP6_INVEN_KEY.MOVE, z.x + 300, z.y + 10);
  const ops = invenPaintOps(st);
  assert.ok(!ops.some((o) => o.t === 'icon' && o.slot === 0)); // [0x47c] @0x1588dc
  assert.ok(ops.some((o) => o.t === 'icon' && o.slot === 1));
  const name1 = ops.find((o) => o.t === 'text' && o.panel === '_pnlItemName1');
  assert.equal(name1.color, ROP6_INVEN_TINTS.addTarget); // [0x47d] @0x1588fa
  const detail = ops.find((o) => o.t === 'text' && o.panel === '_pnlItemUseTxt');
  assert.equal(detail.kind, 'merge');
  assert.deepEqual(detail.names, ['빈 커터', '커터 날']);
});

test('rop6 inven: detail statics resolve SET_07 rows 9/10 without override', () => {
  const use = showRoP6Inven({ mount: mount(), tables: TABLES, type: 1, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(use.detail.text, '도구를 선택하세요.');
  assert.equal(use.detail.fmtRow, ROP6_INVEN_DETAIL_ROWS.USE);
  const ok = showRoP6Inven({ mount: mount(), tables: TABLES, type: 0, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1] });
  assert.equal(ok.detail.text, '단서를 선택하세요.');
  assert.equal(ok.detail.fmtRow, ROP6_INVEN_DETAIL_ROWS.OK);
});

test('rop6 inven: pass-enable reads s16 SET_11+0x16 (@0x1590d4)', () => {
  // row 22 requires pass char 1; row 19 requires 17; row 35 requires 3
  assert.equal(rop6InvenCheckPass(TABLES, 22, 2, [1, -1]), 0);
  assert.equal(rop6InvenCheckPass(TABLES, 22, 2, [9, 1]), 1);
  assert.equal(rop6InvenCheckPass(TABLES, 22, 2, [9, 9]), -1);
  assert.equal(rop6InvenCheckPass(TABLES, 19, 2, [1, 17]), 1);
  assert.equal(rop6InvenCheckPass(TABLES, 35, 2, [3, 1]), 0);
  assert.equal(rop6InvenCheckPass(TABLES, 22, 0, [1, -1]), -1); // [0x480]<=0 -> InitPassTxt
  assert.equal(rop6InvenCheckPass(TABLES, 200, 2, [1, 9]), -1); // sxtb-negative: OOB, no match
});

test('rop6 inven: merge-fail mounts the OnlyText through the popup module', () => {
  const formBytes = new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png', '1_2.bin')));
  const popupMount = mountRoP6Popup(parseRoP6FormPopup(formBytes, { formIndex: 2 }), formBytes, INFO);
  const pop = showRoP6InvenMergeFail({ popupMount, tables: TABLES });
  assert.equal(pop.texts.main, '조합할 수 없습니다.');
  assert.equal(pop.kind, 'only');
  assert.equal(pop.short, 0);
});

test('rop6 inven: resting frames are state-1 pair1 from the kind-4 tails', () => {
  const m = mount();
  assert.deepEqual(m.frames._sgInvenBack, { state: 1, set: 35, data: 0 });
  assert.deepEqual(m.frames._sgUseBut0, { state: 1, set: 38, data: 3 });
  assert.deepEqual(m.frames._sgOkBut0, { state: 1, set: 38, data: 7 });
  assert.deepEqual(m.frames._sgSelect0, { state: 1, set: 38, data: 0 });
  assert.deepEqual(m.frames._sgAddBut0, { state: 1, set: 39, data: 0 });
  assert.deepEqual(m.frames._sgNew0, { state: 1, set: 44, data: 0 });
  assert.deepEqual(m.frames._sgLight0, { state: 1, set: 43, data: 0 });
  assert.deepEqual(m.frames._sgPassBack0, { state: 1, set: 37, data: 0 });
  assert.deepEqual(m.frames._sgPassBut0, { state: 1, set: 40, data: 0 });
  assert.deepEqual(m.frames._sgTextBack0, { state: 1, set: 41, data: 0 });
  assert.deepEqual(m.frames._sgOption, { state: 1, set: 42, data: 0 });
  assert.deepEqual(m.frames._sgGoGame, { state: 1, set: 36, data: 0 });
});

test('rop6 inven: resting frames resolve real pixels through the loader', async () => {
  const fetchBytes = async (p) => new Uint8Array(fs.readFileSync(path.join(ROOT, 'public', 'assets6', p)));
  const loader = createRop6AssetLoader({ fetchBytes });
  const load = {
    loadImage: (set, img) => loader.loadImage(set, img),
    fetchSpriteSet: (set) => fetchBytes(`blobs/sprite.png/1_${set}.bin`),
  };
  const st = showRoP6Inven({
    mount: mount(), tables: TABLES, slots: [12, 13, 11, -1, -1, -1, -1, -1, -1],
    selected: 0, news: [true], passCount: 2, passChars: [9, 9], passNames: ['여울', '도윤'],
  });
  const z = st.mount.cells._pnlTDrag;
  keyRoP6Inven(st, ROP6_INVEN_KEY.PRESS, z.x + 100, z.y + 10);
  keyRoP6Inven(st, ROP6_INVEN_KEY.MOVE, z.x + 300, z.y + 10); // arm the slot-1 light
  const { inkByPanel } = await resolveRoP6SpriteFrames(load, invenPaintOps(st));
  for (const p of ['_sgInvenBack', '_sgUseBut0', '_sgSelect0', '_sgAddBut1', '_sgNew0',
    '_sgLight1', '_sgPassBack0', '_sgPassBut0', '_sgTextBack0', '_sgOption', '_sgGoGame']) {
    assert.ok(inkByPanel[p] > 0, `${p} paints ink, got ${inkByPanel[p]}`);
  }
  const ok = showRoP6Inven({
    mount: mount(), tables: TABLES, type: 0, slots: [12, -1, -1, -1, -1, -1, -1, -1, -1], selected: 0,
  });
  const { inkByPanel: okInk } = await resolveRoP6SpriteFrames(load, invenPaintOps(ok));
  assert.ok(okInk._sgOkBut0 > 0);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop6-mainmenu.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop6-mainmenu", async () => {
/**
 * RoP6 (grey-city 2) MainMenu hub (gap G9) — form 25, the post-title hub.
 * Real form-25 bytes, real SET_07/SET_15/SOUND rows, real staged audio and
 * art; every behaviour cites the guest binary (see src/ui/rop6/mainmenu.js
 * + the CI record).
 * Run: node --test tests/rop6-mainmenu.test.js
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(__TESTS_URL)), '..');
const A6 = path.join(ROOT, 'public', 'assets6');
const FORM = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_24.bin')));
const INFO = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
const T = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));

const ffds = (s) => [...s].filter((ch) => ch === '�').length; // decode-based: compare the real char, count must be exact

function makeCtx(w = 1280, h = 768) {
  const buf = new Uint8ClampedArray(w * h * 4);
  return {
    canvas: { width: w, height: h },
    buf,
    texts: [],
    fillStyle: '#000000',
    fillRect(x, y, rw, rh) {
      const x0 = Math.max(0, Math.trunc(x));
      const y0 = Math.max(0, Math.trunc(y));
      const x1 = Math.min(w, Math.ceil(x + rw));
      const y1 = Math.min(h, Math.ceil(y + rh));
      for (let yy = y0; yy < y1; yy += 1) {
        for (let xx = x0; xx < x1; xx += 1) {
          const i = (yy * w + xx) * 4;
          buf[i] = 128; buf[i + 1] = 128; buf[i + 2] = 128; buf[i + 3] = 255;
        }
      }
    },
    getImageData(x, y, rw, rh) {
      const out = new Uint8ClampedArray(rw * rh * 4);
      for (let yy = 0; yy < rh; yy += 1) {
        for (let xx = 0; xx < rw; xx += 1) {
          const sx = x + xx;
          const sy = y + yy;
          if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
          const si = (sy * w + sx) * 4;
          const di = (yy * rw + xx) * 4;
          out[di] = buf[si]; out[di + 1] = buf[si + 1]; out[di + 2] = buf[si + 2]; out[di + 3] = buf[si + 3];
        }
      }
      return { data: out, width: rw, height: rh };
    },
    putImageData(img, x, y) {
      const { data, width: rw, height: rh } = img;
      for (let yy = 0; yy < rh; yy += 1) {
        for (let xx = 0; xx < rw; xx += 1) {
          const sx = x + xx;
          const sy = y + yy;
          if (sx < 0 || sy < 0 || sx >= w || sy >= h) continue;
          const si = (yy * rw + xx) * 4;
          const di = (sy * w + sx) * 4;
          buf[di] = data[si]; buf[di + 1] = data[si + 1]; buf[di + 2] = data[si + 2]; buf[di + 3] = data[si + 3];
        }
      }
    },
    text(str, rect) { this.texts.push(String(str)); void rect; },
  };
}
const inkPx = (ctx) => {
  let n = 0;
  for (let i = 3; i < ctx.buf.length; i += 4) if (ctx.buf[i] !== 0) n += 1;
  return n;
};

test('rop6 mainmenu: form 25 is 105 controls / 55 named; the 14 touch twins match blob bytes', () => {
  assert.equal(ROP6_MAINMENU_FORM, 25);
  assert.equal(FORM.length, 3932);
  const form = parseRoP6Form(FORM, { formIndex: 24 });
  const els = rop6UiFormElements(FORM, INFO, form);
  assert.equal(els.length, 55);
  const byName = new Map(els.map((el) => [el.name, el]));
  // Expected rects derive from the AUTHORED record fields (x/y/w/h summed
  // over ancestors), independent of the runtime scaling lane: at zoom 100
  // the band store keeps runtime == authored.
  const authored = new Map();
  const walkAuth = (c, ax, ay) => { const x = ax + c.x; const y = ay + c.y; authored.set(c.offset, { x, y, w: c.w, h: c.h }); for (const k of c.children) walkAuth(k, x, y); };
  for (const c of form.children) walkAuth(c, 0, 0);
  assert.equal(ROP6_MAINMENU_BUTTONS.length, 14);
  for (const b of ROP6_MAINMENU_BUTTONS) {
    const twin = byName.get(b.cell);
    assert.ok(twin, `twin ${b.cell} resolves from the pool`);
    assert.equal(twin.offset, b.blob);
    assert.deepEqual(twin.rect, authored.get(b.blob), `${b.key} rect = authored blob rect`);
    const spr = byName.get(b.sprite);
    assert.ok(spr, `sprite ${b.sprite} resolves from the pool`);
  }
  // Spot z: the event twin sits above the continue twin (blob order).
  assert.ok(byName.get('m_pnlTouch_EventBtn').offset > byName.get('m_pnlTouch_ContinueBtn').offset);
});

test('rop6 mainmenu: [p6-VPF] F1 — the 14 twins + content anchor to the device running view', () => {
  const hub = mountRoP6MainMenuHub(FORM, INFO, { tables: T });
  assert.ok(!hub.refusal, hub.refusal);
  // Anchored twin rects from the OnResize cascade (base cflUiForm::OnResize
  // @0x243f9c; align bytes + blob offsets pinned here).
  const want = new Map([
    ['m_pnlTouch_OptionBtn', [0, 0, 116, 116]], // @3484 al=0x0
    ['m_pnlTouch_EpisodeSelectBtn', [20, 228, 453, 224]], // @3516 al=0x0
    ['m_pnlTouch_ShopBtn', [20, 459, 453, 224]], // @3548 al=0x0
    ['m_pnlTouch_PurchaseRestoreBtn', [702, 321, 554, 70]], // @3580 al=0x80
    ['m_pnlTouch_SummaryBtn', [700, 499, 185, 184]], // @3612 al=0x80
    ['m_pnlTouch_CharacterBtn', [888, 499, 185, 184]], // @3644 al=0x80
    ['m_pnlTouch_CollectionBtn', [1075, 499, 185, 184]], // @3676 al=0x80
    ['m_pnlTouch_MistTheaterBtn', [704, 396, 551, 99]], // @3708 al=0x80
    ['m_pnlTouch_InviteBtn', [212, 696, 202, 72]], // @3740 al=0x8
    ['m_pnlTouch_PostBoxBtn', [0, 696, 212, 72]], // @3772 al=0x8
    ['m_pnlTouch_PointBuyBtn', [746, 696, 223, 72]], // @3804 al=0x88
    ['m_pnlTouch_ContinueBtn', [1019, 151, 261, 88]], // @3836 al=0x80
    ['m_pnlTouch_EventBtn', [6, 143, 199, 79]], // @3868 al=0x0
    ['m_pnlTouch_CollaboBtn', [475, 696, 229, 72]], // @3900 al=0x8
  ]);
  for (const [name, [x, y, w, h]] of want) {
    assert.deepEqual(hub.anchoredByName.get(name), { x, y, w, h }, `anchored ${name}`);
  }
  // Anchored art rects ride their parents (sprites never anchor themselves).
  assert.deepEqual(hub.anchoredByName.get('m_sgPostBoxBtn'), { x: 10, y: 700, w: 208, h: 69 });
  assert.deepEqual(hub.anchoredByName.get('m_sgBottomBG'), { x: 0, y: 694, w: 1280, h: 74 });
  // Anchored content (texts paint here, not at the authored rects).
  assert.deepEqual(hub.anchoredByName.get('m_pnlComplateRateBG'), { x: 1122, y: 715, w: 119, h: 35 });
  assert.deepEqual(hub.anchoredByName.get('m_pnlContinueInfoTextArea'), { x: 487, y: 120, w: 768, h: 41 });
  assert.deepEqual(hub.anchoredByName.get('m_pnlPointArea'), { x: 801, y: 720, w: 114, h: 24 });
  // The anchored layout is clean: 14/14 twins pairwise disjoint.
  const rects = [...want.values()].map(([x, y, w, h]) => ({ x, y, w, h }));
  for (let i = 0; i < rects.length; i += 1) {
    for (let j = i + 1; j < rects.length; j += 1) {
      const a = rects[i];
      const b = rects[j];
      const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
      assert.equal(overlap, false, `twins ${i}/${j} disjoint`);
    }
  }
  // The plan paints the anchored geometry.
  const plan = planRoP6MainMenu(hub, {});
  const pb = plan.buttons.find((b) => b.key === 'postbox');
  assert.deepEqual(pb.touch, { x: 0, y: 696, w: 212, h: 72 });
  assert.deepEqual(pb.rect, { x: 10, y: 700, w: 208, h: 69 });
  assert.deepEqual(plan.texts.find((t) => t.role === 'rate').rect, { x: 1122, y: 715, w: 119, h: 35 });
});

test('rop6 mainmenu: SET_07 hub rows decode exact (formats, BGM, web, theater)', () => {
  const s7 = T.sheets.SET_07;
  assert.equal(s7.stride, 4);
  const dv = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  const row = (r) => getRoP6Text(T, dv.getUint32(r * s7.stride, true));
  assert.equal(ROP6_MAINMENU_SET07.contFmt, 76);
  assert.equal(row(76), '%d부 진행중 | %s');
  assert.equal(row(126), '음성 데이터 다운로드');
  assert.ok(row(127).startsWith('음성 데이터를 받으시겠습니까?'));
  assert.equal(row(130), '472');
  assert.deepEqual(ROP6_MAINMENU_BGM, { id: 472, file: 's472.mp3' });
  assert.ok(fs.existsSync(path.join(A6, 'audio', 's472.mp3')), 'menu BGM ships staged');
  assert.equal(row(140), 'epi_%d.png');
  assert.equal(row(141), 'shop_%d.png');
  assert.equal(row(142), 'movie_%d.png');
  assert.equal(row(205), '회색 극장에 대하여');
  assert.ok(row(206).includes('iOS 검수'));
  for (const r of [76, 126, 127, 130, 140, 141, 142, 205, 206]) assert.equal(ffds(row(r)), 0, `row ${r} UTF-8 clean`);
});

test('rop6 mainmenu: SET_15 mains carry BG/sprite/hub/epi; CheckClose arms cite the table', () => {
  const s15 = T.sheets.SET_15;
  assert.equal(s15.count, 24);
  assert.equal(s15.stride, 28);
  const dv = new DataView(s15.rows.buffer, s15.rows.byteOffset, s15.rows.byteLength);
  const mains = [];
  for (let r = 0; r < 6; r += 1) {
    const b = r * s15.stride;
    mains.push([dv.getInt16(b + 4, true), dv.getUint32(b + 8, true), dv.getInt16(b + 20, true), dv.getInt16(b + 24, true)]);
  }
  assert.deepEqual(mains, [
    [248, 247, 1, 0],
    [564, 569, 31, 1],
    [565, 570, 69, 2],
    [566, 571, 170, 3],
    [567, 572, 245, 4],
    [568, 573, 322, 5],
  ]);
  assert.deepEqual(Object.keys(ROP6_MAINMENU_ARMS).map(Number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(ROP6_MAINMENU_ARMS[1].create, 0x17b8f0);
  assert.equal(ROP6_MAINMENU_ARMS[2].create, 0x189e30);
  assert.equal(ROP6_MAINMENU_ARMS[3].create, 0x175f0c, '[p6-CI round 10] arm 3 = ShopMenu screen');
  assert.equal(ROP6_MAINMENU_ARMS[7].screen, 'theater', 'arm 7 routes to MistTheater (@T 0x1e2d54)');
  assert.equal(ROP6_MAINMENU_ARMS[8].create, 0x177784);
});

test('rop6 mainmenu: visibility — fresh device shows 5 buttons; save+valids show 9', () => {
  const fresh = mountRoP6MainMenuHub(FORM, INFO, { tables: T });
  assert.ok(!fresh.refusal, fresh.refusal);
  assert.deepEqual(fresh.visible, [
    'm_pnlTouch_OptionBtn',
    'm_pnlTouch_EpisodeSelectBtn',
    'm_pnlTouch_ShopBtn',
    'm_pnlTouch_PostBoxBtn',
    'm_pnlTouch_PointBuyBtn',
  ]);
  assert.equal(fresh.bgEpi(), 0, 'no save -> episode-0 BG fallback @0x1918e8');
  assert.equal(fresh.continueText(), null);
  const full = mountRoP6MainMenuHub(FORM, INFO, {
    tables: T,
    save: { epi: 2, stamp: '26.01.02 X 03:04' },
    summaryValid: true,
    characterValid: true,
    collectionValid: true,
  });
  assert.ok(!full.refusal, full.refusal);
  assert.deepEqual(full.visible, [
    'm_pnlTouch_OptionBtn',
    'm_pnlTouch_EpisodeSelectBtn',
    'm_pnlTouch_ShopBtn',
    'm_pnlTouch_SummaryBtn',
    'm_pnlTouch_CharacterBtn',
    'm_pnlTouch_CollectionBtn',
    'm_pnlTouch_PostBoxBtn',
    'm_pnlTouch_PointBuyBtn',
    'm_pnlTouch_ContinueBtn',
  ]);
  assert.equal(full.bgEpi(), 2);
  assert.equal(full.continueText(), '3부 진행중 | 26.01.02 X 03:04');
  assert.deepEqual(full.artSets(), { epi: 2, bg: 570, contSpr: 565 });
  // Server inputs stay off by default; the theater popup needs tables + visibility.
  const srv = mountRoP6MainMenuHub(FORM, INFO, { tables: T, server: { mist: 1, events: 2, collabo: 'https://x' } });
  assert.ok(srv.visible.includes('m_pnlTouch_MistTheaterBtn'));
  assert.ok(srv.visible.includes('m_pnlTouch_EventBtn'));
  assert.ok(srv.visible.includes('m_pnlTouch_CollaboBtn'));
  assert.ok(!srv.visible.includes('m_pnlTouch_InviteBtn'), 'invite needs its own count');
});

test('rop6 mainmenu: taps — every visible button yields the device intent; z + busy exact', () => {
  const hub = mountRoP6MainMenuHub(FORM, INFO, {
    tables: T,
    save: { epi: 0, stamp: '' },
    summaryValid: true,
    characterValid: true,
    collectionValid: true,
  });
  const tap = (x, y) => hub.tap(x, y);
  assert.deepEqual(tap(60, 100).intents, [{ type: 'mainmenu-open', screen: 'options', arm: 1, cite: 'arm 1 @1910b6 -> Create @17b8f0' }]);
  const epi = tap(100, 300).intents;
  assert.equal(epi[0].type, 'mainmenu-open');
  assert.equal(epi[0].screen, 'episode');
  assert.equal(epi[0].epi, 0, 'EpisodeMenu::Create([0x2dc]) @0x1910a8');
  // [p6-CI round 10] the bridge premise: shop/postbox/pointbuy open
  // shipped screens (shop.js arm 3 @0x1910a2, postbox.js @0x1904de,
  // cashshop.js @0x1904c2) instead of refusing.
  const shop = tap(100, 480).intents[0]; // the shop twin is unmoved by the cascade (al=0x0)
  assert.equal(shop.type, 'mainmenu-open');
  assert.equal(shop.screen, 'shop');
  assert.equal(shop.arm, 3);
  // [p6-VPF] F1: taps land on the ANCHORED twins (device running view).
  assert.equal(tap(790, 590).intents[0].screen, 'summary'); // (700,499,185,184) al=0x80
  assert.equal(tap(980, 590).intents[0].screen, 'character'); // (888,499,185,184) al=0x80
  assert.equal(tap(1165, 590).intents[0].screen, 'collection'); // (1075,499,185,184) al=0x80
  assert.equal(tap(100, 730).intents[0].screen, 'postbox'); // (0,696,212,72) al=0x8
  assert.equal(tap(850, 730).intents[0].screen, 'cashshop'); // (746,696,223,72) al=0x88
  assert.deepEqual(tap(100, 730).rect, { x: 0, y: 696, w: 212, h: 72 }, 'tap reports the anchored twin rect');
  // H-AS7a: bit15-hidden twins never win (Touchable @0x10f2f4); the tap
  // falls through to the twin behind (ProcTouchEvent @0x1b831e path) — the
  // anchored layout is clean, so gated taps hit nothing at all.
  for (const b of ROP6_MAINMENU_BUTTONS) {
    if (hub.visible.includes(b.cell)) continue;
    const a = hub.anchoredByName.get(b.cell);
    const t = hub.tap(a.x + 2, a.y + 2);
    assert.notEqual(t.button, b.key, `hidden ${b.key} twin never wins formHitAt`);
  }
  // [p6-VPF] F1: the authored postbox-over-option overlap is gone — the
  // device anchors postbox to the bottom strip, so the corner is option's.
  assert.equal(tap(10, 10).button, 'option');
  assert.equal(tap(10, 730).button, 'postbox');
  // ... and the event twin no longer covers continue (continue anchors to
  // the right column); the event rect is its own, hidden offline.
  assert.equal(tap(1100, 195).button, 'continue'); // (1019,151,261,88) al=0x80
  assert.deepEqual(tap(1100, 195).intents, [{ type: 'mainmenu-continue', epiNum: 0, cite: 'mode 8 @0x19102c -> StartGame(0,0,s16[GS+6],-1) @0x177784 -> Load @0x177808' }]);
  assert.equal(tap(100, 170).button, undefined, 'event twin hidden offline; nothing behind at its rect');
  assert.equal(tap(100, 170).hit, null);
  // Bare-sprite areas are dead (base stub @0x10f328): the episode right half.
  assert.deepEqual(tap(800, 300).intents, []);
  assert.equal(tap(800, 300).hit, null);
  // The busy gate [0x2e8] swallows every tap with no effect.
  const busyHub = mountRoP6MainMenuHub(FORM, INFO, { tables: T, save: { epi: 0 }, busy: true });
  const bt = busyHub.tap(1100, 195);
  assert.equal(bt.button, 'continue');
  assert.equal(bt.busy, true);
  assert.deepEqual(bt.intents, []);
  // Event answers its own rect only when the server shows it.
  const evHub = mountRoP6MainMenuHub(FORM, INFO, { tables: T, save: { epi: 1 }, server: { events: 1 } });
  assert.equal(evHub.tap(100, 170).button, 'event');
  assert.equal(evHub.tap(100, 170).intents[0].type, 'mainmenu-event');
  // Theater button opens MistTheater via CheckClose arm 7 (@T 0x1e3a54 -> 0x1e2d54).
  const thHub = mountRoP6MainMenuHub(FORM, INFO, { tables: T, server: { mist: 3 } });
  const th = thHub.tap(980, 445).intents[0]; // (704,396,551,99) al=0x80
  assert.equal(th.type, 'mainmenu-open');
  assert.equal(th.screen, 'theater');
  assert.equal(th.arm, 7);
});

test('rop6 mainmenu: [p6-HUB] G2 — the SW probe points land on the small twins once the gates open', () => {
  const open = mountRoP6MainMenuHub(FORM, INFO, {
    tables: T,
    save: { epi: 0, stamp: '' },
    summaryValid: true,
    characterValid: true,
    collectionValid: true,
  });
  // [p6-VPF] F1: probe centres ride the OnResize cascade (device running
  // view — the authored SW1 §3a points moved with their twins).
  assert.equal(open.tap(792, 591).button, 'summary'); // (700,499,185,184)
  assert.equal(open.tap(980, 591).button, 'character'); // (888,499,185,184)
  assert.equal(open.tap(1167, 591).button, 'collection'); // (1075,499,185,184)
  assert.equal(open.tap(1167, 591).intents[0].screen, 'collection');
  assert.equal(open.tap(250, 571).button, 'shop', 'the shop twin is unmoved (al=0x0)');
  const fresh = mountRoP6MainMenuHub(FORM, INFO, { tables: T });
  // Fresh (gates shut, device-exact): the anchored layout is clean — no
  // twin sits behind the gated ones, so all three gated taps hit nothing
  // (the authored shop fall-through is retired with the overlap).
  assert.equal(fresh.tap(792, 591).button, undefined);
  assert.equal(fresh.tap(980, 591).button, undefined);
  assert.equal(fresh.tap(1167, 591).button, undefined);
  assert.equal(fresh.tap(1167, 591).hit, null);
  assert.equal(fresh.tap(250, 571).button, 'shop', 'shop still opens fresh by its own twin');
  assert.equal(fresh.tap(60, 146).button, undefined);
});

test('rop6 mainmenu: voice gate is 0 for every episode offline; the popup leg still answers', () => {
  const audioHas = (name) => fs.existsSync(path.join(A6, 'audio', name));
  const s1 = T.sheets.SET_01;
  const dv = new DataView(s1.rows.buffer, s1.rows.byteOffset, s1.rows.byteLength);
  let epiRows = 0;
  for (let i = 0; i < s1.count; i += 1) if (dv.getInt32(i * s1.stride + 8, true) >= 0) epiRows += 1;
  assert.ok(epiRows > 12000, `${epiRows} epi-tagged SOUND rows walk the gate`);
  for (let epi = 0; epi <= 5; epi += 1) {
    assert.equal(roP6MainMenuVoiceMissing(T, epi, audioHas), 0, `gate(epi ${epi}) = 0 with staged audio`);
  }
  // The popup leg is reachable only past a positive gate: force one.
  const hub = mountRoP6MainMenuHub(FORM, INFO, {
    tables: T,
    save: { epi: 1 },
    audioHas: () => false,
    episodeInfo: () => ({ type: 1 }),
  });
  assert.equal(hub.voiceGate(1), 1);
  const ask = hub.tap(1100, 195).intents[0]; // [p6-VPF] F1: anchored continue twin
  assert.equal(ask.kind, 'voice-ask');
  assert.equal(ask.title, '음성 데이터 다운로드');
  assert.equal(ffds(ask.title + ask.body), 0);
  assert.equal(hub.answerVoiceAsk(false)[0].type, 'mainmenu-continue', 'NO -> __Disappear(8) @0x190eba');
  assert.equal(hub.answerVoiceAsk(true)[0].name, 'mainmenu-voice-download-server', 'YES -> server form @0x16f654');
  // The default (offline) ItemPriceInfo is NULL -> arm 8, no popup, no audio walk.
  const off = mountRoP6MainMenuHub(FORM, INFO, { tables: T, save: { epi: 1 }, audioHas: () => false });
  assert.equal(off.tap(1100, 195).intents[0].type, 'mainmenu-continue');
});

test('rop6 mainmenu: rate text is idiv + the sub-1% clamp; continue fmt is exact', () => {
  assert.equal(roP6MainMenuRate(0, 100).text, '0%');
  assert.equal(roP6MainMenuRate(1, 200).text, '1%', 'owned>0, truncated 0 -> 1% @0x1918f4');
  assert.equal(roP6MainMenuRate(1, 100).text, '1%');
  assert.equal(roP6MainMenuRate(99, 100).text, '99%');
  assert.equal(roP6MainMenuRate(5, 0).note, 'mainmenu-rate-zero-total');
  assert.equal(roP6MainMenuContinueText(T, 0, 'S'), '1부 진행중 | S');
  assert.equal(roP6MainMenuContinueText(T, 5, ''), '6부 진행중 | ');
  assert.equal(ROP6_MAINMENU_TEXT_COLORS.rate, 0xff808082);
  assert.equal(ROP6_MAINMENU_TEXT_COLORS.contMain, 0xff747475);
  assert.equal(ROP6_MAINMENU_TEXT_COLORS.contShadow, 0xff232327);
});

test('rop6 mainmenu: refusals are named and never throw', async () => {
  assert.equal(ROP6_MAINMENU_REFUSALS.length, 5); // [p6-EB §S7] invite/coupon wired (form 37); [p6-CI round 10] shop/postbox/pointbuy shipped; theater wired via arm 7
  for (const r of ROP6_MAINMENU_REFUSALS) assert.ok(r.name.startsWith('mainmenu-') && r.cite.length > 10);
  assert.ok(mountRoP6MainMenuHub(new Uint8Array(8), INFO).refusal.startsWith('rop6-mainmenu-bad-blob'));
  assert.ok(mountRoP6MainMenuHub(FORM, INFO.slice(0, 64)).refusal.startsWith('rop6-mainmenu-cell-absent'));
  assert.ok(mountRoP6MainMenuHub(FORM, null).refusal.startsWith('rop6-mainmenu-bad-names'));
  const hub = mountRoP6MainMenuHub(FORM, INFO, { tables: T, save: { epi: 0 } });
  assert.deepEqual(hub.intentsFor('nope'), []);
  assert.deepEqual(hub.intentsFor('event'), [], 'hidden button: no intent even by key');
  const noTables = mountRoP6MainMenuHub(FORM, INFO, {});
  assert.equal(noTables.artSets().refusal, 'rop6-mainmenu-no-tables (artSets needs xlsx)');
  assert.equal(noTables.continueText(), null);
  assert.deepEqual(planRoP6MainMenu({ refusal: 'x' }).refusal, 'x');
  assert.deepEqual(paintRoP6MainMenu(makeCtx(), { refusal: 'x' }).refusal, 'x');
  assert.deepEqual(await loadRoP6MainMenuArt(-1, 0, async () => null), { refusal: 'rop6-mainmenu-art-bad-set:-1' });
  assert.deepEqual(await loadRoP6MainMenuArt(232, 1, null), { refusal: 'rop6-mainmenu-art-no-loader' });
});

test('rop6 mainmenu: paint lands real pixels for placed sets, stand-ins elsewhere', async () => {
  const hub = mountRoP6MainMenuHub(FORM, INFO, {
    tables: T,
    save: { epi: 1, stamp: 'S' },
    summaryValid: true,
    characterValid: true,
    collectionValid: true,
    charNew: 2,
    collNew: 1,
  });
  const plan = planRoP6MainMenu(hub, { charNew: 2, collNew: 1, owned: 3, total: 100 });
  assert.equal(plan.bg.set, 569, 'epi-1 BG = SET_15[1]+8');
  assert.equal(plan.buttons.length, 9);
  assert.deepEqual(plan.texts.map((t) => t.role), ['rate', 'continue', 'point']);
  assert.equal(plan.texts[0].str, '3%');
  assert.equal(plan.texts[1].str, '2부 진행중 | S');
  assert.equal(plan.texts[2].str, '0', 'point defaults to 0 without bridge cash');
  assert.deepEqual(plan.badges.map(({ key, count }) => ({ key, count })), [{ key: 'character', count: 2 }, { key: 'collection', count: 1 }]);
  assert.deepEqual(plan.badges[0].rect, { ...hub.anchoredByName.get('m_pnlUpdateCount_Character0') });
  assert.deepEqual(plan.badges[1].rect, { ...hub.anchoredByName.get('m_pnlUpdateCount_Collection0') });
  // [p6-CI round 10] T5 fields + bridge cash ride the paint counts.
  const t5 = planRoP6MainMenu(hub, { point: '12345', postNew: 0, shopEvent: 1, newEpisode: 1, inviteNew: 0, theaterOn: 0 });
  assert.equal(t5.texts.find((t) => t.role === 'point').str, '12345', 'point area = bridge cash (server+0x40)');
  assert.equal(t5.t5.shopEvent, 1);
  assert.equal(t5.t5.newEpisode, true);
  assert.equal(t5.t5.theaterOn, false);
  const manifest = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const loader = createRop6AssetLoader({ manifest, fetchBytes: async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel))) });
  const cache = new Map();
  const images = {
    get(set, frame) {
      const k = `${set}/${frame}`;
      if (!cache.has(k)) cache.set(k, null);
      return cache.get(k);
    },
  };
  const preloadSets = new Set([plan.bg.set, ...plan.buttons.map((b) => b.set), ...(plan.chrome || []).map((c) => c.set)]);
  for (const set of preloadSets) {
    for (const frame of [0, 1]) {
      const art = await loadRoP6MainMenuArt(set, frame, loader.loadImage);
      if (!art.refusal) cache.set(`${set}/${frame}`, art.img);
    }
  }
  const epi = await loadRoP6MainMenuArt(232, 0, loader.loadImage);
  assert.ok(!epi.refusal && epi.opaquePx > 1000, `episode art ships pixels (${epi.opaquePx})`);
  const resolved242 = await loadRoP6MainMenuArt(242, 0, loader.loadImage);
  assert.ok(!resolved242.refusal && resolved242.opaquePx > 0, `sprite set 242 resolves through imageSet 311 (${resolved242.opaquePx})`);
  const miss = await loadRoP6MainMenuArt(99999, 0, loader.loadImage);
  assert.ok(miss.refusal.includes('rop6-mainmenu-art-missing'), 'unknown set refuses by name');
  const ctx = makeCtx();
  const res = paintRoP6MainMenu(ctx, plan, images);
  assert.ok(!res.refusal, res.refusal);
  assert.ok(res.real > 50000, `real pixels landed (${res.real})`);
  assert.equal(res.standin, 0, 'all visible MainMenu buttons resolve real sprite art (zero stand-ins)');
  assert.equal(res.texts, 3);
  assert.equal(res.badges, 2);
  assert.ok(inkPx(ctx) > 100000, `ink landed (${inkPx(ctx)} px)`);
  assert.ok(ctx.texts.includes('3%') && ctx.texts.some((s) => s.includes('진행중')));
  // A blank buffer must fail: no art anywhere still inks the wash + stand-ins.
  const bare = makeCtx();
  const bres = paintRoP6MainMenu(bare, plan, { get: () => null });
  assert.equal(bres.bg, -1, 'epi-1 BG without art = flagged wash');
  assert.equal(bres.real, 0, 'no art anywhere = zero real pixels');
  assert.equal(bres.standin, plan.buttons.length, 'every button stands in');
  assert.ok(inkPx(bare) > 10000, 'stand-ins alone still ink');
  assert.ok(res.real > bres.real, 'real art lands strictly more real pixels than stand-ins');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop6-mission.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop6-mission", async () => {
/** P6-CD mission screen (gap G5): form 18 against real sheets + real blob.
 *
 * Real inputs: `public/assets6/containers/gameui.png` form 18 (1588 B, 28
 * registered) and `public/assets6/blobs/xlsx.png/container.bin` (SET_07/
 * SET_15/SET_16/SET_17). Pools are synthetic but follow the device's rules
 * (compact fills, s16 -1 = empty, states 0/1/2/3). No image file is opened;
 * pixels are counted numerically through a stub target.
 */

const ROOT = path.dirname(path.dirname(fileURLToPath(__TESTS_URL)));
const A6 = path.join(ROOT, 'public', 'assets6');

let form18;
let blob18;
let info0;
let tables;

function loadForm18() {
  const bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'containers', 'gameui.png')));
  const parsed = parseFttContainer(bytes, { name: 'gameui.png' });
  const kids = [];
  const walk = (l) => {
    for (const e of l) {
      if (e.file) kids.push(e);
      else if (e.children) walk(e.children);
    }
  };
  walk(parsed.entries);
  const dec = new Map();
  for (const k of kids) dec.set(k.path, decodeFttEntry(bytes, k, { name: 'gameui.png' }).data);
  const blobs = [];
  for (let i = 0; i < 56; i += 1) blobs.push(dec.get(`/1/${i}`));
  return { blobs, info: dec.get('/0'), forms: parseRoP6Forms(dec.get('/0'), blobs).forms };
}

before(() => {
  const loaded = loadForm18();
  blob18 = loaded.blobs[17];
  info0 = loaded.info;
  form18 = loaded.forms[17];
  tables = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));
});

const s16at = (setNo, row, byteOff) => {
  const key = `SET_${String(setNo).padStart(2, '0')}`;
  const s = tables.sheets[key];
  return new DataView(s.rows.buffer, s.rows.byteOffset, s.rows.byteLength).getInt16(row * s.stride + byteOff, true);
};
const P = (n) => new Array(n).fill(-1);

test('P6-CD members: 28 joins match the real blob bytes', () => {
  assert.equal(ROP6_MISSION_FORM_ID, 18);
  assert.equal(blob18.length, 1588);
  assert.equal(form18.regOrder.length, 28);
  assert.equal(ROP6_MISSION_MEMBERS.length, 28);
  const els = rop6UiFormElements(blob18, info0, form18);
  assert.equal(els.length, 28);
  const abs = rop6AbsoluteRects(form18);
  // Expected rects from the AUTHORED record fields (see the mainmenu join
  // above): runtime == authored at zoom 100 under the band store.
  const authored = new Map();
  const walkAuth18 = (c, ax, ay) => { const x = ax + c.x; const y = ay + c.y; authored.set(c.offset, { x, y, w: c.w, h: c.h }); for (const k of c.children) walkAuth18(k, x, y); };
  for (const c of form18.children) walkAuth18(c, 0, 0);
  const byOff = new Map(els.map((e) => [e.offset, e]));
  const kindsSeen = new Set();
  ROP6_MISSION_MEMBERS.forEach((m, i) => {
    const e = byOff.get(m.off);
    assert.ok(e, `member ${m.name} @${m.off} present in blob`);
    assert.equal(e.name, m.name);
    assert.equal(e.kindName, m.kind);
    assert.equal(e.id16, m.id16);
    assert.equal(e.id16, i + 1); // link words run 1..28 in member order
    const r = abs.get(m.off);
    assert.deepEqual({ x: r.x, y: r.y, w: r.w, h: r.h }, authored.get(m.off), `${m.name} rect = authored blob rect`);
    kindsSeen.add(m.kind);
    const reg = form18.regOrder.find((c) => c.offset === m.off);
    assert.ok(reg, `${m.name} registered`);
    if (m.touch) assert.equal(reg.idWord >>> 0, 0x4001);
    else assert.ok(reg.idWord === 0x1 || reg.idWord === 0x8001, `${m.name} idw`);
  });
  assert.deepEqual([...kindsSeen].sort(), ['Panel', 'Sprite', 'SpriteGroup']);
  // The hint templates are authored hidden (0x8001); the viewport is the
  // only touchable (0x4001).
  for (const m of ROP6_MISSION_MEMBERS) {
    const reg = form18.regOrder.find((c) => c.offset === m.off);
    if (m.off >= 728 && m.off <= 1160) assert.equal(reg.idWord >>> 0, 0x8001, m.name);
  }
  assert.equal(ROP6_MISSION_MEMBERS.filter((m) => m.touch).length, 1);
});

test('P6-CD binds: 6 base + 7 sub-row draws, zero OnAction', () => {
  assert.equal(ROP6_MISSION_BINDS.length, 13);
  const base = ROP6_MISSION_BINDS.filter((b) => b.row === undefined);
  assert.equal(base.length, 6);
  assert.deepEqual(base.map((b) => [b.mem, b.id]), [[0xb0, 3], [0x100, 3], [0xd4, 3], [0xd4, 1], [0x10c, 3], [0x110, 3]]);
  assert.ok(base.every((b) => b.id === 1 || b.id === 3)); // draw/keypress only
  const subs = ROP6_MISSION_BINDS.filter((b) => b.row !== undefined);
  assert.deepEqual(subs.map((b) => b.row), [0, 1, 2, 3, 4, 5, 6]);
  assert.ok(subs.every((b) => b.id === 3 && b.handler === 'OnDraw_SubMissionInfo'));
  // Sub rows are a 38px pitch starting at y 103.
  subs.forEach((b, i) => {
    const m = ROP6_MISSION_MEMBERS.find((x) => x.mem === b.mem);
    assert.deepEqual({ ...m.rect }, { x: 198, y: 103 + 38 * i, w: 862, h: 35 });
  });
});

test('P6-CD model: invalid big goal draws nothing (early return @0x17094e)', () => {
  for (const big of [-1, 278, 999]) {
    const m = createRoP6MissionModel({
      tables, epi: 0, bigGoalIdx: big, smallSlots: P(7), goalStateOf: () => 1,
      hintSlots: P(100), hintStateOf: () => 1, hintNewOf: () => 1, locationText: 'x',
    });
    assert.equal(m.empty, true);
    assert.equal(m.title, '');
    assert.deepEqual([...m.subs], []);
    assert.deepEqual([...m.hints], []);
    assert.equal(m.newCount, 0);
    assert.equal(m.chapter, '');
    assert.equal(m.location, '');
    assert.ok(m.refused.some((r) => r.startsWith('rop6-mission-big-oob-')));
  }
});

test('P6-CD model: title is "%d.%s" of ordinal+1 on real rows', () => {
  assert.equal(s16at(16, 111, 16), 0); // goal 111 opens episode 0
  assert.equal(s16at(16, 0, 16), 1);
  const m111 = createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: P(7), goalStateOf: () => 0,
    hintSlots: P(100), hintStateOf: () => 0, hintNewOf: () => 0,
  });
  assert.equal(m111.empty, false);
  assert.equal(m111.ordinal, 0);
  assert.equal(m111.title, `1.${getRoP6Text(tables, getRoP6Cell(tables, 16, 111, 0))}`);
  const m0 = createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 0, smallSlots: P(7), goalStateOf: () => 0,
    hintSlots: P(100), hintStateOf: () => 0, hintNewOf: () => 0,
  });
  assert.equal(m0.title, `2.${getRoP6Text(tables, getRoP6Cell(tables, 16, 0, 0))}`);
});

function subModel(slots, states) {
  return createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: slots,
    goalStateOf: (idx) => states.get(idx) ?? 0,
    hintSlots: P(100), hintStateOf: () => 0, hintNewOf: () => 0,
  });
}

test('P6-CD model: subs list bare titles, state 2 sets the cleared bit', () => {
  const slots = P(7);
  slots[0] = 9;
  slots[1] = 10;
  const m = subModel(slots, new Map([[9, 1], [10, 2]]));
  assert.equal(m.shownSubs, 2);
  assert.equal(m.subs.length, 2);
  assert.deepEqual(m.subs.map((s) => [s.pos, s.goalIdx, s.state, s.cleared]), [[0, 9, 1, false], [1, 10, 2, true]]);
  assert.equal(m.clearedMask, 0b10);
  assert.equal(m.subs[0].text, getRoP6Text(tables, getRoP6Cell(tables, 16, 9, 0)));
  assert.ok(!/^\d+\./.test(m.subs[0].text), 'sub titles carry no ordinal prefix');
  // Seven valid slots fill all seven rows.
  const full = [6, 7, 8, 9, 10, 11, 12];
  const m7 = subModel(full, new Map(full.map((g) => [g, 1])));
  assert.equal(m7.shownSubs, 7);
  assert.equal(m7.clearedMask, 0);
});

test('P6-CD model: sub skips (state 0, OOB row) + positional slots', () => {
  const slots = P(7);
  slots[0] = 9;
  slots[1] = 10;
  slots[2] = 999;
  const m = subModel(slots, new Map([[9, 0], [10, 1]]));
  assert.equal(m.shownSubs, 1); // state-0 row 9 skipped, OOB 999 skipped
  assert.equal(m.subs[0].goalIdx, 10);
  assert.equal(m.subs[0].pos, 0); // accepted index compacts (r7, not r6)
  // The device reads slots 0..cnt-1 positionally: a hole at 0 hides slot 1.
  const hole = P(7);
  hole[1] = 9;
  const mh = subModel(hole, new Map([[9, 1]]));
  assert.equal(mh.shownSubs, 0);
});

function hintModel(slots, states, news) {
  return createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: P(7), goalStateOf: () => 0,
    hintSlots: slots,
    hintStateOf: (i) => states.get(i) ?? 0,
    hintNewOf: (i) => news.get(i) ?? 0,
  });
}

test('P6-CD model: hints lock/show/clear with real sheet text', () => {
  const slots = P(100);
  slots[0] = 0;
  slots[1] = 1;
  slots[2] = 2;
  const m = hintModel(slots, new Map([[0, 1], [1, 2], [2, 3]]), new Map([[0, 1], [1, 0], [2, 1]]));
  assert.equal(m.hints.length, 3);
  assert.deepEqual(m.hints.map((h) => [h.order, h.xlsIdx, h.state, h.rowByte5, h.locked, h.isNew, h.clearMark]), [
    [0, 0, 1, 0, true, 1, false],
    [1, 1, 2, 1, false, 0, false],
    [2, 2, 3, 2, false, 1, true],
  ]);
  assert.deepEqual(m.hints.map((h) => h.number), ['01', '02', '03']); // "%.2d"
  assert.equal(m.newCount, 2);
  // Locked row shows SET_07 row 18 (pool 205508); shown rows show SET_17 col1.
  assert.equal(m.hints[0].text, getRoP6Text(tables, getRoP6Cell(tables, 7, 18, 0)));
  assert.ok(m.hints[0].text.startsWith('--'));
  assert.equal(getRoP6Cell(tables, 7, 18, 0), 205508);
  assert.equal(m.hints[1].text, getRoP6Text(tables, getRoP6Cell(tables, 17, 1, 1)));
  assert.notEqual(m.hints[1].text, m.hints[0].text);
  assert.equal(missionHintFrame(0), 1);
  assert.equal(missionHintFrame(1), 2);
  assert.equal(missionHintFrame(2), 1);
  assert.equal(missionHintColor(1), ROP6_MISSION_TEXT.hint.shownColor);
  assert.equal(missionHintColor(0), ROP6_MISSION_TEXT.hint.color);
  assert.equal(missionSubFrame(true), 0);
  assert.equal(missionSubFrame(false), 1);
});

test('P6-CD model: hint skips (state 0, OOB row) + new-bit normalisation', () => {
  const slots = P(100);
  slots[0] = 0;
  slots[1] = 1;
  slots[2] = 999;
  const m = hintModel(slots, new Map([[0, 0], [1, 2]]), new Map([[1, -1]]));
  assert.equal(m.hints.length, 1); // state-0 row 0 skipped, OOB 999 skipped
  assert.equal(m.hints[0].xlsIdx, 1);
  assert.equal(m.hints[0].isNew, 0); // -1 coerces to 0 (rsbs/adc @0x170a3c)
  assert.equal(m.newCount, 0);
});

test('P6-CD model: out-of-range hint states fall back to LOCKED (D1)', () => {
  const slots = P(100);
  slots[0] = 0;
  slots[1] = 1;
  const m = hintModel(slots, new Map([[0, -1], [1, 9]]), new Map());
  assert.equal(m.hints.length, 2);
  // byte5 keeps its init 0 (strb @0x1709de) -> the LOCKED leg @0x170c16.
  assert.deepEqual(m.hints.map((h) => [h.rowByte5, h.locked, h.clearMark]), [[0, true, false], [0, true, false]]);
  assert.equal(m.hints[0].text, getRoP6Text(tables, getRoP6Cell(tables, 7, 18, 0)));
  assert.equal(m.hints[1].text, m.hints[0].text);
});

test('P6-CD model: chapter from SET_15 col3, location is a host input', () => {
  const m = createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: P(7), goalStateOf: () => 0,
    hintSlots: P(100), hintStateOf: () => 0, hintNewOf: () => 0, locationText: 'L0',
  });
  const dv = new DataView(
    tables.sheets.SET_16.rows.buffer,
    tables.sheets.SET_16.rows.byteOffset,
    tables.sheets.SET_16.rows.byteLength,
  );
  const epi2 = dv.getInt32(111 * 20 + 12, true);
  assert.ok(epi2 >= 0 && epi2 < 24);
  assert.equal(m.chapter, getRoP6Text(tables, getRoP6Cell(tables, 15, epi2, 3)));
  assert.ok(m.chapter.length > 0);
  assert.equal(m.location, 'L0');
  const m2 = createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: P(7), goalStateOf: () => 0,
    hintSlots: P(100), hintStateOf: () => 0, hintNewOf: () => 0,
  });
  assert.equal(m2.location, '');
});

test('P6-CD scroll: GetDrawItemIndex shape on viewport 323 / rowH 117', () => {
  assert.equal(ROP6_MISSION_HINT_LIST.viewportH, 323);
  assert.equal(ROP6_MISSION_HINT_LIST.rowH, 117);
  assert.deepEqual(rop6MissionHintScroll(0, 0), { first: 0, last: -1, y0: 0, max: 0, count: 0, scroll: 0 });
  const two = rop6MissionHintScroll(2, 50);
  assert.equal(two.max, 0); // 2*117 < 323: no travel
  assert.deepEqual([two.first, two.last, two.y0], [0, 1, 0]);
  const ten = rop6MissionHintScroll(10, 0);
  assert.equal(ten.max, 10 * 117 - 323);
  assert.deepEqual([ten.first, ten.last, ten.y0], [0, 2, 0]); // 323/117 = 2.76
  const exact = rop6MissionHintScroll(10, 27);
  assert.deepEqual([exact.first, exact.last], [0, 2]); // span 351 = 3*117 -> -1
  const sc = rop6MissionHintScroll(10, 200);
  assert.deepEqual([sc.first, sc.last, sc.y0], [1, 4, 1 * 117 - 200]);
  const clamped = rop6MissionHintScroll(10, 99999);
  assert.equal(clamped.scroll, clamped.max);
  assert.equal(clamped.last, 9); // count-1 clamp
  const rr = rop6MissionHintRowRect(2, ten);
  assert.deepEqual(rr, { x: 126, y: 384 + 2 * 117, w: 1154, h: 117 });
});

test('P6-CD taps: viewport scrolls, everything else is display-only', () => {
  const slots = P(100);
  for (let i = 0; i < 8; i += 1) slots[i] = i;
  const states = new Map();
  const news = new Map();
  for (let i = 0; i < 8; i += 1) {
    states.set(i, 2);
    news.set(i, 1);
  }
  const model = hintModel(slots, states, news);
  const screen = mountRoP6MissionScreen(model);
  assert.equal(screen.formId, 18);
  assert.equal(screen.badge, 8);
  // A tap without drag is a no-op, wherever it lands.
  assert.equal(screen.tap(500, 500).intent, 'mission-hint-tap');
  assert.deepEqual(screen.tap(500, 500).released, []);
  assert.equal(screen.tap(500, 40).intent, 'none'); // title area
  assert.equal(screen.tap(500, 120).intent, 'none'); // sub row 0
  assert.equal(screen.tap(300, 30).intent, 'none'); // chapter/location band
  // Drag scrolls and releases scrolled-out new-marks by xls row.
  const d = screen.drag(200);
  assert.equal(d.intent, 'mission-hint-scroll');
  assert.equal(d.scroll, 200);
  assert.deepEqual(d.released, [0]); // oldFirst 0 .. newFirst-1 0
  assert.equal(screen.badge, 7); // live: 8 - 1 (@0x17006a-@0x170078)
  const d2 = screen.drag(-200);
  assert.equal(d2.scroll, 0);
  assert.deepEqual(d2.released, [3, 4]); // newLast+1 .. oldLast
  assert.equal(screen.badge, 5); // 7 - 2
  assert.deepEqual(missionReleaseOnScroll(model.hints, screen.scroll, screen.scroll), []);
  // Hiding releases the drawable window minus already-released rows.
  assert.deepEqual(screen.hide(), { intent: 'mission-hide', released: [1, 2] });
  assert.equal(screen.badge, 3); // 5 - 2; row 0 never re-releases
  // Show sets: first shownSubs sub panels visible.
  const sm = subModel([9, 10, -1, -1, -1, -1, -1], new Map([[9, 1], [10, 1]]));
  const ss = mountRoP6MissionScreen(sm);
  assert.equal(ss.shownSubs, 2);
  assert.equal(ss.subShown(0), true);
  assert.equal(ss.subShown(1), true);
  assert.equal(ss.subShown(2), false);
});

test('P6-CD adapter: missing loop getters refuse by name', () => {
  const small = P(7);
  const hints = P(100);
  const full = bindRoP6MissionInputs({
    tables, epi: 3, bigGoalIdxOf: () => 111, smallSlots: small, goalStateOf: () => 1,
    hintSlots: hints, hintStateOf: () => 1, hintNewOf: () => 0, locationText: 'L',
  });
  assert.deepEqual(full.refused, []);
  assert.equal(full.bigGoalIdx, 111);
  const bare = bindRoP6MissionInputs({});
  for (const tag of ['loop:tables', 'loop:epiNum', 'loop:bigGoalIdxOf', 'loop:smallSlots', 'loop:hintSlots', 'host:locationText']) {
    assert.ok(bare.refused.includes(tag), tag);
  }
  assert.ok(bare.refused.includes('loop:getGoalState'));
  assert.ok(bare.refused.includes('loop:getHintStateByGetIdx'));
  assert.ok(bare.refused.includes('loop:getHintNewByGetIdx'));
});

test('P6-CD indent: real set-138 frames measure the +0x144 rule', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
  const loader = createRop6AssetLoader({ manifest, fetchBytes: async (rel) => fs.readFileSync(path.join(A6, rel)) });
  const f0 = await loader.loadImage(138, 0);
  const f1 = await loader.loadImage(138, 1);
  assert.deepEqual([f0.w, f0.h, f1.w, f1.h], [27, 27, 27, 27]);
  const indent = Math.max(f0.w, f1.w) + 8; // max(W0,W1)+8 @0x16f7ba-@0x16f7f4, >0 guard @0x16f7ee
  assert.equal(indent, 35);
  const h0 = await loader.loadImage(94, 1);
  const h1 = await loader.loadImage(94, 2);
  assert.deepEqual([h0.w, h0.h, h1.w, h1.h], [66, 55, 66, 55]);
});

function populatedScreen() {
  const small = P(7);
  small[0] = 9;
  small[1] = 10;
  const hslots = P(100);
  hslots[0] = 0;
  hslots[1] = 1;
  hslots[2] = 2;
  const model = createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: small,
    goalStateOf: (idx) => (idx === 9 ? 1 : idx === 10 ? 2 : 0),
    hintSlots: hslots,
    hintStateOf: (i) => [1, 2, 3][i] ?? 0,
    hintNewOf: (i) => (i === 0 || i === 2 ? 1 : 0),
    locationText: 'LOC',
  });
  return mountRoP6MissionScreen(model);
}

test('P6-CD plan: texts, bullets and marks with byte-cited layout', () => {
  const screen = populatedScreen();
  const { ops, refused } = planRoP6MissionPaint(screen, { indent: 35 });
  assert.deepEqual(refused, []);
  const texts = ops.filter((o) => o.t === 'text');
  const byArea = new Map(texts.map((o) => [o.area, o]));
  // Title: x = panel.x, y = panel.y + H/2, pale cyan, mode 0x10.
  const title = byArea.get('title');
  assert.equal(title.str, screen.model.title);
  assert.deepEqual([title.x, title.y, title.w, title.mode, title.color], [178, 20 + 32, 882, 0x10, ROP6_MISSION_TEXT.title.color]);
  // Sub rows: bare titles at row.x + indent, y = H/2 + 3, mauve.
  const sub0 = byArea.get('sub0');
  assert.equal(sub0.str, screen.model.subs[0].text);
  assert.deepEqual([sub0.x, sub0.y, sub0.color], [198 + 35, 103 + 17 + 3, ROP6_MISSION_TEXT.sub.color]);
  // Bullets request the proven sets/frames; anchors are byte-proven (round 10).
  const blits = ops.filter((o) => o.t === 'blit');
  const subBullets = blits.filter((o) => o.set === 138);
  assert.deepEqual(subBullets.map((o) => o.frame), [1, 0]); // active, cleared
  assert.ok(subBullets.every((o) => o.rectProof === 'byte'));
  assert.ok(subBullets.every((o) => o.anchor === 'left-center'));
  const hintBullets = blits.filter((o) => o.set === 94);
  assert.deepEqual(hintBullets.map((o) => o.frame), [1, 2, 1]); // byte5 0/1/2
  assert.deepEqual([hintBullets[0].x, hintBullets[0].y], [126 + 140, 384 + 25]); // IndexBG rel, anchored row origin
  assert.ok(hintBullets.every((o) => o.rectProof === 'byte' && o.anchor === 'top-left'));
  // Hint numbers are centered "%.2d" in dark ink; texts carry state colors.
  assert.equal(byArea.get('hint0-num').str, '01');
  assert.equal(byArea.get('hint1-num').color, ROP6_MISSION_TEXT.hintNum.color);
  assert.equal(byArea.get('hint1-text').color, ROP6_MISSION_TEXT.hint.shownColor);
  assert.equal(byArea.get('hint0-text').color, ROP6_MISSION_TEXT.hint.color);
  assert.equal(byArea.get('hint2-text').color, ROP6_MISSION_TEXT.hint.color);
  // New-mark XOR clear-mark: hint0 new, hint1 neither, hint2 new (wins).
  const areas = new Set(ops.map((o) => o.area));
  assert.ok(areas.has('hint0-new') && !areas.has('hint0-clear'));
  assert.ok(!areas.has('hint1-new') && !areas.has('hint1-clear'));
  assert.ok(areas.has('hint2-new') && !areas.has('hint2-clear'));
  // Chapter + location both draw (independent legs).
  assert.equal(byArea.get('chapter').str, screen.model.chapter);
  assert.equal(byArea.get('location').x, 636 + 628); // anchored bottom-bar right edge (P6-UI-20)
  // Hint part offsets are template-abs minus box-abs.
  assert.deepEqual({ ...ROP6_MISSION_HINT_PARTS.text }, { dx: 243, dy: 18, w: 741, h: 70 });
  // Empty model: backgrounds only, zero texts.
  const empty = mountRoP6MissionScreen(createRoP6MissionModel({ tables, epi: 0, bigGoalIdx: -1 }));
  const pe = planRoP6MissionPaint(empty, { indent: 35 });
  assert.ok(pe.ops.length > 0 && pe.ops.every((o) => o.t === 'blob'));
  // Missing indent refuses the sub texts, keeps the bullets.
  const pi = planRoP6MissionPaint(screen, {});
  assert.ok(pi.refused.includes('rop6-mission-indent-missing'));
  assert.ok(pi.ops.some((o) => o.area === 'sub0-bullet'));
  assert.ok(!pi.ops.some((o) => o.area === 'sub0'));
});

function makeTarget(w, h) {
  const data = new Uint8Array(w * h * 4);
  const calls = [];
  const put = (x, y, ww, hh, argb) => {
    const a = (argb >>> 24) & 255;
    const r = (argb >>> 16) & 255;
    const g = (argb >>> 8) & 255;
    const b = argb & 255;
    for (let yy = y; yy < y + hh; yy += 1) {
      for (let xx = x; xx < x + ww; xx += 1) {
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const q = (yy * w + xx) * 4;
        data[q] = r;
        data[q + 1] = g;
        data[q + 2] = b;
        data[q + 3] = a;
      }
    }
  };
  return {
    calls,
    data,
    fillRect: (x, y, ww, hh, argb) => {
      calls.push(['fillRect', x, y, ww, hh, argb]);
      put(x, y, ww, hh, argb);
    },
    blit: (set, frame, x, y, info) => {
      calls.push(['blit', set, frame, x, y]);
      put(x, y, info.w, info.h, 0xff808080);
    },
    blitBlob: (off, x, y, info) => {
      calls.push(['blitBlob', off, x, y]);
      put(x, y, Math.min(info.w, 64), Math.min(info.h, 16), 0xff404040);
    },
    text: (str, x, y, info) => {
      calls.push(['text', str, x, y, info.color, info.mode]);
      put(x, y, Math.min(info.w, 64), 12, info.color);
    },
    ink: () => {
      let n = 0;
      for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) n += 1;
      return n;
    },
    px: (x, y) => Array.from(data.subarray((y * w + x) * 4, (y * w + x) * 4 + 4)),
  };
}

test('P6-CD paint: populated plan inks every layer; gaps refuse, never throw', () => {
  const screen = populatedScreen();
  const plan = planRoP6MissionPaint(screen, { indent: 35 });
  const art = {
    image: (set, frame) => {
      if (set === 138 && (frame === 0 || frame === 1)) return { w: 20 + frame, h: 22 };
      if (set === 94 && (frame === 1 || frame === 2)) return { w: 30, h: 30 };
      return null;
    },
    blob: (off) => ({ w: 8, h: 8 }),
  };
  const t = makeTarget(1280, 768);
  const r = paintRoP6MissionPlan(plan, t, art);
  assert.deepEqual(r.refused, []);
  assert.ok(r.painted.text > 0 && r.painted.blit > 0 && r.painted.blob > 0);
  assert.ok(t.ink() > 2000, `ink landed (${t.ink()} px)`);
  // The title ink sits where the title op says, in title color.
  const titleCall = t.calls.find((c) => c[0] === 'text' && c[1] === screen.model.title);
  assert.ok(titleCall);
  assert.deepEqual([titleCall[2], titleCall[3], titleCall[4]], [178, 52, ROP6_MISSION_TEXT.title.color]);
  assert.deepEqual(t.px(178, 52), [0xc9, 0xe5, 0xe5, 0xff]);
  // A blank buffer fails: the empty plan paints zero texts.
  const empty = mountRoP6MissionScreen(createRoP6MissionModel({ tables, epi: 0, bigGoalIdx: -1 }));
  const t2 = makeTarget(1280, 768);
  const r2 = paintRoP6MissionPlan(planRoP6MissionPaint(empty, { indent: 35 }), t2, art);
  assert.equal(r2.painted.text, 0);
  assert.ok(t2.ink() < t.ink());
  // Missing art refuses the op by name and skips it.
  const t3 = makeTarget(1280, 768);
  const r3 = paintRoP6MissionPlan(plan, t3, { image: () => null, blob: () => null });
  assert.ok(r3.refused.includes('rop6-mission-art-missing-138:1'));
  assert.ok(r3.refused.includes('rop6-mission-art-missing-94:2'));
  assert.ok(r3.refused.some((x) => x.startsWith('rop6-mission-blob-missing-')));
  assert.ok(r3.painted.text > 0, 'texts survive missing art');
  assert.ok(t3.ink() > 0);
});

test('P6-CD refusals: garbage inputs never throw', () => {
  const m = createRoP6MissionModel(null);
  assert.equal(m.empty, true);
  assert.ok(m.refused.length > 0);
  const m2 = createRoP6MissionModel({
    tables, epi: 0, bigGoalIdx: 111, smallSlots: [9], goalStateOf: () => { throw new Error('x'); },
    hintSlots: [0], hintStateOf: () => 1, hintNewOf: () => { throw new Error('y'); },
  });
  assert.equal(m2.empty, false);
  assert.ok(m2.refused.some((r) => r.includes('goalState-threw')));
  assert.ok(m2.refused.some((r) => r.includes('hintNew-threw')));
  assert.ok(m2.refused.some((r) => r.includes('pool-short')));
  const r = paintRoP6MissionPlan({ ops: [{ t: 'bogus' }, null], refused: [] }, makeTarget(8, 8), {});
  assert.equal(r.painted.skipped, 2);
  assert.deepEqual(rop6MissionHintScroll(-5, -9), { first: 0, last: -1, y0: 0, max: 0, count: 0, scroll: 0 });
});

// ---------- P6-CE round 10 ----------
test('P6-CE round 10: align bytes decode (retires rop6-mission-drawstring-align)', () => {
  // GetXByAlign @0x192e3c / GetYByAlign @0x192e54 (+ DrawImg's inline twins
  // @0x1a024a-5c): bit1 = h-center, bit2 = h-right, bit4 = v-middle,
  // bit5 = v-bottom; bits 0/3/6/7 never tested.
  assert.deepEqual(rop6MissionAlignDecode(0x10), { h: 'left', v: 'middle' });
  assert.deepEqual(rop6MissionAlignDecode(0x11), { h: 'left', v: 'middle' }); // bit0 ignored
  assert.deepEqual(rop6MissionAlignDecode(0x12), { h: 'center', v: 'middle' }); // DrawStringCenter @0x193100
  assert.deepEqual(rop6MissionAlignDecode(0x14), { h: 'right', v: 'middle' });
  assert.deepEqual(rop6MissionAlignDecode(9), { h: 'left', v: 'top' }); // DrawImg [sp+4]: hint IndexBG, mov @0x1702d2 / str @0x1702da
  assert.deepEqual(rop6MissionAlignDecode(0x11), rop6MissionAlignDecode(0x10)); // DrawImg [sp+4]: sub bullet, mov @0x17052e / str @0x170536
  // Every shipped mission text area decodes; all are vertically middle.
  for (const st of Object.values(ROP6_MISSION_TEXT)) {
    const a = rop6MissionAlignDecode(st.align);
    assert.equal(a.v, 'middle');
    assert.ok(['left', 'center', 'right'].includes(a.h));
  }
  assert.equal(rop6MissionAlignDecode(ROP6_MISSION_TEXT.location.align).h, 'right'); // x = panel.x + W
});

test('P6-CE round 10: location resolves from shipped field bytes (retires rop6-mission-location-source)', () => {
  const slm = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '0.bin')));
  const f1 = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '1_1.bin')));
  const f0 = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'slm.png', '1_0.bin')));
  // field+0x64 = pool + s32(rec+0x2c) @0x1ab182-96 = the map DESC string.
  assert.equal(rop6MissionLocationForField(f1, slm), '서울역 광장');
  assert.equal(rop6MissionLocationForField(f0, slm), ''); // both offs -1 @0x1ab182 blt
  // Device-empty legs (cbz/ldrb @0x170ad8-86): malformed input draws nothing.
  assert.equal(rop6MissionLocationForField(new Uint8Array(16), slm), '');
  assert.equal(rop6MissionLocationForField(f1, new Uint8Array(4)), '');
  assert.equal(rop6MissionLocationForField(null, slm), '');
  assert.equal(rop6MissionLocationForField(f1, null), '');
  const bad = new Uint8Array(f1);
  new DataView(bad.buffer).setInt32(44, -1, true);
  assert.equal(rop6MissionLocationForField(bad, slm), '');
  const oob = new Uint8Array(f1);
  new DataView(oob.buffer).setInt32(44, 0x7fffffff, true);
  assert.equal(rop6MissionLocationForField(oob, slm), '');
});

test('P6-CE round 10: plan carries decoded aligns; anchors are byte-proven', () => {
  const screen = populatedScreen();
  const { ops } = planRoP6MissionPaint(screen, { indent: 35 });
  const texts = ops.filter((o) => o.t === 'text');
  assert.ok(texts.length > 0 && texts.every((o) => o.align && o.align.v === 'middle'));
  assert.deepEqual(texts.find((o) => o.area === 'location').align, { h: 'right', v: 'middle' });
  assert.deepEqual(texts.find((o) => o.area === 'hint0-num').align, { h: 'center', v: 'middle' });
  assert.deepEqual(texts.find((o) => o.area === 'title').align, { h: 'left', v: 'middle' });
  // Sub bullet: X = 0 const @0x170512, Y = H/2 @0x17051e, align left-middle.
  const sub = ops.find((o) => o.area === 'sub0-bullet');
  assert.deepEqual([sub.x, sub.y, sub.h, sub.anchor, sub.rectProof], [198, 103, 35, 'left-center', 'byte']);
  // Hint IndexBG: X/Y = [menu+0x168]/[menu+0x16c] = IndexBG minus HintBox =
  // (140, 25) rel @0x16f86e/@0x16f880, align left-top; on the anchored row
  // origin (126, 384) the bullet sits at (266, 409).
  const hint = ops.find((o) => o.area === 'hint0-bullet');
  assert.deepEqual([hint.x, hint.y, hint.anchor, hint.rectProof], [266, 409, 'top-left', 'byte']);
  // The IndexNumber rel (151,35,44,35) centers EXACTLY on the IndexBG rel
  // (140,25 +66x55): both rects proven by the shipped art, not just the code.
  const P = ROP6_MISSION_HINT_PARTS;
  assert.equal(P.indexBg.dx + (P.indexBg.w >> 1), P.indexNum.dx + (P.indexNum.w >> 1)); // 173 == 173
  assert.equal(P.indexBg.dy + (P.indexBg.h >> 1), P.indexNum.dy + (P.indexNum.h >> 1)); // 52 == 52
});

test('P6-CE round 10: executor left-center matches the device adjust legs', () => {
  // Device: top = Y - imgH/2 with Y = H/2 (middle leg @0x1a02b4); row H = 35,
  // set-138 art 27x27 -> top = rowTop + 17 - 13 = rowTop + 4.
  const screen = populatedScreen();
  const plan = planRoP6MissionPaint(screen, { indent: 35 });
  const art = { image: (set) => (set === 138 ? { w: 27, h: 27 } : null), blob: () => ({ w: 8, h: 8 }) };
  const t = makeTarget(1280, 768);
  paintRoP6MissionPlan(plan, t, art);
  const subBlit = t.calls.find((c) => c[0] === 'blit' && c[1] === 138);
  assert.deepEqual([subBlit[3], subBlit[4]], [198, 103 + 4]); // x = row-left, y = centered top
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- Pack-6 Structural Visual Invariants (Forms 33/31/25/28/17/1) ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe('rop6-visual-invariants', async () => {
      const A6 = path.join(path.dirname(fileURLToPath(__TESTS_URL)), '..', 'public', 'assets6');
      const INFO = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '0.bin')));
      const TABLES = parseRoP6Tables(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'xlsx.png', 'container.bin'))));
      const MANIFEST = JSON.parse(fs.readFileSync(path.join(A6, 'manifest.json'), 'utf8'));
      const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(A6, rel)));
      const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(A6, rel), 'utf8'));
      const inDesign = (r) => r && r.x >= 0 && r.y >= 0 && r.x + r.w <= 1285 && r.y + r.h <= 775;

      test('Forms 31, 25, 28, 17 interactive bounds lie inside 1280x768 design space', () => {
        const sr = mountRoP6ScreenRate(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_30.bin'))), INFO);
        assert.ok(!sr.refusal);
        for (const el of sr.elements) assert.ok(inDesign(el.rect), `Form 31 ${el.name} out of bounds: ${JSON.stringify(el.rect)}`);

        const hub = mountRoP6MainMenuHub(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_24.bin'))), INFO, { tables: TABLES });
        assert.ok(!hub.refusal);
        const hubPlan = planRoP6MainMenu(hub);
        for (const b of hubPlan.buttons) {
          assert.ok(inDesign(b.rect), `Form 25 ${b.key} button out of bounds: ${JSON.stringify(b.rect)}`);
        }

        for (const kind of ['new', 'continue']) {
          assert.ok(inDesign(ROP6_EPISODE_ENTRY_RECTS[kind].rect), `Form 28 ${kind} entry out of bounds`);
        }
        assert.ok(inDesign(ROP6_EP_CLOSE.rect), 'Form 28 close out of bounds');
        assert.ok(inDesign(ROP6_EP_LIST_AREA), 'Form 28 list area out of bounds');
        for (const t of ROP6_EP_OVERVIEW_TWINS) assert.ok(inDesign(t.rect), `Form 28 overview ${t.key} out of bounds`);
        for (const t of ROP6_EP_TABS) assert.ok(inDesign(t.rect), `Form 28 tab ${t.page} out of bounds`);
        for (const k of ['left', 'right']) assert.ok(inDesign(ROP6_EP_ARROWS[k].rect), `Form 28 arrow ${k} out of bounds`);

        const f17Bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_16.bin')));
        const f17Adj = rop6AdjustFormTree(parseRoP6Form(f17Bytes), f17Bytes);
        for (const key of ['saveSprite', 'loadSprite', 'saveTwin', 'loadTwin']) {
          const m = ROP6_SAVELOAD_MEMBERS.find((x) => x.key === key);
          const a = f17Adj.get(m.offset);
          assert.deepEqual({ x: a.x, y: a.y, w: a.w, h: a.h }, m.abs, `Form 17 ${key} anchored`);
          assert.ok(m.abs.x >= 0 && m.abs.x + m.abs.w <= 1284 && m.abs.y >= 0, `Form 17 ${key} on-screen`);
        }
      });

      test('Title (Form 33) emits 463/0 bright backdrop first before the 9 SpriteGroups', async () => {
        const hosts = await createRoP6TitleHosts({
          fetchBytes, fetchJson, tables: TABLES, manifest: MANIFEST, surface: { width: 1280, height: 768 },
          createDrawable: async ({ key, w, h, rgba }) => ({ key, w, h, rgba }),
        });
        hosts.formHost.enterForm();
        // Tick 0 (appear lane): backdrop + 7 active groups — @812 account
        // driver-hidden, @496 touch delayed until the logo shine leaves
        // cut 0 at tick 122, when the touch call joins as the 9th call.
        const dl = hosts.formHost.drawList(0);
        assert.equal(dl.calls.length, 8);
        assert.equal(dl.calls[0].kind, 'panel-bg');
        assert.equal(dl.calls[0].parts[0].image, '463/0');
        assert.equal(hosts.formHost.drawList(122).calls.length, 9);
        assert.equal(hosts.formHost.drawList(122).calls[0].parts[0].image, '463/0');
      });

      test('ScreenRate (Form 31) frame paints BG + 6 active sprites + 3 Hangul texts', () => {
        const sr = mountRoP6ScreenRate(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_30.bin'))), INFO);
        const sc = createRoP6ScreenRate({ fullview: 1 });
        for (let i = 0; i < 10; i += 1) sc.tick();
        const cells = Object.fromEntries([...sr.byName].map(([k, v]) => [k, v.rect]));
        const strings = { title: '화면 비율 설정', notice0: '5:3 원본', notice1: '전체 화면' };
        const ops = screenRateOps(sc, cells, strings);
        assert.equal(ops.filter((o) => o.t === 'img').length, 1);
        assert.equal(ops.filter((o) => o.t === 'sprite').length, 4);
        assert.equal(ops.filter((o) => o.t === 'sprite-state').length, 4);
        assert.equal(ops.filter((o) => o.t === 'text').length, 3);
        const drawn = { img: 0, sprites: 0, texts: 0 };
        const ctxStub = { save() {}, restore() {}, setTransform() {}, fillRect() {}, fillStyle: '', globalAlpha: 1 };
        const res = rop6PaintScreenRateFrame({
          ctx2d: ctxStub,
          canvas: { width: 1280, height: 768 },
          st: { route: { mount: sr, screen: sc }, cells, strings, art: { w: 1280, h: 768, rgba: new Uint8ClampedArray(4) } },
          drawImage: () => { drawn.img += 1; },
          blitSteady: () => { drawn.sprites += 1; return 'ready'; },
          drawText: () => { drawn.texts += 1; },
          tick: 0,
        });
        assert.equal(drawn.img, 1);
        assert.equal(drawn.sprites, 6);
        assert.equal(drawn.texts, 3);
        assert.ok(res.imgPx > 100000);
      });

      test('Field HUD (Form 1) resolves non-zero real sprite ink for visible HUD controls', async () => {
        const f1Bytes = new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'gameui.png', '1_0.bin')));
        const hudMount = mountRoP6Hud(parseRoP6Form(f1Bytes), f1Bytes, INFO);
        const st = showRoP6Hud({ mount: hudMount, gotCount: 1, talkScript: 100, backFlag: 1 });
        const ops = hudPaintOps(st);
        const loader = createRop6AssetLoader({ manifest: MANIFEST, fetchBytes });
        const resolved = await resolveRoP6SpriteFrames({
          loadImage: loader.loadImage,
          fetchSpriteSet: (set) => fetchBytes(`blobs/sprite.png/1_${set}.bin`),
        }, ops);
        for (const panel of ['_sgMenuBut', '_sgItemBut', '_sgBackBut', '_sgTalkBut']) {
          assert.ok((resolved.inkByPanel[panel] || 0) > 500, `Form 1 HUD ${panel} resolves real ink (${resolved.inkByPanel[panel]})`);
        }
      });

      test('Episode (Form 28) selector-1 additive glow preserves NEW and ShortStory white labels across cuts', async () => {
        const loader = createRop6AssetLoader({ manifest: MANIFEST, fetchBytes });
        const sets = new Map();
        const imgCache = new Map();
        for (const [setNo, dataIdx, cutIdx, labelIdx, box] of [
          [256, 0, 10, 1, { x: 81, y: 39, w: 125, h: 41 }],
          [255, 5, 10, 2, { x: 76, y: 28, w: 143, h: 47 }],
        ]) {
          const parsed = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'sprite.png', `1_${setNo}.bin`))), setNo);
          sets.set(setNo, parsed);
          const iset = parsed.header.imageSetNo;
          const cutFrame = parsed.frames[parsed.spriteDatas[dataIdx].cuts[cutIdx].frame];
          for (const p of cutFrame.parts) {
            const k = `${iset}/${p.image}`;
            if (!imgCache.has(k)) imgCache.set(k, await loader.loadImage(iset, p.image));
          }
          const plan = planRoP6Frame({
            slots: [{ set: setNo, data: dataIdx }],
            state: 0,
            cutIdx,
            sets,
            dims: (s, i) => {
              const r = imgCache.get(`${sets.get(s).header.imageSetNo}/${i}`);
              return r ? { w: r.w, h: r.h } : { w: 0, h: 0 };
            },
            x: 0,
            y: 0,
          });
          // Part links apply canonically inside describeRoP6Frame (via
          // planRoP6Frame); never re-applied here.
          const glow = plan.frame.parts.find((p) => p.fx.blend === 'lighter');
          assert.ok(glow, `spr ${setNo} d${dataIdx} cut${cutIdx} marks selector-1 part lighter`);
          assert.equal(glow.fx.alpha, 100, `spr ${setNo} keeps fx.alpha=100 for bit4 link`);
          assert.ok(glow.fx.blendAlpha > 0 && glow.fx.blendAlpha < 100, `spr ${setNo} records blendAlpha=${glow.fx.blendAlpha}`);

          const rw = 300;
          const rh = 130;
          const buf = new Uint8ClampedArray(rw * rh * 4);
          const ctx = {
            globalAlpha: 1,
            globalCompositeOperation: 'source-over',
            save() {},
            restore() { this.globalAlpha = 1; this.globalCompositeOperation = 'source-over'; },
            drawImage(src, dx, dy) {
              const sw = src.width ?? src.w;
              const sh = src.height ?? src.h;
              const rgba = src.rgba || src.data;
              const add = this.globalCompositeOperation === 'lighter';
              for (let y = 0; y < sh; y += 1) {
                for (let x = 0; x < sw; x += 1) {
                  const tx = Math.trunc(dx) + x;
                  const ty = Math.trunc(dy) + y;
                  if (tx < 0 || ty < 0 || tx >= rw || ty >= rh) continue;
                  const si = (y * sw + x) * 4;
                  const di = (ty * rw + tx) * 4;
                  const sa = (rgba[si + 3] / 255) * this.globalAlpha;
                  if (sa <= 0) continue;
                  if (add) {
                    buf[di] = Math.min(255, Math.round(buf[di] + rgba[si] * sa));
                    buf[di + 1] = Math.min(255, Math.round(buf[di + 1] + rgba[si + 1] * sa));
                    buf[di + 2] = Math.min(255, Math.round(buf[di + 2] + rgba[si + 2] * sa));
                  } else {
                    buf[di] = Math.round(rgba[si] * sa + buf[di] * (1 - sa));
                    buf[di + 1] = Math.round(rgba[si + 1] * sa + buf[di + 1] * (1 - sa));
                    buf[di + 2] = Math.round(rgba[si + 2] * sa + buf[di + 2] * (1 - sa));
                  }
                  buf[di + 3] = 255;
                }
              }
            },
          };
          paintRoP6FramePlanned(ctx, plan, {
            image: (s, i) => {
              const r = imgCache.get(`${sets.get(s).header.imageSetNo}/${i}`);
              return r ? { width: r.w, height: r.h, rgba: r.rgba } : null;
            },
          });
          // Verify bright label ink survives (label image has opaque white glyphs inside `box`).
          const lbl = imgCache.get(`${iset}/${labelIdx}`);
          let brightPx = 0;
          for (let y = 0; y < lbl.h; y += 1) {
            for (let x = 0; x < lbl.w; x += 1) {
              const si = (y * lbl.w + x) * 4;
              if (lbl.rgba[si + 3] < 200) continue;
              const di = ((box.y + y) * rw + (box.x + x)) * 4;
              if (buf[di] >= 210 && buf[di + 1] >= 190 && buf[di + 2] >= 180) brightPx += 1;
            }
          }
          assert.ok(brightPx > 400, `spr ${setNo} d${dataIdx} cut${cutIdx} keeps crisp label ink (${brightPx} px)`);
        }
      });

      test('MainMenu (Form 25) spr 232 prefetches all cut images and falls back to ready cut 0 without standin flash', () => {
        const parsed = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'sprite.png', '1_232.bin'))), 232);
        const images = new Map();
        for (const p of parsed.frames[parsed.spriteDatas[0].cuts[0].frame].parts) {
          images.set(`${parsed.header.imageSetNo}/${p.image}`, { st: 'ready', im: { w: 10, h: 10, rgba: new Uint8ClampedArray(400) } });
        }
        const sets = new Map([[232, parsed]]);
        const requested = new Set();
        const draws = [];
        const ctxStub = {
          globalAlpha: 1,
          globalCompositeOperation: 'source-over',
          save() {},
          restore() {},
          translate() {},
          scale() {},
          drawImage(src, dx, dy, w, h) { draws.push({ dx, dy, w, h }); },
        };
        const host = {
          ctx2d: ctxStub,
          paintCtx: () => ctxStub,
          images,
          spriteSetsToParsed: () => sets,
          imageSetOfSprite: () => parsed.header.imageSetNo,
          ensureSprite: () => ({ st: 'ready', parsed }),
          ensureImage: (iset, im) => {
            const k = `${iset}/${im}`;
            requested.add(k);
            return images.get(k) || { st: 'loading' };
          },
        };
        // Tick 12 advances into cut > 0 (where image 7/8.. are still loading); cut-0 fallback avoids returning 0.
        const drawn = rop6BlitSpriteData(host, { set: 232, data: 0, x: 20, y: 228, tick: 12 });
        assert.ok(drawn >= 3, `draws cut-0 fallback instead of returning 0 (${drawn})`);
        assert.ok(requested.has('301/1') && requested.has('301/7'), 'prefetches later-cut images (301/1, 301/7)');
      });

      test('rop6BlitSpriteData falls back to the nearest preceding ready cut, not cut 0', () => {
        const parsed = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'sprite.png', '1_2.bin'))), 2);
        const images = new Map();
        // Distinct widths per image (40 + img) identify the drawn cut:
        // cut 0 paints image 3 (43), cut 3 paints image 4 (44). Image 5,
        // first needed by cut 4, stays loading.
        for (const img of [0, 2, 3, 4, 8]) {
          const size = 40 + img;
          images.set(`${parsed.header.imageSetNo}/${img}`, { st: 'ready', im: { w: size, h: size, rgba: new Uint8ClampedArray(4) } });
        }
        const sets = new Map([[2, parsed]]);
        const requested = new Set();
        const draws = [];
        const ctxStub = {
          globalAlpha: 1,
          globalCompositeOperation: 'source-over',
          save() {},
          restore() {},
          translate() {},
          scale() {},
          drawImage(src, dx, dy, w, h) { draws.push({ srcW: src?.width ?? src?.w, dx, dy, w, h }); },
        };
        const host = {
          ctx2d: ctxStub,
          paintCtx: () => ctxStub,
          images,
          spriteSetsToParsed: () => sets,
          imageSetOfSprite: () => parsed.header.imageSetNo,
          ensureSprite: () => ({ st: 'ready', parsed }),
          ensureImage: (iset, im) => {
            const k = `${iset}/${im}`;
            requested.add(k);
            return images.get(k) || { st: 'loading' };
          },
        };
        const drawn = rop6BlitSpriteData(host, { set: 2, data: 0, cutIdx: 4, x: 0, y: 0 });
        assert.ok(drawn > 0, `draws a fallback cut instead of returning 0 (${drawn})`);
        const widths = draws.map((d) => d.srcW);
        assert.ok(widths.includes(44), `cut 3 (image 4, width 44) is the fallback, got widths ${JSON.stringify(widths)}`);
        assert.equal(widths.includes(43), false, `cut 0 (image 3, width 43) is not the fallback, got widths ${JSON.stringify(widths)}`);
        assert.ok(requested.has('2/5'), 'the loading target-cut image was still ensured');
      });

      test('rop6BlitSpriteData re-ensures every cut image on later draws of the same data', () => {
        const parsed = parseRoP6SpriteSet(new Uint8Array(fs.readFileSync(path.join(A6, 'blobs', 'sprite.png', '1_2.bin'))), 2);
        const images = new Map();
        for (const img of [0, 2, 3, 4, 5, 6, 7, 8]) {
          const size = 40 + img;
          images.set(`${parsed.header.imageSetNo}/${img}`, { st: 'ready', im: { w: size, h: size, rgba: new Uint8ClampedArray(4) } });
        }
        const sets = new Map([[2, parsed]]);
        const requested = new Set();
        const ctxStub = {
          globalAlpha: 1,
          globalCompositeOperation: 'source-over',
          save() {},
          restore() {},
          translate() {},
          scale() {},
          drawImage() {},
        };
        const host = {
          ctx2d: ctxStub,
          paintCtx: () => ctxStub,
          images,
          spriteSetsToParsed: () => sets,
          imageSetOfSprite: () => parsed.header.imageSetNo,
          ensureSprite: () => ({ st: 'ready', parsed }),
          ensureImage: (iset, im) => {
            const k = `${iset}/${im}`;
            requested.add(k);
            return images.get(k) || { st: 'loading' };
          },
        };
        const spec = { set: 2, data: 0, cutIdx: 0, x: 0, y: 0 };
        assert.ok(rop6BlitSpriteData(host, spec) > 0, 'the first draw paints cut 0');
        assert.ok(requested.has('2/5') && requested.has('2/6'), 'the first draw prefetches later-cut images 5 and 6');
        // Evict later-cut images while cut 0 stays resident, then redraw
        // the same sprite data: the evicted images must be re-ensured
        // (a one-shot WeakSet would skip them for the data lifetime).
        images.delete('2/5');
        images.delete('2/6');
        requested.clear();
        assert.ok(rop6BlitSpriteData(host, spec) > 0, 'the second draw still paints cut 0');
        assert.ok(requested.has('2/5') && requested.has('2/6'), 'evicted later-cut images are re-ensured on the later draw');
      });
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
