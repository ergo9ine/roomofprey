/** Pack-6 minigame rules (ops 225..233 under THEATER numbering; the device boots
 *  `libmyst2.theater.5579f076.arm32` — AV30-gate8-theater). Seven games are
 *  created by the script (Jigsaw's op226 ships ZERO commands — enumerated
 *  across all 367 chunks in round 2's corpus walk, re-checked round 9 and
 *  this round). Binary below is THEATER unless an address says otherwise.
 *  Records: `.analysis/rop6/audit/R-verdict.md` (O round 6),
 *  `.analysis/rop6/audit/AW-minigame.md` §9 (T round 10 phase 2).
 *
 *  THEATER RENUMBER (DT-theater2 S3a, AV30 S2.2 — all re-derived by P6-AW):
 *  T228 keypad-FALSE / T229 keypad-CreateType2 / T230 keypad-TRUE /
 *  T231 RollNumber (=O229) / T232 DialLock (=O230) / T233 PassDecode (new).
 *  Shipped rows: 225:15 lockpick, 227:1 scratch, 228:11 keypad, 229:1 type2,
 *  230:3 morse-keypad, 231:3 roll, 232:1 dial, 233:5 passdecode = 40.
 *  Lockpick keeps its O-derived rules (same op, same class name;
 *  T-body re-verification is OPEN — record §9); scratch was re-read on
 *  the T body by P6-C24 (below); everything else is read
 *  from the theater blob this round.
 *
 * THE RESOLUTION SPINE (identical in all games): the top UI panel's
 * OnDraw handler runs `Event::RunEventScript @0x17799c` once a terminal
 * state armed the pending-script slot:
 *   Jigsaw   m_pnlProcess__OnDraw  bl @0x1a148c
 *   Lockpick m_pnlProcess__OnDraw  bl @0x1a2f36
 *   Scratch  m_pnlProcess__OnDraw  bl @0x1a5950
 *   DialLock m_pnlHigtestLayer__OnDraw bl @0x1a73e8
 *   RollNumber m_pnlHighestLayer__OnDraw bl @0x1a8a76
 *   Keypad   m_pnlHighestLayer__OnDraw bl @0x1a9836
 * Keypad's pending slot +0x1c0 is written by the WIN leg (+0x1b8 @0x1a951c),
 * the LOSE leg (+0x1bc @0x1a56c-style case2 @0x1a956c) and the CANCEL
 * button (m_sgCancelBtn__OnAction @0x1a9694 reads +0x1bc, stores +0x1c0,
 * __ChangeState(4)). RollNumber: win +0xec @0x1a893e, lose/cancel +0xf0
 * (cancel thunk @0x1a88fc reads +0xf0 -> +0xf4, __ChangeState(3)).
 * `EventTimer::CloseMiniGame @0x162578` force-kills every lane (KillForced
 * thunks @0x1a2288/@0x1a0cc8/@0x1a4e5c/@0x1a92e0/@0x1a82b8/@0x1a6738);
 * `IsMiniGameActive @0x1624cc` ORs the six state accessors.
 *
 * THE GAMES (what the player must DO):
 * - LOCKPICK op225 (Create @0x1a30e9, __Init @0x1a2ab1; key=u32@8 cylinder
 *   set idx, win=u16@12, lose=u16@14, extra=s16@16; 15 shipped rows, sets
 *   0..11 all used): guide the pick RIGHT through the pin lanes without
 *   touching an armed pin, into the keyhole. P6-AW SETTLES the pins (record
 *   AW-minigame.md). The "runtime widget records" are shipped data: (a) the
 *   cylinder table is xls SET_23 (enum 0x17 @0x1a2ac0 via GetXlsCount
 *   @0x19229c; 12 rows x 40 B at file offset 170224; halves 0..9 = pin
 *   types with -1 = no pin, halves 10..19 = rate params; type must be
 *   0/1/2 (cmp #2/bhi @0x1a21cc-@0x1a21d2), type 1/2 need slot <= 7
 *   (cmp #7/bgt @0x1a223a-@0x1a223c + twin @0x1a224e — M/B arrays hold 8)
 *   — row 10's slot-8 pin is DROPPED); (b) the art is
 *   sprite set 22 (frames 9/12/15 armed, +1 set, +2 re-armed; pick 4, win
 *   5, death 6, win-anim 18; the 118 areas + per-cut area/duration bytes
 *   are baked below from 1_22.bin); (c) the positions are
 *   form 8's (IDE @0x940094 = 8) 31 named elements (1_7.bin), bound in
 *   slot order by OnConstruct @0x115919 (names at 0x7a9d5c+): m_pnlBackGround
 *   (-392,-15,843,147) anchors the pick, m_pnlCylinder_S/M/B[i] lanes at
 *   x = [-336,-271,-206,-141,-75,-10,55,120,185,250][i] (note the authored
 *   +1 wobble at lane 4), y = -165, m_sprKeyHole_Normal (199,-96) + area 0
 *   = the end zone (354,21,29,63). RULE: press inside the FAT pick box (area 1)
 *   grabs it (press x s16 @0x1a29d0 / y u16 @0x1a29d4; offset = pressX -
 *   pos @0x1a29f8); drags move pos = touchX - offset RIGHTWARD ONLY (the
 *   le leg @0x1a2894-@0x1a289a rewrites the offset, never pos — a ratchet);
 *   lift unlatches (and that frame skips the checks @0x1a283a). Each frame
 *   in mode 0 the THIN pick box (area 2) is tested against the current
 *   pin's box (armed = rec+7 != 1, load/cmp/beq @0x1a2a48-@0x1a2a52):
 *   pin overlap -> ChangeState(2) -> death anim (data 6, 21 cuts,
 *   draw-driven 1/frame) -> state 5 -> outro -> LOSE after 30 frames;
 *   passing a pin's left edge advances idx (strict >, cmp+store
 *   @0x1a2a66-@0x1a2a72); the end zone is checked ONLY with idx >= count
 *   (ldrsh/sxth/cmp/bgt.w EXIT @0x1a2a76-@0x1a2a7e — AV2b-F2) ->
 *   ChangeState(1) (post-verdict +0x22c clamp @0x1a29a2-@0x1a29b0) -> win
 *   anim (data 18, 20 cuts) -> state 5 -> WIN after 29 frames. Pins cycle
 *   armed (30 cuts at 30/param per frame) -> set/SAFE (4 cuts) -> re-armed
 *   (6 cuts, 11 frames for types 0/1 with the dur-5 tail cut, 6 for type
 *   2) via __DrawCylinder @0x1a22a1; passed pins freeze safe. No timer, no
 *   cancel (OnConstruct binds no OnAction; only ChangeState case 3 is
 *   uncalled — case 0 HAS a caller, intro->play @0x1a2f9a, cosmetic;
 *   xref @0x1a267c = 6 sites, args 1,2,4,5,5,0). Scale = the UI zoom (ChangeUIZoomRate
 *   @0x1b4bdd, sole caller at boot @0x13f0c6 with a runtime value): the
 *   port presents 1:1, so the model pins 100 with the exact
 *   trunc(area*scale/100+0.5) formula. P6-AB: u32@8 is a PLAIN INT here —
 *   the case tail loads `ldr r0,[sp,#0x78]` raw (@0x14a61c before
 *   `bl #0x1a30e8`), no GetText leg (cylinder-set index 0..11, census).
 * - JIGSAW op226 — code exists (@0x1a1e08) but NO shipped command arms it
 *   (cnt 0, round 2 + this round's 311-row re-census). The model below is
 *   host-armable and config-driven (form-9 anchored panels, default 4x3
 *   grid): the lane no longer refuses the op, but every layout field is
 *   named because no shipped row pins one.
  * - SCRATCH op227 (one shipped instance, chunk 149 block 178301):
  *   rub the surface — P6-C24 re-read the T body: `__ProcImageScratch
  *   @0x1f92d8` stamps an integer disk (d2 <= 1224; d2 <= 624 full 255,
  *   ring trunc((35-dist)*255/10)) into each FG image's alpha byte with
  *   per-pixel max, so re-rubbing cleared pixels adds nothing; 17.5 is
  *   NOT the brush radius but the move-subdivision quantum of
  *   `__Update @0x1f97b0` (D > 17.5 -> N = trunc(D/17.5) interpolated
  *   dabs at D/(N+1) + endpoint; a press alone dabs nothing). COMPLETE
  *   when the AVERAGE of the per-image cleared percents reaches 80.0
  *   (vdiv @0x1f98ea, vcmpe @0x1f98f2, bge @0x1f98fa -> ChangeState(1));
  *   the shipped row has two 100x300 FG tiles at x 0/448 (gap rubs
  *   clear nothing). The pixel rule lives in render/rop6/scratch.js;
  *   the model below owns the one raster the paint also consumes.
  *   (The round-6 "brush 17.5 / ratio 80 over the whole area" reading
  *   and its points-times-area model are retired by P6-C24.)
 * - KEYPAD op228 (Create(PKc,iiii) @0x1a99a4, __Init @0x1a96ac; 11
 *   instances): type the digit key and press ENTER. Key string copies to
 *   obj+0x1b0 (blx strlen-like @0x1a96ba → @0x74ddf0, r2 = its length),
 *   digit count = strlen(key) with len-1 <= 5 (@0x1a96da-@0x1a96e2),
 *   win=u16@12 -> +0x1b8, lose=u16@14 -> +0x1bc. Number keys are widgets
 *   with user-ids 0..0xb (@0x1a9370-@0x1a937e); ENTER compares each digit
 *   slot (+0x1c4 stride 4) against the key characters byte-by-byte
 *   (@0x1a962c-@0x1a965a) and __ChangeState on match; the BACK key pops
 *   (@0x1a9418). P6-AB SETTLES the key: the stage-2 case's gate @4 bit2
 *   (test `ldrb r2,[cmd,#4]; lsls #0x1f; bpl.w #0x14b874` @0x149fde-
 *   @0x149fe6; ALL 11 shipped rows have byte@4 = 0 → the bpl leg) builds
 *   r4 = [this+0x40] + u32@8 — the SAME GetText @0x200030 base the print
 *   band uses — so the key is the TEXT RUN at the chunk's own databank
 *   (stream[bank + u32@8]), NOT a number: chunk 10 blk 9400's u32@8 = 1087
 *   resolves to the 4-char string "1189"; 1973 → "55394"; 3378 → "529".
 *   All 11 shipped keys are digit strings of 1..5 chars (census, every row
 *   validated by /^[0-9]{1,6}$/ per the @0x1a96da length gate). The former
 *   "integer operand = key" model was ROUND 6's misread of this lane:
 *   judging '1087' would misjudge the player's real, earned '1189'.
 * - ROLLNUMBER op229 (Create(iiiib) @0x1a8bec, __Init @0x1a8914; one
 *   instance): roll four digit wheels (widget records at +0x104 stride
 *   0x14, settled flag +0x106) until the shown number equals the key
 *   (`__CheckMatchKeyNumber @0x1a86d8`: Σ digit_i·10^(3−i) == [+0xf8]
 *   @0x1a86ee-@0x1a8714); key must be <= 9999 (@0x1a891a-@0x1a8928).
 *   Drag the roll area to move a wheel with wrap
 *   (`OnKeypress_RollArea @0x1a8519` -> `__ChangeRollNumberParam(iii)
 *   @0x1a8389`). op229 additionally consults GameSwitch::GetSwitchExtra
 *   @0x150ad8 in its stage-2 case (opcodes.js calls list) — a save-fed
 *   key variant; the script operand (u32@8 = 3505 shipped) is what the
 *   model keys on. P6-AB confirms the operand IS the key (not a bank
 *   offset): Create has no PKc parameter and the stage-2 leg @0x14b7cc
 *   loads r7 = [sp,#0x78] RAW (no [this+0x40] add; the text at
 *   bank+3505 — "82871061101" — is an 11-char run the engine never
 *   reads; a PKc there would also die the len/9999 gates).
 * - DIALLOCK op230 [O NUMBERING — parity6b note: this paragraph predates the
 *   DT renumbering; under THEATER numbering the live dial op is T232 (one
 *   shipped row, c193 blk 222075) and the c3/c207/c232 rows below are T230
 *   KEYPAD rows. The live decode is case 232 in roP6MinigameSpec; the class
 *   arithmetic described here (Create __Init memcmp) is the shared engine.]
 *   (Create(biiiiiii) @0x1a7604, __Init(biiiiiii)
 *   @0x1a71b0; 3 instances: c3 blk 2351, c207 blk 236016, c232 blk 261016): rotate the
 *   dial to a 0..49 value per wheel, lift to commit each wheel. P6-AB's
 *   refusal, R-verdict's win/lose offsets, AND AW's own first decode are
 *   CORRECTED here (record AW-minigame.md; P6-AG's memcmp compare @0x1a6bfc
 *   stands): the case fetches int8 at indexes 2,3,4,5 (@0x149d9a-@0x149dc4)
 *   with int8(idx) = s8(cmd+8+idx) (leg-1 dead: typeinfo "a" vs "h"; leg-2
 *   always taken; op80 fwd-4 global proof — the AV2b gate's +2idx stride is
 *   refuted in record §2.4), which Create forwards straight through
 *   (@0x1a7638-@0x1a764e) into __Init's key bytes +0x140..143
 *   (@0x1a71e8-@0x1a71f4): the KEY is s8(cmd+10,11,12,13) = (0, 0, 95, 1)
 *   on c3/c207, (0, 0, 17, 0) on c232, count 4 on all rows. The verdict
 *   scripts are win = int16(6) = s16@14 (+0x134 via ChangeState(1)
 *   @0x1a6a9a) and lose = int16(8) = s16@16 (+0x138 via ChangeState(2)
 *   @0x1a6ad4): (352, 0) on c3/c207, (18, 0) on c232; sb = int16(10) =
 *   s16@18 (i7, cosmetic gate: -1 on c3/c207, 0 on c232). The dialled byte r5 =
 *   trunc(X/7.2 + 0.5) with X = (360 - angle) or (-angle) after the
 *   7.2-degree detent shedder (@0x1a6b58-@0x1a6b8c; step 7.2f baked in
 *   the ctor @0x1a666e; 360.0f @0x1a6ccc, 0.5f @0x1a6cc8) and r5 > 49 is
 *   forced to 0 (@0x1a6b8c-@0x1a6c12) — so r5 ranges over EXACTLY 0..49
 *   and every value is reachable. THEREFORE c3/c207 (key byte 95 at wheel 2)
 *   are PROVABLY UNWINNABLE (no later +0x140 writer exists — full method
 *   scan; no other win path — xref ChangeState @0x1a6a2c = 5 sites; the
 *   bank text "1358" is never read — the @0x14b7c6 leg loads 0): the
 *   engine's escape is cancel (pending = lose @0x1a719c, ChangeState(4))
 *   or a wrong 4-wheel commit, both firing script 0. c232 (0,0,17,0) IS
 *   winnable (fires 18) and the model judges it. key[0]<0||key[1]<0 kills
 *   the game before any verdict (SetDead branch @0x1a71b4-@0x1a71ca —
 *   never shipped; the model refuses it by name). The touch->angle sensor
 *   (arcball vectors +0x154..@0x1a6fd0-@0x1a711a) is a host concern: the
 *   model takes angle-level rotate() deltas (exactly what a player does —
 *   turn the dial) with the byte-exact shedder, plus press (zeroes +0x160
 *   @0x1a6f70) / lift-commit / cancel and the intro/outro tick counts
 *   (11 + 11; the win/lose widget anim is collapsed — its length via
 *   OnSpriteEnd_Common @0x1a7182 is unread, the verdict is unaffected).
  *   RETIRED (all claims below are wrong; see above): P6-AG's "key
  *   (0,0,lose&0xff,0)"; AW's own first decode "(cmd+11..14)/(s16@16,
  *   s16@18)" (int8-index slip 3,4,5,6 + win/lose mapped to i6/i7 instead
  *   of i5/i6); the AV2b gate's int8 +2idx stride (key args[4,6,8,10] —
  *   refuted: leg-1 dead, record §2.4); the "0x31='1'-relative dial
  *   bytes" (the 0x31 at @0x1a6b8c is the DECIMAL 49 clamp, not ASCII '1'
  *   — r5 is a 0..49 number, and the tens/units split @0x1a6b90-@0x1a6ba6
  *   is draw-only); and the bank-text "1358" candidacy (no text leg
  *   exists for op230 — `movs r7,#0` @0x14b7c6; int16(0) feeds only the
  *   (== 1) hint gate @0x149e28-@0x149e36, false on all shipped rows).
  *   The memcmp WIN compare itself (@0x1a6bf4-@0x1a6c0e: r0 = +0x140 key,
  *   r1 = +0x144 dialled, r2 = +0x148 count; == 0 -> ChangeState(1), else
  *   (2)) stands and is now the judging rule.
 *
 * Every rule below is the PROVEN SHAPE; what the bytes do not pin stays
 * refused and the model waits instead of guessing (trap #4: no auto-win,
 * and no auto-LOSS either).
 */

import { createRoP6ScratchRaster, roP6ScratchDabPoints, ROP6_SCRATCH_COMPLETE_AT } from './scratch.js'; // [p6-C24] the native scratch pixel rule
import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../patches/policy.js';

function resolveMinigamePolicy(opts) {
  if (opts?.patchPolicy) return opts.patchPolicy;
  if (typeof opts?.patchMode === 'string') return resolveRoP6PatchPolicy(opts);
  return null;
}

function shouldKeepLockpickPin(type, slot, setIdx, patchPolicy) {
  if (type > 2) return false;
  if (type !== 0 && slot > 7) {
    return applyRoP6Patch(patchPolicy, 'ROP6-B19', 'minigame.lockpickAllowSlot8Pin', { setIdx, slot, type });
  }
  return true;
}

const u16 = (a, o) => (a && a.length > o + 1 ? a[o] | (a[o + 1] << 8) : 0);
const u32 = (a, o) => (a && a.length > o + 3
  ? ((a[o] | (a[o + 1] << 8) | (a[o + 2] << 16) | (a[o + 3] << 24)) >>> 0) : 0);
const s8 = (a, o) => (a && a.length > o ? (a[o] > 127 ? a[o] - 256 : a[o]) : 0);
const s16 = (a, o) => {
  if (!a || a.length <= o + 1) return 0;
  const v = a[o] | (a[o + 1] << 8);
  return v > 32767 ? v - 65536 : v;
};

/** Decode a minigame Create command under THEATER numbering (args = fwd bytes
 *  from +8; T int8(idx)=s8(cmd+8+idx) and T int16(idx)=s16(cmd+8+idx) for
 *  bit7-clear even idx — legs 1-2 dead by the "a"/"h"/"s" typeinfo bytes,
 *  record AW-minigame.md §9; same strides as O).
 *  `opts.keyText` (P6-AB): the resolved TEXT RUN at stream[bank + u32@8]
 *  for the ops whose key is a string — T228/T229/T230 keypads (GetText leg
 *  @0x19c092/@0x19c09c) and T233 passDecode (@0x19c046) — all shipped rows
 *  carry flags4=0 (the bpl text leg is taken corpus-wide, measured).
 *  Length violations on Create keypads are DROPPED to null with a named
 *  `keyTextWhy` (the engine takes the SetDead(1) path @0x1ff7b8 — no
 *  verdict); untypable chars with a valid length are JUDGED (ENTER can
 *  never match them, so it loses @0x1ff216 — bytes, not a refusal). */
export function roP6MinigameSpec(op, args, opts = {}) {
  switch (op) {
    case 225: return { game: 'lockpick', key: u32(args, 0), win: u16(args, 4), lose: u16(args, 6), extra: u16(args, 8), extra2: u16(args, 10) };
    case 226: return { game: 'jigsaw', key: u32(args, 0), win: u16(args, 4), lose: u16(args, 6) };
    case 227: return { game: 'scratch', key: u32(args, 0), win: u16(args, 4), lose: u16(args, 6) };
    case 228:
    case 229:
    case 230: {
      // T228/T229/T230 share the stage-1 case @0x19991a: u32@0 key offset,
      // s16@4 win / s16@6 lose / s16@8 extra (ldrsh @0x19adce H2). T228 bool
      // FALSE (normal skin, len gate), T229 CreateType2 (+0x1e0=1: Type2
      // digit layout, NO len gate), T230 bool TRUE (Morse skin, len gate).
      const spec = {
        game: 'keypad',
        variant: op === 229 ? 'type2' : (op === 230 ? 'morse' : 'normal'),
        bool: op === 230, // r7=(op!=228) @0x19ae04-0x19ae0c; Type2 zeroes it @0x19adb8
        keyOperand: u32(args, 0), win: s16(args, 4), lose: s16(args, 6), extra: s16(args, 8),
      };
      const t = typeof opts.keyText === 'string' ? opts.keyText : null;
      if (t && (op === 229 || (t.length >= 1 && t.length <= 6))) spec.keyText = t;
      else if (t) spec.keyTextWhy = `keypad T${op} key len ${t.length}: Create needs (len-1)<=5 (@0x1ff622-@0x1ff626) else SetDead(1) — refused`;
      return spec;
    }
    case 231: return { game: 'rollNumber', key: u32(args, 0), win: s16(args, 4), lose: s16(args, 6), extra: s16(args, 8), extra2: s16(args, 10) };
    case 232: {
      // T232 = O230 shifted-identical (DT S3a): T fetch int8 idx 2,3,4,5
      // (@0x19a522-@0x19a546) + int16 idx 0,6,8,10 (@0x19a50c-@0x19a556),
      // Create(hint,int8x4,int16x3) @0x19a5c2. T strides re-derived from T's
      // own typeinfo bytes (record §9): int8 leg-1 dead ("a" vs "h" @slots
      // 0x9EF7E4/0x9EF7E8, sel @0x8007e4 returns 0), leg-2 always taken
      // (sel(r4,r4)); int16 legs 1-2 dead ("s" vs "h"/"a"), leg-3 fallback
      // — int8(idx) = s8(cmd+8+idx), int16(idx) = s16(cmd+8+idx): key =
      // args[2,3,4,5], win = s16@6 (i5 -> +0x134), lose = s16@8 (i6 ->
      // +0x138), sb = s16@10 (i7, cosmetic gate). One shipped row
      // (c193/222075: key 06 21 23 ff, count 3, win 76, lose 77, sb -1).
      const key = [s8(args, 2) & 0xff, s8(args, 3) & 0xff, s8(args, 4) & 0xff, s8(args, 5) & 0xff];
      let count = 0;
      while (count < 4 && (key[count] & 0x80) === 0) count += 1; // @0x1a71fc-@0x1a7212
      return {
        game: 'dialLock',
        keyOperand: u32(args, 0),
        key,
        count,
        win: s16(args, 6),
        lose: s16(args, 8),
        sb: s16(args, 10),
        hint: u16(args, 0) === 1, // (int16(0)==1) ADC idiom @0x19a5a0-@0x19a5ae, false shipped
      };
    }
    case 233: {
      // T233 PassDecode::Create(PKc key, maxTries, win, lose) @0x1fd9b4: 4x
      // u32 reads (@0x19a5ca: u32@0/4/8/12) + byte@4-bit0 gate (ldrb/lsls
      // #31/bpl @0x19a614-18: N=bit0, text leg iff bit0 clear):
      // shipped rows all carry flags4=0 so the GetText leg @0x19c046 runs
      // (key = text run at bank+u32@8). __Init clamps maxTries to 0..99
      // (@0x1fd8c2-@0x1fd8ca); win -> +0x1bc, lose -> +0x1c0. The key must
      // keep 3 valid distinct chars (record §9) or the engine takes the
      // RNG path (__GenerateRandomPassword @0x1fd7fc — cflRandom::Srand /
      // RandRange, UNPROVEN) and the model refuses by name; shipped keys
      // ("481"x2, "962", "529", "382") are all valid, no shipped row rolls.
      const spec = {
        game: 'passDecode',
        keyOperand: u32(args, 0), maxTries: u32(args, 4), win: u32(args, 8), lose: u32(args, 12),
      };
      const t = typeof opts.keyText === 'string' ? opts.keyText : null;
      if (t) {
        const kept = passDecodeKeptKey(t);
        if (kept) spec.keyText = kept;
        else spec.keyTextWhy = `passDecode key "${t}" keeps <3 valid distinct chars (@0x1fd8e8-@0x1fd97e) — engine rolls RNG @0x1fd7fc, refused`;
      }
      return spec;
    }
    default: return null;
  }
}

/** PassDecode::__Init's key validation (T @0x1fd8e8-@0x1fd97e): strlen > 2
 *  and the first three chars each a digit, '*' (0x2a) or '#' (0x23) — the
 *  ADC idiom @0x1fd946-4a computes r2=(c==0x2a) (rsbs+adc → C=(lr==0)),
 *  the ite @0x1fd952 keeps digits and '*', and '#' FAILS the main gate but
 *  is kept by the LIVE '#' branch (cmp #0x23 / beq → keep @0x1fd998-9a) —
 *  and pairwise distinct (std::set<char> guard @0x1fd916-40).
 *  Returns the kept 3-char key, or null when the engine would roll dice. */
function passDecodeKeptKey(t) {
  if (t.length <= 2) return null;
  const seen = new Set();
  let out = '';
  for (let i = 0; i < 3; i += 1) {
    const c = t[i];
    const code = t.charCodeAt(i);
    const kept = (code >= 0x30 && code <= 0x39) || code === 0x2a || code === 0x23;
    if (!kept || seen.has(c)) return null;
    seen.add(c);
    out += c;
  }
  return out;
}

const digitsOf = (n, len) => {
  const s = String(Math.abs(n | 0)).padStart(len, '0').slice(-len);
  const out = [];
  for (let i = 0; i < len; i++) out.push(Number(s[i] || 0));
  return out;
};

/* P6-AW FROZEN LOCKPICK DATA — every row re-derived from shipped bytes by
 * tests/rop6-minigame.test.js (deep-equal vs the real containers; any drift
 * fails). Guest: libmyst2.original.4a6c17d3.arm32. */

/** xls SET_23 (enum 0x17): 12 rows x 40 B @fileOffset 170224 of
 *  blobs/xlsx.png/container.bin. Halves 0..9 = pin types (0/1/2, 0xffff =
 *  no pin), halves 10..19 = rate params (30/param cuts per frame). */
export const ROP6_LOCKPICK_SET23 = [
  [65535, 0, 65535, 65535, 2, 65535, 65535, 65535, 0, 65535, 0, 30, 30, 0, 25, 0, 0, 0, 20, 0],
  [65535, 1, 65535, 65535, 1, 65535, 65535, 65535, 0, 65535, 0, 25, 0, 20, 25, 0, 0, 0, 15, 0],
  [65535, 2, 65535, 0, 65535, 0, 65535, 0, 65535, 0, 0, 25, 0, 23, 0, 22, 0, 20, 0, 23],
  [2, 65535, 2, 65535, 2, 65535, 65535, 1, 65535, 65535, 20, 0, 15, 0, 10, 0, 0, 20, 0, 0],
  [65535, 0, 0, 0, 65535, 65535, 0, 0, 0, 0, 0, 20, 17, 15, 0, 0, 20, 25, 13, 15],
  [65535, 1, 65535, 2, 65535, 1, 65535, 0, 0, 0, 0, 10, 0, 15, 0, 22, 0, 25, 23, 21],
  [0, 0, 0, 0, 0, 1, 65535, 0, 0, 0, 10, 14, 13, 12, 15, 13, 0, 10, 15, 13],
  [65535, 2, 65535, 2, 65535, 2, 65535, 2, 65535, 0, 0, 7, 0, 15, 0, 10, 0, 6, 0, 8],
  [65535, 0, 65535, 1, 65535, 2, 65535, 1, 65535, 0, 0, 10, 0, 15, 0, 8, 0, 9, 0, 7],
  [0, 0, 65535, 1, 65535, 1, 65535, 2, 65535, 0, 25, 7, 0, 15, 0, 7, 0, 15, 0, 15],
  [65535, 65535, 2, 65535, 2, 65535, 2, 65535, 2, 65535, 0, 0, 15, 0, 10, 0, 15, 0, 20, 0],
  [65535, 0, 0, 65535, 2, 65535, 0, 0, 0, 65535, 0, 20, 10, 0, 10, 0, 15, 10, 15, 0],
];

/** Sprite set 22 areas (118 x [x,y,w,h] s16) from blobs/sprite.png/1_22.bin.
 *  0 = keyhole end zone, 1 = pick grab (fat), 2 = pick shaft (thin),
 *  3..38 type-0 pin sweep, 39..78 type-1, 79..117 type-2. */
export const ROP6_LOCKPICK_AREAS22 = [
  [155, 117, 29, 63], [-739, -116, 738, 275], [-732, 10, 732, 23], [23, 152, 27, 94],
  [23, 147, 27, 94], [23, 142, 27, 94], [23, 138, 27, 94], [23, 132, 27, 94],
  [23, 127, 27, 94], [23, 122, 27, 94], [23, 117, 27, 94], [23, 112, 27, 94],
  [23, 106, 27, 94], [23, 102, 27, 94], [23, 97, 27, 94], [23, 92, 27, 94],
  [23, 86, 27, 94], [23, 82, 27, 94], [23, 77, 27, 94], [23, 72, 27, 94],
  [23, 67, 27, 94], [23, 61, 27, 94], [23, 57, 27, 94], [23, 52, 27, 94],
  [23, 46, 27, 94], [23, 42, 27, 94], [23, 37, 27, 94], [23, 32, 27, 94],
  [23, 27, 27, 94], [23, 22, 27, 94], [23, 20, 27, 94], [23, 18, 27, 94],
  [23, 31, 27, 94], [23, 56, 27, 94], [23, 107, 27, 94], [23, 163, 27, 94],
  [23, 162, 27, 94], [23, 161, 27, 94], [23, 159, 27, 94], [51, 165, 39, 92],
  [51, 148, 39, 92], [51, 142, 39, 92], [51, 137, 39, 92], [51, 132, 39, 92],
  [51, 128, 39, 92], [51, 122, 39, 92], [51, 118, 39, 92], [51, 113, 39, 92],
  [51, 108, 39, 92], [51, 103, 39, 92], [51, 98, 39, 92], [51, 92, 39, 92],
  [51, 87, 39, 92], [51, 83, 39, 92], [51, 79, 39, 92], [51, 72, 39, 92],
  [51, 68, 39, 92], [51, 62, 39, 92], [51, 58, 39, 92], [51, 52, 39, 92],
  [51, 47, 39, 92], [51, 43, 39, 92], [51, 37, 39, 92], [51, 31, 39, 92],
  [51, 28, 39, 92], [51, 24, 39, 92], [51, 21, 39, 92], [51, 18, 39, 92],
  [51, 17, 39, 92], [51, 32, 40, 94], [51, 57, 40, 94], [51, 82, 40, 94],
  [51, 106, 40, 94], [51, 132, 39, 94], [51, 164, 39, 94], [51, 163, 39, 94],
  [51, 162, 39, 94], [51, 160, 39, 94], [51, 158, 39, 94], [44, 152, 53, 94],
  [44, 147, 53, 94], [44, 141, 53, 94], [44, 137, 53, 94], [44, 132, 53, 94],
  [44, 127, 53, 94], [44, 122, 53, 94], [44, 117, 53, 94], [44, 112, 53, 94],
  [44, 107, 53, 94], [44, 102, 53, 94], [44, 97, 53, 94], [44, 92, 53, 94],
  [44, 86, 53, 94], [44, 81, 53, 94], [44, 77, 53, 94], [44, 71, 53, 94],
  [44, 66, 53, 94], [44, 61, 53, 94], [44, 57, 53, 94], [44, 51, 53, 94],
  [44, 47, 53, 94], [44, 40, 53, 94], [44, 36, 53, 94], [44, 32, 53, 94],
  [44, 26, 53, 94], [44, 24, 53, 94], [44, 19, 53, 94], [44, 17, 53, 94],
  [44, 15, 53, 94], [45, 32, 52, 94], [45, 56, 52, 94], [45, 81, 52, 94],
  [45, 107, 52, 94], [44, 131, 53, 94], [44, 163, 53, 94], [44, 162, 53, 94],
  [44, 160, 53, 94], [44, 158, 53, 94],
];

/** Sprite set 22 per-cut collision bytes (cut byte +10 = area for mode 1,
 *  byte +11 for mode 2; 0xff = no box) + cut durations + cut counts, from
 *  1_22.bin. Only verdict-read datas are listed (keyhole 1, pick 4..7,
 *  pins 9..17, win-anim 18 with cc only — its areas are never queried). */
const range = (lo, hi) => {
  const out = [];
  for (let i = lo; i <= hi; i += 1) out.push(i);
  return out;
};
export const ROP6_LOCKPICK_CUTS22 = {
  1: { cc: 1, u10: [0] },
  4: { cc: 1, u10: [1], u11: [2] },
  5: { cc: 11 }, 6: { cc: 21 }, 7: { cc: 10 }, // all area bytes 0xff: no box
  9: { cc: 30, u10: [...range(3, 30), 31, 31] },
  10: { cc: 4, u10: [32, 33, 17, 34] },
  11: { cc: 6, u10: [7, 35, 36, 37, 37, 38], dur: [0, 0, 0, 0, 0, 5] },
  12: { cc: 30, u10: range(39, 68) },
  13: { cc: 4, u10: [69, 70, 71, 72] },
  14: { cc: 6, u10: [73, 74, 75, 76, 77, 78], dur: [0, 0, 0, 0, 0, 5] },
  15: { cc: 30, u10: range(79, 108) },
  16: { cc: 4, u10: [109, 110, 111, 112] },
  17: { cc: 6, u10: [113, 114, 115, 115, 116, 117] },
  18: { cc: 20 },
};

/** Form 8 (IDE @0x940094, blob gameui 1_7.bin) verdict-read rects: the pick
 *  anchor m_pnlBackGround, the 10 pin lanes (S/M/B share x/y — NOTE the
 *  authored +1 wobble at lane 4: gaps are 65,65,65,66,65,65,65,65,65, so no
 *  formula; widths differ but only GetX/GetY feed the rule), the keyhole. */
export const ROP6_LOCKPICK_FORM8 = {
  bg: { x: -392, y: -15, w: 843, h: 147 },
  laneX: [-336, -271, -206, -141, -75, -10, 55, 120, 185, 250],
  laneY: -165,
  keyhole: { x: 199, y: -96, w: 74, h: 71 },
};

/** Pick frame height: GetFrameHeight(frame 20) = max part extent =
 *  max(img 22/14 h 44, img 22/15 h 1) - 0 = 44 (@0x1c2e50/@0x1c2d78). */
export const ROP6_LOCKPICK_PICK_H = 44;

/** Dial detent step: 7.2f baked in the ctor @0x1a666e (movw/movt
 *  0x40e66666). 360/7.2 = 50 detents. */
export const ROP6_DIAL_STEP = 7.2;

/* P6-AW judging-model internals (lockpick op225 + dialLock op230). */

const s16wrap = (v) => {
  const w = (v | 0) & 0xffff;
  return w > 32767 ? w - 65536 : w;
};

/** VFP box-edge scale: trunc(f32(f32(area*scale)/100 + 0.5)) — the
 *  __GetLockPickCollisionArea @0x1a24c8-@0x1a24e0 / GetCylinder @0x1a25a6
 *  shape (vmul/vdiv/vadd/vcvt.s32). */
const scaleEdge = (v, scale) => Math.trunc(Math.fround(Math.fround(Math.fround(v * scale) / 100) + 0.5));

/** CheckCollision_BoxToBox @0x1a20e8: strict < on all four edges (zero boxes
 *  never overlap). */
const boxesOverlap = (a, b) => (
  a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h
);

const inertLockpick = (state, why) => {
  state.refused = why;
  state.press = () => ({ hit: false });
  state.dragTo = () => ({ pos: 0 });
  state.lift = () => {};
  state.tick = () => {};
  state.verdict = () => ({ decided: false, scp: null });
};

/* Lockpick helpers extracted from setupLockpick; shared mutable state
 * rides on the compact `lp` object so every helper stays small. */

function buildLockpickPins(setIdx, row, patchPolicy) {
  // __SetCylinderData @0x1a21cd per slot: type must be 0/1/2 (cmp #2 @0x1a21cc,
  // bhi fails @0x1a21d2); in strict-original types 1/2 drop slot > 7 (cmp #7/bgt
  // @0x1a223a-@0x1a223c, type-2 twin @0x1a224e), while ROP6-B19 keeps slots 8..9.
  const pins = [];
  for (let slot = 0; slot < 10; slot += 1) {
    const type = row[slot];
    if (!shouldKeepLockpickPin(type, slot, setIdx, patchPolicy)) continue;
    const param = row[10 + slot];
    if (!(param > 0)) return { pins, bad: { slot, param } };
    const frame = [9, 12, 15][type];
    pins.push({
      slot, type, param, frame, origFrame: frame, cut: 0, dwell: 0, dwell2: 0,
      rec5: 0, rec7: 0, rate: Math.fround(30 / param), acc: 0,
      x: ROP6_LOCKPICK_FORM8.laneX[slot], y: ROP6_LOCKPICK_FORM8.laneY,
    });
  }
  return { pins, bad: null };
}

function lockpickZeroRect() {
  return { x: 0, y: 0, w: 0, h: 0 };
}

function lockpickBoxOf(lp, thin) { // __GetLockPickCollisionArea @0x1a249c (mode 1 fat / 2 thin)
  const D = ROP6_LOCKPICK_CUTS22[lp.pickData];
  const ai = thin ? (D.u11 && D.u11[lp.pickCut]) : (D.u10 && D.u10[lp.pickCut]);
  if (ai == null || ai === 0xff) return lockpickZeroRect(); // @0x1c3686 beq: no area
  const a = ROP6_LOCKPICK_AREAS22[ai];
  return {
    x: scaleEdge(a[0], lp.scale) + lp.pos,
    y: scaleEdge(a[1], lp.scale) + lp.posY,
    w: scaleEdge(a[2], lp.scale),
    h: scaleEdge(a[3], lp.scale),
  };
}

function lockpickPinBoxOf(lp, pin) { // __GetCylinderCollisionArea @0x1a257c (area idx 1 + widget pos)
  const ai = ROP6_LOCKPICK_CUTS22[pin.frame].u10[pin.cut];
  if (ai == null || ai === 0xff) return lockpickZeroRect();
  const a = ROP6_LOCKPICK_AREAS22[ai];
  return {
    x: scaleEdge(a[0], lp.scale) + pin.x,
    y: scaleEdge(a[1], lp.scale) + pin.y,
    w: scaleEdge(a[2], lp.scale),
    h: scaleEdge(a[3], lp.scale),
  };
}

function lockpickEndZoneOf(lp) { // GetAreaData(keyhole sprite (22,1) cut 0, 1) = area 0 + pos
  const a = ROP6_LOCKPICK_AREAS22[ROP6_LOCKPICK_CUTS22[1].u10[0]];
  const keyhole = ROP6_LOCKPICK_FORM8.keyhole;
  return {
    x: scaleEdge(a[0], lp.scale) + keyhole.x,
    y: scaleEdge(a[1], lp.scale) + keyhole.y,
    w: scaleEdge(a[2], lp.scale),
    h: scaleEdge(a[3], lp.scale),
  };
}

function lockpickResolveEndZone(lp) { // @0x1a28b0: thin pick vs end zone -> ChangeState(1)
  if (!boxesOverlap(lockpickBoxOf(lp, true), lp.endZone)) return;
  // ChangeState(1) @0x1a269c: pending = win; pick -> (22,5); win anim (22,18).
  // (+0x22c clamp @0x1a29a2-@0x1a29b0 skipped: post-verdict pose only.)
  lp.pending = lp.spec.win | 0;
  lp.won = true;
  lp.pickData = 5;
  lp.pickCut = 0;
  lp.winCut = 0;
  lp.mode = 1;
}

function lockpickCheckStep(lp) { // __Update @0x1a27fc checks (mode 0, non-lift frame)
  if (lp.idx >= lp.count) { lockpickResolveEndZone(lp); return; }
  const pin = lp.pins[lp.idx];
  const pb = lockpickBoxOf(lp, true);
  const cb = lockpickPinBoxOf(lp, pin);
  if (pin.rec7 !== 1 && boxesOverlap(pb, cb)) {
    // overlap with an armed pin: snap the pick's right edge to the pin's
    // left (@0x1a2a84-@0x1a2a9a) and ChangeState(2) (pending = lose).
    lp.pos = s16wrap(lp.pos + cb.x - pb.x - pb.w);
    lp.pending = lp.spec.lose | 0;
    lp.won = false;
    lp.pickData = 6;
    lp.pickCut = 0;
    lp.mode = 2;
    lp.fireSfx('minigame_lockpick_crash');
    return;
  }
  if (pb.x + pb.w > cb.x) lp.idx += 1; // pick passed the pin's left edge (strict >, cmp+store @0x1a2a66-72)
  if (lp.idx < lp.count) return; // AV2b-F2 @0x1a2a76-7e: pins ahead, no win check
  lockpickResolveEndZone(lp); // @0x1a2a82 b: end-zone leg runs only with idx >= count
}

function lockpickNextCut(pin) { // cGameSprite::NextCut @0x1c342c (dur dwell; wrap+1 at end)
  const D = ROP6_LOCKPICK_CUTS22[pin.frame];
  const dur = (D.dur && D.dur[pin.cut]) || 0;
  pin.dwell += 1;
  pin.dwell2 += 1;
  if (dur >= pin.dwell) return 0;
  pin.cut += 1;
  pin.dwell = 0;
  if (pin.cut < D.cc) return 0;
  pin.cut = 0;
  pin.dwell2 = 0;
  return 1;
}

function lockpickAdvancePins(lp) { // __DrawCylinder @0x1a22a1 per pin (all states, every frame)
  for (let n = 0; n < lp.pins.length; n += 1) {
    const pin = lp.pins[n];
    const cc = ROP6_LOCKPICK_CUTS22[pin.frame].cc;
    if (cc - 1 > pin.rec5) {
      pin.acc = Math.fround(pin.acc + pin.rate); // @0x1a236c-@0x1a2376
      if (pin.acc < 1) continue; // @0x1a2384: no whole cut yet
      const whole = Math.trunc(pin.acc); // vcvt.s32.f32 @0x1a238c
      pin.acc = Math.fround(pin.acc - whole); // frac kept @0x1a2392
      for (let k = 0; k < whole; k += 1) {
        if (lockpickNextCut(pin)) { pin.cut = cc - 1; break; } // ToLastCut @0x1c351e
      }
      pin.rec5 = pin.cut; // @0x1a23bc
    } else if (pin.rec7 === 0) { // set: safe sprite, rate 1.0 @0x1a23ca-@0x1a2402
      pin.rec7 = 1;
      pin.frame = pin.origFrame + 1;
      pin.cut = 0; pin.dwell = 0; pin.dwell2 = 0; pin.rec5 = 0;
      pin.rate = 1; pin.acc = 0;
    } else if (pin.rec7 === 1) {
      if (n >= lp.idx) { // re-arm @0x1a2448 (at/ahead of the current pin)
        pin.rec7 = 2;
        pin.frame = pin.origFrame + 2;
        pin.cut = 0; pin.dwell = 0; pin.dwell2 = 0; pin.rec5 = 0;
        pin.rate = 1; pin.acc = 0;
      } else { pin.rate = 0; pin.acc = 0; } // passed pins freeze safe @0x1a2480
    } else { // re-armed sweep done: back to armed @0x1a240a-@0x1a2446
      pin.rec7 = 0;
      pin.frame = pin.origFrame;
      pin.cut = 0; pin.dwell = 0; pin.dwell2 = 0; pin.rec5 = 0;
      pin.rate = Math.fround(30 / pin.param); pin.acc = 0;
    }
  }
}

function lockpickAdvanceDrawn(lp) { // DrawSprite advances unless at last cut @0x19ff6a-@0x19ff7c
  if (lp.pickCut + 1 < ROP6_LOCKPICK_CUTS22[lp.pickData].cc) lp.pickCut += 1;
  if (lp.winCut >= 0 && lp.winCut + 1 < ROP6_LOCKPICK_CUTS22[18].cc) lp.winCut += 1;
}

/** Lockpick judging model (op225). Player actions on `state`: press(x, y)
 *  (finger down — grabs iff inside the fat pick box), dragTo(x) (slide —
 *  rightward ratchet), lift() (finger up), tick() (one engine frame),
 *  verdict() ({decided, scp}). Coordinates are design units — the same
 *  frame the session hit-tests touches in (formHitAt @input.js:210). */
function setupLockpick(spec, state, finish, api, opts) {
  const fireSfx = typeof opts?.fireSfx === 'function' ? opts.fireSfx : () => {};
  const scale = Number.isInteger(opts.scale) && opts.scale > 0 ? opts.scale : 100;
  const setIdx = spec.key >>> 0;
  if (setIdx >= ROP6_LOCKPICK_SET23.length) {
    inertLockpick(state, `lockpick bad cylinder-set idx ${setIdx}: __Init needs count(12) > idx >= 0 (@0x1a2ab6-@0x1a2c68) else SetDead(1) — no verdict`);
    api.cancel = () => {};
    return;
  }
  const built = buildLockpickPins(setIdx, ROP6_LOCKPICK_SET23[setIdx], resolveMinigamePolicy(opts));
  if (built.bad) {
    inertLockpick(state, `lockpick set ${setIdx} slot ${built.bad.slot}: param ${built.bad.param} — rate 30/0 is unproven (VFP Inf path) — refused`);
    api.cancel = () => {};
    return;
  }
  const F8 = ROP6_LOCKPICK_FORM8;
  // Pick origin: +0x22c = bgX + trunc(scale/5) (magic div100 @0x1a2c0e-@0x1a2c1a);
  // +0x22e = bgY + ((bgH - trunc(scale*H/100)) >> 1) (@0x1a2c36-@0x1a2c64).
  const lp = {
    spec, fireSfx, scale, setIdx, pins: built.pins, count: built.pins.length, // +0x224 (u16)
    pos: s16wrap(F8.bg.x + Math.trunc(scale / 5)), // +0x22c
    posY: s16wrap(F8.bg.y + Math.floor((F8.bg.h - Math.trunc((scale * ROP6_LOCKPICK_PICK_H) / 100)) / 2)), // +0x22e
    offset: 0, latch: 0, prevX: 0, idx: 0, mode: 4, counter: 100, // +0x232/+0x230/+0x226/+0x23c/+0x23e
    pending: spec.lose | 0, won: false, fired: false, skipChecks: false, // +0x130; lift frame exits @0x1a283a
    pickData: 4, pickCut: 0, winCut: -1, endZone: null, // +0x228 sprite SetSprite(22,4) @0x1a2c14; +0x238 cut
  };
  lp.endZone = lockpickEndZoneOf(lp);
  // (collision boxes, checks and pin advance live in the helpers above)
  state.setIdx = setIdx;
  state.pinCount = lp.count;
  state.extraArmed = (((spec.extra | 0) > 32767 ? (spec.extra | 0) - 65536 : (spec.extra | 0)) > 0); // s16@16 > 0 loads +0x240 @0x1a2c78-88 (cosmetic; never ARMED shipped — 0 on twelve rows, -1 on three)
  state.press = (x, y) => { // press edge @0x1a29bc (mode 0 only; x s16, y u16)
    if (state.done || lp.mode !== 0) return { hit: false };
    lp.skipChecks = false; // press frames run the checks (no early exit)
    const px = s16wrap(x | 0); // ldrsh [touch,#8] @0x1a29d0
    const py = (y | 0) & 0xffff; // ldrh [touch,#0xa] @0x1a29d4
    const b = lockpickBoxOf(lp, false);
    const hit = px >= b.x && px < b.x + b.w && py >= b.y && py < b.y + b.h;
    if (hit) { // @0x1a29f8: latch + grab offset (sound @0x1a2a0c skipped: cosmetic)
      lp.latch = 1;
      fireSfx('minigame_lockpick_start');
      lp.offset = s16wrap(px - lp.pos);
      lp.prevX = px;
    } else lp.latch = 0; // @0x1a2a20 miss
    return { hit };
  };
  state.dragTo = (x) => { // drag sample @0x1a2876-@0x1a289a (latched, mode 0)
    if (state.done || lp.mode !== 0 || !lp.latch) return { pos: lp.pos };
    const cur = s16wrap(x | 0);
    const dx = cur - lp.prevX;
    if (dx > 0) lp.pos = s16wrap(cur - lp.offset); // gt: pick follows @0x1a2890
    else lp.offset = s16wrap(cur - lp.pos); // le: offset rewrites, pos frozen (ratchet)
    lp.prevX = cur;
    return { pos: lp.pos };
  };
  state.lift = () => { // lift edge @0x1a283a: unlatch; this frame skips the checks
    if (state.done || lp.mode !== 0) return;
    lp.latch = 0;
    lp.skipChecks = true;
  };
  state.tick = () => { // one m_pnlProcess__OnDraw @0x1a2ca5: update, pins, sprites, legs
    if (lp.fired) return;
    if (lp.mode === 0 && !lp.skipChecks) lockpickCheckStep(lp);
    lp.skipChecks = false;
    lockpickAdvancePins(lp);
    lockpickAdvanceDrawn(lp);
    if (lp.mode === 4) { // intro countdown @0x1a2f7e (100 -> 0, then play)
      if (lp.counter <= 0) lp.mode = 0;
      else lp.counter = Math.max(0, lp.counter - 10);
    } else if (lp.mode === 1) { // win anim done -> outro @0x1a2ed4-@0x1a2f02
      if (lp.winCut >= 0 && ROP6_LOCKPICK_CUTS22[18].cc - 1 <= lp.winCut) { lp.mode = 5; lp.counter = 0; }
    } else if (lp.mode === 2) { // death anim done -> outro @0x1a2d82-@0x1a2efa
      if (ROP6_LOCKPICK_CUTS22[lp.pickData].cc - 1 <= lp.pickCut) { lp.mode = 5; lp.counter = 0; }
    } else if (lp.mode === 5) { // outro @0x1a2f16: 0 -> 100, then fire RunEventScript @0x1a2f36
      if (lp.counter > 99) {
        lp.fired = true;
        finish(lp.won);
      } else lp.counter = Math.min(100, lp.counter + 10);
    }
  };
  state.verdict = () => ({ decided: lp.fired, scp: state.verdictScp });
  state.read = () => ({ // live observable (the verifier plans safe crossings from this)
    mode: lp.mode, pos: lp.pos, posY: lp.posY, idx: lp.idx, count: lp.count, counter: lp.counter,
    pending: lp.pending, won: lp.won, fired: lp.fired,
    pickFat: lockpickBoxOf(lp, false), pickThin: lockpickBoxOf(lp, true), endZone: { ...lp.endZone },
    pins: lp.pins.map((p) => ({ slot: p.slot, type: p.type, param: p.param, rec7: p.rec7, cut: p.cut, x: p.x, y: p.y, box: lockpickPinBoxOf(lp, p) })),
    pickFrame: lp.pickData, pickCut: lp.pickCut, winCut: lp.winCut, // [p6-VPF2] handoff: live art cuts (verdict-neutral)
  });
  api.cancel = () => {}; // NO cancel button exists (OnConstruct binds no OnAction) — non-action
}

/** Dial-lock judging model (T232; rule body O-derived, T anchors verified:
 *  count s8@+0x148 @0x1faf7e, 0x31=49 clamp @0x1fafc4, commit memcmp win
 *  @0x1fb034, __Init @0x1fb5e8 — same offsets as O). Player actions on
 *  `state`: press() (finger down on the dial — arms rotation),
 *  rotate(deltaDeg) (turn the dial by signed degrees — 7.2-degree detents,
 *  previews the 0..49 value), enter() (lift — commits the current wheel),
 *  cancel() (the cancel button — takes the lose script), tick() (one engine
 *  frame), verdict() ({decided, scp}). No wheel selection exists (the engine
 *  auto-advances +0x14b on commit). The touch->angle sensor is a host
 *  concern (header); rotate() takes exactly what a player does — turn the
 *  dial. O addresses below are the round-9 derivations, valid by the T
 *  anchors above; a full T-body re-read is OPEN (record §9). */
function setupDialLock(spec, state, finish, api, opts = {}) {
  const fireSfx = typeof opts?.fireSfx === 'function' ? opts.fireSfx : () => {};
  const STEP = Math.fround(ROP6_DIAL_STEP); // f32 7.2f @0x1a666e (f64 differs only at |s16|==7.2f exactly)
  const key = spec.key.slice(0, 4);
  if ((key[0] & 0x80) !== 0 || (key[1] & 0x80) !== 0) { // SetDead: i1<0||i2<0 @0x1a71b4-@0x1a71ca bne; never shipped
    state.refused = 'dialLock SetDead: key[0]<0||key[1]<0 (@0x1a71b4) — no verdict';
    state.press = () => ({ armed: false });
    state.rotate = () => ({ shed: false, r5: 0 });
    state.enter = () => ({ committed: false });
    state.cancel = () => {};
    state.tick = () => {};
    state.verdict = () => ({ decided: false, scp: null });
    state.preview = () => 0;
    api.cancel = () => {};
    return;
  }
  const count = spec.count | 0; // +0x148
  const dialled = [0, 0, 0, 0]; // +0x144 (ctor zeros)
  let wheelIdx = 0; // +0x14b
  let angle150 = 0; // +0x150 dial value angle (f32)
  let angle160 = 0; // +0x160 draw-angle remainder (f32)
  let mode = 3; // +0x14a (__Init ends ChangeState(3) @0x1a72ba)
  let counter = 100; // +0x1d4 (case 3 @0x1a6b0e)
  let pending = spec.lose | 0; // +0x13c (init stores i6 @0x1a71e4)
  let won = false;
  let fired = false;
  let pressed = false; // +0x1d9 finger latch (press arms, lift commits+clears)
  const preview = () => { // r5 @0x1a6b58-@0x1a6c12 (f32 throughout)
    const neg = Math.fround(-angle150);
    const x = neg < 0 ? Math.fround(360 - angle150) : neg;
    const r5 = Math.trunc(Math.fround(Math.fround(x + Math.fround(STEP * 0.5)) / STEP));
    return r5 > 49 ? 0 : r5;
  };
  state.key = key.slice();
  state.count = count;
  state.extraArmed = (spec.sb | 0) >= 0; // sb = s16@18 (P7) >= 0 loads +0x1dc/+0x1e0 (cosmetic)
  state.press = () => { // finger down on the dial (sensor hit-test unread — press() = a valid press)
    if (state.done || fired || mode !== 0) return { armed: false };
    angle160 = 0; // AV2b-F3: press zeroes +0x160 @0x1a6f70 (then +0x1d9 = 1 @0x1a6f76)
    pressed = true;
    return { armed: true };
  };
  state.rotate = (deltaDeg) => { // drag rotation @0x1a7056-@0x1a70da (detent shedder + preview)
    if (state.done || fired || mode !== 0 || !pressed) return { shed: false, r5: preview() };
    const d = Math.fround(deltaDeg);
    if (!Number.isFinite(d)) return { shed: false, r5: preview() };
    const s16 = Math.fround(angle160 + d);
    if (Math.abs(s16) < STEP) {
      angle160 = s16; // retain sub-detent fractional accumulation in +0x160
      return { shed: false, r5: preview() };
    }
    const steps = Math.trunc(Math.fround(Math.abs(s16) / STEP)); // vcvt.s32 @0x1a7074
    const shed = Math.fround(STEP * steps);
    let s14new;
    if (s16 < 0) { // negative sense of accumulated s16: value sheds down
      s14new = Math.fround(angle150 - shed);
      angle160 = Math.fround(s16 + shed);
    } else {
      s14new = Math.fround(angle150 + shed);
      angle160 = Math.fround(s16 - shed);
    }
    let s15 = s14new >= 360 ? Math.fround(s14new - 360) : s14new; // @0x1a7098-@0x1a70ae
    angle150 = s15 > -360 ? s15 : Math.fround(s15 + 360); // @0x1a70b2-@0x1a70ce (ls keeps equality)
    fireSfx('minigame_diallock_dial_roll');
    return { shed: true, r5: preview() }; // ProcChange(b=0) preview @0x1a70da
  };
  state.enter = () => { // lift: commit the wheel @0x1a6d20 (ProcChange(b=1)); last wheel compares
    if (state.done || fired || mode !== 0 || !pressed) return { committed: false };
    pressed = false;
    const r5 = preview();
    dialled[wheelIdx] = r5 & 0xff; // strb @0x1a6be2
    const wheel = wheelIdx;
    wheelIdx += 1; // @0x1a6bda-@0x1a6bec
    if (wheelIdx < count) return { committed: true, wheel, value: r5, matched: null }; // @0x1a6c8a leg
    let eq = true; // memcmp(+0x140, +0x144, count) @0x1a6bf4-@0x1a6c00
    for (let i = 0; i < count; i += 1) {
      if ((dialled[i] & 0xff) !== (key[i] & 0xff)) { eq = false; break; }
    }
    won = eq; // ite ne @0x1a6c02: eq -> ChangeState(1), ne -> (2) @0x1a6c0e
    pending = (eq ? spec.win : spec.lose) | 0;
    mode = eq ? 1 : 2;
    return { committed: true, wheel, value: r5, matched: eq };
  };
  const doCancel = () => { // m_sgCancelBtn__OnAction @0x1a7198 (touch area visible only in mode 0)
    if (state.done || fired || mode !== 0) return;
    won = false;
    pending = spec.lose | 0; // +0x13c = +0x138 @0x1a71a2
    mode = 4; // ChangeState(4): outro @0x1a73cc (counter 0 @0x1a6a48)
    counter = 0;
  };
  state.cancel = doCancel;
  api.cancel = doCancel;
  state.tick = () => { // one m_pnlHigtestLayer__OnDraw @0x1a738c
    if (fired) return;
    if (mode === 3) { // intro @0x1a7446 (100 -> 0, then play @0x1a74ba)
      if (counter <= 0) mode = 0;
      else counter = Math.max(0, counter - 10);
    } else if (mode === 1 || mode === 2) {
      // COLLAPSED: the engine waits for the win/lose widget anim end
      // (OnSpriteEnd_Common @0x1a7182 -> ChangeState(4)); the anim length is
      // unread — the verdict (pending) is already fixed, timing only.
      mode = 4;
      counter = 0;
    } else if (mode === 4) { // outro @0x1a73cc: 0 -> 100, then fire @0x1a73e8
      if (counter > 99) {
        fired = true;
        finish(won); // pending < 0 (lose -1): @0x1a73dc blt skips the RunEventScript;
        // the host maps scp -1 to a silent minigame-park release (QTE convention).
      } else counter = Math.min(100, counter + 10);
    }
  };
  state.verdict = () => ({ decided: fired, scp: state.verdictScp });
  state.preview = preview;
  state.read = () => ({
    mode, wheelIdx, count, counter, pending, won, fired, pressed,
    angle150, angle160, dialled: dialled.slice(), key: key.slice(), r5: preview(),
  });
}

/** Keypad digit widgets: user-ids 0..11 map through the +0x1a4 table
 *  ("0123456789*#" — '0'..'9' + '*' + '#', T Keypad ctor stores @0x1feb54-@0x1febde).
 *  ENTER compares the typed words against the key BYTES, so only these 12
 *  chars can ever match; anything else in a kept key loses on ENTER. */
const KEYPAD_CHARS = '0123456789*#';

/** T keypad (T228 normal / T229 type2 / T230 morse — same rule, +0x34 object
 *  growth vs O). __Init @0x1ff5e8: strlen gate (len-1)<=5 for Create
 *  (@0x1ff622-@0x1ff626), SKIPPED by CreateType2 (+0x1e0=1 @0x1ff804);
 *  win -> +0x1ec, lose -> +0x1f0, pending init lose; the bool selects the
 *  WIDGET SET (TRUE: form slots +0xfc..+0x128 Morse skin; FALSE: +0xc0..+0xec
 *  normal skin @0x1ff604-@0x1ff736) — verdict-identical. NumberKey @0x1feed8
 *  caps input at key length; KeyEnter @0x1ff188: len<=0 wins at once, else a
 *  byte-exact full compare — MISMATCH (or short input, whose missing slots
 *  read past the vector end) LOSES @0x1ff216 (O's leg @0x1a9688 is the same:
 *  the round-6..9 "wrong keeps open" model was wrong for BOTH builds).
 *  Input is gated on `mode === 0` (touch panel is hidden during intro, pause,
 *  and outro via `m_pnlTouchArea->SetVisible(0)`). Timing (HighestLayer OnDraw
 *  @0x1ff224): intro mode 3 = 2 ticks, win/lose pause = 60 ticks (+0x222 > 59),
 *  outro mode 4 = 11 ticks (+10/tick to 100, fire on the 11th) — FireScript
 *  @0x1ff2b2, SetDead @0x1ff2ba. ENTER-to-fire: 71 ticks. */
function setupKeypad(spec, state, finish, api) {
  if (!spec.keyText) {
    state.refused = spec.keyTextWhy
      || `keypad key unresolved: u32@8=${spec.keyOperand} is a bank offset (stream[bank+${spec.keyOperand}]), not a number — pass opts.keyText`;
    state.digit = () => {}; // inert: a refusal must not crash its caller
    state.back = () => {};
    state.enter = () => {};
    state.tick = () => {};
    return;
  }
  const key = spec.keyText;
  state.key = key;
  state.variant = spec.variant || 'normal';
  state.keypadBool = !!spec.bool;
  state.input = [];
  state.mode = 3; // __Init ends in ChangeState(3) @0x1ff728/@0x1ff7ae
  state.counter220 = 100; // +0x220 progress (ChangeState(3) @0x1ff134)
  state.counter222 = 0; // +0x222 pause counter
  state.pending = spec.lose | 0; // pending init = lose @0x1ff648
  state.won = false;
  const changeState = (s) => {
    if (state.mode === s) return; // @0x1ff03a-@0x1ff040
    state.mode = s;
    if (s === 1) { state.pending = spec.win | 0; state.won = true; state.counter222 = 0; }
    if (s === 2) { state.pending = spec.lose | 0; state.won = false; state.counter222 = 0; }
    if (s === 3) state.counter220 = 100;
    if (s === 4) state.counter220 = 0;
  };
  state.digit = (id) => {
    if (state.done || state.mode !== 0) return { accepted: false };
    const n = id | 0;
    if (n < 0 || n > 11) return { accepted: false }; // id gate @0x1fef00
    if (state.input.length >= key.length) return { accepted: false }; // cap ldr/cmp/blt @0x1fef2c-36
    state.input.push(KEYPAD_CHARS[n]);
    return { accepted: true };
  };
  state.back = () => {
    if (state.done || state.mode !== 0 || state.input.length === 0) return { accepted: false };
    state.input.pop(); // KeyBack @0x1fef90: pop + clear slot @0x1fefd4-@0x1feffe
    return { accepted: true };
  };
  state.enter = () => {
    if (state.done || state.mode !== 0) return { judged: false };
    if (key.length <= 0) { changeState(1); return { judged: true, won: true }; } // @0x1ff1bc
    const ok = state.input.length === key.length && state.input.every((c, i) => c === key[i]); // compare loop @0x1ff1d8-@0x1ff1e8
    changeState(ok ? 1 : 2); // mismatch -> LOSE @0x1ff216 (O too, @0x1a9688)
    return { judged: true, won: ok };
  };
  const doCancel = () => { // m_sgCancelBtn__OnAction @0x1ff170: pending=lose, ChangeState(4)
    if (state.done || state.mode !== 0) return;
    state.pending = spec.lose | 0;
    state.won = false;
    changeState(4);
  };
  state.cancel = doCancel;
  api.cancel = () => doCancel();
  state.tick = () => {
    if (state.done) return;
    if (state.mode === 3) { // intro @0x1ff286: one tick zeroes +0x220, next tick plays
      if (state.counter220 > 0) state.counter220 = 0;
      else changeState(0);
    } else if (state.mode === 1 || state.mode === 2) { // pause @0x1ff26a: 60 ticks
      state.counter222 += 1;
      if (state.counter222 > 59) changeState(4);
    } else if (state.mode === 4) { // outro @0x1ff296: +10/tick, fire past 99
      if (state.counter220 > 99) { finish(state.won); return; }
      state.counter220 = Math.min(100, state.counter220 + 10);
    }
  };
  state.verdict = () => ({ decided: state.done, scp: state.verdictScp });
  state.read = () => ({
    mode: state.mode, input: state.input.slice(), key, inputLen: state.input.length, len: key.length,
    pending: state.pending, won: state.won, fired: state.done, counter220: state.counter220, counter222: state.counter222,
    variant: state.variant, // [p6-VPF2] handoff: the staged skin (normal/type2/morse) for art (verdict-neutral)
  });
}

/** T233 PassDecode (form 42 = gameui 1_41.bin, 69 elements: 3-char code entry,
 *  per-try strike/ball/miss record rows x10, 12-key pad + back/enter, try
 *  counter, ForeLayer). Create(PKc key, maxTries, win, lose) @0x1fd9b4;
 *  __Init @0x1fd8b8 clamps maxTries 0..99, copies key[3] @+0x1c8, input[3]
 *  @+0x1cb, init ChangeState(4). Keys 0..9 -> '0'..'9', 10 -> '*', 11 -> '#'
 *  (tbb @0x1fcf9c), 12 = back, 13 = enter (OnKeyPress @0x1fd592/@0x1fd5a8);
 *  input capped at 3 (ldrsb count +0x30a / cmp #2 @0x1fcf90-94), back
 *  pops, enter needs count > 0 (@0x1fd386) and judges ALL THREE slots
 *  (empty slots read 0x00, so a short ENTER wastes a try). Per position
 *  (@0x1fd3d0-@0x1fd400): exact -> strike (code 0x3e) + sl++; else char
 *  found at another key slot -> ball (0x32); else miss (0x26) — sprite
 *  offsets via __GetSpriteActionOffset @0x1fcf6c. sl==3 wins (bgt @0x1fd42c
 *  -> ChangeState(1) @0x1fd4b2); else tries++ (@0x1fd434-36) and
 *  tries>=maxTries (only when maxTries>0 — 0 means INFINITE tries:
 *  ble @0x1fd448 skips the lose leg) loses via the gate @0x1fd446-4c;
 *  otherwise clear + ChangeState(3). Timing (ForeLayer
 *  OnDraw @0x1fce04): intro mode 4 = 11 ticks, next-try 3 = 11 ticks,
 *  win/lose pause = 31 ticks, outro mode 5 = 11 ticks (0->100 by 10s, fire
 *  past 99 via RunEventScript @0x1fcee6 + SetDead @0x1fceee). Input and
 *  cancel are gated on `mode === 0` (@T 0x1fd512 / `m_pnlTouchArea->SetVisible(0)`). */
function setupPassDecode(spec, state, finish, api, opts = {}) {
  const fireSfx = typeof opts?.fireSfx === 'function' ? opts.fireSfx : () => {};
  if (!spec.keyText) {
    state.refused = spec.keyTextWhy
      || `passDecode key unresolved: u32@8=${spec.keyOperand} is a bank offset (stream[bank+${spec.keyOperand}]), not a number — pass opts.keyText`;
    state.keyPress = () => {}; // inert: a refusal must not crash its caller
    state.back = () => {};
    state.enter = () => {};
    state.tick = () => {};
    return;
  }
  const key = [spec.keyText[0], spec.keyText[1], spec.keyText[2]];
  const maxTries = Math.max(0, Math.min(99, spec.maxTries | 0)); // clamp @0x1fd8c2-@0x1fd8ca
  state.key = key.slice();
  state.maxTries = maxTries;
  state.tries = 0;
  state.input = [0, 0, 0]; // input bytes @+0x1cb (0 = empty slot)
  state.count = 0;
  state.mode = 4; // __Init ends in ChangeState(4) @0x1fd98a
  state.prog = 100; // +0x259 (ChangeState(4) @0x1fcdac)
  state.counter = 0; // +0x254
  state.pending = spec.lose | 0; // pending init = lose @0x1fd47c
  state.won = false;
  state.attempts = [];
  state.row = 0; // +0x309 record row
  state.page = 0; // +0x308 record page
  const changeState = (s) => {
    if (state.mode === s) return; // @0x1fcc54-@0x1fcc58
    state.mode = s;
    if (s === 1) { state.pending = spec.win | 0; state.won = true; state.counter = 30; }
    if (s === 2) { state.pending = spec.lose | 0; state.won = false; state.counter = 30; }
    if (s === 3) state.counter = 10;
    if (s === 4) state.prog = 100;
    if (s === 5) state.prog = 0;
  };
  state.keyPress = (id) => { // __Proc_InputNumber @0x1fcf8c (OnKeyPress @0x1fd512 gates mode === 0)
    if (state.done || state.mode !== 0) return { accepted: false };
    const n = id | 0;
    if (n < 0 || n > 11) return { accepted: false };
    if (state.count > 2) return { accepted: false }; // ldrsb/cmp @0x1fcf90-94
    state.input[state.count] = KEYPAD_CHARS[n]; // tbb @0x1fcf9c: 0-9, 10='*', 11='#'
    state.count += 1;
    return { accepted: true };
  };
  state.back = () => { // __Proc_InputBackSpace @0x1fcf10
    if (state.done || state.mode !== 0 || state.count <= 0) return { accepted: false };
    state.count -= 1;
    state.input[state.count] = 0;
    return { accepted: true };
  };
  state.enter = () => { // __Proc_InputEnter @0x1fd380
    if (state.done || state.mode !== 0 || state.count <= 0) return { judged: false }; // @0x1fd386
    let strikes = 0;
    const results = [0, 1, 2].map((p) => {
      if (state.input[p] === key[p]) { strikes += 1; return 'strike'; } // 0x3e @0x1fd3dc
      for (let q = 0; q < 3; q += 1) { // other slots only (q==p skipped @0x1fd3ee)
        if (q !== p && state.input[p] === key[q]) return 'ball'; // 0x32 @0x1fd4f4
      }
      return 'miss'; // 0x26
    });
    state.attempts.push({ input: state.input.slice(), results });
    if (strikes === 3) { changeState(1); return { judged: true, won: true, strikes, results }; } // bgt @0x1fd42c -> @0x1fd4b2
    state.tries += 1; // adds/str.w +0x250 @0x1fd434-36 (UpdateTryCountInfo @0x1fd310 cosmetic)
    if (maxTries > 0 && state.tries >= maxTries) { changeState(2); return { judged: true, won: false, strikes, results }; } // gate @0x1fd446-4c -> ChangeState(2) @0x1fd4fa
    if (state.tries > 9) { // row/page wrap @0x1fd44e-7e, else row=tries/page=0 @0x1fd4e2-ec
      state.page += 1;
      if (state.page > 9) state.page = 0;
      state.row += 1;
      if (state.row > 9) state.row -= 10;
    } else {
      state.row = state.tries;
      state.page = 0;
    }
    state.input = [0, 0, 0]; // clear @0x1fd48c-@0x1fd494
    state.count = 0;
    fireSfx('minigame_passdecoder_retry');
    changeState(3);
    return { judged: true, won: false, strikes, results };
  };
  const doCancel = () => { // cancel thunk @0x1fcdec: pending=lose, ChangeState(5)
    if (state.done || state.mode !== 0) return;
    state.pending = spec.lose | 0;
    state.won = false;
    changeState(5);
  };
  state.cancel = doCancel;
  api.cancel = () => doCancel();
  state.tick = () => { // ForeLayer OnDraw @0x1fce04 state machine
    if (state.done) return;
    if (state.mode === 4) { // intro @0x1fce96: -10/tick to 0, play on the 11th
      if (state.prog > 0) state.prog = Math.max(0, state.prog - 10);
      else changeState(0);
    } else if (state.mode === 3 || state.mode === 1 || state.mode === 2) { // @0x1fceb2/@0x1fcec2
      if (state.counter > 0) state.counter -= 1;
      else changeState(state.mode === 3 ? 0 : 5);
    } else if (state.mode === 5) { // outro @0x1fce46: +10/tick, fire past 99
      if (state.prog > 99) { finish(state.won); return; }
      state.prog = Math.min(100, state.prog + 10);
    }
  };
  state.verdict = () => ({ decided: state.done, scp: state.verdictScp });
  state.read = () => ({
    mode: state.mode, tries: state.tries, maxTries, input: state.input.slice(), count: state.count, key: key.slice(),
    pending: state.pending, won: state.won, fired: state.done, prog: state.prog, counter: state.counter,
    attempts: state.attempts.map((a) => ({ input: a.input.slice(), results: a.results.slice() })),
    row: state.row, page: state.page,
  });
}

/* ---------------------------------------------------------------------------
 * JIGSAW op226 (form 9, `1_8.bin`). The op ships ZERO commands in the shipped
 * 311-row corpus (round 2 + P6-AW re-census), so no shipped op indexes the
 * parameter table; SET_24 JIGSAW_PARAMS row 0 still ships the canonical
 * layout `(s16 pieceSet 31, u8 cols 4, u8 rows 3)` (`MiniGame_Jigsaw::__Init
 * @0x1a1c18` reads GetXlsCount(24), then s16@0 / u8@2 / u8@3). The machine
 * below is host-armable: the default grid is that 4x3 row, the board is m_pnlPuzzleArea (548x300 -> 137x100 cells), and the
 * pieces scatter in the m_pnlPlayGround tray bands around it. Anchored form-9
 * panels (rop6AdjustFormTree):
 *   m_pnlPlayGround      (118,75,1044,608)  tray pieces scatter in
 *   m_pnlPuzzleArea      (362,235,548,300)  board pieces snap onto
 *   m_pnlTouch_CancelBtn (0,0,130,121)      cancel twin -> lose verdict
 * The lane mirrors the other MiniGame_* machines: intro 3 (counter 100 -> 0,
 * the native __Init tail ChangeState(3) @0x1a1dc6), play 0, win/lose outro 4
 * (counter 0 -> 100 then finish() -> RunEventScript).
 * The native 50% dim (`FillAlphaRect(0x32)` @0x1a0a5a) rides the intro; the
 * art planner (render/inplay-art.js) paints it from `read().mode === 3`.
 * ------------------------------------------------------------------------- */
export const ROP6_JIGSAW_FORM9 = Object.freeze({
  playground: Object.freeze({ x: 118, y: 75, w: 1044, h: 608 }), // m_pnlPlayGround
  puzzleArea: Object.freeze({ x: 362, y: 235, w: 548, h: 300 }), // m_pnlPuzzleArea
  cancel: Object.freeze({ x: 0, y: 0, w: 130, h: 121 }), // m_pnlTouch_CancelBtn
});
export const ROP6_JIGSAW_GRID = Object.freeze({ cols: 4, rows: 3 });
/** SET_24 JIGSAW_PARAMS (5 rows x 4 bytes, s16 pieceSet + u8 cols + u8 rows).
 *  Only row 0 ships a real piece set (31,4,3); rows 1..4 carry s16 -1, which
 *  makes `__Init @0x1a1c18` SetDead(1) @0x1a1dd2. Frozen here the same way
 *  ROP6_LOCKPICK_SET23 is, so op226's key operand selects the row. */
export const ROP6_JIGSAW_SET24 = Object.freeze([
  Object.freeze({ pieceSet: 31, cols: ROP6_JIGSAW_GRID.cols, rows: ROP6_JIGSAW_GRID.rows }), // row 0 (the only armed row)
  Object.freeze({ pieceSet: -1, cols: ROP6_JIGSAW_GRID.cols, rows: ROP6_JIGSAW_GRID.rows }),
  Object.freeze({ pieceSet: -1, cols: ROP6_JIGSAW_GRID.cols, rows: ROP6_JIGSAW_GRID.rows }),
  Object.freeze({ pieceSet: -1, cols: ROP6_JIGSAW_GRID.cols, rows: ROP6_JIGSAW_GRID.rows }),
  Object.freeze({ pieceSet: -1, cols: ROP6_JIGSAW_GRID.cols, rows: ROP6_JIGSAW_GRID.rows }),
]);
export const ROP6_JIGSAW_SNAP = 14; // native cmp #0xe on both axes (drag/release @0x1a11dc-0x1a11ec)
export const ROP6_JIGSAW_TRAY_GAP = 10; // gap between tray slots (host layout, not native art)

function jigsawRect(rect, fallback) {
  const ok = rect && ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(rect[k])) && rect.w > 0 && rect.h > 0;
  if (!ok) return { ...fallback };
  return { x: Math.trunc(rect.x), y: Math.trunc(rect.y), w: Math.trunc(rect.w), h: Math.trunc(rect.h) };
}

function jigsawInt(v, lo, hi, dflt) {
  if (!Number.isInteger(v)) return dflt;
  return Math.min(hi, Math.max(lo, v));
}

/** Split the board into cols x rows cells (right/bottom cells take the
 *  remainder so the grid always covers the anchored panel exactly). */
function jigsawCells(board, cols, rows) {
  const baseW = Math.max(1, Math.floor(board.w / cols));
  const baseH = Math.max(1, Math.floor(board.h / rows));
  const cells = [];
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const w = col === cols - 1 ? Math.max(1, board.w - baseW * col) : baseW;
      const h = row === rows - 1 ? Math.max(1, board.h - baseH * row) : baseH;
      cells.push({ col, row, x: board.x + baseW * col, y: board.y + baseH * row, w, h });
    }
  }
  return { cells, baseW, baseH };
}

/** Deterministic tray slots in the playground bands AROUND the board (right,
 *  left, bottom). The native scatters pieces with cflRandom, whose stream is a
 *  host seam (rop5's Jigsaw pins the same refusal), so order and slots are
 *  explicit: piece id order into the bands, clamped to the playground. */
function jigsawTraySlots(tray, board, pieceW, pieceH, count) {
  const gap = ROP6_JIGSAW_TRAY_GAP;
  const slots = [];
  const fill = (x0, y0, x1, y1) => {
    const maxX = Math.min(x1 - pieceW, tray.x + tray.w - pieceW);
    const maxY = Math.min(y1 - pieceH, tray.y + tray.h - pieceH);
    for (let y = y0; y <= maxY; y += pieceH + gap) {
      for (let x = x0; x <= maxX; x += pieceW + gap) slots.push({ x, y });
    }
  };
  const rightX = board.x + board.w + 12;
  const leftX = tray.x + 8;
  fill(rightX, tray.y + 8, tray.x + tray.w - 8, tray.y + tray.h - 8);
  fill(leftX, tray.y + 8, board.x - 12, tray.y + tray.h - 8);
  fill(board.x, board.y + board.h + 12, board.x + board.w, tray.y + tray.h - 8);
  if (slots.length < count) fill(tray.x + 8, tray.y + 8, tray.x + tray.w - 8, tray.y + tray.h - 8);
  return slots;
}

const inertJigsaw = (state, why) => {
  state.refused = why;
  state.press = () => ({ hit: false });
  state.dragTo = () => null;
  state.lift = () => ({ placed: false });
  state.cancel = () => {};
  state.tick = () => {};
  state.verdict = () => ({ decided: false, scp: null });
  state.read = () => ({ refused: why, mode: 1, cols: 0, rows: 0, pieceSet: -1, pieces: [], placed: 0, count: 0 });
};

function setupJigsaw(spec, state, finish, api, opts = {}) {
  const fireSfx = typeof opts?.fireSfx === 'function' ? opts.fireSfx : () => {};
  const rowIdx = (spec.key | 0) >>> 0;
  const params = ROP6_JIGSAW_SET24[rowIdx] || null;
  if (!params || params.pieceSet < 0) {
    inertJigsaw(state, `jigsaw SET_24 row ${rowIdx}: ${params ? `piece set ${params.pieceSet}` : 'out of range'} — __Init SetDead(1) @0x1a1dd2`);
    api.cancel = () => {};
    return;
  }
  const board = jigsawRect(opts.board, ROP6_JIGSAW_FORM9.puzzleArea);
  const tray = jigsawRect(opts.playground, ROP6_JIGSAW_FORM9.playground);
  const cols = jigsawInt(opts.cols, 2, 4, params.cols); // SET_24 max 4
  const rows = jigsawInt(opts.rows, 2, 3, params.rows); // SET_24 max 3 (<= 12 pieces)
  const { cells, baseW, baseH } = jigsawCells(board, cols, rows);
  const slots = jigsawTraySlots(tray, board, baseW, baseH, cells.length);
  const pieces = cells.map((c, id) => {
    const slot = slots[id];
    const x = slot ? slot.x : tray.x + 8 + (id % cols) * (baseW + ROP6_JIGSAW_TRAY_GAP);
    const y = slot ? slot.y : tray.y + 8 + Math.floor(id / cols) * (baseH + ROP6_JIGSAW_TRAY_GAP);
    return {
      id, col: c.col, row: c.row, w: c.w, h: c.h,
      x, y, home: { x: c.x, y: c.y, w: c.w, h: c.h },
      placed: false, order: id,
    };
  });
  let mode = 3; // __Init tail ChangeState(3) (intro fade, counter 100 -> 0)
  let counter = 100;
  let pending = spec.lose | 0;
  let won = false;
  let grab = null;
  let top = pieces.length;
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const pieceAt = (x, y) => {
    let hit = null;
    for (const p of pieces) {
      if (p.placed) continue;
      if (x < p.x || y < p.y || x >= p.x + p.w || y >= p.y + p.h) continue;
      if (!hit || p.order > hit.order) hit = p;
    }
    return hit;
  };
  const winLeg = () => {
    pending = spec.win | 0;
    won = true;
    mode = 4;
    counter = 0;
  };
  state.board = { ...board };
  state.playground = { ...tray };
  state.pieces = pieces;
  state.press = (x, y) => { // press edge: grab the TOPMOST unplaced piece
    if (state.done || mode !== 0) return { hit: false };
    const p = pieceAt(x | 0, y | 0);
    if (!p) { grab = null; return { hit: false }; }
    grab = p;
    fireSfx('minigame_jigsaw_piece_take');
    p.order = top;
    top += 1;
    p.offX = (x | 0) - p.x;
    p.offY = (y | 0) - p.y;
    return { hit: true, id: p.id };
  };
  state.dragTo = (x, y) => { // move sample: clamp the piece inside the playground
    if (state.done || mode !== 0 || !grab) return null;
    grab.x = clamp((x | 0) - grab.offX, tray.x, tray.x + tray.w - grab.w);
    grab.y = clamp((y | 0) - grab.offY, tray.y, tray.y + tray.h - grab.h);
    return { id: grab.id, x: grab.x, y: grab.y };
  };
  state.lift = () => { // lift edge: snap iff both axes are within the tolerance
    if (state.done || mode !== 0 || !grab) return { placed: false, won };
    const p = grab;
    grab = null;
    const near = Math.abs(p.x - p.home.x) <= ROP6_JIGSAW_SNAP
      && Math.abs(p.y - p.home.y) <= ROP6_JIGSAW_SNAP;
    if (!near) return { placed: false, won };
    p.x = p.home.x;
    p.y = p.home.y;
    p.placed = true;
    fireSfx('minigame_jigsaw_piece_match');
    p.order = -1; // locked pieces paint beneath the loose tray pieces
    const complete = pieces.every((q) => q.placed);
    if (complete) winLeg();
    return { placed: true, won, complete };
  };
  state.cancel = () => { // m_pnlTouch_CancelBtn: pending = lose + outro
    if (state.done || mode === 4) return;
    pending = spec.lose | 0;
    won = false;
    grab = null;
    mode = 4;
    counter = 0;
  };
  api.cancel = () => state.cancel();
  state.tick = () => { // one m_pnlProcess__OnDraw frame
    if (state.done) return;
    if (mode === 3) {
      if (counter <= 0) mode = 0;
      else counter = Math.max(0, counter - 10);
      return;
    }
    if (mode !== 4) return;
    if (counter > 99) {
      finish(won);
      return;
    }
    counter = Math.min(100, counter + 10);
  };
  state.verdict = () => ({ decided: state.done, scp: state.verdictScp });
  state.read = () => ({
    mode, cols, rows, pieceSet: params.pieceSet, counter, pending, won, fired: state.done,
    board: { ...board }, playground: { ...tray },
    pieces: pieces.map((p) => ({
      id: p.id, col: p.col, row: p.row, placed: p.placed, order: p.order,
      x: p.x, y: p.y, w: p.w, h: p.h, home: { ...p.home },
    })),
    placed: pieces.reduce((n, p) => n + (p.placed ? 1 : 0), 0),
    count: pieces.length,
  });
}

/**
 * One tickable minigame. `spec` from roP6MinigameSpec; the model emits
 * `verdict` {done, scp} when the engine's own rule fires — the host then
 * runs scp via its RunEventScript lane and releases the `minigame` park
 * (mirror of the panel OnDraw sites cited above).
 * Cancel is the m_sgCancelBtn__OnAction shape (pending = lose + outro;
 * Keypad T @0x1ff170, DialLock O @0x1a7198, PassDecode T @0x1fcdec).
 * Lockpick has no cancel button.
 */
export function createRoP6Minigame(spec, opts = {}) {
  const onSfx = typeof opts?.onSfx === 'function' ? opts.onSfx : null;
  const fireSfx = (name) => {
    if (!onSfx || !name) return;
    try { onSfx(name); } catch { /* expected: host sfx optional */ }
  };
  const state = {
    game: spec && spec.game,
    open: true,
    done: false,
    verdictScp: null,
    input: [],
    progress: 0,
  };
  const finish = (win) => {
    if (state.done) return;
    state.done = true;
    state.verdictScp = (win ? spec.win : spec.lose) | 0; // pending-slot shape @0x1a951c/@0x1a956c/@0x1a969e
    state.open = false;
    return state.verdictScp;
  };
  const api = {
    state,
    cancel() { return finish(false); }, // cancel thunks: lose script @0x1a9694/@0x1a88fc
    plan() { return []; },
  };
  switch (spec && spec.game) {
    case 'keypad': {
      setupKeypad(spec, state, finish, api); // T228/T229/T230 (header cites)
      break;
    }
    case 'passDecode': {
      setupPassDecode(spec, state, finish, api, { ...opts, fireSfx }); // T233 (header cites)
      break;
    }
    case 'rollNumber': {
      // T231 = O229 shifted-identical (DT S3a): T Create(iiiib) @0x1fe678,
      // key>9999 rejected by cmp @0x1fe3aa + bhi @0x1fe3b4 (-> @0x1fe462), match
      // __CheckMatchKeyNumber @0x1fe164 (same magic-divide shape, key @+0xf8);
      // extra/bool (+0x100, cosmetic sprite) ignored by the rule.
      if ((spec.key >>> 0) > 9999) { state.refused = 'rollNumber key > 9999 rejected (T __Init cmp @0x1fe3aa + bhi @0x1fe3b4)'; break; }
      const key = digitsOf(spec.key, 4);
      state.key = key;
      state.wheels = [0, 0, 0, 0];
      state.rollDuo = spec.extra2 === 1; // [p6-VPF2] handoff: +0x100 cosmetic spriteB (verdict-neutral)
      state.verdict = () => ({ decided: state.done, scp: state.verdictScp });
      state.roll = (i, delta) => {
        if (state.done || !(i >= 0 && i < 4)) return;
        state.wheels[i] = ((state.wheels[i] + delta) % 10 + 10) % 10; // wrap wheel @0x1a8389 shape
        if ((delta | 0) !== 0) fireSfx('minigame_rolllock_rolling');
        // __CheckMatchKeyNumber: Σ w_i*10^(3-i) == key @0x1a86ee-@0x1a8714
        const shown = state.wheels.reduce((a, w) => a * 10 + w, 0);
        if (shown === (spec.key | 0)) finish(true);
      };
      break;
    }
    case 'dialLock': {
      setupDialLock(spec, state, finish, api, { ...opts, fireSfx }); // P6-AW judging model (header cites)
      break;
    }
    case 'scratch': {
      // [p6-C24] T __Update @0x1f97b0 + __ProcImageScratch @0x1f92d8 (header):
      // the model owns the ONE raster (mask + progress); the paint consumes
      // the same object. Feeds are area-local; subdivision restores the screen
      // frame before s16 conversion and rounding, then translates for stamping.
      const raster = createRoP6ScratchRaster();
      state.scratchRaster = raster;
      state.completeAt = ROP6_SCRATCH_COMPLETE_AT;
      let prev = null; // [0xf4]/[0xf8] previous-point floats, set by a press
      const syncProgress = () => {
        const avg = raster.average(); // win test @0x1f98ea-f2 (float avg, NOT floored)
        state.progress = Math.min(100, Math.floor(avg));
        if (avg >= state.completeAt) finish(true);
      };
      state.scratchPress = (x, y) => { // press leg @0x1f990a: anchor only, dabs nothing
        if (state.done) return;
        prev = { x, y };
      };
      state.scratchMove = (x, y) => { // move leg @0x1f9822: segment dabs, then the win test
        if (state.done) return;
        const cur = { x, y };
        if (!prev) { prev = cur; return; } // no press seen: anchor (the device input never moves first)
        for (const p of roP6ScratchDabPoints(prev.x, prev.y, cur.x, cur.y)) raster.dab(p.x, p.y);
        prev = cur; // @0x1f98fe
        syncProgress();
      };
      state.read = () => ({
        progress: state.progress,
        scratchPct: raster.percentages(),
        scratchAvg: raster.average(),
      });
      break;
    }
    case 'lockpick': {
      setupLockpick(spec, state, finish, api, { ...opts, fireSfx }); // P6-AW judging model (header cites)
      break;
    }
    case 'jigsaw': {
      setupJigsaw(spec, state, finish, api, { ...opts, fireSfx }); // form 9 (1_8.bin); see the constants above
      break;
    }
    default:
      state.refused = `minigame-${spec && spec.game}-no-rule`;
      break;
  }
  return api;
}
