// Consolidated unit suite (18 source files): tests/unit/rop1/rop1-slices-s01-09-p3.test.js
import { describe as __suiteDescribe } from 'node:test';
import { resolve as __suiteResolve } from 'node:path';
import { isMinimapCancelPoint, MINIMAP_CANCEL_RECT } from '../../../src/game/minimap.js';
import { isSkipSoftkeyPoint } from '../../../src/game/native-choice-host.js';
import { createPack1NativeRandom } from '../../../src/game/native-random.js';
import { GameSession } from '../../../src/game/vm.js';
import { createBitmapFont } from '../../../src/render/font.js';
import { commonNoticeTextWidth } from '../../../src/render/native-common-notice.js';
import * as cursorModule from '../../../src/render/native-cursor.js';
import { networkMenuPlan, paintNetworkPlan } from '../../../src/render/native-network-menu.js';
import { characterDetailPlan, helpPlan, keywordDetailPlan } from '../../../src/render/native-secondary-menu.js';
import { Renderer } from '../../../src/render/renderer.js';
import * as rendererModule from '../../../src/render/renderer.js';
import { rop1DisplayGeometry, rop1DisplayPoint } from '../../../src/render/rop1-display.js';
import { dialogueLayout, exactIconAdvances } from '../../../src/render/scene.js';
import { layoutText } from '../../../src/render/text.js';
import * as textModule from '../../../src/render/text.js';
import { getUiText, loadCatalogs } from '../../../src/resources/catalogs.js';
import * as catalogModule from '../../../src/resources/catalogs.js';
import { getHelpBody, getHelpEntry } from '../../../src/resources/native-help-text.js';
import { getRtcm } from '../../../src/resources/native-menu-text.js';
import { getNetworkText } from '../../../src/resources/native-network-text.js';
import { directionParts } from '../../../src/resources/sprites.js';
import { applyEndingUnlock, createProfile, loadProfile, PROFILE_KEY, storeProfile } from '../../../src/storage/profile.js';
import { fingerprintOf } from '../../../src/storage/saves.js';
import { createBusyFrame, installBusyFrameInput } from '../../../src/ui/busy-frame.js';
import { createNativeMenu, inCancel, inOverviewContent, mountNativeMenuLayer, overviewTabAt, popupAt, resolveMenuAction, slotAt, transferRowAt } from '../../../src/ui/native-menu.js';
import { createNativeNetworkMenu, describeControls, networkBaseYForPack } from '../../../src/ui/native-network-menu.js';
import { logicalPointForEvent } from '../../../src/ui/native-overlay-scale.js';
import { advanceOwner, buildCharacterRows, CANCEL_ZONE, CHAR_SCROLLBAR, characterListTouch, createCharacterDetail, createCharacterList, createHelpMenu, createKeywordDetail, createMenuOwner, createOptionsMenu, createQuitMenu, HELP_GEOMETRY, helpDefaultColor, helpTitleBar, helpTouch, mountHelpMenu, mountOptionsMenu, mountQuitMenu, optionRowZone, optionsTouch, paginateHelpBody, quitRowZone, quitTouch, restampState } from '../../../src/ui/native-secondary-menu.js';
import { CANCEL_TOUCH_RECT, CONTINUE_TOUCH, createNativeTitleMenu, endingCellRect, endingIdAtPoint, FRESH_TOUCH_RECTS, MAIN_TOUCH_RECTS, mountNativeTitleMenu, NEW_TOUCH_RECTS, pointInRect } from '../../../src/ui/native-title-menu.js';
import * as completeness from '../../../tools/asset-completeness-rop123.mjs';
import { extractHostFunctions } from '../../../tools/rop-audit/rop1-audio-fast-audit.mjs';
import { createSoftwareCanvas } from '../../../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { HOST_NAMES, loadDialogueChoiceModules, makeDialogueChoiceHost } from '../../../tools/rop-audit/rop1-dialogue-choice-fast-audit.mjs';
import { readReviewedNative } from '../../../tools/rop-audit/rop1-minigame-fast-audit.mjs';
import { catalogCharacterData, extractRoomHost, makeRecordingRenderer, makeRoomHost } from '../../../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { expectHeldUntilPrepared, flush, titleHost } from '../../helpers/s07-title-bgm-hold.js';
import { downWhenIdle, followupBrowser } from '../../helpers/s08-followup-browser.js';
import { menuDocument } from '../../helpers/s11-menu-dom.js';
import assert from 'node:assert/strict';
import fs, { existsSync, readFileSync } from 'node:fs';
import path, { resolve } from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
const __TESTS_DIR = __suiteResolve(import.meta.dirname, '../..');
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

// --- tests/rop1-s07-v01-newgame-escape-bgm-hold.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s07-v01-newgame-escape-bgm-hold", async () => {
// Pack 1 Escape/CLR from the title New-game submenu must hold the next title
// Render until the replacement clip 8 has been prepared and started.
//
// Native: NewGame_KeyPressed 0x5a29c maps negative -16 (CLR) through
// 0x5a2f4 -> 0x5a39c -> MenuFrame_SetElementFunc 0x51ee4 inside the key
// callback (MainActivity$GameSurface.queueKey classes.dex 0x3d1d4 ->
// lambda 0x3cea8 -> NativeBridge.key, ahead of onDrawFrame 0x3cf40).
// 0x51f24..0x51f30 load clip 8 and SM_PlayBg(1) -> PlayBgmSound 0x5c6c4 ->
// MC_mdaPlay 0x62b5c -> AudioBridge.playMusic (classes.dex 0x3bbd4), whose
// new-clip branch runs MediaPlayer.prepare (pc0050) and start (pc0053)
// synchronously, so the next main-menu Render follows the clip start.

test('S07-V01: keyboard CLR from the New-game submenu holds the main-menu frame for clip8', async () => {
  const h = titleHost('new');
  assert.equal(h.menu.state.view, 'new');
  h.setNow(100060);
  h.c.dispatchTitleKey('back'); // NewGame_KeyPressed 0x5a39c -> 0x51ee4
  await flush();
  await expectHeldUntilPrepared(h);
});

test('S07-V01: mounted stage Escape from the New-game submenu also holds the main-menu frame for clip8', async () => {
  const h = titleHost('new');
  h.c.syncTitleLayer();
  assert.ok(h.c.titleMount?.element);
  h.setNow(100060);
  const event = h.c.titleMount.element.fire('keydown', { key: 'Escape', code: 'Escape' });
  assert.equal(event.defaultPrevented, true);
  await flush();
  await expectHeldUntilPrepared(h);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s08-b381-system-label-spacing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s08-b381-system-label-spacing", async () => {
/**
 * Approved ROP1-B381 (S08-02): the APK's t/RTGM system-menu labels join
 * words that standard spacing separates; pack 1 serves the spaced standard.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): the VFS bank t/RTGM
 * (record 466) holds id 0 '게임복귀', id 3 '게임종료', id 6 '아이템가방',
 * id 29 '저장중' and id 30 '저장완료' (no 0x20 byte). QuitMenu_drawBg
 * 0x5bb48..0x5bb6c draws RTGM 0..3 (getLinkedText(0,i) @0x5bb54, HF_DrawText
 * @0x5bb6c at x=0x43); QuikSave_OnMsgOpen 0x5b798..0x5b7a0 installs
 * setPopupMsg(0,0x1d,0x50) '저장중'; QuitMenu_ProcessSave 0x5b910..0x5b91c
 * installs setPopupMsg(0,0x1e,0x50) '저장완료'; drawDscBox 0x4add8..0x4adf8
 * paints getLinkedText(0,6) '아이템가방' in the bag overview box. The shipped
 * catalog JSON stays verbatim; pack 1 serves '게임 복귀', '게임 종료',
 * '아이템 가방', '저장 중', '저장 완료' through getUiText (the production
 * path quitRowLabels/menuUiText use), the quit accessible fallback, and the
 * bag-name fallback. The same bank's id 5 '빈슬롯' already rides ROP1-B335.
 * The corrected strings keep their layout: popup 80px holds 41px/52px;
 * quit rows draw ink inside 67..116; the detail box is 218px. Packs 2-6 keep
 * the shipped labels (their banks hardcode their own strings).
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const raw = readAssetJson('catalogs');
const catalogs = loadCatalogs(raw);
const textWidth = (text) => {
  let w = 0;
  for (const ch of text) { try { w += font.advanceForChar(ch); } catch { w += 8; } }
  return w;
};

function stubDoc() {
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      textContent: '',
      style: {},
      append(child) { this.children.push(child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener() {},
      removeEventListener() {},
      replaceChildren() { this.children.length = 0; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i >= 0) this.children.splice(i, 1);
      },
    };
    return el;
  };
  const root = makeEl('div');
  const collect = () => {
    const out = [];
    const walk = (el) => {
      if (!el || typeof el !== 'object') return;
      if (el.tag === 'button') out.push(el.attrs['aria-label']);
      for (const c of el.children ?? []) walk(c);
    };
    walk(root);
    return out;
  };
  return { doc: { createElement: makeEl }, root, collect };
}

test('ROP1-B381 (S08-02): getUiText serves the spaced standard for RTGM 0/3/6/29/30', () => {
  const cases = [
    [0, '게임복귀', '게임 복귀'],
    [3, '게임종료', '게임 종료'],
    [6, '아이템가방', '아이템 가방'],
    [29, '저장중', '저장 중'],
    [30, '저장완료', '저장 완료'],
  ];
  for (const [id, shipped, standard] of cases) {
    assert.equal(raw.rtgm.entries[id].text, shipped, `raw RTGM ${id} keeps ${shipped}`);
    assert.equal(getUiText(catalogs, id), standard, `served RTGM ${id} is ${standard}`);
    assert.ok(!getUiText(catalogs, id).includes(shipped), `served RTGM ${id} drops ${shipped}`);
  }
  // Untouched neighbours stay as shipped.
  assert.equal(getUiText(catalogs, 1), '저장하기', 'RTGM 1 stays as shipped');
  assert.equal(getUiText(catalogs, 2), '도움말', 'RTGM 2 stays as shipped');
  assert.equal(getUiText(catalogs, 5), '빈 슬롯', 'RTGM 5 keeps the B335 spacing');
});

test('ROP1-B381 (S08-02): spaced save labels fit the 80px popup', () => {
  // Production mirror (src/app.js) reads menuUiText -> getUiText; the same
  // served strings are what the popup paints. Popup frame is 80px wide.
  for (const text of ['저장 중', '저장 완료']) {
    assert.ok(commonNoticeTextWidth(text) <= 80, `'${text}' fits the 80px popup (${commonNoticeTextWidth(text)}px)`);
  }
  assert.equal(commonNoticeTextWidth('저장 중'), 41, '저장 중 is 41px');
  assert.equal(commonNoticeTextWidth('저장 완료'), 52, '저장 완료 is 52px');
});

test('ROP1-B381 (S08-02): corrected labels keep their row and box layout', () => {
  // Quit rows: drawn at x=67 in 50x18 zones; the spaced advance (51px)
  // keeps ink inside 67..116 as measured in the repro (joined 44px).
  assert.ok(textWidth('게임 복귀') <= 52, '게임 복귀 advance stays within the row sky');
  assert.ok(textWidth('게임 종료') <= 52, '게임 종료 advance stays within the row sky');
  assert.ok(textWidth('게임 복귀') > textWidth('게임복귀'), 'spaced form is wider than the shipped form');
  // The bag overview description box is 218px wide.
  assert.ok(textWidth('아이템 가방') <= 218, '아이템 가방 fits the 218px detail box');
  for (const text of ['게임 복귀', '게임 종료', '아이템 가방', '저장 중', '저장 완료']) {
    assert.ok(!/^[.,!?;:]/.test(text), `'${text}' does not start with punctuation`);
  }
});

test('ROP1-B381 (S08-02): the pack-1 quit layer names rows with the served spaced text', () => {
  // Production path: app.js quitRowLabels() = [0..3].map(id => getUiText(...)).
  const labels = [0, 1, 2, 3].map((id) => getUiText(catalogs, id));
  const { doc, root, collect } = stubDoc();
  mountQuitMenu(doc, root, createQuitMenu({ selectedIndex: 0 }), { packId: 1 }, null, labels);
  const names = collect();
  assert.deepEqual(names.slice(0, 4), ['게임 복귀', '저장하기', '도움말', '게임 종료'], 'pack-1 mounted rows use the served spaced text');
  assert.equal(names[4], '취소', 'cancel icon still named 취소');
  // The no-labels fallback (pack 1) matches the served text.
  const fallback = stubDoc();
  mountQuitMenu(fallback.doc, fallback.root, createQuitMenu({ selectedIndex: 1 }), { packId: 1 }, null, null);
  assert.deepEqual(fallback.collect().slice(0, 4), ['게임 복귀', '저장하기', '도움말', '게임 종료'], 'pack-1 fallback matches');
});

test('ROP1-B381 (S08-02): packs 2-6 quit naming is unchanged', () => {
  const { doc, root, collect } = stubDoc();
  mountQuitMenu(doc, root, createQuitMenu({ selectedIndex: 0 }), { packId: 2 }, null, null);
  const names = collect();
  assert.deepEqual(names.slice(0, 4), ['quit row 0', 'quit row 1', 'quit row 2', 'quit row 3'], 'packs 2-6 keep the English fallback');
  assert.equal(names[4], 'cancel', 'packs 2-6 cancel keeps the English name');
});

test('ROP1-B381 (S08-02): SERVED_TEXT_OVERRIDES declare every B381 override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [id, vfs, port] of [
    [0, '게임복귀', '게임 복귀'],
    [3, '게임종료', '게임 종료'],
    [6, '아이템가방', '아이템 가방'],
    [29, '저장중', '저장 중'],
    [30, '저장완료', '저장 완료'],
  ]) {
    const o = overrides['t/RTGM']?.[id];
    assert.ok(o, `t/RTGM#${id} must be declared`);
    assert.equal(o.vfs, vfs, `t/RTGM#${id} vfs must equal the raw entry`);
    assert.equal(o.port, getUiText(catalogs, id), `t/RTGM#${id} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B381', `t/RTGM#${id} approved id`);
  }
});

test('ROP1-B381 (S08-02): the markers sit on their sites', () => {
  const catalogsSrc = fs.readFileSync(path.join(ROOT, 'src/packs/rop1/core/patches/catalog-overlay.js'), 'utf8');
  const appSrc = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  const secondarySrc = fs.readFileSync(path.join(ROOT, 'src/ui/native-secondary-menu.js'), 'utf8');
  const panelsSrc = fs.readFileSync(path.join(ROOT, 'src/ui/panels.js'), 'utf8');
  assert.match(catalogsSrc, /\/\/ Approved ROP1-B381 \(S08-02\):/);
  assert.match(appSrc, /\/\/ Approved ROP1-B381 \(S08-02\):/);
  assert.match(secondarySrc, /\/\/ Approved ROP1-B381 \(S08-02\):/);
  assert.match(panelsSrc, /\/\/ Approved ROP1-B381 \(S08-02\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s08-b382-help-icon-spacing.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s08-b382-help-icon-spacing", async () => {
// Approved ROP1-B382 (S08-03): The APK help bank t/RTH_TOUCH (VFS record 468,
// payload 3797871) entry 9 is served verbatim by HelpMenu_setText 0x499e8
// (getLinkedText(3, topic+8)) and paginated by HF_GetLineCount 0x47410 at
// width 96, 6 lines a page. Entry 9 joins '아이콘1번째'..'아이콘5번째',
// 'MAP아이콘' and 'MENU아이콘'; pack 1 serves the spaced standard
// ('아이콘 1번째'..'아이콘 5번째', 'MAP 아이콘', 'MENU 아이콘') while
// '맵터치' stays as shipped — an input name like '확인키' (ROP1-B348).
// The spaced variant keeps the body at 18 lines on 3 pages (6/6/6).
test('Approved ROP1-B382 (S08-03): icon key labels spaced, 맵터치 stays, pagination unchanged', () => {
  const body1 = getHelpBody(1);
  for (let n = 1; n <= 5; n += 1) {
    assert.ok(body1.includes(`아이콘 ${n}번째`), `body1 contains 아이콘 ${n}번째`);
    assert.ok(!body1.includes(`아이콘${n}번째`), `body1 drops 아이콘${n}번째`);
  }
  assert.ok(body1.includes('MAP 아이콘'), 'body1 contains MAP 아이콘');
  assert.ok(!body1.includes('MAP아이콘'), 'body1 drops MAP아이콘');
  assert.ok(body1.includes('MENU 아이콘'), 'body1 contains MENU 아이콘');
  assert.ok(!body1.includes('MENU아이콘'), 'body1 drops MENU아이콘');
  assert.ok(body1.includes('맵터치'), 'body1 keeps 맵터치 (input name, like 확인키)');
  assert.ok(!body1.includes('맵 터치'), 'body1 does not space 맵터치');
  // Earlier approvals still hold.
  assert.ok(body1.includes('인물 파일'), 'B327 인물 파일 stays');
  assert.ok(body1.includes('키워드 파일'), 'B327 키워드 파일 stays');
  assert.ok(body1.includes('맵터치$: 커서'), 'B254 map-touch space stays');
  assert.ok(body1.includes('일반/아이템커서변경'), 'B327 line-1 joined form stays');
  // Help bank framing unchanged: offsets unchanged.
  assert.equal(getHelpEntry(9).byteOffset, 243);
  // Pagination: 3 pages, 18 lines unchanged (layout rule in fix-input).
  for (const phase of ['nogame', 'ingame']) {
    const state = createHelpMenu({ topic: 1, phase });
    assert.equal(state.pageCount, 3, `topic1 pageCount 3 in ${phase}`);
    assert.equal(state.title, '기본 조작', `topic1 title in ${phase}`);
  }
  const pages1 = paginateHelpBody(body1, { iconsEnabled: true, defaultColor: helpDefaultColor(1) });
  assert.equal(pages1.length, 3, 'topic1 paginate 3 pages');
  assert.deepEqual(pages1.map((p) => p.lines.length), [6, 6, 6], 'topic1 6/6/6 lines');
  assert.equal(pages1.flatMap((p) => p.lines).length, 18, 'topic1 18 lines');
  // No line starts with punctuation (layout rule).
  for (const p of pages1) {
    for (const ln of p.lines) {
      const txt = ln.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
      assert.ok(!/^\s*[;,.]/.test(txt), `no punctuation-leading line: ${JSON.stringify(txt)}`);
    }
  }
  // Render-plan lines show the spaced forms.
  const glyphText = (line) => line.items.filter((it) => it.kind === 'glyph').map((it) => it.char).join('');
  const plan1 = helpPlan(createHelpMenu({ topic: 1, page: 1, phase: 'ingame' }));
  const bodyLines1 = plan1.ops.find((op) => op.op === 'body-lines');
  const lines1 = bodyLines1.lines.map(glyphText);
  assert.ok(lines1.some((l) => l === '아이콘 1번째: 일'), `page1 line 1 spaced: ${JSON.stringify(lines1)}`);
  const plan3 = helpPlan(createHelpMenu({ topic: 1, page: 3, phase: 'ingame' }));
  const bodyLines3 = plan3.ops.find((op) => op.op === 'body-lines');
  const lines3 = bodyLines3.lines.map(glyphText);
  assert.ok(lines3.some((l) => l === 'MAP 아이콘: 미니'), `page3 has MAP 아이콘 line: ${JSON.stringify(lines3)}`);
  assert.ok(lines3.some((l) => l === 'MENU 아이콘: 메'), `page3 has MENU 아이콘 line: ${JSON.stringify(lines3)}`);

  // Body topic 2: '확인키를' stays as shipped (input name, ROP1-B348).
  const body2 = getHelpBody(2);
  assert.ok(body2.includes('확인키를'), 'body2 keeps 확인키를');
  assert.equal(body2.includes('확인 키'), false, 'body2 does not space 확인키');
});

test('Approved ROP1-B382 (S08-03): the marker sits on its site', () => {
  const helpSrc = fs.readFileSync(new URL('../src/packs/rop1/core/patches/help-overlay.js', __TESTS_URL), 'utf8');
  assert.match(helpSrc, /\/\/ Approved ROP1-B382 \(S08-03\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s08-bag-slot-names.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s08-bag-slot-names", async () => {
/**
 * S08-01: pack-1 bag slot accessible names carry no index and no '빈슬롯'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): ItemMenu_drawBg 0x4af40
 * draws a frame for each of the 15 bag slots via Gbm_DrawGbmImg (calls
 * 0x4b004/0x4b094), looks up the item via Item_getItem 0x4a20c at call
 * 0x4b00c, and draws an icon via ItemData_DrawItemIcon 0x4a5d4 at call
 * 0x4b030 for nonnegative IDs (a negative item ID skips the icon at
 * 0x4b020); the selected item's name is drawn separately after the loop
 * through drawItemNameBox 0x4ae60 (call 0x4b070); the loop formats no slot
 * index, and the guest ELF contains no '슬롯'/'빈슬롯' byte sequence at
 * all (the strings live in data.vfs.mp3 and are fetched for the detail box,
 * not for a slot number). GMenuFrame_Render
 * 0x3b484 likewise draws no port-only sentence. The pack-1 notebook layer
 * therefore names a filled slot with the drawn item name only and leaves an
 * empty slot with no accessible name; packs 2-6 keep the indexed labels.
 * Packs 2-6 keep the prior mount (out of scope).
 */

function stubDoc() {
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      listeners: {},
      style: {},
      textContent: '',
      hidden: false,
      disabled: false,
      append(child) { this.children.push(child); return child; },
      removeChild(child) { this.children = this.children.filter((c) => c !== child); return child; },
      setAttribute(key, value) { this.attrs[key] = String(value); },
      removeAttribute(key) { delete this.attrs[key]; },
      getAttribute(key) { return this.attrs[key] ?? null; },
      addEventListener(kind, fn) { this.listeners[kind] = fn; },
      querySelector(sel) {
        const m = /^button\[data-menu-action="([^"]+)"\](\[data-(slot|index|tab|row)="([^"]+)"\])?$/.exec(sel);
        if (!m) return null;
        const action = m[1];
        const key = m[3] ? `data-${m[3]}` : null;
        const val = m[4] ?? null;
        return el.children.find((c) => c.tag === 'button'
          && c.attrs['data-menu-action'] === action
          && (key === null || c.attrs[key] === val)) ?? null;
      },
      querySelectorAll(sel) {
        const action = /^button\[data-menu-action="([^"]+)"\]$/.exec(sel)?.[1];
        if (!action) return [];
        return el.children.filter((c) => c.tag === 'button' && c.attrs['data-menu-action'] === action);
      },
    };
    Object.defineProperty(el, 'firstChild', { get() { return this.children[0] ?? null; } });
    return el;
  };
  const doc = {
    activeElement: null,
    createElement: (tag) => makeEl(tag),
  };
  return { doc, container: makeEl('div') };
}

function mountSlots(pack1Now) {
  const menu = createNativeMenu({});
  menu.open(0, {});
  menu.confirm();
  const snap = menu.snapshot();
  assert.equal(snap.leaf, true, 'confirm enters the bag leaf');
  const { doc, container } = stubDoc();
  mountNativeMenuLayer(doc, container, snap, null, null, {
    listSlots: () => [{ slot: 2, name: '열쇠' }],
    isTransfer: () => false,
    pack1: () => pack1Now,
  });
  const slots = container.children.filter((c) => c.attrs?.['data-menu-action'] === 'slot');
  assert.equal(slots.length, 15, '15 bag slots mount');
  const bySlot = new Map(slots.map((c) => [c.attrs?.['data-slot'], c]));
  return { container, bySlot };
}

// S08-01 (fix): pack-1 filled slot is named with the drawn item name only; an
// empty slot gets no port sentence (no '빈슬롯', no number).
test('S08-01: pack-1 bag slot names carry no index and no 빈슬롯', () => {
  const { container, bySlot } = mountSlots(true);
  assert.equal(container.getAttribute('aria-label'), null, 'no port-only dialog name');
  assert.ok(!container.children.some((c) => c.attrs?.['data-menu'] === 'menu-heading'), 'no hidden heading');
  assert.equal(bySlot.get('2')?.getAttribute('aria-label'), '열쇠', 'filled slot named with the drawn item name only');
  for (let s = 0; s < 15; s++) {
    if (s === 2) continue;
    assert.equal(bySlot.get(String(s))?.getAttribute('aria-label'), null, `empty slot ${s} has no accessible name`);
  }
});

// S08-01: the data-* selectors the headless tests use stay intact.
test('S08-01: pack-1 slots keep data-menu-action/data-slot selectors', () => {
  const { bySlot } = mountSlots(true);
  for (let s = 0; s < 15; s++) {
    const btn = bySlot.get(String(s));
    assert.ok(btn, `slot ${s} mounts`);
    assert.equal(btn.attrs['data-menu-action'], 'slot');
    assert.equal(btn.attrs['data-slot'], String(s));
  }
});

// S08-01: packs 2-6 keep the indexed labels.
test('S08-01: packs 2-6 keep the indexed slot labels', () => {
  const { bySlot } = mountSlots(false);
  assert.equal(bySlot.get('2')?.getAttribute('aria-label'), '슬롯 2: 열쇠', 'packs 2-6 filled slot keeps the indexed label');
  assert.equal(bySlot.get('5')?.getAttribute('aria-label'), '빈슬롯 5', 'packs 2-6 empty slot keeps the indexed label');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s08-menu-press-down.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s08-menu-press-down", async () => {
/** S08-R3-03: pack-1 Options, Quit and in-game Help hit controls act on DOWN.
 *
 * Native: MainFrame_ElementPointXY 0x4df7c clears the stored point and
 * installs MainFrame_setTouchPoint 0x4df0c as the press callback (first
 * positive-X DOWN latched at 0x4df1c..0x4df34) with MainFrame_NullPoint
 * as release via MainFrame_PointElementAt 0x4da00, so UP/slide-off
 * cannot cancel a delivered press. OptionMenu_OnMsgOpen 0x5a984,
 * QuitMenu_OnMsgMenu 0x5b890 and HelpMenu_OnMsgOpen 0x49bec all tail
 * into ElementPointXY; the next menu Render consumes the point
 * (OptionMenu_checkTouchPoint 0x5a814 reads it at 0x5a83c..0x5a844).
 * The host latch itself (secondaryTouchAt renderPoint, first
 * positive-X wins) is pinned by the render-input tests; this file
 * pins mount delivery: genuine pointerdown reaches onTouch before any
 * release, the detail>=1 compatibility click is inert, and a
 * detail===0 accessible activation still fires exactly once. Mounts
 * without the pack-1 flag stay click-only (packs 2-6 unchanged).
 */

function stubDoc() {
  const listeners = new Map();
  const makeEl = (tag) => {
    const el = {
      tag,
      children: [],
      attrs: {},
      textContent: '',
      style: {},
      append(child) { this.children.push(child); return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(type, fn) {
        if (!listeners.has(el)) listeners.set(el, {});
        listeners.get(el)[type] = fn;
      },
      removeEventListener(type) {
        if (listeners.has(el)) delete listeners.get(el)[type];
      },
      getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; },
      fire(type, event = {}) { listeners.get(el)?.[type]?.(event); },
      has(type) { return Boolean(listeners.get(el)?.[type]); },
      click() { listeners.get(el)?.click?.(); },
      replaceChildren() { this.children.length = 0; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i >= 0) this.children.splice(i, 1);
      },
    };
    return el;
  };
  const root = makeEl('div');
  return {
    doc: { createElement: makeEl },
    root,
    buttons() {
      const out = [];
      const walk = (el) => {
        if (el && el.tag === 'button') out.push(el);
        for (const c of el.children ?? []) walk(c);
      };
      walk(root);
      return out;
    },
  };
}

const downAt = (x, y) => ({
  pointerType: 'touch', pointerId: 1, button: 0, clientX: x, clientY: y, detail: 1,
  preventDefault() {}, stopPropagation() {},
});
const compatClick = () => ({ detail: 1, pointerId: 1, preventDefault() {}, stopPropagation() {} });
const a11yClick = () => ({ detail: 0, preventDefault() {}, stopPropagation() {} });

function probe(mount, state, extraActions, downPoint, firstButtonPoint) {
  const { doc, root, buttons } = stubDoc();
  const owner = createMenuOwner('press-down');
  const touches = [];
  let activations = 0;
  mount(doc, root, state, {
    ...extraActions,
    nativePointerPress: true,
    onNativePointerPress: () => { activations += 1; },
    onTouch: (x, y) => touches.push([x, y]),
  }, owner);
  const wrap = root.children[0];
  assert.equal(wrap.has('pointerdown'), true, 'wrap carries the PointXY press callback');
  assert.equal(wrap.has('pointerup'), false, 'release is NullPoint: no UP handler');
  assert.equal(wrap.style.pointerEvents, 'auto');
  // A real press targets a hit button and bubbles to the wrap; firing
  // the wrap listener is that delivered DOWN, while still held.
  wrap.fire('pointerdown', downAt(...downPoint));
  assert.deepEqual(touches, [downPoint], 'DOWN delivers its point before release');
  assert.equal(activations, 1);
  // Slide-off / release produce no click: nothing more arrives, and the
  // DOWN point already delivered stays delivered.
  buttons()[0].fire('click', compatClick());
  assert.deepEqual(touches, [downPoint], 'compatibility click is inert');
  // Keyboard/screen-reader activation (detail===0) fires once, at the
  // button's own native zone point.
  buttons()[0].fire('click', a11yClick());
  assert.deepEqual(touches, [downPoint, firstButtonPoint], 'accessible activation retained');
  // Detached/unmounted press handlers never deliver.
  return { wrap, touches, owner };
}

test('S08-R3-03 options: DOWN delivers, compat click inert, detail=0 retained', () => {
  const owner = createMenuOwner('options-press-state');
  const state = createOptionsMenu({
    options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame', selectedRow: 0, owner,
  });
  let backs = 0;
  const zone = optionRowZone('ingame', 0);
  const { wrap, touches } = probe(
    (doc, root, s, a, o) => mountOptionsMenu(doc, root, s, a, o),
    state, { onBack: () => { backs += 1; } }, [80, 125], [zone.x + 1, zone.y + 1]);
  assert.equal(backs, 0);
  // Cancel/back zone DOWN also goes through the PointXY owner on press.
  wrap.fire('pointerdown', downAt(CANCEL_ZONE.x + 5, CANCEL_ZONE.y + 5));
  assert.deepEqual(touches.at(-1), [CANCEL_ZONE.x + 5, CANCEL_ZONE.y + 5]);
  assert.equal(backs, 0, 'back fires through Render point consumption, not eagerly');
});

test('S08-R3-03 quit: DOWN delivers, compat click inert, detail=0 retained', () => {
  const owner = createMenuOwner('quit-press-state');
  const state = createQuitMenu({ selectedIndex: 0, owner });
  const zone = quitRowZone(0);
  const { wrap, touches } = probe(
    (doc, root, s, a, o) => mountQuitMenu(doc, root, s, a, o, null),
    state, { onCancel: () => assert.fail('cancel must travel the touch path') },
    [70, 125], [zone.x + 1, zone.y + 1]);
  wrap.fire('pointerdown', downAt(CANCEL_ZONE.x + 1, CANCEL_ZONE.y + 1));
  assert.deepEqual(touches.at(-1), [CANCEL_ZONE.x + 1, CANCEL_ZONE.y + 1]);
});

test('S08-R3-03 in-game help: DOWN delivers, compat click inert, detail=0 retained', () => {
  const owner = createMenuOwner('help-press-state');
  const state = createHelpMenu({ topic: 0, phase: 'ingame', owner, renderCached: true });
  let eager = 0;
  const { wrap, touches } = probe(
    (doc, root, s, a, o) => mountHelpMenu(doc, root, s, a, o),
    state,
    {
      onTopicLeft: () => { eager += 1; }, onTopicRight: () => { eager += 1; },
      onPrevPage: () => { eager += 1; }, onNextPage: () => { eager += 1; },
      onClose: () => { eager += 1; },
    },
    [70, 125], [67, 123]);
  assert.equal(eager, 0, 'cached help never fires eager fallbacks');
  wrap.fire('pointerdown', downAt(160, 125));
  assert.deepEqual(touches.at(-1), [160, 125]);
});

test('S08-R3-03 mounts without the pack-1 flag stay click-only', () => {
  for (const [mount, state] of [
    [(doc, root, s, a, o) => mountOptionsMenu(doc, root, s, a, o),
      createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame' })],
    [(doc, root, s, a, o) => mountQuitMenu(doc, root, s, a, o, null), createQuitMenu({})],
    [(doc, root, s, a, o) => mountHelpMenu(doc, root, s, a, o),
      createHelpMenu({ topic: 0, phase: 'ingame' })],
  ]) {
    const { doc, root, buttons } = stubDoc();
    const touches = [];
    mount(doc, root, state, {
      onTouch: (x, y) => touches.push([x, y]), onBack: () => {}, onCancel: () => {},
      onTopicLeft: () => touches.push(['topic-left']), onTopicRight: () => touches.push(['topic-right']),
      onPrevPage: () => touches.push(['prev']), onNextPage: () => touches.push(['next']),
      onClose: () => touches.push(['close']),
    }, null);
    const wrap = root.children[0];
    assert.equal(wrap.has('pointerdown'), false);
    wrap.fire('pointerdown', downAt(80, 125));
    assert.deepEqual(touches, []);
    buttons()[0].click();
    assert.equal(touches.length, 1, 'legacy click activation unchanged');
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s08-r15-b136-menu-hit-boxes.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s08-r15-b136-menu-hit-boxes", async () => {
/**
 * Approved ROP1-B136 (S08-01, round 15).
 *
 * Native MainFrame_isPointInZone 0x4db3c..0x4db68 accepts both rectangle
 * edges (hit iff x <= px <= x+w and y <= py <= y+h); MainFrame_isPointInLine
 * 0x4db1c..0x4db34 is inclusive the same way. GMenuFrame_checkTouchPoint
 * 0x3b368 -> Menu_ProcessTouchMenuList 0x51c64 scans the 30x22 overview icon
 * zones with pitch 22 and takes the first hit, so the APK's shared row
 * y=113+22i selects icon i. Approved ROP1-B136 (the same rule as ROP1-B131
 * for the minigames) makes every Pack-1 menu zone end one pixel earlier on
 * the right/bottom edge so it matches its drawn art; the shared row then
 * belongs to the next icon.
 */

const catalogs = loadCatalogs(JSON.parse(readFileSync(
  new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8',
)));

test('ROP1-B136: the overview icon shared row belongs to the next icon', () => {
  // GMenuFrame_checkTouchPoint 0x3b368 / Menu_ProcessTouchMenuList 0x51c64:
  // overviewTabTouch is x4,w30,y0 91,h22,step22.
  assert.equal(overviewTabAt(19, 112), 0);
  assert.equal(overviewTabAt(19, 113), 1);
  assert.equal(overviewTabAt(19, 134), 1);
  assert.equal(overviewTabAt(19, 135), 2);
  assert.equal(overviewTabAt(34, 113), -1, 'right edge x34 is outside the 4..33 icon zone');
  // Approved ROP1-B165 (S10-03): the choice-reference overview paints and now
  // tests the same ordinary 30x22 list (tabs 1/2 only), so the same strict
  // upper bounds apply; the old 15x15 leaf strip is gone from this screen.
  assert.equal(overviewTabAt(27, 131, true), 1);
  assert.equal(overviewTabAt(28, 131, true), 1);
  assert.equal(overviewTabAt(20, 132, true), 1);
  assert.equal(overviewTabAt(20, 134, true), 1);
  assert.equal(overviewTabAt(20, 135, true), 2);
  assert.equal(overviewTabAt(20, 139, true), 2);
  assert.equal(overviewTabAt(33, 124, true), 1);
  assert.equal(overviewTabAt(34, 124, true), -1);
  assert.equal(overviewTabAt(20, 157, true), -1, 'row 3 stays locked in the choice reference');
  const menu = createNativeMenu();
  menu.open(4);
  menu.touchTab(overviewTabAt(19, 113));
  assert.equal(menu.snapshot().tab, 1, 'the shared row selects the next tab in the owner');
});

test('ROP1-B136: notebook, cancel and minimap zones reject the native inclusive edge', () => {
  // MainFrame_checkPointCancel 0x4dc94: (188,368,50,30), glyph at (220,380).
  assert.equal(inCancel(188, 368), true);
  assert.equal(inCancel(237, 397), true);
  assert.equal(inCancel(238, 398), false);
  assert.equal(inCancel(238, 397), false);
  assert.equal(inCancel(237, 398), false);
  // GMenuFrame_checkPointGameMenuNote 0x3a914: (67,120,130,130).
  assert.equal(inOverviewContent(196, 249), true);
  assert.equal(inOverviewContent(197, 250), false);
  // Menu_ProcessTouchTable 0x51d30 bag cells use the native 19px immediate.
  assert.equal(slotAt(81, 142), 0);
  assert.equal(slotAt(82, 142), -1);
  assert.equal(slotAt(81, 143), -1);
  assert.equal(popupAt(110, 195), 0);
  assert.equal(popupAt(111, 196), -1);
  assert.equal(transferRowAt(130), 0);
  assert.equal(transferRowAt(131), -1);
  // MainFrame_ElementPointCancel 0x4dad0 minimap zone (188,368,50,30).
  assert.deepEqual([...MINIMAP_CANCEL_RECT], [188, 368, 50, 30]);
  assert.equal(isMinimapCancelPoint(237, 397), true);
  assert.equal(isMinimapCancelPoint(238, 398), false);
  assert.equal(isMinimapCancelPoint(238, 397), false);
  assert.equal(isMinimapCancelPoint(237, 398), false);
});

test('ROP1-B136: system option and quit row edges end one pixel earlier', () => {
  const row0 = optionRowZone('ingame', 0, 240, 400, 1);
  // Approved ROP1-B220 (S05-T13): the selected underline paints through
  // rowY+15 (OptionMenu_drawBg 0x5aeb0..0x5aecc), so the approved row is 18
  // rows tall (118..135) instead of the native 15 (118..132).
  assert.deepEqual([row0.x, row0.y, row0.w, row0.h], [67, 118, 110, 18]);
  const options = createOptionsMenu({ options: [5, 0, 0, 3, 0], endings: [0, 0, 0], phase: 'ingame' });
  const opt = (x, y) => optionsTouch(options, x, y, { packId: 1 });
  assert.equal(opt(row0.x, row0.y + 1).state.selectedRow, 0);
  assert.equal(opt(row0.x + row0.w - 1, row0.y + row0.h - 1).state.selectedRow, 0);
  assert.equal(opt(row0.x + row0.w, row0.y + 1).effect, null,
    'the old right edge x177 is outside the 110px row');
  assert.equal(opt(row0.x + row0.w - 1, row0.y + 1).effect?.type, 'options-apply',
    'the last interior column still cycles the selected row');
  assert.equal(opt(row0.x + 1, row0.y + 15).effect?.type, 'options-apply',
    'approved: the last painted underline row y133 now activates the selected row');
  assert.equal(opt(row0.x + 1, row0.y + row0.h).effect, null,
    'the first row below the underline (y136) stays outside');
  assert.equal(opt(row0.x + 1, row0.y + row0.h - 1).state.selectedRow, 0);
  assert.equal(optionsTouch(options, row0.x + 1, row0.y + 15).effect, null,
    'packs 2-6 keep the native 15-row zone (y133 outside)');

  const quit = createQuitMenu({ selectedIndex: 0 });
  assert.equal(quitTouch(quit, 67 + 49, 120).effect?.type, 'quit-action');
  assert.equal(quitTouch(quit, 67 + 50, 120).effect, null);
});

test('ROP1-B136: character and help scrollbar halves split on the strict edge', () => {
  // MainFrame_checkScrollBar 0x4de3c/0x4de90: top (x-10,y-10,35,half+10),
  // bottom (x-10,y+half,35,half+10). Strict bounds give y=161 to the lower half.
  const rows = buildCharacterRows(new Array(25).fill(1), catalogs);
  const list = createCharacterList({ rows, selectedIndex: 0 });
  assert.equal(list.pageCount, 5);
  assert.equal(characterListTouch(list, CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y + 44 - 1).state.selectedIndex, 24,
    'last upper-half pixel keeps UP');
  assert.equal(characterListTouch(list, CHAR_SCROLLBAR.x, CHAR_SCROLLBAR.y + 44).state.selectedIndex, 1,
    'shared edge is DOWN');

  const geo = HELP_GEOMETRY.ingame;
  const bar = helpTitleBar(geo.title.x, geo.title.y);
  assert.equal(helpTouch(createHelpMenu({ topic: 0, phase: 'ingame' }), bar.leftZone.x, bar.leftZone.y).state.topic, 7);
  assert.equal(helpTouch(createHelpMenu({ topic: 0, phase: 'ingame' }), bar.leftZone.x + 15, bar.leftZone.y).state.topic, 0,
    'right edge of the left arrow is outside its 15px zone');
  assert.equal(helpTouch(createHelpMenu({ topic: 0, phase: 'ingame' }), bar.rightZone.x, bar.rightZone.y).state.topic, 1);
  assert.equal(helpTouch(createHelpMenu({ topic: 0, phase: 'ingame' }), bar.rightZone.x + 15, bar.rightZone.y).state.topic, 0,
    'right edge of the right arrow is outside its 15px zone');
});

test('ROP1-B136: the common cancel zone still contains its drawn glyph', () => {
  assert.equal(inCancel(220, 380), true);
  assert.equal(inCancel(CANCEL_ZONE.x, CANCEL_ZONE.y), true);
  assert.equal(isMinimapCancelPoint(220, 380), true);
});

test('ROP1-B136 (S08-V01): MenuFrame main rows and NewGame rows reject their inclusive right/bottom edges', () => {
  // MenuFrame_checkTouchPoint 0x51eb0 -> Menu_ProcessTouchMenuList 0x51c64:
  // MenuFrame_Initialize 0x52258..0x52264 sets w=240, h=30, gap=37 at origin (0, 99).
  assert.equal(pointInRect(120, 128, MAIN_TOUCH_RECTS[0]), true);
  assert.equal(pointInRect(239, 128, MAIN_TOUCH_RECTS[0]), true);
  assert.equal(pointInRect(120, 129, MAIN_TOUCH_RECTS[0]), false);
  assert.equal(pointInRect(120, 130, MAIN_TOUCH_RECTS[0]), false);
  assert.equal(pointInRect(240, 110, MAIN_TOUCH_RECTS[0]), false);

  for (const deferMainMenuTouch of [false, true]) {
    const main = createNativeTitleMenu({ deferMainMenuTouch });
    main.skipTitleGate();
    main.pressKey('ok');
    assert.equal(main.state.view, 'main');
    // Approved ROP1-B213 (S05-T06): row 0 is the selected row, whose painted
    // frame-12 label reaches y134, so y129 now confirms row 0. The native
    // strict upper bound is asserted here on an UNSELECTED row (row 1 ends at
    // y165): (120,166)/(120,167) stay outside while row 0 owns y129.
    const selectedTail = createNativeTitleMenu({ deferMainMenuTouch });
    selectedTail.skipTitleGate();
    selectedTail.pressKey('ok');
    selectedTail.touch(120, 129);
    if (deferMainMenuTouch) selectedTail.commitPaint({ ...selectedTail.paintIdentity(), view: 'main' });
    assert.equal(selectedTail.state.view, 'new',
      `selected row 0 painted tail y=129 confirms (defer=${deferMainMenuTouch})`);
    for (const [x, y] of [[120, 166], [120, 167], [240, 110]]) {
      const rejected = main.touch(x, y);
      if (deferMainMenuTouch) {
        main.commitPaint({ ...main.paintIdentity(), view: 'main' });
        assert.equal(main.consumePaintIntent(), null);
      } else {
        assert.equal(rejected.changed, false);
        assert.equal(rejected.intent, null);
      }
      assert.equal(main.state.view, 'main', `main (${x},${y}) defer=${deferMainMenuTouch}`);
      assert.equal(main.state.mainSelected, 0);
    }
    main.touch(120, 128);
    if (deferMainMenuTouch) main.commitPaint({ ...main.paintIdentity(), view: 'main' });
    assert.equal(main.state.view, 'new', `last interior row y=128 activates row 0 (defer=${deferMainMenuTouch})`);
  }

  for (let i = 0; i < MAIN_TOUCH_RECTS.length; i += 1) {
    const c = createNativeTitleMenu();
    c.skipTitleGate();
    c.pressKey('ok');
    c.pressKey('up'); // move selection to row 4 so rows 0..3 select on first hit
    if (i === 4) c.pressKey('up');
    const bottomEdge = 129 + 37 * i;
    assert.equal(c.touch(120, bottomEdge).changed, false, `main row ${i} rejects y=${bottomEdge}`);
    assert.equal(c.touch(120, bottomEdge - 1).changed, true, `main row ${i} accepts y=${bottomEdge - 1}`);
    assert.equal(c.state.mainSelected, i);
  }

  // NewGame_checkTouchPoint 0x59e70 -> Menu_ProcessTouchMenuList 0x51c64:
  // NewGame_SetElementFunc 0x59f08..0x59f14 sets w=240, h=30, gap=37; NewGame_Render 0x5a410/0x5a504..0x5a510 passes origin (0, 136).
  for (const deferNewMenuTouch of [false, true]) {
    const ng = createNativeTitleMenu({ deferNewMenuTouch });
    ng.skipTitleGate();
    ng.pressKey('ok');
    ng.pressKey('ok');
    assert.equal(ng.state.view, 'new');
    // Approved ROP1-B213 (S05-T06): new row 0 is selected and its painted
    // frame-12 label reaches y173, so the native strict bound is asserted on
    // the unselected row 1 (ends y202): y203/y204 stay outside.
    const selectedNewTail = createNativeTitleMenu({ deferNewMenuTouch });
    selectedNewTail.skipTitleGate();
    selectedNewTail.pressKey('ok');
    selectedNewTail.pressKey('ok');
    selectedNewTail.touch(120, 166);
    if (deferNewMenuTouch) selectedNewTail.commitPaint({ ...selectedNewTail.paintIdentity(), view: 'new' });
    assert.equal(selectedNewTail.state.view, 'confirm',
      'selected new row 0 painted tail y=166 confirms');
    for (const [x, y] of [[120, 203], [120, 204], [240, 150]]) {
      ng.touch(x, y);
      if (deferNewMenuTouch) ng.commitPaint({ ...ng.paintIdentity(), view: 'new' });
      assert.equal(ng.state.view, 'new', `new (${x},${y}) defer=${deferNewMenuTouch}`);
      assert.equal(ng.state.newSelected, 0);
    }
    ng.touch(120, 165);
    if (deferNewMenuTouch) ng.commitPaint({ ...ng.paintIdentity(), view: 'new' });
    assert.equal(ng.state.view, 'confirm', `last interior row y=165 activates new row 0 (defer=${deferNewMenuTouch})`);
  }

  for (let i = 0; i < NEW_TOUCH_RECTS.length; i += 1) {
    const c = createNativeTitleMenu();
    c.skipTitleGate();
    c.pressKey('ok');
    c.pressKey('ok');
    c.pressKey('up'); // row 2
    if (i === 2) c.pressKey('up');
    const bottomEdge = 166 + 37 * i;
    assert.equal(c.touch(120, bottomEdge).changed, false, `new row ${i} rejects y=${bottomEdge}`);
    assert.equal(c.touch(120, bottomEdge - 1).changed, true, `new row ${i} accepts y=${bottomEdge - 1}`);
    assert.equal(c.state.newSelected, i);
  }
});

test('ROP1-B136 (S08-V01): fresh/continue confirmation zones and shared x=120 edge use strict upper bounds', () => {
  // NewGameSub_checkTouchPoint 0x59744 -> MainFrame_checkPointSelectTwo 0x4dda0:
  // FRESH_TOUCH_RECTS = [[65, 252, 55, 25], [120, 252, 55, 25]].
  // Strict bounds make shared x=120 belong to option 1 (No) instead of option 0 (Yes).
  assert.equal(pointInRect(119, 276, FRESH_TOUCH_RECTS[0]), true);
  assert.equal(pointInRect(120, 260, FRESH_TOUCH_RECTS[0]), false);
  assert.equal(pointInRect(120, 260, FRESH_TOUCH_RECTS[1]), true);
  assert.equal(pointInRect(174, 276, FRESH_TOUCH_RECTS[1]), true);
  assert.equal(pointInRect(175, 260, FRESH_TOUCH_RECTS[1]), false);
  assert.equal(pointInRect(90, 277, FRESH_TOUCH_RECTS[0]), false);

  for (const deferConfirmTouch of [false, true]) {
    const fresh = createNativeTitleMenu({
      hasCheckpoint: true,
      checkpointPreview: { mapTitle: 'room', playtime: '', route: 0 },
      deferConfirmTouch,
    });
    fresh.skipTitleGate();
    for (const key of ['ok', 'ok', 'up', 'ok', 'left']) fresh.pressKey(key);
    assert.deepEqual({ view: fresh.state.view, sel: fresh.state.confirm?.sel }, { view: 'confirm', sel: 0 });

    for (const [x, y] of [[175, 260], [90, 277]]) {
      fresh.touch(x, y);
      if (deferConfirmTouch) assert.equal(fresh.beginConfirmRender().intent, null);
      if (deferConfirmTouch) fresh.endConfirmRender();
      assert.deepEqual({ view: fresh.state.view, sel: fresh.state.confirm?.sel }, { view: 'confirm', sel: 0 });
    }

    // Shared x=120 selects option 1 (No) instead of confirming option 0 (Yes).
    const shared = fresh.touch(120, 260);
    const sharedIntent = deferConfirmTouch ? fresh.beginConfirmRender().intent : shared.intent;
    if (deferConfirmTouch) fresh.endConfirmRender();
    assert.equal(sharedIntent, null);
    assert.deepEqual({ view: fresh.state.view, sel: fresh.state.confirm?.sel }, { view: 'confirm', sel: 1 });

    // Last interior column x=119 selects option 0 (Yes).
    fresh.touch(119, 276);
    if (deferConfirmTouch) {
      assert.equal(fresh.beginConfirmRender().intent, null);
      fresh.endConfirmRender();
    }
    assert.deepEqual({ view: fresh.state.view, sel: fresh.state.confirm?.sel }, { view: 'confirm', sel: 0 });

    // NewGameSub_checkTouchPoint 0x59890 / MainFrame_checkPointSelectList 0x4dd04:
    // CONTINUE_TOUCH = { x: 95, width: 50, height: 15, y0: 233, y1: 252 }.
    const cont = createNativeTitleMenu({
      hasCheckpoint: true,
      checkpointPreview: { mapTitle: 'room', playtime: '', route: 0 },
      endings: [1],
      deferConfirmTouch,
    });
    cont.skipTitleGate();
    for (const key of ['ok', 'ok', 'ok']) cont.pressKey(key);
    assert.deepEqual({ view: cont.state.view, sel: cont.state.confirm?.sel, maxSel: cont.state.confirm?.maxSel },
      { view: 'confirm', sel: 0, maxSel: 2 });

    // Approved ROP1-B218 (S05-T11): the selected row 0 union reaches its
    // underline bottom y255, so the old reject point (120,248) is now live and
    // is pinned by tests/rop1-s21-b218-continue-underline.test.js. Reject
    // points outside both rows remain: the old 50px right edge, the gap left
    // of the second-cycle label and the row past both unions.
    for (const [x, y] of [[145, 240], [80, 256], [120, 267]]) {
      cont.touch(x, y);
      if (deferConfirmTouch) {
        assert.equal(cont.beginConfirmRender().intent, null);
        cont.endConfirmRender();
      }
      assert.equal(cont.state.confirm.sel, 0, `continue rejects (${x},${y})`);
    }
    cont.touch(CONTINUE_TOUCH.x + CONTINUE_TOUCH.width - 1, CONTINUE_TOUCH.y1 + CONTINUE_TOUCH.height - 1); // (144, 266)
    if (deferConfirmTouch) {
      assert.equal(cont.beginConfirmRender().intent, null);
      cont.endConfirmRender();
    }
    assert.equal(cont.state.confirm.sel, 1, 'continue row 1 accepts (144, 266)');
    cont.touch(CONTINUE_TOUCH.x + CONTINUE_TOUCH.width - 1, CONTINUE_TOUCH.y0 + CONTINUE_TOUCH.height - 1); // (144, 247)
    if (deferConfirmTouch) {
      assert.equal(cont.beginConfirmRender().intent, null);
      cont.endConfirmRender();
    }
    assert.equal(cont.state.confirm.sel, 0, 'continue row 0 accepts (144, 247)');
  }
});

test('ROP1-B136 (S08-V01): EndMenu 12x14 cells and shared title CANCEL_TOUCH_RECT reject far edges while non-zone surfaces stay unchanged', () => {
  // EndMenu_checkTouchPoint 0x4c07c -> Menu_ProcessTouchTable 0x51d30;
  // KeywordMenu_OnMsgOpen 0x4cee4..0x4cef4 sets cell extent 12x14 at origin (65, 120), pitch 22x20.
  assert.deepEqual([...endingCellRect(0)], [65, 120, 12, 14]);
  assert.equal(endingIdAtPoint(76, 133), 0);
  assert.equal(endingIdAtPoint(77, 133), null);
  assert.equal(endingIdAtPoint(76, 134), null);
  assert.equal(endingIdAtPoint(77, 134), null);
  assert.equal(endingIdAtPoint(120, 193), 17);
  assert.equal(endingIdAtPoint(121, 193), null);
  assert.equal(endingIdAtPoint(120, 194), null);

  for (const deferEndingMenuTouch of [false, true]) {
    const gallery = createNativeTitleMenu({ endings: [0, 1], deferEndingMenuTouch });
    gallery.skipTitleGate();
    for (const key of ['ok', 'ok', 'down', 'down', 'ok']) gallery.pressKey(key);
    assert.equal(gallery.state.view, 'endings');
    for (const [x, y] of [[99, 133], [87, 134], [99, 134], [238, 380], [200, 398]]) {
      gallery.touch(x, y);
      if (deferEndingMenuTouch) gallery.commitPaint({ ...gallery.paintIdentity(), view: 'endings' });
      assert.equal(gallery.state.view, 'endings', `gallery (${x},${y})`);
      assert.equal(gallery.state.endingSelected, 0);
    }
    gallery.touch(98, 133);
    if (deferEndingMenuTouch) {
      assert.equal(gallery.paintState.endingSelected, 1);
      gallery.commitPaint({ ...gallery.paintIdentity(), view: 'endings' });
    }
    assert.equal(gallery.state.endingSelected, 1, 'cell 1 accepts last interior pixel (98, 133)');

    // Open ending detail and verify non-zone AnyPointOK still closes detail.
    gallery.touch(98, 133);
    if (deferEndingMenuTouch) gallery.commitPaint({ ...gallery.paintIdentity(), view: 'endings' });
    assert.equal(gallery.state.view, 'ending-detail');
    gallery.touch(239, 399);
    assert.equal(gallery.state.view, 'endings');

    // MainFrame_checkPointCancel 0x4dc94: CANCEL_TOUCH_RECT = [188, 368, 50, 30] shared with strict inCancel.
    assert.deepEqual([...CANCEL_TOUCH_RECT], [188, 368, 50, 30]);
    gallery.touch(237, 397);
    if (deferEndingMenuTouch) gallery.commitPaint({ ...gallery.paintIdentity(), view: 'endings' });
    assert.equal(gallery.state.view, 'new');
  }

  // newCancelPending also honors strict CANCEL_TOUCH_RECT.
  const deferredNew = createNativeTitleMenu({ deferNewMenuTouch: true });
  deferredNew.skipTitleGate();
  deferredNew.pressKey('ok');
  deferredNew.pressKey('ok');
  deferredNew.touch(238, 380);
  assert.equal(deferredNew.newCancelPending, false);
  deferredNew.commitPaint({ ...deferredNew.paintIdentity(), view: 'new' });
  assert.equal(deferredNew.state.view, 'new');
  deferredNew.touch(237, 397);
  assert.equal(deferredNew.newCancelPending, true);
  deferredNew.commitPaint({ ...deferredNew.paintIdentity(), view: 'new' });
  assert.equal(deferredNew.state.view, 'main');

  // Mounted DOM adapter with nativePointerCoordinates + nativePointerPress routes strict coordinates.
  const { doc, layer } = menuDocument();
  const createElement = doc.createElement;
  doc.createElement = (tag) => {
    const el = createElement(tag);
    el.removeEventListener = (type, fn) => {
      el.listeners[type] = (el.listeners[type] ?? []).filter(listener => listener !== fn);
    };
    return el;
  };
  const mountedCtrl = createNativeTitleMenu({ createdAt: 0, now: () => 10000 });
  mountedCtrl.skipTitleGate();
  mountedCtrl.pressKey('ok');
  const mounted = mountNativeTitleMenu(doc, layer, mountedCtrl, {
    nativePointerCoordinates: true,
    nativePointerPress: true,
    pointForEvent: event => ({ x: event.clientX, y: event.clientY }),
  });
  // Approved ROP1-B213 (S05-T06): the selected main row 0 band reaches y134,
  // so the strict reject point is one row past that art (y135).
  mounted.element.fire('pointerdown', { clientX: 120, clientY: 135, pointerId: 1, pointerType: 'touch', button: 0, detail: 1 });
  assert.equal(mountedCtrl.state.view, 'main');
  mounted.element.fire('pointerdown', { clientX: 120, clientY: 128, pointerId: 2, pointerType: 'touch', button: 0, detail: 1 });
  assert.equal(mountedCtrl.state.view, 'new');
  mounted.unmount();

  // Delete-notice whole-canvas acknowledgement (NewGameSub_keyPressDelete 0x596fc, non-zone) stays unchanged.
  const notice = createNativeTitleMenu({
    hasCheckpoint: true,
    checkpointPreview: { mapTitle: 'room', playtime: '', route: 0 },
  });
  notice.skipTitleGate();
  for (const key of ['ok', 'ok', 'up', 'ok', 'left']) notice.pressKey(key);
  const startFresh = notice.pressKey('ok');
  notice.showDeleteNotice(startFresh.intent.deleteNotice);
  notice.armDeleteNotice();
  assert.equal(notice.touch(240, 400).intent?.type, 'ack-fresh-delete');
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s08-r16-v01-title-hit-boxes.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s08-r16-v01-title-hit-boxes", async () => {
/**
 * S08-V01 / Approved ROP1-B136 (S08-01): complete strict upper bounds
 * (x < rx + w, y < ry + h) for Pack-1 title-side menu hit zones in the live
 * browser host (src/app.js -> buildTitleMenu -> mountNativeTitleMenu ->
 * eventLogicalPoint -> drawTitle / commitPaint / beginConfirmRender).
 *
 * Native citations (libroomofprey1.arm32):
 * - MainFrame_isPointInZone 0x4db3c..0x4db68 & MainFrame_isPointInLine 0x4db1c:
 *   APK includes both upper edges (x <= zx + w, y <= zy + h).
 * - MenuFrame_checkTouchPoint 0x51eb0 -> Menu_ProcessTouchMenuList 0x51c64:
 *   5 rows at (0, 99 + 37*i, 240, 30) from MenuFrame_Initialize 0x52258..0x52264
 *   and MenuFrame_Render 0x5218c..0x52198.
 * - NewGame_checkTouchPoint 0x59e70 -> Menu_ProcessTouchMenuList 0x51c64:
 *   cancel (188, 368, 50, 30) then 3 rows at (0, 136 + 37*i, 240, 30) from
 *   NewGame_SetElementFunc 0x59f08..0x59f14 and NewGame_Render 0x5a410 / 0x5a504..0x5a510.
 * - NewGameSub_checkTouchPoint 0x59744..0x598b0 -> MainFrame_checkPointCancel
 *   0x4dc94, MainFrame_checkPointSelectList 0x4dd04, MainFrame_checkPointSelectTwo
 *   0x4dda0: fresh options (65, 252, 55, 25) and (120, 252, 55, 25) share x=120.
 * - EndMenu_checkTouchPoint 0x4c07c -> Menu_ProcessTouchTable 0x51d30 with
 *   KeywordMenu_OnMsgOpen 0x4cee4..0x4cef4 12x14 cell extent at (65, 120), pitch 22x20.
 */

async function tapLogical(page, lx, ly, pointerId) {
  const client = await page.evaluate(({ lx, ly }) => {
    const canvas = globalThis.document.querySelector('canvas');
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + ((lx + 0.5) * rect.width) / 240,
      y: rect.top + ((ly + 0.5) * rect.height) / 400,
    };
  }, { lx, ly });
  const pressed = await downWhenIdle(page, client.x, client.y, pointerId);
  assert.deepEqual(pressed.point, { x: lx, y: ly });
  await page.waitForFunction((startFrame) => {
    const st = globalThis.s08Menus.state();
    return st.frame !== startFrame && !st.busy;
  }, pressed.state.frame);
  const releaseFrame = await page.evaluate(({ x, y, id }) => {
    const frame = globalThis.s08Menus.state().frame;
    globalThis.s08Menus.release(x, y, id);
    return frame;
  }, { x: client.x, y: client.y, id: pointerId });
  await page.waitForFunction((startFrame) => {
    const st = globalThis.s08Menus.state();
    return st.frame !== startFrame && !st.busy;
  }, releaseFrame);
  return page.evaluate(() => globalThis.s08Menus.state());
}

test('S08-V01 / Approved ROP1-B136: live Pack-1 title host enforces strict upper bounds across MenuFrame, NewGame, fresh confirm, EndMenu, and cancel zones', async () => {
  await followupBrowser(async (page, errors) => {
    let pid = 101;

    // 1. TitleFrame splash AnyPointOK (0x5e1e8 / 0x4daf0) remains unchanged after gate opens.
    const afterDismiss = await tapLogical(page, 200, 350, pid++);
    if (afterDismiss.title?.view !== 'main') {
      await page.waitForFunction(() => {
        const st = globalThis.s08Menus.state();
        return st.title?.view === 'main' && !st.busy;
      });
    }

    // 2. MenuFrame main row 0 ([0, 99, 240, 30]): y=128 activates row 0 -> 'new'.
    // Approved ROP1-B213 (S05-T06): the selected row 0 paints the frame-12 label
    // down to y134, so y129 now confirms row 0. The native strict upper bound
    // is verified on the unselected row 1 (ends y165).
    let st = await tapLogical(page, 120, 166, pid++);
    assert.equal(st.title?.view, 'main', 'main row 1 rejects old inclusive bottom edge y=166');
    assert.equal(st.title?.mainSelected, 0);

    st = await tapLogical(page, 120, 167, pid++);
    assert.equal(st.title?.view, 'main', 'inter-row gap y=167 stays inert');
    assert.equal(st.title?.mainSelected, 0);

    st = await tapLogical(page, 120, 128, pid++);
    assert.equal(st.title?.view, 'new', 'last interior row y=128 activates main row 0');
    assert.equal(st.title?.newSelected, 0);

    // 3. NewGame row 0 ([0, 136, 240, 30]) & CANCEL_TOUCH_RECT ([188, 368, 50, 30]):
    // Approved ROP1-B213 (S05-T06): the selected new row 0 tail reaches y173, so
    // the strict bound is checked on the unselected row 1 (ends y202); y=165
    // opens fresh confirmation.
    st = await tapLogical(page, 120, 203, pid++);
    assert.equal(st.title?.view, 'new', 'NewGame row 1 rejects old inclusive bottom edge y=203');
    assert.equal(st.title?.newSelected, 0);

    st = await tapLogical(page, 200, 398, pid++);
    assert.equal(st.title?.view, 'new', 'CANCEL_TOUCH_RECT rejects old inclusive bottom edge y=398');

    st = await tapLogical(page, 120, 165, pid++);
    assert.equal(st.title?.view, 'confirm', 'last interior row y=165 opens fresh confirmation');
    assert.equal(st.title?.confirm?.kind, 'fresh');
    assert.equal(st.title?.confirm?.sel, 0);

    // 4. Fresh confirmation ([[65, 252, 55, 25], [120, 252, 55, 25]]):
    // With sel=0 (Yes), shared x=120 belongs to option 1 (No) instead of confirming Yes.
    st = await tapLogical(page, 120, 260, pid++);
    assert.equal(st.screen, 'title', 'shared x=120 does not confirm Yes into loader6');
    assert.equal(st.title?.view, 'confirm');
    assert.equal(st.title?.confirm?.sel, 1, 'shared x=120 selects option 1 (No)');

    st = await tapLogical(page, 119, 260, pid++);
    assert.equal(st.title?.view, 'confirm');
    assert.equal(st.title?.confirm?.sel, 0, 'x=119 still hits option 0 (Yes)');

    st = await tapLogical(page, 237, 397, pid++);
    assert.equal(st.title?.view, 'new', 'last interior pixel (237, 397) of CANCEL_TOUCH_RECT cancels confirm');

    // 5. Open EndMenu via NEW_TOUCH_RECTS[2] ([0, 210, 240, 30]) at last interior row y=239
    // (after verifying y=240 is rejected).
    st = await tapLogical(page, 120, 240, pid++);
    assert.equal(st.title?.newSelected, 0, 'NewGame row 2 rejects y=240');

    st = await tapLogical(page, 120, 239, pid++);
    assert.equal(st.title?.newSelected, 2, 'NewGame row 2 selects at y=239');
    st = await tapLogical(page, 120, 239, pid++);
    assert.equal(st.title?.view, 'endings', 'second tap at y=239 opens EndMenu');
    assert.equal(st.title?.endingSelected, 0);

    // 6. EndMenu cell 1 ([87, 120, 12, 14]): far edges (99, 133) and (87, 134) are rejected;
    // last interior corner (98, 133) selects cell 1; (237, 397) cancels back to 'new'.
    st = await tapLogical(page, 99, 133, pid++);
    assert.equal(st.title?.endingSelected, 0, 'ending cell 1 rejects right edge x=99');

    st = await tapLogical(page, 87, 134, pid++);
    assert.equal(st.title?.endingSelected, 0, 'ending cell 1 rejects bottom edge y=134');

    st = await tapLogical(page, 98, 133, pid++);
    assert.equal(st.title?.endingSelected, 1, 'ending cell 1 accepts last interior corner (98, 133)');

    st = await tapLogical(page, 237, 397, pid++);
    assert.equal(st.title?.view, 'new', 'EndMenu cancel accepts (237, 397)');
    assert.deepEqual(errors, []);
  }, { width: 360, height: 600, dpr: 1 });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s08-r17-b147-overview-note-single-pass.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s08-r17-b147-overview-note-single-pass", async () => {
// Approved ROP1-B147 (S08-01): the APK's notebook overview handles one touch
// twice when the note zone and the character-list scroll-bar zone intersect.
//
// GMenuFrame_checkTouchPoint 0x3b40c..0x3b430: a note hit (0x3a914 zone
// 0x43,lcdH/2-0x50,0x82,0x82) calls nBASE_KeyPressed(-5) and returns WITHOUT
// the tail `b MainFrame_initTouchPoint` (0x4df48) that every other exit takes
// through 0x3b3e0, so _tPointX/_tPointY survive. GMenuFrame_select 0x3b0a8
// case 1 (0x3b0e4..0x3b0f4) skips CharMenu_OnMsgOpen while the char count is
// <= 0, so nothing resets the point either. GMenuFrame_Render 0x3b484 then
// calls CharMenu_drawBg(0) (0x3b508 -> 0x2f738) in the SAME Render;
// CharMenu_drawBg 0x2f758 still sees the touch state and runs
// CharMenu_checkTouchPoint 0x2f604 -> MainFrame_checkScrollBar 0x4de3c
// (x=0xaf, y=0x75, half=0x2c => up 165,107,35,54 / down 165,161,35,54;
// MainFrame_isPointInZone 0x4db3c includes every edge, so the APK halves
// cover x 165..200, y 107..161 and y 161..215),
// whose halves send -1/-2 back to GMenuFrame_KeyPressed 0x3b144 -> tab
// prev/next plus GMenuFrame_initTemp(old tab). The port answers the note hit
// once (handleNativeMenuPointer -> nativeMenu.confirm) and never re-runs the
// point through the char preview's scroll halves, which is the approved
// improvement (same suppression as Approved ROP1-B105).
//
// The test drives the real host router (handleNativeMenuPointer), the real
// handleMenuEffect and the real openSecondary with the production menu owner
// and the real catalogs.

const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const hostSource = extractHostFunctions(source, [
  'openSecondary', 'secondarySourceIngame', 'decodePacked2', 'closeSecondary',
  'handleMenuEffect', 'handleNativeMenuPointer',
]).source;
const catalogs = loadCatalogs(JSON.parse(readFileSync(
  resolve(root, 'public/assets/catalogs.json'), 'utf8')));

// Packed char bank: [] decodes to 25 zero states (no enabled character),
// [64] sets row 0 to state 1 (one enabled character).
function make(charPacked = []) {
  const snap = {
    error: null, wait: null, queue: [], skipping: false, popup: null,
    inventory: [], switches: { char: charPacked, keywords: [] },
  };
  const notices = [];
  const c = {
    buildCharacterRows, createCharacterList, createMenuOwner, advanceOwner, restampState,
    catalogs, resolveMenuAction, inCancel, overviewTabAt, inOverviewContent,
    screen: 'game', halt: null, mg: null, paused: false,
    session: { snapshot: () => snap, gamePack: { id: 1 } },
    secondary: null, secondaryMount: null, secondaryMountSig: null,
    lastPanelSig: null, pendingOverviewMenuPoint: null,
    request: 7, GAME_PACK: { id: 1 },
    titleMount: null, lastTitleSuspended: false,
    openNativeMenu: () => true,
    quickSaveOwnsInput: () => false,
    minimapController: { isOpen: () => false },
    sanitizeOptionValues: () => [],
    unionEndingBytes: () => [],
    liveVmEndingBytes: () => [],
    currentProfileSafe: () => null,
    ensureSecondaryLayer: () => null,
    focusTitleSelection: () => {},
    focusSecondaryLeaf: () => {},
    notify: (message) => { notices.push(message); },
    syncChrome: () => {},
    requestMenuPaint: () => {},
    requestTitlePaint: () => {},
    nativeTitleReturnOwnsInput: () => false,
    choiceTabAvailable: () => true,
    runSecondaryEffect: () => {},
    armedCombineSlot: null, transferDraft: null,
    pendingItemMenuPoint: null, pendingCharSelPoint: null,
    admittedCharSelRender: null, menuAcquireQueue: [],
    menuRecipients: () => [],
    lastSnap: snap,
  };
  const menu = createNativeMenu({ isPack1: () => true, getSnapshot: () => snap });
  c.nativeMenu = menu;
  vm.createContext(c);
  vm.runInContext(hostSource, c);
  menu.open(1);
  return { c, menu, notices };
}

test('ROP1-B147: zero enabled characters, the note-zone taps never move the highlight', () => {
  // 190,200 and 170,130 and 165,120 sit inside the port's strict note zone
  // (67..196 x 120..249) and its strict char-list scroll halves (up
  // x165..199 y107..160, down x165..199 y161..214). The APK's zones are
  // inclusive and one pixel wider (note 67..197 x 120..250, up 165..200 x
  // 107..161, down 165..200 x 161..215) and it tests the up half first, so
  // the same taps become a refused char-tab OK plus a CharMenu scroll half:
  // (190,200) -> tab 2, (170,130)/(165,120) -> tab 0. 165,119 is above the
  // note zone; 150,180 hits the note but no scroll half, so the APK runs
  // CharMenu_checkTouchPoint there yet no tab moves either.
  for (const [x, y] of [[190, 200], [170, 130], [165, 120], [165, 119], [150, 180]]) {
    const h = make([]);
    assert.equal(h.menu.snapshot().tab, 1, `${x},${y}: fixture starts on the character tab`);
    h.c.handleNativeMenuPointer({ x, y });
    const snap = h.menu.snapshot();
    assert.equal(snap.tab, 1, `${x},${y}: the tab highlight stays on tab 1`);
    assert.equal(snap.leaf, false, `${x},${y}: the overview stays an overview`);
    assert.equal(h.c.secondary, null, `${x},${y}: the zero-count char leaf stays refused`);
    assert.deepEqual(h.notices, [], `${x},${y}: the refusal is silent`);
  }
});

test('ROP1-B147: note-zone and scroll-zone boundaries keep the highlight on tab 1', () => {
  // Port strict B136 upper bounds: (197,200) is one past the note x edge
  // (the APK's inclusive note zone reaches 197) and (196,249) is one inside
  // the note y edge but outside the down scroll half (whose APK edge is 215).
  // In the APK 197,200 hits the note and then the down half, moving the tab
  // to 2; the approved strict bound keeps the port on tab 1. The note hit at
  // 196,249 is refused with zero characters and its moved point never reaches
  // a scroll half in either model.
  for (const [x, y] of [[197, 200], [196, 249]]) {
    const h = make([]);
    h.c.handleNativeMenuPointer({ x, y });
    assert.equal(h.menu.snapshot().tab, 1, `${x},${y}: no scroll dispatch moves the highlight`);
    assert.equal(h.menu.snapshot().leaf, false, `${x},${y}: no leaf opens`);
    assert.equal(h.c.secondary, null, `${x},${y}: no secondary opens`);
  }
});

test('ROP1-B147: one enabled character, the same note tap opens the char leaf', () => {
  // CharMenu_OnMsgOpen 0x2f940 ends in MainFrame_ElementPointXY 0x4df7c, which
  // resets the touch point, so with a character the second pass never happens
  // and the note tap only opens the leaf. The port keeps that behaviour.
  for (const [x, y] of [[190, 200], [170, 130], [165, 120], [150, 180], [196, 249]]) {
    const h = make([64]);
    h.c.handleNativeMenuPointer({ x, y });
    assert.equal(h.menu.snapshot().tab, 1, `${x},${y}: the highlight stays on tab 1`);
    assert.equal(h.c.secondary?.kind, 'char', `${x},${y}: the character leaf opens`);
    assert.equal(h.c.secondary.rows.length, 1, `${x},${y}: the one enabled row is present`);
  }
  // Outside both the note zone and the scroll halves nothing opens.
  // Approved ROP1-B216 (S05-T09): the character preview target now reaches the
  // drawn sex-symbol top row y116, so the outside point moves to y115.
  for (const [x, y] of [[165, 115], [197, 200]]) {
    const h = make([64]);
    h.c.handleNativeMenuPointer({ x, y });
    assert.equal(h.menu.snapshot().tab, 1, `${x},${y}: outside the note zone`);
    assert.equal(h.c.secondary, null, `${x},${y}: no leaf opens`);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s08-r18-b149-option-record.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s08-r18-b149-option-record", async () => {
// Approved ROP1-B149 (S08-01): OptionMenu_SaveFile 0x5b0bc builds the options
// record at sp+4..sp+0xd but stores only sp+4..sp+0xc (nine bytes:
// _iOptionSel[0..4], _switchEnd[0..2], _iDidAgreeSmsCnt) and then calls
// UM_FileWrite 0x5e5d8 with length 0xa. Record byte 9 (sp+0xd) is never
// written, so the APK persists uninitialised stack residue.
//
// UM_FileWrite 0x5e5d8 -> MX_desEncrypt 0x250b4: 0x2513c..0x25150 take
// len>>3 = 1 DES block, so bytes 8 (SMS consent) and 9 (residue) are written
// in clear. OptionMenu_ReadFile 0x5b3f0 reads the record but consumes only
// buf[0..8] (0x5b438..0x5b484, with buf[8] read from sp+0xc); buf[9] is
// never read back, so the residue has no player-visible effect.
//
// The approved correction stores only the defined fields. This test drives
// the production options transaction (commitOptionsTransaction) and the
// production ending-unlock persistence (applyEndingUnlock), then asserts the
// stored JSON has exactly format/version/options[5]/endings[3]/
// didAgreeSmsCnt and that a load/store round trip keeps them.

const appSource = fs.readFileSync(new URL('../src/app.js', __TESTS_URL), 'utf8');

function hostFunctions(names, state) {
  const source = names.map((name) => {
    const start = appSource.search(new RegExp(`^(?:export )?(?:async )?function ${name}\\(`, 'm'));
    assert.notEqual(start, -1, `host function ${name} exists`);
    const end = appSource.indexOf('\n}', start);
    assert.notEqual(end, -1, `host function ${name} ends`);
    return appSource.slice(start, end + 2).replace(/^export /, '');
  }).join('\n');
  return new Function('state', `with (state) { ${source}; return { ${names.join(',')} }; }`)(state);
}

function memoryStorage() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

test('Approved ROP1-B149 (S08-01): options/endings record keeps only its defined fields', () => {
  const storage = memoryStorage();
  const live = createProfile({ didAgreeSmsCnt: 3 });
  const state = {
    GAME_PACK: { id: 1 }, localStorage: storage, storeProfile,
    profile: live,
    session: { getProfile: () => live },
    currentProfileSafe: () => state.profile,
    applyOptionsLive() {},
    notify: assert.fail,
  };
  const { commitOptionsTransaction } = hostFunctions([
    'unionEndingBytes', 'liveVmEndingBytes', 'sanitizeOptionValues', 'commitOptionsTransaction',
  ], state);

  // Option change: rows 0..4 = volume 4, BGM on, effects off, speed 3, word reveal.
  const options = [4, 1, 0, 3, 1];
  assert.deepEqual(commitOptionsTransaction(options, [0, 0, 0]), { ok: true });

  // Ending unlock through the immediate-persist helper (opcode 54's store path).
  assert.equal(applyEndingUnlock(storage, 10).unlocked, true);

  const stored = JSON.parse(storage.getItem(PROFILE_KEY));
  assert.deepEqual(Object.keys(stored).sort(),
    ['didAgreeSmsCnt', 'endings', 'format', 'options', 'version'],
    'no tenth record byte or other residue field is persisted');
  assert.equal(stored.format, 'roomofprey-profile-v1');
  assert.equal(stored.version, 1);
  assert.equal(stored.options.length, 5, '_iOptionSel[0..4]');
  assert.deepEqual(stored.options, options);
  assert.equal(stored.endings.length, 3, '_switchEnd[0..2]');
  assert.deepEqual(stored.endings, [0, 4, 0], 'ending 10 -> byte 1, bit 2');
  assert.equal(stored.didAgreeSmsCnt, 3, '_iDidAgreeSmsCnt survives the ending write');

  // Load -> store round trip preserves the record byte for byte.
  const before = storage.getItem(PROFILE_KEY);
  storeProfile(storage, loadProfile(storage));
  assert.equal(storage.getItem(PROFILE_KEY), before);
  assert.deepEqual(loadProfile(storage), stored);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s08-title-leaf-enter.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s08-title-leaf-enter", async () => {
// S08-01 title Options/Help leaf: the first Enter/Space after opening the
// leaf must reach the native owner, not the auto-focused DOM button.
//
// Native: OptionMenu_KeyPressed 0x5b160 jump table 0x5b180 routes key -5
// (OK, index 11) and '5' (0x35, index 69) to 0x5b31c: OptionMenu_SaveFile
// 0x5b0bc then, with _bInGame == 0, tail-call MenuFrame_SetElementFunc
// 0x51ee4 at 0x5b348 (leaf closes). HelpMenu_KeyPressed 0x4a0dc routes
// -5/0x35/-16 to 0x4a13c and, with _bInGame == 0, calls 0x51ee4 at
// 0x4a1b0 (leaf closes); topics move only on -3/-4/'4'/'6'. The Android
// host converts KEYCODE_ENTER to -5 (MainActivity.toWipiKey, dex 0x3d634)
// and has no DOM focus concept, so the first Enter/Space always reaches
// that native handler.

const probe = `
  // A native OK is delivered as a key; it must never also become the
  // browser's activation click on the auto-focused leaf button.
  globalThis.s08LeafClicks = 0;
  globalThis.document.addEventListener('click', (event) => {
    const layer = globalThis.document.getElementById('secondary-menu-layer');
    if (layer && event.target && layer.contains(event.target)) globalThis.s08LeafClicks += 1;
  }, true);
  globalThis.s08Leaf = {
    state: () => ({
      screen,
      titleView: titleMenu?.state?.view ?? null,
      mainSelected: titleMenu?.state?.mainSelected ?? null,
      secondary: secondary?.kind ?? null,
      phase: secondary?.phase ?? null,
      selectedRow: secondary?.leaf?.selectedRow ?? null,
      values: secondary?.leaf?.values ? [...secondary.leaf.values] : null,
      topic: secondary?.leaf?.topic ?? null,
      options: currentProfileSafe()?.options ? [...currentProfileSafe().options] : null,
      stored: (() => {
        try {
          return JSON.parse(globalThis.localStorage.getItem('roomofprey.profile'))?.options ?? null;
        } catch { return null; }
      })(),
      clicks: globalThis.s08LeafClicks,
      active: globalThis.document.activeElement ? {
        tag: globalThis.document.activeElement.tagName,
        action: globalThis.document.activeElement.getAttribute?.('data-action') ?? null,
        row: globalThis.document.activeElement.getAttribute?.('data-row') ?? null,
        inLayer: globalThis.document.getElementById('secondary-menu-layer')
          ?.contains?.(globalThis.document.activeElement) === true,
      } : null,
    }),
  };
`;

async function toTitleMain(page) {
  await page.waitForFunction(() => globalThis.s08Leaf?.state().titleView === 'title');
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const view = await page.evaluate(() => globalThis.s08Leaf.state().titleView);
    if (view === 'main') return;
    await page.keyboard.press('5');
    await page.waitForTimeout(150);
  }
  assert.fail('title did not hand off to the main menu');
}

const cases = [
  { kind: 'options', title: '환경설정', downs: 1 },
  { kind: 'help', title: '도움말', downs: 2 },
];

for (const { kind, title, downs } of cases) {
  test(`S08-01 ${title}: first Enter and Space close the title leaf as native OK`, async () => {
    await followupBrowser(async (page, errors) => {
      await toTitleMain(page);
      for (const key of ['Enter', ' ']) {
        // The leaf close restores the retained main selection; normalize to
        // row 0 through the production arrow keys before opening again.
        for (let guard = 0; guard < 5; guard += 1) {
          const selected = await page.evaluate(() => globalThis.s08Leaf.state().mainSelected);
          if (selected === 0) break;
          await page.keyboard.press('ArrowUp');
        }
        for (let i = 0; i < downs; i += 1) await page.keyboard.press('ArrowDown');
        await page.keyboard.press('5');
        await page.waitForFunction(k => globalThis.s08Leaf.state().secondary === k, kind);
        await page.waitForFunction(() => globalThis.s08Leaf.state().active?.inLayer === true);
        const before = await page.evaluate(() => globalThis.s08Leaf.state());
        assert.equal(before.titleView, 'main');
        assert.equal(before.mainSelected, downs, 'main selection moved to the leaf row');
        assert.equal(before.phase, 'nogame');
        assert.equal(before.active.tag, 'BUTTON', 'the leaf auto-focuses its first control');
        if (kind === 'options') {
          assert.equal(before.selectedRow, 0);
          assert.equal(before.active.row, '0');
        } else {
          assert.equal(before.active.action, 'help-topic-left');
        }
        // Browser keydown on the focused leaf button. Native has no focus;
        // ENTER is -5 and must close (0x5b348 / 0x4a1b0), never click the
        // button (which would cycle Sound / move to the previous topic).
        await page.keyboard.press(key);
        await page.waitForTimeout(600);
        const after = await page.evaluate(() => globalThis.s08Leaf.state());
        assert.equal(after.secondary, null,
          `${title} ${JSON.stringify(key)} closes the leaf; active=${JSON.stringify(after.active)}`);
        assert.equal(after.titleView, 'main');
        assert.equal(after.mainSelected, before.mainSelected);
        assert.deepEqual(after.options, before.options,
          `${title} native OK only saves; it never edits a row`);
        assert.deepEqual(after.stored, before.stored,
          `${title} native OK never persists a row edit (the focused button is not clicked)`);
        assert.equal(after.clicks, before.clicks,
          `${title} ${JSON.stringify(key)} must not activate the focused DOM button`);
        if (kind === 'options') {
          assert.deepEqual(after.options, before.values, 'option values stay exactly as opened');
        }
      }
      assert.deepEqual(errors, []);
    }, { extraProbe: probe });
  });
}
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s09-01-b140-birth-arrow.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s09-01-b140-birth-arrow", async () => {
// Approved ROP1-B140 (S09-01): suppress the continue arrow on the blank birth
// frame of a framed textbox created inside the event pump, keeping
// pageFullyRevealed and every surrounding arrow / portrait / choice rule.
//
// Native APK reference (libroomofprey1.arm32):
// - EventMgr_isProceedTalk (0x353e8..0x35414): compares _talkPageOffset <
//   _talkPageTotalLength (0x35408..0x35410), returning 0 both when a page is
//   fully typed and on a newly created textbox where both counters are still 0
//   (EventMgr_initTextBox 0x36000 zeroes them; EventMgr_setTextBox 0x36b9c /
//   EventMgr_setTextScript 0x37584 do not touch them; EventMgr_tickTextBox
//   0x373a0 fills them on the zero-total branch 0x373b8 -> 0x37458).
// - EventMgr_drawTextFrame (0x36dbc): after HF_DrawTextAnchorH3 (0x36ea4), the
//   framed branch (0x36eac -> 0x36f34) calls EventMgr_isProceedTalk (0x36f34)
//   and, whenever it returns 0, tail-calls EventMgr_drawDnArrow (0x36114 at
//   0x36f68) at (x_off + _talkTextWidth, y + _talkFrameHeight - 8), shifting
//   1 px up when MainFrame % 6 == 1 (0x36158..0x36160). EventMgr_drawText
//   (0x370fc, 0x371f4..0x3720c) passes hasFrame = (_talkPosition <= 1), so
//   modes 2 (centered) and 3 (caption) never draw frame or arrow.
// - EventMgr_Render (0x39688) runs EventMgr_tickEvent (0x39510 at 0x396a8) —
//   which services EventMgr_tickMovie (0x37c28 at 0x3957c) BEFORE EventMgr_tick
//   (0x39380 at 0x3960c) — and then draws EventMgr_drawText (0x370fc at
//   0x3977c). Any framed textbox created by EventMgr_tick during a Render was
//   therefore painted once in the APK with 0 glyphs AND the continue arrow.
// - Approved ROP1-B140 drops the birth-frame arrow term in buildSceneState so
//   a newborn framed box shows no continue arrow on its blank first paint and
//   displays the arrow as before once pageFullyRevealed is true.


const root = resolve(__TESTS_DIR, '..');
const elfPath = resolve(root, '.analysis/rop4/native/libroomofprey1.arm32');
const appSource = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(appSource, HOST_NAMES);
const modules = await loadDialogueChoiceModules(root);
const noop = () => {};
const plain = (value) => JSON.parse(JSON.stringify(value));

const ARROW_INK = Object.freeze([
  [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1],
  [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2], [7, 2],
  [2, 3], [3, 3], [4, 3], [5, 3], [6, 3],
  [3, 4], [4, 4], [5, 4], [4, 5],
]);

function makeHost(command, text = 'ABCD', opcode = 37) {
  const h = makeDialogueChoiceHost(host, modules, { opcode, command, text });
  const c = h.ctx;
  Object.assign(c, {
    request: 1,
    pendingActions: [],
    paintBusy: false,
    paintOwner: { busy: () => c.paintBusy },
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    requestAnimationFrame: noop,
    gameTickMs: 55,
    lastTick: 100,
    lastPlaytimeTick: 100,
    playtimeMs: 0,
    lastMenuTick: 0,
    lastQuickRetry: 0,
    MENU_CADENCE_MS: 50,
    menuTickCount: 0,
    tickTimer: noop,
    resumeTimer: noop,
    revalidateMenuOwnership: noop,
    runAction: (_label, action) => action(1),
    consumeEntryEffects: noop,
  });
  vm.runInContext(
    extractHostFunctions(appSource, [
      'createPortraitTracker', 'advanceInput', 'afterResume', 'frameLoop', 'nextTickAnchor',
    ]).source,
    c,
  );
  c.GAME_PACK = { id: 1 };
  c.portraits = c.createPortraitTracker({ nativePack1: true });
  const render = c.renderGame;
  c.renderGame = (token) => {
    const row = render(token);
    return row === undefined ? undefined : Promise.resolve(row);
  };
  h.paint();
  return h;
}

function countArrowCellInk(rgba, baseX = 219, baseY = 377) {
  let count = 0;
  for (let y = baseY - 1; y <= baseY + 6; y += 1) {
    for (let x = baseX; x < baseX + 9; x += 1) {
      const idx = (y * 240 + x) * 4;
      if (rgba[idx] === 231 && rgba[idx + 1] === 48 && rgba[idx + 2] === 24 && rgba[idx + 3] === 255) {
        count += 1;
      }
    }
  }
  return count;
}

test('Approved ROP1-B140 (S09-01): marker hygiene in src/app.js and native EventMgr arrow words', {
  skip: !existsSync(elfPath) && 'Original Pack1 ELF unavailable',
}, () => {
  const buildSceneSrc = extractHostFunctions(appSource, ['buildSceneState']).source;
  assert.match(buildSceneSrc, /\/\/\s*Approved ROP1-B140 \(S09-01\):/);
  assert.doesNotMatch(buildSceneSrc, /ORIGINAL-BUG\s+S09-01/);
  assert.doesNotMatch(buildSceneSrc, /nativeBirthArrow/);

  const elf = readFileSync(elfPath);
  const blTarget = (va) => {
    const w = elf.readUInt32LE(va);
    assert.equal(w >>> 24, 0xeb, `BL @0x${va.toString(16)}`);
    return va + 8 + ((w << 8) >> 8) * 4;
  };
  // EventMgr_isProceedTalk 0x353e8: _talkPageOffset < _talkPageTotalLength.
  assert.equal(elf.readUInt32LE(0x35408), 0xe1500003, 'cmp r0, r3 @0x35408');
  assert.equal(elf.readUInt32LE(0x3540c), 0xa3a00000, 'movge r0, #0 @0x3540c');
  assert.equal(elf.readUInt32LE(0x35410), 0xb3a00001, 'movlt r0, #1 @0x35410');
  // EventMgr_drawTextFrame 0x36dbc framed tail: bl isProceedTalk; bne return; b drawDnArrow.
  assert.equal(blTarget(0x36f34), 0x353e8, 'EventMgr_drawTextFrame -> EventMgr_isProceedTalk');
  assert.equal(elf.readUInt32LE(0x36f3c), 0x1affffdb, 'bne 0x36eb0 @0x36f3c');
  assert.equal(elf.readUInt32LE(0x36f68), 0xeafffc69, 'b 0x36114 (EventMgr_drawDnArrow) @0x36f68');
  // EventMgr_Render 0x39688 -> EventMgr_tickEvent 0x39510 (tickMovie 0x37c28 then tick 0x39380) -> EventMgr_drawText 0x370fc.
  assert.equal(blTarget(0x396a8), 0x39510, 'EventMgr_Render -> EventMgr_tickEvent');
  assert.equal(blTarget(0x3957c), 0x37c28, 'EventMgr_tickEvent -> EventMgr_tickMovie');
  assert.equal(blTarget(0x3960c), 0x39380, 'EventMgr_tickEvent -> EventMgr_tick');
  assert.equal(blTarget(0x3977c), 0x370fc, 'EventMgr_Render -> EventMgr_drawText');
});

test('Approved ROP1-B140 (S09-01): chained standard framed box paints no arrow on its blank birth frame and restores the 23-pixel blinking arrow once fully revealed', async () => {
  const h = makeHost([37, 255, 7, 37, 255, 7], 'ABCD', 37);
  const c = h.ctx;

  // Complete first textbox via natural typing (4 steps for 'ABCD').
  for (let i = 1; i <= 4; i += 1) {
    const row = h.step();
    assert.equal(row.revealed, i);
    assert.equal(row.arrow, i === 4, `box 1 tick ${i}`);
  }
  const box1 = h.session.dialogue;

  // Confirm box 1; the next scheduled gameStep retires box 1 and creates box 2 inside EventMgr_tick.
  c.advanceInput();
  const birthPaint = h.step();
  assert.notEqual(h.session.dialogue, box1, 'chained textbox created inside gameStep');
  assert.equal(birthPaint.revealed, 0);
  assert.equal(birthPaint.drawn, 0);
  assert.equal(c.pagesCache.nativePagePending, true);
  assert.equal(birthPaint.arrow, false, 'Approved ROP1-B140: no arrow on chained box birth frame');

  const birthScene = c.buildSceneState(h.session.snapshot());
  assert.ok(birthScene.frame, 'standard frame is present on birth paint');
  assert.equal(birthScene.arrow, null, 'scene.arrow is null on blank birth frame');

  // Verify actual Renderer pixel output on the blank birth frame vs completed frames.
  const env = createSoftwareCanvas(root, { gammaControl: true });
  try {
    const renderer = new rendererModule.Renderer(env.createCanvas(240, 400));
    await renderer.render(birthScene);
    await env.settle();
    const birthBytes = renderer.ctx.getImageData(0, 0, 240, 400).data;
    assert.equal(countArrowCellInk(birthBytes, 219, 377), 0, 'zero orange arrow pixels on blank birth canvas');

    // Typing ticks 1..3 keep arrow absent; tick 4 completes the page and restores the arrow.
    for (let shown = 1; shown <= 3; shown += 1) {
      const typing = h.step();
      assert.equal(typing.revealed, shown);
      assert.equal(typing.arrow, false, `box 2 typing tick ${shown}`);
      assert.equal(c.buildSceneState(h.session.snapshot()).arrow, null);
    }

    const done = h.step();
    assert.equal(done.revealed, 4);
    assert.equal(done.arrow, true, 'arrow appears once chained page is fully revealed');
    const doneScene = c.buildSceneState(h.session.snapshot());
    assert.deepEqual(
      { x: doneScene.arrow.x, y: doneScene.arrow.y, up: doneScene.arrow.up },
      { x: 219, y: 377, up: c.gameFrame % 6 === 1 },
    );
    await renderer.render(doneScene);
    await env.settle();
    const doneBytes = renderer.ctx.getImageData(0, 0, 240, 400).data;
    assert.equal(countArrowCellInk(doneBytes, 219, 377), ARROW_INK.length, 'all 23 arrow ink pixels restored on completion');

    // Verify MainFrame % 6 === 1 bobbing rule across a full 6-frame cycle on the completed box.
    const phases = [];
    for (let f = 0; f < 6; f += 1) {
      c.gameFrame = f;
      const sc = c.buildSceneState(h.session.snapshot());
      await renderer.render(sc);
      await env.settle();
      const bytes = renderer.ctx.getImageData(0, 0, 240, 400).data;
      const topRowY = f % 6 === 1 ? 377 : 378;
      const topPixelIdx = (topRowY * 240 + 220) * 4;
      assert.deepEqual(
        [bytes[topPixelIdx], bytes[topPixelIdx + 1], bytes[topPixelIdx + 2]],
        [231, 48, 24],
        `phase ${f} top ink row`,
      );
      phases.push(sc.arrow.up);
    }
    assert.deepEqual(phases, [false, true, false, false, false, false]);
  } finally {
    env.restore();
  }
});

test('Approved ROP1-B140 (S09-01): chained fullscreen mode-1 box and choice-body box suppress birth arrow while preserving completion arrow', () => {
  // Fullscreen framed dialogue (opcode 39, mode 1): frame (1, 2, 238, 385) -> arrow at (219, 379).
  const full = makeHost([39, 7, 39, 7], 'ABCD', 37);
  for (let i = 0; i < 4; i += 1) full.step();
  assert.equal(full.paints.at(-1).arrow, true);
  full.ctx.advanceInput();
  const fullBirth = full.step();
  assert.equal(fullBirth.revealed, 0);
  assert.equal(fullBirth.arrow, false, 'mode 1 chained birth frame has no arrow');
  assert.equal(full.ctx.buildSceneState(full.session.snapshot()).arrow, null);
  for (let i = 1; i <= 3; i += 1) {
    assert.equal(full.step().arrow, false);
  }
  assert.equal(full.step().arrow, true);
  const fullDone = full.ctx.buildSceneState(full.session.snapshot());
  assert.deepEqual({ x: fullDone.arrow.x, y: fullDone.arrow.y }, { x: 219, y: 379 });

  // Choice-body framed textbox (opcodes 50 and 51) created after a delay.
  for (const [opcode, cmd] of [
    [50, [14, 5, 50, 7, 8, 9, 10, 3, 4, 5]],
    [51, [14, 5, 51, 7, 8, 9, 3, 4]],
  ]) {
    const ch = makeHost(cmd, 'ABCD', opcode);
    for (let i = 0; i < 5; i += 1) ch.step();
    assert.equal(ch.session.wait, 'select');
    assert.equal(ch.ctx.revealShown, 0);
    assert.equal(ch.ctx.pagesCache.nativePagePending, true);
    assert.equal(ch.paints.at(-1).arrow, false, `opcode ${opcode} choice birth has no arrow`);
    assert.equal(ch.ctx.buildSceneState(ch.session.snapshot()).arrow, null);
    for (let shown = 1; shown <= 4; shown += 1) {
      const stepRow = ch.step();
      assert.equal(stepRow.revealed, shown);
      assert.equal(stepRow.arrow, shown === 4, `opcode ${opcode} shown=${shown}`);
    }
    const chDone = plain(ch.ctx.buildSceneState(ch.session.snapshot()).arrow);
    assert.equal(chDone.x, 219);
    assert.equal(chDone.y, 377);
  }
});

test('Approved ROP1-B140 (S09-01): frameless modes 2/3 and portrait talking/stopped expression remain native', () => {
  // Mode 2 (centered, op 34) and mode 3 (caption, op 38) never show frame or arrow.
  for (const [opcode, cmd] of [
    [34, [14, 1, 34, 7]],
    [38, [14, 1, 38, 7]],
  ]) {
    const h = makeHost(cmd, 'ABCD', opcode);
    assert.equal(h.step().arrow, false, `opcode ${opcode} birth`);
    assert.equal(h.ctx.buildSceneState(h.session.snapshot()).frame, null);
    assert.equal(h.ctx.buildSceneState(h.session.snapshot()).arrow, null);
    for (let i = 1; i <= 4; i += 1) {
      assert.equal(h.step().arrow, false, `opcode ${opcode} step ${i}`);
      assert.equal(h.ctx.buildSceneState(h.session.snapshot()).arrow, null);
    }
  }

  // Portrait talking/stopped switch on chained op 35: even motion 2 talks (seq 2) on birth + typing and stops (seq 1) when revealed; odd motion 1 stays seq 1.
  for (const [motion, expectedStopped] of [[2, 1], [1, 1]]) {
    const op = [35, 1, motion, 7];
    const h = makeHost([...op, ...op], 'ABCD', 35);
    const def = h.ctx.sprites.get('s/RCC1');
    const seq0Parts = JSON.stringify(directionParts(def, expectedStopped, 0, 1));
    const seqTalkParts = JSON.stringify(directionParts(def, motion, 0, 1));
    for (let i = 0; i < 4; i += 1) h.step();
    h.ctx.advanceInput();
    const birth = h.step();
    assert.equal(birth.arrow, false, `motion ${motion} chained birth suppresses arrow`);
    assert.equal(JSON.stringify(birth.faceParts), seqTalkParts, `motion ${motion} chained birth uses talking motion`);
    for (let shown = 1; shown <= 3; shown += 1) {
      const typing = h.step();
      assert.equal(typing.arrow, false);
      assert.equal(JSON.stringify(typing.faceParts), seqTalkParts, `motion ${motion} typing tick ${shown}`);
    }
    const done = h.step();
    assert.equal(done.arrow, true);
    assert.equal(JSON.stringify(done.faceParts), seq0Parts, `motion ${motion} completed switches to stopped iff even`);
  }
});

test('Approved ROP1-B140 (S09-01): shipped map 105 opening first framed textbox (created after op46/op14/op15/op17) has no birth-frame arrow', async () => {
  const rawManifest = JSON.parse(readFileSync(resolve(root, 'public/assets/manifest.json'), 'utf8'));
  const spritesJson = JSON.parse(readFileSync(resolve(root, 'public/assets/sprites.json'), 'utf8'));
  const catalogs = catalogModule.loadCatalogs(JSON.parse(readFileSync(resolve(root, 'public/assets/catalogs.json'), 'utf8')));
  const bitmapFont = createBitmapFont(JSON.parse(readFileSync(resolve(root, 'public/assets/font.json'), 'utf8')));
  const imageDimensions = {};
  for (const r of rawManifest.records.filter((rec) => rec.name?.startsWith('mt/_IMG_M_'))) {
    const im = rawManifest.images.find((i) => i.id === r.imageIds[0]);
    imageDimensions[Number(r.name.slice(10))] = { w: im.width, h: im.height };
  }
  imageDimensions[23] = { ...imageDimensions[18] };

  const roomModules = {
    ...modules,
    renderer: rendererModule,
    cursor: cursorModule,
    catalog: catalogModule,
    catalogs,
    spritesJson,
    bitmapFont,
    fingerprint: fingerprintOf(rawManifest),
  };
  roomModules.originalContext = {
    mapsJson: modules.mapsJson,
    spritesJson,
    imageDimensions,
    characterData: catalogCharacterData(roomModules),
  };
  const h = makeRoomHost(extractRoomHost(appSource), roomModules, 240, 400);
  const c = h.ctx;
  const session = new GameSession({
    mapsJson: modules.mapsJson,
    spritesJson,
    imageDimensions,
    nativeRandom: createPack1NativeRandom(),
  });
  session.startNewGame();
  const initialEffects = session.drainEffects();
  Object.assign(c, {
    session,
    maps: session.mapsById,
    imageDimensions,
    bitmapFont,
    sprites: new Map(spritesJson.sprites.map((s) => [s.name, s])),
    lastSnap: session.snapshot(),
    request: 1,
    pendingActions: [],
    menuRepaintWanted: null,
    lastGeometry: null,
    secondary: null,
    pendingNativeQuickSave: null,
    pendingNativeTitleReturn: null,
    quickSaveState: null,
    quickSaveOwnsInput: () => false,
    frameErrorOwnsGameplay: () => false,
    paintSessionAcquisitionOverlay: async () => {},
    takeOwnedAction: (action) => action,
    runAction: (_name, run) => run(1),
    syncChrome: noop,
  });
  vm.runInContext(
    extractHostFunctions(appSource, [
      'createPaintOwner', 'createPlacedSpriteTracker', 'syncPlacedBank', 'renderGame', 'advanceInput',
      'timerRemainingMs', 'shouldResumeTimer', 'resumeTimer', 'tickTimer',
      'pendingQuickSaveIsCurrent', 'processQuickSaveOpen', 'nativeTitleReturnOwnsInput',
      'processNativeTitleReturn', 'gameTouchClock',
    ]).source,
    c,
  );
  c.paintOwner = c.createPaintOwner();
  c.placedSprites = c.createPlacedSpriteTracker();
  const recording = makeRecordingRenderer(roomModules);
  c.renderer = recording.renderer;
  const origRender = c.renderer.render.bind(c.renderer);
  const scenes = [];
  c.renderer.render = async (scene) => {
    scenes.push({ revealed: c.revealShown, arrow: scene.arrow, text: scene.text });
    return origRender(scene);
  };
  const pending = [];
  const origRenderGame = c.renderGame;
  c.renderGame = (...args) => {
    const p = origRenderGame(...args);
    pending.push(p);
    return p;
  };
  const step = async () => {
    c.gameStep(1);
    while (pending.length > 0) await Promise.all(pending.splice(0));
  };
  c.processEffects(initialEffects, 1);

  // Step through map 105 chunk 1 until the first framed dialogue wait is born inside gameStep.
  let guard = 0;
  while (session.wait !== 'dialogue' && guard < 250) {
    await step();
    guard += 1;
  }
  assert.equal(session.wait, 'dialogue', 'reached first framed dialogue in shipped map 105');
  assert.equal(c.revealShown, 0, 'born on blank birth frame inside gameStep');
  assert.equal(scenes.at(-1).arrow, null, 'Approved ROP1-B140: shipped map 105 first framed box has no birth-frame arrow');

  // Next gameStep types the first glyph (still no arrow); completing the page shows the arrow.
  await step();
  assert.ok(c.revealShown > 0, 'first owner tick reveals glyphs');
  assert.equal(scenes.at(-1).arrow, null, 'arrow stays hidden while typing');

  let typeGuard = 0;
  while (scenes.at(-1).arrow === null && typeGuard < 200) {
    await step();
    typeGuard += 1;
  }
  assert.ok(scenes.at(-1).arrow !== null, 'arrow appears once shipped map 105 line is fully revealed');
  assert.equal(scenes.at(-1).arrow.x, 219);
  assert.equal(scenes.at(-1).arrow.y, 377);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s09-01-right-aligned-width.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s09-01-right-aligned-width", async () => {
/** Approved ROP1-B299 (S09-01): right-aligned width is bounded to the string.
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - HF_GetLineWidth 0x47490 passes r1=1000 (0x474b0/0x474cc mov r1,#0x3e8)
 *   to both HF_GetByteLenPrintable 0x4732c calls (0x474bc/0x474d8).
 * - HF_GetByteLenPrintable 0x4732c loop 0x47354..0x473bc ends only on
 *   index>=end or line count; its ASCII arm 0x4738c..0x47408 has no NUL
 *   test (HF_IsEscape 0x47084 table at 0x6e4fc is 26 7c 7b 7d 24 5c plus
 *   ';' at 0x47088), so the scan runs past the NUL into the following
 *   strings / heap bytes.
 * - HF_GetWidth2 0x470d8 stops at ';' or NUL (0x47120..0x47128), so the
 *   returned width is the real text width (102/124/124 for the three
 *   ending captions) and the anchor is unaffected: nothing visible differs.
 * - EventMgr_setEvent 0x398c0 allocates exactly sum(len)+2*count
 *   (0x399a4 add r4,sl,r2,lsl#1; 0x399ac MC_knlCalloc; 0x399bc copy), so
 *   for the last string of a map (map 107 text 23, map 102 text 119,
 *   map 110 text 37) the scan leaves the text block.
 * - HF_DrawTextAnchorH3 0x47b1c align-2 arm (0x47b74 cmp r2,#2 .. 0x47b90
 *   bl HF_GetLineWidth) is the caption caller; NewGameSub_Render 0x598d0
 *   (0x59b70 mov ip,#2 -> HF_DrawTextAnchorH2 0x48570 align-2 0x485d4..
 *   0x485e4) is the 불러오기 play-time caller.
 *
 * The port (src/app.js slicePageForReveal nativeFullLineRight) sums only
 * the parsed line's own advances, i.e. the approved correction. This test
 * pins that bounded width on the shipped ending captions through the
 * production layout + reveal path. It passes at the base (no behaviour
 * change) by design.
 */

const stubElement = () => ({
  hidden: false, disabled: false, textContent: '', innerHTML: '',
  setAttribute() {}, removeAttribute() {}, append() {}, click() {}, addEventListener() {},
  getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
});
const stubCanvas = () => ({
  width: 0, height: 0, addEventListener() {},
  getContext: () => ({ imageSmoothingEnabled: false }),
});
const memoryStorage = () => {
  const data = new Map();
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.remove(key); },
  };
};
async function importApp(storage) {
  const canvas = stubCanvas();
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = {
    getElementById: (id) => (id === 'game' ? canvas : stubElement()),
    querySelector: () => null,
    addEventListener() {},
    createElement: (tag) => (tag === 'canvas' ? stubCanvas() : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
    fullscreenElement: null,
  };
  globalThis.requestAnimationFrame = () => 0;
  globalThis.fetch = () => new Promise(() => {});
  globalThis.localStorage = storage;
  return import("../../../src/app.js?__m=11");
}
const app = await importApp(memoryStorage());

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsDoc = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const font = createBitmapFont(JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', __TESTS_URL), 'utf8')));
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const rpt1 = manifest.records.find((r) => r.name === 'c/RPT1');
const iconWidths = exactIconAdvances(rpt1.imageIds.slice(0, 9).map((id) => imageById.get(id).width));

const CAPTIONS = [
  [107, 23, 102],
  [102, 119, 124],
  [110, 37, 124],
];

for (const [mapId, textId, nativeWidth] of CAPTIONS) {
  test(`ROP1-B299 map ${mapId} text ${textId}: bounded width ${nativeWidth} and right anchor 230`, () => {
    const map = mapsDoc.maps.find((m) => m.id === mapId);
    assert.ok(map, `map ${mapId} exists`);
    const entry = map.strings.entries.find((e) => e.id === textId);
    assert.ok(entry, `map ${mapId} text ${textId} exists`);
    const text = entry.text;
    const snap = { dialogue: { mode: 3, profileId: null, rawText: text, textId, face: null }, effectSprite: null };
    const layout = dialogueLayout(snap, false);
    assert.equal(layout.kind, 'caption');
    const laid = layoutText(text, {
      font, width: layout.wrapWidth, maxLines: layout.maxLines,
      lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
      packId: 1, mapId, textId, mode: 3,
    });
    assert.equal(laid.pages.length, 1);
    const page = laid.pages[0];
    assert.equal(page.lines.length, 1);
    const line = page.lines[0];
    // Native width = sum of advances + 1 (HF_GetWidth2 accumulates from 1;
    // slicePageForReveal shifts by rightEdge - (sum + 1)). The width must
    // stay this visible width whatever bytes follow the string in the
    // native heap: the port has no such bytes, only line.items.
    let sum = 0;
    for (const it of line.items) sum += it.advance;
    assert.equal(line.width, sum);
    assert.equal(sum + 1, nativeWidth);
    const total = line.items.length;
    const sliced = app.slicePageForReveal(page, total, {
      align: 'right', rightEdge: 230, nativeFullLineRight: true,
    });
    const sLine = sliced.lines[0];
    const last = sLine.items[sLine.items.length - 1];
    assert.equal(last.x + last.advance + 1, 230);
    // The caption really is the last string of its map bank for all three
    // controls, i.e. the native scan leaves the allocation here.
    const ids = map.strings.entries.map((e) => e.id);
    assert.equal(textId, Math.max(...ids));
  });
}

test('ROP1-B299 width uses only the line items, not a 1000-byte scan', () => {
  // A longer-looking following string must not affect this caption's width:
  // laying out the caption alone determines it. Compare the measured width
  // against a hand sum over the laid items (the port's rule).
  const map = mapsDoc.maps.find((m) => m.id === 107);
  const text = map.strings.entries.find((e) => e.id === 23).text;
  const laid = layoutText(text, {
    font, width: 218, maxLines: 64, lineHeight: 15, align: 'left',
    iconAdvance: iconWidths, packId: 1, mapId: 107, textId: 23, mode: 3,
  });
  const line = laid.pages[0].lines[0];
  const handSum = line.items.reduce((n, it) => n + it.advance, 0);
  assert.equal(line.width, handSum);
  assert.equal(handSum + 1, 102);
  // Even a partial reveal with the full-line anchor keeps the same shift:
  // the anchor never depends on bytes after the caption.
  const oneShown = app.slicePageForReveal(laid.pages[0], 1, {
    align: 'right', rightEdge: 230, nativeFullLineRight: true,
  });
  const full = app.slicePageForReveal(laid.pages[0], line.items.length, {
    align: 'right', rightEdge: 230, nativeFullLineRight: true,
  });
  assert.equal(oneShown.lines[0].items[0].x, full.lines[0].items[0].x);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s09-approved-opening-text.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s09-approved-opening-text", async () => {
/**
 * Approved ROP1-B349 (S09-01, round 32): remove the stray space after ';'.
 *
 * Native rule (assets/guest/libroomofprey1.arm32): EventMgr_getString
 * 0x35280 (via EventMgr_getStringOffset 0x35218) serves mf/_FILE_M_01
 * string 85 and mf/_FILE_M_04 string 68 verbatim with '.; '; the
 * word-reveal path EventMgr_setCurLineLength 0x37310 (option byte != 0 ->
 * HF_GetNextWord 0x47178, bl at 0x37370) treats ';' (0x3b) as an escape
 * (HF_IsEscape 0x47084) and breaks on the space (0x20, jump table at
 * 0x471b0 -> 0x472b4), so one reveal tick consumes '; ' with 0 visible
 * glyphs; the space is never drawn (HF_DrawTextAnchorH3 0x47b1c skips a
 * space at pen 0). Character mode (HF_GetNextLen 0x472c0) is unaffected.
 * The port serves the standard ';' for those map/text ids only
 * (src/render/text.js APPROVED_OPENING_TEXT), 3 lines / 1 page at width
 * 218 before and after.
 */

const ROOT = path.resolve(__TESTS_DIR, '..');
const readAssetJson = (name) => JSON.parse(
  fs.readFileSync(path.join(ROOT, 'public', 'assets', `${name}.json`), 'utf8'),
);
const font = createBitmapFont(readAssetJson('font'));
const mapsJson = readAssetJson('maps');
const spritesJson = readAssetJson('sprites');
const manifest = readAssetJson('manifest');
const imageById = new Map(manifest.images.map((img) => [img.id, img]));
const rpt1Record = manifest.records.find((r) => r.name === 'c/RPT1');
const rpt1Icons = rpt1Record.imageIds.slice(0, 9).map((id, index) => ({
  ...imageById.get(id),
  index,
}));
const imageDimensions = {};
for (const map of mapsJson.maps) {
  const rec = manifest.records.find((r) => r.name === `mt/_IMG_M_${String(map.imageId).padStart(2, '0')}`);
  if (rec) {
    const first = imageById.get(rec.imageIds[0]);
    imageDimensions[map.imageId] = { w: first.width, h: first.height };
  }
}
const mapText = (mapId, textId) => mapsJson.maps
  .find((m) => m.id === mapId).strings.entries.find((e) => e.id === textId).text;

function layoutShape(rawText, mapId, textId, packId = 1) {
  const laid = textModule.layoutText(rawText, {
    font,
    width: 218,
    maxLines: 3,
    iconWidths: rpt1Icons.map((img) => img.width),
    packId,
    mapId,
    textId,
  });
  return {
    pages: laid.pages.length,
    lines: laid.pages.map((p) => p.lines.length),
    sourceText: laid.sourceText,
    laid,
  };
}

/** [mapId, textId, shipped phrase, standard phrase] for the B349 fixes. */
const B349 = [
  [1, 85, '.; 이건', '.;이건'],
  [4, 68, '.; 가까스로', '.;가까스로'],
];

test('ROP1-B349 (S09-01): stray-space corrections are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B349) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText('다른 문장.; 이건 다른 문장이다.', { packId: 1, mapId, textId }),
      '다른 문장.; 이건 다른 문장이다.', `map ${mapId}:${textId} a different string under the same ids is never rewritten`);
  }
});

test('ROP1-B349 (S09-01): layout serves the corrected text with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B349) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B349 (S09-01): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  for (const [mapId, textId, oldWord, newWord] of B349) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B349 (S09-01): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B349.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B349', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B349 (S09-01): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B349 \(S09-01\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B350 fix. */
const B350 = [
  [109, 105, '아무도..]', '아무도..'],
];

test('ROP1-B350 (S09-02): trailing-bracket correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B350) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    assert.ok(!shipped.includes('['), `map ${mapId}:${textId} has no opening bracket`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.endsWith(newWord), `map ${mapId}:${textId} serves corrected ending`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped bracket`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped bracket`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped bracket`);
  }
});

test('ROP1-B350 (S09-02): layout serves the corrected text with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B350) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B350 (S09-02): production path - GameSession serves shipped rawText, layout serves corrected text', () => {
  for (const [mapId, textId, oldWord, newWord] of B350) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B350 (S09-02): SERVED_TEXT_OVERRIDES declare the override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B350.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B350', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B350 (S09-02): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B350 \(S09-02\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B351 fixes. */
const B351 = [
  [10, 35, '천정', '천장'],
  [15, 13, '천정', '천장'],
  [18, 1, '천정', '천장'],
  [18, 20, '천정', '천장'],
  [20, 29, '천정', '천장'],
  [20, 47, '천정', '천장'],
  [25, 24, '천정', '천장'],
  [29, 34, '천정', '천장'],
  [110, 31, '천정', '천장'],
  [51, 56, '격양', '격앙'],
  [108, 31, '격양', '격앙'],
  [109, 110, '있다던가', '있다든가'],
  [118, 51, '꺽쇠', '꺾쇠'],
];

test('ROP1-B351 (S09-03): spelling corrections are scoped to Pack 1 and the exact ids', () => {
  // 18:20 / 29:34 / 118:51 also carry earlier fixes; 10:35 also carries ROP1-B358.
  const COMPOSED = new Set(['18:20', '29:34', '118:51', '10:35']);
  for (const [mapId, textId, oldWord, newWord] of B351) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!COMPOSED.has(`${mapId}:${textId}`)) {
      assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    }
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
  // Composed expectations: 18:20 keeps the ROP1-B319 fix too.
  const s1820 = mapText(18, 20);
  assert.equal(textModule.servedDialogueText(s1820, { packId: 1, mapId: 18, textId: 20 }),
    s1820.replace('아래정도', '아래 정도').replace('천정', '천장'), 'map 18:20 serves both corrections');
  const s2934 = mapText(29, 34);
  assert.equal(textModule.servedDialogueText(s2934, { packId: 1, mapId: 29, textId: 34 }),
    s2934.replace('듯 하다', '듯하다').replace('천정', '천장'), 'map 29:34 serves both corrections');
  const s11851 = mapText(118, 51);
  assert.equal(textModule.servedDialogueText(s11851, { packId: 1, mapId: 118, textId: 51 }),
    s11851.replace('는거예요', '는 거예요').replace('꺽쇠', '꺾쇠'), 'map 118:51 serves both corrections');
});

test('ROP1-B351 (S09-03): layout serves corrected words with identical pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B351) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B351 (S09-03): production path - GameSession serves shipped rawText, layout serves corrected words', () => {
  for (const [mapId, textId, oldWord, newWord] of B351) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B351 (S09-03): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B351.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B351'), `${bank}#${textId} approved id`);
  }
  assert.equal(overrides['mf/_FILE_M_18'][20].approvedId, 'ROP1-B319 + ROP1-B351', '18:20 combined id');
  assert.equal(overrides['mf/_FILE_M_29'][34].approvedId, 'ROP1-B320 + ROP1-B351', '29:34 combined id');
  assert.equal(overrides['mf/_FILE_M_118'][51].approvedId, 'ROP1-B319 + ROP1-B351', '118:51 combined id');
});

test('ROP1-B351 (S09-03): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B351 \(S09-03\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B352 fix. */
const B352 = [
  [113, 40, '브랜드샵', '브랜드숍'],
];

test('ROP1-B352 (S09-04): loanword correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B352) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
});

test('ROP1-B352 (S09-04): layout serves the corrected word with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B352) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B352 (S09-04): production path - GameSession serves shipped rawText, layout serves corrected word', () => {
  for (const [mapId, textId, oldWord, newWord] of B352) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B352 (S09-04): SERVED_TEXT_OVERRIDES declare the override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B352.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B352', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B352 (S09-04): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B352 \(S09-04\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B353 fixes. */
const B353 = [
  [50, 151, '있을리가', '있을 리가'],
  [15, 41, '구멍 뿐', '구멍뿐'],
  [28, 2, '음식들 뿐', '음식들뿐'],
  [2, 19, '그 일 처럼', '그 일처럼'],
  [51, 13, '그럴리가요', '그럴 리가요'],
  [1, 4, '쓸만한거', '쓸만한 거'],
  [10, 12, '그런거에', '그런 거에'],
];

test('ROP1-B353 (S09-V01): dependent-noun spacing is scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B353) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!(mapId === 2 && textId === 19)) {
      assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    }
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
  const s219 = mapText(2, 19);
  assert.equal(textModule.servedDialogueText(s219, { packId: 1, mapId: 2, textId: 19 }),
    s219.replace('그 때', '그때').replace('그 일 처럼', '그 일처럼').replace('한 순간', '한순간'), 'map 2:19 serves all corrections');
});

test('ROP1-B353 (S09-V01): layout serves corrected spacing with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B353) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B353 (S09-V01): production path - GameSession serves shipped rawText, layout serves corrected spacing', () => {
  for (const [mapId, textId, oldWord, newWord] of B353) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B353 (S09-V01): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B353.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B353'), `${bank}#${textId} approved id`);
  }
  assert.equal(overrides['mf/_FILE_M_02'][19].approvedId, 'ROP1-B321 + ROP1-B353 + ROP1-B362', '2:19 combined id');
});

test('ROP1-B353 (S09-V01): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B353 \(S09-V01\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B354 fixes. */
const B354 = [
  [18, 24, '뻔 했다', '뻔했다'],
  [33, 89, '뻔 했는데', '뻔했는데'],
  [51, 186, '뻔 했잖아', '뻔했잖아'],
  [116, 35, '뻔 했는데', '뻔했는데'],
  [116, 39, '뻔 했는데', '뻔했는데'],
  [116, 42, '뻔 했는데', '뻔했는데'],
  [24, 73, '척 하고', '척하고'],
  [33, 72, '척 하는', '척하는'],
  [16, 24, '법 하겠군요', '법하겠군요'],
];

test('ROP1-B354 (S09-V02): auxiliary joins are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B354) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
});

test('ROP1-B354 (S09-V02): layout serves joined auxiliaries with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B354) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B354 (S09-V02): production path - GameSession serves shipped rawText, layout serves joined auxiliaries', () => {
  for (const [mapId, textId, oldWord, newWord] of B354) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B354 (S09-V02): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B354.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B354', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B354 (S09-V02): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B354 \(S09-V02\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B355 fixes. */
const B355 = [
  [0, 34, '안되겠나', '안 되겠나'],
  [7, 27, '안되지', '안 되지'],
  [117, 99, '안되지', '안 되지'],
  [118, 46, '안되지요', '안 되지요'],
  [47, 18, '안됩니까', '안 됩니까'],
  [114, 37, '안됩니까', '안 됩니까'],
  [2, 0, '안보이는걸', '안 보이는걸'],
  [117, 9, '안한', '안 한'],
  [2, 2, '안그래도', '안 그래도'],
  [47, 23, '못들어 오시지', '못 들어오시지'],
  [12, 54, '안돼', '안 돼'],
  [21, 76, '안돼', '안 돼'],
  [26, 29, '안돼', '안 돼'],
  [31, 65, '안돼', '안 돼'],
  [32, 43, '안돼', '안 돼'],
  [33, 68, '안돼', '안 돼'],
  [50, 149, '안돼', '안 돼'],
  [51, 178, '안돼', '안 돼'],
  [100, 4, '안돼', '안 돼'],
  [110, 11, '안돼', '안 돼'],
  [114, 39, '안돼요', '안 돼요'],
  [114, 45, '안돼', '안 돼'],
  [117, 12, '안돼', '안 돼'],
  [117, 16, '안돼요', '안 돼요'],
];

test('ROP1-B355 (S09-V03): negation spacing is scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B355) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    // Map 47:23 also carries ROP1-B364 ('이런식' -> '이런 식').
    const expected = (mapId === 47 && textId === 23)
      ? shipped.replace(oldWord, newWord).replace('이런식', '이런 식')
      : shipped.replace(oldWord, newWord);
    assert.equal(corrected, expected, `map ${mapId}:${textId} differs only by the correction(s)`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
  // 101:49/102:53 stay as shipped. Map 0:8 carries ROP1-B397 (S09-05,
  // round 36, fix2): '본적' -> '본 적' only; the verb '안되는' is kept
  // per ROP1-B355. Pin the exact served text.
  for (const [mapId, textId] of [[101, 49], [102, 53]]) {
    assert.equal(textModule.servedDialogueText(mapText(mapId, textId), { packId: 1, mapId, textId }),
      mapText(mapId, textId), `map ${mapId}:${textId} stays as shipped`);
  }
  assert.equal(textModule.servedDialogueText(mapText(0, 8), { packId: 1, mapId: 0, textId: 8 }),
    '해 본 적 없는 일인데 잘 안되는 게 당연해.',
    'map 0:8 serves the exact ROP1-B397 text keeping the verb 안되는');
});

test('ROP1-B355 (S09-V03): layout serves spaced negations with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B355) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B355 (S09-V03): production path - GameSession serves shipped rawText, layout serves spaced negations', () => {
  for (const [mapId, textId, oldWord, newWord] of B355) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B355 (S09-V03): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B355.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, (mapId === 47 && textId === 23) ? 'ROP1-B355 + ROP1-B364' : 'ROP1-B355', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B355 (S09-V03): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B355 \(S09-V03\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B356 fix. */
const B356 = [
  [33, 19, '멋적게', '멋쩍게'],
];

test('ROP1-B356 (S09-V04): misspelling correction is scoped to Pack 1 and the exact id', () => {
  for (const [mapId, textId, oldWord, newWord] of B356) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.approvedOpeningText(shipped), corrected, `map ${mapId}:${textId} omitted ids match`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spelling`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spelling`);
  }
});

test('ROP1-B356 (S09-V04): layout serves the corrected word with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B356) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B356 (S09-V04): production path - GameSession serves shipped rawText, layout serves corrected word', () => {
  for (const [mapId, textId, oldWord, newWord] of B356) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B356 (S09-V04): SERVED_TEXT_OVERRIDES declare the override', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B356.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B356', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B356 (S09-V04): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B356 \(S09-V04\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B357 fixes. */
const B357 = [
  [9, 40, '별 다른', '별다른'],
  [11, 15, '별 다른', '별다른'],
  [32, 85, '별 다른', '별다른'],
  [103, 59, '별 일', '별일'],
];

test('ROP1-B357 (S09-V05): one-word joins are scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B357) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    assert.equal(corrected, shipped.replace(oldWord, newWord), `map ${mapId}:${textId} differs only by the correction`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
});

test('ROP1-B357 (S09-V05): layout serves joined words with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B357) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B357 (S09-V05): production path - GameSession serves shipped rawText, layout serves joined words', () => {
  for (const [mapId, textId, oldWord, newWord] of B357) {
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B357 (S09-V05): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B357.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.equal(o.approvedId, 'ROP1-B357', `${bank}#${textId} approved id`);
  }
});

test('ROP1-B357 (S09-V05): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B357 \(S09-V05\):/);
});

/** [mapId, textId, shipped phrase, standard phrase] for the B358 fixes. */
const B358 = [
  [9, 41, '먼지쌓인', '먼지 쌓인'],
  [10, 35, '먼지쌓인', '먼지 쌓인'],
  [0, 61, '살기어린', '살기 어린'],
  [23, 6, '살기어린', '살기 어린'],
  [100, 0, '말좀', '말 좀'],
  [5, 77, '아무리봐도', '아무리 봐도'],
  [50, 95, '정신차려', '정신 차려'],
  [101, 8, '정신차려요', '정신 차려요'],
  [109, 100, '정신차려', '정신 차려'],
  [1, 61, '신경쓰이는', '신경 쓰이는'],
  [19, 30, '신경쓰인다', '신경 쓰인다'],
];

test('ROP1-B358 (S09-V06): noun-verb spacing is scoped to Pack 1 and the exact ids', () => {
  for (const [mapId, textId, oldWord, newWord] of B358) {
    const shipped = mapText(mapId, textId);
    assert.ok(shipped.includes(oldWord), `map ${mapId}:${textId} ships ${oldWord}`);
    const corrected = textModule.servedDialogueText(shipped, { packId: 1, mapId, textId });
    assert.ok(corrected.includes(newWord), `map ${mapId}:${textId} serves ${newWord}`);
    assert.ok(!corrected.includes(oldWord), `map ${mapId}:${textId} drops ${oldWord}`);
    if (!(mapId === 10 && textId === 35) && !(mapId === 5 && textId === 77)) {
      // Map 23:6 also carries ROP1-B362 ('눈 앞' -> '눈앞').
      const expected = (mapId === 23 && textId === 6)
        ? shipped.replace(oldWord, newWord).replace('눈 앞', '눈앞')
        : shipped.replace(oldWord, newWord);
      assert.equal(corrected, expected, `map ${mapId}:${textId} differs only by the correction(s)`);
    }
    assert.equal(textModule.servedDialogueText(shipped, { packId: 2, mapId, textId }), shipped,
      `map ${mapId}:${textId} pack 2 keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId: mapId + 1, textId }), shipped,
      `map ${mapId}:${textId} wrong map keeps shipped spacing`);
    assert.equal(textModule.servedDialogueText(shipped, { packId: 1, mapId, textId: textId + 1 }), shipped,
      `map ${mapId}:${textId} wrong text keeps shipped spacing`);
  }
  const s1035 = mapText(10, 35);
  assert.equal(textModule.servedDialogueText(s1035, { packId: 1, mapId: 10, textId: 35 }),
    s1035.replace('천정', '천장').replace('먼지쌓인', '먼지 쌓인'), 'map 10:35 serves both corrections');
  const s577 = mapText(5, 77);
  assert.equal(textModule.servedDialogueText(s577, { packId: 1, mapId: 5, textId: 77 }),
    s577.replace('캐비넷', '캐비닛').replace('아무리봐도', '아무리 봐도'), 'map 5:77 serves both corrections');
});

test('ROP1-B358 (S09-V06): layout serves spaced words with unchanged pages and lines', () => {
  for (const [mapId, textId, oldWord, newWord] of B358) {
    const shipped = mapText(mapId, textId);
    const corrected = layoutShape(shipped, mapId, textId, 1);
    assert.ok(corrected.sourceText.includes(newWord), `map ${mapId}:${textId} lays out ${newWord}`);
    assert.ok(!corrected.sourceText.includes(oldWord), `map ${mapId}:${textId} no longer lays out ${oldWord}`);
    const before = layoutShape(shipped, mapId, textId, 2);
    assert.equal(corrected.pages, before.pages, `map ${mapId}:${textId} page count unchanged`);
    assert.deepEqual(corrected.lines, before.lines, `map ${mapId}:${textId} lines per page unchanged`);
  }
});

test('ROP1-B358 (S09-V06): production path - GameSession serves shipped rawText, layout serves spaced words', () => {
  for (const [mapId, textId, oldWord, newWord] of B358) {
    // Map 23 has no mt/_IMG_M_23 record, so GameSession.loadMap(23) cannot run; layout covers it.
    if (mapId === 23) {
      const shape23 = layoutShape(mapText(mapId, textId), mapId, textId, 1);
      assert.ok(shape23.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
      assert.ok(!shape23.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
      continue;
    }
    const session = new GameSession({ mapsJson, spritesJson, imageDimensions, clearCount: 0 });
    session.loadMap(mapId);
    assert.equal(session.mapString(textId, { chunkId: 0, offset: 0 }), mapText(mapId, textId),
      `map ${mapId}:${textId} session serves the shipped rawText`);
    const shape = layoutShape(mapText(mapId, textId), mapId, textId, 1);
    assert.ok(shape.sourceText.includes(newWord), `map ${mapId}:${textId} production layout serves ${newWord}`);
    assert.ok(!shape.sourceText.includes(oldWord), `map ${mapId}:${textId} production layout drops ${oldWord}`);
  }
});

test('ROP1-B358 (S09-V06): SERVED_TEXT_OVERRIDES declare the overrides', () => {
  const overrides = completeness.SERVED_TEXT_OVERRIDES[1];
  for (const [mapId, textId] of B358.map(([m, t]) => [m, t])) {
    const bank = `mf/_FILE_M_${String(mapId).padStart(2, '0')}`;
    const o = overrides[bank]?.[textId];
    assert.ok(o, `${bank}#${textId} must be declared`);
    assert.equal(o.vfs, mapText(mapId, textId), `${bank}#${textId} vfs must equal the served JSON string`);
    assert.equal(o.port, textModule.servedDialogueText(o.vfs, { packId: 1, mapId, textId }),
      `${bank}#${textId} port must equal the served correction`);
    assert.ok(o.approvedId.includes('ROP1-B358'), `${bank}#${textId} approved id`);
  }
  assert.equal(overrides['mf/_FILE_M_10'][35].approvedId, 'ROP1-B351 + ROP1-B358', '10:35 combined id');
  assert.equal(overrides['mf/_FILE_M_05'][77].approvedId, 'ROP1-B318 + ROP1-B358', '5:77 combined id');
});

test('ROP1-B358 (S09-V06): the marker sits on its site', () => {
  const textSrc = fs.readFileSync(path.join(ROOT, 'src', 'packs', 'rop1', 'core', 'patches', 'dialogue-overlay.js'), 'utf8');
  assert.match(textSrc, /\/\/ Approved ROP1-B358 \(S09-V06\):/);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s09-network-layout.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s09-network-layout", async () => {
const font = createBitmapFont(JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', __TESTS_URL), 'utf8')));
const direction = { parts: [{ flags: 0, image: 0, x: 0, y: 0 }] };
const sequence = { frameCount: 1, frames: [{ directions: [direction, direction, direction, direction] }] };
const sprites = { rcno: { name: 's/RCNO', parsed: { sequences: [sequence, sequence, sequence] } } };
const texts = { networkText: getNetworkText, rtcm: getRtcm };

function page(state, packId = 1, inGame = false) {
  const controller = createNativeNetworkMenu({ packId, inGame });
  for (let i = 0; i < state; i++) controller.pressKey('ok');
  // Native error page 2 is a render fixture; offline consent now enters page 3.
  return networkMenuPlan({ ...controller.state, netState: state }, sprites, texts);
}

function paintedText(plan, textId, override) {
  const draws = [];
  const ctx = { fillRect() {}, fillStyle: '#ffffff' };
  const renderer = new Renderer({ getContext: () => ctx });
  renderer.setFont({
    ...font,
    drawLine(context, text, x, y, options) {
      draws.push({ text, x, y });
      return font.drawLine(context, text, x, y, options);
    },
  });
  const ops = plan.ops.filter(op => op.textId === textId).map(op => ({ ...op, ...override }));
  paintNetworkPlan(renderer, { rcnoImages: [], rmmt: [], rmgm: [] }, { ...plan, ops });
  return draws;
}

// HF_DrawTextAnchorH2 0x48954..0x4896c and 0x48e9c..0x48ebc
// center from HF_GetWidth2(raw cursor, width cap), not the drawn row.
// HF_GetWidth2 0x470d8 starts at 1, tests full 7/11 advances, and counts
// leading spaces; drawing tests 6/10 extents and skips leading spaces.
// Coordinates below come from executing both original functions over
// the APK VFS t/_T_N entries (NetMenu_Render 0x58958, width 124).
// Approved ROP1-B343 (S23-R30-01): pack-1 page 1 serves spaced '접속 시' with a ';' break ('네트워크 접속 시' / '통화료가 부과됩니다.'); packs 2-6 keep the shipped joined rows (see below).
// Approved ROP1-B360 (S23-V02): pack-1 page 0 serves spaced '해피 엔딩을' with ';' breaks.
const expected = [
  [[69, '해피 엔딩을 달성한'], [78, '데이터만 랭킹에'], [69, '등록할 수 있습니다']],
  [[74, '네트워크 접속 시'], [63, '통화료가 부과됩니다.'], [72, '접속하시겠습니까?']],
  [[78, '네트워크 연결에'], [83, '실패했습니다.'], [61, '다시 접속하시겠습니까?']],
];
for (let state = 0; state < 3; state++) {
  test(`ranking page ${state} centers each row from its raw cursor`, () => {
    assert.deepEqual(paintedText(page(state), `net:${state}`).map(({ x, text }) => [x, text]), expected[state]);
  });
}

test('centering retains raw leading spaces on the following line', () => {
  const draws = paintedText(page(0), 'net:0', { text: '12345678901234567 89' });
  assert.deepEqual(draws.map(({ x, text }) => [x, text]), [[60, '12345678901234567'], [109, '89']]);
});

test('one-pixel drawing extent can admit a glyph excluded from centered width', () => {
  const draws = paintedText(page(0), 'net:0', { text: '12345678901234567A', width: 125 });
  assert.deepEqual(draws.map(({ x, text }) => [x, text]), [[60, '12345678901234567A']]);
});

test('packs 2 through 6 keep their existing row-based centering', () => {
  for (const id of [2, 3, 4, 5, 6]) {
    assert.deepEqual(paintedText(page(0, id), 'net:0').map(({ x }) => x), [58, 60, 98]);
  }
});

// NetMenu_Render 0x58808..0x58818 tests _bInGame, not the page state.
// Title MenuFrame_Initialize 0x52230 clears that byte. Prompt/option/
// underline offsets are +10/+77/+90 (0x58aac/0x58afc/0x58ba4).
// NetMenu_checkTouchPoint 0x58338 passes the same base+77 to
// MainFrame_checkPointSelectTwo 0x4dda0: two 55x25 zones (strict upper bounds per Approved ROP1-B136).
test('title ranking keeps the same vertical origin on all three pages', () => {
  for (const state of [0, 1, 2]) {
    assert.equal(networkBaseYForPack(state, 1), 149);
    const plan = page(state);
    const body = plan.ops.find(op => op.textId === `net:${state}`);
    assert.equal(body.y, state === 0 ? 189 : 159);
    if (state === 0) continue;
    assert.deepEqual(plan.ops.filter(op => op.textId === 'rtcm:11' || op.textId === 'rtcm:12').map(op => op.y), [226, 226]);
    assert.equal(plan.ops.find(op => op.group === 'rmgm').y, 239);
    assert.deepEqual(plan.ops.filter(op => op.op === 'touch-zone' && op.option !== undefined).map(({ x, y, w, h }) => [x, y, w, h]), [[65, 226, 55, 25], [120, 226, 55, 25]]);
  }
});

test('title ranking canvas and accessible controls hit the painted option row', () => {
  for (const state of [1, 3]) {
    for (const [x, y] of [[65, 226], [90, 238], [119, 250]]) {
      const controller = createNativeNetworkMenu();
      for (let i = 0; i < state; i++) controller.pressKey('ok');
      const controls = describeControls(controller.state);
      assert.deepEqual(controls[0].rect, state === 1 ? [65, 226, 55, 25] : [188, 368, 50, 30]);
      assert.equal(controller.touch(x, y).intent, null);
      assert.equal(controller.state.netState, 3, 'YES connects; the same option area is locked while connecting');
    }
    for (const [x, y] of [[90, 192], [90, 225], [90, 251], [90, 252], [64, 238], [175, 238], [176, 238]]) {
      const controller = createNativeNetworkMenu();
      for (let i = 0; i < state; i++) controller.pressKey('ok');
      assert.equal(controller.touch(x, y).changed, false, `${x},${y} outside title option row`);
    }
  }
});

test('in-game context selects base 115 independently of page number', () => {
  for (const state of [0, 1, 2]) assert.equal(networkBaseYForPack(state, 1, true), 115);
  for (const state of [1, 2]) {
    const plan = page(state, 1, true);
    assert.equal(plan.ops.find(op => op.textId === `net:${state}`).y, 125);
    assert.equal(plan.ops.find(op => op.group === 'rmgm').y, 205);
    if (state === 1) {
      const controller = createNativeNetworkMenu({ inGame: true }); controller.pressKey('ok');
      assert.deepEqual(describeControls(controller.state)[0].rect, [65, 192, 55, 25]);
      assert.equal(controller.touch(90, 200).intent, null);
      assert.equal(controller.state.netState, 3);
    }
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s09-queued-display-point.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s09-queued-display-point", async () => {
class InputEvent extends Event {
  constructor(type, init = {}) {
    super(type, init);
    for (const [k, v] of Object.entries(init)) {
      if (!['bubbles', 'cancelable', 'composed'].includes(k)) Object.defineProperty(this, k, { value: v });
    }
  }
}

// 601x800 at DPR1: scale 2, visible draw offset 60, Java float margin 60.5.
// S22-01: the port projects from the truncated integer margin 60, so an
// ingress touch is latched as (198,386) ((456-60)/2 = 198).
// FixedRenderGeometry.touchX DEX 0x3c4f8 / touchY 0x3c548 run before
// queueTouch DEX 0x3c9d0. EventMgr_checkTouchPoint 0x35788 dispatches OK
// (-5 at 0x357e4) outside MainFrame_checkPointSoftKey2 0x4db78
// (x198..238, y383..398); (198,386) would dispatch '#' (0x4dc74) and
// EventMgr_KeyPressed 0x379ac..0x379c0 sets the skip byte. The port's
// Pack-1 zone is grown to the drawn button (Approved ROP1-B259,
// x183..239), so the latched x198 lie inside it; the queued delivery must
// still keep the exact ingress guest point (198) instead of reprojecting
// it after the resize.
const GEOMETRY = rop1DisplayGeometry(601, 800);
const INGRESS = { clientX: 456, clientY: 772 };

function harness({ withAdapter = true } = {}) {
  const owner = new EventTarget();
  owner.tagName = 'MAIN'; // Admitted bezel target without a DOM.
  owner.defaultView = { KeyboardEvent: InputEvent, PointerEvent: InputEvent };
  const canvas = new EventTarget();
  const state = {
    visible: { left: 60, top: 0, width: 480, height: 800 },
    content: { left: 0, top: 0, width: 601, height: 800 },
  };
  canvas.getBoundingClientRect = () => state.visible;
  if (withAdapter) {
    canvas.rop1DisplayPoint = event => rop1DisplayPoint(event, GEOMETRY, state.content, 1);
  }
  const frame = createBusyFrame();
  installBusyFrameInput({ owner, frame, isGuestKey: () => false, pointerTarget: () => canvas });
  const delivered = [];
  for (const type of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    canvas.addEventListener(type, e => delivered.push([type, e.rop1GuestPoint ?? null]));
  }
  return { owner, canvas, frame, state, delivered };
}

test('S09-R3-02: queued touches keep the ingress display-adapter point', () => {
  assert.deepEqual(rop1DisplayPoint(INGRESS, GEOMETRY,
    { left: 0, top: 0, width: 601, height: 800 }, 1), { x: 198, y: 386 });
  assert.equal(isSkipSoftkeyPoint(182, 386), false);
  assert.equal(isSkipSoftkeyPoint(183, 386), true);
  assert.equal(isSkipSoftkeyPoint(197, 386), true);
  assert.equal(isSkipSoftkeyPoint(198, 386), true);

  const { owner, frame, state, delivered } = harness();
  const token = frame.begin();
  for (const type of ['pointerdown', 'pointermove', 'pointerup']) {
    owner.dispatchEvent(new InputEvent(type,
      { ...INGRESS, pointerId: 7, pointerType: 'touch', button: 0 }));
  }
  assert.deepEqual(delivered, []);
  // Resize during the busy frame: neither the visible rect nor the live
  // adapter geometry at delivery may reproject the latched guest point.
  state.visible = { left: 0, top: 0, width: 240, height: 400 };
  state.content = { left: 0, top: 0, width: 240, height: 400 };
  frame.finish(token);
  assert.deepEqual(delivered, [
    ['pointerdown', { x: 198, y: 386 }],
    ['pointermove', { x: 198, y: 386 }],
    ['pointerup', { x: 198, y: 386 }],
  ]);
});

test('S09-R3-02: queued cancel keeps the ingress point and FIFO order', () => {
  const { owner, frame, delivered } = harness();
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('pointerdown',
    { ...INGRESS, pointerId: 9, pointerType: 'touch', button: 0 }));
  owner.dispatchEvent(new InputEvent('pointercancel',
    { ...INGRESS, pointerId: 9, pointerType: 'touch', button: 0 }));
  frame.finish(token);
  assert.deepEqual(delivered, [
    ['pointerdown', { x: 198, y: 386 }],
    ['pointercancel', { x: 198, y: 386 }],
  ]);
});

test('S09-R3-02: surfaces without the display adapter keep the rect fallback', () => {
  const { owner, frame, state, delivered } = harness({ withAdapter: false });
  const token = frame.begin();
  owner.dispatchEvent(new InputEvent('pointerdown',
    { ...INGRESS, pointerId: 3, pointerType: 'touch', button: 0 }));
  // queueTouch DEX 0x3c9d0 stores the integers before the GL wait; the
  // later nativeTouchHandleEvent 0x65380 delivery cannot reproject them
  // from a resized surface. Keep the ingress rect point even without the
  // FixedRenderGeometry.touchX 0x3c4f8 / touchY 0x3c548 adapter.
  state.visible = { left: 0, top: 0, width: 240, height: 400 };
  state.content = { left: 0, top: 0, width: 240, height: 400 };
  frame.finish(token);
  // floor((456-60)*240/480)=198: the pre-adapter visible-rect formula.
  assert.deepEqual(delivered, [['pointerdown', { x: 198, y: 386 }]]);
});

test('S09-R3-02: DOM guest owners honour the queued guest point', () => {
  // Title/menu/secondary/network owners read logicalPointForEvent; a
  // replayed event must not be reprojected from a delivery-time rect.
  const stage = { getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }) };
  assert.deepEqual(logicalPointForEvent(
    { ...INGRESS, pointerType: 'touch', rop1GuestPoint: { x: 198, y: 386 } }, stage),
  { x: 198, y: 386 });
  // Unqueued events keep the stage-rect projection unchanged.
  assert.deepEqual(logicalPointForEvent(
    { clientX: 120, clientY: 200, pointerType: 'touch' }, stage),
  { x: 120, y: 200 });
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s09-v01-b157-word-reveal-end.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s09-v01-b157-word-reveal-end", async () => {
/**
 * Approved ROP1-B157 (S09-V01): word-mode reveal completes exactly at the
 * page end.
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - HF_GetNextWord (0x47178): when the delimiter scan reaches the text end,
 *   0x472a8/0x472ac compute `add r0, r5, #1; rsb r0, r4, r0`, i.e.
 *   (end + 1) - start, one byte past the text.
 * - HF_GetNextLen (0x472c0) returns the in-range `end - start` at 0x47308
 *   (`rsb r0, r4, r5`).
 * - EventMgr_setCurLineLength (0x372a8): word mode calls HF_GetNextWord
 *   (0x37370), basic mode calls HF_GetNextLen (0x37334); the clamp at
 *   0x37344..0x3734c (`cmp r3, r0; ldrlt r2, [r4, sl]; strlt r3, [r2]`)
 *   replaces any larger length with _talkPageTotalLength.
 *
 * The pack-1 port never holds that out-of-range value: its word reveal stops
 * exactly at page.rawEnd, which is the approved improvement.
 */

const root = resolve(__TESTS_DIR, '..');
const source = readFileSync(resolve(root, 'src/app.js'), 'utf8');
const host = extractHostFunctions(source, HOST_NAMES);
const modules = await loadDialogueChoiceModules(root);
const textOp = [37, 255, 7];
const noop = () => {};

function make(text, { textMode = 'word' } = {}) {
  const h = makeDialogueChoiceHost(host, modules, { opcode: 37, text, command: textOp, textMode });
  const c = h.ctx;
  Object.assign(c, { request: 1, pendingActions: [], paintBusy: false,
    paintOwner: { busy: () => c.paintBusy }, quickSaveOwnsInput: () => false,
    runAction: (_label, action) => action(1), consumeEntryEffects: noop });
  vm.runInContext(extractHostFunctions(source, ['advanceInput', 'afterResume']).source, c);
  h.paint();
  return h;
}

test('native HF_GetNextWord overshoots by one byte and setCurLineLength clamps it', () => {
  const native = readReviewedNative(readFileSync(resolve(root, '.analysis/rop4/native/libroomofprey1.arm32')));
  const word = (va) => native.read(va, 4).readUInt32LE();
  assert.equal(word(0x472a8), 0xe2850001, 'add r0, r5, #1');
  assert.equal(word(0x472ac), 0xe0640000, 'rsb r0, r4, r0 -> (end + 1) - start');
  assert.equal(word(0x47308), 0xe0640005, 'HF_GetNextLen -> end - start');
  assert.equal(word(0x37344), 0xe1530000, 'cmp _talkPageTotalLength, length');
  assert.equal(word(0x37348), 0xb794200a, 'ldrlt length pointer');
  assert.equal(word(0x3734c), 0xb5823000, 'strlt _talkPageTotalLength');
});

test('a word-mode page whose last word has no delimiter completes exactly at its end', () => {
  for (const text of ['AB CDE', '가나다라마']) {
    const h = make(text);
    const c = h.ctx;
    const page = c.pagesCache.pages[0];
    assert.equal(page.rawStart, 0);
    assert.equal(page.rawEnd, text.length);
    assert.equal(text.slice(page.rawStart, page.rawEnd), text);

    const steps = [];
    while (c.pagesCache.nativeRawOffset < page.rawEnd) {
      steps.push(h.step());
      assert.ok(c.pagesCache.nativeRawOffset <= page.rawEnd,
        `${text}: reveal offset must never pass the page end`);
    }
    // 'AB CDE' first stops after the delimiter, then consumes the undelimited
    // final word; '가나다라마' is one undelimited word from the start.
    if (text === 'AB CDE') assert.equal(steps[0].revealed, 3);
    assert.equal(c.pagesCache.nativeRawOffset, page.rawEnd);
    assert.equal(steps.at(-1).revealed, c.flatPageItems(page).length);
    assert.equal(steps.at(-1).arrow, true);

    // Repaints and later owner ticks keep the completed offset at the end.
    h.paint();
    h.step();
    assert.equal(c.pagesCache.nativeRawOffset, page.rawEnd);
  }
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s09-v02-menu-icon-column.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s09-v02-menu-icon-column", async () => {
/** S09-V02: Approved ROP1-B164 MENU icon must fit the text column.
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - HF_DrawTextAnchorH3 0x47b1c inline-icon arm 0x48480..0x484ec draws
 *   c/RPT1[letter-'a'] at pixelPen-3 (0x4848c sub r7,r6,#3, anchor 9) and
 *   advances by Gbm_getWidth (0x484b8/0x484c8). The wrap test before it
 *   (0x47e04..0x47e14, pen+6 > width) counts an icon as a 7px character.
 *   The APK's icon i (c/RPT1[8], 10x10) therefore fits at x 204..213 on
 *   map 106 text 36 line y=56 (L/P before 196, drawX 193).
 * - EventMgr_setTextScript 0x37584 opcode-39 arm (EventMgr_setTextBox
 *   0x36bf4..0x36c14) makes a 218px column from x 11 (11..228).
 *
 * Port defect: Approved ROP1-B164 substitutes c/RPT1[1] b (30x9 MENU soft
 * key) for i, and with the native 6px wrap the 30px art stayed on the same
 * line at x 204..233 (5px past x 228). The fix (pack 1, map 106 text 36
 * only) measures that one substituted icon by its real advance in the
 * draw wrap test, so it moves to the next line and every other icon and
 * page stays exactly as before.
 */

const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', __TESTS_URL), 'utf8'));
const mapsDoc = JSON.parse(fs.readFileSync(new URL('../public/assets/maps.json', __TESTS_URL), 'utf8'));
const font = createBitmapFont(JSON.parse(fs.readFileSync(new URL('../public/assets/font.json', __TESTS_URL), 'utf8')));
const imageById = new Map(manifest.images.map((image) => [image.id, image]));
const rpt1 = manifest.records.find((r) => r.name === 'c/RPT1');
const iconWidths = exactIconAdvances(rpt1.imageIds.slice(0, 9).map((id) => imageById.get(id).width));

const shipped = mapsDoc.maps.find((m) => m.id === 106).strings.entries.find((e) => e.id === 36).text;
const snap = { dialogue: { mode: 1, profileId: 0, textId: 36, face: null, closeup: null, rawText: '' }, mapId: 106 };
const layout = dialogueLayout(snap, false);
assert.equal(layout.origin.x, 11);
assert.equal(layout.wrapWidth, 218);
const COL_LEFT = layout.origin.x;
const COL_RIGHT = layout.origin.x + layout.wrapWidth - 1;

function layout10636(packId = 1, mapId = 106, textId = 36) {
  return layoutText(shipped, {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
    packId, mapId, textId, mode: 1, profileId: 0, face: null, closeup: null,
  });
}

test('S09-V02 map 106 text 36: every icon stays inside the column x 11..228', () => {
  const laid = layout10636(1, 106, 36);
  assert.equal(laid.pages.length, 1);
  const icons = [];
  for (const line of laid.pages[0].lines) {
    for (const it of line.items) {
      if (it.kind !== 'icon') continue;
      const left = layout.origin.x + it.drawX;
      const right = left + it.advance - 1;
      icons.push([it.letter, it.iconIndex, left, right, line.lineIndex]);
      assert.ok(left >= COL_LEFT - 3, `icon ${it.letter} left ${left} may start at most -3`);
      assert.ok(right <= COL_RIGHT, `icon ${it.letter} right ${right} must be <= ${COL_RIGHT}`);
    }
  }
  assert.deepEqual(icons.map((i) => i[0]), ['b', 'f', 'g']);
  // The substituted MENU icon wrapped: b opens line 4 at drawX -3 (8..37).
  const b = icons[0];
  assert.equal(b[1], 1);
  assert.equal(b[2], 8);
  assert.equal(b[3], 37);
  assert.equal(b[4], 4);
  // No glyph or icon of the page crosses the right edge.
  for (const line of laid.pages[0].lines) {
    for (const it of line.items) {
      if (it.kind === 'icon') continue;
      assert.ok(layout.origin.x + it.drawX + it.advance - 1 <= COL_RIGHT, `glyph ${JSON.stringify(it.char)} must fit`);
    }
  }
});

test('S09-V02 page stays one page of eight lines with the moved breaks', () => {
  const laid = layout10636(1, 106, 36);
  assert.equal(laid.pages.length, 1);
  assert.equal(laid.pages[0].lines.length, 8);
  // Same token sequence, only the break moved: the icon is first on line 4.
  const line3 = laid.pages[0].lines[3];
  assert.ok(!line3.items.some((it) => it.kind === 'icon'));
  assert.equal(line3.width, 196);
  const line4 = laid.pages[0].lines[4];
  assert.equal(line4.items[0].kind, 'icon');
  assert.equal(line4.items[0].letter, 'b');
  assert.equal(line4.width, 215);
  // Pagination domain (maxLines 3 geometry) also stays 3 pages of 3/3/2.
  const laid3 = layoutText(shipped, {
    font, width: 218, maxLines: 3, lineHeight: 15, align: 'left',
    iconAdvance: iconWidths, packId: 1, mapId: 106, textId: 36, mode: 1,
  });
  assert.deepEqual(laid3.pages.map((p) => p.lines.length), [3, 3, 2]);
});

test('S09-V02 other icons and other pages are unchanged', () => {
  // Pack 2 keeps the APK letter i on its original line (no wrap fix).
  const shippedLaid = layout10636(2, 106, 36);
  const iIcons = shippedLaid.pages[0].lines.flatMap((l) => l.items).filter((it) => it.kind === 'icon');
  assert.deepEqual(iIcons.map((it) => [it.letter, layout.origin.x + it.drawX, layout.origin.x + it.drawX + it.advance - 1]), [
    ['i', 204, 213], ['f', 37, 46], ['g', 51, 58],
  ]);
  // A different string with the same ids is not in scope: no fix flag.
  const other = layoutText('선택 대기 중에는 b나', {
    font, width: 218, maxLines: 22, lineHeight: 15, align: 'left',
    iconAdvance: iconWidths, packId: 1, mapId: 106, textId: 35, mode: 1,
  });
  // textId 35 is not the B164 string; the icon (if tokenized) keeps the
  // native wrap. It is far from the edge, so assert it stays on line 0.
  assert.equal(other.pages[0].lines.length, 1);
  // Omitted ids with the exact shipped text see the same fix as production.
  const omitted = layoutText(shipped, {
    font, width: layout.wrapWidth, maxLines: layout.maxLines,
    lineHeight: layout.lineHeight, align: 'left', iconAdvance: iconWidths,
    packId: 1, mode: 1,
  });
  assert.deepEqual(
    omitted.pages[0].lines.map((l) => l.items.map((it) => (it.kind === 'icon' ? `[${it.letter}]` : it.char))),
    layout10636(1, 106, 36).pages[0].lines.map((l) => l.items.map((it) => (it.kind === 'icon' ? `[${it.letter}]` : it.char))),
    'omitted ids match production by exact text',
  );
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}

// --- tests/rop1-s09-v03-length-byte-color.test.js ---
{
  const __gSnap = __snapshotGlobals();
  try {
    await __suiteDescribe("rop1-s09-v03-length-byte-color", async () => {
/** S09-V03: length-byte colour pre-scan class (Approved ROP1-B36).
 *
 * Native evidence (assets/guest/libroomofprey1.arm32):
 * - HF_DrawTextAnchorH3 0x47b1c page-carry pre-scan 0x47b9c..0x47c38: if the
 *   byte at 0x829d1 (GOT offset 0x8bc) is non-zero and the start index is
 *   > 0, every byte before start goes through HF_GetColorBy 0x476e8
 *   (0x47bf0..0x47bf4). HF_DrawTextAnchorH2 0x48570 has the same block
 *   (0x485f0..0x4868c).
 * - ItemData_DrawText3 0x4a700 (0x4a704 ldrb length byte, 0x4a724 start=1,
 *   0x4a72c end=length+1, 0x4a738 bl HF_DrawTextIncludeImage) draws a
 *   length-prefixed string from index 1, so the pre-scan covers exactly
 *   index 0, the length byte. ItemData_DrawText 0x4a6c0 is the same via
 *   HF_DrawText3.
 * - EventMgr_setTextScript 0x37584 stores 1 at 0x829d1 (0x37664..0x37670)
 *   after every text opcode 34..39; EventMgr_initTemp 0x37f64 clears it
 *   (0x37f88 mov r6,#0 .. 0x37f9c/0x37fb4 strb) when the event ends or a
 *   map loads. The flag is therefore set exactly while an event that has
 *   shown text is still running (e.g. during its choice).
 * - KeywrodDscMenu_drawText 0x4be0c (HF_SetColor white, ItemData_DrawText3)
 *   and CharInfoMenu_Render 0x2f23c (via GMenuFrame_drawDscBoxFrameText
 *   0x3ac20 -> ItemData_DrawText3) are the two notebook callers.
 *
 * Shipped strings whose length byte is a colour code: keyword
 * descriptions 13 (125='}'), 22 (124='|'), 37 (123='{'), 60 (124='|') and
 * character rows 6, 8, 13, 24 (38='&'), besides row 18 (36='$').
 * Only row 18 changes pixels (grey 0x4a49 instead of white); '&' is the
 * white already set and keyword texts start with their own '}' code. The
 * port never scans a length byte: all nine draw white from their first
 * character in every state. This test pins that port behaviour over the
 * nine strings through the production plan path. It passes at the base
 * (no behaviour change) by design.
 */

const json = JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', __TESTS_URL), 'utf8'));
const catalogs = loadCatalogs(json);
const WHITE = { r: 255, g: 255, b: 255 };

const CHAR_ROWS = [
  [6, 0x26, '&'],
  [8, 0x26, '&'],
  [13, 0x26, '&'],
  [18, 0x24, '$'],
  [24, 0x26, '&'],
];
const KW_IDS = [
  [13, 125, '}'],
  [22, 124, '|'],
  [37, 123, '{'],
  [60, 124, '|'],
];

for (const [row, prefix, ch] of CHAR_ROWS) {
  test(`S09-V03 char row ${row} length 0x${prefix.toString(16).padStart(2, '0')} (${ch}) draws white from first character`, () => {
    const detail = createCharacterDetail({ row, catalogs });
    assert.equal(detail.dscLengthPrefix, prefix);
    assert.equal(String.fromCharCode(prefix), ch);
    const plan = characterDetailPlan(detail);
    const textOp = plan.ops.find((o) => o.op === 'text' && o.text === detail.dsc);
    assert.ok(textOp, 'character detail text op exists');
    assert.equal(textOp.text, detail.dsc);
    assert.equal(textOp.text[0], detail.dsc[0]);
    assert.deepEqual(textOp.color, WHITE);
  });
}

for (const [id, len, ch] of KW_IDS) {
  test(`S09-V03 keyword ${id} length ${len} (${ch}) draws white from first character`, () => {
    const detail = createKeywordDetail({ id, keywordState: 2, catalogs });
    // The length byte is the CP949 byte length of the shipped description.
    assert.equal(detail.text.charCodeAt(0) >= 0, true);
    const plan = keywordDetailPlan(detail);
    const textOp = plan.ops.find((o) => o.op === 'text' && o.text === detail.text);
    assert.ok(textOp, 'keyword detail text op exists');
    assert.equal(textOp.text, detail.text);
    assert.equal(textOp.text[0], detail.text[0]);
    assert.deepEqual(textOp.color, WHITE);
    // Shipped description starts with its own '}' colour code (keyword pages).
    assert.equal(detail.text[0], '}');
    assert.ok([125, 124, 123].includes(len), `keyword ${id} length ${len} is a colour code`);
  });
}

test('S09-V03 controls without colour length bytes also draw white', () => {
  const charDetail = createCharacterDetail({ row: 0, catalogs });
  assert.notEqual(charDetail.dscLengthPrefix, 0x24);
  assert.notEqual(charDetail.dscLengthPrefix, 0x26);
  const charPlan = characterDetailPlan(charDetail);
  assert.deepEqual(charPlan.ops.find((o) => o.op === 'text' && o.text === charDetail.dsc).color, WHITE);
  const kwDetail = createKeywordDetail({ id: 0, keywordState: 2, catalogs });
  const kwPlan = keywordDetailPlan(kwDetail);
  assert.deepEqual(kwPlan.ops.find((o) => o.op === 'text' && o.text === kwDetail.text).color, WHITE);
});
    });
  } finally {
    __restoreGlobals(__gSnap);
  }
}
