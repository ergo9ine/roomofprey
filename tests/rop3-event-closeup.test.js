/** [P3-C22] Pack-3 EVENT close-up (op52/op53): EventMgr_loadCloseImage
 *  @0x4a4ac, EventMgr_drawCloseUp @0x4684c, GameFrame_drawCloseUpImage @0x50b64.
 *  Native binary `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 *  Never view images. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

import {
  rop3CloseUpOrigin, describeRoP3CloseUpImage, rop3CloseUpLive, rop3CloseUpRecordName,
} from '../src/render/rop3/event-closeup.js';
import { RoP3GameSession } from '../src/game/rop3/vm-rop3.js';
import { ROP3_PACK } from '../src/game/registry.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32');
const ELF = fs.existsSync(BIN) ? fs.readFileSync(BIN) : null;
const word = (va) => ELF.readUInt32LE(va);
const branchTarget = (va) => {
  let off = word(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const cstr = (va) => { let s = ''; for (let i = va; ELF[i]; i += 1) s += String.fromCharCode(ELF[i]); return s; };

test('[P3-C22] native drawCloseUp / loadCloseImage words', (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  const eq = (va, w) => assert.equal(word(va), w, `@0x${va.toString(16)}`);
  // EventMgr_Render @0x4bfe4 (skip gate, room draw, close-up gate + call, text)
  eq(0x4c034, 0xe5d63017); eq(0x4c03c, 0x1a000081); eq(0x4c08c, 0x0a000080);
  eq(0x4c294, 0xeb00a3d6);
  eq(0x4c100, 0xe5d33008); eq(0x4c104, 0xe2433034); eq(0x4c108, 0xe3530001); eq(0x4c10c, 0x9a0000bd);
  eq(0x4c408, 0xebffe90f); eq(0x4c40c, 0xeaffff3f); eq(0x4c284, 0xebfff17a);
  // EventMgr_drawCloseUp @0x4684c
  eq(0x46864, 0xe5921008); eq(0x46868, 0xe3510000); eq(0x4686c, 0x1a000001);
  eq(0x46878, 0xe1d240b4); eq(0x4687c, 0xe1d250b2); eq(0x46888, 0xe284404b);
  eq(0x46894, 0xe1de34fc); eq(0x46898, 0xe1de24fa); eq(0x468a0, 0xe89e0041);
  eq(0x468a4, 0xe04240a4); eq(0x468b4, 0xe0655003); eq(0x468b8, 0xe58d6004);
  eq(0x468c8, 0xeb0128fd); eq(0x468cc, 0xe1a050c5); eq(0x468e8, 0xea00289d);
  // GameFrame_drawCloseUpImage @0x50b64
  eq(0x50b84, 0xe3a09009); eq(0x50b8c, 0xe2482003); eq(0x50b90, 0xe24a300a);
  eq(0x50b9c, 0xeb00261e); eq(0x50ba4, 0xe3a00071); eq(0x50bcc, 0xebffb5b8);
  eq(0x50c34, 0xeb002ce5); eq(0x50c58, 0xe3a03003); eq(0x50c9c, 0xe2881026);
  eq(0x50ca8, 0xe24a2026); eq(0x50cac, 0xebffb364);
  // DM_Initialize CY (@0x3f644 asr #0x11, @0x3f65c strh +0x4a)
  eq(0x3f644, 0xe1a0e8ce); eq(0x3f65c, 0xe1c6e4ba);
  // lifetime
  eq(0x4a084, 0xebfffa8d); eq(0x48b94, 0xebffffc9); eq(0x48c84, 0xeaffffc0);
  // strings
  assert.equal(cstr(0x9fb68), '%s%02d');
  assert.equal(cstr(0x9fe98), 'ic/IMG_CU_');
  assert.equal(cstr(0x9fea8), 'ic/MGR_CU');
  // call targets
  assert.equal(branchTarget(0x468c8), 0x90cc4, 'MC_grpCopyFrameBuffer');
  assert.equal(branchTarget(0x468e8), 0x50b64, 'tail b GameFrame_drawCloseUpImage');
  assert.equal(branchTarget(0x50b9c), 0x5a41c, 'Gbm_DrawGbmImg');
  assert.equal(branchTarget(0x50c34), 0x5bfd0, 'GM_DrawEffect');
  assert.equal(branchTarget(0x50cac), 0x3da44, 'DM_DrawEffect');
});

test('[P3-C22] geometry is the event close-up, not the notebook position', () => {
  assert.deepEqual(rop3CloseUpOrigin(240, 400, 113, 113), { x: 63, y: 106 });
  assert.deepEqual(rop3CloseUpOrigin(240, 400, 112, 111), { x: 64, y: 107 });
  assert.equal(rop3CloseUpRecordName(9), 'ic/IMG_CU_09');
  assert.deepEqual(describeRoP3CloseUpImage(63, 106), [
    { kind: 'gbm', record: 'ic/MGR_CU', child: 0, x: 60, y: 96, anchor: 9 },
    { kind: 'rect', x: 63, y: 106, w: 113, h: 113, color: 0 },
    { kind: 'gbm', record: 'ic/IMG_CU', child: 0, x: 63, y: 106, anchor: 9, flip: 0x10, blend: 0, alpha255: 0xff },
    { kind: 'gbm', record: 'ic/MGR_CU', child: 1, x: 101, y: 68, anchor: 9, flip: 0x10, blend: 3, alpha255: 0xff },
  ]);
});

test('[P3-C22] the notebook uses the same drawCloseUpImage transcription', async () => {
  const { rop3NotebookOps } = await import('../src/render/rop3/notebook.js');
  const ops = rop3NotebookOps([['GameFrame_drawCloseUpImage', 61, 141]], { text: () => '' });
  assert.deepEqual(ops, describeRoP3CloseUpImage(61, 141));
});

test('[P3-C22] drawCloseUp gate truth table', () => {
  const load = { seq: 1, image: 9, frame: [] };
  const live = (o) => rop3CloseUpLive({ skipping: false, wait: null, dialogueOpcode: null, latchedOpcode: -1, load, ...o });
  assert.equal(live({ wait: 'dialogue', dialogueOpcode: 52 }) !== null, true);
  assert.equal(live({ wait: 'closeUp', latchedOpcode: 53 }) !== null, true);
  assert.equal(live({ wait: 'delay', latchedOpcode: 53 }) !== null, true);
  assert.equal(live({ wait: 'yield', latchedOpcode: 53 }) !== null, true);
  assert.equal(live({ wait: 'dialogue', dialogueOpcode: 56 }), null);
  assert.equal(live({ wait: 'delay', latchedOpcode: 14 }), null);
  assert.equal(live({ wait: 'closeUp', latchedOpcode: 53, skipping: true }), null);
  assert.equal(live({ wait: 'closeUp', latchedOpcode: 53, load: null }), null);
  assert.equal(rop3CloseUpLive({ skipping: false, wait: null, dialogueOpcode: null, latchedOpcode: 53, load: { seq: 1, image: null } }), null);
  assert.equal(rop3CloseUpLive({ skipping: false, wait: null, dialogueOpcode: null, latchedOpcode: 53, load }), null);
});

/* -------- real-VM lifetime through the gate -------- */

function session({ funcs, conds = ['00'], strings = [] }) {
  const map = {
    id: 0, imageId: 0, doors: [],
    conditions: { count: conds.length, chunks: conds.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    functions: { count: funcs.length, chunks: funcs.map((hex, id) => ({ id, position: 0, length: hex.length / 2, hex })) },
    strings: { count: strings.length, entries: strings.map((text, id) => ({ id, text })) },
  };
  return new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 275, h: 206 }]]),
    gamePack: ROP3_PACK, clearCount: 0,
  });
}
const gate = (g) => rop3CloseUpLive({
  wait: g.wait, dialogueOpcode: g.dialogue?.opcode ?? null,
  latchedOpcode: g.game?.latchedOpcode ?? -1, skipping: g.skipping === true, load: g.closeUpLoad ?? null,
});
const sounds = (g) => g.effects.filter((e) => e.type === 'sound' && e.a === 7).length;

test('[P3-C22] real-VM lifetime: counted op53 [49,5] is live for 5 frames, then freed', () => {
  const g = session({ funcs: ['3531055c07'] });
  g.enterMap(0);
  assert.ok(gate(g), 'live on the load frame');
  for (let i = 0; i < 4; i += 1) { g.tick(); assert.ok(gate(g), `live after tick ${i + 1}`); }
  g.tick();
  assert.equal(gate(g), null, 'null after tick 5');
  assert.equal(sounds(g), 1, 'the marker ran after the close-up ended');
});

test('[P3-C22] real-VM lifetime: hold op53 [9,1] stays live until the OK release', () => {
  const g = session({ funcs: ['3509015c07'] });
  g.enterMap(0);
  for (let i = 0; i < 20; i += 1) { g.tick(); assert.ok(gate(g), `live on hold tick ${i}`); }
  g.releaseCloseUp();
  assert.ok(gate(g), 'still live after release before the next tick');
  g.tick();
  assert.equal(gate(g), null, 'null after the release tick frees it');
});

test('[P3-C22] real-VM lifetime: op52 image is live while the text box is up', () => {
  const g = session({ funcs: ['3409ff005c07'], strings: ['t'] });
  g.enterMap(0);
  assert.equal(g.wait, 'dialogue');
  assert.ok(gate(g), 'live during the op52 dialogue');
  g.advanceDialogue();
  assert.equal(gate(g), null, 'null after the last-page OK frees the image');
});

/* -------- boot paint on the software canvas -------- */

function makeBoot(t) {
  const canvasPath = path.join(ROOT, 'public', 'assets3', 'manifest.json');
  if (!fs.existsSync(canvasPath)) { t.skip('public/assets3 not staged'); return null; }
  return import('./rop2-pixel-oracle.mjs').then(async ({ LCD_W, LCD_H, decodeStaged, makeSoftwareCanvas }) => {
    const canvas = makeSoftwareCanvas(LCD_W, LCD_H);
    const fillRect = canvas.ctx.fillRect.bind(canvas.ctx);
    canvas.ctx.fillRect = (x, y, w, h) => {
      if (canvas.ctx.fillStyle === '#000') canvas.ctx.fillStyle = '#000000';
      return fillRect(x, y, w, h);
    };
    const { createRoP3Boot } = await import('../src/game/rop3/boot.js');
    const base = path.join(ROOT, 'public', 'assets3');
    const fetchJson = async (name) => JSON.parse(fs.readFileSync(path.join(base, name), 'utf8'));
    const renderer = {
      ctx: canvas.ctx,
      loadImage: async (src) => ({ ...decodeStaged(src), __id: src }),
    };
    const boot = await createRoP3Boot({ renderer, fetchJson, href: 'http://localhost/?game=3', setStatus: () => {} });
    return { boot, canvas, LCD_W, LCD_H, decodeStaged, makeSoftwareCanvas };
  });
}

test('[P3-C22] boot: the load snapshot is blurred once and re-blitted over the close-up frame', async (t) => {
  const made = await makeBoot(t);
  if (!made) return;
  const { boot, canvas, LCD_W, LCD_H } = made;
  const { dmBoxBlurLCD } = await import('../src/render/rop3/prim565.js');
  const { changedBox } = await import('./rop2-pixel-oracle.mjs');
  await boot.drainOpening({ holdDialogue: true });
  boot.session.execute({ id: 0, pc: 0 }, { opcode: 53, operands: [9, 1], offset: 0 });
  const load = boot.session.closeUpLoad;
  assert.ok(load, 'the VM loaded a close-up');

  await boot.renderRoom({ animate: false, frameOps: load.frame, eventLayers: false });
  assert.equal(dmBoxBlurLCD(canvas.ctx, 1), 'exact');
  const ref = Uint8ClampedArray.from(canvas.px);

  const r = await boot.renderRoom({ animate: true, closeUp: true });
  assert.ok(r.closeUp, 'the close-up painted');
  assert.deepEqual(
    { image: r.closeUp.image, seq: r.closeUp.seq, x: r.closeUp.x, y: r.closeUp.y, painted: r.closeUp.painted, blur: r.closeUp.blur, snapshot: r.closeUp.snapshot, captured: r.closeUp.captured },
    { image: 9, seq: 1, x: 63, y: 106, painted: true, blur: 'exact', snapshot: true, captured: true });
  assert.deepEqual(r.closeUp.audit, [
    { kind: 'gbm', child: 0, x: 60, y: 96, alpha255: 255 },
    { kind: 'rect', x: 63, y: 106, w: 113, h: 113 },
    { kind: 'gbm', child: 0, x: 63, y: 106, alpha255: 255 },
    { kind: 'gbm', child: 1, x: 101, y: 68, alpha255: 255 },
  ]);
  const box = changedBox(ref, canvas.px, LCD_W, LCD_H);
  assert.ok(box, 'the close-up frame differs from the blurred load snapshot');
  assert.ok(box[0] >= 60 && box[1] >= 68 && box[0] + box[2] <= 180 && box[1] + box[3] <= 244,
    `close-up box ${JSON.stringify(box)} inside [60,68,120,176]`);

  const r2 = await boot.renderRoom({ animate: true, closeUp: true });
  assert.equal(r2.closeUp.captured, false, 'no recapture on the second frame');
  const box2 = changedBox(ref, canvas.px, LCD_W, LCD_H);
  assert.ok(box2 && box2[0] >= 60 && box2[1] >= 68 && box2[0] + box2[2] <= 180 && box2[1] + box2[3] <= 244);

  const off = await boot.renderRoom({ animate: true });
  assert.equal(off.closeUp, null, 'no close-up flag means no close-up paint');

  boot.session.releaseCloseUp();
  boot.session.tick();
  assert.equal((await boot.renderRoom({ animate: true, closeUp: true })).closeUp, null, 'released hold paints no close-up');
});

test('[P3-C22] boot: op52 paints its image under the text box', async (t) => {
  const made = await makeBoot(t);
  if (!made) return;
  const { boot } = made;
  await boot.drainOpening({ holdDialogue: true });
  boot.session.execute({ id: 0, pc: 0 }, { opcode: 52, operands: [9, 255, 0], offset: 0 });
  const r = await boot.renderRoom({ animate: true, eventTop: false, closeUp: true });
  assert.ok(r.closeUp, 'the op52 close-up painted');
  assert.equal(r.closeUp.image, 9);
  assert.equal(r.closeUp.captured, true);
});

/* -------- the close-up art is GM_DrawEffectClip's PLAIN copy (audit A-01) -------- */

test('[P3-C22] close-up art: blend 0 / alpha 0xff takes the plain copy; every staged ic/IMG_CU frame is word-exact vs the ORIGINAL EventMgr_drawCloseUp', async (t) => {
  if (!ELF) return t.skip('guest3.arm32 not staged');
  if (!fs.existsSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'))) return t.skip('public/assets3 not staged');
  const eq = (va, w) => assert.equal(word(va), w, `@0x${va.toString(16)}`);
  // DM_DrawEffect and GM_DrawEffect both enter GM_DrawEffectClip @0x5bd60.
  assert.equal(branchTarget(0x3dae8), 0x5bd60, 'DM_DrawEffect -> GM_DrawEffectClip');
  assert.equal(branchTarget(0x5c074), 0x5bd60, 'GM_DrawEffect -> GM_DrawEffectClip');
  // GM_DrawEffectClip: blend 0x10 = gray (@0x5bd80), sel 5 (@0x5bdc4), 100/100 (@0x5bdcc/@0x5bdd0),
  // then `cmp blend,#0 / cmpeq alpha,#0xff / bne` (@0x5bddc-@0x5bde4): the plain
  // GM_DrawImageRotateClip (b @0x5be3c); anything else -> GM_DrawImageBlendingRotateClip (b @0x5bf70).
  eq(0x5bd80, 0xe3570010); eq(0x5bdc4, 0xe3580005); eq(0x5bdcc, 0xe3590064); eq(0x5bdd0, 0x035b0064);
  eq(0x5bddc, 0xe3570000); eq(0x5bde0, 0x035200ff); eq(0x5bde4, 0x1a000049);
  assert.equal(branchTarget(0x5be3c), 0x5afcc, 'b GM_DrawImageRotateClip (plain)');
  assert.equal(branchTarget(0x5bf70), 0x5b27c, 'b GM_DrawImageBlendingRotateClip');
  // GM_DrawImageMirrorClip565 @0x62498 copies the 565 word as is, skipping word 0 (`cmp r0,#0 / strhne`).
  eq(0x625f0, 0xe3500000); eq(0x625f4, 0x11c100b0);

  // tools/rop-audit/rop3-closeup-gameover-cpu.py --closeup: the ORIGINAL EventMgr_drawCloseUp on a real 565
  // LCD over an LCG snapshot in lcdG[1], for every staged ic/IMG_CU_NN record.
  const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-event-closeup', 'native-pixels.json'), 'utf8'));
  const sha = (buf) => createHash('sha256').update(buf).digest('hex');
  assert.equal(sha(ELF), fx.binary_sha256, 'the vectors come from this guest');
  const { decodeStaged, makeSoftwareCanvas } = await import('./rop2-pixel-oracle.mjs');
  const { paintRoP3MainMenuNative } = await import('../src/render/rop3/mainmenu.js');
  const { rop3NotebookOps, paintRoP3NotebookOps } = await import('../src/render/rop3/notebook.js');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets3', 'manifest.json'), 'utf8'));
  const records = new Map(manifest.records.map((r) => [r.name, r]));
  const images = new Map(manifest.images.map((i) => [i.id, i]));
  const load = (name) => records.get(name).imageIds.map((id) => decodeStaged(images.get(id).src));
  assert.deepEqual(fx.results.map((r) => r.record), [...records.keys()].filter((n) => /^ic\/IMG_CU_\d\d$/.test(n)).sort(),
    'every staged close-up record was run natively');
  const [W, H] = fx.lcd;
  const seed = new Uint16Array(W * H);
  for (let i = 0, x = fx.seed >>> 0; i < W * H; i += 1) { x = (Math.imul(x, 1103515245) + 12345) >>> 0; seed[i] = x >>> 16; }
  assert.equal(sha(Buffer.from(seed.buffer)), fx.seedSha256, 'the snapshot words the native run used');
  const seeded = () => {
    const c = makeSoftwareCanvas(W, H);
    for (let i = 0; i < W * H; i += 1) {
      const w = seed[i];
      c.px.set([((w >> 11) << 3) | (w >> 13), (((w >> 5) & 63) << 2) | (((w >> 5) & 63) >> 4), ((w & 31) << 3) | ((w & 31) >> 2), 255], i * 4);
    }
    return c;
  };
  const words = (c) => {
    const out = Buffer.alloc(W * H * 2);
    for (let i = 0; i < W * H; i += 1) out.writeUInt16LE(((c.px[i * 4] >> 3) << 11) | ((c.px[i * 4 + 1] >> 2) << 5) | (c.px[i * 4 + 2] >> 3), i * 2);
    return out;
  };
  const frame = load('ic/MGR_CU');
  const bad = [];
  for (const r of fx.results) {
    const art = load(r.record)[0];
    assert.deepEqual([art.width, art.height], [r.w, r.h], `${r.record} staged dims`);
    const { x, y } = rop3CloseUpOrigin(W, H, art.width, art.height);
    assert.deepEqual(r.effects.map((e) => [e.fn, e.x, e.y, e.flip, e.angle, e.scaleX, e.scaleY, e.blend, e.alpha, e.sel, e.anchor, e.leaf]), [
      ['GM_DrawEffect', x, y, 0x10, 0, 100, 100, 0, 0xff, 5, 9, 'GM_DrawImageRotateClip'],
      ['DM_DrawEffect', x + 0x26, y - 0x26, 0x10, 0, 100, 100, 3, 0xff, 5, 9, 'GM_DrawImageBlendingRotateClip'],
    ], `${r.record}: the art is the plain copy, the frame corner the blend-3 leaf`);
    const c = seeded();
    paintRoP3MainMenuNative(c.ctx, { kind: 'rop3-closeup', draws: describeRoP3CloseUpImage(x, y) }, { gbm: { 'ic/MGR_CU': frame, 'ic/IMG_CU': [art] } });
    if (sha(words(c)) !== r.sha256) bad.push(r.record);
  }
  assert.deepEqual(bad, [], 'close-up frames that differ from the original');

  // The notebook close-up (KeywordDscMenu, the same GameFrame_drawCloseUpImage) paints the same frame.
  const r49 = fx.results.find((r) => r.id === 49);
  const nb = seeded();
  paintRoP3NotebookOps(nb.ctx, rop3NotebookOps([['GameFrame_drawCloseUpImage', 63, 106]], { text: () => '' }),
    { gbm: { 'ic/MGR_CU': frame, 'ic/IMG_CU': [load(r49.record)[0]] } });
  assert.equal(sha(words(nb)), r49.sha256, 'notebook close-up == the original drawCloseUpImage');
});
