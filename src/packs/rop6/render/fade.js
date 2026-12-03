/** Pack-6 (회색도시 2) fade model — derived from pack-6 bytes, NOT inherited.
 *
 * Provenance (main binary `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32`; record `.analysis/rop6/audit/N-field.md`).
 *
 * THE INSTALLER — game opcodes 158..162 share the stage-2 case @0x14b51e
 * (`GameScript::SetThreadFunc+0x29ae`); every byte below re-read THIS round
 * (trap #1: the ADC idiom is followed by the remap — read the next TWO):
 *   0x14b520 `cmp r7,#0xa0; beq #0x14b9c0`     op160 PEELS to its own block
 *   0x14b528 `sub.w ip,r7,#0x9e`               ip = op-158
 *   0x14b52c/34 `rsbs r2,ip,#0 / adc r2,r2,ip` r2 = (op==158)   [the ==1 idiom]
 *   0x14b53e/42 `cmp r7,#0xa1; it eq; orreq r2,r2,#1`           op161 -> |=1
 *   0x14b546-4c `cmp r2,#0; ite eq; #1 / #2`   FLAG REMAP: 0->1, else->2
 *   0x14b552/5c-60 `cmp r7,#0x9f; ite le; #0/#1`  CHAN: op<=159 -> 0, else 1
 *   op160 @0x14b9d2: `movs r1,#2; movs r2,#1`   CHAN 2, FLAG 1 (like pack-5
 *     op167's peel — same SHAPE, re-derived, at a different address)
 *   operands: r3=u16@cmd+8, r6=+10, r5=+12, r4=+14 -> SetFadeState(chan,flag,
 *     C1,C2,C3,extra)  (the `ldr r0,[EventFade singleton]` at @0x14b53c-40)
 * So the pack-6 flag table is {158:2, 159:1, 160:1, 161:2, 162:1} and the
 * layer table (via GetFadeValueAddress below) is {158:0, 159:0, 160:0, 161:1,
 * 162:1}.  NOTE: the round-3 VM table (`src/game/rop6/vm.js` case 158..162,
 * `flag = op===158 ? 1 : 2`) contradicts these bytes for ops 158, 159 and 162;
 * this module is byte-faithful and the correction is in the handoff.
 *
 * `EventFade::SetFadeState(s8 chan, s8 flag, u16 C1, u16 C2, u16 C3, u16 extra)`
 * @0x1607ac:
 *   chan==2 @0x1607b2 `cmp r1,#2; beq 0x16085e` -> a gate on another object's
 *   +0xc==-1 and this+0x1c mode byte (@0x16085e-@0x16087c: mode 2 -> return
 *   without arming; else record mode=flag) — the op160 deferred-fade path —
 *   then the COMMON path continues (chan 2 -> layer 0, @0x160724).
 *   `GetFadeValueAddress(s8, 7 outs) @0x160718`: @0x160724-2e `cmp r1,#2;
 *   ite eq; 0 / and r1,r4,#1` with r4 = (r1!=2) -> SELECTOR = 1 iff chan==1
 *   (TWO layer columns, +0 / +2 of a u16 base); outs: C1 -> base+0xe (u16
 *   write @0x1607f0), C2 -> +0xc? (see @0x160748-5a: outs land at base +
 *   (sel+8)*2 / +4 / +12*2 …) — the port keeps the pair order proven by the
 *   DRAW, not the byte layout:
 *   flag byte written @0x160804 `strb r5` then @0x160822-2e: level = (flag==1
 *   ? 0 : 100) and stored flag = (flag==2 ? 2 : 0)  (fade-IN starts clear,
 *   fade-OUT starts covered — direction, as pack 5).
 *   counter/limit: normal path @0x160834-40 -> counter=0, limit=extra;
 *   a debug/skip byte (@0x160806 `ldrb r3,[r3,#5]` on the instance) !=0 ->
 *   counter=limit=extra (instant sweep @0x16080c-12).
 *
 * `EventFade::ProcFadeState(s8 pass) @0x1608c0` (ramp, per frame):
 *   @0x1608f0-08f8: limit = [pp4], counter = [pp3]; done when
 *   `counter >= limit` (@0x1608fc `cmp; bge` -> @0x1609b0 returns done);
 *   counter++ @0x160936-40 (`uxth` wrap); done-final @0x160950-6e: level =
 *   (flag==2 ? 100 : 0); flag = (flag==2 ? 2 : 0).
 *   ramp @0x16097e-0x1609a4: covered = (counter*100) / limit — the *25*5
 *   `lsl` chain @0x16097e-0x160986 forms counter*100, then `blx 0x770818` =
 *   UNSIGNED divide (matches round 3's numeric finding), `uxtb`; if flag != 2
 *   -> alpha = 100 - covered (@0x160994-96 rsb); clamp: >=100 -> 100
 *   (@0x1609a0-0x1609a2), negatives folded to 0 (@0x1609a4 `bic r2,r2,r2,asr#31`).
 *
 * `EventFade::DrawFadeState(s8 pass) @0x1609c0`: same 7-pointer selector
 * (pass 0 -> layer 0, pass 1 -> layer 1 — @0x160724 with the caller's pass in
 * r1); gates: flag==0 or level==0 -> return (@0x1609f2-0x1609fc `cbz` twice);
 * else @0x1a0019-line: `bl #0x1a057c` with (r1=C1, r2=C2, r3=C3, [sp]=level,
 * -1 x5) = `GameUtilDraw::FillAlphaRect` @0x1a057c.
 *
 * COLOR BYTE ORDER — `GameUtilDraw::FillAlphaRect @0x1a057c` packs the
 * first three int args @0x1a062e-0x1a0638:
 *   `orr r8,r8,#0xff000000` (arg1 -> bits 0-7, alpha forced FF)
 *   `orr sb, r8, sb, lsl #8`  (arg2 -> bits 8-15)
 *   `orr r2, sb, sl, lsl #16` (arg3 -> bits 16-23)
 * => arg1 = C1 = RED, C2 = GREEN, C3 = BLUE (the same chain pack 5 settled at
 * its @0x181850; re-derived from pack-6 bytes here).
 *
 * CORPUS (this round, full walk of all 303,665 shipped commands): fades =
 * 4,741: op158 2,149 / op159 2,251 / op160 0 / op161 170 / op162 171.
 * Distinct colours per op = 3, exactly {(0,0,0) black, (255,255,255) white,
 * (160,0,0) dark red}; limits top out at 10/8/6/4/2/1/16/20 frames.
 */

/** Op -> {layer, flag} (proven above; cite @0x14b51e / @0x14b9c0). */
export const ROP6_FADE_TABLE = Object.freeze({
  158: Object.freeze({ layer: 0, flag: 2 }), // ch0 out
  159: Object.freeze({ layer: 0, flag: 1 }), // ch0 in
  160: Object.freeze({ layer: 0, flag: 1 }), // ch2 -> layer 0, deferred gate
  161: Object.freeze({ layer: 1, flag: 2 }), // ch1 out
  162: Object.freeze({ layer: 1, flag: 1 }), // ch1 in
});

/** Build a fade record from one installed op (`args` = the command's arg
 *  bytes, args[0]=u16@+8 C1, [2]=C2, [4]=C3, [6]=extra). Returns null for ops
 *  outside 158..162 — callers must not paint what was never installed. */
export function roP6FadeRecord(op, args) {
  const t = ROP6_FADE_TABLE[op];
  if (!t || !args || args.length < 8) return null;
  const u16 = (o) => args[o] | (args[o + 1] << 8);
  return {
    op,
    layer: t.layer,
    flag: t.flag,
    c1: u16(0), // RED (FillAlphaRect byte0 @0x1a062e)
    c2: u16(2), // GREEN
    c3: u16(4), // BLUE
    extra: u16(6), // ramp length in frames (limit @0x16080c/0x160840)
  };
}

/** Arm a fade for animation (SetFadeState @0x1607ac operand rules). `prev` =
 *  the layer's current live fade (or null). The engine's snap rules (read this
 *  round): re-arming fade-OUT while the layer is already non-clear sets
 *  counter=limit — done at full cover (@0x160888-@0x1608a2); re-arming
 *  fade-IN while non-clear starts the level at 100 and sweeps to 0
 *  (@0x1608a4-@0x1608b4, level rule @0x160890 `ite ne` 100/0). The flag byte
 *  stores the RAW arg (@0x160804) and collapses to {2,0} at completion
 *  (@0x160962-@0x16096e); the skip path (instance byte+5 != 0) snaps
 *  counter=limit and folds the flag (@0x16080c-@0x16082e) — modelled via
 *  `instant`. */
export function beginRoP6Fade(rec, prev, instant = false) {
  const limit = rec.extra > 0 ? rec.extra : 1;
  const prevLevel = prev ? prev.level : 0;
  if (instant) {
    return { rec, counter: limit, limit, level: rec.flag === 2 ? 100 : 0, flag: rec.flag === 2 ? 2 : 0, done: true };
  }
  if (rec.flag === 2 && prevLevel === 100) {
    return { rec, counter: limit, limit, level: 100, flag: 2, done: true }; // out-snap @T 0x1b17b2-b8 (only when prevLevel===100)
  }
  return {
    rec,
    counter: 0,
    limit,
    level: rec.flag === 1 && prevLevel !== 0 ? 100 : 0, // @T 0x1b1778/@0x1b177a (fresh flag===2 starts at 0)
    flag: rec.flag,
    done: false,
  };
}

/** One ProcFadeState step (pure). covered = trunc(counter*100/limit),
 *  UNSIGNED (udiv @0x770818 @0x160988); alpha = flag2 ? covered : 100-covered
 *  (@0x160994); clamps @0x1609a0/0x1609a4; done at counter>=limit (@0x1608fc). */
export function stepRoP6Fade(fade) {
  if (fade.done) return fade;
  const f = { ...fade };
  f.counter = (f.counter + 1) & 0xffff;
  const covered = Math.min(255, Math.floor((f.counter * 100) / f.limit)); // uxtb
  let alpha = f.flag === 2 ? covered : 100 - covered;
  if (alpha >= 100) alpha = 100;
  if (alpha < 0) alpha = 0;
  f.level = alpha;
  if (f.counter >= f.limit) {
    f.done = true;
    f.level = f.flag === 2 ? 100 : 0; // done-final @0x160958
    f.flag = f.flag === 2 ? 2 : 0;
  }
  return f;
}

/** The DrawFadeState paint op for one layer (`rect` full-target, alpha 0..100).
 *  Returns null exactly where the native returns: flag==0 or level==0
 *  (@0x1609f2-@0x1609fc). */
export function roP6FadeLayerOp(fade) {
  if (!fade) return null;
  if (fade.flag === 0 || fade.level === 0) return null;
  const { c1, c2, c3 } = fade.rec;
  return {
    op: 'fadeLayer',
    alpha: fade.level,
    rgb: [c1, c2, c3],
    css: `rgb(${c1},${c2},${c3})`, // C1->R proven by @0x1a062e
  };
}
