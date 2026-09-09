/** RoP5 (회색도시) boot-chain + shell proofs (P5-H).
 *
 * Native ground per assertion is cited inline as guest CODE addresses (THUMB;
 * SYM = CODE+1); the record is `.analysis/rop5/audit/H-boot.md` §§1-5. The
 * pack file and the staged tree are gitignored test inputs (the round-1
 * precedent: tests read `city1.offline.pack` directly). Never opens/views an
 * image: all evidence is addresses, counts, checksums and shapes.
 *
 * Script source decision (see boot.js header): STAGED BYTES, not the streams
 * fixture — browser and Node share one source of truth (servable file bytes
 * with magic/version/total/count framing). The Node `fetchBytes` double is
 * pack-backed (identical bytes, proven by the staged-xlsx sha test below);
 * the browser `fetchBytes` reads `/assets5/blobs/...`.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP5_BOOT_CHAIN,
  ROP5_BOOT_FORMAT,
  ROP5_DATA_BASE,
  ROP5_INTRO_FORM_ID,
  ROP5_SEAMS,
  createRoP5Boot,
  rop5SeamUnavailable,
  rop5SurfaceSize,
  rop5RouterForms, // [p5-AA] X-H2 parse leg
} from '../src/game/rop5/boot.js';
import { getRoP5SoundFileName } from '../src/game/rop5/tables.js';
import { DEFAULT_PACK, extractEntry } from '../scripts/rop5-pack.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const ASSETS5 = path.join(ROOT, 'public', 'assets5');

const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));

// Pack-backed staged-bytes double: the same bytes `/assets5/blobs/...`
// serves in the browser (xlsx proven identical by sha below; script000 has
// no staged copy yet — handoff H-boot-1 — so the double reads the pack).
const BLOB_TO_ENTRY = {
  'blobs/xlsx.png/container.bin': 'xlsx.png',
  'blobs/script000.png/container.bin': 'script000.png',
};
const fetchBytes = async (rel) => {
  const entry = BLOB_TO_ENTRY[rel];
  if (!entry) throw new Error(`test double: no staged path '${rel}'`);
  const { data } = await extractEntry(DEFAULT_PACK, entry);
  return new Uint8Array(data.buffer, data.byteOffset, data.length);
};

const SURFACE = { width: 1280, height: 720 };
const fakeFormHost = (seen = []) => ({
  enterForm: (id) => { seen.push(['enterForm', id]); return `entered:${id}`; },
  handleInput: (evt) => { seen.push(['handleInput', evt.seq]); return `verdict:${evt.seq}`; },
  drawList: () => { seen.push(['drawList']); return [{ op: 'test-draw', id: 7 }]; },
});
const fakePainters = (seen = []) => ({
  paint: (ctx, list, surface) => { seen.push(['paint', list.length, surface.width, surface.height]); },
});
const fakeAudio = (seen = []) => ({
  playBgmBySheetId: (id) => { seen.push(['playBgmBySheetId', id]); return `bgm:${id}`; },
});
const stubCanvas = () => ({
  width: 0, height: 0, clientWidth: 0, clientHeight: 0,
  getContext: () => null,
  getBoundingClientRect: () => ({ width: 0, height: 0 }),
});

test('boot chain: derived CODE addresses frozen', () => {
  assert.deepEqual(ROP5_BOOT_CHAIN, {
    gfMainRun: 0x101200,
    gfMainRunGateThisOff: 0x08,
    gameManagerRun: 0x10b4a0,
    foreachKeyproc: 0x10a0da,
    foreachRun: 0x10a0e4,
    foreachDraw: 0x10adee,
    foreachDrawproc: 0x109c7a,
    foreachAfterdraw: 0x109c84,
    drawExtraPopSpr: 0x10b264,
    soundRun: 0x10e808,
    initOnStartUp: 0x109f2c,
    loadSpriteImageBasicInfo: 0x18ffb0,
    loadXlsxBasicInfo: 0x18fdf4,
    soundCreateInstance: 0x10ed4c,
    xlsxIsLoaded: 0x1931a8,
    xlsxLoadData: 0x193164,
    xlsxDataInfoCount: 0x1931b6,
    setSoundInfos: 0x10e4fc,
    uiCreateInstance: 0x10f950,
    slmCreateInstance: 0x10cfd0,
    touchPress: 0x100f94,
    touchMoved: 0x100f20,
    touchRelease: 0x100f5a,
    keyPress: 0x100fe4,
    keyRelease: 0x100fcc,
    keyCodeOffset: 0x20,
    keyPressType: 4,
    keyReleaseType: 5,
    touchEventType: 1,
    appSuspend: 0x101038,
    appResume: 0x101084,
    notifySuspend: 0x10a120,
    notifyResume: 0x10a0f0,
    suspendFlagThisOff: 0x04,
    notifyDisplayChanged: 0x10a150,
    flGetPhyWidth: 0x1b0ff8,
    flGetPhyHeight: 0x1b0ffc,
    flGetUxWidth: 0x1b1000,
    flGetUxHeight: 0x1b1004,
    flSetup: 0x1bb898,
    introFormIdAddr: 0x2b6084,
    introCancelThunk: 0x1052dc,
    introCancelHandler: 0x159504,
    introStartUp: 0x159574,
  });
  assert.equal(ROP5_INTRO_FORM_ID, 44);
  assert.equal(ROP5_BOOT_FORMAT, 'roomofprey5-boot-v1');
  assert.equal(ROP5_DATA_BASE, 'assets5/');
});

test('seams: named contract, unknown seam throws', () => {
  assert.deepEqual(Object.keys(ROP5_SEAMS), ['formHost', 'painters', 'audio']);
  assert.deepEqual([...ROP5_SEAMS.formHost.methods], ['enterForm', 'handleInput', 'drawList']);
  assert.deepEqual([...ROP5_SEAMS.painters.methods], ['paint']);
  assert.deepEqual([...ROP5_SEAMS.audio.methods], ['playBgmBySheetId']);
  assert.equal(ROP5_SEAMS.formHost.owner, 'P5-F');
  assert.equal(ROP5_SEAMS.painters.owner, 'P5-E');
  assert.equal(ROP5_SEAMS.audio.owner, 'P5-G');
  assert.match(rop5SeamUnavailable('formHost').message, /rop5-form-host-unavailable/);
  assert.throws(() => rop5SeamUnavailable('saves'), /unknown seam/);
});

test('registry wiring: src/app.js carries the [p5-H] pack-5 arm', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src', 'app.js'), 'utf8');
  const markers = app.match(/\[p5-H\]/g) ?? [];
  assert.ok(markers.length >= 4, `at least 4 [p5-H] markers (got ${markers.length})`);
  assert.ok(app.includes("from './game/rop5/boot.js'"), 'pack-5 boot import present');
  assert.ok(app.includes('async function startRoP5()'), 'startRoP5 defined');
  const gate = app.indexOf('// Series-entry gate (docs/MULTI_GAME.md §5)');
  assert.ok(gate !== -1, 'series-entry gate present');
  const arm = app.indexOf('GAME_SELECTION.gameId === 5', gate);
  assert.ok(arm !== -1, '?game=5 gate arm lives inside the series-entry gate');
  const comingSoon = app.indexOf('mountComingSoon({ statusEl', gate);
  assert.ok(comingSoon !== -1 && arm < comingSoon, 'game-5 arm precedes the coming-soon else');
  assert.ok(app.includes("setAttribute('data-pack', '5')"), 'data-pack 5 flag present');
  assert.ok(app.includes('rop5-shell'), 'pack-5-owned shell present');
});

test('census: manifest + image-index load and cross-check', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  assert.equal(boot.format, 'roomofprey5-boot-v1');
  assert.equal(boot.manifest.kind, 'rop5.manifest');
  assert.equal(boot.manifest.packEntries, 4394);
  assert.equal(boot.manifest.counts.nonPng.mp3, 4177);
  assert.equal(boot.imageIndex.kind, 'rop5.imageIndex');
  assert.equal(boot.imageIndex.setCount, boot.manifest.counts.imageSets);
  const st = boot.status();
  assert.equal(st.phase, 'title');
  assert.equal(st.census.packEntries, 4394);
  assert.equal(st.census.mp3, 4177);
});

test('tables: xlsx setCount, SOUND rows, pool pins', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  assert.equal(boot.tables.setCount, 41);
  assert.equal(boot.tables.pool.length, 253444);
  assert.equal(boot.tables.poolText.length, 144440);
  assert.equal(boot.tables.sheets.SET_01.count, 4177);
  const first = getRoP5SoundFileName(boot.tables, 0);
  const last = getRoP5SoundFileName(boot.tables, 4176);
  assert.ok(first.endsWith('.mp3'), `row 0 names an mp3 (${first})`);
  assert.ok(last.endsWith('.mp3'), `row 4176 names an mp3 (${last})`);
});

test('script: staged-bytes framing + 216/23754/193004 decode', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  assert.equal(boot.script.decoded.file.magic, 0x00000000);
  assert.equal(boot.script.decoded.file.version, 0x05000001);
  assert.equal(boot.script.decoded.file.total, 702642);
  assert.equal(boot.script.decoded.file.count, 216);
  assert.equal(boot.script.blocks, 23754);
  assert.equal(boot.script.commands, 193004);
  const st = boot.status();
  assert.deepEqual(st.script, { chunks: 216, blocks: 23754, commands: 193004 });
});

test('script missing: named rop5-script-bytes-unstaged refusal', async () => {
  const noScript = async (rel) => {
    if (rel === 'blobs/script000.png/container.bin') throw new Error('404 Not Found');
    return fetchBytes(rel);
  };
  await assert.rejects(
    () => createRoP5Boot({ fetchJson, fetchBytes: noScript, surface: SURFACE }),
    /rop5-script-bytes-unstaged/,
  );
});

test('surface: explicit size wins, rect fallback, no LCD default', () => {
  assert.deepEqual(
    rop5SurfaceSize({ surface: { width: 1280, height: 720 } }),
    { width: 1280, height: 720, via: 'explicit' },
  );
  assert.deepEqual(
    rop5SurfaceSize({ canvas: { getBoundingClientRect: () => ({ width: 800, height: 600 }) } }),
    { width: 800, height: 600, via: 'canvas-rect' },
  );
  assert.deepEqual(
    rop5SurfaceSize({ canvas: { clientWidth: 320, clientHeight: 240 } }),
    { width: 320, height: 240, via: 'canvas-client' },
  );
  assert.throws(() => rop5SurfaceSize({}), /rop5-surface-size-unknown/);
  assert.throws(() => rop5SurfaceSize({ surface: { width: 0, height: 600 } }), /rop5-surface-size-unknown/);
  assert.throws(() => rop5SurfaceSize({ surface: { width: 800, height: -1 } }), /rop5-surface-size-unknown/);
  assert.throws(
    () => rop5SurfaceSize({ canvas: { getBoundingClientRect: () => ({ width: 0, height: 0 }) } }),
    /rop5-surface-size-unknown/,
  );
});

test('surface: canvas mounts 1:1, resize ignored like the native stub', async () => {
  const canvas = stubCanvas();
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, canvas, surface: SURFACE });
  assert.equal(canvas.width, 1280);
  assert.equal(canvas.height, 720);
  assert.deepEqual(boot.surface, { width: 1280, height: 720, via: 'explicit' });
  // NotifyDisplayChanged CODE 0x10a150 is a 2-byte stub: no re-layout entry.
  assert.equal(typeof boot.resize, 'undefined');
});

test('input: touch/key queue native-shaped events, u16 fail-closed', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const press = boot.touchPress(10, 20);
  assert.deepEqual({ ...press }, {
    seq: 1, kind: 'touch', phase: 'press', x: 10, y: 20, native: 0x100f94, type: 1,
  });
  const move = boot.touchMoved(11, 21);
  assert.equal(move.native, 0x100f20);
  const release = boot.touchRelease(11, 21);
  assert.equal(release.native, 0x100f5a);
  const key = boot.keyPress(3);
  assert.deepEqual({ ...key }, {
    seq: 4, kind: 'key', phase: 'press', code: 3, native: 0x100fe4, type: 4, wire: 0x23,
  });
  const keyUp = boot.keyRelease(3);
  assert.equal(keyUp.native, 0x100fcc);
  assert.equal(keyUp.type, 5);
  assert.equal(boot.inputQueue.length, 5);
  assert.throws(() => boot.touchPress(-1, 0), /outside u16/);
  assert.throws(() => boot.touchPress(0, 70000), /outside u16/);
  assert.throws(() => boot.touchMoved(1.5, 0), /outside u16/);
  assert.throws(() => boot.keyPress(1.5), /not an integer/);
});

test('input dispatch: named refusal without the form host', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  const record = boot.touchPress(5, 5);
  assert.throws(() => boot.dispatch(record), /rop5-form-host-unavailable/);
  assert.throws(() => boot.tick(), /rop5-form-host-unavailable/);
  assert.throws(() => boot.drawList(), /rop5-form-host-unavailable/);
  assert.throws(() => boot.enterIntro(), /rop5-form-host-unavailable/);
  // Partial seam (missing methods) refuses the same way.
  const partial = await createRoP5Boot({
    fetchJson, fetchBytes, surface: SURFACE, hosts: { formHost: { drawList: () => [] } },
  });
  assert.throws(() => partial.tick(), /rop5-form-host-unavailable/);
});

test('input dispatch: seam fake receives queued events in order', async () => {
  const seen = [];
  const boot = await createRoP5Boot({
    fetchJson, fetchBytes, surface: SURFACE, hosts: { formHost: fakeFormHost(seen) },
  });
  assert.equal(boot.enterIntro(), 'entered:44');
  assert.equal(boot.formIdOf(), 44);
  boot.touchPress(1, 2);
  boot.keyPress(9);
  const frame = boot.tick();
  assert.equal(frame.suspended, false);
  assert.equal(frame.dispatched, 2);
  assert.deepEqual(frame.verdicts, ['verdict:1', 'verdict:2']);
  assert.equal(frame.scriptTick, 'no-runner');
  assert.equal(frame.formId, 44);
  assert.deepEqual(seen.map(([m]) => m), ['enterForm', 'handleInput', 'handleInput']);
  assert.equal(boot.inputQueue.length, 0);
});

test('frame: draw-list shape through the seam; painters required to paint', async () => {
  const boot = await createRoP5Boot({
    fetchJson, fetchBytes, surface: SURFACE, hosts: { formHost: fakeFormHost() },
  });
  assert.deepEqual(boot.drawList(), [{ op: 'test-draw', id: 7 }]);
  assert.throws(() => boot.paintFrame(), /rop5-painters-unavailable/);

  const painted = [];
  const canvas = stubCanvas();
  canvas.getContext = () => ({ tag: 'ctx2d-double' });
  const full = await createRoP5Boot({
    fetchJson, fetchBytes, canvas, surface: SURFACE,
    hosts: { formHost: fakeFormHost(), painters: fakePainters(painted) },
  });
  const frame = full.paintFrame();
  assert.equal(frame.painted, true);
  assert.deepEqual(frame.calls, [{ op: 'test-draw', id: 7 }]);
  assert.deepEqual(painted, [['paint', 1, 1280, 720]]);

  const headless = await createRoP5Boot({
    fetchJson, fetchBytes, surface: SURFACE,
    hosts: { formHost: fakeFormHost(), painters: fakePainters() },
  });
  const struct = headless.paintFrame();
  assert.equal(struct.painted, false);
  assert.deepEqual(struct.calls, [{ op: 'test-draw', id: 7 }]);
});

test('title BGM: id required and range-checked, audio seam named', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  assert.throws(() => boot.startTitleBgm(), /rop5-title-bgm-id-unknown/);
  assert.throws(() => boot.startTitleBgm('1'), /rop5-title-bgm-id-unknown/);
  assert.throws(() => boot.startTitleBgm(-1), /outside SOUND rows/);
  assert.throws(() => boot.startTitleBgm(4177), /outside SOUND rows/);
  assert.throws(() => boot.startTitleBgm(0), /rop5-audio-unavailable/);
  const seen = [];
  const withAudio = await createRoP5Boot({
    fetchJson, fetchBytes, surface: SURFACE, hosts: { audio: fakeAudio(seen) },
  });
  assert.equal(withAudio.startTitleBgm(0), 'bgm:0');
  assert.deepEqual(seen, [['playBgmBySheetId', 0]]);
});

test('suspend/resume: flag pair, frame short-circuit, observed forwards', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  assert.equal(boot.suspendedOf(), false);
  assert.deepEqual({ ...boot.suspend() }, { suspended: true, formNotified: false, audioNotified: false });
  assert.equal(boot.suspendedOf(), true);
  assert.deepEqual({ ...boot.tick() }, { suspended: true });
  assert.deepEqual({ ...boot.paintFrame() }, { suspended: true });
  assert.deepEqual({ ...boot.drawList() }, { suspended: true });
  assert.deepEqual({ ...boot.resume() }, { suspended: false, formNotified: false, audioNotified: false });
  assert.equal(boot.suspendedOf(), false);

  const seen = [];
  const live = await createRoP5Boot({
    fetchJson,
    fetchBytes,
    surface: SURFACE,
    hosts: {
      formHost: { ...fakeFormHost(), suspend: () => seen.push('form-suspend'), resume: () => seen.push('form-resume') },
      audio: { ...fakeAudio(), suspend: () => seen.push('audio-suspend'), resume: () => seen.push('audio-resume') },
    },
  });
  assert.deepEqual({ ...live.suspend() }, { suspended: true, formNotified: true, audioNotified: true });
  assert.deepEqual({ ...live.resume() }, { suspended: false, formNotified: true, audioNotified: true });
  assert.deepEqual(seen, ['form-suspend', 'audio-suspend', 'form-resume', 'audio-resume']);
});

test('staged xlsx bytes equal the pack bytes (browser fetcher parity)', async () => {
  const stagedPath = path.join(ASSETS5, 'blobs', 'xlsx.png', 'container.bin');
  let staged;
  try {
    staged = fs.readFileSync(stagedPath);
  } catch {
    assert.fail(`staged tree missing ${stagedPath}: run node scripts/rop5-stage.mjs, then re-run`);
  }
  const { data } = await extractEntry(DEFAULT_PACK, 'xlsx.png');
  const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
  assert.equal(staged.length, data.length);
  assert.equal(sha(staged), sha(Buffer.from(data)));
  assert.equal(sha(staged), '88a83c9a64423c865c01f9b674e9b0568aab041353774325ad660579ecf7bde8');
});

// [p5-AA] X-H2 parse leg: the router forms come from the shipped gameui blobs.
test('rop5RouterForms: the X-H2 six router screens parse from blobs/gameui.png (CreateForm id-1 mapping @0x15afcc)', async () => {
  // gameui is a staged blob (the suite's pack-backed double serves xlsx/
  // script000 only): read the staged bytes directly.
  const fetchStaged = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, rel)));
  const forms = await rop5RouterForms(fetchStaged);
  const ids = Object.keys(forms).map(Number).sort((a, b) => a - b);
  // [p5-BA] The pin is a CONTAINMENT: X-H2 mounted route/options/SystemMenu/
  // GameMenu/CommonPopup/Collection (4/8/12/13/14/43); the P5-BC lane adds
  // more screens to ROP5_ROUTER_SCREENS (subs 0x22 @0x149b98 and the inquiry
  // forms), and every enumerated screen must still PARSE — an unparsable
  // form is dropped (the router refuses it BY NAME), never a throw.
  for (const id of [4, 8, 12, 13, 14, 43]) {
    assert.ok(ids.includes(id), `X-H2 form ${id} present (${ids.join(',')})`);
  }
  for (const id of ids) {
    const f = forms[String(id)];
    assert.ok(f.regOrder.length > 0, `form ${id} registers controls`);
    assert.equal(f.header.w, 960, `form ${id} authored 960 wide (Ux==Phy)`);
  }
  // collection (form 12) PARSES but its keypress wiring is the named park
  // (base OnConstruct stub @0x1023cf + custom input @0x125e35 undecoded).
  assert.ok(forms[12].regOrder.length > 0, 'form 12 bytes parse (the refusal is WIRING, not the blob)');
});

// ==========================================================================
// [p5-A01 C74] hide/resume lifecycle: pack 5 owns its suspend pair like the
// APK (MainActivity.onPause dex 0x41c10 -> pauseGuest dex 0x4154c;
// prepareFrame dex 0x405ec gates frames; resumeNativeGuest dex 0x415bc
// resumes + resets lastFrame; onTouchEvent dex 0x40b8c drops touches while
// pauseRequested; cancelActiveTouches dex 0x40e70 releases tracked contacts
// at their last points). Guest suspend/resume are idempotent this+4 gates
// (0x101038/0x101084); the app mirrors that with a transition flag.
// ==========================================================================

test('wiring [p5-A01 C74]: pack 5 suspends on hide and resumes on show', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  const body = app.slice(app.indexOf('async function startRoP5()'), app.indexOf('// Series-entry gate'));
  // One lifecycle pair per side, idempotent on the transition flag.
  assert.ok(body.includes('function rop5OnAppHide()'), 'the hide owner exists');
  assert.ok(body.includes('function rop5OnAppShow()'), 'the show owner exists');
  assert.ok(body.includes('|| rop5Hidden) return'), 'hide runs once per hide (idempotent)');
  assert.ok(body.includes('|| !rop5Hidden) return'), 'show runs once per show (idempotent)');
  // Subscriptions on both targets (a single switch can emit several).
  for (const evt of ['visibilitychange', 'pagehide', 'pageshow', 'blur', 'focus']) {
    assert.ok(body.includes(`'${evt}'`), `pack 5 subscribes ${evt}`);
  }
  assert.ok(body.includes('document.hidden'), 'the visibility route reads document.hidden');
  // Hide: suspend the guest (audio pauses through the forwards), release the
  // in-flight contact at its last tracked point (cancelActiveTouches), stop
  // the pump (no GL frames while paused). Show: reset the pace anchor
  // (lastFrame = 0), resume, restart the pump.
  const hide = body.slice(body.indexOf('function rop5OnAppHide()'), body.indexOf('function rop5OnAppShow()'));
  assert.ok(hide.includes('boot.suspend()'), 'hide suspends the guest');
  assert.ok(hide.includes('boot.touchRelease'), 'hide releases the in-flight contact');
  assert.ok(hide.includes('rop5PressPoint'), 'the cancel release uses the tracked point');
  const show = body.slice(body.indexOf('function rop5OnAppShow()'));
  assert.ok(show.includes('boot.resume()'), 'show resumes the guest');
  assert.ok(show.includes('rop5PumpLastTs = 0'), 'show resets the pace anchor (next step unpaced)');
  assert.ok(show.includes('rop5PumpStart()'), 'show restarts the pump');
  // [mfix] (sonnet A-03) show resumes only when visible: a stray
  // focus/pageshow in a hidden tab is swallowed (native onResume runs
  // only once the activity is visible).
  const showFn = body.slice(body.indexOf('function rop5OnAppShow()'), body.indexOf('const rop5VisibilityRoute'));
  assert.ok(showFn.includes('document.hidden'), 'show guards on visibility');
  // [mfix] (sonnet A-02) the initial visibility is probed once after
  // wiring, so a background-loaded tab starts suspended (no-op visible).
  assert.equal((body.match(/rop5VisibilityRoute\(\)/g) ?? []).length, 1,
    'exactly one initial visibility probe');
  // [mfix] (muse A-01b) the play arm never splices while suspended: the
  // held step publishes without draining (queued input drains on resume).
  assert.ok(body.includes('if (boot.suspendedOf()) {'), 'the play arm checks suspended before splicing');
  assert.ok(body.includes(':held:'), 'the held step publishes its held tick');
  // Inputs while hidden are dropped app-side (onTouchEvent 0015-001b):
  // every ingress arm guards on the flag before it enqueues (5 DOM arms
  // return void; the 7 shell oracles return null like a consumed event —
  // [mfix] (muse A-01d) the state-transition legs joined tap/key).
  const drops = body.match(/if \(rop5Hidden\) return/g) ?? [];
  assert.ok(drops.length >= 12, `all 12 ingress arms drop while hidden (got ${drops.length})`);
  const nulls = body.match(/if \(rop5Hidden\) return null;/g) ?? [];
  assert.equal(nulls.length, 7, 'the 7 shell oracles answer null while hidden');
  assert.ok(body.includes("dataset.rop5Hidden = '1'"), 'the hidden state publishes (hide)');
  assert.ok(body.includes("dataset.rop5Hidden = '0'"), 'the hidden state publishes (show)');
});

test('suspend boundary [p5-A01 C74]: the model still queues while suspended; the APP drops', async () => {
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: SURFACE });
  boot.suspend();
  // Guest HandleTouch* posts unconditionally (@0x100f5a returns 1, no drop
  // branches): the drop-while-paused gate is Java-side (onTouchEvent dex
  // 0x40b8c rel 0015-001b), so the model keeps queuing and the APP must not
  // call it (pinned by the wiring test: `if (rop5Hidden) return`).
  const record = boot.touchPress(5, 5);
  assert.equal(record.seq, 1);
  assert.equal(boot.inputQueue.length, 1);
  assert.deepEqual({ ...boot.tick() }, { suspended: true });
  boot.resume();
  assert.equal(boot.inputQueue.length, 1, 'the queued record survives for the first resumed step');
});
