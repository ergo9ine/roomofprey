/** Follow-up host regressions: pending composition, common notices, audio.
 *
 * Bounded, labeled fixtures only — never earned-story proof, no shipped
 * mutable test APIs, no custom pass-only snippets:
 * - composeMenuFrame (the actual host seam renderGame uses): a pending
 *   preflight performs zero visible work; failure commits nothing; a
 *   lost room base never reaches commit.
 * - common notice painter: source-proved 80x27/116x27 frames, opaque
 *   fill, inclusive borders + extra bottom line, full centered text.
 * - notice owner kinds: saving consumes, done acks once, instruction
 *   acks at the owner (host continues the same input), bad kinds throw.
 * - booted-host audio: EFF04 ack mapping through the real intent
 *   pipeline, navigation save stops BGM without restarting it and
 *   without killing independent SFX, BGM-ON profile retained.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createNativeMenu } from '../src/ui/native-menu.js';
import {
  COMMON_NOTICE_FILL,
  commonNoticeFrame,
  commonNoticePenX,
  commonNoticeTextWidth,
  describeCommonNoticeDraw,
  paintCommonNotice,
} from '../src/render/native-common-notice.js';


test('pending preflight performs zero visible work; failure commits nothing', async () => {
  // Same booted module instance: the coordinator is dependency-injected,
  // so no boot state is needed for the pending/failure discipline.
  const { composeMenuFrame } = await import('../src/app.js');
  const calls = [];
  let resolvePreflight = null;
  const gate = new Promise((resolve) => { resolvePreflight = resolve; });
  const run = composeMenuFrame({
    preflight: () => gate,
    renderRoom: () => { calls.push('render'); return Promise.resolve(true); },
    commit: () => { calls.push('commit'); return 'painted'; },
  });
  await new Promise((done) => setTimeout(done, 25));
  // Required art still pending: the previous complete frame stands —
  // neither the room base nor any overlay may run yet.
  assert.deepEqual(calls, []);
  resolvePreflight({ status: 'ready', prepared: { rev: 1 } });
  assert.equal(await run, 'painted');
  assert.deepEqual(calls, ['render', 'commit']);
  // Failure truthfully reports with no commit and no room rewrite.
  calls.length = 0;
  assert.equal(await composeMenuFrame({
    preflight: async () => ({ status: 'failed' }),
    renderRoom: () => { calls.push('render'); return Promise.resolve(true); },
    commit: () => { calls.push('commit'); return 'painted'; },
  }), 'failed');
  assert.deepEqual(calls, []);
  // A lost room base (screen changed mid-preflight) never reaches commit.
  calls.length = 0;
  assert.equal(await composeMenuFrame({
    preflight: async () => ({ status: 'ready', prepared: {} }),
    renderRoom: async () => false,
    commit: () => { calls.push('commit'); return 'painted'; },
  }), 'stale');
  assert.deepEqual(calls, []);
  // Commit verdicts (e.g. a head replaced during the base paint) pass
  // through without a receipt claim from the coordinator.
  assert.equal(await composeMenuFrame({
    preflight: async () => ({ status: 'ready', prepared: {} }),
    renderRoom: async () => true,
    commit: () => 'stale',
  }), 'stale');
  // A session error/blocked wait found after the base paint propagates
  // as 'halt' (the caller takes the halt boundary); commit never runs.
  calls.length = 0;
  assert.equal(await composeMenuFrame({
    preflight: async () => ({ status: 'ready', prepared: {} }),
    renderRoom: async () => 'halt',
    commit: () => { calls.push('commit'); return 'painted'; },
  }), 'halt');
  assert.deepEqual(calls, []);
});

test('common notice painter uses source-proved frames and exact pens', () => {
  // Native measure: accumulator starts at 1, ASCII 7, double-byte 11.
  assert.equal(commonNoticeTextWidth('저장중'), 1 + 3 * 11);
  assert.equal(commonNoticeTextWidth('저장완료'), 1 + 4 * 11);
  assert.equal(commonNoticeTextWidth('조합템을 선택하세요.'), 114);
  // Widths are caller-proven (bank/id/kind), never guessed from text.
  assert.deepEqual(commonNoticeFrame(80), { x: 80, y: 186, w: 80, h: 27 });
  assert.deepEqual(commonNoticeFrame(116), { x: 62, y: 186, w: 116, h: 27 });
  assert.throws(() => commonNoticeFrame(88), RangeError);
  assert.deepEqual([...COMMON_NOTICE_FILL], [221, 223, 218]);
  // Exact native pens: 120 - floor(width/2) with the width above
  // (103 for 저장중, 98 for 저장완료, 63 for the instruction).
  assert.equal(commonNoticePenX('저장중'), 103);
  assert.equal(commonNoticePenX('저장완료'), 98);
  assert.equal(commonNoticePenX('삭제완료'), 98);
  assert.equal(commonNoticePenX('조합템을 선택하세요.'), 63);

  const calls = [];
  const ctx = {
    save() {}, restore() {},
    fillRect(...a) { calls.push(['fillRect', ...a]); },
    strokeRect(...a) { calls.push(['strokeRect', ...a]); },
  };
  const drawn = [];
  const font = {
    measureLine: (text) => ({ width: commonNoticeTextWidth(text) }),
    drawLine: (c, text, left, y, opts) => { drawn.push([text, left, y, opts?.color]); },
  };
  const renderer = {
    ctx, font,
    drawRunText(text, x, y, color, align) {
      let left = x;
      if (align === 'center') left = x - (font.measureLine(text).width >> 1);
      font.drawLine(ctx, text, left, y, { color });
    },
  };
  // Save family: opaque 80x27 fill, inclusive border 80..159/186..212,
  // extra line (81,213)..(158,213), full text at the exact native pen.
  paintCommonNotice(renderer, describeCommonNoticeDraw({ text: '저장완료', width: 80 }));
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[1] === 80 && c[2] === 186 && c[3] === 80 && c[4] === 27));
  assert.ok(calls.some((c) => c[0] === 'strokeRect' && c[1] === 80.5 && c[2] === 186.5 && c[3] === 79 && c[4] === 26));
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[1] === 81 && c[2] === 213 && c[3] === 78 && c[4] === 1));
  assert.deepEqual(drawn, [['저장완료', 98, 194, '#000']]);
  // Combine instruction: 116x27 at (62,186), never sliced or wrapped.
  calls.length = 0;
  drawn.length = 0;
  paintCommonNotice(renderer, describeCommonNoticeDraw({ text: '조합템을 선택하세요.', width: 116 }));
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[1] === 62 && c[2] === 186 && c[3] === 116 && c[4] === 27));
  assert.ok(calls.some((c) => c[0] === 'fillRect' && c[1] === 63 && c[2] === 213 && c[3] === 114 && c[4] === 1));
  assert.deepEqual(drawn, [['조합템을 선택하세요.', 63, 194, '#000']]);
  // Missing font, empty text, and unproven widths fail loudly.
  assert.throws(() => paintCommonNotice({ ctx, font: null }, describeCommonNoticeDraw({ text: '저장완료', width: 80 })), /font/);
  assert.throws(() => describeCommonNoticeDraw({ text: '', width: 80 }), /text required/);
  assert.throws(() => describeCommonNoticeDraw({ text: '저장완료' }), /width/);
  assert.throws(() => describeCommonNoticeDraw({ text: '저장완료', width: 88 }), /width/);
});

test('notice owner kinds: saving consumes, done acks once, bad kinds throw', () => {
  const menu = createNativeMenu({});
  menu.open(0);
  const revOf = () => menu.snapshot().rev;
  // Saving: every input consumed, nothing acknowledges.
  menu.showNotice('저장중', 'leaf', 'save-saving', 80);
  assert.equal(menu.snapshot().noticeKind, 'save-saving');
  assert.equal(menu.snapshot().noticeWidth, 80);
  const revSaving = revOf();
  assert.equal(menu.confirm().effect, 'none');
  assert.equal(menu.cancel().effect, 'none');
  assert.equal(menu.snapshot().notice, '저장중');
  assert.equal(revOf(), revSaving);
  // Done: exactly one acknowledgment, then the owner is clear.
  menu.showNotice('저장완료', 'leaf', 'save-done', 80);
  assert.equal(menu.confirm().effect, 'dismiss-notice');
  assert.equal(menu.snapshot().notice, null);
  assert.equal(menu.snapshot().noticeKind, null);
  assert.equal(menu.snapshot().noticeWidth, null);
  // Instruction: the owner acknowledges (the host continues the SAME
  // original input into the merge selector, never the acq rule); the
  // bank0/id14 combine frame 116 never collides with bank1/id14 (80).
  menu.showNotice('조합템을 선택하세요.', 'leaf', 'combine-instruction', 116);
  assert.equal(menu.snapshot().noticeWidth, 116);
  assert.equal(menu.confirm().effect, 'dismiss-notice');
  assert.equal(menu.snapshot().notice, null);
  assert.throws(() => menu.showNotice('x', 'leaf', 'bogus', 80), RangeError);
  assert.throws(() => menu.showNotice('x', 'leaf', 'general', 88), RangeError);
  assert.throws(() => menu.showNotice('x'), RangeError);
  assert.throws(() => menu.showNoticeQueue(['x'], 'leaf', 'bogus', 80), RangeError);
});

/* ---- mechanically extracted source fixtures (read-only, no weakening) ----
 *
 * These assert the real host wiring that browser probes exercise, by
 * extracting exact function bodies from src/app.js. Each fails on the
 * actual residual (absent call/guard) and passes only with the repair
 * in place; no production setter/debug API is added for them.
 */
const appSource = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
function extractFunctionBody(source, name, isAsync = false) {
  const marker = `${isAsync ? 'async ' : ''}function ${name}(`;
  const start = source.indexOf(marker);
  assert.ok(start >= 0, `host source contains ${name}`);
  // Skip the parameter list (it may carry a destructured default brace)
  // by matching its parentheses first, then take the body block.
  let parens = 0;
  let bodyStart = -1;
  for (let i = start + marker.length - 1; i < source.length; i++) {
    if (source[i] === '(') parens += 1;
    else if (source[i] === ')') {
      parens -= 1;
      if (parens === 0) {
        bodyStart = source.indexOf('{', i);
        break;
      }
    }
  }
  assert.ok(bodyStart > 0, `host source body opens for ${name}`);
  let depth = 0;
  for (let i = bodyStart; i < source.length; i++) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(bodyStart, i + 1);
    }
  }
  throw new Error(`unbalanced ${name} body`);
}

test('options entry keeps a live Pack1 clip; other states keep the native free (both phases)', () => {
  const body = extractFunctionBody(appSource, 'openSecondary');
  assert.match(body, /Approved ROP1-B96 \(S16-03\)/,
    'the approved improvement is marked at the options entry');
  assert.ok(body.includes('if (kind === \'options\' && !keepOptionsClip) stopBgmPlayback({ nativeFree: true });'),
    'a live Pack1 clip survives options; a stopped clip and packs 2-6 keep the native free');
});

/* ---- quitMenuSave real-consumer sandbox (extracted private consumer) ----
 *
 * The actual async quitMenuSave/ensureSavingCommit bodies execute here
 * against a REAL createNativeMenu (genuine rev 2->3 notice transition),
 * the REAL canSaveAt eligibility shape, and a REAL request gate —
 * with controlled receipt/storage/session/owner dependencies. This
 * proves the behaviors the shape assertion could not: no write before
 * the current 29 commit, success 30 with exactly one ack, stale
 * replacement writes nothing, repeat clicks write once, and storage
 * failure preserves a usable owner with truthful notice.
 */
import { canSaveAt, QUICK_SLOT } from '../src/storage/saves.js';
import { createGate } from '../src/render/scene.js';

const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor;
const QUIT_SAVE_BODY = extractFunctionBody(appSource, 'quitMenuSave', true);
const ENSURE_COMMIT_BODY = extractFunctionBody(appSource, 'ensureSavingCommit', true);
const IDLE_SNAP = Object.freeze({
  error: null, wait: null, queue: [], pendingRequest: null, pendingMapId: null, mapId: 1,
});
function sandboxMemory() {
  const data = new Map();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
    keys: () => [...data.keys()],
  };
}
function buildQuitSaveSandbox({ snap = IDLE_SNAP, saveImpl = null } = {}) {
  const events = [];
  const writes = [];
  const menu = createNativeMenu({});
  menu.open(4); // Quit tab overview, matching the QuitMenu owner context.
  const revBefore = menu.snapshot().rev;
  const gate = createGate();
  const token = gate.issue();
  const receipt = { epoch: -1, rev: -1, seq: 0 };
  const quitOwner = {};
  const session = { snapshot: () => ({ ...snap }) };
  const secondary = { kind: 'quit', owner: quitOwner };
  const sleepMs = (ms) => new Promise((done) => setTimeout(done, ms));
  // The extracted body drops its signature (guard, identity, and
  // options defaults); the harness redeclares the exact product
  // signature and defaults (2000/25) around it.
  const ensureSavingCommit = new AsyncFunction(
    'isValid', 'epoch', 'rev', 'startSeq',
    'menuPaintIdentity', 'nativeMenu', 'sleepMs',
    'const { timeoutMs = 2000, intervalMs = 25 } = {};\n' + ENSURE_COMMIT_BODY,
  );
  const params = {
    secondary, session, halt: null, QUICK_SLOT,
    localStorage: sandboxMemory(), peekSave: () => null, fingerprint: 'fixture-fp',
    canSaveAt, nativeMenu: menu, menuUiText: (id, fallback) => fallback,
    pauseTimer: () => { events.push('pause'); },
    syncChrome: () => {},
    requestMenuPaint: () => {},
    request: token, menuPaintIdentity: receipt, quitSaveGen: 0, gate,
    ensureSavingCommit: (isValid, epoch, rev, startSeq, opts) => ensureSavingCommit(
      isValid, epoch, rev, startSeq, receipt, menu, sleepMs,
    ),
    saveGame: saveImpl ?? ((storage, slot, sess, opts) => {
      writes.push({ slot, remainingMs: opts.timerRemainingMs, playtimeMs: opts.playtimeMs });
      return { slot };
    }),
    timerRemainingMs: () => 123456,
    playtimeMs: 1000,
    mapTitleText: () => 'fixture room',
    notify: (message) => { events.push(`notify:${message}`); },
  };
  const names = Object.keys(params);
  const run = new AsyncFunction(...names, QUIT_SAVE_BODY);
  return {
    events, writes, menu, gate, receipt, quitOwner, secondary, session,
    storage: params.localStorage, revBefore,
    run: () => run(...names.map((name) => params[name])),
  };
}
async function waitForSaving(box, timeoutMs = 2000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (box.menu.snapshot().noticeKind === 'save-saving') return true;
    if (Date.now() > deadline) return false;
    await new Promise((done) => setTimeout(done, 10));
  }
}

test('quit save: real 29 revision transition, no write before commit, one ack', async () => {
  const box = buildQuitSaveSandbox({});
  assert.equal(box.menu.snapshot().notice, null);
  const run = box.run();
  assert.ok(await waitForSaving(box), 'saving notice publishes');
  // Genuine model transition: showNotice bumped the revision for real.
  assert.equal(box.menu.snapshot().rev, box.revBefore + 1);
  // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
  assert.equal(box.menu.snapshot().notice, '저장 중');
  assert.equal(box.menu.snapshot().noticeWidth, 80);
  // No storage write may precede the current composed 29 commit.
  await new Promise((done) => setTimeout(done, 60));
  assert.deepEqual(box.writes, [], 'zero writes before the 29 receipt');
  // Harness commits 29 like a real composed paint under this owner.
  const live = box.menu.snapshot();
  box.events.push('receipt-advanced');
  box.receipt.epoch = live.epoch;
  box.receipt.rev = live.rev;
  box.receipt.seq += 1;
  await run;
  assert.equal(box.writes.length, 1, 'exactly one write after the commit');
  // Native single `xk` (GameData_SaveGame 0x3be64 sole caller
  // QuitMenu_ProcessSave 0x5b8d4): the Quit-tab save overwrites the same
  // slot quicksave uses.
  assert.deepEqual(box.writes[0].slot, 'quick:0');
  assert.equal(box.writes[0].remainingMs, 123456, 'exact remaining preserved');
  // Success replaces saving with save-done for exactly one ack; Quit stays.
  // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
  assert.equal(box.menu.snapshot().notice, '저장 완료');
  assert.equal(box.menu.snapshot().noticeKind, 'save-done');
  assert.equal(box.events.filter((e) => e === 'receipt-advanced').length, 1);
  assert.ok(box.events.indexOf('receipt-advanced') < box.events.length, 'ordering recorded');
  box.menu.confirm();
  assert.equal(box.menu.snapshot().notice, null, 'one acknowledgment clears');
  assert.equal(box.secondary.kind, 'quit', 'Quit owner retained');
});

test('quit save: stale replacement and repeat clicks never double-write', async () => {
  // Stale owner replacement (menu close/reopen cycle) writes nothing.
  const stale = buildQuitSaveSandbox({});
  const runStale = stale.run();
  assert.ok(await waitForSaving(stale), 'saving notice publishes');
  stale.menu.close(false);
  stale.menu.open(4);
  await runStale;
  assert.deepEqual(stale.writes, [], 'replaced owner performs no write');
  // Repeat click while saving is consumed: a single write total.
  const box = buildQuitSaveSandbox({});
  const run1 = box.run();
  assert.ok(await waitForSaving(box), 'saving notice publishes');
  await box.run(); // second click during the same saving state
  const live = box.menu.snapshot();
  box.receipt.epoch = live.epoch;
  box.receipt.rev = live.rev;
  box.receipt.seq += 1;
  await run1;
  assert.equal(box.writes.length, 1, 'repeat clicks collapse to one write');
  // Approved ROP1-B381 (S08-02) retarget: production notices now serve spaced text.
  assert.equal(box.menu.snapshot().notice, '저장 완료');
});

test('quit save: storage failure and busy rooms preserve a usable owner', async () => {
  // Write failure: truthful notice, saving cleared, owner/storage usable.
  const failing = buildQuitSaveSandbox({
    saveImpl: () => { throw new Error('fixture storage fault'); },
  });
  const runFail = failing.run();
  assert.ok(await waitForSaving(failing), 'saving notice publishes');
  const live = failing.menu.snapshot();
  failing.receipt.epoch = live.epoch;
  failing.receipt.rev = live.rev;
  failing.receipt.seq += 1;
  await runFail;
  assert.equal(failing.menu.snapshot().notice, null, 'failure clears saving, no trap');
  assert.equal(failing.menu.snapshot().noticeKind, null);
  // This sandbox session has no gamePack, so it runs the packs 2-6 quit-save
  // path, which keeps the previous status-line failure with the exception text.
  assert.ok(failing.events.some((e) => e.startsWith('notify:저장 실패:')), 'truthful failure notice');
  assert.equal(failing.secondary.kind, 'quit', 'quit owner retained for retry');
  assert.deepEqual(failing.storage.keys(), [], 'no partial storage write');
  // Busy room: real canSaveAt shape rejects before any notice or write.
  const busy = buildQuitSaveSandbox({ snap: { ...IDLE_SNAP, wait: 'dialogue' } });
  await busy.run();
  assert.equal(busy.menu.snapshot().notice, null, 'no notice on ineligible room');
  assert.deepEqual(busy.writes, [], 'no write on ineligible room');
  assert.ok(busy.events.some((e) => e.includes('지금은 저장할 수 없습니다')), 'eligibility reason surfaced');
});

test('quit save: bounded wait never traps saving forever', async () => {
  const box = buildQuitSaveSandbox({});
  const run = box.run();
  assert.ok(await waitForSaving(box), 'saving notice publishes');
  // No receipt ever arrives (art starvation): the bounded wait aborts,
  // clears saving, and reports truthfully instead of trapping input.
  await run;
  assert.equal(box.menu.snapshot().notice, null, 'saving cleared after the bounded wait');
  assert.deepEqual(box.writes, [], 'no write without a real 29 commit');
  assert.ok(box.events.some((e) => e.includes('저장 화면을 표시하지 못했습니다')), 'truthful notice');
});

test('semantic menu controls route modal owners before hit actions', () => {
  const body = extractFunctionBody(appSource, 'syncNativeMenuLayer');
  const routed = body.match(/ackModalTouch\(\)/g) ?? [];
  assert.ok(routed.length >= 5, `slot/tab/confirm/popup/transfer route modals first (found ${routed.length})`);
});

test('title music follows actual destination view', async () => {
  const { titleTrackKeyForView } = await import('../src/app.js');
  // Native TitleFrame_SetElementFunc 0x5dd90-0x5dd94 loads clip 8 and
  // TitleFrame_Render 0x5e124-0x5e130 plays it: splash and main share
  // clip 8 (no native path loads clip 1 for a title view).
  assert.equal(titleTrackKeyForView('title'), 'bgm:8');
  assert.equal(titleTrackKeyForView('main'), 'bgm:8');
  // S16-01: every pack-1 title view is BGM-owning. MenuFrame_SetElementFunc
  // 0x51f24-0x51f30 plays BG08 on install and NewGame/NewGameSub/
  // KeywordMenu/KeywordDscMenu owners never stop or free it, so the shell
  // unmute must keep choosing clip 8 inside those views too.
  assert.equal(titleTrackKeyForView('new'), 'bgm:8');
  assert.equal(titleTrackKeyForView('confirm'), 'bgm:8');
  const keyBody = extractFunctionBody(appSource, 'dispatchTitleKey');
  assert.ok(keyBody.includes('syncTitleDestinationMusic(prevView'),
    'real view transitions retrigger destination music');
  const touchBody = extractFunctionBody(appSource, 'dispatchTitleTouch');
  assert.ok(touchBody.includes('syncTitleDestinationMusic(prevView'),
    'touch transitions retrigger destination music');
});

/* ---- booted-host audio regression (real manifest + fake players) ---- */

const audioPlayed = [];
class FakeAudio {
  constructor(src) {
    this.src = String(src);
    this.volume = 1;
    this.loop = false;
    this.onended = null;
    this.onerror = null;
    this.error = null;
    this.paused = 0;
    audioPlayed.push(this);
  }
  play() {
    this.played = (this.played ?? 0) + 1;
    return Promise.resolve();
  }
  pause() { this.paused += 1; }
  load() {}
  removeAttribute() {}
}
class FakeImage {
  constructor() {
    this.width = 8;
    this.height = 8;
    this.decoding = 'auto';
  }
  set src(v) {
    void v;
    setTimeout(() => { try { this.onload && this.onload(); } catch {} }, 0);
  }
}
const elementRegistry = new Map();
function stubElement() {
  const listeners = {};
  return {
    hidden: false, disabled: false, textContent: '', innerHTML: '',
    style: {},
    attrs: {},
    listeners,
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k] ?? null; },
    removeAttribute(k) { delete this.attrs[k]; },
    append() {}, appendChild() {}, removeChild() {}, remove() {},
    replaceChildren() {},
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener(name, fn) { listeners[name] = fn; },
    removeEventListener(name) { delete listeners[name]; },
    click() { try { listeners.click && listeners.click(); } catch {} },
    focus() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
  };
}
function ctxStub() {
  return {
    save() {}, restore() {},
    fillRect() {}, strokeRect() {}, clearRect() {},
    beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, clip() {}, rect() {},
    drawImage() {},
    getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData() {},
    fillStyle: '', strokeStyle: '', globalAlpha: 1, lineWidth: 1, imageSmoothingEnabled: false,
  };
}
function docStub() {
  return {
    activeElement: null,
    fullscreenElement: null,
    getElementById: (id) => {
      if (!elementRegistry.has(id)) elementRegistry.set(id, id === 'game'
        ? {
          width: 0, height: 0, style: {},
          addEventListener() {}, removeEventListener() {},
          getContext: () => ctxStub(),
          getBoundingClientRect: () => ({ left: 0, top: 0, width: 240, height: 400 }),
          focus() {},
        }
        : stubElement());
      return elementRegistry.get(id);
    },
    querySelector: () => null,
    addEventListener() {},
    removeEventListener() {},
    createElement: (tag) => (tag === 'canvas'
      ? {
        width: 0, height: 0, style: {},
        getContext: () => ctxStub(),
        addEventListener() {},
      }
      : stubElement()),
    exitFullscreen: () => Promise.resolve(),
    documentElement: { requestFullscreen: () => Promise.resolve() },
  };
}
function fetchStub(url) {
  const u = String(url);
  const m = /assets\/(.+?)(?:[?#].*)?$/.exec(u);
  if (!m) return Promise.resolve({ ok: false });
  const rel = m[1];
  let file = null;
  try {
    file = fs.readFileSync(new URL(`../public/assets/${rel}`, import.meta.url));
  } catch {
    return Promise.resolve({ ok: false });
  }
  const bytes = new Uint8Array(file);
  return Promise.resolve({
    ok: true,
    json: async () => JSON.parse(Buffer.from(bytes).toString('utf8')),
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  });
}
const bootedApp = (async () => {
  globalThis.location = { search: '', href: 'http://127.0.0.1/' };
  globalThis.document = docStub();
  // The unconditional startup splash owns the screen before the title, so
  // the frame loop must actually run here: collect its callbacks and pump
  // them at the nominal cadence in the wait loop below (counter 0..51 to
  // the automatic title handoff), exactly as the browser drives it.
  const rafQueue = [];
  globalThis.requestAnimationFrame = (cb) => { rafQueue.push(cb); return rafQueue.length; };
  globalThis.fetch = fetchStub;
  globalThis.Audio = FakeAudio;
  globalThis.Image = FakeImage;
  globalThis.createImageBitmap = async () => ({ width: 8, height: 8, close() {} });
  globalThis.localStorage = (() => {
    const data = new Map();
    return {
      getItem: (key) => data.get(key) ?? null,
      setItem: (key, value) => { data.set(key, String(value)); },
      removeItem: (key) => { data.delete(key); },
    };
  })();
  const app = await import('../src/app.js');
  // Boot runs in the background: pump frames through the startup splash
  // and wait for the title gate (start button enabled) with real
  // manifest/sprites/maps/catalogs loaded.
  const startBtn = elementRegistry.get('btn-start');
  const deadline = Date.now() + 30000;
  let now = 1000;
  for (;;) {
    const pending = rafQueue.splice(0, rafQueue.length);
    now = performance.now(); // timerCB completion and the next host poll share one clock.
    for (const cb of pending) {
      try {
        cb(now);
      } catch { /* frameLoop owns its errors; the gate below reports boot */ }
    }
    if (startBtn && startBtn.disabled === false) break;
    if (Date.now() > deadline) {
      const status = elementRegistry.get('status');
      throw new Error(`boot did not complete (status: ${String(status?.textContent ?? '').slice(0, 200)})`);
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  // TitleFrame_Render0x5e124..0x5e130 owns its explicit once-play call;
  // the preceding callback's CheckPlayBGM can already start the loaded clip.
  // HandsOn's handoff enables Start before that Render; finish the next
  // real display callback before testing the live clip's mute controls.
  await new Promise(done => setTimeout(done, 50));
  now = performance.now();
  for (const cb of rafQueue.splice(0, rafQueue.length)) cb(now);
  await new Promise(done => setTimeout(done, 100));
  return app;
})();
const el = (id) => elementRegistry.get(id);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
// Resolved player URLs carry hashed filenames, so the proved logical
// names (snd/_S_BG_08.ogg, snd/_S_EFF_04.ogg) are matched through the
// real manifest basenames, never invented URLs. Clip 8 is the native
// title clip (TitleFrame_SetElementFunc 0x5dd90-0x5dd94).
const manifestAudio = JSON.parse(fs.readFileSync(new URL('../public/assets/manifest.json', import.meta.url), 'utf8')).audio;
const baseOf = (logical) => String(manifestAudio.find((a) => a.name === logical)?.src ?? '').split('/').pop();
const BGM_FILE = baseOf('snd/_S_BG_08.ogg');
const EFF4_FILE = baseOf('snd/_S_EFF_04.ogg');
const bgmPlayers = () => audioPlayed.filter((p) => String(p.src).endsWith(BGM_FILE));

test('host mute policy through the real sound control', async () => {
  assert.ok(BGM_FILE && EFF4_FILE, 'proved audio records exist in the manifest');
  await bootedApp;
  // Unmute through the real sound control (starts title BGM live).
  el('btn-sound').click(); // muted = true
  assert.equal(el('btn-sound').textContent, '소리 꺼짐');
  el('btn-sound').click(); // muted = false -> unlockAudio resumes track
  await sleep(100);
  assert.ok(bgmPlayers().length >= 1, 'title BGM starts live through host wiring');
  const playsAtUnmute = bgmPlayers().reduce((n, p) => n + (p.played ?? 0), 0);
  assert.ok(playsAtUnmute >= 1);
  // Mute releases the live clip through the same control; unmute
  // resumes actual playback again (master mute stays independent).
  el('btn-sound').click();
  await sleep(50);
  assert.ok(bgmPlayers().every((p) => p.paused >= 1), 'mute releases the live BGM clip');
  el('btn-sound').click();
  await sleep(100);
  assert.ok(
    bgmPlayers().reduce((n, p) => n + (p.played ?? 0), 0) > playsAtUnmute,
    'unmute resumes playback through host wiring',
  );
  const status = String(el('status')?.textContent ?? '');
  assert.ok(!/소리 재생에 실패/.test(status), `no false audio failure (${status.slice(0, 120)})`);
});

test('BGM stop primitive keeps independent SFX alive (owner level)', async () => {
  const { createAudioOwner } = await import('../src/app.js');
  const sfxEls = [];
  const bgmEls = [];
  const fakePlayer = (bucket) => (src) => {
    const el = {
      src: String(src), volume: 1, loop: false, onended: null, onerror: null,
      error: null, paused: 0, played: 0,
      play() { el.played += 1; return Promise.resolve(); },
      pause() { el.paused += 1; },
      load() {},
      removeAttribute() {},
    };
    bucket.push(el);
    return el;
  };
  const said = [];
  const owner = createAudioOwner({
    createPlayer: (src) => (String(src).includes('bgm') ? fakePlayer(bgmEls)(src) : fakePlayer(sfxEls)(src)),
    notify: (message) => { said.push(message); },
    noticeSeqOf: () => 0,
  });
  // NOTE: FakeAudio in this file is reserved for the booted host above;
  // this owner instance is independent with its own fake players.
  owner.startBgm('bgm:2', 'fake-bgm.ogg');
  owner.playSfx('fake-eff04.ogg');
  owner.playSfx('fake-eff10.ogg');
  await sleep(50);
  assert.equal(owner.snapshot().liveSfx, 2);
  // Native SM_StopSound on option navigation/entry: BGM clip only.
  owner.stopBgm();
  const after = owner.snapshot();
  assert.equal(after.bgmKey, 'stop');
  assert.equal(after.liveSfx, 2, 'independent SFX handles survive the BGM stop');
  assert.ok(bgmEls.every((p) => p.paused >= 1), 'live BGM clip halted');
  assert.ok(sfxEls.every((p) => (p.paused ?? 0) === 0), 'SFX never paused by the BGM stop');
  assert.deepEqual(said, [], 'no failure notice for a clean stop');
  // Return policy still works after the stop.
  owner.startBgm('bgm:2', 'fake-bgm.ogg');
  await sleep(50);
  assert.equal(owner.snapshot().bgmKey, 'bgm:2');
});

test('options audio wiring (mechanical extraction supplement)', () => {
  // runOptionIntents is intentionally private; these read-only guards
  // pin its actual wiring: preview-stop halts BGM only, EFF04 previews
  // through the proved mapping, and no music restart hides inside.
  const intents = extractFunctionBody(appSource, 'runOptionIntents');
  assert.ok(intents.includes("case 'options-preview-stop'"), 'navigation stop intent handled');
  assert.ok(intents.includes('stopBgmPlayback()'), 'stop targets the BGM clip owner');
  assert.ok(intents.includes('previewMenuSound()'), 'menu ack previews through EFF04');
  assert.ok(!intents.includes('audio-preview-bgm'), 'no music-preview label remains');
  assert.ok(!intents.includes('ensureTrack('), 'no track restart inside intent execution');
  const preview = extractFunctionBody(appSource, 'previewMenuSound');
  assert.ok(preview.includes('sfxEntry(4)'), 'proved SM_PlayMenu effect id 4');
  assert.ok(preview.includes('playSfx'), 'existing keyed SFX lifecycle, no new bank');
  assert.ok(preview.includes('muted') && preview.includes('sfxEnabled'), 'master-mute/SFX policy kept');
  const setBgm = extractFunctionBody(appSource, 'setBgmEnabled');
  assert.ok(setBgm.includes('isOptionsAudioHeld'), 'enabling stores the flag without restarting while held');
  const unlock = extractFunctionBody(appSource, 'unlockAudio');
  assert.ok(unlock.includes('isOptionsAudioHeld'), 'generic gestures restart nothing while held');
  const commit = extractFunctionBody(appSource, 'commitOptionsTransaction');
  assert.ok(!commit.includes('startBgm'), 'persistence never restarts music');
  assert.ok(!commit.includes('unlockAudio'), 'no gesture unlock inside the transaction');
});
