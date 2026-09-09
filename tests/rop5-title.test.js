/** Pack-5 title proofs (P5-I): staged bytes, host wiring, paint plan, BGM,
 * and the touch chain (Cancel/RBB through touch type 3, NewGame to the VM
 * seam). Suite by name: `node --test tests/rop5-title.test.js`.
 *
 * Record: `.analysis/rop5/audit/I-title.md`. Native ground: guest
 * `libmyst.original.arm32` (THUMB); every branch cites its address in
 * `src/game/rop5/boot.js` (the P5-I section).
 * @module tests/rop5-title
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROP5_INTRO_FORM_INDEX,
  ROP5_INTRO_MILESTONE_HIDDEN_REGS,
  ROP5_INTRO_CLOSEPROC_VIA,
  ROP5_TITLE_FONTS,
  ROP5_PLAY_ENTRY_BLOCK,
  ROP5_VM_SEAM,
  createRoP5Boot,
  createRoP5TitleHosts,
  rop5IntroCloseVisibility,
  rop5ProcReplay,
  rop5VoiceResult,
  ROP5_INTRO_FRESH_MENU,
} from '../src/game/rop5/boot.js';
import { ROP5_TITLE_BGM_ID } from '../src/game/rop5/audio.js';
import { parseRoP5Tables } from '../src/game/rop5/tables.js';
import { DEFAULT_PACK, extractEntry } from '../scripts/rop5-pack.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS5 = path.join(ROOT, 'public/assets5');
const sha256File = (p) => createHash('sha256').update(fs.readFileSync(p)).digest('hex');

const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS5, rel)));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS5, rel), 'utf8'));
const loadTables = () => parseRoP5Tables(
  new Uint8Array(fs.readFileSync(path.join(ASSETS5, 'blobs/xlsx.png/container.bin'))),
);

const stubDrawable = async ({ w, h }) => ({ stub: 'drawable', w, h });
const stubAudio = (log) => () => {
  const el = {
    src: '', loop: false, volume: 1, paused: true, ended: false,
    play() { this.paused = false; return Promise.resolve(); },
    pause() { this.paused = true; },
  };
  log.push(el);
  return el;
};

// The boot fetches the manifest once (createRoP5Boot); the app threads it into
// the title hosts so the P5-Y asset loader never refetches it (V-assets §6).
// Without it the loader fetches `manifest.json` itself — pinned in
// tests/rop5-assets.test.js; here it also keeps the suite fast.
let manifestDoc = null;
async function manifestOnce() {
  if (!manifestDoc) manifestDoc = await fetchJson('manifest.json');
  return manifestDoc;
}

async function titleHosts(opts = {}) {
  const els = [];
  const hosts = await createRoP5TitleHosts({
    fetchJson,
    fetchBytes,
    manifest: await manifestOnce(),
    tables: loadTables(),
    surface: { width: 960, height: 640 },
    createDrawable: stubDrawable,
    createAudioElement: stubAudio(els),
    ...opts,
  });
  return { hosts, els };
}

test('staging: script000 bytes are the pack entry, whole (H-boot-1)', async () => {
  const staged = path.join(ASSETS5, 'blobs/script000.png/container.bin');
  assert.equal(fs.statSync(staged).size, 702642);
  const { data } = await extractEntry(DEFAULT_PACK, 'script000.png');
  assert.equal(sha256File(staged), createHash('sha256').update(data).digest('hex'));
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  assert.equal(view.getUint32(0, true), 0);
  assert.equal(view.getUint32(8, true), 702642);
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS5, 'manifest.json'), 'utf8'));
  const entry = manifest.files['blobs/script000.png/container.bin'];
  assert.equal(entry.bytes, 702642);
  assert.equal(entry.sha256, sha256File(staged));
  assert.ok(manifest.raw.some((r) => r.kind === 'script-bytes' && r.bytes === 702642));
});

test('staging: TTF fonts verify structurally (sfnt + OS/2 + cmap)', () => {
  assert.deepEqual(ROP5_TITLE_FONTS.map((f) => f.file), ['fonts/NanumGothic.ttf', 'fonts/yba.ttf']);
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS5, 'manifest.json'), 'utf8'));
  for (const font of ROP5_TITLE_FONTS) {
    const full = path.join(ASSETS5, font.file);
    const bytes = fs.readFileSync(full);
    assert.equal(bytes.readUInt32BE(0), 0x00010000);
    const numTables = bytes.readUInt16BE(4);
    assert.ok(numTables >= 1 && numTables <= 64);
    const tags = new Set();
    for (let i = 0; i < numTables; i += 1) {
      const at = 12 + i * 16;
      tags.add(bytes.subarray(at, at + 4).toString('ascii'));
      assert.ok(bytes.readUInt32BE(at + 8) + bytes.readUInt32BE(at + 12) <= bytes.length);
    }
    assert.ok(tags.has('OS/2') && tags.has('cmap'));
    assert.equal(manifest.files[font.file].sha256, sha256File(full));
    assert.ok(manifest.raw.some((r) => r.kind === 'font-ttf' && r.rel === font.file));
  }
  assert.equal(fs.statSync(path.join(ASSETS5, 'fonts/NanumGothic.ttf')).size, 4288380);
  assert.equal(fs.statSync(path.join(ASSETS5, 'fonts/yba.ttf')).size, 5703396);
});

test('staging: every mp3 staged byte-identical (BGM + UI clicks pinned)', async () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS5, 'manifest.json'), 'utf8'));
  assert.equal(manifest.counts.rawAudioFiles, 4177);
  assert.equal(manifest.raw.find((r) => r.kind === 'audio-files').count, 4177);
  for (const [id, name, bytes] of [[1, 'hc04d16.mp3', 2150818], [98, 'qb83d4910.mp3', 30511], [99, 'qb73e4811.mp3', 50574]]) {
    const staged = path.join(ASSETS5, 'audio', name);
    assert.equal(fs.statSync(staged).size, bytes, `sound ${id} ${name}`);
    const { data } = await extractEntry(DEFAULT_PACK, name);
    assert.equal(sha256File(staged), createHash('sha256').update(data).digest('hex'));
    assert.equal(manifest.files[`audio/${name}`].bytes, bytes);
  }
  const stagedNames = new Set(fs.readdirSync(path.join(ASSETS5, 'audio')));
  assert.equal(stagedNames.size, 4177);
});

test('staging: round-1 ftt verdicts preserved (refused 3, opaque 1)', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS5, 'manifest.json'), 'utf8'));
  assert.equal(manifest.counts.refused, 3);
  assert.equal(manifest.counts.opaqueContainers, 1);
  assert.equal(manifest.counts.stagedImages, 8227);
  // script000 keeps its ftt-container verdict (magic-0, not ftt) AND its
  // servable bytes: `refused` names the ftt verdict, `raw` the bytes.
  assert.ok(manifest.refused.some((r) => r.name === 'script000.png'));
  assert.ok(manifest.files['blobs/script000.png/container.bin']);
});

test('hosts: mount stats + StartUp visibility (102 shown, voice hidden)', async () => {
  const { hosts } = await titleHosts();
  assert.deepEqual(hosts.stats, {
    formId: 44, registered: 104, spriteCtrls: 70, spriteSets: 7, imageKeys: 48,
    imagePaths: { 'hot-json': 48, container: 0 },
  });
  assert.equal(ROP5_INTRO_FORM_INDEX, 43);
  assert.deepEqual([...ROP5_INTRO_MILESTONE_HIDDEN_REGS], [102, 103]);
  const entered = hosts.formHost.enterForm(44);
  assert.equal(entered.registered, 104);
  assert.equal(entered.shown, 102);
  assert.deepEqual([...entered.hidden], [102, 103]);
  assert.deepEqual(entered.origin, { x: 0, y: 0 });
  assert.throws(() => hosts.formHost.enterForm(43), /rop5-form-unavailable/);
});

test('hosts: enterForm gates input and draw lists by name', async () => {
  const { hosts } = await titleHosts();
  assert.throws(
    () => hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 1, y: 1 }),
    /enterForm\(44\) required before handleInput/,
  );
  assert.throws(() => hosts.formHost.drawList(), /enterForm\(44\) required before drawList/);
});

test('paint plan: 67 sprites / 109 parts / 52 noted panels, no missing art', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  const list = hosts.formHost.drawList();
  assert.equal(list.formId, 44);
  assert.equal(list.closed, false);
  assert.deepEqual(list.stats, {
    sprites: 67, spriteParts: 109, panels: 52, skippedHidden: 3, missingImages: 0, imageKeys: 48,
  });
  const first = list.calls.find((c) => c.kind === 'sprite');
  assert.ok(first.set >= 0 && first.index >= 0 && first.cut === 0);
  assert.ok(first.parts.length > 0);
  for (const part of first.parts) {
    assert.match(part.image, /^\d+\/\d+$/);
    assert.ok(Number.isInteger(part.x) && Number.isInteger(part.y));
  }
  const panels = list.calls.filter((c) => c.kind === 'panel');
  assert.equal(panels.length, 52);
  assert.ok(panels.every((p) => p.note === 'panel-game-draw-unproven'));
});

test('paint: mock ctx draws every part; closed form paints nothing', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  const calls = [];
  const mock = {
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {},
    drawImage: (...args) => { calls.push(args); },
  };
  const done = hosts.painters.paint(mock, hosts.formHost.drawList(), { width: 960, height: 640 });
  assert.equal(done.painted, 109);
  assert.deepEqual(done.skipped, { panels: 52, missing: 0 });
  assert.equal(calls.length, 109);
  const { hosts: bare } = await titleHosts({ createDrawable: null });
  bare.formHost.enterForm(44);
  assert.throws(() => bare.painters.paint(mock, bare.formHost.drawList(), {}), /without createDrawable/);
  assert.throws(() => hosts.painters.paint(null, hosts.formHost.drawList(), {}), /ctx2d with drawImage/);
  hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 5, y: 5 });
  hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 5, y: 5 });
  assert.equal(hosts.formHost.drawList().closing.arg, 0);
  hosts.formHost.process();
  const closed = hosts.formHost.drawList();
  assert.equal(closed.closed, true);
  assert.equal(closed.dead, true);
  assert.deepEqual(hosts.painters.paint(mock, closed, {}), { painted: 0, closed: true });
});

test('BGM: sheet id 1 defers to the first gesture, then plays hc04d16.mp3', async () => {
  assert.equal(ROP5_TITLE_BGM_ID, 1);
  const { hosts, els } = await titleHosts();
  const started = hosts.audio.playBgmBySheetId(1);
  assert.deepEqual(started, { id: 1, file: 'hc04d16.mp3', state: 'deferred' });
  assert.equal(els.length, 1);
  assert.equal(els[0].src, 'assets5/audio/hc04d16.mp3');
  assert.equal(els[0].loop, true);
  assert.equal(els[0].volume, 0.4);
  const after = hosts.audio.firstGesture();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(hosts.audio.bgmState().state, 'playing');
  assert.equal(after.file, 'hc04d16.mp3');
  assert.throws(() => hosts.audio.playBgmBySheetId(4177), /outside SOUND rows/);
});

test('UI sound: SET_31 index 99 resolves SOUND 37 on the native FX channel', async () => {
  const { hosts, els } = await titleHosts();
  const played = hosts.audio.playUiSound(99);
  assert.deepEqual(played, { id: 99, file: 'pb9425a07.mp3' });
  assert.equal(els.length, 1);
  assert.equal(els[0].src, 'assets5/audio/pb9425a07.mp3');
  assert.equal(els[0].loop, false);
  assert.equal(els[0].volume, 0.6);
  assert.equal(hosts.audio.sfxLast().file, 'pb9425a07.mp3');
  assert.throws(() => hosts.audio.playUiSound(-1), /outside SET_31 rows/);
});

test('touch: RBB2 tap fires type 3, sound 98, fresh CostCash branch', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  const press = hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 200, y: 140 });
  assert.equal(press.status, 'fire');
  assert.equal(press.handlerId, 'OnKeypress/RightBottomBtn2');
  assert.equal(press.event.touchType, 1);
  assert.equal(press.result.sound, null);
  const release = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 200, y: 140 });
  assert.equal(release.status, 'fire');
  assert.equal(release.event.touchType, 3);
  assert.equal(release.result.sound, 98);
  assert.equal(release.result.branch.kind, 'popup');
  assert.equal(release.result.branch.popup, 'CostCash');
  assert.equal(release.result.branch.textSlot, 0x1d8);
  assert.equal(release.result.branch.text, 'UNKNOWN_POPUP_TEXT');
  assert.equal(release.result.branch.callback, 'UNKNOWN_POPUP_CB');
});

test('touch: RBB1 fresh tap takes its CostCash branch; close arm closes', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 200, y: 30 });
  const release = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 200, y: 30 });
  assert.equal(release.handlerId, 'OnKeypress/RightBottomBtn1');
  assert.equal(release.event.touchType, 3);
  assert.equal(release.result.branch.popup, 'CostCash');
  assert.equal(release.result.branch.textSlot, 0x1d8);
  const { hosts: closing } = await titleHosts({ menuState: { b22d: 1 } });
  closing.formHost.enterForm(44);
  closing.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 200, y: 30 });
  const shut = closing.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 200, y: 30 });
  assert.equal(shut.result.closed, true);
  assert.equal(shut.result.branch.closeArg, 2);
  assert.equal(closing.formHost.drawList().closing.arg, 2);
});

test('touch: Cancel tap closes the form with sound 99 (voice stays hidden)', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 5, y: 5 });
  const release = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 5, y: 5 });
  assert.equal(release.handlerId, 'OnKeypress/CancelBtn');
  assert.equal(release.event.touchType, 3);
  assert.equal(release.result.closed, true);
  assert.equal(release.result.sound, 99);
  assert.equal(hosts.formHost.drawList().closing.arg, 0);
  assert.equal(hosts.formHost.handleInput({ seq: 3, kind: 'touch', phase: 'press', x: 5, y: 5 }).status, 'closing');
  // The voice rects never fire: (5,190) sits inside the hidden VoiceBuyBtn.
  const { hosts: fresh } = await titleHosts();
  fresh.formHost.enterForm(44);
  const press = fresh.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 5, y: 190 });
  const up = fresh.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 5, y: 190 });
  for (const verdict of [press, up]) {
    assert.ok(verdict.handlerId !== 'OnKeypress/VoiceBuyBtn'
      && verdict.handlerId !== 'OnKeypress/VoiceDownloadBtn');
  }
});

test('touch: keys never reach the form (named ignore, never a throw)', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  const verdict = hosts.formHost.handleInput({ seq: 9, kind: 'key', code: 65 });
  assert.equal(verdict.status, 'ignored');
  assert.equal(verdict.reason, 'rop5-key-path-unknown');
});

test('NewGame: explicit state reaches the network leg and the VM refusal', async () => {
  assert.deepEqual(ROP5_VM_SEAM, { name: 'vm', owner: 'P5-J', factory: 'createRoP5Vm', methods: ['fireScript'] });
  const { hosts } = await titleHosts({ menuState: { b234: 1 } });
  hosts.formHost.enterForm(44);
  hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 200, y: 140 });
  const release = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 200, y: 140 });
  const branch = release.result.branch;
  assert.equal(branch.kind, 'network');
  assert.equal(branch.req, 0x1e);
  assert.equal(branch.callback, 'UNKNOWN_0x1E_CB');
  assert.equal(branch.next.kind, 'vm');
  assert.equal(branch.next.status, 'refused');
  assert.match(branch.next.refusal, /rop5-vm-unavailable/);
  // A vm half without the seam method refuses identically.
  const { hosts: half } = await titleHosts({ menuState: { b234: 1 }, vm: {} });
  half.formHost.enterForm(44);
  half.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 200, y: 140 });
  const halfFire = half.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 200, y: 140 });
  assert.equal(halfFire.result.branch.next.status, 'refused');
  // A conforming vm half resolves the leg to the PROVEN boot entry block
  // (P5-M: J-vm §2/§6 + boot.json close `UNKNOWN_NEWGAME_SCRIPT`), and the
  // title arm still never calls `fireScript` itself — the play loop answers
  // req 0x1e offline and fires (M-play §2).
  let fired = 0;
  const { hosts: whole } = await titleHosts({
    menuState: { b234: 1 },
    vm: { fireScript: () => { fired += 1; } },
  });
  whole.formHost.enterForm(44);
  whole.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 200, y: 140 });
  const deferred = whole.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 200, y: 140 });
  assert.equal(deferred.result.branch.next.status, 'entry');
  assert.equal(deferred.result.branch.next.block, ROP5_PLAY_ENTRY_BLOCK);
  assert.equal(deferred.result.branch.next.firedVia, 0x10a295);
  assert.equal(fired, 0);
});

test('NewGame: film/token states take their popup arms', async () => {
  const { hosts: film } = await titleHosts({ menuState: { b234: 1, b25b: 1 } });
  film.formHost.enterForm(44);
  film.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 200, y: 140 });
  const costFilm = film.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 200, y: 140 });
  assert.equal(costFilm.result.branch.popup, 'CostFilm');
  assert.equal(costFilm.result.branch.textSlot, 0x438);
  const { hosts: token } = await titleHosts({ menuState: { b234: 1, b25b: 2, b259: 2 } });
  token.formHost.enterForm(44);
  token.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 200, y: 30 });
  const costToken = token.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 200, y: 30 });
  assert.equal(costToken.result.branch.popup, 'CostToken');
  assert.equal(costToken.result.branch.textSlot, 0x434);
});

test('menu bytes validate by their reading width (u8/s8/s16)', async () => {
  const base = { fetchJson, fetchBytes, manifest: await manifestOnce(), tables: loadTables(), surface: { width: 960, height: 640 } };
  await assert.rejects(createRoP5TitleHosts({ ...base, menuState: { nope: 1 } }), /menu byte 'nope' unknown/);
  await assert.rejects(createRoP5TitleHosts({ ...base, menuState: { b22e: 256 } }), /b22e=256 outside u8/);
  await assert.rejects(createRoP5TitleHosts({ ...base, menuState: { b259: 128 } }), /b259=128 outside s8/);
  await assert.rejects(createRoP5TitleHosts({ ...base, menuState: { h236: 40000 } }), /h236=40000 outside s16/);
});

test('missing staged asset refuses by name (never a masked 404)', async () => {
  // [p5-Y] The image leg now runs through the P5-V asset loader: the loader
  // names its transport failure `rop5-asset-missing` and carries the exact
  // staged rel (plus the fetch cause) — the gameui/sprite blob legs still
  // refuse `rop5-title-asset-missing` through rop5TitleBytes.
  const manifest = await manifestOnce();
  const missing = async (rel) => { throw new Error(`자료를 불러오지 못했습니다: ${rel}`); };
  await assert.rejects(
    createRoP5TitleHosts({
      fetchJson: missing, fetchBytes, manifest, tables: loadTables(), surface: { width: 960, height: 640 },
    }),
    /rop5-asset-missing: cannot fetch images\/set\d+_img\d+\.json/,
  );
  const missingBytes = async (rel) => {
    if (rel.startsWith('blobs/')) throw new Error(`자료를 불러오지 못했습니다: ${rel}`);
    return fetchBytes(rel);
  };
  await assert.rejects(
    createRoP5TitleHosts({
      fetchJson, fetchBytes: missingBytes, manifest, tables: loadTables(), surface: { width: 960, height: 640 },
    }),
    /rop5-title-asset-missing \(blobs\/gameui\.png\/0\.bin/,
  );
});

test('boot path: staged script000 + live hosts drive a full frame', async () => {
  const hosts = {};
  const boot = await createRoP5Boot({ fetchJson, fetchBytes, surface: { width: 960, height: 640 }, hosts });
  assert.equal(boot.script.blocks, 23754);
  Object.assign(hosts, await createRoP5TitleHosts({
    fetchJson, fetchBytes, tables: boot.tables, surface: boot.surface,
    createDrawable: stubDrawable, createAudioElement: stubAudio([]),
  }));
  assert.equal(boot.enterIntro().formId, 44);
  assert.equal(boot.startTitleBgm(1).file, 'hc04d16.mp3');
  boot.touchPress(200, 140);
  boot.touchRelease(200, 140);
  const frame = boot.tick();
  assert.equal(frame.dispatched, 2);
  assert.equal(frame.verdicts[1].handlerId, 'OnKeypress/RightBottomBtn2');
  assert.equal(frame.verdicts[1].event.touchType, 3);
  const painted = boot.paintFrame();
  assert.equal(painted.painted, false);
  assert.equal(painted.calls.stats.spriteParts, 109);
});

test('loader move (P5-Y): the title art arrives through createRop5AssetLoader', async () => {
  const boot = fs.readFileSync(path.join(ROOT, 'src/game/rop5/boot.js'), 'utf8');
  assert.ok(boot.includes("import { createRop5AssetLoader } from '../../render/rop5/assets.js'"),
    'boot.js imports the P5-V loader (V-assets §6 handoff)');
  assert.ok(boot.includes('assets.loadImage(set, img)'), 'the title image loop runs on loadImage');
  assert.ok(!/images\.set\(key, rop5CheckedImage/.test(boot), 'the old rop5CheckedImage title loop is gone');

  // Every hot-set title image still matches the staged JSON byte-for-byte
  // through the loader (the app path threads boot.manifest; probe the same
  // contract the painters consume: {w,h,rgba}).
  const { hosts } = await titleHosts();
  assert.deepEqual({ ...hosts.stats.imagePaths }, { 'hot-json': 48, container: 0 },
    'the title reads exactly the 48 staged hot-set images (no container bytes)');
  const staged = await fetchJson('images/set0264_img00.json');
  const viaLoader = await hosts.assets.loadImage(staged.set, staged.index);
  assert.equal(viaLoader.w, staged.w);
  assert.equal(viaLoader.h, staged.h);
  assert.equal(viaLoader.path, 'hot-json');
  const b64 = Buffer.from(viaLoader.rgba).toString('base64');
  assert.equal(b64, staged.rgba, 'loader bytes == staged JSON bytes (set 264 img 0)');
});

test('wiring: app arm, server map, and frame CSS carry the pack-5 legs', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  assert.ok(app.includes('[p5-I]'));
  assert.ok(app.includes('startTitleBgm(ROP5_TITLE_BGM_ID)'));
  assert.ok(app.includes('canvas.dataset.rop5NewGame'));
  assert.ok(app.includes('canvas.dataset.rop5Fire'));
  const server = fs.readFileSync(path.join(ROOT, 'scripts/dev-server.mjs'), 'utf8');
  assert.ok(server.includes("startsWith('/assets5/')"));
  assert.ok(server.includes("'.mp3': 'audio/mpeg'"));
  assert.ok(server.includes("'.ttf': 'font/ttf'"));
  const css = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');
  assert.ok(css.includes('html[data-pack="5"] .frame-wrap'));
  assert.ok(css.includes('aspect-ratio: 960 / 640'));
  for (const font of ROP5_TITLE_FONTS) {
    assert.ok(css.includes(`font-family: "${font.family}"`));
    // stylesheet-relative on purpose: a root-absolute `/assets5/...` 404s when the one build is hosted under a
    // sub-path such as /roomofprey/ (README, 배포); tools/asset-completeness-rop5.mjs `sources.app-and-css` guards it too
    assert.ok(css.includes(`url("assets5/${font.file}")`));
    assert.ok(!css.includes(`url("/assets5/${font.file}")`));
  }
});

// ==========================================================================
// [p5-A01 C80] pointercancel: a cancelled contact releases like the APK
// (onTouchEvent ACTION_CANCEL dex 0x40b8c rel 008d-0093 -> cancelActive-
// Touches dex 0x40e70: type-2 release per tracked id at its LAST tracked
// Point; untracked cancels are silent). Without it the title capture
// latches and the next tap desyncs (input.js press @0x199c30 drops while
// captured; guest HandleTouchRelease @0x100f5a posts unconditionally, so
// the missing release is purely the host's unwired terminal event).
// ==========================================================================

test('wiring [p5-A01 C80]: pointercancel releases the tracked point, untracked stays silent', () => {
  const app = fs.readFileSync(path.join(ROOT, 'src/app.js'), 'utf8');
  const body = app.slice(app.indexOf('async function startRoP5()'), app.indexOf('// Series-entry gate'));
  assert.ok(body.includes("addEventListener('pointercancel'"), 'the canvas hears pointercancel');
  assert.ok(body.includes("addEventListener('lostpointercapture'"), 'the canvas hears lostpointercapture');
  assert.ok(body.includes('setPointerCapture'), 'the press captures so up/cancel route to the canvas');
  const at = body.indexOf('const onRoP5CanvasCancel = ');
  assert.ok(at >= 0, 'the cancel arm exists');
  const src = body.slice(at, body.indexOf('\n    };', at));
  assert.ok(src.includes('boot.touchRelease'), 'cancel feeds a release (never drops the terminal event)');
  assert.ok(src.includes('rop5PressPoint'), 'the release aims at the tracked point');
  assert.ok(!src.includes('rop5CanvasPx(event)'), 'never at the cancel event position (cancelActiveTouches)');
  assert.ok(src.includes('if (!rop5PressPoint) return;'), 'an untracked cancel is silent');
  assert.ok(!src.includes('rop5FrameOnce'), 'cancel steps no frame (enqueue only, like every arm)');
});

test('touch [p5-A01 C80]: the cancel release at the last point heals the latched capture', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  // Press RBB2, then LOSE the release (the pre-fix host had no terminal arm).
  const press = hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 200, y: 140 });
  assert.equal(press.status, 'fire');
  assert.equal(press.handlerId, 'OnKeypress/RightBottomBtn2');
  // The next press elsewhere is dropped: capture still latched (@0x199c30).
  const dropped = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'press', x: 5, y: 5 });
  assert.equal(dropped.status, 'dropped');
  assert.equal(dropped.reason, 'captured');
  // The fix: the host feeds the terminal release at the LAST tracked point
  // (cancelActiveTouches dex 0x40e70). Capture clears; the stale verdict
  // misroutes to the stale control (benign type-3 visual), and the
  // following tap fires normally.
  const stale = hosts.formHost.handleInput({ seq: 3, kind: 'touch', phase: 'release', x: 200, y: 140 });
  assert.equal(stale.status, 'fire');
  assert.equal(stale.handlerId, 'OnKeypress/RightBottomBtn2');
  assert.equal(stale.event.touchType, 3);
  const press2 = hosts.formHost.handleInput({ seq: 4, kind: 'touch', phase: 'press', x: 5, y: 5 });
  assert.equal(press2.status, 'fire');
  assert.equal(press2.handlerId, 'OnKeypress/CancelBtn');
  const up2 = hosts.formHost.handleInput({ seq: 5, kind: 'touch', phase: 'release', x: 5, y: 5 });
  assert.equal(up2.event.touchType, 3);
  assert.equal(up2.result.closed, true);
});

test('[p5-S11] P5-C53 (TS-02) StartUp derives b22c from SET_32 row kind and b22d from Dg existence (0 for sub chapters)', async () => {
  const { hosts } = await titleHosts({ menuState: { b234: 1 } });
  hosts.formHost.enterForm(44);
  const s0 = hosts.formHost.startUp({ chapter: 0, existDg: true });
  assert.deepEqual(s0, { chapter: 0, row: 1, kind: 1, chapterArg: 126, b22c: 1, b22d: 1 });
  assert.equal(hosts.formHost.menuOf().b22d, 1);

  hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 200, y: 30 });
  const rbb1 = hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 200, y: 30 });
  assert.equal(rbb1.result.closed, true);
  assert.equal(rbb1.result.branch.closeArg, 2);

  hosts.formHost.enterForm(44);
  assert.deepEqual(
    hosts.formHost.startUp({ chapter: 16, existDg: true }),
    { chapter: 16, row: 20, kind: 2, chapterArg: 156, b22c: 2, b22d: 0 },
  );
  assert.deepEqual(
    hosts.formHost.startUp({ chapter: 20, existDg: true }),
    { chapter: 20, row: 25, kind: 3, chapterArg: 163, b22c: 3, b22d: 1 },
  );
  assert.throws(() => hosts.formHost.startUp({ chapter: 99, existDg: true }), /no SET_32 row with index 99/);

  hosts.formHost.startUp({ chapter: 0, existDg: false });
  hosts.formHost.handleInput({ seq: 3, kind: 'touch', phase: 'press', x: 200, y: 30 });
  const freshTap = hosts.formHost.handleInput({ seq: 4, kind: 'touch', phase: 'release', x: 200, y: 30 });
  assert.equal(freshTap.result.branch.kind, 'network');
  assert.equal(freshTap.result.branch.req, 0x1e);
});

test('[p5-S11] P5-C53 (TS-04) __CloseForm keeps form 44 mounted in closing state with visibility/runtime records, then process() runs OnSpriteEnd_CloseProc', async () => {
  const { hosts } = await titleHosts();
  hosts.formHost.enterForm(44);
  hosts.formHost.startUp({ chapter: 0, existDg: false });
  hosts.formHost.handleInput({ seq: 1, kind: 'touch', phase: 'press', x: 5, y: 5 });
  hosts.formHost.handleInput({ seq: 2, kind: 'touch', phase: 'release', x: 5, y: 5 });

  const cs = hosts.formHost.closeStateOf();
  assert.equal(cs.phase, 'closing');
  assert.equal(cs.arg, 0);
  const expectedHidden = [
    1, 2, 6, 7, 9, 10, 11, 12, 13, 14, 15, 17, 18, 19, 22, 23,
    26, 27, 29, 30, 31, 32, 33, 34, 35, 36, 38, 61, 62, 64, 65, 66,
    67, 69, 70, 72, 73, 74, 75, 76, 79, 81, 92, 93, 96, 98, 99, 102,
  ];
  assert.equal(expectedHidden.length, 48);
  assert.deepEqual(cs.hidden, expectedHidden);
  assert.deepEqual(cs.shown, [3, 8, 16, 20, 24, 28, 37, 63, 71, 95]);
  assert.deepEqual(cs.records, [
    { op: 'rbb', sprite: 'rt:0x248', idx: 0xed, mode: 2, at: 0x159166 },
    { op: 'runtime-group', group: 7, show: 'rt:0x278', at: 0x159172 },
    { op: 'runtime-group', group: 8, show: 'rt:0x288', at: 0x15917e },
    { op: 'runtime-group', group: 9, show: 'rt:0x2a0', at: 0x15918a },
    { op: 'runtime-hide', el: 'rt:0x290', at: 0x15919a },
    { op: 'runtime-hide', el: 'rt:0x2a4', at: 0x1591a8 },
    { op: 'runtime-action', els: [['rt:0x238', 2], ['rt:0x240', 3], ['rt:0x23c', 2], ['rt:0x244', 2]], at: 0x159276 },
    { op: 'film-count-hide', at: 0x159304 },
    { op: 'runtime-hide', el: 'rt:0x2d0', at: 0x159312 },
    { op: 'bg-alpha', a: 1, b: 12, at: 0x159320 },
  ]);

  const dl = hosts.formHost.drawList();
  assert.equal(dl.closed, false);
  assert.equal(dl.closing.arg, 0);
  assert.equal(dl.stats.sprites, 30);
  assert.equal(dl.stats.panels, 38);
  assert.equal(dl.stats.skippedHidden, 46);
  assert.equal(dl.stats.missingImages, 0);
  assert.equal(hosts.formHost.handleInput({ seq: 3, kind: 'touch', phase: 'press', x: 5, y: 5 }).status, 'closing');

  const proc = hosts.formHost.process();
  assert.deepEqual(proc.closeProc, {
    arg: 0,
    chapter: 0,
    chapterArg: 126,
    via: ROP5_INTRO_CLOSEPROC_VIA[0],
  });
  assert.equal(hosts.formHost.drawList().dead, true);
  assert.equal(hosts.formHost.handleInput({ seq: 4, kind: 'touch', phase: 'press', x: 5, y: 5 }).status, 'dead');
  const mock = { save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, drawImage() {} };
  assert.deepEqual(hosts.painters.paint(mock, hosts.formHost.drawList(), {}), { painted: 0, closed: true });
  assert.equal(hosts.formHost.process(), null);

  hosts.formHost.enterForm(44);
  assert.equal(hosts.formHost.closeStateOf().phase, 'open');
  assert.deepEqual(hosts.formHost.closeStateOf().hidden, []);
});

test('[p5-S11] P5-C53 pure rop5IntroCloseVisibility across b22c and b22d variants', () => {
  const baseShown = (reg) => reg !== 102 && reg !== 103;
  const sub = rop5IntroCloseVisibility({ b22c: 2, b22d: 1, b22e: 0 }, baseShown);
  assert.deepEqual(sub.shown, [3, 12, 16, 20, 24, 31, 37, 63, 71, 95]);
  assert.ok(sub.hidden.includes(8) && !sub.hidden.includes(12));
  assert.ok(sub.hidden.includes(28) && !sub.hidden.includes(31));
  assert.deepEqual(sub.records.slice(0, 2), [
    { op: 'rbb', sprite: 'rt:0x248', idx: 0xef, mode: 2, at: 0x15914e },
    { op: 'rbb', sprite: 'rt:0x24c', idx: 0xed, mode: 2, at: 0x159166 },
  ]);

  const kind0 = rop5IntroCloseVisibility({ b22c: 0, b22d: 0, b22e: 0 }, baseShown);
  assert.deepEqual(kind0.shown, [3, 12, 16, 20, 24, 37, 63, 71, 95]);
  for (let r = 26; r <= 34; r += 1) {
    assert.ok(!kind0.hidden.includes(r), `reg ${r} not hidden when b22c === 0`);
  }
});

test('[p5-S11] boot hooks route the CloseProc', async () => {
  const hosts = {};
  const boot = await createRoP5Boot({
    fetchJson,
    fetchBytes,
    surface: { width: 960, height: 640 },
    hosts,
  });
  const { hosts: th } = await titleHosts({ menuState: { b234: 1 } });
  Object.assign(hosts, th);

  // Without hooks: enterIntro + RBB1 tap + tick() has no routed result, but wait:
  // with no hooks, b22d is 0 so RBB1 takes the network arm and doesn't close; Cancel closes and process() produces closeProc with routed: null.
  // Let's test the bound hooks as specified in §4.4:
  const seen = [];
  boot.bindIntroHost({
    startUp: () => ({ chapter: 0, existDg: true }),
    closeProc: (r) => (seen.push(r), { ok: true }),
  });
  boot.enterIntro();
  assert.equal(hosts.formHost.menuOf().b22d, 1);

  boot.touchPress(200, 30);
  boot.touchRelease(200, 30);
  const f = boot.tick();
  assert.deepEqual(f.closeProc, {
    arg: 2,
    chapter: 0,
    chapterArg: 126,
    via: ROP5_INTRO_CLOSEPROC_VIA[2],
    routed: { ok: true },
  });
  assert.equal(seen.length, 1);

  // With hooks returning {ok:false}: after tick(), closeStateOf().phase === 'open' (re-entered).
  boot.bindIntroHost({
    startUp: () => ({ chapter: 0, existDg: true }),
    closeProc: () => ({ ok: false }),
  });
  boot.enterIntro();
  boot.touchPress(200, 30);
  boot.touchRelease(200, 30);
  const fRefused = boot.tick();
  assert.deepEqual(fRefused.closeProc.routed, { ok: false });
  assert.equal(hosts.formHost.closeStateOf().phase, 'open');

  // Idle tick without closing: frame.closeProc is undefined.
  assert.equal(boot.tick().closeProc, undefined);
});

test('[2차] __Proc_Replay @0x15a9c4: popup leg vs film leg + remain math', () => {
  const menu = { ...ROP5_INTRO_FRESH_MENU, b22d: 1, b22e: 1, h256: 7 };
  const pop = rop5ProcReplay(menu, {});
  assert.equal(pop.leg, 'popup'); // both bytes set @0x15a9d0/d6
  assert.equal(pop.textSlot, 0x424);
  assert.deepEqual(pop.args, { type: 0, style: 2, flag: 0 });
  const run = rop5ProcReplay({ ...menu, b22d: 0 }, { periodMs: 5000, startMs: 1000, nowMs: 3000, chA: 3, chB: 9 });
  assert.equal(run.leg, 'run');
  assert.equal(run.runVia, 0x183a10); // Run_ReplayChapter
  assert.equal(run.remainMs, 3000); // 5000-(3000-1000) @0x15aa94-bc
  assert.equal(run.chA, 3); assert.equal(run.chB, 9); assert.equal(run.level, 7);
  const stale = rop5ProcReplay({ ...menu, b22d: 0 }, { periodMs: 5000, startMs: 1000, nowMs: 9000 });
  assert.equal(stale.remainMs, 0); // elapsed >= period -> 0
  assert.equal(stale.chA, 'UNKNOWN_REPLAY_CHA'); // rows are host state, never invented
  const fresh = rop5ProcReplay({ ...ROP5_INTRO_FRESH_MENU }, {});
  assert.equal(fresh.leg, 'run'); assert.equal(fresh.remainMs, 0); // ctor zeroes +0x25c/+0x264
});

test('[2차] voice handlers @0x158d90/@0x158cdc: kit, gates, popups', () => {
  const menu = { ...ROP5_INTRO_FRESH_MENU, h236: 4 };
  assert.equal(rop5VoiceResult('buy', menu, 1).visual.reg, 72); // [+0x1a4]
  assert.equal(rop5VoiceResult('buy', menu, 2).visual.reg, 69); // [+0x198]
  const buy3 = rop5VoiceResult('buy', menu, 3);
  assert.equal(buy3.sound, 117); // PlayUISoundFx(0x75)
  assert.equal(buy3.branch.popup, 'CostCash');
  assert.equal(buy3.branch.textSlot, 0x1d0);
  assert.deepEqual(buy3.branch.args, { level: 4, style: 2, flag: 0 });
  assert.equal(buy3.showAllVoice, 'UNKNOWN_INTRO_99C_GATE'); // [xls+0x99c] runtime byte
  assert.equal(rop5VoiceResult('buy', { ...menu, b234: 1 }, 3).branch, null); // @0x158de4 early return
  assert.equal(rop5VoiceResult('download', menu, 1).visual.reg, 76); // [+0x1b4]
  const dl3 = rop5VoiceResult('download', menu, 3);
  assert.equal(dl3.visual.reg, 73); // [+0x1a8]
  assert.equal(dl3.branch.popup, 'OnlyText');
  assert.equal(dl3.branch.textSlot, 0x1d4);
  const gated = rop5VoiceResult('download', menu, 3, false);
  assert.equal(gated.acted, false); // GetSwitchBuyVoice==0 @0x158d06
  assert.equal(gated.gated, 'buy-voice');
  assert.equal(rop5VoiceResult('buy', menu, 0).acted, false); // tbb bhi
});

test('[2차] regs 102/103 authored-hidden in original gameui bytes (1_43.bin)', async () => {
  const { parseRoP5Form } = await import('../src/ui/rop5/forms.js');
  const bytes = await fetchBytes('blobs/gameui.png/1_43.bin');
  const form = parseRoP5Form(bytes, { formIndex: ROP5_INTRO_FORM_INDEX });
  for (const reg of [102, 103]) {
    assert.equal(form.regOrder[reg].idWord & 0x8000, 0x8000, `reg ${reg} authored bit15 hidden`);
    assert.equal(form.regOrder[reg].idWord, 0xc001);
  }
});


