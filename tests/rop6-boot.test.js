/** P6-M boot proofs: the pack-6 boot loads the STAGED census + tables + script
 *  over REAL shipped bytes (every count pinned), the boot ENTRY is proven NOT to
 *  be pack 5's (block 1 -> deleted scene 1001), the real title form (id 33)
 *  mounts its SpriteGroup art from the containers through the real loader and is
 *  PROVEN by pixel counts (not a screenshot), and a real tap answers the
 *  form-level AllOver handler (or refuses New Game by name). Every refusal names
 *  itself and never crashes its caller.
 *
 *  Design under test: src/game/rop6/boot.js (this round) over frozen
 *  game/rop6/{tables,script,vm,save,audio}.js and
 *  render/rop6/{assets,sprite,draw,text}.js + ui/rop6/{forms,input,hittest}.js.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  createRoP6Boot,
  rop6DecodeScript,
  rop6BootEntryProof,
  rop6SurfaceSize,
  rop6SpriteGroupSlots,
  createRoP6TitleHosts,
  ROP6_BOOT_FORMAT,
  ROP6_DATA_BASE,
  ROP6_TITLE_FORM_ID,
  ROP6_TITLE_SPRITE_SET,
  ROP6_STALE_ENTRY_TARGET,
  ROP6_SCRIPT_CHUNKS,
  ROP6_SCRIPT_BLOCKS,
  ROP6_SCRIPT_COMMANDS,
  ROP6_SOUND_ROWS,
  rop6FieldRecord,
  createRoP6PlayLoop,
  roP6FullViewFrame,
} from '../src/game/rop6/boot.js';
// [p6-AJ] the epi envelope read for the StartGame-lane proof
import { readRoP6Save } from '../src/game/rop6/save.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..');
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const manifest = JSON.parse(fs.readFileSync(path.join(ASSETS6, 'manifest.json'), 'utf8'));
const fetchJson = async (rel) => JSON.parse(fs.readFileSync(path.join(ASSETS6, rel), 'utf8'));
const fetchBytes = async (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel)));

/** Minimal source-over software raster (integer dest). drawImage(img,sx,sy,sw,sh,dx,dy,dw,dh). */
function makeRaster(W, H) {
  const buf = new Uint8ClampedArray(W * H * 4);
  let galpha = 1;
  const ctx = {
    canvas: { width: W, height: H },
    globalCompositeOperation: 'source-over',
    get globalAlpha() { return galpha; },
    set globalAlpha(v) { galpha = v; },
    font: '', fillStyle: '', strokeStyle: '', lineWidth: 1, textBaseline: 'top',
    save() {}, restore() {}, clearRect() {}, beginPath() {}, rect() {}, fill() {},
    fillText() {}, strokeText() {}, measureText(t) { return { width: String(t).length * 14 }; },
    drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh) {
      const s = img.rgba;
      if (dw === undefined) { dw = sw; dh = sh; dx = sx; dy = sy; sx = 0; sy = 0; sw = img.w; sh = img.h; }
      for (let y = 0; y < dh; y += 1) {
        for (let x = 0; x < dw; x += 1) {
          const gx = dx + x; const gy = dy + y;
          if (gx < 0 || gy < 0 || gx >= W || gy >= H) continue;
          const u = Math.floor(sx + (x / dw) * sw); const v = Math.floor(sy + (y / dh) * sh);
          if (u < 0 || v < 0 || u >= img.w || v >= img.h) continue;
          const si = (v * img.w + u) * 4; const di = (gy * W + gx) * 4;
          const sa = (s[si + 3] / 255) * galpha; if (sa <= 0) continue; const inv = 1 - sa;
          buf[di] = s[si] * sa + buf[di] * inv;
          buf[di + 1] = s[si + 1] * sa + buf[di + 1] * inv;
          buf[di + 2] = s[si + 2] * sa + buf[di + 2] * inv;
          buf[di + 3] = s[si + 3] * sa + buf[di + 3] * inv;
        }
      }
    },
  };
  return { ctx, nz() { let n = 0; for (let i = 3; i < buf.length; i += 4) if (buf[i] > 0) n += 1; return n; } };
}

// ---------------------------------------------------------------------------
// 1. the boot loads everything and every count is pinned
// ---------------------------------------------------------------------------

test('boot: format, data base and census/tables/script pins', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  assert.equal(b.format, ROP6_BOOT_FORMAT);
  assert.equal(ROP6_DATA_BASE, 'assets6/');
  const st = b.status();
  assert.equal(st.census.fttContainers, 199);
  assert.equal(st.census.imageSets, 1940);
  assert.equal(st.census.mp3, 12982);
  assert.equal(st.tables.sets, 34);
  assert.equal(st.tables.soundRows, ROP6_SOUND_ROWS);
  assert.equal(st.script.chunks, ROP6_SCRIPT_CHUNKS);
  assert.equal(st.script.blocks, ROP6_SCRIPT_BLOCKS);
  assert.equal(st.script.commands, ROP6_SCRIPT_COMMANDS);
  assert.ok(b.chunks instanceof Map && b.chunks.get(1));
  assert.ok(b.gameSwitch && b.gameSwitch.events.length === 0x4e3);
  assert.ok(b.assets);
});

test('boot: rejects a wrong manifest kind and a non-positive surface by name', async () => {
  await assert.rejects(
    createRoP6Boot({ fetchJson: async () => ({ kind: 'nope' }), fetchBytes, surface: { width: 100, height: 100 } }),
    /manifest kind/,
  );
  assert.throws(() => rop6SurfaceSize({ surface: { width: 0, height: 100 } }), /rop6-surface-size-unknown/);
  assert.deepEqual(rop6SurfaceSize({ surface: { width: 1280, height: 768 } }), { width: 1280, height: 768, via: 'explicit' });
});

// ---------------------------------------------------------------------------
// 2. THE BOOT ENTRY IS NOT PACK 5'S (derived, not assumed)
// ---------------------------------------------------------------------------

test('entry: block 1 calls scene 1001, which does NOT ship (unique 1000..1046 gap)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const e = rop6BootEntryProof(b.chunks);
  assert.equal(e.bootBlock, 1);
  assert.equal(e.target, ROP6_STALE_ENTRY_TARGET); // 1001
  assert.equal(e.targetShips, false);
  assert.equal(e.bootReachesScene, false);
  assert.match(e.note, /DOES NOT SHIP/);
  // The gap is the ONLY missing id of 1000..1046: 1000 and 1002 both ship.
  assert.notEqual(e.target, 1000);
  assert.notEqual(e.target, 1002);
});

test('decode: a script with a wrong framing fails closed (not a silent short read)', async () => {
  assert.throws(
    () => rop6DecodeScript(new Uint8Array(16), { decompress: () => new Uint8Array(0) }),
    /bad-count|bad-magic|bad-version|bad-total/,
  );
});

// ---------------------------------------------------------------------------
// 3. the SpriteGroup tail decodes to the proven title set (empirical, validated)
// ---------------------------------------------------------------------------

test('tail: rop6SpriteGroupSlots reads four u16 (set,data) pairs with a -1 pad', async () => {
  // a hand-built tail matching the shipped title pattern: 394/7, 394/6, 394/8, -1
  const raw = Uint8Array.from([0x8a, 0x01, 0x07, 0x00, 0x8a, 0x01, 0x06, 0x00, 0x8a, 0x01, 0x08, 0x00, 0xff, 0xff, 0xff, 0xff]);
  const slots = rop6SpriteGroupSlots({ tail: { raw } });
  assert.equal(slots.length, 3);
  assert.deepEqual(slots, [{ set: 394, data: 7 }, { set: 394, data: 6 }, { set: 394, data: 8 }]);
  assert.ok(slots.every((s) => s.set === ROP6_TITLE_SPRITE_SET));
});

// ---------------------------------------------------------------------------
// 4. the title form mounts its art; PIXELS land (not a screenshot, not a count)
// ---------------------------------------------------------------------------

test('title: form 33 mounts, paints real container art with >0 non-transparent pixels', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const R = makeRaster(1280, 768);
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    createDrawable: async ({ key, w, h, rgba }) => ({ key, w, h, rgba }),
  });
  assert.equal(hosts.form.formId, ROP6_TITLE_FORM_ID);
  assert.equal(hosts.stats.groups, 9, 'the title has nine SpriteGroup art controls');
  assert.equal(hosts.stats.groupsPaintable, 9, 'all nine reference the proven set 394');
  assert.equal(hosts.stats.refusedGroups, 0);
  assert.ok(hosts.stats.imageKeys > 0, 'real image sets decoded through the container loader');
  hosts.formHost.enterForm();
  const list = hosts.formHost.drawList();
  assert.equal(list.calls.length, 9);
  const pr = hosts.painters.paint(R.ctx, list);
  assert.equal(pr.painted, 14, '14 sprite parts blitted');
  assert.ok(pr.pixels > 1_000_000, `source pixels painted (${pr.pixels})`);
  const dst = R.nz();
  assert.ok(dst > 500_000, `rasterised dst non-transparent px = ${dst} (a count is not proof — the raster proves it landed)`);
});

// [p6-VPF] F4: title art plans at the ANCHORED device rects (the host used
// to paint authored (0,0), leaving the touch prompt + credit off-panel).
test('title VPF: touch + credit + logo parts land inside their anchored panels', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    createDrawable: async ({ key, w, h, rgba }) => ({ key, w, h, rgba }),
  });
  hosts.formHost.enterForm();
  const list = hosts.formHost.drawList();
  const parts = list.calls.flatMap((c) => c.parts);
  assert.ok(parts.length > 0);
  const hits = (x, y, w, h) => parts.filter((p) => p.x + 20 > x && p.x < x + w && p.y + 20 > y && p.y < y + h);
  assert.ok(hits(525, 503, 223, 47).length > 0, 'touch notice paints at its anchored panel (cascade @496)');
  assert.ok(hits(494, 733, 292, 32).length > 0, 'bottom credit paints at its anchored panel (cascade @412)');
  assert.ok(hits(205, 147, 980, 373).length > 0, 'logo paints at its anchored panel (cascade @612)');
  assert.ok(!parts.some((p) => p.x === 0 && p.y === 0), 'nothing plans at authored (0,0)');
});

// [p6-VPF] VPF3: drawList(tick) steps the live title loops per NextCut
// (touch blink + logo shine); statics pin cut 0. Slot 1 throughout.
test('title VPF3: touch + logo step on the guest tick; statics pin cut 0', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    createDrawable: async ({ key, w, h, rgba }) => ({ key, w, h, rgba }),
  });
  hosts.formHost.enterForm();
  const l0 = hosts.formHost.drawList(0);
  assert.equal(l0.calls.length, 9);
  const live0 = l0.calls.filter((c) => c.live);
  assert.deepEqual(live0.map((c) => c.reg).sort((x, y) => x - y), [7, 9], 'touch + logo ride live');
  const touch0 = live0.find((c) => c.reg === 7);
  assert.equal(touch0.parts.length, 1);
  assert.equal(touch0.parts[0].fx.alpha, 100, 'blink cut 0 = full alpha (link 0)');
  const l15 = hosts.formHost.drawList(15);
  const touch15 = l15.calls.find((c) => c.reg === 7);
  assert.equal(touch15.parts[0].fx.alpha, 10, 'blink cut 15 = the trough (link 106 amount 10)');
  const logo0 = l0.calls.find((c) => c.reg === 9);
  assert.equal(logo0.parts.length, 2, 'logo cut 0 = base pair (f183)');
  const logo60 = hosts.formHost.drawList(60).calls.find((c) => c.reg === 9);
  assert.equal(logo60.parts.length, 3, 'logo cut 1 = shine joins (f184)');
  const credit0 = l0.calls.find((c) => c.reg === 6);
  const credit99 = hosts.formHost.drawList(99).calls.find((c) => c.reg === 6);
  assert.deepEqual(credit99.parts, credit0.parts, 'single-cut statics never move');
  const vig99 = hosts.formHost.drawList(99).calls.find((c) => c.reg === 3);
  assert.equal(vig99.live, false, 'the vignette stays pinned (fullscreen underlay)');
});

test('title: [p6-AO round 10 step b] H-CC5 — the audio object forwards the collection sound-mode verbs', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    createDrawable: async ({ key, w, h, rgba }) => ({ key, w, h, rgba }),
  });
  for (const v of ['enterSoundMode', 'previewSound', 'stopPreview', 'leaveSoundMode']) {
    assert.equal(typeof hosts.audio[v], 'function', `audio.${v} forwards (CC calls it via play.audio)`);
  }
  assert.equal(hosts.audio.previewSound(-1).op, 'preview-silent', 'the forward reaches the controller (id<0 guard @0x169ce6-ec)');
  hosts.audio.enterSoundMode();
  hosts.audio.stopPreview();
  hosts.audio.leaveSoundMode();
  assert.ok(hosts.audio.calls().length >= 3, 'enter/stop/leave record on the controller log');
});

// ---------------------------------------------------------------------------
// 5. a real tap answers the form-level AllOver handler; New Game refuses by name
// ---------------------------------------------------------------------------

test('title: release-inside fires m_pnlTouch_AllOver @0x17dd54; New Game refuses unnamed', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({ fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 } });
  assert.equal(hosts.stats.strictTouchable, 0, 'no shipped title control passes the isTouchable gate (@0x10f2f5)');
  hosts.formHost.enterForm();
  hosts.formHost.handleInput({ kind: 'touch', phase: 'press', x: 640, y: 384 });
  const rel = hosts.formHost.handleInput({ kind: 'touch', phase: 'release', x: 640, y: 384 });
  assert.equal(rel.status, 'fire');
  assert.equal(rel.handlerId, 'TitleMenu::m_pnlTouch_AllOver');
  assert.equal(rel.touchType, 3);
  assert.equal(rel.newGame.status, 'refused');
  assert.match(rel.newGame.why, /caller-named/);
  // release-outside is type 4 and fires nothing
  hosts.formHost.handleInput({ kind: 'touch', phase: 'press', x: 640, y: 384 });
  const out = hosts.formHost.handleInput({ kind: 'touch', phase: 'release', x: 4000, y: 4000 });
  assert.equal(out.status, 'release-outside');
  assert.equal(out.touchType, 4);
});

test('title: a named New Game block routes the tap to the interpreter', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  let fired = null;
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    session: { _sentinel: true }, newGameBlock: 2009,
  });
  hosts.formHost.enterForm();
  hosts.formHost.handleInput({ kind: 'touch', phase: 'press', x: 640, y: 384 });
  const rel = hosts.formHost.handleInput({ kind: 'touch', phase: 'release', x: 640, y: 384 });
  fired = rel.newGame;
  assert.equal(fired.status, 'fire-script');
  assert.equal(fired.block, 2009);
});

test('title: a non-touch event and a wrong-form enter refuse by name', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({ fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 } });
  assert.throws(() => hosts.formHost.enterForm(44), /rop6-form-unavailable/);
  assert.throws(() => hosts.formHost.handleInput({ kind: 'touch', phase: 'press', x: 1, y: 1 }), /enterForm required/);
  hosts.formHost.enterForm();
  assert.throws(() => hosts.formHost.handleInput({ kind: 'touch', phase: 'bogus', x: 1, y: 1 }), /unknown touch phase/);
  assert.equal(hosts.formHost.handleInput({ kind: 'key', phase: 'press', code: 66 }).reason, 'rop6-key-path-unknown');
});

test('field: [p6-AC] rop6FieldRecord reads the REAL map-1/map-21 records — band @0x177ad2, scriptNo @0x1ad58d, uid @0x1ad6c6', async () => {
  const f1 = await fetchBytes(path.join('blobs', 'slm.png', '1_1.bin'));
  const r1 = rop6FieldRecord(f1, 1);
  assert.equal(r1.band, 2000, 'the map-1 record u32@+0x20 is the band the hub rides (ShowField @0x177ad2 arms [Event+4]=2000; RunMapFirstScript @0x177a74 fires 0+2000)');
  assert.deepEqual(r1.objects, [
    { uid: 2, scriptNo: 20 }, { uid: 3, scriptNo: 30 }, { uid: 4, scriptNo: 40 },
    { uid: 5, scriptNo: 50 }, { uid: 6, scriptNo: 60 }, { uid: 7, scriptNo: 70 }, { uid: 8, scriptNo: 80 },
  ], 'the 7 type-4 triggers, scriptNos 20..80 (u32@+0x2c @0x1ad58d); the 7 type-3 sprites carry -1 (no event) and are EXCLUDED by the IsHasEvent gate @0x1ad579');
  const f21 = await fetchBytes(path.join('blobs', 'slm.png', '1_21.bin'));
  const r21 = rop6FieldRecord(f21, 21);
  assert.equal(r21.band, 21000, 'map 21 arms its own band (the hub-cycle break the W lane named)');
  assert.deepEqual(r21.objects.map((o) => o.uid), [1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], 'the IsHasEvent gate @0x1ad579 keeps type-4 uid6 (scriptNo -1) OUT; [p6-AS step 5] H-BC1: the uid1 leg at +0x2c=20 is a Hittable type-3 SPRITE record (EventableBase machinery, Trigger s24 @0x933c10+0x60; flags&0x1000 set, scriptNum 20 >= 0, real cut-0 area, absent from the 44 never-hit) so the device dispatches taps to it — IN');
  assert.equal(r21.objects.find((o) => o.uid === 16).scriptNo, 160);
  // a wrong file name is a NAMED play fail (the id table is not identity past 312)
  assert.throws(() => rop6FieldRecord(f1, 2), /uid-mismatch/, 'the blob carries its own uid @0x0e; applying it as another map fails closed');
});

// ---------------------------------------------------------------------------
// [p6-AJ] THE SOUND LANE: title-host onSound drives the executor's ordered
// calls and REAL injected elements; the play loop feeds it every sound emit.
// ---------------------------------------------------------------------------

test('audio: [p6-AJ] title-hosts onSound executes byte-built actions in engine order on real elements; refusals record nothing and never throw', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const els = [];
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    createAudioElement: (opts) => {
      const el = { opts, src: '', loop: false, volume: 1, plays: 0, pauses: 0, play() { this.plays += 1; } };
      els.push(el);
      return el;
    },
  });
  // (1) a refused action records NOTHING and never throws (AA §6 hunk 2b).
  assert.equal(hosts.audio.onSound(null), null);
  const bad = hosts.audio.onSound({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 0, target: 100, loop: 255, frames: 0 });
  assert.equal(bad.refused, 'sound-fileidx0', 'SOUND row 0 is the fileIdx-0 unplayable marker (@0x13dcb8 cmp #0 beq) — a named refusal');
  assert.equal(els.length, 0, 'a refusal never programs an element');
  // (2) the first chapter's BGM: op93 472 -> the bgm element gets src+loop+play
  // with the volume leg FIRST (EvtPlaySound fades then starts @0x13dfb8->@0x13dfdc).
  const r472 = hosts.audio.onSound({ k: 'EvtPlaySound', bus: 0, slot: 0, id: 472, target: 100, loop: 255, frames: 0 });
  assert.equal(r472.file, 'audio/s472.mp3');
  assert.equal(r472.loop, true, 'loop operand 255 = BGM loop (rop6LoopFromOperand)');
  const calls = hosts.audio.calls();
  // [p6-AUA] pin moved: calls[0] 'volume' -> 'stop' (THEATER EvtPlaySound @T 0x18e5b4 runs ChStopSound(bus,slot) FIRST @T 0x18e638,
  // then EvtChangeVol @T 0x18e648, then the tail ChPlaySound @T 0x18e670).
  assert.equal(calls[0].op, 'stop', 'the ChStopSound leg opens the play (engine order)');
  assert.equal(calls[1].op, 'volume', 'the fade leg precedes the play (engine order)');
  assert.equal(calls[2].op, 'play');
  const bgm = els.find((e) => e.opts.key === 'bgm');
  assert.ok(bgm.src.endsWith('audio/s472.mp3'), `the real element took the src (${bgm.src})`);
  assert.equal(bgm.loop, true);
  assert.equal(bgm.plays, 1, 'the element was asked to play');
});

test('audio: [p6-AJ] the play loop hands EVERY sound emit to the host and the real story order rides: 2009 = s255 FX then s472 BGM', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const hosts = await createRoP6TitleHosts({
    fetchBytes, fetchJson, tables: b.tables, manifest: b.manifest, surface: { width: 1280, height: 768 },
    createAudioElement: (opts) => ({ opts, src: '', loop: false, volume: 1, play() {} }),
  });
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: { width: 1280, height: 768 }, audio: hosts.audio });
  loop.startBlock(2009);
  for (let i = 0; i < 4000; i += 1) {
    const r = loop.tick();
    if (r.status === 'done' || r.status === 'refused' || r.status === 'seam') break;
    const w = r.waits || [];
    if (w.includes('text')) loop.advanceText();
  }
  // [p6-AUA] pin moved: plays[1] was the BGM; the first voiced line now starts its dialogue voice on VOICE slot 0
  // (PrintTalk::PrintTextStart T @0x1b4e60 -> ChPlaySound(2, voice, 0, 1) @T 0x1b4f48) between the FX and the BGM, so
  // the SCRIPT story order is read from the script buses (0/1) and the voice is asserted on its own.
  const all = hosts.audio.calls().filter((c) => c.op === 'play');
  const plays = all.filter((c) => c.bus !== 2);
  assert.ok(plays.length >= 2, `the story sounded (${plays.length} plays)`);
  assert.equal(plays[0].name, 's255.mp3', 'first the one-shot FX (AA §3: one command before the music)');
  assert.equal(plays[1].name, 's472.mp3', 'then the chapter BGM through the REAL loader path');
  assert.equal(plays[1].bus, 0);
  assert.equal(plays[1].loop, true);
  const voices = all.filter((c) => c.bus === 2);
  assert.ok(voices.length >= 1, 'a voiced line of 2009 requested its dialogue voice');
  assert.deepEqual([voices[0].bus, voices[0].slot, voices[0].loop], [2, 0, false], 'ChPlaySound(2, voice, 0, loop 1): VOICE slot 0, one-shot');
});

test('epi: [p6-AJ] the loop StartGame lane restores a cleared chapter from the save the way the browser case proves it', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: { width: 1280, height: 768 }, storage });
  const se = loop.startEpisode({ epiNum: 4 });
  assert.equal(se.epiNum, 4);
  // autosave carries the armed episode word through the port envelope:
  loop.autosave({ via: 'test' });
  assert.equal(loop.lastSave.saved, true);
  const { gs } = readRoP6Save(storage);
  assert.equal(gs.epiNum, 4, 'the [GS+6] word rides the envelope (K-lane semantics, port carry)');
  assert.match(loop.startEpisode({ epiNum: -2 }).refusal, /0xc7|epinum/, 'an impossible epiNum refuses by name');
});

test('boot: [p6-AS step 10] H-CF2b — roP6FullViewFrame presents the byte-derived rect per mode (5:3 frame + frozen zoom)', () => {
  // Mode 0 (letterbox, manager mode 2): the 5:3 content frame 1:1 centred.
  assert.deepEqual(roP6FullViewFrame(1280, 768, 0),
    { mode: 0, mgr: 2, x: 0, y: 0, w: 1280, h: 768, fw: 1280, fh: 768, zoom: 100 });
  assert.deepEqual(roP6FullViewFrame(1280, 720, 0),
    { mode: 0, mgr: 2, x: 40, y: 0, w: 1200, h: 720, fw: 1200, fh: 720, zoom: 94 });
  // [p6-QX] the UI zoom truncates at both stages (THEATER `vcvt.s32.f32` RZ @0x1923a8 / @0x23f45a): an 1800 frame is
  // gm8 = trunc(140.625 + 0.5) = 141 -> +0x9c = trunc(0.5 + 141.0) = 141 (OLD 142: round-half-even's second stage took 141.5 to 142).
  assert.deepEqual(roP6FullViewFrame(1920, 1080, 0),
    { mode: 0, mgr: 2, x: 60, y: 0, w: 1800, h: 1080, fw: 1800, fh: 1080, zoom: 141 });
  // Mode 1 (fullview, manager mode 1): the full surface; the content frame
  // AND the zoom are the frozen boot values (sole callers @0x13edf0/@0x13f0c6).
  assert.deepEqual(roP6FullViewFrame(1280, 720, 1),
    { mode: 1, mgr: 1, x: 0, y: 0, w: 1280, h: 720, fw: 1200, fh: 720, zoom: 94 });
  // SetFullView's ite eq @0x152ffa: type 0 -> mode 2, ANY other -> mode 1.
  assert.equal(roP6FullViewFrame(1280, 720, 2).mode, 1, 'nonzero type is fullview (no invented mode)');
  assert.equal(roP6FullViewFrame(1280, 720, 0).mode, 0);
  // Bad dims refuse like the qte.js convention (null, never a throw).
  assert.equal(roP6FullViewFrame(-1, 720, 0), null);
  assert.equal(roP6FullViewFrame(1280, Number.NaN, 0), null);
  assert.equal(roP6FullViewFrame('1280', 720, 0), null);
});

test('boot: [p6-AS step 11] H-AX11 — screenRateGate reads the StateCheck bytes (chosen 0 fresh, flag 1 after netLogin)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: { width: 1280, height: 768 }, storage });
  // Fresh: chosen 0 (option[rateGate], GS+0x329dd), fullview 1
  // (option[fullview], GS+0x329dc — the fresh Opt seed), flag 0 pre-login.
  assert.deepEqual(loop.screenRateGate(), { chosen: 0, fullview: 1, serverFlag: 0 });
  // The login chain arms the T4 result_switch flag ([ServerData+0x2e5]
  // @0x198694; the bridge sends result_switch:1 — AV27 §2).
  const login = loop.netLogin();
  assert.equal(login.ok, true, 'the start chain answers 0 on every leg');
  assert.deepEqual(loop.screenRateGate(), { chosen: 0, fullview: 1, serverFlag: 1 });
  // The decision stores through the existing Opt lane (saveOpt = store +
  // persist, the device's Save(3,-1,-1) @0x17e0d0) and survives a reload.
  const opt = loop.option9();
  opt[2] = 1; // chosen (GS+0x329dd)
  opt[3] = 1; // fullview type 1 (GS+0x329dc)
  assert.equal(loop.saveOpt(opt).saved, true);
  assert.deepEqual(loop.screenRateGate(), { chosen: 1, fullview: 1, serverFlag: 1 });
  // The app's reload path (readRoP6Save -> gameSwitch -> boot -> loop ->
  // netLogin): chosen rides the Opt A-slot, so the second run skips.
  const { gs: rgs } = readRoP6Save(storage);
  assert.equal(rgs.option[2], 1, 'the envelope carries chosen = 1');
  const b2 = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 }, gameSwitch: rgs });
  const loop2 = createRoP6PlayLoop({ boot: b2, tables: b2.tables, surface: { width: 1280, height: 768 }, storage });
  loop2.netLogin();
  assert.deepEqual(loop2.screenRateGate(), { chosen: 1, fullview: 1, serverFlag: 1 }, 'chosen survives the save/reload (second run skips)');
});

test('boot: [P6-C01 audit-fix] a first options-only save reboots with the native GS-init state (codex A-01)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: { width: 1280, height: 768 }, storage });
  const newreadCount = (g) => {
    let n = 0;
    for (let i = 0; i < 99; i += 1) if (g.getChallengeNewread(i) === 1) n += 1;
    return n;
  };
  assert.equal(newreadCount(b.gameSwitch), 25, 'the fresh boot seeds the 25 SET_19 newread ones (InitChallenge)');
  assert.equal(b.gameSwitch.charPositions.length, b.tables.sheets.SET_13.count, 'the fresh boot sizes charPositions');
  // The FIRST save of the session is the ScreenRate/options Save(3):
  // A{opt} only, no D file, every other A lane unwritten (flag 0).
  const opt = loop.option9();
  opt[2] = 1;
  assert.equal(loop.saveOpt(opt).saved, true);
  const rd = readRoP6Save(storage);
  assert.equal(rd.hasD, false, 'no D checkpoint was created');
  assert.deepEqual(rd.aPresent, ['opt'], 'only the opt lane is written (SaveAData memset @0x1f0a3e + strb @0x1f09c0)');
  // The app reboot shape: the installed store goes back into boot.
  // LoadAData runs the unwritten challenge lane in init mode
  // (@0x1f07c8 -> InitChallengeData @0x1a1da4) and GS init sizes the
  // char arrays (InitCharPosition @0x1a29f4) — the 25 new indicators
  // and the 59 positions must be back, not fabricated zero bodies.
  const b2 = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 }, gameSwitch: rd.gs });
  assert.equal(newreadCount(b2.gameSwitch), 25, 'the init-mode seed restored the 25 newread entries');
  assert.equal(b2.gameSwitch.charPositions.length, b.tables.sheets.SET_13.count, 'charPositions re-sized from SET_13');
  assert.equal(b2.gameSwitch.option[2], 1, 'the saved option byte survives the reboot');
});

test('boot: [P6-C01 audit-fix] T37 sync-down persists a live K unlock through Save(9) (codex A-04)', async () => {
  const b = await createRoP6Boot({ fetchJson, fetchBytes, surface: { width: 1280, height: 768 } });
  const store = new Map();
  const storage = { setItem: (k, v) => store.set(k, v), getItem: (k) => (store.has(k) ? store.get(k) : null) };
  const loop = createRoP6PlayLoop({ boot: b, tables: b.tables, surface: { width: 1280, height: 768 }, storage });
  loop.autosave({ via: 'test' }); // a real D checkpoint first
  assert.equal(loop.lastSave.saved, true);
  const stampBefore = readRoP6Save(storage).savedAtMs;
  // A K-lane unlock lands live, then the T37 sync-down runs against the
  // built-in offline server: its THEATER tail Saves (7,6,9), and
  // Save(9)=A{3} is what carries the unlock into the file.
  b.gameSwitch.setSwitchSummary(5, null);
  const down = loop.net.syncDown();
  assert.equal(down.result, 0);
  const back = readRoP6Save(storage);
  assert.equal(back.gs.getSwitchSummary(5), 1, 'the summary unlock persisted (Save(9) @0x1ee37c)');
  assert.equal(back.hasD, true, 'the D checkpoint is still there');
  assert.equal(back.savedAtMs, stampBefore, 'the A-only trio never advanced the last-D stamp');
});
