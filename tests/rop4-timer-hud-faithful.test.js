/** RoP4 in-game timer HUD (GameData::DrawTimer @0x92214) — faithful pins.
 *
 * READ-ONLY audit job. Owns: this file + tests/fixtures/rop4-timer-hud-faithful/words.json
 * and .analysis/rop4/spec-content/timer-hud.md.
 * Reads (never writes): .analysis/rop4/native/libroomofprey4.arm32, src/**,
 * tests/fixtures/**, tests/headless/**. No image is opened.
 *
 * DISAGREEMENTS FIRST (LOUD):
 * 1. Timer HUD Paint:
 *    - Native: GameData::DrawTimer @0x92214 renders in PostRender whenever a timed
 *      chapter/event is active and show flag [gd+#0x18b9] != 0. It blits a timer
 *      frame/icon sprite (resource 2133 df939_0 paired with image 2119 df926_0)
 *      and an 8-glyph countdown readout (MM:SS.CC) from digit strip df2120_0
 *      (108x14, 12 columns: 0..9 digits, 10 colon, 11 dot) with +7 px nudges.
 *    - Port: NOTHING AT ALL. src/render/rop4/ has no in-game timer HUD renderer.
 *      Neither df926_0 nor df2133 is referenced or painted in src/render/rop4/.
 *    - Player sees: Native displays a live stopwatch HUD at screen top center
 *      ticking down in real-time. In the port, the player sees NO timer, NO icon,
 *      NO digits, and has zero visual feedback of remaining time.
 * 2. Tick Source:
 *    - Native: WALL CLOCK (MIDASKernelManager::currentTime via thunk @0x97f68,
 *      read in GameData::GetCurRemainTime @0x91ca4 and DrawTimer @0x9289c). Real-time
 *      countdown regardless of framerate (setMaxFPS @0x6215c alters frame pacing,
 *      never clock duration).
 *    - Port: NO TICK SOURCE in render/UI. The VM (vm-rop4.js) stores accMs statically
 *      in insTimer4 upon op 44/45/46 execution, but no per-frame clock ticks or decrements it.
 * 3. Zero Handoff:
 *    - Native: When remaining time reaches <= 0 (@0x9286c-0x928f0), DrawTimer jumps
 *      to @0x921d8: calls GameData::TimerOff @0x92044 (sets durSs:=-1, expiryEvt:=0xff,
 *      frees sprite via SP_FreeAll @0xca93c, destroys merge data via DestroyGbmMerGer
 *      @0x9e838 — paint does NOT linger), calls StopScript @0x847e8, and triggers
 *      EventMgr::CheckAndDoEvent(-1, 3) @0x88eb8 (Event 3 = timeout/death).
 *    - Port: Timer never auto-expires in real-time; only an explicit script op 45
 *      subtracting time to <= 0 triggers expiry in-VM.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const FIX = JSON.parse(fs.readFileSync(
  path.join(ROOT, 'tests', 'fixtures', 'rop4-timer-hud-faithful', 'words.json'), 'utf8'));

const w = (hexAddr) => {
  const addr = typeof hexAddr === 'number' ? hexAddr : parseInt(hexAddr, 16);
  return BIN.readUInt32LE(addr);
};
const hex = (n) => `0x${n.toString(16)}`;

function branchTarget(at) {
  const word = w(at);
  assert.ok([0x0a, 0x0b].includes((word >> 24) & 0xf), `@${hex(at)} not a B/BL (${word.toString(16)})`);
  let imm = (word & 0x00ffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}

function dpImm(at) {
  const word = w(at);
  assert.equal((word >> 26) & 3, 0, `@${hex(at)} not bit27-26=00 (${word.toString(16)})`);
  assert.equal((word >> 25) & 1, 1, `@${hex(at)} not immediate-form I=1`);
  const rot4 = (word >> 8) & 0xf;
  const v = word & 0xff;
  return rot4 === 0 ? v : ((v >>> (2 * rot4)) | (v << (32 - 2 * rot4))) >>> 0;
}

function movImm(at) {
  assert.equal((w(at) >> 21) & 0xf, 0xd, `@${hex(at)} is not MOV (${w(at).toString(16)})`);
  return dpImm(at);
}

function addImm(at) {
  assert.equal((w(at) >> 21) & 0xf, 0x4, `@${hex(at)} is not ADD (${w(at).toString(16)})`);
  return dpImm(at);
}

function subImm(at) {
  assert.equal((w(at) >> 21) & 0xf, 0x2, `@${hex(at)} is not SUB (${w(at).toString(16)})`);
  return dpImm(at);
}

function sdtImm(at) {
  const word = w(at);
  assert.equal(word >>> 28, 0xe, `@${hex(at)} not ALU-SDT top (${word.toString(16)})`);
  const fam = (word >> 26) & 3;
  assert.ok(fam === 1 || fam === 0, `@${hex(at)} not a single-data-transfer (${word.toString(16)})`);
  assert.equal((word >> 23) & 1, 1, `@${hex(at)} not U=+`);
  if (fam === 1) {
    assert.equal((word >> 24) & 1, 1, `@${hex(at)} not P=1`);
    assert.equal((word >> 25) & 1, 0, `@${hex(at)} not immediate-offset (I=1)`);
    return word & 0xfff;
  }
  assert.equal((word >> 24) & 1, 1, `@${hex(at)} not P=1 (h-family)`);
  return ((word >>> 4) & 0xf0) | (word & 0xf);
}

for (const [group, words] of Object.entries(FIX)) {
  test(`timer HUD fixture intact: ${group}`, () => {
    for (const [addr, expected] of Object.entries(words)) {
      assert.equal(w(addr), parseInt(expected, 16), `word @${addr} drifted vs fixture`);
    }
  });
}

test('native draw: GameData::DrawTimer @0x92214 entry checks, PostRender callers, and show gate', () => {
  // Callers in PostRender slots
  assert.equal(branchTarget(0x8a748), 0x92214, 'EventMgr::PostRender caller 1 bl @0x8a748 -> DrawTimer');
  assert.equal(branchTarget(0x8a898), 0x92214, 'EventMgr::PostRender caller 2 bl @0x8a898 -> DrawTimer');
  assert.equal(branchTarget(0x9653c), 0x92214, 'GameFrame::PostRender caller 3 bl @0x9653c -> DrawTimer');

  // Entry accMs check: if accMs (64-bit @ gd+0x18a0/+0x18a4) == 0, returns immediately
  assert.equal(w(0x92228), 0xe790c00c, 'ldr ip,[r0,ip] @0x92228 (accMs_lo)');
  assert.equal(w(0x9222c), 0xe5933004, 'ldr r3,[r3,#4] @0x9222c (accMs_hi)');

  // Polls remaining time via GetCurRemainTime @0x91c44
  assert.equal(branchTarget(0x92258), 0x91c44, 'bl GetCurRemainTime @0x92258');

  // Gating show byte at gd+0x18b9: if show == 0, skips draw path entirely
  assert.equal(w(0x9228c), 0xe7d43003, 'ldrb r3,[r4,r3] @0x9228c (show byte at gd+0x18b9)');
  assert.equal(w(0x92290), 0xe3530000, 'cmp r3,#0 @0x92290');
  assert.equal(w(0x92294), 0x1a00003e, 'bne @0x92394 (branch to drawing code iff show != 0)');
});

test('native draw: sprite draw SP_DrawSprite_Res @0xca404 with df2133 + df2119 at live halves anchor', () => {
  // Sprite anchor calculation from active GameFrame ([mgr, #0xc0])
  assert.equal(sdtImm(0x923b8), 0x84, 'ldr ip,[r1,#0x84] @0x923b8 (GameFrame+0x84 = W/2 - 20)');
  assert.equal(subImm(0x923c4), 0x1c, 'sub ip,ip,#0x1c @0x923c4 -> sprite_x = (W-40)/2 - 28 = W/2 - 48 (FORMULA)');
  assert.equal(sdtImm(0x923cc), 0x80, 'ldr ip,[r1,#0x80] @0x923cc (GameFrame+0x80 = 0)');
  assert.equal(addImm(0x923d8), 1, 'add ip,ip,#1 @0x923d8 -> sprite_y = 0 + 1 = 1 (FORMULA)');
  assert.equal(branchTarget(0x923ec), 0xca404, 'bl SP_DrawSprite_Res @0x923ec');
});

test('native draw: time decomposition into Hours, Minutes, Seconds, Centiseconds', () => {
  // 1 hour = 3,600,000 ms = 0x36ee80 (0x36c000 + 0x2e80)
  assert.equal(movImm(0x923fc), 0x36c000, 'mov r2,#0x36c000 @0x923fc');
  assert.equal(addImm(0x92400), 0x2e80, 'add r2,r2,#0x2e80 @0x92400 (3,600,000 ms = 1 hr)');

  // 1 minute = 60,000 ms = 0xea60 (0xea00 + 0x60)
  assert.equal(movImm(0x92428), 0xea00, 'mov r2,#0xea00 @0x92428');
  assert.equal(addImm(0x92434), 0x60, 'add r2,r2,#0x60 @0x92434 (60,000 ms = 1 min)');

  // 1 second = 1,000 ms = 0x3e8
  assert.equal(movImm(0x92460), 0x3e8, 'mov r2,#0x3e8 @0x92460 (1,000 ms = 1 sec)');

  // Centiseconds = ms / 10
  assert.equal(movImm(0x924b0), 10, 'mov r2,#0xa @0x924b0 (divide by 10 for centiseconds 0..99)');
});

test('native draw: digits anchor and 8 blits MM:SS.CC from df2120_0 strip with colon, dot, and +7 nudges', () => {
  // Digits anchor calculation from active GameFrame
  assert.equal(sdtImm(0x924d4), 0x84, 'ldr r3,[r2,#0x84] @0x924d4 (GameFrame+0x84 = W/2 - 20)');
  assert.equal(sdtImm(0x924dc), 0x80, 'ldr fp,[r2,#0x80] @0x924dc (GameFrame+0x80 = 0)');
  assert.equal(subImm(0x924e0), 0x1a, 'sub r3,r3,#0x1a @0x924e0 -> base_x = (W-40)/2 - 26 = W/2 - 46 (FORMULA)');
  assert.equal(addImm(0x9254c), 6, 'add fp,fp,#6 @0x9254c -> base_y = 0 + 6 = 6 (FORMULA)');
  assert.equal(branchTarget(0x924f4), 0x9ad80, 'bl getGbm @0x924f4 (strip df2120_0)');

  // 8 DrawImageClip calls @0x9adb4
  const blitAddrs = [0x9258c, 0x925f8, 0x92644, 0x926b4, 0x92718, 0x92764, 0x927d4, 0x92838];
  for (const b of blitAddrs) {
    assert.equal(branchTarget(b), 0x9adb4, `bl DrawImageClip @${hex(b)}`);
  }

  // Glyphs: Colon = column 10, Dot/Centisecond separator = column 11
  assert.equal(movImm(0x925fc), 10, 'mov ip,#0xa @0x925fc (colon glyph column 10)');
  assert.equal(movImm(0x9271c), 11, 'mov ip,#0xb @0x9271c (dot/sep glyph column 11)');

  // Nudges: +7 px between MM and SS, and between SS and CC
  assert.equal(addImm(0x92658), 7, 'add r7,r7,#7 @0x92658 (MM -> SS separator nudge)');
  assert.equal(addImm(0x92778), 7, 'add r7,r7,#7 @0x92778 (SS -> CC separator nudge)');
});

test('native draw: tick source is WALL CLOCK (@0x97f68); setMaxFPS does not alter countdown rate', () => {
  // Wall clock thunk calls in timer routines
  assert.equal(branchTarget(0x91ca4), 0x97f68, 'GetCurRemainTime bl @0x97f68 (currentTime)');
  assert.equal(branchTarget(0x92988), 0x97f68, 'TimerOn bl @0x97f68 (currentTime)');
  assert.equal(branchTarget(0x9289c), 0x97f68, 'DrawTimer bl @0x9289c (currentTime)');
});

test('native draw: zero handoff @0x921d8 calls TimerOff, StopScript, and CheckAndDoEvent(-1, 3); paint does NOT linger', () => {
  assert.equal(branchTarget(0x9288c), 0x921d8, 'DrawTimer expiry handoff b @0x9288c -> 0x921d8');
  assert.equal(branchTarget(0x921e0), 0x92044, 'bl TimerOff @0x921e0');
  assert.equal(branchTarget(0x921f4), 0x847e8, 'bl StopScript @0x847e8 @0x921f4 (EventMgr::StopScript, tail b @0x9fbbc — NOT FreeQTE @0x8482c)');
  assert.equal(movImm(0x92200), 3, 'mov r2,#3 @0x92200 (event 3)');
  assert.equal(branchTarget(0x92208), 0x88eb8, 'b CheckAndDoEvent(-1, 3) @0x92208');

  // TimerOff @0x92044 frees sprite and destroy merge data immediately
  assert.equal(branchTarget(0x92084), 0xca93c, 'TimerOff bl SP_FreeAll @0x92084 (sprite resource teardown)');
  assert.equal(branchTarget(0x92094), 0x9e838, 'TimerOff b DestroyGbmMerGer @0x92094 (digit data teardown)');
});

test('port comparison: the in-game timer HUD paint is BUILT (was DEFECT: no paint at all)', () => {
  // Each directory is read from its own path (the old concat read every ui/
  // name out of src/render/rop4 and threw ENOENT the moment a ui module had
  // no render twin - src/ui/rop4/inventory.js, whose painter is
  // inventoryframe.js).
  const readDir = (...parts) => {
    const dir = path.join(ROOT, ...parts);
    // src/ui/rop4/frames/ is a sub-directory (the frame ports): recurse, never read a directory as a file.
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory()
      ? walk(path.join(d, e.name)) : [fs.readFileSync(path.join(d, e.name), 'utf8')]));
    return walk(dir);
  };
  const renderFiles = readDir('src', 'render', 'rop4').concat(readDir('src', 'ui', 'rop4')).join('\n');

  // MOVED (was Defect 1, "no DrawTimer analogue"): 7b3b7c9 built
  // src/render/rop4/timerhud.js (buildRoP4TimerHud / paintRoP4TimerHud from
  // GameData::DrawTimer @0x92214) and hooked it through
  // compositeTimerHudPostRender in effect-sprites.js. Move BACK means: the
  // HUD painter was deleted and timed chapters show no clock again.
  const timerHudSrc = fs.readFileSync(path.join(ROOT, 'src', 'render', 'rop4', 'timerhud.js'), 'utf8');
  assert.match(timerHudSrc, /paintRoP4TimerHud/, 'the timer HUD painter exists (timerhud.js)');
  assert.match(timerHudSrc, /0x92214/, 'the painter cites GameData::DrawTimer @0x92214');

  // MOVED (was Defect 2, "staged but never wired"): the stopwatch image is
  // df2119_0 (the native id IS the df name - the audit's df926_0 label was a
  // mis-mapping corrected in 7b3b7c9) and the digit strip df2120_0; both are
  // staged and both are cited by the HUD painter. Move BACK means: the
  // painter stopped naming the records and the HUD has no art.
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2119_0.json')), true,
    'df2119_0 (record 2119, stopwatch image) is staged in public/assets4');
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'assets4', 'images', 'df2120_0.json')), true,
    'df2120_0 (record 2120, digit strip) is staged in public/assets4');
  assert.equal(/2120/.test(renderFiles), true,
    'the digit strip record 2120 is cited by a rop4 render/ui module (the HUD painter)');

  // Defect 3: VM insTimer4 banks state but never decrements from a live clock in gameplay
  const vmSrc = fs.readFileSync(path.join(ROOT, 'src', 'game', 'rop4', 'vm-rop4.js'), 'utf8');
  assert.match(vmSrc, /per-frame consumer.*0x92214/,
    'VM discloses that show byte and Draw-side consumer @0x92214 are unmodelled in-port');
});

test('phone-case blindness closed: both the desktop rop4-cases lane (painted digits) and the phone lane cover the DrawTimer HUD', () => {
  const cases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-cases.mjs'), 'utf8');
  assert.match(cases, /rop4-select-timer-no-auto-answer/, 'select timer case exists');
  // rop4-timed-chapter-countdown now reads the canvas where the GameFrame's PostRender paints the stopwatch (GameData::DrawTimer @0x92214:
  // the df2120 digit clips) and requires the painted pixels to change with the live clock
  assert.match(cases, /id: 'rop4-timed-chapter-countdown'/, 'the desktop countdown case exists');
  assert.match(cases, /GameData::DrawTimer @0x92214/, 'the case cites the native timer draw');
  assert.match(cases, /df2120/, 'the case reads the digit strip region the HUD paints');
  assert.match(cases, /r\.hash !== firstHud\.hash && r\.remain < firstHud\.remain/, 'the painted digits must change as the clock runs');

  const mobileCases = fs.readFileSync(path.join(ROOT, 'tests', 'headless', 'rop4-mobile.mjs'), 'utf8');
  assert.match(mobileCases, /rop4-mobile-select-timer-hold/, 'mobile select timer case exists');
  // [tick-fix] audit M1 (2026-09-22): rop4-mobile-countdown drives the DrawTimer HUD
  // (rop4TimerHud on the wall clock, audit H5 @0x92214 consumer) by touch - the phone
  // lane is no longer blind; the desktop rop4-cases half above still is (recorded).
  assert.match(mobileCases, /DrawTimer|0x92214|df926|df939|df2133|df2119/i,
    'headless rop4-mobile covers GameData::DrawTimer / the HUD digits (rop4-mobile-countdown)');
});
