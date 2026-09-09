/** Pack-2 op38 close-up illustration — load, dim, draw, clear, like the original.
 *
 * Native evidence (.analysis/rop2/native/assets/guest/libroomofprey2.arm32):
 *   LOAD: the op38 arm of EventMgr_setTextScript @0x3e4ec reads the image id
 *     as u8(op[0]) (`ldrb r0,[r4,#0xe] @0x3e4f4`), passes slot 1
 *     (`mov r1,#1 @0x3e4f0`) to EventMgr_loadImage @0x3e358, which sprintf's
 *     "ic/IMG_CU_%02d" ("%s%02d" @0x85e20 + "ic/IMG_CU_" @0x86040) and loads it
 *     into em+0x374 via GM_LoadImage (after freeImage(1)); then reads text id
 *     op[2] (`ldrb r0,[r4,#0x10] @0x3e510`) with box mode 0 (`mov r1,#0
 *     @0x3e514`) for EventMgr_setTextBox.
 *   DRAW ORDER: EventMgr_Render's talk path @0x3fde0 runs drawScreenEffect,
 *     then `ldrsb [evframe,#8]; cmp #0x26 @0x3fdec; beq @0x3fdf0` routes opcode
 *     38 through EventMgr_drawCloseUp @0x3c0b8 BEFORE EventMgr_drawText
 *     @0x3cb88; every other opcode draws text only.
 *   DIM + GEOMETRY: drawCloseUp no-ops when [em,#0x37c] == 0 (no image, no
 *     wash either: `ldr r2,[r4,#0x37c] @0x3c0d0; cmp #0; beq @0x3c0d8`), else
 *     DM_FillRectAlphaRGB(fb, 0, 0, lcdW, lcdH, 0x50, 0) — the fullscreen 80%
 *     black wash — and a GM_DrawEffect of the image at x = (lcdW-imgW)>>1
 *     (ASR @0x3c17c) and y = CY-((imgH+74)>>1) (LSR @0x3c124, +0x4a @0x3c10c),
 *     mirror 0x10 / rot 0 / 100/100 / blend 0 / alpha 0xff / q 5 / anchor 9
 *     (a plain opaque top-left blit).
 *   LIFETIME: EventMgr_initTextBox @0x3a3b8 frees slot 1 (@0x3a3c0) and slot 0
 *     (@0x3a3cc), so the close-up lives exactly while the op38 box is up: it
 *     dies on every OK/dwell close, every skip-discarded string and every
 *     event end (all three run initTextBox).
 * Reachability: 278 shipped op38 sites; scene 0 chunk 16 op38[1,102,45] and
 * scene 5 (door-lock room) chunk 2 bytes 33/37 `26 08 04 14` / `26 09 04 15`
 * (image 8/9, name 4, texts 20/21) are pinned below from the real corpus.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { RoP2GameSession } from '../src/game/rop2/vm-rop2.js';
import { ROP2_PACK } from '../src/game/registry.js';
import { createRoP2Boot } from '../src/game/rop2/boot.js';
import { rop2CloseUpRecordName, rop2CloseUpOrigin } from '../src/render/rop2/closeup.js';
import { decodeRoP2Function, loadRoP2Scenario } from '../src/game/rop2/scenario.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop2', 'native', 'assets', 'guest', 'libroomofprey2.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const ASSETS2 = path.join(ROOT, 'public', 'assets2');
const HAVE_ASSETS2 = fs.existsSync(path.join(ASSETS2, 'maps.json')) && fs.existsSync(path.join(ASSETS2, 'sprites.json'))
  && fs.existsSync(path.join(ASSETS2, 'manifest.json'));
const MAPS_PATH = [path.join(ASSETS2, 'maps.json'), path.join(ROOT, '.analysis', 'rop2', 'assets', 'maps.json')]
  .find((p) => fs.existsSync(p));

// .text/.rodata are identity-mapped in this ELF (sh_addr == sh_offset).
const word = (addr) => BIN.readUInt32LE(addr);
const cstr = (addr, len) => BIN.subarray(addr, addr + len).toString('latin1').split('\0')[0];

function unitSession() {
  return new RoP2GameSession({ maps: [], sprites: [], imageDimensions: new Map(), gamePack: ROP2_PACK, clearCount: 0 });
}
function run(session, opcode, operands) {
  const ins = { opcode, operands: Uint8Array.from(operands), offset: 0 };
  return session.execute({ id: 0, pc: 0, instructions: [ins] }, ins);
}

test('op38 close-up guest words: load arm, Render branch, dim + blit, lifetime frees', (t) => {
  if (!BIN) return t.skip('guest ELF not present');
  const pins = [
    [0x3e4f0, 0xe3a01001, 'mov r1,#1 — the close-up slot'],
    [0x3e4f4, 0xe5d4000e, 'ldrb r0,[r4,#0xe] — u8(op[0]) is the image id'],
    [0x3e4f8, 0xebffff96, 'bl EventMgr_loadImage @0x3e358'],
    [0x3e510, 0xe5d40010, 'ldrb r0,[r4,#0x10] — op[2] is the text id'],
    [0x3e514, 0xe3a01000, 'mov r1,#0 — box mode 0'],
    [0x3fdec, 0xe3530026, 'cmp r3,#0x26 — Render routes opcode 38'],
    [0x3fdf0, 0x0a000001, 'beq — to the close-up arm'],
    [0x3fdfc, 0xebfff0ad, 'bl EventMgr_drawCloseUp @0x3c0b8'],
    [0x3fe00, 0xebfff360, 'bl EventMgr_drawText @0x3cb88 — AFTER the close-up'],
    [0x3c0d0, 0xe594237c, 'ldr r2,[r4,#0x37c] — the loaded-image guard'],
    [0x3c0d8, 0x0a00002f, 'beq — no image, no wash, return'],
    [0x3c11c, 0xe3a0c050, 'mov ip,#0x50 — the wash is PERCENT 80'],
    [0x3c130, 0xebffdef7, 'bl DM_FillRectAlphaRGB @0x33d14'],
    [0x3c0f8, 0xe19480b2, 'ldrh r8,[r4,#0x376] — imgW'],
    [0x3c0f0, 0xe194e0b3, 'ldrh lr,[r4,#0x378] — imgH'],
    [0x3c0fc, 0xe1d534fc, 'ldrsh r3,[r5,#0x4c] — lcdW'],
    [0x3c100, 0xe1d574fa, 'ldrsh r7,[r5,#0x4a] — lcd CY'],
    [0x3c10c, 0xe28ee04a, 'add lr,lr,#0x4a — imgH + 74'],
    [0x3c124, 0xe04770ae, 'sub r7,r7,lr,lsr #1 — y = CY-((imgH+74)>>1)'],
    [0x3c17c, 0xe1a080c8, 'mov r8,r8,asr #1 — x = (lcdW-imgW)>>1'],
    [0x3c134, 0xe3a02010, 'mirror 0x10 — plain orientation'],
    [0x3c14c, 0xe3a03064, 'scale 100'],
    [0x3c13c, 0xe3a020ff, 'alpha BYTE 0xff — opaque'],
    [0x3c144, 0xe3a02005, 'q 5'],
    [0x3c150, 0xe3a02009, 'mov r2,#9 — anchor 9, top-left'],
    [0x3c15c, 0xe58d601c, 'str r6,[sp,#0x1c] — blend 0'],
    [0x3c164, 0xe58d6010, 'str r6,[sp,#0x10] — rot 0'],
    [0x3c198, 0xeb003f52, 'bl GM_DrawEffect @0x4bee8'],
    [0x3a3c0, 0xebffffca, 'bl EventMgr_freeImage(1) — initTextBox frees the close-up'],
    [0x3a3cc, 0xebffffc7, 'bl EventMgr_freeImage(0)'],
  ];
  for (const [addr, w, why] of pins) assert.equal(word(addr), w, `${addr.toString(16)}: ${why}`);
  assert.equal(cstr(0x86040, 10), 'ic/IMG_CU_', 'the close-up record prefix');
  assert.equal(cstr(0x85e20, 7), '%s%02d', 'the loadImage format');
});

test('op38 publishes its image byte as closeupId; other text ops publish none; skip publishes nothing', () => {
  const s = unitSession();
  run(s, 38, [8, 4, 20]);
  assert.equal(s.wait, 'dialogue');
  assert.deepEqual(
    { opcode: s.dialogue.opcode, mode: s.dialogue.mode, nameId: s.dialogue.nameId, textId: s.dialogue.textId, closeupId: s.dialogue.closeupId, face: s.dialogue.face },
    { opcode: 38, mode: 0, nameId: 4, textId: 20, closeupId: 8, face: null },
    'op38[8,4,20]: image 8, name 4, text 20, mode 0 (@0x3e4ec)',
  );
  assert.equal(s.snapshot().dialogue.closeupId, 8, 'the snapshot carries it to the host paint path');
  s.advanceDialogue();
  assert.equal(s.dialogue, null, 'OK close drops the box (initTextBox freed the slot)');
  run(s, 43, [4, 21]);
  assert.equal(s.dialogue.closeupId, null, 'op43 has no image byte (@0x3e5cc reads name/text only)');
  s.advanceDialogue();
  run(s, 39, [102, 1, 43]);
  assert.equal(s.dialogue.closeupId, null, 'op39 has no image byte (face word, @0x3e520)');
  assert.equal(s.dialogue.face.faceId, 2);
  s.advanceDialogue();
  s.setSkipEvent(true);
  assert.equal(run(s, 38, [9, 4, 21]), 1, 'under skip setTextScript returns before every setTextBox (@0x3e418)');
  assert.equal(s.dialogue, null, 'no box, no close-up while skipping');
  s.setSkipEvent(false);
});

test('real corpus sites: scene 0 chunk 16 op38[1,102,45]; door-lock room chunk 2 images 8/9', (t) => {
  if (!MAPS_PATH) return t.skip('RoP2 maps.json not staged/analysed');
  const scenario = loadRoP2Scenario(JSON.parse(fs.readFileSync(MAPS_PATH, 'utf8')));
  const scene0 = scenario.byScene.get(0);
  const chunk16 = scene0.functions.chunks.find((c) => c.id === 16);
  const ins16 = decodeRoP2Function(chunk16.hex, { mapId: 0, chunkId: 16 });
  const op38 = ins16.find((i) => i.opcode === 38);
  assert.deepEqual(Array.from(op38.operands), [1, 102, 45], 'scene 0 chunk 16 parks op38[1,102,45]');
  const scene5 = scenario.byScene.get(5);
  const chunk2 = scene5.functions.chunks.find((c) => c.id === 2);
  assert.equal(chunk2.hex.slice(33 * 2, 37 * 2), '26080414', 'door-lock room chunk 2 @33: op38 image 8, name 4, text 20');
  assert.equal(chunk2.hex.slice(37 * 2, 41 * 2), '26090415', 'door-lock room chunk 2 @37: op38 image 9, name 4, text 21');
  const texts = new Map(scene5.strings.entries.map((e) => [e.id, e.text]));
  assert.equal(texts.get(20), '196이 아니었어요.');
  assert.equal(texts.get(21), '..이 숫자를 남긴 사람은 {961을 등 뒤로& 쓴 겁니다!');
});

test('close-up naming and geometry: ic/IMG_CU_%02d at ((W-w)>>1, CY-((h+74)>>1))', () => {
  assert.equal(rop2CloseUpRecordName(8), 'ic/IMG_CU_08');
  assert.equal(rop2CloseUpRecordName(1), 'ic/IMG_CU_01');
  // 113x113 art @240x400: x = (240-113)>>1 = 63, y = 200-((113+74)>>1) = 107.
  assert.deepEqual(rop2CloseUpOrigin(240, 400, 113, 113), { x: 63, y: 107 });
  // Live LCD words, not baked 240x400: @320x480 x = (320-113)>>1 = 103, y = 240-93 = 147.
  assert.deepEqual(rop2CloseUpOrigin(320, 480, 113, 113), { x: 103, y: 147 });
});

/* ------------------------------------------------------ boot integration */

function makeBootRenderer() {
  const base = new URL('../public/assets2/', import.meta.url);
  const manifest = JSON.parse(fs.readFileSync(new URL('manifest.json', base), 'utf8'));
  const dims = new Map(manifest.images.map((image) => [image.src, { width: image.width, height: image.height }]));
  const ops = [];
  const ctx = {
    canvas: { width: 240, height: 400 },
    globalAlpha: 1, fillStyle: '', textBaseline: '',
    save() {}, restore() {}, translate() {}, scale() {}, setTransform() {},
    beginPath() {}, rect() {}, fill() {}, roundRect() {},
    fillRect(x, y, w, h) { ops.push(['fillRect', x, y, w, h, this.fillStyle, this.globalAlpha]); },
    drawImage(image, x, y) { ops.push(['drawImage', image?.__id ?? '', x, y]); },
    fillText() {},
    // a white LCD read-back, so the 565 alpha lerps (prim565) are measurable
    getImageData(x, y, w, h) { return { width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4).fill(0xff) }; },
    putImageData(d, x, y) { ops.push(['putImageData', x, y, d.width, d.height, [d.data[0], d.data[1], d.data[2]]]); },
  };
  const renderer = {
    ctx,
    async loadImage(src) {
      const dim = dims.get(src) ?? { width: 1, height: 1 };
      return { __id: src, width: dim.width, height: dim.height, px: new Uint8ClampedArray(dim.width * dim.height * 4) };
    },
  };
  const fetchJson = async (name) => JSON.parse(fs.readFileSync(new URL(name, base), 'utf8'));
  return { renderer, fetchJson, ops };
}

function cuImageSrc(idx) {
  const manifest = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
  const rec = manifest.records.find((r) => r.name === `ic/IMG_CU_${String(idx).padStart(2, '0')}`);
  const image = manifest.images.find((im) => im.id === rec.imageIds[0]);
  return image.src;
}

test('an op38 box paints the 80% wash + ic/IMG_CU art BEFORE the dialogue sheet', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { renderer, fetchJson, ops } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  assert.equal(s.wait, 'dialogue');
  // the door-lock room's first close-up line: op38, image 8, mode 0.
  s.dialogue = { ...s.dialogue, opcode: 38, mode: 0, nameId: 4, nameLeft: true, face: null, scroll: null, closeupId: 8 };
  s.textDsc = 0;
  await boot.ensureDialogueArt(s.dialogue);
  await boot.renderRoom();
  ops.length = 0;
  const painted = boot.paintDialogue(s.dialogue.rawText);
  assert.deepEqual(painted.closeup, { id: 8, x: 63, y: 107, w: 113, h: 113, pending: false });
  // DM_FillRectAlphaRGB(0, 0, 240, 400, 80%, 0x000000) over the white
  // read-back: a = 80*255/100 = 204, inv = 51.
  const a = Math.trunc((80 * 255) / 100); const inv = 255 - a;
  const r5 = (inv * 0xf8) >> 11; const g6 = (inv * 0xfc) >> 10;
  const ink = [(r5 << 3) | (r5 >> 2), (g6 << 2) | (g6 >> 4), (r5 << 3) | (r5 >> 2)];
  const wash = ops.find((o) => o[0] === 'putImageData' && o[1] === 0 && o[2] === 0 && o[3] === 240 && o[4] === 400);
  assert.ok(wash, 'the fullscreen 80% black wash is painted (drawCloseUp @0x3c130)');
  assert.deepEqual(wash[5], ink, 'at 80% alpha over the read-back');
  const art = ops.find((o) => o[0] === 'drawImage' && o[1] === cuImageSrc(8) && o[2] === 63 && o[3] === 107);
  assert.ok(art, 'ic/IMG_CU_08 is blitted at the native origin (63,107)');
  assert.ok(ops.indexOf(wash) < ops.indexOf(art), 'wash first, then the art (drawCloseUp order)');
  const sheet = ops.find((o) => o[0] === 'putImageData' && o[1] === 0 && o[2] === 329 && o[3] === 240 && o[4] === 400 - 329);
  assert.ok(sheet, 'the DSC sheet body still paints (drawText @0x3fe00 runs after)');
  assert.ok(ops.indexOf(art) < ops.indexOf(sheet), 'close-up BEFORE the dialogue box (Render @0x3fdfc → @0x3fe00)');
});

test('without loaded art the box paints no wash (the [em,#0x37c] guard)', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { renderer, fetchJson, ops } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  s.dialogue = { ...s.dialogue, opcode: 38, mode: 0, nameId: null, nameLeft: false, face: null, scroll: null, closeupId: 9 };
  await boot.renderRoom();
  ops.length = 0;
  // NOTE: no ensureDialogueArt — the art is still in flight.
  const painted = boot.paintDialogue(s.dialogue.rawText);
  assert.equal(painted.closeup.pending, true, 'art pending');
  assert.equal(painted.closeup.id, 9);
  assert.equal(ops.some((o) => o[0] === 'putImageData' && o[3] === 240 && o[4] === 400), false, 'no fullscreen wash without the image (@0x3c0d8 beq)');
  assert.equal(ops.some((o) => o[0] === 'drawImage' && o[1] === cuImageSrc(9)), false, 'no art blit without the image');
});

test('non-38 boxes and observation paints carry no close-up', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { renderer, fetchJson, ops } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  s.dialogue = { ...s.dialogue, opcode: 43, mode: 0, nameId: null, nameLeft: false, face: null, scroll: null };
  await boot.ensureDialogueArt(s.dialogue);
  await boot.renderRoom();
  ops.length = 0;
  const painted = boot.paintDialogue(s.dialogue.rawText);
  assert.equal(painted.closeup, null, 'op43 paints no close-up (Render beq falls to drawText-only)');
  assert.equal(ops.some((o) => o[0] === 'putImageData' && o[3] === 240 && o[4] === 400), false, 'no fullscreen wash for op43');
  const obs = boot.paintDialogue('관찰 페인트');
  assert.equal(obs.closeup, null, 'observation paints (no live box) carry no close-up');
});

test('the close-up dies with the box: a following non-38 box paints none', { skip: !HAVE_ASSETS2 && 'public/assets2 not staged' }, async () => {
  const { renderer, fetchJson, ops } = makeBootRenderer();
  const boot = await createRoP2Boot({ renderer, fetchJson, href: 'http://localhost/?game=2', setStatus: () => {} });
  const s = boot.session;
  await boot.drainOpening({ holdDialogue: true });
  s.dialogue = { ...s.dialogue, opcode: 38, mode: 0, nameId: null, nameLeft: false, face: null, scroll: null, closeupId: 8 };
  await boot.ensureDialogueArt(s.dialogue);
  await boot.renderRoom();
  ops.length = 0;
  assert.equal(boot.paintDialogue(s.dialogue.rawText).closeup.pending, false, 'the op38 box shows its art');
  // OK close (initTextBox frees slot 1) → the next box is an op43 narration.
  s.dialogue = { ...s.dialogue, opcode: 43, mode: 0, closeupId: null };
  ops.length = 0;
  const painted = boot.paintDialogue(s.dialogue.rawText);
  assert.equal(painted.closeup, null, 'the new box paints no close-up');
  assert.equal(ops.some((o) => o[0] === 'drawImage' && o[1] === cuImageSrc(8)), false, 'the old art is gone with the old box');
});
