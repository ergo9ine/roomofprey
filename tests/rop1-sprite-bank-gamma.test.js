import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { Renderer } from '../src/render/renderer.js';
import { createSoftwareCanvas } from '../tools/rop-audit/rop1-cpu-render-harness.mjs';
import { loadRoomModules } from '../tools/rop-audit/rop1-room-effects-fast-audit.mjs';
import { runSpriteBankAudit, verifySpriteNative, spriteBankCommands } from '../tools/rop-audit/rop1-sprite-bank-cpu-audit.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const execute = (s, opcode, operands) => s.execute({ id: 0, pc: 0 },
  { opcode, offset: 0, operands: Uint8Array.from(operands) });

// The CPU audit boots the original ARM artifact and renders 54+ software-canvas
// frames (the approved sprite-1 bank draws real art), so it needs a longer
// per-test budget than the runner default; the assertions are unchanged.
test('original ARM effect-bank lifetime18 draws and map0/3/105 entry36 frames match with independent negative controls', { timeout: 900_000 }, async () => {
  const output = resolve(mkdtempSync(resolve(tmpdir(), 'rop1-sprite-bank-')), 'audit.json');
  const result = await runSpriteBankAudit(ROOT, output);
  assert.equal(result.bank.rows.length, 18);
  // Approved ROP1-B12 (S03-05) / ROP1-B74 (S19-01). SS_LoadSprite 0x5db50..0x5db78
  // fills _imgEffect only for s/RMES0. SS_DrawSpriteFrame 0x5d3e0..0x5d414 then
  // blits that bank when r0 is _sprEvt+4, and MI_DrawImage 0x5264c (via the miss
  // at 0x5d358) when the sprite is the MI group from MI_LoadImageAll 0x52400.
  // different_pixels is the port against that corrected ARM frame.
  // apk_different_pixels is the raw shared-bank frame, which still matches
  // effect 0 and differs for effect 1.
  const shared = result.bank.rows.filter(r => !r.approved_own_bank);
  const own = result.bank.rows.filter(r => r.approved_own_bank);
  const bankApproved = result.bank.rows.filter(r => r.approved_rop1_b74);
  assert.equal(shared.length, 9);
  assert.equal(own.length, 9);
  assert.equal(bankApproved.length, 9);
  assert.ok(bankApproved.every(r => r.image_bank === 1 && r.apk_different_pixels > 0));
  assert.deepEqual(own.map(r => r.different_pixels), [0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.ok(own.every(r => r.apk_different_pixels > 0));
  assert.ok(shared.every(r => r.different_pixels === 0 && r.apk_different_pixels === 0));
  assert.deepEqual(result.bank.own_effect_bank_ids, [1, 1, 1, 1, 1, 1, 1, 1, 1]);
  assert.equal(result.entry.rows.length, 36);
  const entryOwn = result.entry.rows.filter(r => r.painted_effect?.id === 1);
  const entryOther = result.entry.rows.filter(r => r.painted_effect?.id !== 1);
  assert.equal(entryOwn.length, 15);
  assert.deepEqual(entryOwn.map(r => r.different_pixels), Array(15).fill(0));
  assert.ok(entryOwn.every(r => r.painted_effect.imageBankId === 1
    && r.effect_sprite_id === 1 && r.effect_image_bank === 1 && r.apk_different_pixels > 0));
  assert.equal(entryOther.length, 21);
  // Approved ROP1-B268 (S04-01, round 25): map-3 entry frames 9/10 land on
  // title fade counters 21/20; the port fades the badge/left-divider while the
  // APK keeps them opaque, so those two rows differ by the banner box only.
  assert.ok(entryOther.filter(r => !r.approved_rop1_b268).every(r => r.different_pixels === 0 && r.apk_different_pixels === 0));
  assert.deepEqual(entryOther.filter(r => r.approved_rop1_b268)
    .map(r => `${r.supplied_map}:${r.frame}:${r.different_pixels}:${r.apk_different_pixels}`),
    ['3:9:126:0', '3:10:126:0']);
  const displaced = result.bank.controls.filter(r => r.control === 'displaced-+17+11');
  assert.equal(displaced.length, 3);
  assert.ok(displaced.every(r => r.different_pixels > 0 && r.reference === 'corrected'));
  assert.ok(result.bank.controls.filter(r => r.control !== 'displaced-+17+11').every(r => r.different_pixels > 0));
  const entryShift = result.entry.rows.filter(r => r.displaced_control);
  assert.equal(entryShift.length, 1);
  assert.ok(entryShift[0].displaced_control.different_pixels > 0 && entryShift[0].different_pixels === 0);
  assert.deepEqual(result.entry.own_effect_bank_ids, Array(15).fill(1));
  // Approved ROP1-B140 (S09-01, commit 6eaa748f4): opening framed-dialogue
  // birth frames (0:11 and 105:10) suppress EventMgr_drawDnArrow's 23-pixel
  // continue arrow at (219,377) until pageFullyRevealed; s/RMES1 contributes
  // 1647 pixels and the suppressed birth arrow contributes 23 pixels (1670 vs APK).
  assert.deepEqual(result.entry.no_birth_arrow_skips, [{ x: 219, y: 377 }, { x: 219, y: 377 }]);
  assert.deepEqual(result.entry.rows.filter(r => r.approved_rop1_b140)
    .map(r => `${r.supplied_map}:${r.frame}:${r.different_pixels}:${r.apk_birth_arrow_pixels}:${r.apk_different_pixels}`),
    ['0:11:0:23:1670', '105:10:0:23:1670']);
  assert.ok(result.entry.rows.filter(r => !r.approved_rop1_b140).every(r => r.apk_birth_arrow_pixels === 0));
  // 28440 + 252 (126 banner pixels on each of 3:9/3:10) per Approved ROP1-B268.
  assert.equal(result.gamma_control.rows.filter(r => r.supplied_map === 3).reduce((n, r) => n + r.different_pixels, 0), 28692);
  assert.equal(result.native_artifacts_unchanged, true);
  const native = JSON.parse(readFileSync(result.native_artifacts[0].path));
  const wrongApk = structuredClone(native); wrongApk.apk_sha256 = '0'.repeat(64);
  assert.throws(() => verifySpriteNative(ROOT, wrongApk, spriteBankCommands()));
  const wrongCommands = spriteBankCommands(); wrongCommands.find(c => c.call === 'EventMgr_onFunctions').args[1].token_hex = '0001';
  assert.throws(() => verifySpriteNative(ROOT, native, wrongCommands));
});

test('bank state survives snapshot/continuation, releases with completed mode0, and remains Pack1-only', async () => {
  const m = await loadRoomModules(ROOT), fresh = pack => {
    const s = new m.core.GameSession({ ...m.originalContext, ...(pack ? { gamePack: { id: pack } } : {}) });
    s.loadMap(105);
    // Handler/continuation seam: exclude the original C0 queue, which
    // legitimately loads a new ID1 as soon as mode0 resumes its script.
    // The separate36-frame CPU comparison executes genuine C0 unchanged.
    s.funcQueue = []; s.wait = null; return s;
  };
  const s = fresh();
  // Approved ROP1-B12 (S03-05) / ROP1-B74 (S19-01): SS_LoadSprite 0x5db50..0x5db78
  // would leave sprite 1 on a null or retained RMES0 bank. imageBankId follows the loaded effect id.
  execute(s, 15, [1, 1]); assert.equal(s.effectSprite.imageBankId, 1);
  execute(s, 15, [0, 1]); execute(s, 15, [1, 1]);
  assert.equal(s.snapshot().effectSprite.imageBankId, 1);
  const snapshot = s.snapshot(); snapshot.effectSprite.imageBankId = null;
  assert.equal(s.effectSprite.imageBankId, 1, 'Snapshot never mutates live bank');
  const restored = m.core.GameSession.deserialize(s.serialize(), m.originalContext);
  assert.equal(restored.effectSprite.imageBankId, 1);
  execute(restored, 15, [1, 1]); assert.equal(restored.effectSprite.imageBankId, 1);
  execute(restored, 21, [0, 0]);
  for (let n = 0; n < 8; n++) restored.didRender();
  restored.releaseFinishedSprite(); assert.equal(restored.effectSprite, null);
  execute(restored, 15, [1, 1]); assert.equal(restored.effectSprite.imageBankId, 1);
  restored.enterMap(8); assert.equal(restored.effectSprite, null);
  execute(restored, 15, [1, 1]); assert.equal(restored.effectSprite.imageBankId, 1);
  for (const pack of [2, 3, 4]) {
    const other = fresh(pack); execute(other, 15, [0, 1]); execute(other, 15, [1, 1]);
    assert.equal(Object.hasOwn(other.effectSprite, 'imageBankId'), false);
  }
});

test('GBM bounds skip is explicit and cannot hide holes in ordinary image banks', () => {
  const env = createSoftwareCanvas(ROOT);
  try {
    const r = new Renderer(env.createCanvas(240, 400)), im = env.createCanvas(1, 1);
    im.getContext('2d').fillStyle = '#fff'; im.getContext('2d').fillRect(0, 0, 1, 1);
    const parts = [{ image: 8, x: 0, y: 0 }, { image: 0, x: 2, y: 3 }];
    assert.throws(() => r.drawSpriteParts([im], parts, 0, 0), /missing/);
    r.drawSpriteParts([im], parts, 0, 0, 1, false, true);
    assert.equal(r.ctx.getImageData(2, 3, 1, 1).data[3], 255);
    assert.equal(r.ctx.getImageData(0, 0, 1, 1).data[3], 0);
    assert.throws(() => r.drawSpriteParts([undefined], [{ image: 0, x: 0, y: 0 }], 0, 0, 1, false, true), /missing/);
  } finally { env.restore(); }
});

test('native PNG gamma option belongs only to opted-in Pack1 map sprites', async () => {
  const env = createSoftwareCanvas(ROOT);
  try {
    const r = new Renderer(env.createCanvas(240, 400)), calls = [];
    r.loadImage = async (url, format, opts) => {
      calls.push({ url, opts }); return env.createCanvas(1, 1);
    };
    const map = { background: { url: 'bg', format: 'png' }, mapW: 240, mapH: 296,
      sprites: [{ images: [{ url: 'sprite', format: 'png' }], parts: [], x: 0, y: 0 }], markers: [] };
    for (const native of [false, true]) {
      calls.length = 0;
      await r.resolveSceneAssets({ map: { ...map, nativePngGamma: native } });
      assert.equal(calls.find(c => c.url === 'sprite').opts.discardGamma, native);
      assert.equal(calls.find(c => c.url === 'bg').opts, undefined, 'Background policy stays unchanged');
    }
  } finally { env.restore(); }
});
