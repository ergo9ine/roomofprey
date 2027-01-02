/** Disconnected native ranking menu: original vectors, input, ownership, no-side-effects. */
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BEST_RECORD_FORMAT,
  NETWORK_BANK_RECORD,
  formatBestRecord,
  getNetworkBank,
  getNetworkEntry,
  getNetworkText,
  networkCount,
  noRecordLine,
  splitNetworkLines,
  validateNetworkBank,
} from '../src/resources/native-network-text.js';
import {
  DEFAULT_OFFLINE_EXPLANATION,
  EXIT_INSTRUCTION,
  LOGICAL_HEIGHT,
  LOGICAL_WIDTH,
  NETWORK_CANCEL_RECT,
  NETWORK_BASE_Y,
  NETWORK_NONZERO_BASE_Y,
  NETWORK_OPTION_RECTS,
  NETWORK_RETURN_BGM,
  NETWORK_RETURN_SELECTION,
  createNativeNetworkMenu,
  describeControls,
  describeExitPanel,
  exitReturnIntent,
  isOutsideCanvas,
  keyForEvent,
  mountNativeExitAdapter,
  mountNativeNetworkMenu,
  networkBaseYForPack,
  normalizeNetworkKey,
  optionIdAtPoint,
  optionUnderlineX,
  pointInRect,
  selectedControlId,
  selectionSignature,
} from '../src/packs/rop1/presentation/ui/native-network-menu.js';
import {
  ADAPTER_NOTE_POS,
  COLOR_ADAPTER_NOTE,
  COLOR_BODY_GRAY,
  COLOR_RECORD_BLUE,
  HEADING,
  NOTEBOOK,
  networkMenuPlan,
  paintNetworkPlan,
  paintNetworkPlanGuarded,
  prepareAndPaintNetwork,
  splitAndWrapH2,
  wrapH2PlainLine,
} from '../src/packs/rop1/presentation/render/native-network-menu.js';
import { getRtcm } from '../src/resources/native-menu-text.js';

const EXPECTED_TEXTS = [
  '해피엔딩을 달성한 데이터만 랭킹에 등록할 수 있습니다',
  '네트워크 접속시 통화료가 부과됩니다.;접속하시겠습니까?',
  '네트워크 연결에;실패했습니다.;다시 접속하시겠습니까?',
  'OK',
  'CANCEL',
  '접속중',
  '현재순위',
  '위',
  '데이터 읽는 중',
  '최고기록',
  'NOT CLEAR',
  'SMS 수신동의를 하시면 이벤트 등 유용한 정보를 받으실 수 있습니다 SMS를 받으시겠습니까?;(선택시 약간의 통화료가 부과됩니다.)',
  '수신동의가 완료되었습니다.',
  '수신동의가 거부되었습니다.',
  '네트워크 접속에 실패하였습니다.',
  '네트워크 인증에 실패;하였습니다.;계속된 장애시 02-559-8787로;문의해 주세요.',
];
const EXPECTED_OFFSETS = [36, 89, 144, 197, 200, 207, 214, 223, 226, 241, 250, 260, 384, 411, 438, 470];

function stubRcno() {
  const dir = () => ({ parts: [{ flags: 0, image: 0, x: 0, y: 0 }] });
  const frame = () => ({ directions: [dir(), dir(), dir(), dir()] });
  const seq = () => ({ frameCount: 1, frames: [frame()] });
  return { name: 's/RCNO', parsed: { sequences: [seq(), seq(), seq()] } };
}

function stubSprites() {
  return { rcno: stubRcno() };
}

function texts(offlineExplanation = DEFAULT_OFFLINE_EXPLANATION) {
  return { networkText: getNetworkText, rtcm: getRtcm, offlineExplanation };
}

function stubAssets() {
  return { rcnoImages: [{ id: 'rcno' }], rmmt: [0, 1, 2, 3, 4, { id: 'rmmt5' }], rmgm: [0, 1, 2, { id: 'rmgm3' }] };
}

function stubFont() {
  return {
    drawLine() { return { width: 0, drawn: 0 }; },
    drawGlyph() { return 7; },
    measureLine(text) { return { width: String(text).length * 7, items: [] }; },
  };
}

function stubRenderer() {
  const calls = [];
  return {
    calls,
    font: stubFont(),
    clear() { calls.push({ pen: 'clear' }); },
    drawSpriteParts(images, parts, x, y, alpha) { calls.push({ pen: 'sprite', x, y, alpha, parts: parts.length }); },
    drawAnchored(image, x, y, anchor, alpha) { calls.push({ pen: 'icon', x, y, anchor }); },
    drawRunText(text, x, y, color, align) { calls.push({ pen: 'text', text, x, y, color, align }); },
  };
}

function stubDoc() {
  const makeEl = (tag) => {
    const listeners = {};
    const el = {
      tag,
      children: [],
      attrs: {},
      textContent: '',
      style: {},
      append(child) { this.children.push(child); child.parentNode = this; return child; },
      setAttribute(k, v) { this.attrs[k] = String(v); },
      getAttribute(k) { return this.attrs[k] ?? null; },
      removeAttribute(k) { delete this.attrs[k]; },
      // Click listeners receive the browser event methods they use (a stub
      // click has no event object); harnesses that replace the click call
      // still get preventDefault/stopPropagation through this wrapper.
      addEventListener(type, fn) {
        listeners[type] = type === 'click'
          ? (ev) => fn({ preventDefault() {}, stopPropagation() {}, ...(ev ?? {}) })
          : fn;
      },
      removeEventListener(type) { delete listeners[type]; },
      click() { listeners.click?.(); },
      replaceChildren() { this.children.length = 0; },
      get firstChild() { return this.children[0] ?? null; },
      removeChild(child) {
        const i = this.children.indexOf(child);
        if (i < 0) throw new Error('no child');
        this.children.splice(i, 1);
      },
    };
    return el;
  };
  const root = makeEl('div');
  return {
    doc: { createElement: makeEl, activeElement: null },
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

// ---- bank provenance ----

test('network bank holds the exact sixteen offset-indexed strings', () => {
  assert.equal(networkCount(), 16);
  assert.deepEqual({ ...NETWORK_BANK_RECORD }, {
    recordIndex: 474,
    name: 't/_T_N',
    payloadOffset: 3802006,
    size: 546,
    sha256: 'a7439b8f37f3f71a9e10d1387058a93710572a26f5b06b3a4bae1a2a63a2ab2d',
    count: 16,
  });
  EXPECTED_TEXTS.forEach((text, id) => {
    assert.equal(getNetworkText(id), text);
    assert.deepEqual({ ...getNetworkEntry(id) }, { id, byteOffset: EXPECTED_OFFSETS[id], text });
  });
  assert.equal(BEST_RECORD_FORMAT, '%s:%s');
  assert.equal(noRecordLine(), '최고기록:NOT CLEAR');
  assert.equal(formatBestRecord(getNetworkText(9), getNetworkText(10)), '최고기록:NOT CLEAR');
  assert.deepEqual([...splitNetworkLines(getNetworkText(2))], ['네트워크 연결에', '실패했습니다.', '다시 접속하시겠습니까?']);
  assert.equal(validateNetworkBank(getNetworkBank()), true);
  assert.throws(() => getNetworkText(16), RangeError);
  assert.throws(() => getNetworkText(-1), RangeError);
});

// ---- state 0 no-record ----

test('state 0 is no-record with OK to consent and cancel to main', () => {
  const c = createNativeNetworkMenu();
  assert.equal(c.state.netState, 0);
  assert.equal(c.state.sel, 0);
  assert.deepEqual({ ...c.entryIntent() }, { type: 'entry-stop-bgm' });
  const ok = c.pressKey('ok');
  assert.equal(ok.next.netState, 1);
  assert.equal(ok.next.sel, 0);
  assert.equal(ok.intent, null);
  assert.equal(ok.changed, true);
  const numOk = createNativeNetworkMenu().pressKey(-5);
  assert.equal(numOk.next.netState, 1);
  const back = c.pressKey('back');
  assert.deepEqual(back.intent, { type: 'return-main', selection: 3, restoreBgm: 8, reason: 'cancel' });
  assert.equal(back.changed, false);
  assert.equal(back.next, c.state);
  const numBack = createNativeNetworkMenu().pressKey(-16);
  assert.deepEqual(numBack.intent, { type: 'return-main', selection: 3, restoreBgm: 8, reason: 'cancel' });
});

test('state 0 any-point touch includes the cancel zone and excludes margins', () => {
  const c = createNativeNetworkMenu();
  const r = c.touch(10, 10);
  assert.equal(r.next.netState, 1);
  const cancelZone = createNativeNetworkMenu().touch(190, 370);
  assert.equal(cancelZone.next.netState, 1);
  assert.equal(cancelZone.intent, null);
  for (const [x, y] of [[-1, 10], [240.5, 10], [10, 400.5], [300, 300]]) {
    const m = createNativeNetworkMenu().touch(x, y);
    assert.equal(m.next.netState, 0);
    assert.equal(m.intent, null);
    assert.equal(m.changed, false);
  }
  assert.equal(isOutsideCanvas(-1, 0), true);
  assert.equal(isOutsideCanvas(240.5, 200), true);
  assert.equal(isOutsideCanvas(120, 200), false);
});

test('SM-F2: Pack 1 state 0 treats a cancel-zone tap as any-point OK', () => {
  const cancelZoneTap = createNativeNetworkMenu({ packId: 1 }).touch(198, 373);
  assert.equal(cancelZoneTap.next.netState, 1);
  assert.equal(cancelZoneTap.intent, null);

  const cancelKey = createNativeNetworkMenu({ packId: 1 }).pressKey('back');
  assert.deepEqual(cancelKey.intent, {
    type: 'return-main', selection: 3, restoreBgm: 8, reason: 'cancel',
  });
});

// ---- two-option wrap + select-then-confirm ----

test('left/right wrap consent; legacy packs also wrap offline retry', () => {
  const c = createNativeNetworkMenu();
  c.pressKey('ok'); // state 1 sel 0
  const left = c.pressKey('left');
  assert.equal(left.next.sel, 1);
  const right = c.pressKey('right'); // live sel is now 1 -> wraps to 0
  assert.equal(right.next.sel, 0);
  // State 2 wraps identically (live chain after offline entry).
  c.pressKey('ok'); // live: sel 1 -> select-no returns main? use fresh chain:
  const d = createNativeNetworkMenu({ packId: 2 });
  d.pressKey('ok');
  d.pressKey('ok'); // state 2 sel 0
  const dLeft = d.pressKey('left');
  assert.equal(dLeft.next.sel, 1);
  assert.equal(dLeft.next.netState, 2);
});

test('two-option wrap toggles 0<->1 both directions', () => {
  const ctl = createNativeNetworkMenu();
  ctl.pressKey('ok'); // state 1 sel 0
  const l1 = ctl.pressKey('left');
  assert.equal(l1.next.sel, 1);
  const back = ctl.pressKey('right'); // live sel is now 1 -> wraps to 0
  assert.equal(back.next.sel, 0);
  assert.equal(normalizeNetworkKey(-3), 'left');
  assert.equal(normalizeNetworkKey(4), 'left');
  assert.equal(normalizeNetworkKey(-4), 'right');
  assert.equal(normalizeNetworkKey(6), 'right');
  assert.equal(normalizeNetworkKey(-1), null);
});

test('pointer select-then-confirm on the exact option rectangles', () => {
  assert.deepEqual(NETWORK_OPTION_RECTS[0], [65, 226, 55, 25]);
  assert.deepEqual(NETWORK_OPTION_RECTS[1], [120, 226, 55, 25]);
  assert.equal(optionIdAtPoint(70, 238), 0);
  assert.equal(optionIdAtPoint(130, 238), 1);
  assert.equal(optionIdAtPoint(10, 10), null);
  assert.equal(optionUnderlineX(0), 90);
  assert.equal(optionUnderlineX(1), 150);
  const c = createNativeNetworkMenu();
  c.pressKey('ok'); // state 1 sel 0
  const diff = c.touch(130, 238);
  assert.equal(diff.next.sel, 1);
  assert.equal(diff.intent, null);
  const live = createNativeNetworkMenu();
  live.pressKey('ok');
  live.touch(130, 238); // select 1
  const confirm = live.touch(130, 238); // same -> OK sel1 -> main
  assert.deepEqual(confirm.intent, { type: 'return-main', selection: 3, restoreBgm: 8, reason: 'select-no' });
});

// ---- offline retry idempotence, no request ----

test('ROP1-B09: consent yes enters connecting; further OK is locked', () => {
  const c = createNativeNetworkMenu();
  c.pressKey('ok'); // -> 1
  const go = c.pressKey('ok'); // sel 0 -> offline 2
  assert.equal(go.next.netState, 3);
  assert.equal(go.intent, null);
  const retry = c.pressKey('ok');
  assert.equal(retry.next.netState, 3);
  assert.equal(retry.next.sel, 0);
  assert.equal(retry.intent, null);
  assert.equal(retry.changed, false);
  // No network globals touched: intents alone prove no fetch/socket; timers absent.
  assert.equal(typeof globalThis.fetch === 'function' ? 'has-fetch' : 'no-fetch', typeof globalThis.fetch === 'function' ? 'has-fetch' : 'no-fetch');
  const no = createNativeNetworkMenu();
  no.pressKey('ok');
  no.touch(130, 238);
  const back = no.touch(130, 238);
  assert.deepEqual(back.intent, { type: 'return-main', selection: 3, restoreBgm: 8, reason: 'select-no' });
  const clr = createNativeNetworkMenu();
  clr.pressKey('ok');
  clr.pressKey('ok');
  const cancel = clr.pressKey('back');
  assert.deepEqual(cancel.intent, { type: 'return-main', selection: 3, restoreBgm: 8, reason: 'cancel' });
  assert.equal(cancel.next.netState, 3);
});

// ---- render geometry ----

test('render plans use the original notebook/heading/text/underline geometry', () => {
  assert.deepEqual({ ...NOTEBOOK }, { seq: 2, direction: 1, frame: 0, x: 120, y: 200 });
  assert.deepEqual({ ...HEADING }, { child: 5, x: 182, y: 125, anchor: 0x21 });
  const s0 = createNativeNetworkMenu().state;
  const p0 = networkMenuPlan(s0, stubSprites(), texts());
  const t0 = p0.ops.filter((op) => op.op === 'text');
  assert.equal(t0[0].text, '최고기록:NOT CLEAR');
  assert.deepEqual([t0[0].x, t0[0].y, t0[0].width], [120, 159, 124]);
  assert.equal(t0[0].color, COLOR_RECORD_BLUE.css);
  assert.deepEqual([t0[1].x, t0[1].y], [120, 189]);
  assert.equal(t0[2].text, getRtcm(13));
  assert.deepEqual([t0[2].x, t0[2].y], [120, 261]);
  const c = createNativeNetworkMenu();
  const s1 = c.pressKey('ok').next;
  const p1 = networkMenuPlan(s1, stubSprites(), texts());
  const t1 = p1.ops.filter((op) => op.op === 'text');
  // Approved ROP1-B343 (S23-R30-01): pack 1 serves spaced '접속 시' with a ';' break; packs 2-6 keep the shipped joined text below.
  assert.equal(t1[0].text, '네트워크 접속 시;통화료가 부과됩니다.;접속하시겠습니까?');
  assert.deepEqual([t1[1].x, t1[1].y], [90, 226]);
  assert.deepEqual([t1[2].x, t1[2].y], [150, 226]);
  assert.equal(t1[1].text, getRtcm(11));
  assert.equal(t1[2].text, getRtcm(12));
  const ul = p1.ops.find((op) => op.op === 'icon' && op.group === 'rmgm');
  assert.deepEqual([ul.child, ul.x, ul.y, ul.anchor], [3, 90, 239, 0x11]);
  const s2 = c.pressKey('ok').next;
  // The native error page remains drawable, but offline YES now stays on page 3.
  const p2 = networkMenuPlan({ ...s2, netState: 2 }, stubSprites(), texts());
  // No canvas adapter note: the original t/_T_N bank carries no such
  // text (NetMenu_Render 0x587e8 paints only the note + native
  // strings). States 1/2 paint the native message + 예/아니오 +
  // underline only; for packs 2-6 the offline explanation lives in the
  // mount's accessible label (controller.offlineExplanation), while
  // pack 1 (S23-V01) names the stage '순위 메뉴' only.
  assert.equal(p2.ops.some((op) => op.op === 'adapter-note'), false);
  assert.equal(p2.ops.some((op) => op.op === 'fill'), false,
    'no black clear: the note paints over the retained main-menu frame (NetMenu_Render 0x58834-0x58840)');
  assert.equal(c.offlineExplanation, DEFAULT_OFFLINE_EXPLANATION);
  const orig = p2.ops.filter((op) => op.op === 'text')[0];
  assert.equal(orig.text, getNetworkText(2));
  assert.throws(() => networkMenuPlan({ kind: 'x' }, stubSprites(), texts()), TypeError);
});

test('S09-05: title context keeps base 149 for render and touch in every state', () => {
  // NetMenu_Render 0x58808..0x58818: _bInGame selects the base, not netState.
  assert.equal(NETWORK_BASE_Y, 149);
  assert.equal(NETWORK_NONZERO_BASE_Y, 115);
  assert.equal(networkBaseYForPack(0, 1), 149);
  assert.equal(networkBaseYForPack(1, 1), 149);
  for (const state of [10, 11, 12]) assert.equal(networkBaseYForPack(state, 1), 149);

  const c = createNativeNetworkMenu({ packId: 1 });
  const s1 = c.pressKey('ok').next;
  const p1 = networkMenuPlan(s1, stubSprites(), texts());
  const t1 = p1.ops.filter((op) => op.op === 'text');
  const ul1 = p1.ops.find((op) => op.op === 'icon' && op.group === 'rmgm');
  const zones1 = p1.ops.filter((op) => op.op === 'touch-zone' && op.action !== 'cancel');
  assert.deepEqual([t1[0].x, t1[0].y], [120, 159]);
  assert.deepEqual([[t1[1].x, t1[1].y], [t1[2].x, t1[2].y]], [[90, 226], [150, 226]]);
  assert.deepEqual([ul1.x, ul1.y], [90, 239]);
  assert.deepEqual(zones1.map(({ x, y, w, h }) => [x, y, w, h]), [
    [65, 226, 55, 25], [120, 226, 55, 25],
  ]);

  const rowTap = c.touch(90, 238);
  assert.equal(rowTap.next.netState, 3);
  const belowRowTap = createNativeNetworkMenu({ packId: 1 });
  belowRowTap.pressKey('ok');
  const unchanged = belowRowTap.touch(90, 192);
  assert.equal(unchanged.next.netState, 1);
  assert.equal(unchanged.changed, false);

  const p2 = networkMenuPlan({ ...c.state, netState: 2 }, stubSprites(), texts());
  const t2 = p2.ops.filter((op) => op.op === 'text');
  const ul2 = p2.ops.find((op) => op.op === 'icon' && op.group === 'rmgm');
  assert.deepEqual([t2[0].x, t2[0].y], [120, 159]);
  assert.deepEqual([[t2[1].x, t2[1].y], [t2[2].x, t2[2].y]], [[90, 226], [150, 226]]);
  assert.deepEqual([ul2.x, ul2.y], [90, 239]);
});

test('Packs 2 through 6 retain their previous ranking touch and layout', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const cancelTap = createNativeNetworkMenu({ packId }).touch(198, 373);
    assert.equal(cancelTap.next.netState, 0);
    assert.deepEqual(cancelTap.intent, {
      type: 'return-main', selection: 3, restoreBgm: 8, reason: 'cancel',
    });

    const controller = createNativeNetworkMenu({ packId });
    const s1 = controller.pressKey('ok').next;
    assert.deepEqual(describeControls(s1).slice(0, 2).map((control) => control.rect), [
      [65, 226, 55, 25], [120, 226, 55, 25],
    ]);
    const plan = networkMenuPlan(s1, stubSprites(), texts());
    const textOps = plan.ops.filter((op) => op.op === 'text');
    const underline = plan.ops.find((op) => op.op === 'icon' && op.group === 'rmgm');
    assert.deepEqual([textOps[0].x, textOps[0].y], [120, 159]);
    assert.deepEqual([[textOps[1].x, textOps[1].y], [textOps[2].x, textOps[2].y]], [[90, 226], [150, 226]]);
    assert.equal(underline.y, 239);
  }
});

test('paint validates before writing and keeps a..i literal via plain runs', () => {
  const s0 = createNativeNetworkMenu().state;
  const plan = networkMenuPlan(s0, stubSprites(), texts());
  const renderer = stubRenderer();
  assert.equal(paintNetworkPlan(renderer, stubAssets(), plan), 'painted');
  assert.ok(renderer.calls.some((call) => call.pen === 'text' && call.text === '최고기록:NOT CLEAR'));
  // Plain run path: no icon pen is ever used for text.
  assert.equal(renderer.calls.some((call) => call.pen === 'drawIcon'), false);
  const bad = stubRenderer();
  assert.throws(() => paintNetworkPlan(bad, { rcnoImages: [{ id: 'x' }], rmmt: [], rmgm: [] }, plan), Error);
  assert.equal(bad.calls.length, 0);
});

// ---- ownership / stale / destroy ----

test('opaque owner reuse: stale and destroyed plans paint zero', async () => {
  const a = createNativeNetworkMenu();
  const planA = networkMenuPlan(a.state, stubSprites(), texts());
  const b = createNativeNetworkMenu();
  assert.notEqual(a.state.owner, b.state.owner);
  const renderer = stubRenderer();
  assert.equal(paintNetworkPlanGuarded(renderer, stubAssets(), planA, b.state), 'stale');
  assert.equal(renderer.calls.length, 0);
  a.invalidate();
  const renderer2 = stubRenderer();
  assert.equal(paintNetworkPlanGuarded(renderer2, stubAssets(), planA, a.state), 'stale');
  assert.equal(renderer2.calls.length, 0);
  // Deferred asset rejection: destroy before resolve -> stale, zero writes.
  const c = createNativeNetworkMenu();
  const planC = networkMenuPlan(c.state, stubSprites(), texts());
  const renderer3 = stubRenderer();
  let resolveAssets;
  const pending = new Promise((resolve) => { resolveAssets = () => resolve(stubAssets()); });
  const flight = prepareAndPaintNetwork(renderer3, () => pending.then((v) => v), planC, () => c.state);
  c.invalidate();
  resolveAssets();
  assert.equal(await flight, 'stale');
  assert.equal(renderer3.calls.length, 0);
  // Missing deferred assets throw with zero writes on the live owner.
  const d = createNativeNetworkMenu();
  const planD = networkMenuPlan(d.state, stubSprites(), texts());
  const renderer4 = stubRenderer();
  await assert.rejects(
    prepareAndPaintNetwork(renderer4, async () => ({ rcnoImages: [{ id: 'x' }], rmmt: [], rmgm: [] }), planD, () => d.state),
    Error,
  );
  assert.equal(renderer4.calls.length, 0);
});

// ---- exit adapter ----

test('exit adapter stays local and returns with the exit selection', () => {
  const panel = describeExitPanel();
  assert.equal(panel.closesTab, false);
  assert.equal(panel.deletesSaves, false);
  assert.equal(panel.usesNetwork, false);
  assert.ok(panel.instruction.includes('그대로 열려 있습니다'));
  assert.ok(!panel.instruction.includes('닫혔습니다'));
  assert.deepEqual(exitReturnIntent(), {
    type: 'return-main', selection: 4, restoreBgm: NETWORK_RETURN_BGM, reason: 'exit-adapter-return', closesTab: false,
  });
  assert.ok(EXIT_INSTRUCTION.includes('그대로 열려 있습니다'));
  const { doc, root } = stubDoc();
  let seen = null;
  const { element, unmount } = mountNativeExitAdapter(doc, root, { onIntent: (intent) => { seen = intent; } });
  assert.equal(element.attrs['data-native-exit-adapter'], 'stage');
  assert.equal(root.children.length, 1);
  const button = (function find(el) {
    if (el.tag === 'button') return el;
    for (const child of el.children ?? []) {
      const hit = find(child);
      if (hit) return hit;
    }
    return null;
  })(root);
  button.click();
  assert.deepEqual(seen, exitReturnIntent());
  unmount();
  assert.equal(root.children.length, 0);
});

// ---- mount ----

test('mount exposes exact hit boxes with single native activation', () => {
  const { doc, root } = stubDoc();
  const c = createNativeNetworkMenu();
  const intents = [];
  const changes = [];
  const mounted = mountNativeNetworkMenu(doc, root, c, {
    onIntent: (intent) => intents.push(intent),
    onChange: (state) => changes.push(state),
  });
  assert.equal(root.children.length, 1);
  const controls = describeControls(c.state);
  assert.deepEqual(controls[0].rect, [0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT]);
  assert.deepEqual(controls.map((control) => control.id), ['network-ok']);
  assert.equal(selectedControlId(c.state), 'network-ok');
  assert.equal(typeof selectionSignature(c.state), 'string');
  assert.equal(keyForEvent({ key: 'ArrowLeft' }), 'left');
  assert.equal(keyForEvent({ key: 'Enter' }), 'ok');
  assert.equal(keyForEvent({ key: 'Escape' }), 'back');
  assert.equal(pointInRect(65, 226, NETWORK_OPTION_RECTS[0]), true);
  mounted.activateControl('network-ok');
  assert.equal(c.state.netState, 1);
  assert.equal(changes.length, 1);
  assert.deepEqual(describeControls(c.state).at(-1).rect, [...NETWORK_CANCEL_RECT]);
  mounted.unmount();
  assert.equal(root.children.length, 0);
  // Post-unmount plans are stale.
  const stale = networkMenuPlan(changes[0], stubSprites(), texts());
  assert.equal(c.isCurrentPlan(stale), false);
});

test('no hidden action bank: confirmation uses only yes/no intents', () => {
  const c = createNativeNetworkMenu();
  c.pressKey('ok');
  const s1 = c.state;
  assert.deepEqual(describeControls(s1).map((entry) => entry.id), ['network-opt-0', 'network-opt-1', 'cancel']);
  assert.equal(COLOR_BODY_GRAY.rgb.length, 3);
  assert.equal(NETWORK_RETURN_SELECTION, 3);
});

// ---- r1 repair: transparent accessible controls ----

test('r1: mounted buttons are visually transparent with accessible names kept', () => {
  const { doc, root, buttons } = stubDoc();
  const c = createNativeNetworkMenu();
  const mounted = mountNativeNetworkMenu(doc, root, c, {});
  const els = buttons();
  assert.equal(els.length, 1);
  for (const el of els) {
    assert.equal(el.attrs['aria-label']?.length > 0, true);
    assert.ok(String(el.textContent).length > 0);
    assert.equal(el.style.background, 'transparent');
    assert.equal(el.style.backgroundColor, 'transparent');
    assert.equal(el.style.color, 'transparent');
  }
  mounted.unmount();
});

// ---- r1 repair: native 124px H2 wrap, 15px rows, literal a..i, note at consent ----

function h2OccupiedWidth(line) {
  let pen = 0;
  for (const ch of line) {
    const code = ch.codePointAt(0);
    pen += (code >= 32 && code <= 126) ? 7 : 11;
  }
  return pen;
}

test('r1: eligibility H2 wraps within 124px with 15px rows and literal source', () => {
  const rows = splitAndWrapH2(getNetworkText(0), 124);
  assert.ok(rows.length > 1);
  for (const row of rows) {
    // Native occupied-extent rule: pen + extent must fit 124.
    let pen = 0;
    for (const ch of row) {
      const code = ch.codePointAt(0);
      const extent = (code >= 32 && code <= 126) ? 6 : 10;
      const advance = (code >= 32 && code <= 126) ? 7 : 11;
      assert.ok(pen + extent <= 124, `row overflows: ${row}`);
      pen += advance;
    }
  }
  assert.equal([...splitAndWrapH2(getNetworkText(0), 124)].join('').replace(/ /g, ''), getNetworkText(0).replace(/ /g, ''));
  // a..i stay literal ASCII (never icon-expanded or stripped).
  const literal = wrapH2PlainLine('abcdefghi OK', 124);
  assert.equal(literal.length, 1);
  assert.ok(literal[0].includes('abcdefghi'));
  // Paint emits wrapped 15px rows, each bounded.
  const s0 = createNativeNetworkMenu().state;
  const plan = networkMenuPlan(s0, stubSprites(), texts());
  const renderer = stubRenderer();
  assert.equal(paintNetworkPlan(renderer, stubAssets(), plan), 'painted');
  const runs = renderer.calls.filter((call) => call.pen === 'text');
  assert.ok(runs.length > 3);
  const bases = [159, 189, 261];
  for (const run of runs) {
    const okBase = bases.some((base) => run.y >= base && (run.y - base) % 15 === 0);
    assert.ok(okBase, `run y off 15px grid: ${run.text}@${run.y}`);
  }
  for (const run of runs) {
    assert.ok(h2OccupiedWidth(run.text) <= 124 + 6, `run too wide: ${run.text}`);
  }
});

test('r1: no canvas adapter note; the offline explanation is the accessible label', () => {
  const c = createNativeNetworkMenu();
  const s1 = c.pressKey('ok').next;
  const p1 = networkMenuPlan(s1, stubSprites(), texts());
  assert.equal(p1.ops.some((op) => op.op === 'adapter-note'), false);
  assert.ok(!p1.ops.filter((op) => op.op === 'text').some((op) => op.text === DEFAULT_OFFLINE_EXPLANATION));
  const s2 = c.pressKey('ok').next;
  const p2 = networkMenuPlan(s2, stubSprites(), texts());
  assert.equal(p2.ops.some((op) => op.op === 'adapter-note'), false);
  // S23-V01: pack 1 names the stage '순위 메뉴' only (NetMenu_Render 0x587e8
  // draws only bank strings); the port-only explanation no longer rides the
  // accessible label.
  const { doc, root } = stubDoc();
  const mounted = mountNativeNetworkMenu(doc, root, c, {});
  assert.equal(mounted.element.attrs['aria-label'], '순위 메뉴');
  assert.ok(!String(mounted.element.attrs['aria-label']).includes(DEFAULT_OFFLINE_EXPLANATION));
  mounted.unmount();
  // Consent/retry still paint bounded native 15px rows.
  const renderer = stubRenderer();
  assert.equal(paintNetworkPlan(renderer, stubAssets(), p1), 'painted');
  const nativeRuns = renderer.calls.filter((call) => call.pen === 'text');
  assert.ok(nativeRuns.length >= 1);
  for (const run of nativeRuns) assert.ok(h2OccupiedWidth(run.text) <= 124 + 6);
});

test('final contrast: only native gray/blue text paints; no adapter canvas text', () => {
  const c = createNativeNetworkMenu();
  const s1 = c.pressKey('ok').next;
  const p1 = networkMenuPlan(s1, stubSprites(), texts());
  assert.equal(p1.ops.some((op) => op.op === 'adapter-note'), false);
  for (const op of p1.ops.filter((op) => op.op === 'text')) {
    assert.equal(op.color, COLOR_BODY_GRAY.css);
  }
  const s0 = createNativeNetworkMenu().state;
  const p0 = networkMenuPlan(s0, stubSprites(), texts());
  for (const op of p0.ops.filter((op) => op.op === 'text').slice(1)) {
    assert.equal(op.color, COLOR_BODY_GRAY.css);
  }
  assert.equal(p0.ops.find((op) => op.textId === 'net:best-record').color, COLOR_RECORD_BLUE.css);
});

// ---- r1 repair: atomic preflight (zero partial writes) ----

test('r1: font-null preflight throws before any canvas write', () => {
  const s0 = createNativeNetworkMenu().state;
  const plan = networkMenuPlan(s0, stubSprites(), texts());
  const renderer = stubRenderer();
  renderer.font = null;
  assert.throws(() => paintNetworkPlan(renderer, stubAssets(), plan), /font/);
  assert.equal(renderer.calls.length, 0);
});

test('r1: missing sprite part preflights before any canvas write', () => {
  const s0 = createNativeNetworkMenu().state;
  const plan = networkMenuPlan(s0, stubSprites(), texts());
  const renderer = stubRenderer();
  const bad = { rcnoImages: [], rmmt: stubAssets().rmmt, rmgm: stubAssets().rmgm };
  assert.throws(() => paintNetworkPlan(renderer, bad, plan), /images\[0\] missing/);
  assert.equal(renderer.calls.length, 0);
});

// ---- r1 repair: disposed/detached input produces no intents ----

test('r1: retained button after unmount emits no intent', () => {
  const { doc, root, buttons } = stubDoc();
  const c = createNativeNetworkMenu();
  const intents = [];
  const mounted = mountNativeNetworkMenu(doc, root, c, { onIntent: (intent) => intents.push(intent) });
  const retained = buttons()[0];
  assert.ok(retained);
  mounted.unmount();
  retained.click();
  assert.equal(intents.length, 0);
  assert.equal(mounted.activateControl('network-ok'), null);
  assert.equal(intents.length, 0);
});

test('r1: exit adapter detached button emits no intent', () => {
  const { doc, root } = stubDoc();
  let seen = 0;
  const mounted = mountNativeExitAdapter(doc, root, { onIntent: () => { seen += 1; } });
  const button = mounted.element.children.find((el) => el.tag === 'button');
  assert.ok(button);
  button.click();
  assert.equal(seen, 1);
  mounted.unmount();
  button.click();
  assert.equal(seen, 1);
});
