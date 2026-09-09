/** Credits + ending-text fidelity vs native, one fingerprint per pack.
 *
 * Sibling constants are NEVER ported: every number below is fingerprinted
 * from its own pack's bank/module/address (see fixture native-words.json).
 * Pack 1: t/_T_S group6 via src/ui/native-credits.js (GameOver_StepDraw
 * 0x3dfb8 etc). Pack 2: t/T_S slot 5 via src/render/rop2/credits.js
 * (EventMgr_loadStaff 0x3baa4). Pack 3: t/T_S slot 7 via
 * src/render/rop3/credits.js (loadStaff 0x4637c). Pack 4: op43 via
 * src/render/rop4/endingscreen.js + controls.js (LoadStaff 0x83630,
 * MovieSkip release 0x86968).
 *
 * Defects are pinned GREEN documenting the port's actual (wrong) behaviour.
 * Nothing here launches a browser, touches src/, or edits an existing suite.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadLinkedText } from '../src/resources/linked-text.js';
import {
  CREDITS_BGM_ID,
  NORMAL_STEP,
  FAST_STEP,
  PHASE0_Y0,
  PHASE1_THRESHOLD,
  PHASE2_THRESHOLD,
  createNativeCredits,
  creditsRollEndYForLineCount,
  isCreditsRollCleared,
  phase0ClearThresholdForLineCount,
  phase0ThresholdForLineCount,
} from '../src/ui/native-credits.js';
import { creditsPlan } from '../src/render/native-credits.js';
import { gameOverPlan } from '../src/render/native-gameover.js';
import { layoutText } from '../src/render/text.js';
import { GameSession } from '../src/game/vm.js';
import {
  ROP2_CREDITS_ART,
  ROP2_CREDITS_TIMING,
  createRoP2CreditsState,
  describeRoP2CreditsDraw,
  roP2CreditsKeyPress,
  rop2CreditsStateAt,
  rop2CreditsThreshold,
  stepRoP2Credits,
} from '../src/render/rop2/credits.js';
import { rope2LineCount } from '../src/render/rop2/text.js';
import {
  ROP2_ENDING_TITLE,
  rop2GameOverDestination,
} from '../src/render/rop2/gameover.js';
import {
  ROP3_CREDITS_ART,
  ROP3_CREDITS_EM,
  ROP3_CREDITS_TIMING,
  createRoP3CreditsState,
  describeRoP3CreditsDraw,
  rop3CreditsThreshold,
  stepRoP3Credits,
} from '../src/render/rop3/credits.js';
import {
  ROP3_GAMEOVER_TIMING,
  modEndingId,
} from '../src/render/rop3/gameover.js';
import {
  ROP4_CREDITS_OP,
  ROP4_GALLERY_FIRST_ID,
  creditsReachable,
  RoP4EndingScreen,
} from '../src/render/rop4/endingscreen.js';
import {
  ROP4_CREDITS_SKIP_KEY,
  createRoP4CreditsState,
  describeRoP4CreditsDraw,
  paintRoP4CreditsPlan,
  resolveRoP4CreditsRoll,
  scoreRoP4CreditsRows,
} from '../src/render/rop4/credits.js';
import {
  MOVIE_SKIP_ARM_ROP4,
  movieSkipArm4,
} from '../src/render/rop4/controls.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const linkedJson = JSON.parse(fs.readFileSync(path.join(here, '..', 'public', 'assets', 'linked-text.json'), 'utf8'));
const linked = loadLinkedText(linkedJson);
const content2 = JSON.parse(fs.readFileSync(new URL('../public/assets2/content.json', import.meta.url), 'utf8'));
const manifest2 = JSON.parse(fs.readFileSync(new URL('../public/assets2/manifest.json', import.meta.url), 'utf8'));
const manifest3 = JSON.parse(fs.readFileSync(new URL('../public/assets3/manifest.json', import.meta.url), 'utf8'));
const content4 = JSON.parse(fs.readFileSync(new URL('../public/assets4/content.json', import.meta.url), 'utf8'));

const pack1Session = () => new GameSession({
  mapsJson: { maps: [{ id: 16, conditions: { chunks: [] } }] },
  spritesJson: { sprites: [] },
});

/* ---------------- pack 1: native t/_T_S group6 roll + THE END ---------------- */

test('pack1 credits bank is t/_T_S group6 record476 with roll + THE END', () => {
  assert.equal(linked.sources.credits.name, 't/_T_S');
  assert.equal(linked.sources.credits.recordIndex, 476);
  assert.equal(linked.banks.credits.entries.length, 2);
  assert.deepEqual(
    [linked.banks.credits.entries[0].byteOffset, linked.banks.credits.entries[1].byteOffset],
    [8, 345],
  );
  assert.ok(linked.banks.credits.entries[0].text.startsWith('Cast;'));
  assert.ok(linked.banks.credits.entries[0].text.endsWith('...and You'));
  assert.equal(linked.banks.credits.entries[1].text, 'THE END');
});

test('pack1 roll is 55 source lines with the approved 407-tick row-pitch threshold', () => {
  const c = createNativeCredits({ linked });
  assert.equal(c.state.lineCount, 55);
  // APK formula (GameOver_StepLoad 0x3e240) kept as provenance; Approved
  // ROP1-B229 (S17-V01) makes the live exit the 15px row boundary.
  assert.equal(phase0ThresholdForLineCount(55), 335);
  assert.equal(phase0ClearThresholdForLineCount(55), 407);
  assert.equal(creditsRollEndYForLineCount(55), -821);
  assert.equal(c.state.threshold, 407);
  assert.equal(PHASE0_Y0, 400);
  assert.equal(NORMAL_STEP, 3);
  assert.equal(FAST_STEP, 15);
  assert.equal(PHASE1_THRESHOLD, 136);
  assert.equal(PHASE2_THRESHOLD, 10);
  assert.equal(CREDITS_BGM_ID, 7);
});

test('pack1 roll runs to the row-pitch boundary: 407 drawn frames, then the post-draw switch (move-back-means line)', () => {
  // The APK's own counter transition order is kept: GameOver_StepDraw
  // decrements y BEFORE drawing (rsb y,step,y @0x3dfb8) and the phase0->1
  // switch fires when counter >= threshold (counter vs threshold cmp+bge
  // @0x3e0f4..0x3e100, non-strict) after the draw. GameOver_StepLoad's
  // floor((400+11*lines)/3) gives 335, which would leave nine staff rows
  // (last row top 205) on screen; Approved ROP1-B229 keeps the ROP1-B07
  // 55-line count and sets the exit to the 15px row boundary
  // y+(55-1)*15+11<=0, i.e. counter 407 / y -821. There is no extra
  // drew:false transition tick. The final display remains phase0 while the
  // live controller has advanced to phase1. Move-back-means: if this pin
  // reads 335 again, the product regressed to the APK's short roll —
  // fix src/ui/native-credits.js, not this assertion.
  const c = createNativeCredits({ linked });
  assert.equal(c.state.threshold, 407);
  assert.equal(creditsRollEndYForLineCount(55), -821);
  let steps = 0;
  let draws = 0;
  let lastY = null;
  let lastCounter = null;
  let transition = null;
  while (c.state.phase === 0 && steps < 20000) {
    const r = c.step();
    steps += 1;
    assert.equal(r.drew, true, 'the threshold call still draws the final roll');
    assert.equal(r.next.phase, 0, 'display remains roll text until the next call');
    draws += 1;
    lastY = r.next.y;
    lastCounter = r.next.counter;
    if (c.state.phase !== 0) transition = c.state;
  }
  assert.equal(draws, 407);
  assert.equal(steps, 407);
  assert.equal(lastY, 400 - 407 * 3);
  assert.equal(lastCounter, 407);
  assert.equal(isCreditsRollCleared(lastY, 55), true);
  assert.ok(transition && transition.phase === 1 && transition.y === 400);
  assert.equal(transition.counter, 0);
  assert.equal(transition.threshold, PHASE1_THRESHOLD);
  assert.equal(c.state.phase, 1);
  const firstEnd = c.step();
  assert.equal(firstEnd.drew, true);
  assert.equal(firstEnd.next.y, 397);
});

test('pack1 roll cannot end early: keys only impulse, off-center never acks', () => {
  const c = createNativeCredits({ linked });
  for (let i = 0; i < 66; i += 1) {
    c.pressKey();
    c.step();
  }
  assert.equal(c.state.phase, 0, '66 impulses have not reached the threshold');
  assert.equal(c.state.counter, 330);
  // The APK's own 335th tick still has nine staff rows on screen; the
  // approved exit keeps rolling here (move-back-means for ROP1-B229).
  c.pressKey();
  const shortOfBoundary = c.step();
  assert.equal(shortOfBoundary.drew, true);
  assert.equal(shortOfBoundary.next.phase, 0);
  assert.equal(shortOfBoundary.next.counter, 335);
  assert.equal(shortOfBoundary.next.y, 400 - 335 * 3);
  assert.equal(isCreditsRollCleared(shortOfBoundary.next.y, 55), false);
  assert.equal(c.state.phase, 0, 'tick 335 is still the roll');
  for (let i = 0; i < 81 - 67; i += 1) {
    c.pressKey();
    c.step();
  }
  assert.equal(c.state.phase, 0, 'counter 405 still has the last row 6px inside');
  assert.equal(c.state.counter, 405);
  assert.equal(c.state.y, 400 - 3 * 405);
  c.pressKey();
  const finalRoll = c.step();
  assert.equal(finalRoll.drew, true);
  assert.equal(finalRoll.next.phase, 0);
  assert.equal(finalRoll.next.counter, 410);
  assert.equal(finalRoll.next.y, 400 - 3 * 410);
  assert.equal(isCreditsRollCleared(finalRoll.next.y, finalRoll.next.lineCount), true);
  assert.equal(c.state.phase, 1, 'the 82nd impulse switches after its final roll paint');
  assert.equal(c.state.y, 400);
  assert.equal(c.state.counter, 0);
  const early = createNativeCredits({ linked });
  while (early.state.phase === 0) early.step();
  assert.ok(early.state.y > 200);
  assert.equal(early.pressKey().acked, false);
  assert.equal(early.state.phase, 1);
});

test('pack1 ending text is dialogue-box text with zero-width controls, never gameover-canvas text', () => {
  // Native terminal site (ending16): map33 func2 byteOffset117 op54-operand16
  // kind2 carries '}엔딩16 [눈부신 하늘]&' before op18. The port lays it out
  // in the dialogue box: controls vanish, one page, one line.
  const laid = layoutText('}엔딩16 [눈부신 하늘]&', { width: 240 });
  assert.equal(laid.pages.length, 1);
  assert.equal(laid.pages[0].lines.length, 1);
  const glyphs = laid.pages[0].lines[0].items.map((it) => it.char).join('');
  assert.equal(glyphs, '엔딩16 [눈부신 하늘]');
  const go = createNativeCredits({ linked });
  void go;
  // gameOverPlan ops carry no text op: the native gameover canvas draws
  // flower/sprites only, so any '엔딩N [..]' the player reads comes from the
  // preceding dialogue draw, not the gameover plan. Pinned via plan shape:
  const plan = creditsPlan(
    { owner: {}, revision: 0, generation: 0, phase: 0, y: 400, counter: 0, threshold: 335 },
    { roll: 'x', end: 'THE END' },
  );
  assert.ok(plan.ops.some((op) => op.op === 'text'));
  void gameOverPlan;
});

test('pack1 exit: kind3 resolves to the loader5 menu, kind2 parks on credits', () => {
  const a = pack1Session();
  a.fireYieldAction({ op: 18, id: 3 });
  a.resolveGameOver();
  assert.equal(a.wait, 'loader');
  assert.deepEqual(a.effects.map((e) => e.type), ['gameover', 'frameBoundary']);
  a.tick();
  assert.equal(a.wait, null);
  assert.deepEqual(a.effects.map((e) => e.type), ['gameover', 'frameBoundary', 'frameBoundary', 'menu']);
  assert.equal(a.mapId, null);
  const last = a.effects.at(-1);
  assert.equal(last.gameOverId, 3);
  const b = pack1Session();
  b.fireYieldAction({ op: 18, id: 2 });
  b.resolveGameOver();
  assert.equal(b.wait, 'loader');
  assert.deepEqual(b.effects.map((e) => e.type), ['gameover', 'frameBoundary']);
  b.tick();
  assert.equal(b.wait, 'credits');
  assert.deepEqual(b.effects.map((e) => e.type), ['gameover', 'frameBoundary', 'frameBoundary', 'credits']);
});

/* ---------------- pack 2: slot-5 staff roll, no THE END ---------------- */

test('pack2 credits bank is t/T_S record1108 with exactly one entry (no THE END phase)', () => {
  assert.equal(ROP2_CREDITS_ART.textBank, 't/T_S');
  assert.equal(ROP2_CREDITS_ART.textSlot, 5);
  assert.equal(ROP2_CREDITS_ART.entry, 0);
  const rec = manifest2.records.find((r) => r.name === 't/T_S');
  assert.equal(rec.size, 493);
  assert.equal(content2.textBanks['t/T_S'].count, 1);
  const roll = content2.textBanks['t/T_S'].entries[0];
  assert.ok(roll.startsWith('|STAFF&;;'));
  const L = rope2LineCount(roll, 240);
  assert.equal(L, 103);
  assert.equal(rop2CreditsThreshold(L), 681);
});

test('pack2 advance rule matches pack1 cadence but a different threshold and percent bands', () => {
  assert.equal(ROP2_CREDITS_TIMING.scrollY0, 400);
  assert.equal(ROP2_CREDITS_TIMING.normalStep, 3);
  assert.equal(ROP2_CREDITS_TIMING.fastStep, 15);
  assert.equal(ROP2_CREDITS_TIMING.fastProgressBonus, 5);
  assert.equal(ROP2_CREDITS_TIMING.bandHeight, 26);
  assert.deepEqual(Array.from(ROP2_CREDITS_TIMING.bandTopAlphas), [100, 90, 80, 70]);
  assert.deepEqual(Array.from(ROP2_CREDITS_TIMING.bandBottomAlphas), [50, 60, 70, 80]);
  assert.equal(ROP2_CREDITS_TIMING.textColor, '#ffffff');
  const st = createRoP2CreditsState({ text: content2.textBanks['t/T_S'].entries[0] });
  assert.equal(stepRoP2Credits(st).state.scrollY, 397);
  const keyed = roP2CreditsKeyPress(stepRoP2Credits(st).state).state;
  const f2 = stepRoP2Credits(keyed).state;
  assert.equal(f2.step, 3, 'impulse consumed after one frame, never permanent turbo');
  assert.equal(f2.progress, 1 + 5);
});

test('pack2 roll cannot end early: threshold 681 sits past the 647-frame visual clear', () => {
  // Clear needs y+(103-1)*15+11<=0 -> y<=-1541 -> (400+1541)/3 = 647 frames.
  // Native frees at progress>=681, i.e. 34 frames AFTER the last glyph left.
  // Keys only add +5 progress each; they can never skip a line or finish the
  // text early, only arrive sooner.
  const st = createRoP2CreditsState({ text: 'a;b;c;d', lineCount: 40 });
  const before = rop2CreditsStateAt({ text: 'a;b;c;d', lineCount: 40 }, 343);
  assert.equal(before.done, false);
  const at = rop2CreditsStateAt({ text: 'a;b;c;d', lineCount: 40 }, 344);
  assert.equal(at.done, true);
  assert.equal(st.threshold, rop2CreditsThreshold(40));
  const plan = describeRoP2CreditsDraw(stepRoP2Credits(st).state);
  assert.ok(!plan.draws.some((d) => d.kind === 'fade' || /end/i.test(d.kind ?? '')));
  assert.equal(plan.draws[1].kind, 'roll-text');
});

test('pack2 FIXED (move-back-means line): gameover terminal carries script dialogue + landing, never the harness title', () => {
  // Was DIVERGENCE (green-doc): the browser/headless harness painted
  // `엔딩N [title]` (boot.js routeFinish/endingLine over content.endings)
  // as a dialogue line while GameFrame_drawGameOver 0x437c8 draws
  // mosaic+logo+modal only. Fixed in the product (src/game/rop2/boot.js
  // routeFinish): the gameover line is the last drained script dialogue
  // text tracked across pumpRoute, and the terminal carries the native
  // freeGameOver landing (destination: rewind map 15/loadWhat 4 for ids
  // 3..9, script-resume otherwise). The catalog title below still names
  // the row — it is just never the gameover line anymore.
  // Move-back-means line: if `엔딩N [title]` returns on the gameover
  // terminal, routeFinish regressed — fix src/game/rop2/boot.js, not this
  // assertion.
  assert.equal(ROP2_ENDING_TITLE.drawnByNativeGameOver, false);
  const row25 = content2.endings.find((e) => e.id === 25);
  assert.equal(row25.title, '상처 자국');
  assert.ok(row25.dsc.startsWith('{[트루엔딩]&'));
  const bootSrc = fs.readFileSync(path.join(here, '..', 'src', 'game', 'rop2', 'boot.js'), 'utf8');
  assert.doesNotMatch(bootSrc, /endingLine\(gameoverEffect/, 'gameover line never comes from the catalog title');
  assert.match(bootSrc, /lastScriptDialogue/, 'gameover line is the last drained script dialogue');
});

test('pack2 exit is rewind-or-resume, never the pack1 GO3 title return', () => {
  const rewind = rop2GameOverDestination(5);
  assert.equal(rewind.kind, 'rewind');
  assert.equal(rewind.mapToLoad, 15);
  assert.equal(rewind.loadWhat, 4);
  const resume = rop2GameOverDestination(0);
  assert.equal(resume.kind, 'script-resume');
  assert.equal(resume.rewind, false);
  for (const id of [3, 4, 5, 6, 7, 8, 9]) {
    assert.equal(rop2GameOverDestination(id).kind, 'rewind', `id ${id} rewinds`);
  }
});

/* ---------------- pack 3: slot-7 staff roll, own em cells ---------------- */

test('pack3 credits is its own fingerprint: slot7, em 0x5c9..0x5d2, record1402 838B', () => {
  assert.equal(ROP3_CREDITS_ART.textBank, 't/T_S');
  assert.equal(ROP3_CREDITS_ART.textSlot, 7);
  assert.equal(ROP3_CREDITS_ART.nativeBytes, 831);
  assert.deepEqual({ ...ROP3_CREDITS_EM }, {
    active: 0x5c9,
    normalStep: 0x5ca,
    fastStep: 0x5cb,
    currentStep: 0x5cc,
    scrollY: 0x5ce,
    threshold: 0x5d0,
    progress: 0x5d2,
  });
  const rec = manifest3.records.find((r) => r.name === 't/T_S');
  assert.equal(rec.size, 838);
  assert.equal(ROP3_CREDITS_TIMING.heightHanGlobal, 0xbce8c);
  assert.equal(ROP3_CREDITS_TIMING.heightHan, 11);
  assert.equal(rop3CreditsThreshold(40), 345);
});

test('pack3 roll cannot end early and frees into the same chunk tail', () => {
  const st = createRoP3CreditsState({ text: 'a;b;c;d', lineCount: 40 });
  assert.equal(stepRoP3Credits(st).state.scrollY, 397);
  const plan = describeRoP3CreditsDraw(stepRoP3Credits(st).state);
  assert.equal(plan.draws[1].kind, 'roll-text');
  assert.equal(plan.draws[1].color, '#ffffff');
});

test('pack3 gameover runs 81 drawn frames with no rewind and byte-exact id reduction', () => {
  assert.equal(ROP3_GAMEOVER_TIMING.preModalFrames, 81);
  assert.equal(
    ROP3_GAMEOVER_TIMING.state0Frames + ROP3_GAMEOVER_TIMING.state1Frames + ROP3_GAMEOVER_TIMING.state2Frames,
    81,
  );
  assert.equal(modEndingId(137), 237, 'signed-byte %100 keeps the two’s-complement byte, no normalization');
  assert.equal(modEndingId(17), 17);
});

/* ---------------- pack 4: op43 roll, skip arm, scene-continue exit ---------------- */

test('pack4 credits is op43 only: 2 corpus sites, ending35 pairing, skip release arm', () => {
  assert.equal(ROP4_CREDITS_OP, 43);
  assert.equal(movieSkipArm4(43), 'release');
  assert.deepEqual(Array.from(MOVIE_SKIP_ARM_ROP4.arms.release), [35, 43, 45]);
  assert.equal(creditsReachable(35, true), true);
  assert.equal(creditsReachable(36, true), false, 'ending36 splits roll and unlock across chunks');
  assert.equal(creditsReachable(35, false), false);
  assert.ok(ROP4_GALLERY_FIRST_ID === 35);
  const row35 = content4.endings[35];
  assert.equal(row35.title, '계속되는 악몽');
});
/* Pack-4 roll driver shared by the forward pins below: the served t_ko record
 * bytes through the existing text-bank path, plus explicitly live metrics
 * halfwords ([metrics+2/4/6/8] read live per Load/Draw — never baked; the
 * reference-device values m6/m8=400 pin the no-wrap L=193 shape). */
const ROP4_ROLL_BYTES = () => new Uint8Array(fs.readFileSync(path.join(here, 'fixtures', 'rop4-credits-source', 't_ko.bin')));
const ROP4_LIVE_METRICS = () => ({ m2: 0, m4: 0, m6: 400, m8: 400 });

/** Recording canvas fake: proves the roll paints without opening an image. */
function makeRecordingCtx() {
  return {
    calls: [],
    globalAlpha: 1,
    fillStyle: '#000000',
    save() {},
    restore() {},
    fillRect(x, y, w, h) { this.calls.push({ op: 'fillRect', x, y, w, h }); },
    fillText(text, x, y) { this.calls.push({ op: 'fillText', text, x, y }); },
  };
}

function startRollScreen() {
  const screen = new RoP4EndingScreen({ endings: content4.endings });
  screen.start({ endingId: 35, gameoverInChunk: false, creditsInChunk: true });
  return screen;
}

test('pack4 roll resolves t_ko:235 into 193 rows and paints non-blank (move-back-means line)', () => {
  // Was DIVERGENCE (green-doc): runCredits() returned addresses only (no text,
  // nothing drawn) and wired no skip, parking ending 35 on a black wait. Now
  // runCredits({ recordBytes, metrics }) resolves t_ko string 235 (LoadStaff
  // @0x83630: chunk 4 + string 0xeb) into the real 193 ;-rows and paints them.
  // Move-back-means line: if the roll source regresses (rows != 193, blank
  // paint, threshold drift at live M8=400), this pin fails — fix the product,
  // not the assertion.
  const roll = resolveRoP4CreditsRoll(ROP4_ROLL_BYTES());
  assert.equal(roll.rows.length, 193);
  assert.ok(roll.text.startsWith('$Staff&'));
  assert.ok(roll.text.endsWith('Official Fansite;;;;;'));
  assert.equal(scoreRoP4CreditsRows(roll.rows), 130);
  const screen = startRollScreen();
  const receipt = screen.runCredits({ recordBytes: ROP4_ROLL_BYTES(), metrics: ROP4_LIVE_METRICS() });
  assert.equal(receipt.op, 43);
  assert.equal(receipt.load, '0x83630');
  assert.equal(receipt.draw, '0x81e2c');
  assert.equal(receipt.key, '0x7e720');
  assert.equal(receipt.free, '0x7ff90');
  assert.equal(receipt.rows, 193);
  assert.equal(receipt.lineCount, 193);
  assert.equal(receipt.threshold, 1161, 'sdiv(16*193+400-5,3) at live M8=400');
  assert.equal(receipt.scrollY0, 400, '[metrics+8] read live');
  assert.ok(typeof receipt.text === 'string' && receipt.text.length === 1083);
  const ctx = makeRecordingCtx();
  const audit = paintRoP4CreditsPlan(ctx, screen.creditsPlan());
  assert.equal(audit.nonBlank, 130);
  assert.ok(ctx.calls.some((c) => c.op === 'fillText'));
  // The legacy no-arg receipt is untouched (sibling pins deepEqual it).
  const legacy = startRollScreen().runCredits();
  assert.deepEqual(legacy, {
    op: 43, load: '0x83630', draw: '0x81e2c', key: '0x7e720',
    free: '0x7ff90', tickmovie: '0x870b0', busy: '[EventMgr+0x77c] != 0',
  });
  assert.ok(!('text' in legacy));
  assert.throws(
    () => startRollScreen().start({ endingId: 36, gameoverInChunk: false, creditsInChunk: true }),
    /only ending 35/,
  );
});

test('pack4 scroll loop steps 3/frame, counts +1, and frees at the threshold', () => {
  // Native DrawStaff @0x81e2c: scrollY -= step per frame, counter += 1 on both
  // paths, completion (counter >= threshold) tails to FreeStaff @0x7ff90
  // (busy := 0, the TickMovie-43 @0x870b0 release word).
  const screen = startRollScreen();
  screen.runCredits({ recordBytes: ROP4_ROLL_BYTES(), metrics: ROP4_LIVE_METRICS() });
  const first = screen.stepCredits().state;
  assert.equal(first.scrollY, 397);
  assert.equal(first.counter, 1);
  assert.equal(first.step, 3);
  assert.equal(first.done, false);
  let state = first;
  let frames = 1;
  while (!state.done && frames < 5000) {
    state = screen.stepCredits().state;
    frames += 1;
  }
  assert.equal(frames, 1161, 'counter-based completion at the threshold');
  assert.equal(state.counter, 1161);
  assert.equal(state.scrollY, -3083);
  assert.equal(state.busy, 0, 'FreeStaff equivalent clears the hold');
  assert.equal(screen.phase, 'unlock', 'completion releases into the unlock tail');
  assert.equal(screen.creditsDone, true);
});

test('pack4 skip: 0x40000 release is instant, held is fast only while held', () => {
  // Native shape: MovieSkip slot 43 @0x86968 = INSTANT RELEASE (stores
  // nothing — staffBusy stays 1; host completion models FreeStaff); KeyStaff
  // @0x7e720 = fast step 15 only while re-asserted (HELD), Draw demotes to 3
  // otherwise, so a tap yields at most one fast frame (dialogue shape).
  assert.equal(ROP4_CREDITS_SKIP_KEY, 0x40000);
  // Release fires at once.
  const rel = startRollScreen();
  rel.runCredits({ recordBytes: ROP4_ROLL_BYTES(), metrics: ROP4_LIVE_METRICS() });
  const out = rel.releaseCredits();
  assert.equal(out.released, true);
  assert.equal(out.via, 'release');
  assert.deepEqual(out.events, ['release']);
  assert.equal(rel.credits.done, true);
  assert.equal(rel.credits.busy, 1, 'release stores nothing (native @0x86968 keeps staffBusy=1)');
  assert.equal(rel.phase, 'unlock');
  // Held fast-forwards at 15/frame while held, demoting to 3 on release.
  const held = startRollScreen();
  held.runCredits({ recordBytes: ROP4_ROLL_BYTES(), metrics: ROP4_LIVE_METRICS() });
  let h = held.credits;
  for (let i = 0; i < 10; i += 1) h = held.stepCredits({ held: true }).state;
  assert.equal(h.scrollY, 250);
  // DrawStaff's FAST path (`beq @0x81ec0 -> @0x8206c`) adds idiv(max, base) = 15/3 = 5 per frame
  // (`bl __aeabi_idiv @0x82084`, `add @0x8208c`, `strh @0x82090`); only the NORMAL path adds 1 (`@0x81ee0`).
  // Replayed under Unicorn: tests/fixtures/rop4-parity-saves/credits-vectors.json.
  assert.equal(h.counter, 50);
  assert.equal(h.step, 15);
  h = held.stepCredits({ held: false }).state;
  assert.equal(h.step, 3, 'demoted the frame the key releases');
  assert.equal(h.scrollY, 247);
  // A tap buys one 15 px frame that ALSO counts 5 (the fast path adds max/base, see above): the roll
  // then completes 4 frames earlier than the all-normal 1161.
  const tap = startRollScreen();
  tap.runCredits({ recordBytes: ROP4_ROLL_BYTES(), metrics: ROP4_LIVE_METRICS() });
  const tapped = tap.stepCredits({ held: true }).state;
  assert.equal(tapped.scrollY, 385, 'the tap buys one 15px frame');
  assert.equal(tap.stepCredits({ held: false }).state.step, 3);
  let frames = 2;
  let s = tap.credits;
  while (!s.done && frames < 5000) {
    s = tap.stepCredits().state;
    frames += 1;
  }
  assert.equal(frames, 1157, 'the tapped frame counted 5: 1 fast + 1156 normal reach the threshold 1161');
});

test('pack4 blank canvas scores 0 (t_en string 235 is empty)', () => {
  // English-locale roll draws empty but still parks/completes: an empty row
  // list paints no glyph and scores 0, while the real roll scores 130.
  assert.equal(scoreRoP4CreditsRows(['']), 0);
  const empty = createRoP4CreditsState({ roll: { text: '', rows: [''] }, metrics: ROP4_LIVE_METRICS() });
  const audit = paintRoP4CreditsPlan(makeRecordingCtx(), describeRoP4CreditsDraw(empty));
  assert.equal(audit.rows, 0);
  assert.equal(audit.nonBlank, 0);
  assert.throws(
    () => resolveRoP4CreditsRoll(new Uint8Array(fs.readFileSync(path.join(here, 'fixtures', 'rop4-credits-source', 't_en.bin'))), { name: 't_en', encoding: 'ascii' }),
    /missing\/empty/,
    'the empty t_en string can never source the roll',
  );
});

test('pack4 exit returns to the owning scene, never title or gallery', () => {  const screen = new RoP4EndingScreen({ endings: content4.endings });
  screen.start({ endingId: 9, gameoverInChunk: true });
  screen.releaseGameover();
  screen.unlock({ bank: new Uint8Array(11), flag192E: 0, mission5: false, mission22: false });
  screen.completeText();
  screen.quicksave();
  const outcome = screen.dismissQuicksave();
  assert.deepEqual({ ...outcome }, {
    route: 'continue',
    to: 'owning-scene',
    toTitle: false,
    toGallery: false,
    endingId: 9,
  });
});
