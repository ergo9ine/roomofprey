/**
 * Surface S08 Round 5 — S08-01 (original bug reproduced):
 *   Leaving the no-save game-data management notice (NetMenu state 6 CLR) exits
 *   straight to MenuFrame_OnMsgOpen(1) without calling OptMenu_ifChangeThenSave,
 *   keeping any edited option in live RAM only while "sob" retains the old value
 *   across application relaunch.
 *
 * Native ARM32 (libroomofprey2.arm32):
 *   - OptMenu_KeyPressed @0x47804:
 *       - In-game tab switch @0x4797c and ordinary CLR (-16) @0x4799c call
 *         OptMenu_ifChangeThenSave @0x46724.
 *       - Row-7 (게임데이터관리) OK @0x47a28..0x47a4c sets _bMenuSubOpen = 1,
 *         calls SM_ReleaseMenuSnd @0x71264, and tail-calls
 *         NetMenu_OnStateMsgOpen(1, 4) @0x6c934 without OptMenu_ifChangeThenSave.
 *   - NetMenu_select @0x6ca30:
 *       - State 4 @0x6ca8c..0x6ca94 calls GameData_isExistKGData @0x40cd0 and
 *         branches on r0 == 0 to @0x6cbf4 -> ChangeNetState(6) @0x6a8f0.
 *       - State 6 @0x6cac4..0x6caf0 calls DSP_Close(0, 1) @0x32560 and
 *         NetMenu_FreeRes @0x6c660; when signed _iDidAgreeSmsCnt > 2 it tail-calls
 *         MenuFrame_OnMsgOpen(1) @0x63bb0 at @0x6caf0 with no sob write.
 *   - NetMenu_clearKey @0x6c858:
 *       - State 6 jump entry @0x6c888 -> @0x6c900..0x6c918 runs DSP_Close(0, 1)
 *         @0x32560, NetMenu_FreeRes @0x6c660, and tail-calls
 *         MenuFrame_OnMsgOpen(1) @0x63bb0 without OptMenu_ifChangeThenSave or
 *         OptMenu_saveFile.
 *       - State 4 jump entry @0x6c880 -> @0x6c8dc..0x6c8ec reopens
 *         OptMenu_OnMsgOpen(1, 7) @0x46d60 (governed in port by Approved ROP2-B03).
 *   - NetMenu_KeyPressed @0x6cc3c:
 *       - State 23 OK @0x6ce3c..0x6ce54 -> @0x6d118..0x6d12c increments
 *         _iDidAgreeSmsCnt and calls OptMenu_saveFile @0x46690 at @0x6ce44 before
 *         MenuFrame_OnMsgOpen(1) @0x63bb0.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { ROP2_PACK } from '../src/game/registry.js';
import { decodeOptionSave } from '../src/game/rop2/saves.js';
import { bootS08Host } from './helpers/rop2-s08-boot.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const APP_URL = pathToFileURL(path.join(ROOT, 'src/app.js')).href;
const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets2/content.json'), 'utf8'));
const skt = (id) => content.textBanks['t/T_SKT'].entries[id] ?? '';
const mainm = (id) => content.textBanks['t/T_MAINM'].entries[id] ?? '';
const sys = (id) => content.textBanks['t/T_SYS'].entries[id] ?? '';
const ON_TEXT = sys(10);
const OFF_TEXT = sys(11);

function paintedOptRowValue(paint, row) {
  const rowTexts = (paint?.audit ?? []).filter((op) => op.kind === 'text' && op.y === 138 + 20 * row);
  return rowTexts.at(-1)?.text ?? null;
}

function locatePack2Elf(root) {
  const rel = path.join('.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
  const direct = path.join(root, rel);
  if (fs.existsSync(direct)) return direct;
  const common = spawnSync('git', ['rev-parse', '--git-common-dir'], { cwd: root, encoding: 'utf8', windowsHide: true });
  if (common.status === 0 && common.stdout.trim()) {
    const viaCommon = path.resolve(root, common.stdout.trim(), '..', rel);
    if (fs.existsSync(viaCommon)) return viaCommon;
  }
  return direct;
}

const branchTarget = (buf, va) => {
  let off = buf.readUInt32LE(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};

function readSobRecord(store) {
  const raw = store.get(`${ROP2_PACK.storage.savePrefix}sob`);
  assert.ok(raw, 'roomofprey2.save.sob exists');
  const env = JSON.parse(raw);
  const bytes = Uint8Array.from(env.sob.match(/../g), (hh) => Number.parseInt(hh, 16));
  return { hex: env.sob, decoded: decodeOptionSave(bytes) };
}

function relaunchAndReadTitleOptions(seedEntries) {
  const script = `
    import fs from 'node:fs';
    import path from 'node:path';
    const root = ${JSON.stringify(ROOT)};
    const appUrl = ${JSON.stringify(APP_URL)};
    const seed = new Map(${JSON.stringify(seedEntries)});
    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/assets2/manifest.json'), 'utf8'));
    const imageDims = new Map(manifest.images.map((img) => [img.src, [img.width, img.height]]));
    const dimsFor = (src) => {
      if (imageDims.has(src)) return imageDims.get(src);
      for (const [k, d] of imageDims) {
        if (String(src).endsWith(k) || String(k).endsWith(String(src))) return d;
      }
      return [8, 8];
    };
    class FakeContext {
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
      append(...nodes) { for (const n of nodes) { if (n != null) { n.parentNode = this; this.children.push(n); } } }
      addEventListener(kind, fn) {
        if (!this.listeners.has(kind)) this.listeners.set(kind, []);
        this.listeners.get(kind).push(fn);
      }
      getBoundingClientRect() { return { left: 0, top: 0, width: 240, height: 400 }; }
    }
    class FakeCanvas extends FakeElement {
      constructor() {
        super('game'); this.width = 240; this.height = 400;
        this.context2d = new FakeContext(); this.context2d.canvas = this;
      }
      getContext() { return this.context2d; }
    }
    const elements = new Map();
    const canvas = new FakeCanvas();
    const docListeners = new Map();
    const rafCallbacks = [];
    globalThis.location = { search: '?game=2', href: 'http://127.0.0.1/?game=2' };
    globalThis.document = {
      getElementById: (id) => {
        if (id === 'game') return canvas;
        if (!elements.has(id)) {
          const el = new FakeElement(id);
          el.hidden = id === 'rop2-notebook-panel';
          elements.set(id, el);
        }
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
      documentElement: { requestFullscreen: () => Promise.resolve(), dataset: {}, setAttribute() {} },
    };
    globalThis.window = { addEventListener: () => {} };
    globalThis.requestAnimationFrame = (cb) => { rafCallbacks.push(cb); return rafCallbacks.length; };
    globalThis.localStorage = {
      getItem: (k) => (seed.has(k) ? seed.get(k) : null),
      setItem: (k, v) => { seed.set(k, String(v)); },
      removeItem: (k) => { seed.delete(k); },
    };
    globalThis.fetch = async (url) => {
      const pathname = new URL(String(url), 'http://127.0.0.1/').pathname;
      const local = path.join(root, 'public', pathname.replace(/^\\/+/, ''));
      let data;
      try { data = fs.readFileSync(local); } catch { return { ok: false, status: 404 }; }
      return {
        ok: true, status: 200,
        json: async () => JSON.parse(data.toString('utf-8')),
        arrayBuffer: async () => data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      };
    };
    globalThis.createImageBitmap = async () => ({ width: 8, height: 8 });
    globalThis.Image = class {
      constructor() { this.width = 0; this.height = 0; this.onload = null; }
      set src(v) { const [w, h] = dimsFor(v); this.width = w; this.height = h; queueMicrotask(() => this.onload?.()); }
    };
    globalThis.Audio = class { constructor() { this.loop = false; } pause() {} play() { return Promise.resolve(); } };

    await import(appUrl);
    let now = 1000;
    let wall = Date.now();
    Date.now = () => wall;
    const pump = async (count = 1) => {
      for (let i = 0; i < count; i += 1) {
        const pending = rafCallbacks.splice(0, rafCallbacks.length);
        now += 250;
        wall += 250;
        for (const cb of pending) cb(now);
        await new Promise((done) => setTimeout(done, 0));
      }
    };
    const key = (name) => {
      const ev = { key: name, target: null, preventDefault() {}, stopPropagation() {} };
      for (const fn of docListeners.get('keydown') ?? []) fn(ev);
    };
    await pump(160);
    for (let i = 0; i < 8 && canvas.dataset.rop2TitlePhase !== 'menu'; i += 1) {
      key('Enter');
      await pump(2);
    }
    for (let i = 0; i < 12 && canvas.dataset.rop2TitleSel !== 'menu:1'; i += 1) {
      key('ArrowDown');
      await pump(2);
    }
    key('Enter');
    await pump(4);
    const paint = JSON.parse(canvas.dataset.rop2OptOverlayPaint ?? 'null');
    const row0Texts = (paint?.audit ?? []).filter((op) => op.kind === 'text' && op.y === 138);
    process.stdout.write(JSON.stringify({
      optOverlay: canvas.dataset.rop2OptOverlay,
      row0Text: row0Texts.at(-1)?.text ?? null,
    }));
  `;
  const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 60000,
    windowsHide: true,
  });
  assert.equal(child.status, 0, `relaunch child failed: ${child.stderr}`);
  return JSON.parse(child.stdout);
}

test('S08-01 native ELF words: row-7 entry and state-6 CLR skip OptMenu_ifChangeThenSave; state-23 OK runs OptMenu_saveFile', (t) => {
  const elfPath = locatePack2Elf(ROOT);
  if (!fs.existsSync(elfPath)) return t.skip('Pack-2 ELF not available');
  const buf = fs.readFileSync(elfPath);

  // OptMenu_KeyPressed @0x47804: ordinary tab switch and CLR call OptMenu_ifChangeThenSave @0x46724
  assert.equal(branchTarget(buf, 0x4797c), 0x46724, '0x4797c: bl OptMenu_ifChangeThenSave (tab switch)');
  assert.equal(branchTarget(buf, 0x4799c), 0x46724, '0x4799c: bl OptMenu_ifChangeThenSave (ordinary CLR)');

  // Row-7 OK @0x47a28..0x47a4c: releases menu sound and tail-calls NetMenu_OnStateMsgOpen(1, 4) without saving
  assert.equal(branchTarget(buf, 0x47a38), 0x71264, '0x47a38: bl SM_ReleaseMenuSnd');
  assert.equal(buf.readUInt32LE(0x47a40), 0xe3a01004, '0x47a40: mov r1, #4');
  assert.equal(branchTarget(buf, 0x47a4c), 0x6c934, '0x47a4c: b NetMenu_OnStateMsgOpen');

  // NetMenu_select @0x6ca30 state 4: absent KGData ("at") chooses state 6
  assert.equal(branchTarget(buf, 0x6ca8c), 0x40cd0, '0x6ca8c: bl GameData_isExistKGData');
  assert.equal(branchTarget(buf, 0x6ca94), 0x6cbf4, '0x6ca94: beq 0x6cbf4 (state 6)');
  assert.equal(buf.readUInt32LE(0x6cbf4), 0xe3a00006, '0x6cbf4: mov r0, #6');
  assert.equal(branchTarget(buf, 0x6cbfc), 0x6a8f0, '0x6cbfc: b NetMenu_ChangeNetState');

  // NetMenu_clearKey @0x6c858 state 6 (@0x6c888 -> @0x6c900..0x6c918): DSP_Close, NetMenu_FreeRes, MenuFrame_OnMsgOpen(1)
  assert.equal(branchTarget(buf, 0x6c888), 0x6c900, '0x6c888: state 6 CLR -> 0x6c900');
  assert.equal(branchTarget(buf, 0x6c908), 0x32560, '0x6c908: bl DSP_Close');
  assert.equal(branchTarget(buf, 0x6c90c), 0x6c660, '0x6c90c: bl NetMenu_FreeRes');
  assert.equal(buf.readUInt32LE(0x6c910), 0xe3a00001, '0x6c910: mov r0, #1');
  assert.equal(branchTarget(buf, 0x6c918), 0x63bb0, '0x6c918: b MenuFrame_OnMsgOpen');

  // NetMenu_select @0x6cac4..0x6caf0 state 6 OK with _iDidAgreeSmsCnt > 2: exits to MenuFrame_OnMsgOpen(1) without saving
  assert.equal(buf.readUInt32LE(0x6cae0), 0xe3530002, '0x6cae0: cmp r3, #2');
  assert.equal(branchTarget(buf, 0x6caf0), 0x63bb0, '0x6caf0: b MenuFrame_OnMsgOpen');

  // NetMenu_KeyPressed @0x6ce3c..0x6ce54 -> @0x6d118..0x6d12c state 23 OK: increments byte and calls OptMenu_saveFile @0x46690
  assert.equal(branchTarget(buf, 0x6ce40), 0x6d118, '0x6ce40: beq 0x6d118 (state 23 increment)');
  assert.equal(branchTarget(buf, 0x6d12c), 0x6ce44, '0x6d12c: b 0x6ce44');
  assert.equal(branchTarget(buf, 0x6ce44), 0x46690, '0x6ce44: bl OptMenu_saveFile');
  assert.equal(branchTarget(buf, 0x6ce54), 0x63bb0, '0x6ce54: b MenuFrame_OnMsgOpen');
});

test('S08-01 production app.js: state-6 CLR keeps edited option in RAM only and restores old sob on relaunch; B03 and state-23 ack still save', { timeout: 180000 }, async () => {
  const host = await bootS08Host();
  const { store, dataset, key, pump, waitFor, overlayPaint, openTitleOptions } = host;

  const overlayHasText = (needle) => (overlayPaint()?.audit ?? []).some(
    (op) => op.kind === 'text' && String(op.text ?? '').includes(needle),
  );
  const openNetManageState4 = async () => {
    for (let i = 0; i < 7; i += 1) key('ArrowDown');
    await pump(2);
    key('Enter');
    await waitFor(
      () => overlayPaint()?.kind === 'rop2-net-manage' && overlayHasText(skt(0)),
      'netmanage state 4',
    );
  };

  await host.toTitleMenu();
  assert.equal(store.has(`${ROP2_PACK.storage.savePrefix}at`), false, 'pre-run profile has no "at" save');
  const initialSob = readSobRecord(store);
  assert.equal(initialSob.hex, '010101040001000000000000', 'OptMenu_setFirst @0x4681c writes default sob');
  assert.equal(initialSob.decoded.options[0], 1, 'initial persisted sound option is ON (1)');

  // 1. S08-01: edit row 0 (사운드 1 -> 0), enter row 7 -> state 4 -> state 6, then press CLR (Escape).
  await openTitleOptions();
  assert.equal(paintedOptRowValue(overlayPaint(), 0), ON_TEXT, 'title Options opens with sound ON (1)');
  key('ArrowRight'); // OptMenu_keyLR @0x46970 toggles row 0: 1 -> 0 in live RAM
  await pump(2);
  assert.equal(paintedOptRowValue(overlayPaint(), 0), OFF_TEXT, 'live RAM sound option toggled to OFF (0)');
  assert.equal(dataset().rop2OptOverlayValues?.startsWith('0,'), true, 'overlay values mirror sound=0');

  await openNetManageState4();
  key('Enter'); // NetMenu_select @0x6ca8c..0x6ca94 -> state 6 (no-save notice T_SKT[2])
  await waitFor(() => overlayHasText(skt(2)), 'netmanage state 6 no-save notice');

  key('Escape'); // NetMenu_clearKey @0x6c888 -> @0x6c900..0x6c918 -> MenuFrame_OnMsgOpen(1)
  await waitFor(
    (d) => d.rop2OptOverlay === 'closed' && d.rop2TitlePhase === 'menu' && d.rop2TitleSel === 'menu:0',
    'state 6 CLR exit to title menu root',
  );

  const afterNoticeClrSob = readSobRecord(store);
  assert.equal(
    afterNoticeClrSob.hex,
    '010101040001000000000000',
    'state-6 CLR must not call OptMenu_ifChangeThenSave: sob retains sound=1',
  );
  assert.equal(afterNoticeClrSob.decoded.options[0], 1, 'persisted sob sound byte stays 1');
  const afterNoticeClrProfile = JSON.parse(store.get(ROP2_PACK.storage.profileKey));
  assert.equal(afterNoticeClrProfile.options[0], 1, 'persisted profile envelope sound stays 1');

  // 2. Cold relaunch from the storage left after state-6 CLR restores the old setting (sound = 1).
  const relaunched = relaunchAndReadTitleOptions([...store.entries()]);
  assert.equal(relaunched.optOverlay, 'open');
  assert.equal(relaunched.row0Text, ON_TEXT, 'relaunch restores persisted sound=1 (ON) from sob');

  // 3. In the STILL-RUNNING session, live _iOptionSel[0] remains 0; reopening Options runs
  //    OptMenu_synch @0x45a38 (before := 0) so closing without a new edit still leaves sob untouched.
  await openTitleOptions();
  assert.equal(paintedOptRowValue(overlayPaint(), 0), OFF_TEXT, 'live session RAM still holds edited sound=0 (OFF)');
  key('Escape');
  await waitFor((d) => d.rop2OptOverlay === 'closed', 'close untouched Options');
  assert.equal(readSobRecord(store).decoded.options[0], 1, 'untouched reopen+CLR still leaves sob sound=1');

  // 4. Contrast A — Approved ROP2-B03 (state-4 CLR): returning to Options preserves the dirty
  //    snapshot so ordinary Options CLR saves the edit (plus live RAM sound=0).
  await openTitleOptions();
  key('ArrowDown'); // row 1 (배경음 1 -> 0)
  await pump(1);
  key('ArrowRight');
  await pump(2);
  assert.equal(paintedOptRowValue(overlayPaint(), 1), OFF_TEXT, 'row 1 toggled to OFF (0)');
  for (let i = 0; i < 6; i += 1) key('ArrowDown'); // row 1 -> row 7
  await pump(2);
  key('Enter'); // enter state 4
  await waitFor(() => overlayPaint()?.kind === 'rop2-net-manage' && overlayHasText(skt(0)), 'B03 state 4');
  key('Escape'); // state-4 CLR -> back to Options row 7 (ROP2-B03)
  await waitFor(() => overlayPaint()?.kind === 'rop2-opt-menu', 'B03 return to Options');
  key('Escape'); // ordinary Options CLR -> OptMenu_ifChangeThenSave persists
  await waitFor((d) => d.rop2OptOverlay === 'closed', 'B03 ordinary close');
  assert.equal(readSobRecord(store).decoded.options[1], 0, 'Approved ROP2-B03 persists row-1 edit after state-4 CLR + Options CLR');

  // 5. Contrast B — State-23 OK (@0x6ce44 OptMenu_saveFile @0x46690) saves live options + smsAgreeCount,
  //    and once smsAgreeCount reaches 3, state-6 OK (@0x6caf0) exits without saving new option edits.
  for (let visit = 0; visit < 3; visit += 1) {
    await openTitleOptions();
    if (visit === 0) {
      key('ArrowDown');
      key('ArrowDown'); // row 2 (효과음 1 -> 0)
      await pump(1);
      key('ArrowRight');
      await pump(2);
      assert.equal(paintedOptRowValue(overlayPaint(), 2), OFF_TEXT, 'row 2 toggled to OFF (0) before SMS timeout ack');
      for (let i = 0; i < 5; i += 1) key('ArrowDown'); // row 2 -> row 7
      await pump(2);
      key('Enter');
      await waitFor(() => overlayPaint()?.kind === 'rop2-net-manage' && overlayHasText(skt(0)), 'visit 0 state 4');
    } else {
      await openNetManageState4();
    }
    key('Enter'); // 4 -> 6
    await waitFor(() => overlayHasText(skt(2)), `visit ${visit} state 6`);
    key('Enter'); // 6 -> 20
    await waitFor(() => overlayHasText(mainm(32).slice(0, 12)), `visit ${visit} state 20`);
    key('Enter'); // 20 -> 24
    await waitFor(() => overlayPaint()?.kind === 'rop2-net-sms-connecting', `visit ${visit} state 24`);
    await pump(242); // > 60000 ms -> state 23
    await waitFor(() => overlayHasText(mainm(35)), `visit ${visit} state 23`);
    key('Enter'); // state-23 OK -> OptMenu_saveFile @0x46690 + MenuFrame_OnMsgOpen(1)
    await waitFor((d) => d.rop2OptOverlay === 'closed' && d.rop2TitleSel === 'menu:0', `visit ${visit} ack exit`);
    const afterAck = readSobRecord(store).decoded;
    assert.equal(afterAck.smsAgreeCount, visit + 1, `visit ${visit} incremented smsAgreeCount`);
    assert.equal(afterAck.options[2], 0, 'OptMenu_saveFile @0x46690 persisted live row-2 edit on state-23 ack');
  }

  // Visit 4 (smsAgreeCount == 3 > 2): toggle row 2 back 0 -> 1, enter state 6, press OK -> exits to root without saving
  await openTitleOptions();
  key('ArrowDown');
  key('ArrowDown'); // row 2 (0 -> 1)
  await pump(1);
  key('ArrowRight');
  await pump(2);
  assert.equal(paintedOptRowValue(overlayPaint(), 2), ON_TEXT, 'live row 2 toggled to ON (1) before count>2 state-6 OK');
  for (let i = 0; i < 5; i += 1) key('ArrowDown'); // row 2 -> row 7
  await pump(2);
  key('Enter'); // row 7 -> state 4
  await waitFor(() => overlayPaint()?.kind === 'rop2-net-manage' && overlayHasText(skt(0)), 'visit 4 state 4');
  key('Enter'); // 4 -> 6
  await waitFor(() => overlayHasText(skt(2)), 'visit 4 state 6');
  key('Enter'); // NetMenu_select @0x6cae0..0x6caf0 (3 > 2) -> MenuFrame_OnMsgOpen(1), no sob write
  await waitFor((d) => d.rop2OptOverlay === 'closed' && d.rop2TitleSel === 'menu:0', 'visit 4 state-6 OK exit');
  assert.equal(
    readSobRecord(store).decoded.options[2],
    0,
    'state-6 OK with _iDidAgreeSmsCnt > 2 (@0x6caf0) must not persist newly edited option to sob',
  );
});
