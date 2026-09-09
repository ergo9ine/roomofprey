/**
 * S22-08 — standalone inventory and minimap DOWNs wait for the owner Render.
 *
 * QuickMenu_OnMsgOpen @0x89dbc installs MainFrame_ElementPointXY at @0x89e94;
 * QuickMenu_Render @0x89b6c draws, runs Quick_checkLoop (@0x89bf8/@0x89c78),
 * then reads stu/XY at @0x89c84/@0x89d08 and only the tail @0x89c94 calls
 * QuickMenu_checkTouchPoint @0x87af8. Two admitted DOWNs before that Render
 * produce exactly ONE key-4 (@0x87d48) and advance the selected slot once.
 * MiniMap_OnMsgOpen @0x86e04 binds IG page 12 with XY (@0x86e60); its Render
 * @0x86bd0 reads stu/XY at @0x86c58..@0x86c6c and calls the checker only at
 * @0x86c74, after the map/notice draw.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

import { hostContext, fnSource } from './helpers/host-input-source.js';
import {
  describeRoP3QuickMenu, rop3QmKey, rop3QmTap, ROP3_QM_TD_PAGES,
} from '../src/render/rop3/quickmenu.js';
import { loadTouchLayouts } from '../src/resources/rop3/touch-layout.js';

const APP = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const LAYOUTS = loadTouchLayouts(JSON.parse(fs.readFileSync(new URL('../public/assets3/shell-records.json', import.meta.url), 'utf8')));

function methodSource(name) {
  const marker = `      ${name}(`;
  const start = APP.indexOf(marker);
  assert.ok(start >= 0, `app.js rop3Session.${name} found`);
  let depth = 0;
  let i = APP.indexOf('{', start);
  for (; i < APP.length; i += 1) {
    if (APP[i] === '{') depth += 1;
    else if (APP[i] === '}') {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  assert.ok(depth === 0, `app.js rop3Session.${name} braces close`);
  return APP.slice(start, i + 1);
}

function installRouter(context) {
  vm.runInContext(`rop3Session = { ${methodSource('menuTap')} };`, context);
}

function loadDeferrals(context) {
  // The base tree predates the Render-queue latches; the router test then
  // reaches the immediate production tap and fails its first assertion.
  try {
    vm.runInContext([fnSource('rop3DeferQmTap'), fnSource('rop3DeferNbTap')].join('\n'), context);
  } catch { /* base has no deferred slots */ }
}

test('S22-08 an inventory DOWN is queued for QuickMenu_Render, not executed at the pointer', () => {
  const taps = [];
  const leaf = { kind: 'item', qm: { firstPaint: false, loop: 0 }, qmSnapshot: {} };
  const context = hostContext(3, {
    canvas: { dataset: {} },
    rop3Shell: { menu: null, leaf },
    rop3QuickMenuPendingTap: null,
    rop3LeafTap: (lx, ly) => { taps.push([lx, ly]); return 'tap'; },
    rop3Host: { menu: { handlePointer: () => 'none' } },
  });
  loadDeferrals(context);
  installRouter(context);

  assert.equal(context.rop3Session.menuTap(224, 23), 'queued', 'MainFrame_ElementPointXY latches the DOWN');
  assert.equal(context.rop3Session.menuTap(224, 23), 'queued', 'the second DOWN replaces the stored point');
  assert.deepEqual(taps, [], 'QuickMenu_checkTouchPoint @0x87af8 never runs in the pointer callback');
  assert.equal(context.rop3QuickMenuPendingTap.lx, 224);
  assert.equal(context.rop3QuickMenuPendingTap.ly, 23);
});

test('S22-08 two inventory DOWNs before one Render produce one tap', async () => {
  const taps = [];
  const q = { firstPaint: true, loop: 0 };
  const leaf = { kind: 'item', qm: q, qmSnapshot: {} };
  const context = hostContext(3, {
    canvas: { dataset: {} },
    rop3Shell: { menu: null, leaf },
    rop3QmBusy: false,
    rop3QuickMenuPendingTap: null,
    rop3Content: { textBanks: {} },
    rop3: {
      session: { wait: null, mainFrameProcess: () => 1 },
      paintQuickMenu: async () => ({ calls: [] }),
    },
    rop3LeafTap: (lx, ly) => { taps.push([lx, ly]); return 'tap'; },
  });
  vm.runInContext([fnSource('rop3DeferQmTap'), fnSource('rop3QuickMenuSlice')].join('\n'), context);
  context.rop3DeferQmTap(224, 23);
  context.rop3DeferQmTap(224, 23);
  assert.deepEqual(taps, [], 'no key before the Render');
  context.rop3QuickMenuSlice();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(taps, [[224, 23]], 'one key-4 at the QuickMenu_Render tail @0x89c94');
});

test('S22-08 a minimap DOWN is queued and consumed after MiniMap_Render draws', async () => {
  const taps = [];
  const paints = [];
  const leaf = { kind: 'minimap', nb: { tdPage: 12, shown: true, resLoaded: true, floor: null }, paper: { paperMot: 0x11 } };
  const context = hostContext(3, {
    canvas: { dataset: {} },
    rop3Shell: { menu: null, leaf },
    rop3GameStarted: true,
    rop3Mini: null,
    rop3NotebookBusy: false,
    rop3NotebookPendingTap: null,
    rop3FramePeriodMs: 50,
    rop3NotebookTextOf: () => '',
    rop3ShellText: () => '',
    rop3Catalogs: null,
    rop3CatNs: { ROP3_TEXT_BANKS: {} },
    ROP3_MINIMAP_RES_HOLDERS: [],
    rop3: {
      session: { game: {} },
      paintNotebookHud: async () => { paints.push('draw'); return { calls: [] }; },
    },
    rop3LeafTap: (lx, ly) => { taps.push([lx, ly]); return 'tap'; },
  });
  vm.runInContext([fnSource('rop3DeferNbTap'), fnSource('rop3NotebookSlice')].join('\n'), context);
  context.rop3DeferNbTap(120, 50);
  assert.deepEqual(taps, [], 'MiniMap_checkTouchPoint @0x86604 waits for the Render tail');
  context.rop3NotebookSlice();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(paints, ['draw'], 'the map frame draws first');
  assert.deepEqual(taps, [[120, 50]], 'the close act runs once after the draw @0x86c74');
});

// Quick_checkLoop @0x867e0: loop > 0 (@0x86810..@0x8682c) injects -4 (RIGHT),
// decrements loop (including +1 -> 0), clears XY/act via MainFrame_initTouchPoint
// @0x6e1d8 (@0x86824), and returns 1 so QuickMenu_Render @0x89bf8..@0x89c04
// returns without running QuickMenu_checkTouchPoint @0x89c94. loop < 0
// (@0x86830..@0x8684c) mirrors it with -3 (LEFT) and -1 -> 0 (@0x86844).
test('S22-08 final positive and negative Quick_checkLoop frames (+1->0 and -1->0) clear pending arrow touch and skip the render tail', async () => {
  function loopHarness(initialSel) {
    const q = {
      bag: [54, 55, 56, ...Array(13).fill(-1)],
      cur0: 0, sel: initialSel, count4: 3, held6: 0, init8: 0, state: 1, anim: 0,
      disasm: -1, mergeItem: -1, partner: -1, menuCur: 1, chars: 0, passCur: 0,
      frame: 8, loop: 0, cm: [[7, 0], [0, 0]], firstPaint: false,
    };
    const c = {
      lcd: { W: 240, H: 400, CX: 120, CY: 200 }, nt: false, maxFrame: () => 8,
      text: () => '', itemName: () => '', itemDsc: () => '',
      charAt: () => 0, charName: () => '', charJob: () => '', disasmOf: () => -1,
    };
    const keys = [];
    const leaf = { kind: 'item', qm: q, qmSnapshot: {} };
    const context = hostContext(3, {
      canvas: { dataset: {} },
      rop3Shell: { leaf, menu: null },
      rop3QmBusy: false,
      rop3QuickMenuPendingTap: null,
      rop3Content: { textBanks: {} },
      rop3: {
        session: { wait: null, game: {}, mainFrameProcess: () => 9 },
        paintQuickMenu: async () => describeRoP3QuickMenu(q, c),
      },
      rop3QmCtx: () => c,
      rop3QmTap,
      ROP3_QM_TD_PAGES,
      rop3QmExec(calls) {
        for (const call of calls) {
          if (call[0] === 'MainFrame_KeyPressed') {
            keys.push(call[1]);
            rop3QmKey(q, call[1], c);
          }
        }
        return 'key';
      },
      rop3BankAct(bank, page, x, y) {
        const p = LAYOUTS[bank].pages[page];
        return p.zones.find((z) => x >= z.absX1 && x < z.absX2 && y >= z.absY1 && y < z.absY2)?.act ?? -1;
      },
    });
    vm.runInContext([fnSource('rop3DeferQmTap'), fnSource('rop3QuickMenuSlice'), fnSource('rop3LeafTap')].join('\n'), context);
    return { q, keys, context };
  }

  // Positive final step (+1 -> 0): adjacent right carousel icon (156, 14) act 15007,
  // then right arrow (224, 23) act 15001 queued before next Render.
  const pos = loopHarness(0);
  pos.context.rop3LeafTap(156, 14);
  assert.equal(pos.q.loop, 1);
  pos.context.rop3DeferQmTap(224, 23);
  pos.context.rop3QuickMenuSlice();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(pos.keys, [-4], 'final +1 -> 0 loop frame emits RIGHT once');
  assert.equal(pos.q.sel, 1, 'cursor advances one step (0 -> 1), not two');
  assert.equal(pos.q.loop, 0);
  assert.equal(pos.context.rop3QuickMenuPendingTap, null, 'MainFrame_initTouchPoint @0x86824 clears the queued arrow');

  // Negative final step (-1 -> 0): adjacent left carousel icon act 15005,
  // then left arrow act 15000 queued before next Render.
  const leftIcon = LAYOUTS['td/T_D_IG'].pages[1].zones.find((z) => z.act === 15005);
  const leftArrow = LAYOUTS['td/T_D_IG'].pages[1].zones.find((z) => z.act === 15000);
  const neg = loopHarness(2);
  neg.context.rop3LeafTap(Math.floor((leftIcon.absX1 + leftIcon.absX2) / 2), Math.floor((leftIcon.absY1 + leftIcon.absY2) / 2));
  assert.equal(neg.q.loop, -1);
  neg.context.rop3DeferQmTap(Math.floor((leftArrow.absX1 + leftArrow.absX2) / 2), Math.floor((leftArrow.absY1 + leftArrow.absY2) / 2));
  neg.context.rop3QuickMenuSlice();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(neg.keys, [-3], 'final -1 -> 0 loop frame emits LEFT once');
  assert.equal(neg.q.sel, 1, 'cursor steps left once (2 -> 1), not twice');
  assert.equal(neg.q.loop, 0);
  assert.equal(neg.context.rop3QuickMenuPendingTap, null, 'MainFrame_initTouchPoint @0x86844 clears the queued arrow');
});

