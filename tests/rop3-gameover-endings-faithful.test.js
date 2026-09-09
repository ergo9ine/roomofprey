/** Pack-3 GAME OVER, ENDINGS and CREDITS compared end to end:
 *  - the gameover kinds and their screens (5 states, 81 frames, 1 shared screen)
 *  - the ending write and gallery unlock (op18 / op95, bank _switchEnd @0x9fa78,
 *    readers: gallery grid, percent floor(100*n/360), title continue gate)
 *  - the credits roll (t/T_S slot 7 entry 0, line pitch 15, normalStep 3, fastStep 15,
 *    threshold with heightHan @0xbce8c, 1-frame impulse + 5 bonus, non-skippable, 8 bands)
 *  - the restart carry-over (kg_h 202B in full + coll items 166..169 @0x4e950)
 *  - the title continue (isLoadGDExist @0x4d53c checks kg_h, dg_u, it_e; save-endings flush)
 *
 * READ-ONLY audit: no git commit, no browser runs, never view images.
 * Native binary `.analysis/rop3/native/guest3.arm32` (VA == file offset).
 * All ARM jump tables start at PC+8; addls+4 is the DEFAULT arm, never case 0.
 *
 * Disagreements first and loudly — all three now FIXED (move-back-means lines
 * in section 8):
 *  - D1 FIXED: the adapter mounts the collection QuikSave modal on frame 81
 *    (busy 0x12 width 80 -> step-2 kg_h write -> done 0x13 width 240).
 *  - D2 FIXED: compPercent is recomputed from the live banks at save time
 *    (floor(100*sum/360)); the carried g.compPercent is never the save value.
 *  - D3 FIXED: roP3GameOverDismiss accepts only the step-1 acknowledgement
 *    (em+0x503 = 4); an earlier key is consumed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const P3BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop3', 'native', 'guest3.arm32'));
const WORDS = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop3-gameover-endings-faithful', 'native-words.json'), 'utf8'));

const u32text = (va) => P3BIN.readUInt32LE(va);
const branchTarget = (va) => {
  let off = u32text(va) & 0xffffff;
  if (off & 0x800000) off -= 0x1000000;
  return (va + 8 + off * 4) >>> 0;
};
const SRC = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

const {
  ROP3_GAMEOVER_TIMING,
  ROP3_GAMEOVER_ART,
  ROP3_GAMEOVER_SPRITE,
  ROP3_GAMEOVER_STATE,
  modEndingId,
  createRoP3GameOverState,
  advanceRoP3GameOver,
  roP3GameOverDismiss,
  roP3GameOverRenderFrame,
  roP3GameOverRunToModal,
  validateRoP3GameOverSprite,
  paintRoP3GameOverPlan,
  endingUnlockCascade,
} = await import('../src/render/rop3/gameover.js');

const { parseSpriteRecord3, drawSpriteCell3 } = await import('../src/render/rop3/sprite.js');
const { decodeStaged, makeSoftwareCanvas, changedBox } = await import('./rop2-pixel-oracle.mjs');

const {
  ROP3_CREDITS_ART,
  ROP3_CREDITS_EM,
  ROP3_CREDITS_TIMING,
  ROP3_CREDITS_LCD,
  rop3CreditsThreshold,
  createRoP3CreditsState,
  stepRoP3Credits,
  roP3CreditsKeyPress,
  describeRoP3CreditsDraw,
  validateRoP3CreditsAssets,
} = await import('../src/render/rop3/credits.js');

const {
  PROFILE_SAVE_FIELDS,
  RUN_SAVE_FIELDS,
  ITEM_SAVE_FIELDS,
  PROFILE_SAVE_BYTES,
  RUN_SAVE_BYTES,
  ITEM_SAVE_BYTES,
  RESTART_CARRYOVER_FIELDS,
  COLL_ITEM_MIN,
  COLL_ITEM_MAX,
  isCollItemRop3,
  encodeProfileSave,
  decodeProfileSave,
  encodeRunSave,
  decodeRunSave,
  applyLoad,
} = await import('../src/game/rop3/saves3.js');

const {
  projectProfileSave,
  createRoP3SavesAdapter,
} = await import('../src/ui/rop3/saves.js');

const {
  computeRoP3CompPercent,
  ROP3_COMP_PERCENT_DENOMINATOR,
} = await import('../src/game/rop3/checkpoint3.js');

const {
  createRoP3GameOverAdapter,
  createRoP3CreditsAdapter,
} = await import('../src/ui/rop3/index.js');

const { RoP3GameSession } = await import('../src/game/rop3/vm-rop3.js');
const { ROP3_PACK } = await import('../src/game/registry.js');

/* ========================================================================== */
/* 1. ARM Jump Tables PC+8 Confirmations                                      */
/* ========================================================================== */

test('1.1 ARM jump table: EventMgr_onFunctions @0x4ac58 (PC+8: base 0x4ac88, default @0x4ac84)', () => {
  assert.equal(u32text(0x4ac7c), 0xe350006a, 'cmp r0,#0x6a @0x4ac7c (opcodes 0..106)');
  assert.equal(u32text(0x4ac80), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x4ac80 (table base 0x4ac88 = PC+8)');
  assert.equal(u32text(0x4ac84), 0xea00006e, 'fall-through @0x4ac84 (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x4ac84), 0x4ae44, 'DEFAULT -> @0x4ae44 (yield epilogue)');
  // Key arms for gameover, credits, ending unlock
  assert.equal(branchTarget(0x4ac88 + 18 * 4), 0x4b30c, 'idx 18 -> @0x4b30c (op18 gameover)');
  assert.equal(branchTarget(0x4ac88 + 30 * 4), 0x4b100, 'idx 30 -> @0x4b100 (op30 staff roll / credits)');
  assert.equal(branchTarget(0x4ac88 + 95 * 4), 0x4aebc, 'idx 95 -> @0x4aebc (op95 ending unlock + quicksave)');
});

test('1.2 ARM jump table: GameData_loadDataType @0x4e920 (PC+8: base 0x4e940, default @0x4e93c)', () => {
  assert.equal(u32text(0x4e934), 0xe3540003, 'cmp r4,#3 @0x4e934 (modes 0..3)');
  assert.equal(u32text(0x4e938), 0x908ff104, 'addls pc,pc,r4,lsl#2 @0x4e938 (table base 0x4e940 = PC+8)');
  assert.equal(u32text(0x4e93c), 0xea00001c, 'fall-through @0x4e93c (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x4e93c), 0x4e9b4, 'DEFAULT -> @0x4e9b4 (pop {r4, pc})');
  assert.equal(branchTarget(0x4e940), 0x4e980, 'case 0 -> @0x4e980 (New Game)');
  assert.equal(branchTarget(0x4e944), 0x4e96c, 'case 1 -> @0x4e96c (Continue: full restore)');
  assert.equal(branchTarget(0x4e948), 0x4e950, 'case 2 -> @0x4e950 (Restart: carryover + filter)');
  assert.equal(branchTarget(0x4e94c), 0x4e980, 'case 3 -> @0x4e980 (New Game)');
});

test('1.3 ARM jump table: GameData_saveType @0x4f144 (PC+8: base 0x4f154, default @0x4f150)', () => {
  assert.equal(u32text(0x4f148), 0xe3500004, 'cmp r0,#4 @0x4f148 (types 0..4)');
  assert.equal(u32text(0x4f14c), 0x908ff100, 'addls pc,pc,r0,lsl#2 @0x4f14c (table base 0x4f154 = PC+8)');
  assert.equal(u32text(0x4f150), 0xea000012, 'fall-through @0x4f150 (+4 slot is DEFAULT)');
  assert.equal(branchTarget(0x4f150), 0x4f1a0, 'DEFAULT -> @0x4f1a0 (pop {r4, pc})');
  assert.equal(branchTarget(0x4f154), 0x4f180, 'case 0 -> @0x4f180 (full: incSaveCnt, kg_h, dg_u, it_e)');
  assert.equal(branchTarget(0x4f160), 0x4f170, 'case 3 -> @0x4f170 (kg_h only: collection save -> @0x4e714)');
});

test('1.4 native drawGameOver @0x442a8 uses conditional branches, NOT an addls jump table', () => {
  assert.equal(u32text(0x442ec), 0xe5d72503, 'ldrb r2,[r7,#0x503] @0x442ec (reads state byte em+0x503)');
  assert.equal(u32text(0x442f8), 0xe3580001, 'cmp r8,#1 @0x442f8');
  assert.equal(branchTarget(0x442fc), 0x44460, 'beq @0x44460 (state 1: SPRITES)');
  assert.equal(u32text(0x44300), 0xe3580002, 'cmp r8,#2 @0x44300');
  assert.equal(branchTarget(0x44304), 0x443b4, 'beq @0x443b4 (state 2: FADE_OUT)');
  assert.equal(u32text(0x44308), 0xe1580006, 'cmp r8,r6 @0x44308 (r6=0)');
  assert.equal(branchTarget(0x4430c), 0x44368, 'beq @0x44368 (state 0: FADE_IN)');
  assert.equal(u32text(0x44314), 0xe3510002, 'cmp r1,#2 @0x44314');
  assert.equal(branchTarget(0x44318), 0x44358, 'bgt @0x44358 (states 3/4: black only, no draw)');
});

/* ========================================================================== */
/* 2. Gameover Presentation & Timing (5 States, 81 Frames, 1 Screen)          */
/* ========================================================================== */

test('2.1 native gameover state budgets match port ROP3_GAMEOVER_TIMING', () => {
  assert.equal(u32text(0x443a8), 0xe3a06002, 'mov r6,#2 @0x443a8 (state 0 limit = 2 -> 3 frames)');
  assert.equal(u32text(0x444f8), 0xc3a06002, 'movgt r6,#2 @0x444f8 (state 1 action limit = 2 -> 3 actions)');
  assert.equal(u32text(0x44454), 0xe3a06003, 'mov r6,#3 @0x44454 (state 2 limit = 3 -> 4 frames)');
  assert.deepEqual(Array.from(ROP3_GAMEOVER_TIMING.stateLimits), [2, 2, 3, 0, 0]);
  assert.equal(ROP3_GAMEOVER_TIMING.state0Frames, 3);
  assert.equal(ROP3_GAMEOVER_TIMING.state1Frames, 74, '8 + 33 + 33 = 74 frames');
  assert.equal(ROP3_GAMEOVER_TIMING.state2Frames, 4);
  assert.equal(ROP3_GAMEOVER_TIMING.preModalFrames, 81, '3 + 74 + 4 = 81 frames before QuickSave_OnMsgOpen(1)');
});

test('2.2 native gameover alpha formulas: state0 (100 - 20*counter) and state2 (min(40*counter, 100))', () => {
  assert.equal(u32text(0x44374), 0xe3e0c013, 'mvn r12,#0x13 @0x44374 (-20)');
  assert.equal(u32text(0x44390), 0xe28cc064, 'add r12,r12,#0x64 @0x44390 (+100)');
  assert.equal(u32text(0x443d0), 0xe3a01028, 'mov r1,#0x28 @0x443d0 (40)');
  assert.equal(u32text(0x44424), 0xe35c0064, 'cmp r12,#0x64 @0x44424');
  assert.equal(u32text(0x44428), 0xa3a0c064, 'movge r12,#0x64 @0x44428 (clamp to 100)');
  assert.equal(ROP3_GAMEOVER_TIMING.state0Alpha(0), 100);
  assert.equal(ROP3_GAMEOVER_TIMING.state0Alpha(1), 80);
  assert.equal(ROP3_GAMEOVER_TIMING.state0Alpha(2), 60);
  assert.equal(ROP3_GAMEOVER_TIMING.state2Alpha(0), 0);
  assert.equal(ROP3_GAMEOVER_TIMING.state2Alpha(1), 40);
  assert.equal(ROP3_GAMEOVER_TIMING.state2Alpha(2), 80);
  assert.equal(ROP3_GAMEOVER_TIMING.state2Alpha(3), 100);
});

test('2.3 native gameover draws one screen for all ids: strip i/IMG_GO_GRA + sprite s/SPR_GOV, NO title card', () => {
  assert.equal(u32text(0x44178), 0xe1db90b2, 'ldrh sb,[fp,#2] @0x44178 (strip width 18)');
  assert.equal(u32text(0x441e0), 0xe3a0207f, 'mov r2,#0x7f @0x441e0 (alpha 127)');
  assert.equal(ROP3_GAMEOVER_ART.strip.name, 'i/IMG_GO_GRA');
  assert.equal(ROP3_GAMEOVER_ART.strip.width, 18);
  assert.equal(ROP3_GAMEOVER_ART.strip.height, 137);
  assert.equal(ROP3_GAMEOVER_ART.sprite.definition, 's/SPR_GOV');
  assert.equal(ROP3_GAMEOVER_ART.sprite.container, 'i/MGR_GOV');
  assert.equal(ROP3_GAMEOVER_ART.drawFlags, 0x12);
  assert.deepEqual(Array.from(ROP3_GAMEOVER_SPRITE.cells), [8, 33, 33]);
  assert.deepEqual(Array.from(ROP3_GAMEOVER_SPRITE.maxFrames), [7, 32, 32]);
  // Proven via runToModal: all drawn frames carry no title card op
  const run = roP3GameOverRunToModal({ endingRaw: 5 });
  assert.equal(run.totalFrames, 81);
  for (const f of run.frames) {
    assert.equal(f.draws.some((d) => d.kind === 'text' || d.kind === 'title'), false,
      'native gameover draws no ending title text');
  }
});

/* -- [P3-C36] the s/SPR_GOV / i/MGR_GOV blit ------------------------------- */

function loadGovAssets() {
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/manifest.json'), 'utf8'));
  const spritesJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/assets3/sprites.json'), 'utf8'));
  const images = new Map(manifest.images.map((img) => [img.id, img]));
  const records = new Map(manifest.records.map((record) => [record.name, record]));
  const childImages = (name) => (records.get(name).imageIds || []).map((id) => {
    const img = images.get(id);
    return { ...decodeStaged(img.src), __id: img.src };
  });
  const raw = spritesJson.sprites.find((s) => s.name === 's/SPR_GOV' && s.payloadHex);
  const rec = parseSpriteRecord3(
    Uint8Array.from(String(raw.payloadHex).match(/../g), (h) => Number.parseInt(h, 16)), 's/SPR_GOV');
  return {
    strip: decodeStaged(images.get(records.get('i/IMG_GO_GRA').imageIds[0]).src),
    rec,
    kids: childImages('i/MGR_GOV'),
  };
}

test('2.4 [P3-C36] states 1-2 blit s/SPR_GOV (SP_drawSprite) at live CX/CY, flags 0x12, BEFORE drawGra', () => {
  assert.equal(u32text(0x4395c), 0xeb012045, 'bl SP_loadSpResS @0x4395c');
  assert.equal(branchTarget(0x4395c), 0x8ba78, 'SP_loadSpResS');
  assert.equal(P3BIN.toString('latin1', 0x9fe10, 0x9fe19), 's/SPR_GOV');
  assert.equal(P3BIN.toString('latin1', 0x9fe20, 0x9fe29), 'i/MGR_GOV');
  assert.equal(u32text(0x44484), 0xe1d5c4f8, 'state 1 CX = ldrsh [lcdG,#0x48] @0x44484');
  assert.equal(u32text(0x44494), 0xe1d5e4fa, 'state 1 CY = ldrsh [lcdG,#0x4a] @0x44494');
  assert.equal(u32text(0x44498), 0xe3a0c012, 'state 1 flags = 0x12 @0x44498');
  assert.equal(branchTarget(0x444a4), 0x8af58, 'state 1 SP_drawSprite @0x444a4');
  assert.equal(branchTarget(0x444b0), 0x4414c, 'state 1 drawGra after the sprite @0x444b0');
  assert.equal(u32text(0x443bc), 0xe1a02008, 'state 2 action = state byte @0x443bc');
  assert.equal(u32text(0x443d8), 0xe1d534f8, 'state 2 CX @0x443d8');
  assert.equal(u32text(0x443e4), 0xe1d5c4fa, 'state 2 CY @0x443e4');
  assert.equal(u32text(0x443f8), 0xe3a0c012, 'state 2 flags 0x12 @0x443f8');
  assert.equal(branchTarget(0x44400), 0x8af58, 'state 2 SP_drawSprite @0x44400');
  assert.equal(branchTarget(0x44414), 0x4414c, 'state 2 drawGra after the sprite @0x44414');
  assert.ok(0x444a4 < 0x444b0 && 0x44400 < 0x44414, 'straight-line order: sprite before drawGra');

  const art = loadGovAssets();
  assert.deepEqual(art.kids.map((k) => [k.width, k.height]), [[63, 142], [2, 10], [119, 25]],
    'i/MGR_GOV children in manifest order');
  const assets = { banks: { 'i/IMG_GO_GRA': art.strip }, sprites: { GOV: art.rec }, spriteImages: { GOV: art.kids } };
  const run = roP3GameOverRunToModal({ endingRaw: 13 });
  let spriteOps = 0;
  let state1Parts = 0;
  let state2Parts = 0;
  for (const plan of run.frames) {
    const audit = paintRoP3GameOverPlan(makeSoftwareCanvas(240, 400).ctx, plan, assets);
    const sprites = audit.ops.filter((o) => o.kind === 'sprite');
    const stripAt = audit.ops.findIndex((o) => o.kind === 'gm-strip');
    if (plan.state === 1 || plan.state === 2) {
      assert.equal(sprites.length, 1, `state ${plan.state} frame draws exactly one sprite op`);
      const at = audit.ops.findIndex((o) => o.kind === 'sprite');
      assert.ok(at < stripAt, 'sprite op precedes the drawGra strip');
    } else {
      assert.equal(sprites.length, 0, 'state 0 draws no sprite op');
    }
    for (const o of sprites) {
      spriteOps += 1;
      const want = drawSpriteCell3(art.rec, [{ children: art.kids }],
        { action: o.action, dir: 0, cell: o.cell, x: 120, y: 200, flags: 0x12 });
      assert.equal(o.parts, want.parts.length, `action ${o.action} cell ${o.cell} parts`);
      if (plan.state === 1) state1Parts += o.parts; else state2Parts += o.parts;
    }
  }
  assert.equal(spriteOps, 78, '74 state-1 + 4 state-2 blits');
  assert.equal(state1Parts, 177, 'state 1 total parts');
  assert.equal(state2Parts, 12, 'state 2 total parts break');

  const frameFor = (state, action, cell) => {
    const s = createRoP3GameOverState(13);
    s.state = state; s.spriteAction = action; s.spriteCell = cell; s.counter = 0;
    return roP3GameOverRenderFrame(s, {});
  };
  const diffBox = (plan, region) => {
    const a = makeSoftwareCanvas(240, 400);
    const b = makeSoftwareCanvas(240, 400);
    paintRoP3GameOverPlan(a.ctx, plan, assets);
    paintRoP3GameOverPlan(b.ctx, { ...plan, draws: plan.draws.filter((d) => d.kind !== 'sprite') }, assets);
    const box = changedBox(a.px, b.px, 240, 400);
    assert.ok(box, 'the sprite blit changes pixels');
    assert.ok(box[0] >= region[0] && box[1] >= region[1]
      && box[0] + box[2] <= region[0] + region[2] && box[1] + box[3] <= region[1] + region[3],
      `sprite box ${JSON.stringify(box)} inside ${JSON.stringify(region)}`);
    return box;
  };
  const box07 = diffBox(frameFor(1, 0, 7), [72, 78, 63, 142]);
  assert.ok(box07[1] + box07[3] > 189, 'action0/cell7 reaches below the strip (rows 189..219)');
  const box11 = diffBox(frameFor(1, 1, 1), [59, 78, 119, 143]);
  assert.ok(box11[1] + box11[3] > 189, 'action1/cell1 reaches below the strip');
});

test('2.5 [P3-C36] missing i/MGR_GOV throws before any canvas write', () => {
  const art = loadGovAssets();
  const s = createRoP3GameOverState(13);
  s.state = 1; s.spriteAction = 0; s.spriteCell = 7;
  const plan = roP3GameOverRenderFrame(s, {});
  const log = [];
  const ctx = {
    globalAlpha: 1,
    fillStyle: '#000000',
    save() { log.push('save'); },
    restore() { log.push('restore'); },
    fillRect() { log.push('fillRect'); },
    drawImage() { log.push('drawImage'); },
  };
  assert.throws(() => paintRoP3GameOverPlan(ctx, plan, { banks: { 'i/IMG_GO_GRA': art.strip }, sprites: { GOV: art.rec } }),
    /i\/MGR_GOV missing/);
  assert.deepEqual(log, [], 'no canvas write before the fail-closed throw');
});

test('2.6 [P3-C36] the drawGra strip is the GM_DrawEffect 565 blending leaf: every state-1 frame is word-exact vs the ORIGINAL', () => {
  // EventMgr_drawGra @0x4414c: per tile GM_DrawEffect @0x44240 (flip 0x10, angle 0, 100/100, blend 0,
  // alpha 0x7f, sel 5, anchor 9) -> GM_DrawEffectClip: alpha != 0xff -> GM_DrawImageBlendingRotateClip.
  assert.equal(u32text(0x441c8), 0xe1a06004, 'mov r6,r4 (= 0) @0x441c8');
  assert.equal(u32text(0x441cc), 0xe3a08064, 'mov r8,#0x64 (scale 100) @0x441cc');
  assert.equal(u32text(0x441d8), 0xe3a01010, 'mov r1,#0x10 (flip) @0x441d8');
  assert.equal(u32text(0x441e4), 0xe3a03005, 'mov r3,#5 (sel) @0x441e4');
  assert.equal(u32text(0x441e8), 0xe3a01009, 'mov r1,#9 (anchor) @0x441e8');
  assert.equal(u32text(0x441ec), 0xe58d6018, 'str r6,[sp,#0x18] (angle 0) @0x441ec');
  assert.equal(u32text(0x441f8), 0xe58d6024, 'str r6,[sp,#0x24] (blend 0) @0x441f8');
  assert.equal(u32text(0x441fc), 0xe58d2028, 'str r2,[sp,#0x28] (alpha 0x7f) @0x441fc');
  assert.equal(branchTarget(0x44240), 0x5bfd0, 'bl GM_DrawEffect @0x44240');
  assert.equal(u32text(0x5bde0), 0x035200ff, 'GM_DrawEffectClip: cmpeq alpha,#0xff @0x5bde0');
  assert.equal(branchTarget(0x5bf70), 0x5b27c, 'b GM_DrawImageBlendingRotateClip @0x5bf70');

  // tools/rop-audit/rop3-closeup-gameover-cpu.py --gameover: the ORIGINAL EventMgr_loadGameOver +
  // EventMgr_drawGameOver per frame on a real 565 LCD (every drawing callee executed).
  const fx = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop3-gameover-endings-faithful', 'gov-native-pixels.json'), 'utf8'));
  const sha = (buf) => createHash('sha256').update(buf).digest('hex');
  assert.equal(sha(P3BIN), fx.binary_sha256, 'the vectors come from this guest');
  const art = loadGovAssets();
  const assets = { banks: { 'i/IMG_GO_GRA': art.strip }, sprites: { GOV: art.rec }, spriteImages: { GOV: art.kids } };
  const run = roP3GameOverRunToModal({ endingRaw: 13 });
  assert.equal(fx.frames.length, run.frames.length, 'the original draws the same 81 frames');
  const [W, H] = fx.lcd;
  const bad = [];
  let state1 = 0;
  run.frames.forEach((plan, k) => {
    const n = fx.frames[k];
    assert.deepEqual([plan.state, plan.spriteCell], [n.state, n.cell], `frame ${k} state / sprite cell`);
    const strips = plan.draws.filter((d) => d.kind === 'gm-strip');
    assert.deepEqual(strips.map((d) => d.x), n.strip.xs, `frame ${k} strip tiles`);
    for (const d of strips) {
      assert.deepEqual([d.y, d.flip, d.angle, ...d.scale, d.gray, d.alpha255, d.mode, d.anchor],
        [n.strip.y, n.strip.flip, n.strip.angle, n.strip.scaleX, n.strip.scaleY, n.strip.blend, n.strip.alpha, n.strip.sel, n.strip.anchor]);
    }
    assert.equal(n.strip.leaf, 'GM_DrawImageBlendingRotateClip', 'the strip reached the 565 blending leaf');
    // States 0/2 add the DM_FillRectAlphaRGB fade (@0x443a0) over the frame — a separate arm.
    if (plan.state !== 1) return;
    state1 += 1;
    const c = makeSoftwareCanvas(W, H);
    paintRoP3GameOverPlan(c.ctx, plan, assets);
    const out = Buffer.alloc(W * H * 2);
    for (let i = 0; i < W * H; i += 1) out.writeUInt16LE(((c.px[i * 4] >> 3) << 11) | ((c.px[i * 4 + 1] >> 2) << 5) | (c.px[i * 4 + 2] >> 3), i * 2);
    if (sha(out) !== n.sha256) bad.push(`f${k} a${plan.spriteAction} c${plan.spriteCell}`);
  });
  assert.equal(state1, 74, 'all 74 state-1 frames compared');
  assert.deepEqual(bad, [], 'state-1 frames (GOV sprite under the strip) that differ from the original');
});

/* ========================================================================== */
/* 3. Gameover Teardown & Script Resume (Pure Teardown, NO Rewind)            */
/* ========================================================================== */

test('3.1 native freeGameOver @0x43548: 0xFF sentinel + resource frees, NO loader call', () => {
  assert.equal(u32text(0x43564), 0xe3e02000, 'mvn r2,#0 @0x43564 (-1, 0xFF)');
  assert.equal(u32text(0x43568), 0xe5c32503, 'strb r2,[r3,#0x503] @0x43568 (em+0x503 := 0xFF)');
  assert.equal(branchTarget(0x4356c), 0x8b3ac, 'bl SP_freeSprite @0x4356c');
  assert.equal(branchTarget(0x43578), 0x5c088, 'bl GM_FreeImage @0x43578');
  assert.equal(branchTarget(0x43580), 0x967f8, 'b @0x967f8 (generic helper, NOT a map loader)');
  assert.equal(u32text(0x4194c), 0xe12fff1e, 'initTimeGameOver @0x4194c is bx lr (no-op)');
});

test('3.2 port resolveGameOver resumes chunk tail in same scene with NO reload', () => {
  const map = {
    id: 10, imageId: 0, doors: [],
    conditions: { count: 2, chunks: [{ id: 0, position: 0, length: 0, hex: '' }, { id: 1, position: 0, length: 1, hex: '00' }] },
    functions: { count: 1, chunks: [{ id: 0, position: 0, length: 4, hex: '12050601' }] }, // op18 id 5, then op6 X
    strings: { count: 0, entries: [] },
  };
  const s = new RoP3GameSession({
    maps: [map], sprites: [], imageDimensions: new Map([[0, { w: 240, h: 400 }]]),
    gamePack: ROP3_PACK, clearCount: 0, endSections: new Array(30).fill(3),
  });
  s.enterMap(10);
  s.dispatchEvent(255, 1);
  assert.equal(s.wait, 'gameover', 'op18 parks the gameover wait');
  assert.equal(s.game.flashlight, false, 'tail op6 has not executed');
  s.resolveGameOver();
  assert.equal(s.wait, null, 'wait cleared');
  assert.equal(s.mapId, 10, 'mapId unchanged (NO enterMap reload)');
  assert.equal(s.game.flashlight, true, 'chunk tail op6 executed upon resume');
  assert.ok(s.effects.some((e) => e.type === 'gameoverResolve' && e.via === 'freeGameOver'));
});

/* ========================================================================== */
/* 4. op18 and op95 Ending Write                                              */
/* ========================================================================== */

test('4.1 native op18 @0x4b30c: signed arg % 100, quotient discarded, setSwitchEndOn then loadGameOver', () => {
  assert.equal(u32text(0x4b32c), 0xe1d630de, 'ldrsb r3,[r6,#0xe] @0x4b32c (signed operand byte)');
  assert.equal(u32text(0x4b34c), 0xe20330ff, 'and r3,r3,#0xff @0x4b34c (reduced u8 id)');
  assert.equal(u32text(0x4b354), 0xe5c63505, 'strb r3,[r6,#0x505] @0x4b354 (write-only em+0x505)');
  assert.equal(branchTarget(0x4b358), 0x4f458, 'bl GameData_setSwitchEndOn @0x4b358');
  assert.equal(branchTarget(0x4b35c), 0x43914, 'bl EventMgr_loadGameOver @0x4b35c');
  assert.equal(modEndingId(5), 5);
  assert.equal(modEndingId(105), 5);
  assert.equal(modEndingId(137), 237, 'signed 137 -> -119 -> -119%100 = -19 -> &0xff = 237');
});

test('4.2 native setSwitchEndOn @0x4f458: guard 0x1d, bit set, mission 4/5/0xe + clearCnt cascade', () => {
  assert.equal(u32text(0x4f45c), 0xe350001d, 'cmp r0,#0x1d @0x4f45c (guard id 0..29)');
  assert.equal(branchTarget(0x4f484), 0x4c6a4, 'bl GameData_setBitSwitch @0x4f484');
  assert.equal(branchTarget(0x4f48c), 0x6a730, 'bl ItemData_getEndSection @0x4f48c');
  // Cascade
  assert.equal(u32text(0x4f4c8), 0xe3a00004, 'mov r0,#4 @0x4f4c8 (sec 0 -> mission 4)');
  assert.equal(branchTarget(0x4f4d4), 0x4eda4, 'bl setMissionSwitch @0x4f4d4');
  assert.equal(u32text(0x4f4d8), 0xe3a00005, 'mov r0,#5 @0x4f4d8 (sec 1 -> mission 5)');
  assert.equal(branchTarget(0x4f4e0), 0x4eda4, 'bl setMissionSwitch @0x4f4e0');
  assert.equal(u32text(0x4f4b0), 0xe3a0000e, 'mov r0,#0xe @0x4f4b0 (sec 2 -> mission 0xe)');
  assert.equal(branchTarget(0x4f4b8), 0x4eda4, 'bl setMissionSwitch @0x4f4b8');
  assert.equal(branchTarget(0x4f4c4), 0x4d4a4, 'b setClearCnt(1) @0x4f4c4');

  // Port matches cascade
  assert.deepEqual(endingUnlockCascade(0, () => 0), { id: 0, valid: true, missionSwitch: 4, clearCnt: false });
  assert.deepEqual(endingUnlockCascade(1, () => 1), { id: 1, valid: true, missionSwitch: 5, clearCnt: false });
  assert.deepEqual(endingUnlockCascade(2, () => 2), { id: 2, valid: true, missionSwitch: 0xe, clearCnt: true });
  assert.deepEqual(endingUnlockCascade(3, () => 3), { id: 3, valid: true, missionSwitch: null, clearCnt: false });
  assert.deepEqual(endingUnlockCascade(30, () => 0), { id: 30, valid: false, missionSwitch: null, clearCnt: false });
});

test('4.3 bit math in setBitSwitch @0x4c6a4: byte = id>>3, bit = id&7, mask = 1<<bit', () => {
  assert.equal(u32text(0x4c6b0), 0xe1a031c3, 'asr r3,r3,#3 @0x4c6b0 (byte = id >> 3)');
  assert.equal(u32text(0x4c6fc), 0xe2011007, 'and r1,r1,#7 @0x4c6fc (bit = id & 7)');
  assert.equal(u32text(0x4c704), 0xe1842c12, 'orr r2,r4,r2,lsl ... @0x4c704 (1 << bit)');
});

/* ========================================================================== */
/* 5. Ending Readers: Gallery Grid, Percent, and Title Continue Gate          */
/* ========================================================================== */

test('5.1 getSwitchEnd @0x4ce30 reads _switchEnd @0x9fa78 via getBitSwitch @0x4c674', () => {
  assert.equal(u32text(0x4ce40), 0xe7930002, 'ldr r0,[r3,r2] @0x4ce40 (r2=0x45c _switchEnd @0x9fa78)');
  assert.equal(branchTarget(0x4ce44), 0x4c674, 'b GameData_getBitSwitch @0x4c674');
  assert.equal(u32text(0x4c688), 0xe7d001c2, 'ldrb r0,[r0, r2, asr #3] @0x4c688 (byte = id >> 3)');
  assert.equal(u32text(0x4c690), 0xe2011007, 'and r1,r1,#7 @0x4c690 (bit = id & 7)');
  assert.equal(u32text(0x4c698), 0xe1a00350, 'asr r0,r0,r3 @0x4c698 (shift bit down)');
  assert.equal(u32text(0x4c69c), 0xe2000001, 'and r0,r0,#1 @0x4c69c (mask 1)');
});

test('5.2 getOpenEndCnt @0x4ce50 loops exactly 0..29; EndingMenu @0x8c754 count is 30', () => {
  assert.equal(u32text(0x4ce90), 0xe352041e, 'cmp r2,#0x1e, 8 @0x4ce90 (0x1e = 30 endings)');
  assert.equal(u32text(0x8c734), 0xe3a0301e, 'mov r3,#0x1e @0x8c734 (EndingMenu 30 items)');
  assert.equal(branchTarget(0x8cf04), 0x4ce30, 'bl getSwitchEnd @0x8cf04');
  assert.equal(ROP3_PACK.endings.count, 30);
  assert.equal(ROP3_PACK.endings.maxId, 29);
  assert.equal(ROP3_PACK.endings.bankBytes, 4);
});

test('5.3 CollMain_checkCompPercent @0x8dd94 computes floor(100 * sum / 360)', () => {
  assert.equal(u32text(0x8ddac), 0xe3a03f5a, 'mov r3,#0x168 @0x8ddac (denominator = 360)');
  assert.equal(branchTarget(0x8ddec), 0x4ce50, 'bl getOpenEndCnt @0x8ddec');
  assert.equal(u32text(0x8de3c), 0xe3a00064, 'mov r0,#0x64 @0x8de3c (multiplier = 100)');
  assert.equal(branchTarget(0x8de58), 0x9bae8, 'bl __aeabi_idiv @0x8de58');
  assert.equal(u32text(0x8de60), 0xe5c90000, 'strb r0,[r9] @0x8de60 (stores at kg_h+0x04 _iCompPercent)');
  assert.equal(branchTarget(0x4e774), 0x8dd94, 'bl checkCompPercent @0x4e774 from saveKGameData');
});

test('5.4 title continue gate: isLoadGDExist @0x4d53c probes kg_h, dg_u, it_e', () => {
  assert.equal(branchTarget(0x4d550), 0x2ec58, 'bl MX_sdGetSize on kg_h @0x4d550');
  assert.equal(branchTarget(0x4d560), 0x2ec58, 'bl MX_sdGetSize on dg_u @0x4d560');
  assert.equal(branchTarget(0x4d580), 0x2ec58, 'bl MX_sdGetSize on it_e @0x4d580');
  assert.equal(branchTarget(0x4e9b8), 0x4d53c, 'bl isLoadGDExist @0x4e9b8 from loadDataType');
});

/* ========================================================================== */
/* 6. Credits Roll: Text, Scroll, Timing, Skip, and Return                    */
/* ========================================================================== */

test('6.1 op30 @0x4b100 calls stopSkip + loadStaff; text is t/T_S slot 7 entry 0 (838B)', () => {
  assert.equal(branchTarget(0x4b100), 0x4187c, 'bl EventMgr_stopSkip @0x4b100');
  assert.equal(branchTarget(0x4b104), 0x4637c, 'bl EventMgr_loadStaff @0x4b104');
  assert.equal(u32text(0x4639c), 0xe5c435c9, 'strb r3,[r4,#0x5c9] @0x4639c (em+0x5c9 := 1 active)');
  assert.equal(u32text(0x463a0), 0xe3a00007, 'mov r0,#7 @0x463a0 (slot 7 = t/T_S)');
  assert.equal(branchTarget(0x463b0), 0x8f41c, 'bl Text_getText(7, 0) @0x463b0');
  assert.equal(ROP3_CREDITS_ART.textBank, 't/T_S');
  assert.equal(ROP3_CREDITS_ART.textSlot, 7);
  assert.equal(ROP3_CREDITS_ART.entry, 0);
  assert.equal(ROP3_CREDITS_ART.nativeBytes, 831);
});

test('6.2 credits scroll metrics: normalStep 3, fastStep 15, scrollY0 400, bandHeight 26', () => {
  assert.equal(u32text(0x463b8), 0xe3a0100f, 'mov r1,#0x0f @0x463b8 (fastStep = 15)');
  assert.equal(u32text(0x463bc), 0xe5c415cb, 'strb r1,[r4,#0x5cb] @0x463bc');
  assert.equal(u32text(0x463d0), 0xe3a02003, 'mov r2,#3 @0x463d0 (currentStep = 3)');
  assert.equal(u32text(0x463d4), 0xe5c425cc, 'strb r2,[r4,#0x5cc] @0x463d4');
  assert.equal(u32text(0x463dc), 0xe5c425ca, 'strb r2,[r4,#0x5ca] @0x463dc (normalStep = 3)');
  assert.equal(u32text(0x463d8), 0xe18410b3, 'strh r1,[r4,#0x5ce] @0x463d8 (scrollY = 400)');
  assert.equal(u32text(0x4617c), 0xe0cb2b93, 'umull @0x4617c (/ 15)');
  assert.equal(ROP3_CREDITS_TIMING.normalStep, 3);
  assert.equal(ROP3_CREDITS_TIMING.fastStep, 15);
  assert.equal(ROP3_CREDITS_TIMING.scrollY0, 400);
  assert.equal(ROP3_CREDITS_TIMING.bandHeight, 26);
  assert.equal(ROP3_CREDITS_TIMING.lineStride, 16); // HF_DrawTextAnchorH2 @0x67d78: HEIGHT_HAN(11)+5=16
});

test('6.3 threshold formula floor((heightHan*L + 400 + 5*(L-1))/3) with heightHan @0xbce8c (11)', () => {
  assert.equal(u32text(0x46410), 0xe1d300d0, 'ldrsb r0,[r3] @0x46410 (reads byte @0xbce8c = 11)');
  assert.equal(branchTarget(0x463f4), 0x63250, 'bl @0x63250 (calculates threshold)');
  assert.equal(ROP3_CREDITS_TIMING.heightHan, 11);
  assert.equal(ROP3_CREDITS_TIMING.heightHanGlobal, 0xbce8c);
  // Test formula for arbitrary L: floor((11*L + 400 + 5*(L-1))/3)
  assert.equal(rop3CreditsThreshold(10), Math.floor((11 * 10 + 400 + 5 * 9) / 3));
  assert.equal(rop3CreditsThreshold(50), Math.floor((11 * 50 + 400 + 5 * 49) / 3));
});

test('6.4 keyStaff @0x41858 sets currentStep:=15; drawStaff resets to 3 + adds 5 progress; movieSkip has NO staff arm', () => {
  assert.equal(u32text(0x41868), 0xe5d235cb, 'ldrb r3,[r2,#0x5cb] @0x41868 (fastStep = 15)');
  assert.equal(u32text(0x4186c), 0xe5c235cc, 'strb r3,[r2,#0x5cc] @0x4186c (currentStep := 15)');
  assert.equal(u32text(0x46350), 0xe5c635cc, 'strb r3,[r6,#0x5cc] @0x46350 (reset to normalStep 3)');
  assert.equal(u32text(0x46360), 0xe0803003, 'add r3,r0,r3 @0x46360 (progress += 5)');
  assert.equal(u32text(0x46204), 0xe2822001, 'add r2,r2,#1 @0x46204 (normal: progress += 1)');

  // Behavioural proof
  let st = createRoP3CreditsState({ text: 'Line 1;Line 2;Line 3', lineCount: 3 });
  assert.equal(st.step, 3);
  st = roP3CreditsKeyPress(st).state;
  assert.equal(st.step, 15, 'keypress sets step 15');
  st = stepRoP3Credits(st).state;
  assert.equal(st.step, 3, 'step resets to 3');
  assert.equal(st.progress, 5, 'fast frame adds 5 progress');
  st = stepRoP3Credits(st).state;
  assert.equal(st.progress, 6, 'normal frame adds 1 progress');
});

test('6.5 credits presentation: 8 bands (top 100/90/80/70, bottom 50/60/70/80) and freeStaff @0x46120 unblocks slot 30', () => {
  assert.deepEqual(Array.from(ROP3_CREDITS_TIMING.bandTopYs), [0, 26, 52, 78]);
  assert.deepEqual(Array.from(ROP3_CREDITS_TIMING.bandTopAlphas), [100, 90, 80, 70]);
  assert.deepEqual(Array.from(ROP3_CREDITS_TIMING.bandBottomYs), [296, 322, 348, 374]);
  assert.deepEqual(Array.from(ROP3_CREDITS_TIMING.bandBottomAlphas), [50, 60, 70, 80]);

  // freeStaff @0x46120
  assert.equal(u32text(0x46138), 0xe3a02000, 'mov r2,#0 @0x46138');
  assert.equal(u32text(0x46140), 0xe5c325c9, 'strb r2,[r3,#0x5c9] @0x46140 (active := 0)');

  // tickMovie slot 30 @0x4a028
  assert.equal(u32text(0x4a028), 0xe5d335c9, 'ldrb r3,[r3,#0x5c9] @0x4a028');
  assert.equal(u32text(0x4a02c), 0xe3530000, 'cmp r3,#0 @0x4a02c');
});

/* ========================================================================== */
/* 7. Restart Carry-Over & Title Continue                                     */
/* ========================================================================== */

test('7.1 restart carry-over @0x4e950: carries kg_h in full, wipes dg_u, filters it_e coll items 166..169', () => {
  assert.equal(branchTarget(0x4e950), 0x4dcb8, 'loadKGameData @0x4e950 (all 202B of kg_h)');
  assert.equal(branchTarget(0x4e954), 0x4d87c, 'initDGameData @0x4e954 (wipes run state)');
  assert.equal(branchTarget(0x4e958), 0x4dc50, 'loadItemData @0x4e958');
  assert.equal(branchTarget(0x4e95c), 0x4d5a4, 'initItemData @0x4e95c');
  assert.equal(PROFILE_SAVE_BYTES, 202);
  assert.equal(RUN_SAVE_BYTES, 1099);
  assert.equal(ITEM_SAVE_BYTES, 32);
  assert.equal(RESTART_CARRYOVER_FIELDS.length, 18);
  assert.ok(RESTART_CARRYOVER_FIELDS.includes('endSwitchBytes'));
  assert.ok(RESTART_CARRYOVER_FIELDS.includes('missionSwitchBytes'));
  assert.ok(RESTART_CARRYOVER_FIELDS.includes('profileSwitchBytes'));
  assert.equal(COLL_ITEM_MIN, 166);
  assert.equal(COLL_ITEM_MAX, 169);
  assert.equal(isCollItemRop3(166), true);
  assert.equal(isCollItemRop3(167), true);
  assert.equal(isCollItemRop3(168), true);
  assert.equal(isCollItemRop3(169), true);
  assert.equal(isCollItemRop3(165), false);
  assert.equal(isCollItemRop3(170), false);
});

test('7.2 continue full restore @0x4e96c restores kg_h, dg_u, it_e without wipe or filter', () => {
  assert.equal(branchTarget(0x4e96c), 0x4dcb8, 'loadKGameData @0x4e96c');
  assert.equal(branchTarget(0x4e974), 0x4dea0, 'loadDGameData(1) @0x4e974');
  assert.equal(branchTarget(0x4e97c), 0x4dc50, 'loadItemData @0x4e97c');
});

/* ========================================================================== */
/* 8. DEFECTS Pinned Green (Port Wrong Today; Fix Means X)                    */
/* ========================================================================== */

test('D1 FIXED: gameover adapter mounts the collection QuikSave modal on frame 81 (busy 0x12 w=80 -> done 0x13 w=240)', () => {
  // Native: at frame 81 drawGameOver calls QuickSave_OnMsgOpen(1) @0x4452c
  // entering state 3. The modal displays busy msg 0x12 (t/T_SYS, w=80),
  // writes kg_h at step 2 (saveType(3) @0x4f170), then displays done 0x13
  // (w=240). The step-1 key writes em+0x503 = 4.
  const events = [];
  let saves = 0;
  const content = { textBanks: { 't/T_SYS': { entries: { 0x12: '컬렉션 저장중', 0x13: '컬렉션 저장완료' } } } };
  const adapter = createRoP3GameOverAdapter({
    content: () => content,
    session: {
      gameoverId: () => 5,
      gameoverWait: () => ({ release: () => true }),
      gameoverFlushEndings: () => events.push('flush'),
      gameoverResolve: () => events.push('resolve'),
      gameoverCollectionSave: () => { saves += 1; return true; },
    },
  });
  adapter.mount({ endingId: 5 });
  for (let f = 0; f < 81; f += 1) adapter.tick(50);
  assert.equal(adapter.status().state, ROP3_GAMEOVER_STATE.SAVE_WAIT, 'reached state 3 at frame 81');
  assert.equal(adapter.status().modalMsgId, 0x12, 'busy notice 0x12 is mounted by the adapter');
  assert.equal(adapter.status().modalWidth, 0x50, 'busy width 80 (@0x531a4)');
  assert.equal(saves, 0, 'no write before the modal step 2');
  // An early key is consumed by the modal (D3), never a dismissal.
  assert.equal(adapter.handleKey('OK'), 'inert', 'pre-done key is consumed');
  assert.equal(saves, 0, 'still no write');
  // Step 3 -> 2 -> 1: the write lands at step 2 and swaps to the done notice.
  for (let f = 0; f < 3; f += 1) adapter.tick(50);
  assert.equal(adapter.status().modalMsgId, 0x13, 'done notice 0x13 after the write');
  assert.equal(adapter.status().modalWidth, 240, 'done width 240 ([lcd+0x4c] @0x53298)');
  assert.equal(saves, 1, 'exactly one kg_h collection write');
  // The step-1 acknowledgement now dismisses and transitions to state 4 (FREE).
  assert.equal(adapter.handleKey('OK'), 'accepted', 'step-1 ack writes em+0x503 = 4');
  // S17-02: state 4 teardown frame is painted under wait; release occurs on following tick
  adapter.tick(50);
  assert.equal(adapter.status().freed, false, 'state 4 teardown frame owns its frame under wait');
  assert.equal(adapter.status().drawState, 4, 'drawState is 4 (dismiss)');
  adapter.tick(50);
  assert.equal(adapter.status().freed, true, 'freeGameOver teardown ran on following tick');
  assert.deepEqual(events, ['flush', 'resolve'], 'flush + resolve on teardown');
  // move back means: the adapter ignores the 'modal-open' event again (state 3
  // is a black screen, no 0x12/0x13, first tap dismisses) — D1 back.
});

test('D2 FIXED: compPercent is recomputed from the live banks at save time (floor(100*sum/360))', () => {
  // Native: GameData_saveKGameData @0x4e714 calls CollMain_checkCompPercent
  // @0x8dd94 at @0x4e774 immediately before saving kg_h:
  //   floor(100 * (profile(100) + keyword(210) + ending(30) + mission(20)) / 360)
  // The four bounds sum to the 360 denominator (@0x8ddac); a stored cell is
  // never consulted.
  assert.equal(ROP3_COMP_PERCENT_DENOMINATOR, 360);

  // Synthetic bank: 100 profile slots + 60 keyword slots + 1 ending = 161
  // -> floor(100*161/360) = 44.
  const g = {
    compPercent: 0, // a stale carried cell that MUST NOT be read
    swProfileBytes: new Array(26).fill(0xff), // all 100 profile slots nonzero
    swKeywordBytes: new Array(53).fill(0),
    swMissionBytes: [0, 0, 0],
  };
  for (let i = 0; i < 15; i += 1) g.swKeywordBytes[i] = 0xff; // 60 keyword slots
  const profile = { endings: [0x08, 0x00, 0x00, 0x00] }; // ending bit 3
  assert.equal(computeRoP3CompPercent(g, profile), 44, 'synthetic bank -> 44%');

  const projected = projectProfileSave(g, profile);
  assert.equal(projected.compPercent, 44,
    'projectProfileSave recomputes; the stale g.compPercent = 0 is ignored');

  // Boundaries: empty banks 0; the full ending bank alone = floor(3000/360) = 8.
  assert.equal(computeRoP3CompPercent({}, {}), 0);
  assert.equal(computeRoP3CompPercent({}, { endings: [0xff, 0xff, 0xff, 0x3f] }), 8);
  assert.equal(computeRoP3CompPercent(
    { swProfileBytes: new Array(26).fill(0xff), swKeywordBytes: new Array(53).fill(0xff),
      swMissionBytes: [0xff, 0xff, 0xff] },
    { endings: [0xff, 0xff, 0xff, 0x3f] },
  ), 100, 'all 360 open -> 100%');
  // move back means: saves.js/codec reads the carried g.compPercent cell again
  // (a freshly earned ending saves as the stale value) — D2 back.
});

test('D3 FIXED: roP3GameOverDismiss accepts only the step-1 acknowledgement (em+0x503 = 4)', () => {
  // Native QuickSave_KeyPressed @0x53020 writes em+0x503 = 4 ONLY while the
  // modal is at step 1 (done). While step 3/2 is running the key is swallowed.
  const state = createRoP3GameOverState(5);
  state.state = ROP3_GAMEOVER_STATE.SAVE_WAIT;
  state.saveDone = false; // modal open, save NOT complete
  const early = roP3GameOverDismiss(state);
  assert.equal(early.accepted, false, 'a key before the save completes is consumed');
  assert.equal(early.state.state, ROP3_GAMEOVER_STATE.SAVE_WAIT, 'state stays 3');
  assert.equal(early.state.keyAccepted, false, 'em+0x503 was not written');

  const doneState = { ...state, saveDone: true };
  const dismissed = roP3GameOverDismiss(doneState);
  assert.equal(dismissed.accepted, true, 'step-1 ack writes state 4');
  assert.equal(dismissed.state.state, ROP3_GAMEOVER_STATE.FREE);
  assert.equal(dismissed.state.keyAccepted, true);
  // move back means: roP3GameOverDismiss accepts from SAVE_WAIT regardless of
  // the modal step (the first tap dismisses before the kg_h write) — D3 back.
});

/* ========================================================================== */
/* 9. Phone-Case Blindness                                                    */
/* ========================================================================== */

test('9.1 phone case rop3-shell2-gameover-art now sees the save modal (D1); still blind to compPercent/bit latch/saveStep', () => {
  const caseSrc = SRC('tests/headless/rop3-shell-cases.mjs');
  const body = caseSrc.slice(caseSrc.indexOf("id: 'rop3-shell2-gameover-art'"), caseSrc.indexOf("id: 'rop3-shell2-pump-resync'"));
  // D1 moved forward: the case now drives/observes the collection modal (busy
  // id 18 width 80 -> done id 19 width 240) and proves the first tap is inert.
  assert.ok(body.includes('gameOverModal'), 'the case observes the collection modal texts');
  assert.ok(body.includes('rop3-shell2-gameover-modal-swallow'), 'the case proves a pre-done tap does not dismiss');
  assert.equal(body.includes('compPercent'), false, 'never asserts compPercent calculation');
  assert.equal(body.includes('switchEnd'), false, 'never asserts _switchEnd bit latch');
  assert.equal(body.includes('saveStep'), false, 'never asserts save modal step machine');
});

test('9.2 phone case rop3-shell-credits-wait cannot see credits text, threshold formula, or band geometry', () => {
  const caseSrc = SRC('tests/headless/rop3-cases.mjs');
  const body = caseSrc.slice(caseSrc.indexOf("id: 'rop3-shell-credits-wait'"));
  assert.equal(body.includes('rop3CreditsThreshold'), false, 'never asserts threshold formula');
  assert.equal(body.includes('heightHan'), false, 'never asserts heightHan global @0xbce8c');
  assert.equal(body.includes('bandTopAlphas'), false, 'never asserts band top alphas');
  assert.equal(body.includes('bandBottomAlphas'), false, 'never asserts band bottom alphas');
  assert.equal(body.includes('bandHeight'), false, 'never asserts bandHeight 26');
  assert.equal(body.includes('movieSkip'), false, 'never asserts movieSkip non-skip behaviour');
});

test('9.3 phone case rop3-save-continue-inventory cannot see 18 profile fields, restart carry-over, or coll item filter', () => {
  const caseSrc = SRC('tests/headless/rop3-cases.mjs');
  const body = caseSrc.slice(caseSrc.indexOf("id: 'rop3-save-continue-inventory'"), caseSrc.indexOf('/* ------------------- continue'));
  assert.equal(body.includes('endSwitchBytes'), false, 'never asserts endSwitchBytes in kg_h');
  assert.equal(body.includes('missionSwitchBytes'), false, 'never asserts missionSwitchBytes in kg_h');
  assert.equal(body.includes('loadDataType'), false, 'never asserts loadDataType modes');
  assert.equal(body.includes('removeAllExceptCollItem'), false, 'never asserts collection items filtering');
  assert.equal(body.includes('compPercent'), false, 'never asserts compPercent recomputation');
});
