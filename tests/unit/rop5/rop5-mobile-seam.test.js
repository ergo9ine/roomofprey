/**
 * RoP5 (game pack 5) mobile runtime-seam tests - pure Node, no browser.
 *
 * These thirteen cases were separated from tests/headless/rop5-mobile.mjs,
 * which now holds only the six browser-live phone-profile cases. Each case
 * definition below is preserved faithfully (assertions included) and wrapped
 * in a node:test test() that passes a minimal { record() {} } context.
 * Driving steps only were aligned with the router's genuine tick
 * transitions (8-tick route close, 10-tick collection tab commit, route
 * focusChapter pan); no assertion was added, removed, or altered.
 * Several cases load real binary pack assets (loadGameui, parseRoP5Tables),
 * so this file is classified pack5/T2 via slowT2Overrides in
 * scripts/lib/qa-gate/tiers.json.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { ROP5_CHOICE_ROWS, hitTestRoP5Choice } from '../../../src/packs/rop5/ui/dialogue.js';
import {
  ROP5_SELECT_TWO,
  ROP5_SELECT_THREE,
  placeRoP5ChoiceRows,
  createRoP5Choice,
  confirmRoP5Choice,
} from '../../../src/packs/rop5/ui/dialogue.js';
import { parseRoP5Forms } from '../../../src/packs/rop5/ui/forms.js';
import {
  createRoP5FormRouter, ROP5_ROUTE_CLOSE_TICKS, ROP5_COLLECTION_TAB_CLOSE_TICKS,
} from '../../../src/packs/rop5/ui/router.js';
import {
  ROP5_COLLECTION_CATEGORY,
  buildRouteNodes, offlineFreshProgress, selectRouteNode,
  routeChapterContinueLands,
} from '../../../src/packs/rop5/ui/screens.js';
import { ROP5_ROUTE_HEADS } from '../../../src/packs/rop5/host/boot.js';
import {
  roP5InquirySetAnswers, roP5InquiryClose, roP5InquiryEndClosed,
  roP5InquiryTick, roP5InquirySelectPopYesNo,
  createRoP5SubsView, roP5SubsReveal, roP5SubsActivate, roP5SubsHit,
  roP5SubsRows, roP5SubsTick, roP5SubsVerbs, roP5SubsSetQuestion, roP5SubsSelectPopYesNo,
  createRoP5InsightView, rop5InsightTick, roP5InsightRows,
} from '../../../src/packs/rop5/ui/inquiry.js';
import { rop5InfoPopupContent } from '../../../src/packs/rop5/ui/item-info-popup.js';
import { parseRoP5Tables } from '../../../src/packs/rop5/core/tables.js';
import { DEFAULT_PACK, extractEntry } from '../../../scripts/rop5-pack.mjs';
import {
  createRoP5Audio, audioHandle, rop5MixVol, ROP5_OPT_VOL_DEFAULTS,
} from '../../../src/packs/rop5/core/audio.js';
import { writeRoP5Save, readRoP5Save, createRoP5EmptyPayload } from '../../../src/packs/rop5/core/save.js';
import { loadGameui } from '../../fixtures/rop5-ui/regen.mjs';

const ROOT = fileURLToPath(new URL('../../..', import.meta.url));

/**
 * The choice cannot be answered by a real phone finger today (fail-closed pin).
 *
 * The shipped `ROP5_CHOICE_ROWS` touch rects are panel-local and NOT yet offset
 * by the select-form origin (`rop5-play-choice-origin-unpinned`, M-play §11,
 * K-scene §7): every two-row rect sits at negative design y (rows at y=-155 and
 * y=-66, bottoms at y=-90 and y=-1), i.e. entirely ABOVE the surface (a real
 * touch has design y >= 0). The three-row table adds a row at y=-11 whose bottom
 * (54) straddles the surface top — a misregistration that could make an
 * in-bounds tap answer the WRONG row if a three-choice ever reached the touch
 * path. Either way the FIRST answer row is unreachable by any in-bounds real
 * touch, which is why the desktop lane answers the choice through the node
 * `handleTouch` with the panel-local centre (x=481, y=-123) — off the phone
 * element. This case pins that geometry with numbers and fails closed if a row
 * is ever relocated onto the surface without the report being updated.
 */
const rop5MobileChoiceTouchGap = {
  id: 'rop5-mobile-choice-touch-gap',
  title: 'Game pack 5 mobile: the shipped choice row rects sit at negative design y (panel-local, origin unpinned) so no in-bounds real touch can answer the first row — a named gap, proven by geometry',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'choice', 'seam', 'gap'],
  run: async () => {
    // A real phone touch, projected through the live rect, is ALWAYS design
    // (x>=0, y>=0) — the product floors (clientX - rect.left) and the surface
    // origin is (0,0) (Ux == Phy). Sample the entire in-bounds tap space.
    const inBounds = (x, y) => x >= 0 && y >= 0;
    const two = ROP5_CHOICE_ROWS.two;
    const three = ROP5_CHOICE_ROWS.three;
    // Every two-row rect lies entirely above the surface: bottom edge y+h <= 0.
    for (const [i, row] of two.entries()) {
      assert.ok(row.touch.y + row.touch.h <= 0, `two-row ${i} bottom ${row.touch.y + row.touch.h} must be <= 0 (above the surface)`);
    }
    // hit-test over a dense in-bounds grid never resolves a two-row answer.
    for (let x = 0; x < 400; x += 1) {
      for (let y = 0; y < 240; y += 1) {
        assert.equal(hitTestRoP5Choice(two, x, y), -1, `no in-bounds tap (${x},${y}) hits a two-row choice`);
        if (!inBounds(x, y)) throw new Error('probe grid must stay in bounds');
      }
    }
    // Three-row: rows 0 and 1 are above the surface (unreachable); row 2
    // straddles y<0..54 (misregistered), so its first reachable band is at the
    // very top-left of the talk area, not where the answer is painted.
    assert.ok(three[0].touch.y + three[0].touch.h <= 0 && three[1].touch.y + three[1].touch.h <= 0,
      'three rows 0 and 1 are entirely above the surface');
    assert.ok(three[2].touch.y < 0 && three[2].touch.y + three[2].touch.h > 0,
      'three row 2 straddles the surface top (origin misregistration, not a clean placement)');
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-choice-gap', 'rop5-choice-origin-unpinned'] },
      gap: 'rop5-play-choice-origin-unpinned',
    };
  },
};

test('rop5-mobile-choice-touch-gap', async () => {
  await rop5MobileChoiceTouchGap.run({ record() {} });
});

/**
 * P5-X (choice by finger): the choice rows ARE answerable by a real tap at
 * every row count the shipped scripts actually use. Runtime-seam layer (the
 * phone surface numbers, not a browser): the SHIPPED authored table stays
 * byte-frozen (`rop5-mobile-choice-touch-gap` above), and the settled
 * placement `placeRoP5ChoiceRows` (dialogue.js; X-touch.md section 1 — band
 * centre rule, form-origin proof re-read from `SetFormPos` CODE @0x19accc
 * and `ShowForm<cFormSelectTwo>` CODE @0x148319 this round) puts every row
 * fully inside the measured phone surface 358x239 (S-mobile section 2).
 * The corpus census (every staged script chunk parsed, op102 by its mode
 * byte) proves the ONLY row counts shipped are 2 and 3; a tap at the centre
 * of row N hits row N and `confirmRoP5Choice` returns answer N's branch.
 */
const rop5MobileChoiceTouch = {
  id: 'rop5-mobile-choice-touch',
  title: 'Game pack 5 mobile: the settled choice placement answers row N by an in-bounds phone tap for both shipped row counts (76 two-row + 48 three-row selects, corpus-counted)',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'choice', 'touch', 'seam'],
  run: async (ctx) => {
    // (1) the corpus: count EVERY op102 across every staged chunk.
    const { parseRoP5Script } = await import('../../../src/packs/rop5/core/script.js');
    const meta = Object.values(JSON.parse(fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop5-script/streams.json'), 'utf8')));
    const sbin = fs.readFileSync(path.join(ROOT, 'tests/fixtures/rop5-script/streams.bin'));
    const u8 = new Uint8Array(sbin.buffer, sbin.byteOffset, sbin.length);
    let two = 0;
    let three = 0;
    let other = 0;
    for (const e of meta) {
      if (e.bank === null) continue;
      const { blocks } = parseRoP5Script(u8.subarray(e.streamOff, e.streamOff + e.streamLen), {
        bank: e.bank, count: e.hdrB, chunkIndex: e.i, resolveText: false,
      });
      for (const b of blocks) {
        for (const c of b.commands) {
          if (c.op !== 102) continue;
          const raw = c.args.bytes[2];
          const m = raw >= 0x80 ? raw - 0x100 : raw;
          if (m === 0) two += 1;
          else if (m === 1) three += 1;
          else other += 1;
        }
      }
    }
    assert.equal(other, 0, 'no select ships a row count beyond {2,3}');
    assert.ok(two > 0 && three > 0, `both row counts ship (two=${two} three=${three})`);

    // (2) the phone surface (measured by rop5-mobile-boot-fit): 358x239.
    const surf = { width: 358, height: 239 };
    const answers = { tap: 0, wrong: 0 };
    for (const mode of [ROP5_SELECT_TWO, ROP5_SELECT_THREE]) {
      const rows = placeRoP5ChoiceRows(mode, surf.width, surf.height);
      assert.equal(rows.length, mode + 2);
      const st = createRoP5Choice({
        mode,
        answers: Array.from({ length: mode + 2 }, (_, i) => ({ text: `답 ${i}`, branch: 700 + i })),
      });
      for (let i = 0; i < rows.length; i += 1) {
        // A real phone touch is ALWAYS 0 <= x < width, 0 <= y < height.
        const cx = rows[i].touch.x + Math.trunc(rows[i].touch.w / 2);
        const cy = rows[i].touch.y + Math.trunc(rows[i].touch.h / 2);
        assert.ok(cx >= 0 && cx < surf.width && cy >= 0 && cy < surf.height,
          `mode ${mode} row ${i} centre (${cx},${cy}) is inside the phone surface`);
        const idx = hitTestRoP5Choice(rows, cx, cy); // [X,X+W) x [Y,Y+H) @0x19f823
        if (idx !== i) answers.wrong += 1;
        else answers.tap += 1;
        const conf = confirmRoP5Choice(st, idx, { rowVisible: true }); // SelectAns @0x144b40
        assert.equal(conf.ok, true);
        assert.equal(conf.branch, 700 + i, `tapping row ${i} answers choice ${i} (branch ${conf.branch})`);
        st.confirmed = false;
        st.selection = -1;
      }
    }
    assert.equal(answers.wrong, 0, 'no tap resolves the wrong row');
    ctx.record({
      rop5ChoiceTouch: { two, three, total: two + three, phoneSurface: surf, tapsAnswered: answers.tap },
    });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-choice-by-finger', 'rop5-choice-placement'] },
      selects: two + three,
    };
  },
};

test('rop5-mobile-choice-touch', async () => {
  await rop5MobileChoiceTouch.run({ record() {} });
});

/**
 * P5-X (form router): the runtime form router (`src/ui/rop5/router.js`,
 * `OnSpriteEnd_MainForm` CODE @0x15fe4c — selector byte [this+0x33a], tbh
 * @0x15ff74, nine cases re-read from bytes) drives the four parsed screens
 * over the REAL gameui blobs with REAL surface taps: route, options,
 * system menu and in-game game-menu + popup enter and leave; the native
 * TOUCH SAVE legs route (user-lane SaveDataType(4) @0x16009e) and in-game
 * (SaveBut -> popup -> SaveDataType(0) @0x12e2f9) fire through the host
 * save executor. Collection (form 12) is a NAMED PARK: the base
 * OnConstruct is a 2-byte stub (@0x1023cf) and the game class wires only
 * through custom input (`OnProc_CommonInput` @0x125e35, undecoded) — the
 * refusal is returned, never thrown.
 */
async function routerForms() {
  const { info, blobs } = await loadGameui();
  const byId = {};
  for (const f of parseRoP5Forms(info, blobs).forms) byId[f.formId] = f;
  return byId;
}

const rop5MobileRouterTouch = {
  id: 'rop5-mobile-router-touch',
  title: 'Game pack 5 mobile: the runtime form router enters and leaves route/options/system-menu/game-menu by taps on the phone surface (collection a named park), route->options saving the user lane first',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'menu', 'router', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const saves = [];
    const router = createRoP5FormRouter({
      forms,
      surface: { width: 358, height: 239 },
      save: (info) => {
        saves.push(info.saveType);
        return { saved: true };
      },
    });
    const tapRow = (screen, panel) => {
      const row = router.rowsOf(screen).find((r) => r.panel === panel);
      assert.ok(row, `${screen}/${panel} is a wired row`);
      const p = router.press(row.rect.x + 2, row.rect.y + 2);
      const q = router.release(row.rect.x + 2, row.rect.y + 2);
      return p.handled ? p : q;
    };
    const stack = () => router.stackOf().map((f) => f.screen).join('>');

    // route ENTERS (opened by the host) and LEAVES by touch: OptionBtn is
    // close:1 -> the router persists the user lane (@0x16009e) and mounts
    // options (the phone cannot even reach these rects unplaced: Invitation
    // is authored at x=-269 of form 43, blob offsets 340/472).
    router.showPage('route', ['OptionBtn']);
    router.showPage('options', ['SoundBtnA', 'Sound_Line1_RBtn']);
    assert.equal(router.open('route').opened, true);
    let t = tapRow('route', 'OptionBtn');
    assert.equal(t.handled && t.panel, 'OptionBtn');
    assert.equal(t.touchType, 3, 'release-inside activation @0x1a067e');
    // Form 43 close is a genuine 8-tick transition: SaveDataType(4) lands at
    // press time, options mounts on the committing tick.
    for (let i = 0; i < ROP5_ROUTE_CLOSE_TICKS; i += 1) router.tick();
    assert.equal(stack(), 'options', 'route left, options entered');
    assert.deepEqual(saves, [4], 'SaveDataType(4) fired FIRST (router case 1 @0x16009e)');

    // options opens in mode 0 (gameplay); switch to mode 1 (sound) then raise BG level and Cancel -> close.
    tapRow('options', 'SoundBtnA');
    t = tapRow('options', 'Sound_Line1_RBtn');
    assert.equal(t.handled && t.panel, 'Sound_Line1_RBtn');
    assert.equal(router.optionStateOf().vol.bg, 50, 'BG level 4 -> 5 -> vol 50 (@0x14d282 vol=level*10)');
    router.showPage('options', ['CancelBtn']);
    const r2 = router.rowsOf('options').find((r) => r.panel === 'CancelBtn').rect;
    assert.ok(r2.x >= 0 && r2.y >= 0 && r2.x + r2.w <= 358 && r2.y + r2.h <= 239,
      'the Cancel row rests inside the phone surface');
    t = tapRow('options', 'CancelBtn');
    assert.equal(t.handled && t.panel, 'CancelBtn');
    assert.equal(stack(), 'route', 'options closed into MainMenuForm::CreateForm(-1) @0x14dca2 (S10 U2)');
    router.close();

    // SystemMenu: fires on RELEASE-INSIDE (type 3 — screens.js ROP5_SYS_TOUCH_ACTIVATE @0x1523c4-ce).
    router.showPage('menu', ['CancelBtn']);
    router.open('menu');
    const mrect = router.rowsOf('menu').find((r) => r.panel === 'CancelBtn').rect;
    const mp = router.press(mrect.x + 2, mrect.y + 2);
    assert.equal(mp.handled, false, 'press alone does not activate SystemMenu');
    const mr = router.release(mrect.x + 2, mrect.y + 2);
    assert.equal(mr.handled && mr.panel, 'CancelBtn', 'menu activates on release-inside (type 3)');
    assert.equal(stack().split('>').pop(), 'gameMenu', 'SystemMenu CancelBtn reopens gameMenu (SetGameState(5,1) @0x15229c)');

    // GameMenu Save -> popup type 0 -> tick runs SaveDataType(0) @0x12e2f9 -> AllTouch closes.
    router.showPage('gameMenu', ['SaveBut']);
    router.open('gameMenu');
    t = tapRow('gameMenu', 'SaveBut');
    assert.equal(t.handled && t.panel, 'SaveBut');
    assert.equal(stack().split('>').pop(), 'popup', 'ShowForm(8)+SetCommonType(0) @0x14aa24');
    router.tick();
    assert.equal(saves[saves.length - 1], 0, 'SaveDataType(0) @0x12e2f9 fired on tick via the save executor');
    t = tapRow('popup', 'AllTouch');
    assert.equal(t.handled && t.panel, 'AllTouch', '_pnlAllTouch__OnKeypress @0x12e314 at mode 2');
    assert.equal(stack().split('>').pop(), 'gameMenu', 'popup closed by the AllTouch tap');

    // Collection is a PARK, and the route never strands the player.
    const coll = router.open('collection');
    assert.equal(coll.opened, false);
    assert.match(coll.refusal, /^rop5-router-form-unwired:collection/);
    router.showPage('route', ['CollectionBtn']);
    router.open('route');
    const before = stack();
    tapRow('route', 'CollectionBtn');
    assert.equal(stack(), before, 'close-aborted: the route stays open (no dead end)');
    const tail = router.logOf().slice(-1)[0];
    assert.match(tail.reason, /rop5-router-target-unavailable:collection/);

    ctx.record({ rop5RouterTouch: { saves, finalStack: stack() } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-router', 'rop5-touch-save', 'rop5-popup-dismiss'] },
      saves,
    };
  },
};

test('rop5-mobile-router-touch', async () => {
  await rop5MobileRouterTouch.run({ record() {} });
});

/**
 * P5-X (save by touch): the touch save leg round-trips REAL checkpoint bytes
 * (the same `writeRoP5Save`/`readRoP5Save` the boot loop uses): the router's
 * popup-YES arm runs a host save that writes the SfA + Dg lanes under
 * `roomofprey5.*`, and a reload-style read lands on the saved lanes. This
 * upgrades the S-mobile 5.3 finding from "host-driven save" toward a
 * touch-driven save lane; the browser mount (boot.js) is the recorded
 * handoff hunk.
 */
const rop5MobileSaveTouch = {
  id: 'rop5-mobile-save-touch',
  title: 'Game pack 5 mobile: the touch save path writes roomofprey5.dg.0 + roomofprey5.sfa through the router popup-YES arm and a reload-style read-back lands on the saved lanes',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'save', 'touch', 'seam'],
  run: async () => {
    const forms = await routerForms();
    const store = new Map();
    const storage = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    };
    const router = createRoP5FormRouter({
      forms,
      surface: { width: 358, height: 239 },
      save: () => {
        const ed = createRoP5EmptyPayload('ed');
        writeRoP5Save(storage, {
          sfa: { 0: { vib: 1, bg: 40, eff: 60, voice: 100 } },
          dg: { 0: { stamp: new Array(8).fill(0), ed } },
        }, 4242);
        return { saved: true };
      },
    });
    router.showPage('gameMenu', ['SaveBut']);
    router.open('gameMenu');
    const gm = router.rowsOf('gameMenu').find((r) => r.panel === 'SaveBut');
    router.press(gm.rect.x + 2, gm.rect.y + 2);
    router.release(gm.rect.x + 2, gm.rect.y + 2);
    router.tick();
    const pop = router.rowsOf('popup').find((r) => r.panel === 'AllTouch');
    router.press(pop.rect.x + 2, pop.rect.y + 2);
    router.release(pop.rect.x + 2, pop.rect.y + 2);
    const keys = [...store.keys()].sort();
    assert.deepEqual(keys, ['roomofprey5.dg.0', 'roomofprey5.sfa'], 'the pack-5 save namespace is written by the touch flow');
    const back = readRoP5Save(storage, [0]);
    assert.deepEqual(Object.keys(back.state.sfa), ['0'], 'reload reads the option lane back');
    assert.ok(back.state.dg['0'], 'reload lands on the saved chapter lane');
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-touch-save', 'rop5-save-reload-seam'] },
      keys,
    };
  },
};

test('rop5-mobile-save-touch', async () => {
  await rop5MobileSaveTouch.run({ record() {} });
});

/** A hand-built collection model in `buildRoP5CollectionState` shape so the
 *  router's pageable screen can be driven by touch WITHOUT loading the (git-
 *  ignored) xlsx pack in the phone lane. The real per-sheet counts and Korean
 *  text are byte-proven in `tests/rop5-screens.test.js`; the item object here
 *  carries the SAME fields the view reads (`unlocked`, `title`). */
function fakeCollectionState() {
  const mk = (n, unlockedUpTo) => Array.from({ length: n }, (_, i) => ({
    index: i, unlocked: i < unlockedUpTo, title: unlockedUpTo > i ? `수집 ${i}` : null,
  }));
  const items = {
    [ROP5_COLLECTION_CATEGORY.CHARACTER]: mk(53, 8),
    [ROP5_COLLECTION_CATEGORY.CASEFILE]: mk(304, 0),
    [ROP5_COLLECTION_CATEGORY.LOCATION]: mk(76, 0),
    [ROP5_COLLECTION_CATEGORY.MISCELLANY]: mk(161, 0),
  };
  return {
    activeCategory: ROP5_COLLECTION_CATEGORY.CHARACTER,
    selectedIndex: 0,
    items,
    counts: { total: 594, unlocked: 8, byCategory: { 0: { total: 53, unlocked: 8 } } },
  };
}

/**
 * P5-AC (collection by finger): the collection opens as a PAGEABLE screen.
 * The native tab bar (form 58 @0x1272ed) registers via custom input
 * (@0x125e35/@0x12b615, undecoded) so its rest layout is refused by name;
 * the router serves a port page whose rows always rest inside the 358x239
 * phone surface. A real tap switches category, pages, selects a collected
 * item, and a tap on an UNCOLLECTED tile answers with a data refusal
 * (`rop5-collection-item-locked`, the locked look @0x12ac62) — never a crash.
 */
const rop5MobileCollectionTouch = {
  id: 'rop5-mobile-collection-touch',
  title: 'Game pack 5 mobile: the collection opens as a finger-pageable screen (category tabs + page next/prev + select) and a locked tile is a non-crashing refusal',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'collection', 'menu', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const router = createRoP5FormRouter({
      forms,
      surface: { width: 358, height: 239 },
      collection: fakeCollectionState(),
      save: () => ({ saved: true }),
    });
    const tapCenter = (rect) => {
      const cx = rect.x + Math.trunc(rect.w / 2);
      const cy = rect.y + Math.trunc(rect.h / 2);
      const p = router.press(cx, cy);
      const q = router.release(cx, cy);
      return p.handled ? p : q;
    };
    const rows = () => router.rowsOf('collection');
    const inBounds = (r) => r.rect.x >= 0 && r.rect.y >= 0
      && r.rect.x + r.rect.w <= 358 && r.rect.y + r.rect.h <= 239;

    // ENTER the collection straight (the host opens it after route case 8).
    assert.equal(router.open('collection').opened, true);
    // The collection mounts on its intro landing (form 55); tapping the
    // character tab and running the genuine tab-close ticks commits the
    // character page (form 56) with its pageable item rows.
    tapCenter(rows().find((r) => r.kind === 'tab' && r.id === ROP5_COLLECTION_CATEGORY.CHARACTER).rect);
    for (let i = 0; i < ROP5_COLLECTION_TAB_CLOSE_TICKS; i += 1) router.tick();
    const initial = rows();
    assert.equal(initial.filter((r) => r.kind === 'tab').length, 4, 'four category tabs');
    assert.ok(initial.every(inBounds), 'every pageable row rests inside the phone surface');
    assert.equal(initial.filter((r) => r.kind === 'item' && r.unlocked).length, 3, 'first page shows three collected portraits');
    assert.equal(initial.filter((r) => r.kind === 'item' && !r.unlocked).length, 0);

    // page forward (character has 53 entries => 11 pages of 5).
    const next = initial.find((r) => r.kind === 'next');
    tapCenter(next.rect);
    assert.ok(router.logOf().some((e) => e.fx === 'collection-page'), 'page step published');
    // on page 1 (idx 5..9) idx 5 collected, 6.. uncollected -> a locked tap refuses, no crash.
    assert.deepEqual(rows().filter((r) => r.kind === 'item').map((r) => r.id), [3, 4, 5]);
    tapCenter(rows().find((r) => r.kind === 'next').rect);
    const page2 = rows();
    const locked = page2.find((r) => r.kind === 'item' && !r.unlocked);
    assert.ok(locked, 'page 2 exposes an uncollected portrait');
    const lt = tapCenter(locked.rect);
    assert.equal(lt.handled, true, 'a locked tap is answered');
    assert.ok(router.logOf().some((e) => /rop5-collection-item-locked/.test(String(e.reason ?? ''))),
      'the locked tile refuses by name (@0x12ac62), never throws');
    // selecting a collected tile publishes a selection.
    const un = page2.find((r) => r.kind === 'item' && r.unlocked);
    tapCenter(un.rect);
    assert.ok(router.logOf().some((e) => e.fx === 'collection-character-select'), 'a collected portrait selects');
    // switch category by a real tab tap (CaseFile).
    const tab = rows().find((r) => r.kind === 'tab' && r.id === ROP5_COLLECTION_CATEGORY.CASEFILE);
    // After the select, the detail-prev pager overlay covers the tab
    // centre on the phone surface; tap the tab's exposed right strip and
    // run the genuine tab-close ticks so the switch commits.
    const tabX = tab.rect.x + tab.rect.w - 2;
    const tabY = tab.rect.y + Math.trunc(tab.rect.h / 2);
    router.press(tabX, tabY);
    router.release(tabX, tabY);
    for (let i = 0; i < ROP5_COLLECTION_TAB_CLOSE_TICKS; i += 1) router.tick();
    assert.ok(router.logOf().some((e) => e.fx === 'collection-category' && e.category === ROP5_COLLECTION_CATEGORY.CASEFILE),
      'the category tab switches by touch');
    // cancel leaves.
    tapCenter(rows().find((r) => r.kind === 'cancel').rect);
    assert.deepEqual(router.stackOf(), [], 'cancel closes the collection');

    ctx.record({ rop5CollectionTouch: { rows: initial.length } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-collection', 'rop5-collection-pageable'] },
      rows: initial.length,
    };
  },
};

test('rop5-mobile-collection-touch', async () => {
  await rop5MobileCollectionTouch.run({ record() {} });
});

/**
 * P5-AC (options volume by finger -> audio): the options screen's three sound
 * lines write the three audio buses (BGM/FX/voice, 0..100) end to end. A real
 * tap on a settled line button produces the `{type:'volume'}` effect, which
 * the router delivers to the host audio (`SetBGSndVol/Eff/Voice`
 * @0x11b1e9/@0x11b215/@0x11b259); the SAME audio model then reads the value
 * back into its mix (`trunc(ev*opt/100)` @0x10ea41). The phone surface rows
 * overlap at the corners (the port clamp), so the gesture is a CENTRE tap.
 */
const rop5MobileOptionsVolumeAudio = {
  id: 'rop5-mobile-options-volume-audio',
  title: 'Game pack 5 mobile: an options sound-line tap writes the BGM/FX/voice bus in the audio model (SetBGSndVol @0x11b1e9) and the model reads it back into the mix by touch',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'options', 'audio', 'volume', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    let reducer = createRoP5Audio({ soundCount: 4177 }); // SOUND rows proven round 1
    const audio = {
      playUiSound() {},
      setOption(bus, value) {
        reducer = audioHandle(reducer, { k: 'optVol', which: bus, value }).state;
      },
    };
    const router = createRoP5FormRouter({
      forms, surface: { width: 358, height: 239 }, audio, save: () => ({ saved: true }),
    });
    const tapCenter = (rect) => {
      const cx = rect.x + Math.trunc(rect.w / 2);
      const cy = rect.y + Math.trunc(rect.h / 2);
      const p = router.press(cx, cy);
      const q = router.release(cx, cy);
      return p.handled ? p : q;
    };
    const rowRect = (screen, panel) => {
      const r = router.rowsOf(screen).find((x) => x.panel === panel);
      assert.ok(r, `${screen}/${panel} is a wired row`);
      return r.rect;
    };
    assert.equal(reducer.opt.bg, ROP5_OPT_VOL_DEFAULTS.bg, 'fresh BGM bus is 40');
    router.showPage('route', ['OptionBtn']);
    router.showPage('options', ['SoundBtnA', 'Sound_Line1_RBtn', 'Sound_Line2_LBtn', 'Sound_Line3_RBtn']);
    router.open('route');
    tapCenter(rowRect('route', 'OptionBtn'));
    // Form 43 close is a genuine 8-tick transition before options mounts.
    for (let i = 0; i < ROP5_ROUTE_CLOSE_TICKS; i += 1) router.tick();
    assert.deepEqual(router.stackOf().map((f) => f.screen), ['options'], 'route -> options by touch');
    tapCenter(rowRect('options', 'SoundBtnA'));
    tapCenter(rowRect('options', 'Sound_Line1_RBtn'));
    assert.equal(reducer.opt.bg, 50, 'BGM bus written by a real options tap (40 -> 50)');
    assert.equal(rop5MixVol(100, reducer.opt.bg), 50, 'audio model reads the BGM bus back into the mix');
    tapCenter(rowRect('options', 'Sound_Line2_LBtn'));
    assert.equal(reducer.opt.eff, 50, 'FX bus written (60 -> 50)');
    assert.equal(rop5MixVol(80, reducer.opt.eff), 40, 'a 80-vol FX event mixes through the eff bus');
    tapCenter(rowRect('options', 'Sound_Line3_RBtn'));
    assert.equal(reducer.opt.voice, 100, 'voice level 10 -> R clamps at 10 -> 100 (@0x14d280)');
    assert.equal(rop5MixVol(60, reducer.opt.voice), 60, 'voice bus read back into the mix');
    ctx.record({ rop5OptionsVolumeAudio: { bg: reducer.opt.bg, eff: reducer.opt.eff, voice: reducer.opt.voice } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-options-volume', 'rop5-audio-readback'] },
      opt: { bg: reducer.opt.bg, eff: reducer.opt.eff, voice: reducer.opt.voice },
    };
  },
};

test('rop5-mobile-options-volume-audio', async () => {
  await rop5MobileOptionsVolumeAudio.run({ record() {} });
});

/**
 * P5-BC (inquiry by finger): the interrogation screen mounts from the op150
 * park model, the start tap releases 'resolveInquiryOpen' (native state-1 leg
 * @0x17edfc -> ExitInquiryTitle @0x140c6e), op152 answers arrive and the L/R
 * arrows walk the cursor (MoveAns @0x17f42e clamp @0x17f450-62), QuestBut
 * confirms (SelectCurAns @0x17f090 -> 'resolveInquiryAns'), IntuBut opens the
 * offline-notice popup (@0x17f288, req 0x13) — never a crash.
 */
const rop5MobileInquiryTouch = {
  id: 'rop5-mobile-inquiry-touch',
  title: 'Game pack 5 mobile: the inquiry opens from the op150 model, answers move by arrow taps and the confirm releases the park; the offline intuition tap opens the type-8 notice popup',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'inquiry', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const router = createRoP5FormRouter({ forms, surface: { width: 358, height: 239 }, save: () => ({ saved: true }) });
    const tapCenter = (rect) => {
      const cx = rect.x + Math.trunc(rect.w / 2);
      const cy = rect.y + Math.trunc(rect.h / 2);
      const p = router.press(cx, cy);
      const q = router.release(cx, cy);
      return p.handled ? p : q;
    };
    const inBounds = (r) => r.rect.x >= 0 && r.rect.y >= 0
      && r.rect.x + r.rect.w <= 358 && r.rect.y + r.rect.h <= 239;
    const opened = router.vmOpen('inquiry', { question: '범인은 누구인가?', timeMs: 30000 });
    assert.equal(opened.opened, true, 'the screen mounts with the op150 model');
    let rows = router.rowsOf('inquiry');
    assert.equal(rows.length, 1, 'only the all-touch answers in the start state (@0x17eac4)');
    assert.ok(rows.every(inBounds), 'every row rests inside the phone surface');
    tapCenter(rows[0].rect);
    // [p5-S06] P5-C28: the title tap only starts the outro; the tick's [0x1d4]
    // end queues resolveInquiryOpen.
    assert.deepEqual(router.vmVerbs(), []);
    let iv = roP5InquiryTick(router.vmViewOf('inquiry'));
    assert.equal(iv.fx[0].verb, 'resolveInquiryOpen', 'the [0x1d4] end @0x17f6e0');
    assert.equal(router.vmSetView('inquiry', iv), true);
    // op152 arrives (SetInquiryAns @0x1493e8 stores 7 s16 + state 1 @0x149436)
    const view = roP5InquirySetAnswers(router.vmViewOf('inquiry'), [4, 1, 7, -1, -1, -1, -1]);
    assert.equal(router.vmSetView('inquiry', view), true);
    // [p5-S06] two ticks clear the quest-in intro (QuestBut hidden meanwhile)
    router.vmSetView('inquiry', roP5InquiryTick(router.vmViewOf('inquiry')));
    router.vmSetView('inquiry', roP5InquiryTick(router.vmViewOf('inquiry')));
    rows = router.rowsOf('inquiry');
    assert.equal(rows.length, 6, 'answer mode: AllTouch + LBut/RBut/QuestBut + Info/Intu');
    const byPanel = (panel) => router.rowsOf('inquiry').find((r) => r.panel === panel);
    tapCenter(byPanel('pnlRBut').rect);
    assert.equal(router.vmViewOf('inquiry').cursor, 1, 'RBut moved the cursor (MoveAns @0x17f42e)');
    tapCenter(byPanel('pnlIntuBut').rect);
    // [P5-G09] offline: inquiry.js answers pnlIntuBut with fx 'offline-notice'
    // (kind 'intuition', via UseIntuition @0x17f288 req 0x13); the router opens
    // CommonPopup type 8 carrying ROP5_OFFLINE_INTUITION_TEXT over the inquiry.
    assert.ok(router.logOf().some((e) => e.fx === 'offline-notice' && e.kind === 'intuition' && e.screen === 'inquiry'),
      'the intuition tap logs an offline-notice for intuition (@0x17f288), no throw');
    assert.ok(router.logOf().some((e) => e.fx === 'open' && e.screen === 'popup' && e.popupType === 8
      && /오프라인 모드에서는 직감 힌트/.test(String(e.popupText ?? ''))),
      'the offline-notice popup opens as CommonPopup type 8 carrying the intuition text');
    assert.deepEqual(router.stackOf().map((f) => f.screen), ['inquiry', 'popup'],
      'the type-8 notice sits over the inquiry');
    assert.equal(router.vmViewOf('inquiry').cursor, 1, 'the notice does not move the inquiry cursor');
    // Dismiss it through the real router: the type-8 AllTouch (@0x12e314) closes only the popup.
    const noticeRow = router.rowsOf('popup').find((r) => r.panel === 'AllTouch');
    assert.ok(noticeRow, 'the type-8 notice exposes its AllTouch row');
    tapCenter(noticeRow.rect);
    assert.deepEqual(router.stackOf().map((f) => f.screen), ['inquiry'],
      'the AllTouch tap dismisses the notice popup back to the inquiry');
    assert.ok(router.logOf().some((e) => e.fx === 'popup-dismiss' && e.type === 8),
      'the dismissal is recorded as a type-8 popup-dismiss (@0x12e314)');
    tapCenter(byPanel('pnlRBut').rect);
    tapCenter(byPanel('pnlRBut').rect);
    assert.equal(router.vmViewOf('inquiry').cursor, 2, 'cursor clamps at count-1 = 2 (@0x17f458-62)');
    tapCenter(byPanel('pnlQuestBut').rect);
    // [p5-S06] P5-C28 QuestBut pauses timer 1 and starts the quest-out; the
    // popup YES carries the SET_26 result at the [0xf0] end.
    assert.deepEqual(router.vmVerbs(), [{ screen: 'inquiry', verb: 'inquiryTimerPause', args: [true] }],
      'ETimerPause(1,1) @0x17ea66');
    iv = roP5InquiryTick(router.vmViewOf('inquiry'));
    assert.equal(iv.stage, 'confirm');
    iv = roP5InquiryTick(roP5InquirySelectPopYesNo(iv, true).view);
    assert.equal(iv.stage, 'verdict');
    assert.ok((iv.fx ?? []).some((f) => f.type === 'vm-verb' && f.verb === 'resolveInquiryAns'),
      'SelectCurAns at the [0xf0] end @0x17f7be');
    router.vmSetView('inquiry', iv);
    // op154 leg -> closing, then the sprite end (OnSpriteEnd @0x17f670) leaves
    assert.equal(router.vmSetView('inquiry', roP5InquiryEndClosed(roP5InquiryClose(router.vmViewOf('inquiry')))), true);
    router.close();
    assert.deepEqual(router.stackOf(), [], 'leaving the inquiry uncovers the game');
    ctx.record({ rop5InquiryTouch: { rows: rows.length, verbs: 2 } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-inquiry', 'rop5-inquiry-verbs'] },
      rows: rows.length,
    };
  },
};

test('rop5-mobile-inquiry-touch', async () => {
  await rop5MobileInquiryTouch.run({ record() {} });
});

/**
 * P5-BC (subs band by finger): the quiz band shows five clue rows
 * (pnlClue_00..04, regs 7..11, OnConstruct @0x10403c). A clue tap before the
 * answer stage or beyond the revealed count refuses by name exactly like the
 * native gate (@0x180a14: shown > idx && s8[0x116] == 4); a legal tap arms
 * the 100/-10 verdict countdown (@0x1802ca/@0x1806fe) that ends in
 * 'resolveSubs'.
 */
const rop5MobileSubsTouch = {
  id: 'rop5-mobile-subs-touch',
  title: 'Game pack 5 mobile: the subs band shows five clue rows, gates illegal taps by name and a legal clue tap runs the verdict to the resolveSubs leg',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'subs', 'quiz', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const router = createRoP5FormRouter({ forms, surface: { width: 358, height: 239 }, save: () => ({ saved: true }) });
    const tapCenter = (rect) => {
      const cx = rect.x + Math.trunc(rect.w / 2);
      const cy = rect.y + Math.trunc(rect.h / 2);
      const p = router.press(cx, cy);
      const q = router.release(cx, cy);
      return p.handled ? p : q;
    };
    const base = createRoP5SubsView({
      idx: 0, text: '지하철 방송',
      clueTexts: ['A', 'B', 'C', 'D', 'E'], clueAns: [0, 1, 0, 0, 0], doneScript: -1,
    });
    assert.equal(router.vmOpen('subs', base).opened, true);
    let rows = router.rowsOf('subs');
    assert.equal(rows.filter((r) => r.kind === 'clue').length, 5);
    assert.ok(rows.every((r) => r.rect.y + r.rect.h <= 239), 'clue rows stay on the phone surface');
    // illegal: intro stage clue tap -> named refusal, no crash
    const hit = roP5SubsHit(rows, rows[0].rect.x + 2, rows[0].rect.y + 2);
    const early = roP5SubsActivate(base, hit);
    assert.equal(early.fx[0].type, 'refusal');
    tapCenter(rows[0].rect);
    assert.ok(router.logOf().some((e) => /rop5-subs-clue-out-of-stage/.test(String(e.reason ?? ''))),
      'the gate @0x180a1c-22 refuses by name through the touch path');
    // reveal 3 clues (s16[0x130]), answer stage
    assert.equal(router.vmSetView('subs', roP5SubsReveal(router.vmViewOf('subs'), 3)), true);
    rows = router.rowsOf('subs');
    assert.equal(rows.filter((r) => r.kind === 'clue' && r.revealed).length, 3);
    // a hidden clue still refuses
    tapCenter(rows[4].rect);
    assert.ok(router.logOf().some((e) => /rop5-subs-clue-not-shown/.test(String(e.reason ?? ''))),
      'the gate @0x180a14-1a refuses un-revealed rows');
    // legal tap on clue 1 -> state 5 highlight (@0x1802c8); the subtitle card
    // now publishes at the state-11 confirm entry (@0x180326).
    tapCenter(rows[1].rect);
    const v = router.vmViewOf('subs');
    assert.equal(v.selected, 1);
    assert.equal(v.stage, 'highlight');
    assert.equal(v.verdictTimer, 100, 'timer armed 0x64 @0x1802c8');
    // drive state 5 (10f) -> state 6 (10f) -> state 11 confirm
    let cv = v;
    for (let i = 0; i < 30 && cv.stage !== 'confirm'; i += 1) { cv = roP5SubsTick(cv); router.vmSetView('subs', cv); }
    assert.equal(cv.stage, 'confirm');
    assert.equal(cv.subtitle.text, 'B', 'the subtitle text is the tapped clue string');
    assert.equal(cv.subtitle.flag, 0, '[0x144] is calloc/memset-only -> flag always 0');
    assert.equal(cv.subtitle.element, 7, 'flag==0 pins the card sprite to element 7 (@0x12ea9f)');
    assert.ok(cv.fx.some((e) => e.type === 'popup' && e.element === 7 && e.text === 'B'),
      'the confirm tick publishes the card through the real touch path as data');
    ctx.record({ rop5SubsTouch: { clueRows: 5, meter: cv.meter, subtitleElement: cv.subtitle.element } });
    // [p5-EC] THE DONE-SCRIPT LEG (@0x180432 -> RunEventScript @0x150ea4).
    // This band opened with doneScript: -1, so YES then ticking to done must
    // resolve the park but emit NO run-event-script (DA §7).
    let dv = roP5SubsSelectPopYesNo(cv, true).view;
    let legs = [];
    for (let i = 0; i < 60 && !dv.done; i += 1) { dv = roP5SubsTick(dv); legs = legs.concat(roP5SubsVerbs(dv)); }
    assert.equal(dv.done, true, 'the -1 band still reaches done');
    assert.ok(legs.some((e) => e.verb === 'resolveSubs'), 'resolveSubs releases the park');
    assert.equal(legs.filter((e) => e.type === 'run-event-script').length, 0,
      'a -1 done-script (@0x138) fires nothing — no spurious RunEventScript');
    // [p5-S05] P5-C03: a band whose op160 names the film/done lanes fires the
    // CORRECT leg at the state-7 film end ([0x136]=b @0x180962). op160 (a=0,
    // b=385 film, c=386 done, d=2 damage); the tapped clue 1 matches answer 1.
    let dv2 = createRoP5SubsView({ idx: 0, text: 'X', clueTexts: ['A', 'B', 'C', 'D', 'E'], clueAns: [0, 1, 0, 0, 0], answer: 1 });
    dv2 = roP5SubsSetQuestion(dv2, 0, 'Q', 385, 386, 2); // [0x136]=385, [0x138]=386, [0x132]=2
    assert.equal(dv2.filmScript, 385, 'op160 b carries the film id (@0x180540)');
    assert.equal(dv2.doneScript, 386, 'op160 c carries the wrong-leg id (@0x18054e)');
    dv2 = roP5SubsActivate(roP5SubsReveal(dv2, 5), roP5SubsHit(roP5SubsRows(dv2, 358, 239), roP5SubsRows(dv2, 358, 239)[1].rect.x + 2, roP5SubsRows(dv2, 358, 239)[1].rect.y + 2)).view;
    for (let i = 0; i < 30 && dv2.stage !== 'confirm'; i += 1) dv2 = roP5SubsTick(dv2);
    assert.equal(dv2.stage, 'confirm');
    dv2 = roP5SubsSelectPopYesNo(dv2, true).view;
    const fires = [];
    for (let i = 0; i < 60 && !dv2.done; i += 1) { dv2 = roP5SubsTick(dv2); for (const e of roP5SubsVerbs(dv2)) if (e.type === 'run-event-script') fires.push(e.id); }
    assert.deepEqual(fires, [385], 'the correct leg fires the film id exactly once (@0x180962)');
    assert.equal(dv2.doneScriptFired, true, 'guarded so a re-tick never re-fires');
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-subs', 'rop5-subs-gates', 'rop5-subs-subtitle', 'rop5-subs-fire-legs'] },
      rows: rows.length,
    };
  },
};

test('rop5-mobile-subs-touch', async () => {
  await rop5MobileSubsTouch.run({ record() {} });
});

/**
 * P5-BC (insight by finger): the two-column insight view (form 22) moves its
 * cursors with the four arrow buttons (@0x17de05 family), the buy/insight
 * lanes refuse by name (server-fed), YES answers with sound 91 (@0x17d91c)
 * and the teardown leg (OnSpriteEnd @0x17e010 -> ExitInsight @0x140e8c)
 * publishes 'resolveInsight'.
 */
const rop5MobileInsightTouch = {
  id: 'rop5-mobile-insight-touch',
  title: 'Game pack 5 mobile: the insight view moves by the four arrow taps, refuses the server lanes by name and answers YES with its sound + park verb',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'insight', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const played = [];
    const router = createRoP5FormRouter({
      forms,
      surface: { width: 358, height: 239 },
      audio: { playUiSound: (id) => played.push(id) },
      save: () => ({ saved: true }),
    });
    const tapCenter = (rect) => {
      const cx = rect.x + Math.trunc(rect.w / 2);
      const cy = rect.y + Math.trunc(rect.h / 2);
      const p = router.press(cx, cy);
      const q = router.release(cx, cy);
      return p.handled ? p : q;
    };
    const model = createRoP5InsightView({ stage: 'select', left: ['을', '를', '이'], right: ['본다', '듣다'], candles: 5, text: '직감이 섬광처럼 스친다', scripts: [440, 441], solution: [1, 0] });
    assert.equal(router.vmOpen('insight', model).opened, true);
    const rows = router.rowsOf('insight');
    // [p5-S06] P5-C27: 9 S2 select rows (YES/NO are S3-only, @0x17d278).
    assert.equal(rows.length, 9, 'the 9 S2 select rows');
    assert.ok(rows.every((r) => r.rect.x >= 0 && r.rect.y >= 0 && r.rect.x + r.rect.w <= 358 && r.rect.y + r.rect.h <= 239));
    const byPanel = (panel) => (router.rowsOf('insight') ?? []).find((r) => r.panel === panel);
    const tick = () => router.vmSetView('insight', rop5InsightTick(router.vmViewOf('insight')));
    tapCenter(byPanel('pnlLDownBut').rect);
    assert.equal(router.vmViewOf('insight').leftCursor, 1);
    for (let i = 0; i < 3; i += 1) tick(); // the 3-frame lockout @0x17dde6
    tapCenter(byPanel('pnlRUpBut').rect);
    assert.equal(router.vmViewOf('insight').rightCursor, 1, 'RUp wraps 0 -> n-1 (2 right items)');
    for (let i = 0; i < 3; i += 1) tick();
    tapCenter(byPanel('pnlRDownBut').rect);
    assert.equal(router.vmViewOf('insight').rightCursor, 0, 'RDown wraps 1 -> 0');
    // Plus -> S3 confirm is a LOCAL leg (sound 89, no netlane refusal).
    tapCenter(byPanel('pnlPlusBut').rect);
    assert.equal(router.vmViewOf('insight').stage, 'confirm');
    assert.ok(!router.logOf().some((e) => /rop5-insight-netlane-refused/.test(String(e.reason ?? ''))),
      'Plus is a local S2 -> S3 leg (@0x17da60)');
    tick(); // the YES/NO intros
    assert.ok((router.rowsOf('insight') ?? []).some((r) => r.panel === 'pnlYesBut'), 'the S3 YES row is live');
    // [p5-S05] P5-C04: YES both-cursor compare -> correct here (left 1, right 0
    // vs answer key [1,0]); sounds 94 (S4) then 91 (YES).
    tapCenter(byPanel('pnlYesBut').rect);
    let v = router.vmViewOf('insight');
    assert.equal(v.answer, 'yes', 'YES @0x17d900');
    assert.equal(v.stage, 'verdict');
    assert.equal(v.verdict, true, 'both cursors match the answer key');
    assert.deepEqual(played, [87, 87, 87, 89, 94, 91], 'PressUpDown 87 x3, Plus 89, S4 94 + YES 91');
    // the correct path waits for the AllTouch tap, then the S6/S7 chain fires 440
    v = rop5InsightTick(v);
    assert.equal(v.phase, 'wait-tap', 'sound 95 @0x17e34e');
    router.vmSetView('insight', v);
    const all = roP5InsightRows(v, 358, 239);
    assert.equal(all.length, 1, 'only the S4 correct-path AllTouch is live');
    assert.equal(all[0].panel, 'pnlAllTouch');
    tapCenter(all[0].rect);
    v = router.vmViewOf('insight');
    assert.equal(v.phase, 'exit-mot');
    let last = [];
    for (let i = 0; i < 30 && !v.done; i += 1) {
      v = rop5InsightTick(v);
      router.vmSetView('insight', v);
      if (v.done) last = v.fx;
    }
    assert.equal(v.done, true, 'S7 ExitInsight @0x140e94');
    assert.deepEqual(last.find((f) => f.type === 'vm-verb').args, [440], 'the correct leg fires d=440');
    router.close();
    assert.deepEqual(router.stackOf(), []);
    ctx.record({ rop5InsightTouch: { rows: rows.length, sound: played[0] ?? null } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-insight', 'rop5-insight-verbs'] },
      rows: rows.length,
    };
  },
};

test('rop5-mobile-insight-touch', async () => {
  await rop5MobileInsightTouch.run({ record() {} });
});

async function loadTables() {
  const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
  return parseRoP5Tables(data);
}

/**
 * P5-CC (char popup by finger): op204's type word is DECODED (kind #5,
 * @0x112c6e -> SetShowPopup @0x1461dc), the popup rides FORM 29 page 4, and
 * its text is real pack data: the name comes from SET_17 u32@+4
 * (_pnlFileNameTxt @0x143fd8) and the description template from SET_6
 * through GetCharIndex @0x18d478 (_pnlFileDscTxt @0x143e78). The all-touch
 * release closes it and queues 'closePopup' — the [ev+0xcf] park byte's
 * resolver (ProcShowPopup @0x13fcd6, clear @0x13fce2). The census block that
 * stopped at `wait-unported:popup-char(op204:id3)` now has a mountable,
 * tappable screen.
 */
const rop5MobilePopupCharTouch = {
  id: 'rop5-mobile-popup-char-touch',
  title: 'Game pack 5 mobile: op204\'s char popup mounts as form 29 page 4 with its shipped SET_17 name, and the all-touch release drains the closePopup park verb',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'popup', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const tables = await loadTables();
    const played = [];
    const router = createRoP5FormRouter({
      forms,
      surface: { width: 358, height: 239 },
      audio: { playUiSound: (id) => played.push(id) },
      save: () => ({ saved: true }),
    });
    const ch = rop5InfoPopupContent(tables, 4, 3);
    assert.equal(ch.text, '배준혁', 'SET_06[3] resolves to 배준혁 (@0x143f6a)');
    const opened = router.vmOpen('popupChar', { ...ch });
    assert.equal(opened.opened, true, 'op204 kind 5 mounts the form-29 port page');
    assert.ok(opened.rows.every((r) => r.rect.x >= 0 && r.rect.y >= 0
      && r.rect.x + r.rect.w <= 358 && r.rect.y + r.rect.h <= 239), 'every row rests inside the phone surface');
    const at = opened.rows.find((r) => r.kind === 'alltouch');
    const cx = at.rect.x + 3; const cy = at.rect.y + 3;
    router.press(cx, cy);
    const rel = router.release(cx, cy);
    assert.equal(rel.handled, true, 'release inside activates (@0x1a067e -> type 3 @0x1440ba)');
    assert.deepEqual(router.stackOf(), [], 'ClosePopup @0x14403c tore the form down');
    assert.deepEqual(router.vmVerbs(), [{ screen: 'popupChar', verb: 'closePopup' }],
      'the shared [ev+0xcf] park lifts via its named resolver');
    const oob = rop5InfoPopupContent(tables, 4, 999);
    assert.match(oob.refusals[0], /rop5-info-popup-id-oob:4:999/, 'an illegal id refuses BY NAME through the data lane, never throws');
    ctx.record({ rop5PopupCharTouch: { rows: opened.rows.length, nameLen: ch.text.length } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-popup-char', 'rop5-popup-char-close'] },
      rows: opened.rows.length,
    };
  },
};

test('rop5-mobile-popup-char-touch', async () => {
  await rop5MobilePopupCharTouch.run({ record() {} });
});

/**
 * P5-CC (printpopup by finger): op71 is NOT the print pipeline —
 * SetPrintTextPopup @0x13f0cc = ShowCommonPopup(3) @0x13f0dc + the text into
 * [popup+0x144] (@0x12e3f8) + [ev+0x48]=1 (@0x13f10e). The all-touch release
 * dismisses AND clears the park (@0x12e34a -> 'resolvePrintPopup'); the
 * byte-exact gate also pins that types 1/2 NEVER respond to an all-touch
 * (@0x12e32c bls) — the polarity the X-touch record had backwards.
 */
const rop5MobilePrintpopupTouch = {
  id: 'rop5-mobile-printpopup-touch',
  title: 'Game pack 5 mobile: the op71 printpopup carries its string, and the all-touch release dismisses AND queues resolvePrintPopup; types 1/2 answer nothing (@0x12e326-2c)',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'popup', 'print', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const router = createRoP5FormRouter({ forms, surface: { width: 358, height: 239 }, save: () => ({ saved: true }) });
    router.showPage('popup', ['AllTouch']);
    const text = '용의자의 진술이 결정적 장면을 놓치고 있다';
    const opened = router.showScriptPopup(3, text);
    assert.equal(opened.opened, true);
    assert.ok(router.logOf().some((e) => e.fx === 'open' && e.popupText === text),
      'the frame carries the op71 string ([popup+0x144] leg @0x12e3f8)');
    const rect = router.rowsOf('popup').find((r) => r.panel === 'AllTouch').rect;
    router.press(rect.x + 2, rect.y + 2);
    router.release(rect.x + 2, rect.y + 2);
    assert.deepEqual(router.stackOf(), [], 'the all-touch dismissed the card');
    assert.deepEqual(router.vmVerbs(), [{ screen: 'popup', verb: 'resolvePrintPopup' }],
      'the tap cleared [ev+0x48] (@0x12e34a) via the named resolver');
    // the exact gate: types 1/2 hide AllTouch (@0x12eaf2: [0x172] never set)
    // and are INERT to an all-touch (@0x12e326-2c; YES/NO rows stay their lane).
    router.showScriptPopup(1);
    assert.equal(router.rowsOf('popup').find((r) => r.panel === 'AllTouch') ?? null, null, 'type 1 AllTouch row is absent (hidden @0x12eaf2)');
    assert.ok(router.stackOf().some((f) => f.screen === 'popup'), 'type 1 stayed open');
    router.close();
    ctx.record({ rop5PrintpopupTouch: { textLen: text.length } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-printpopup', 'rop5-printpopup-release'] },
      text: text.length,
    };
  },
};

test('rop5-mobile-printpopup-touch', async () => {
  await rop5MobilePrintpopupTouch.run({ record() {} });
});

/**
 * P5-DC (host frame-close): the router previously exposed only a top-of-stack
 * `close()`, so a mounted VM screen could not be torn down from the host side.
 * `closeForm(screen)` / `vmClose(screen)` destroy exactly ONE named frame (and
 * anything layered above it) — the engine's per-form SetDead @0x1a0634 +
 * OnSpriteEnd teardown. This case opens the inquiry by a real release inside
 * (the start-state all-touch @0x17eac4), then closes it BY NAME from the host
 * and proves the surface empties and the close is recorded. A close of a screen
 * that was never mounted is a no-op, never a throw.
 */
const rop5MobileInquiryHostClose = {
  id: 'rop5-mobile-inquiry-host-close',
  title: 'Game pack 5 mobile: a mounted VM screen is torn down from the HOST by name (router.closeForm/vmClose), emptying the surface; closing an absent screen is a silent no-op',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'inquiry', 'touch', 'router', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const router = createRoP5FormRouter({ forms, surface: { width: 358, height: 239 } });
    // closing a screen that is not mounted is a no-op, not a throw.
    const miss = router.closeForm('inquiry');
    assert.equal(miss.closed, false);
    assert.deepEqual([...miss.removed], [], 'a close of an absent screen removes nothing');
    // mount the inquiry from the op150 model, then answer the start all-touch by
    // a REAL release inside (touch type 3 @0x1a067e) to advance it.
    const opened = router.vmOpen('inquiry', { question: '무언가를 봤나?', timeMs: 20000 });
    assert.equal(opened.opened, true);
    const before = router.rowsOf('inquiry');
    assert.ok(before.length >= 1, 'the inquiry surface has touchable rows while mounted');
    const r0 = before[0]; // pnlAllTouch in the start stage
    const cx = r0.rect.x + 4;
    const cy = r0.rect.y + 4;
    router.press(cx, cy); // press does nothing on a vm row (proven polarity)
    const rel = router.release(cx, cy);
    assert.equal(rel.handled, true, 'the release inside fires the start leg');
    assert.equal(rel.touchType, 3);
    assert.deepEqual(router.stackOf().map((f) => f.screen), ['inquiry'], 'still mounted after the tap');
    // the HOST now closes it by name (this is the teardown the router lacked).
    const closed = router.vmClose('inquiry');
    assert.equal(closed.closed, true);
    assert.deepEqual([...closed.removed], ['inquiry']);
    assert.deepEqual(router.stackOf(), [], 'the host teardown emptied the surface');
    assert.ok(
      router.logOf().some((e) => e.fx === 'close' && e.screen === 'inquiry' && e.via === 'closeForm'),
      'the named close is recorded with the closeForm teardown',
    );
    ctx.record({ rop5InquiryHostClose: { rowsBefore: before.length, removed: [...closed.removed] } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-mobile-inquiry-host-close', 'rop5-router-frame-teardown'] },
      rows: before.length,
    };
  },
};

test('rop5-mobile-inquiry-host-close', async () => {
  await rop5MobileInquiryHostClose.run({ record() {} });
});

/**
 * The world-map node model (a trimmed buildRouteNodes result). `routeNodeRows`
 * and `selectRouteNode` only read the vector entries' `kind/index/chapter/
 * state/playable/row`, so this serializes to a plain `{vector:[...]}` the live
 * page can mount via `router().open('route', {route})`. Completion is keyed by
 * the SET_32 s16@+0 (`GetPercentGainCollByChap` @0x11ad72), incl. the -1 spacers
 * — the same zeros the desktop screens lane uses.
 */
async function worldMapNodeModel() {
  const tables = await loadTables();
  const zero = { '-1': 0 };
  for (let i = 0; i < 25; i += 1) zero[i] = 0;
  const route = buildRouteNodes(tables, offlineFreshProgress({ curChapter: 0, completion: zero }));
  const vector = route.vector.map((n) => ({
    kind: n.kind, index: n.index, chapter: n.chapter, state: n.state, playable: n.playable, row: n.row,
  }));
  return { vector };
}

/**
 * P5-GC runtime-seam twin: the SAME crossing proven deterministically without a
 * browser — the real router turns a release-inside on a node tile into an
 * enter-game record that CARRIES THE NODE (node-select __CloseForm(2) @0x15b9c4,
 * resolved offline via the gt0 gate), never a hand-fed block. The unpinned
 * refusal for an unsupplied model stays intact.
 */
const rop5MobileWorldmapCrossSeam = {
  id: 'rop5-mobile-worldmap-cross-seam',
  title: 'Game pack 5 runtime seam: the router mounts 21 node tiles, a release inside one emits enter-game carrying the tapped node (0x44 offline gt0 -> __CloseForm(2)), a locked node and a missing model refuse by name',
  layer: 'runtime-seam',
  tags: ['rop5', 'game5', 'worldmap', 'route', 'touch', 'seam'],
  run: async (ctx) => {
    const forms = await routerForms();
    const route = await worldMapNodeModel();
    const router = createRoP5FormRouter({
      forms,
      surface: { width: 358, height: 239 },
      save: () => ({ saved: true }),
    });
    // Without a model the route keeps only its native menu rows (unchanged).
    const bare = router.open('route');
    assert.equal(bare.rows.filter((x) => x.kind === 'route-node').length, 0, 'no model -> no node tiles');
    router.close();

    // The route viewport pans (HScrollBar timeline); focusChapter 5 brings
    // node 5's tile on-surface so the release-inside below can land on it.
    const opened = router.open('route', { route, focusChapter: 5 });
    const nodeRows = opened.rows.filter((x) => x.kind === 'route-node');
    assert.equal(nodeRows.length, 21, 'the 16 playable mains plus the 5 kind-3 nodes mount as tiles');
    assert.deepEqual(nodeRows.map((x) => x.nodeIndex), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 20, 21, 22, 23, 24],
      'the tiles carry the SET_32 s16@+0 ids (mains 0..15 + kind-3 20..24)');
    assert.ok(nodeRows.every((x) => x.rect.x >= 0 && x.rect.y >= 0
      && x.rect.x + x.rect.w <= 358 && x.rect.y + x.rect.h <= 239), 'every tile rests inside the phone surface');

    // The crossing effect resolves offline (gt0 gate @0x15b9ca satisfied by net.js).
    const land = routeChapterContinueLands();
    assert.equal(land.lands, true, 'ChapterContinue 0x44 answers offline -> __CloseForm(2)');
    assert.equal(land.selector, 2);
    assert.match(land.cite, /@0x15b9c4/);

    // A real release inside node 5's tile emits an enter-game CARRYING THE NODE.
    const pick = nodeRows.find((x) => x.nodeIndex === 5);
    router.press(pick.rect.x + 2, pick.rect.y + 2);
    const rel = router.release(pick.rect.x + 2, pick.rect.y + 2);
    assert.equal(rel.handled, true, 'release-inside activates (type 3 @0x1a067e)');
    assert.equal(rel.result.crossed, true, 'the tap crossed');
    assert.equal(rel.result.node, 5, 'the record carries the tapped node');
    const eg = router.takeEnterGame();
    assert.equal(eg.node, 5, 'enter-game.node == 5 (never a guessed block)');
    assert.equal(ROP5_ROUTE_HEADS[eg.node], 30006, 'node 5 -> proven head 30006 (Q-progress §1b) — the host crosses off the node');
    assert.match(eg.via, /__CloseForm\(2\) @0x15b9c4/, 'the record cites the crossing path');
    assert.deepEqual(router.stackOf(), [], 'the route frame closed');

    // selectRouteNode stays the pure reducer (the tap latch -> the 0x44 request).
    const reduced = selectRouteNode(route, pick.vectorIndex, { tapped: true, voiceBought: false, voiceFileExists: false });
    assert.equal(reduced.node.index, 5);
    assert.deepEqual(reduced.fx, [{ type: 'net', req: 0x44, name: 'cGameMainMenuRouteMap::NetCB_ChapterContinue' }],
      'the reducer still models __ProcSelectedNode @0x15bf88 -> StartNetwork(0x44) @0x15c066');

    ctx.record({ rop5WorldmapCrossSeam: { nodes: nodeRows.length, crossedNode: eg.node, head: ROP5_ROUTE_HEADS[eg.node] } });
    return {
      coverage: { maps: [], endings: [], features: ['rop5-worldmap-cross-seam', 'rop5-route-node-tiles'] },
      nodes: nodeRows.length,
    };
  },
};

test('rop5-mobile-worldmap-cross-seam', async () => {
  await rop5MobileWorldmapCrossSeam.run({ record() {} });
});
