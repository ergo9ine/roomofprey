/** Pack-6 quick-time rules (MiniGame_QTE + QTEElement* family) — the 171-block
 *  seam. Every rule below is read from the guest binary
 *  `.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32`;
 *  anything not settled by the bytes is REFUSED BY NAME (refusal is inert:
 *  the model keeps ticking, it never invents a constant). Record:
 *  `.analysis/rop6/audit/R-verdict.md`.
 *
 *  P6-QT (2026-10-01): the TAB family (op141 Tab, op139 + op140 TabRush chain)
 *  was re-derived on the THEATER blob `libmyst2.theater.5579f076.arm32` (the
 *  build the device runs; every address in its paragraphs below is THEATER)
 *  and is modelled by `createTabFamilyModel` — record
 *  `.analysis/rop6/audit/QT1-tabrush.md`. The ORIGINAL blob carries the same
 *  bytes for those functions, so the round-9 text that stood here was a
 *  misreading, not a build difference. STILL ROUND-9 (unverified on THEATER and
 *  known wrong in two places, QT1 section 7 / BA-qte.md section 11): the
 *  rush/release/timing paragraphs — the element state numbering is REVERSED
 *  there (0 = CURRENT, 1 = APPEAR), so the "no rush/release timeout" claim is
 *  retracted, and `vcvt.s32.f32` truncates toward zero (not round-half-even).
 *
 *  [p6-QX] (2026-10-01, record `.analysis/rop6/audit/QX1-qte-fidelity.md`):
 *  rush, release and slide are now modelled from the THEATER blob too
 *  (`createTimerFamilyModel`, `createSlideModel`) and every device-side
 *  `+0.5 then vcvt.s32.f32` truncates (`roP6QteTrunc`: scale @0x1923a8 /
 *  @0x23f45a, rush/release scalars and carries, timing __Init, slide grid).
 *  SUPERSEDED below, kept for the record: "NO RUSH/RELEASE TIMEOUT, EVER"
 *  (the Timer arms at budget <= counter and FAILS the next frame), "THE CARRY
 *  IS ROUND-HALF-EVEN" (RZ), "acc >= -1.0f carries" (the drain carries only
 *  at acc <= -1.0f, `bls` @0x1f8042) and the SLIDE paragraph's drag/lift rule
 *  (THEATER: a 3x3 checkpoint chain touched in key order, lost only by its
 *  timer — no distance, no lift). Input is the device's per-frame parser
 *  state: edges queue for the next frame, the pressed point rides each frame.
 *
 * THE OBJECTS (main binary, re-derived THIS round)
 * - `MiniGame_QTE` singleton, 0x14 bytes: +0 vptr, +4 WIN script id
 *   (`Event::RunEventScript` argument, @0x1a9c58/@0x1a9d36/@0x1a9db6/
 *   @0x1a9e28/@0x1a9ea0/@0x1a9cce — one store site per Play_*), +8 LOSE
 *   script id (@0x1a9c5e/@0x1a9d38/@0x1a9dbc/@0x1a9e2c/@0x1a9ea4/@0x1a9cd2),
 *   +0xc verdict byte (0 pending, 1 win, 2 lose — `__NoticeResult(i)` is
 *   exactly `str r1,[r0,#0xc]; bx lr` @0x1a9ed8), +0x10 the live element.
 *   Created lazily with `new(0x14)+ctor @0x1a9ab4` by every Play_* (@0x1a9c62
 *   etc.) and destroyed by `MiniGame_QTE::Update` itself.
 * - THE CONSUMER (`Update @0x1a9b94`, run every frame from `IngameMain::Draw
 *   @0x176368`): element `__Update` (vtbl+8) first; then the verdict byte:
 *   1 -> if +4 >= 0 `Event::RunEventScript(+4, 0)` @0x1a9bcc-@0x1a9bd4
 *   (@0x17799c); 2 -> if +8 >= 0 RunEventScript(+8, 0) via the state-2 leg
 *   @0x1a9bea-@0x1a9bee; a negative id skips the branch (@0x1a9bca blt,
 *   falling through to the destroy leg). Either way the singleton is deleted
 *   (deleting-dtor slot1 @0x1a9aa1 via @0x1a9bd8-@0x1a9be6) and `_pInstance`
 *   nulled — THAT is what releases the VM `qte` park: the verdict SCRIPT
 *   runs, not a raw resume. Update returns 1 when there is no QTE at all
 *   (@0x1a9bc2) — the byte-faithful no-op.
 * - ELEMENT base (`QTEElementBase`, C1Eiiii @0x1a43bc): +4 kind tag (rush
 *   passes 1 @0x1a4614, release 0 @0x1a4490, tab 2 @0x1a4790), +8 =
 *   max(a1,0) budget (@0x1a43c8-@0x1a43e6), +0xc counted, +0x10 =
 *   a2<1?1:a2 (@0x1a43d4-@0x1a43fa), +0x14 extra id, +0x18 STATE
 *   {0 appear, 1 current, 2 success, 3 fail} (ctor -1 @0x1a43f2;
 *   `__ChangeState` tbb @0x1a31aa over states 0..3, >3 default @0x1a31d6),
 *   +0x28 elapsed frames / +0x2c per-state duration (Appear/Success/Fail
 *   procs compare them @0x1a3876/@0x1a389c/@0x1a38c0), +0x44/+0x48 the
 *   {proc,arg} pair written by ChangeState (@0x1a31c0/@0x1a31e8) and
 *   invoked by `__Update @0x1a3d90` (`blx [+0x44]` @0x1a3dac), +0x30 sprite,
 *   +0x34/+0x38 centre x,y.
 *   Success/Fail procs @0x1a3894/@0x1a38b8: while +0x28 < +0x2c keep the
 *   anim alive; at the limit call vtbl+0x3c (slot 15)
 *   `__NoticeResult_ToOwner(1|2)` @0x1a38b0/@0x1a38d4, which is exactly a
 *   tail branch to `MiniGame_QTE::__NoticeResult` @0x1a36d4 (b.w @0x1a9ed8).
 * - HIT TEST (`__CollisionCheck @0x1a326c`): circle — (px−[obj+0x34])² +
 *   (py−[obj+0x38])² <= r² with r = the CALLER's arg; rush/release/tab pass
 *   `[obj+0x74]>>1` (@0x1a3d2c/@0x1a3c2c/@0x1a3ce2). P6-AG RESOLVES THE AXIS:
 *   r = widget HEIGHT / 2, NOT width. Proof, every step:
 *     (1) `+0x74 = (u16)[REC+6]` and its twin `+0x70 = (u16)[REC+4]` are stored
 *         side by side in each element C1 (@0x1a46ae/@0x1a46b2 rush; the same
 *         pair @0x1a452e/@0x1a4532 release); REC is the result of the getter
 *         `blx [REC-holder+vtbl,#0x28]` @0x1a46a0 (r1=0) on the object A that
 *         `GameUtilDraw::LoadImgSet @0x1a005c` returns (@0x1a4690 `bl`, then
 *         @0x1a469a `ldr r3,[r0]; ldr r3,[r3,#0x28]; blx r3`).
 *     (2) The SAME ctor then derives the two screen-centre offsets from the
 *         SAME tuple on DIFFERENT axes: `+0x78 = round(r6·[REC+4]/100 + 0.5)`
 *         (@0x1a46b4-@0x1a46ce, divisor 100.0 @0x1a4774, bias 0.5 @0x1a4778)
 *         and `+0x7c = round(r6·[REC+6]/100 + 0.5)` (@0x1a46d2-@0x1a46ec). In
 *         `QTEElementRush::__Draw_ComplateGage @0x1a3f50` the X half-extent is
 *         `centre.x([+0x34]) − (+0x78>>1)` (@0x1a4008 `sub.w sl,sl,fp,asr#1`)
 *         while the Y half-extent feeds off `+0x7c` (@0x1a3f7a→[sp,#0x24],
 *         combined @0x1a4018 `add lr,[sp,#0x20], r3,asr#1`). So [REC+4] drives
 *         X and [REC+6] drives Y.
 *     (3) REC is the engine's 12-byte image-info record: `flags u32@0,
 *         u16 w@+4, u16 h@+6, aux u32@+8` — the exact tuple the pack-6 loader
 *         parses (src/render/rop6/ftt.js `parseImageInfos`: `w=u16le(cur+4)`,
 *         `h=u16le(cur+6)`, same +4/+6 for the atlas header). So [REC+4]=WIDTH,
 *         [REC+6]=HEIGHT, and `r = [REC+6]>>1 = HEIGHT/2`. Not moot: set 28's
 *         widget frames include non-square 61x239 / 442x218 / 139x88 as well as
 *         288x288 / 36x36, so the axis choice changes real hit areas.
 * - INPUT (`cflInput::GetInstance @0x1ed40c` -> [mgr+0x80] touch state):
 *   slot22 (+0x58) = last touch position (out x,y, returns present) used by
 *   release @0x1a3bb6-@0x1a3bbf; slot23 (+0x5c) = touch EVENT (0 none,
 *   1 press) used by rush/tab/timing @0x1a3d1c/@0x1a3cd6/@0x1a7876.
 *
 * THE SIX GAMES (kinds; element sizes from the Play_* `new`):
 * - TIMING  op137, QTEElementTiming (0x188, @0x1a9c32): a marker OSCILLATES:
 *   pos(+0x54) += step(+0x58)*dir(+0x5c) per frame (@0x1a77ae-@0x1a77ba mla),
 *   at pos > bound(+0x50) dir := -1 and pos := bound (@0x1a77c2-@0x1a77cc),
 *   at pos <= 0 with dir<=0 pos := 0 (@0x1a7822-@0x1a782e). Window flag
 *   byte +0x6c = (start(+0x60) <= pos <= start+span(+0x64))
 *   (@0x1a77d0-@0x1a7820). PRESS: touch event == 1 -> if flag then VERDICT 1
 *   else VERDICT 2 (@0x1a786c-@0x1a7896 ite eq: flag==0 -> 2). NO timeout
 *   exists: ResultCheck only ever verdicts on a press — waiting is safe.
 *   REFUSED BY NAME (narrowed by P6-AG): `QTEElementTiming::__Init(i,i,i)
 *   @0x1a7b78` — the gate asked whether the VFP store is bit-preserving; it IS.
 *   Every stored word is the result of a `vcvt.s32.f32` (@0x1a7c2a/@0x1a7c2e)
 *   followed by `vstr s13,[r4,#0x60]`/`vstr s14,[r4,#0x64]` (@0x1a7c38/
 *   @0x1a7c5c), so the runtime's integer `ldr` reads a CLEAN integer, not a
 *   misread float — the old "vstr/ldr width mix corrupts it" framing was WRONG.
 *   The value each field takes is `round( (op·scalar) / 100.0 + 0.5 )` with the
 *   scalar `r0 = [singleton+0x9c]` read @0x1a7b94 (16·r0 @0x1a7ba2, 15·r0
 *   @0x1a7ba4, 1000·r0 @0x1a7bac, 184·r0 @0x1a7bcc, 17·r0 @0x1a7bf0, op·r0
 *   @0x1a7bb8/@0x1a7bc4/@0x1a7bdc), divisor 100.0 (@0x1a7d64) and bias 0.5
 *   (@0x1a7d68). That scalar is a heap singleton slot → the effective
 *   {bound,step,start,span} stay NOT-reproducible-offline (a per-frame scale),
 *   so the model still takes them as host parameters and REFUSES to judge a
 *   press when they are absent — now for the right reason (an unknown runtime
 *   SCALE, not a float/int type clash).
 * - SLIDE   op138, QTEElementSlide (0x16c @0x1a9ca0-ish): vtbl slot14
 *   `__ResultCheck @0x1a9fec`: requires state-latch +0x124 == 1 (@0x1a9ff0);
 *   drag delta = (+0x8c) - (+0x88) must reach (+0x50)<<2 (cmp unsigned
 *   `blo` @0x1a9ffc-@0x1aa00c) before the release event (@0x1aa010: mgr
 *   slot24 +0x60 == 1) commits; the node sprite @0x1a715d-style
 *   SetCutIdx animation @0x1aa026-@0x1aa03e then decides: still frames left
 *   0, exhausted 2. P6-AB SETTLES the answer: Play_Slide's PKc (case gate
 *   @4 bit2 = 0 → bpl leg @0x14b85c `ldr r0,[this,#0x40]; adds r0,r0,r7`
 *   = the GetText @0x200030 base) is the TEXT RUN at stream[bank + u32@8]
 *   — a digit string over '1'..'9': `QTEElementSlide::__Init(PKc) @0x1aabb0`
 *   loops the chars (strlen-like @0x1aabc8), per char `subs #0x31; uxtb;
 *   cmp #8; bhi skip` @0x1aabfa-@0x1aac02 (zero and anything outside
 *   '1'..'9' is SKIPPED, not fatal), converts via `bl #0x157190` and
 *   indexes an 8-byte-record table `add r1,[sl],r1,lsl#3` @0x1aac22 to
 *   build one 52-byte node object per digit (@0x1aac12 `movs r0,#0x34` +
 *   new, list at +0x8c/+0x90). All 18 shipped slide keys are /^[1-9]+$/
 *   (census over the real bytes). (+0x50)<<2's +0x50 is the widget sprite
 *   record — refused as before, so the distance stays host-supplied.)
 * - TABRUSH op139 (P6-QT: RE-DERIVED ON THE THEATER BLOB — every address
 *   below is `libmyst2.theater.5579f076.arm32`; record QT1-tabrush.md; the
 *   round-9 paragraph that stood here read the ORIGINAL blob and got the
 *   state numbering, the node fields and the budget wrong). `Play_TabRush
 *   @0x1ffb8c` (`IsActivated @0x1ff9bc` guard; new QTEElementTabRush 0x6c;
 *   `[QTE+4] = win`, `[QTE+8] = lose` @0x1ffbbe/@0x1ffbc0) — its first
 *   operand (u32@8) is only `vector::reserve(count)` (C1 @0x1f8db8-0x1f8dfa):
 *   THE CHAIN IS THE op140 ROWS ACTUALLY ADDED, never the op139 count.
 *   op140 `Set_TabRushNode @0x1ff97c` (guard: element +4 == 3 @0x1ff994-98)
 *   forwards through vptr+0x4c (`ldr r4,[r4,#0x4c]` @0x1ff9ae = vtable+0x54:
 *   the QTEElementTabRush vtable @0x9e3838, word 21 = 0x1f8f31) to
 *   `QTEElementTabRush::__SetNode @0x1f8f30`,
 *   which heap-copies the five operands into a 0x14-byte stTabNodeData
 *   {+0 x%, +4 y%, +8 budget, +0xc delay, +0x10 sfx} (@0x1f8f46-@0x1f8f5c).
 *   Decode (handler @0x19bc96, call @0x19bcb8; `GetScriptValue<short>` at
 *   operand bytes 0/2/4/6, `<int>` at 8): x% = s16@10, y% = s16@12,
 *   budget = s16@8, delay = s16@14, sfx = u32@16 (all four halves `ldrsh`).
 *   `__Update @0x1f8c6c` (per frame, vptr+8, from `MiniGame_QTE::Update
 *   @0x1ffa1c`): (1) `Singleton<Tutorial>` alive -> return @0x1f8c6c-0x1f8c80
 *   (the QTE clock freezes under the first-time help popup); (2) the chain
 *   `__ResultCheck @0x1f7808` (vptr+0x38): all nodes spawned AND no live
 *   child -> `success >= N ? 1 : 2` (`ite lt` @0x1f782c), N = nodes added;
 *   1|2 -> `__NoticeResult_ToOwner` (vptr+0x3c) writes the QTE verdict byte;
 *   (3) SPAWN loop @0x1f8caa-0x1f8d38: the next node spawns when its delay
 *   <= the chain counter (+0x64) OR no child is alive; the spawn news a
 *   QTEElementTab(x%, y%, budget, sfx, parent) @0x1f8cec-0x1f8d02, runs
 *   `__ChangeState(1)` (APPEAR) @0x1f8d06-0x1f8d10, resets the counter
 *   @0x1f8d28 and re-tests the NEXT node at counter 0 in the same frame
 *   (delay 0 -> same-frame spawn); otherwise the counter ticks +1
 *   @0x1f8cbe-0x1f8cc0; (4) every live child's `__Update` runs, in list
 *   order. A child reports through `__NoticeResult_ChildNode @0x1f791c`
 *   (removes + deletes it; `success += (result == 1)` @0x1f7950-0x1f7958).
 *   THE LOSE LEG: a chain LOSES only at its END, when any child failed
 *   (timed out); the remaining nodes still spawn and can still be hit.
 * - TAB     op141 (P6-QT, THEATER). `Play_Tab @0x1ffbf0` (x%, y%, budget,
 *   win, lose, sfx) = operands s16@12, s16@14, u32@8, s16@16, s16@18,
 *   u32@20 (handler call @0x199b46; the old decode read x% as the budget
 *   and the budget as `a0`). QTEElementTab (0x58): `C1 @0x1f8bec` passes
 *   (kind 2, budget = max(a3,0), 1, sfx) to `QTEElementBase::C1 @0x1f8820`
 *   (`bic r2,r2,r2,asr#31` @0x1f882c -> +8; `+0x14 = sfx` @0x1f8844) and
 *   places the widget at `(trunc(x%*W/100), trunc(y%*H/100))` where
 *   W,H = words 2,3 of `cflGraphics::flGetViewBox @0x274b20` (call
 *   @0x1f8c22; `mul` @0x1f8c32/@0x1f8c38, the smull-0x51eb851f /100 idiom
 *   @0x1f8c3c-0x1f8c4e, stores +0x34/+0x38 @0x1f8c4c/@0x1f8c52) — 1280x768 on
 *   the design surface. THE RULE (`__ResultCheck @0x1f8118`): (a) the BASE
 *   check @0x1f76b4: budget > 0 and budget <= counter(+0xc) -> 2 (TIMEOUT —
 *   the budget is a FRAME count, counted by `Base::__Update @0x1f81f4` only
 *   in state 0 = CURRENT, @0x1f8212-0x1f8224; it is NOT a miss allowance);
 *   (b) `cflInputSingleTouchParser::BeenTouchDown @0x27b844` (vptr+0x5c,
 *   @0x1f813a: status bit 0x40 = a touch-DOWN this frame, position = the
 *   DOWN point s16 @0x27b852/@0x27b85a); none -> 0; (c) `__CollisionCheck
 *   @0x1f76cc` with the BAKED radius 75 (`movs r2,#0x4b` @0x1f8148):
 *   (px-x)^2 + (py-y)^2 <= 75^2 -> `__PlayTouchSEE(1)` (vptr+0x44; sfx on
 *   channel 2) and result 1. A press OUTSIDE the ring returns 0 and costs
 *   NOTHING (no miss counter exists). `__UpdateProc_Current @0x1f7c9c` turns
 *   1 into ChangeState(2) SUCCESS and 2 into ChangeState(3) FAIL. STATE
 *   NUMBERING (member-pointer table @0x85bfb8 via the `tbb @0x1f7606`):
 *   0 CURRENT, 1 APPEAR, 2 SUCCESS, 3 FAIL — the reverse of the round-9
 *   text: Play_* enter state 1 = APPEAR, and `__UpdateProc_Appear @0x1f7cd0`
 *   ends in ChangeState(0) @0x1f7ce6-0x1f7cea. Phases last the CUT COUNT of
 *   the state's motion of sprite set 29 (`GetBaseSpriteInfo @0x1f77bc`: set
 *   0x1d; motion appear 0 / current 1 / success 2 / fail 3; `+0x2c =
 *   cGameSprite::GetCutCount @0x24dde0` @0x1f7b1e-0x1f7b22, pinned from the
 *   staged bytes in tests/rop6-qte-judges.test.js): 11 / 24 / 25 / 21; the
 *   Draw of the SAME frame advances the cut (`Base::__Draw @0x1f7c16-
 *   0x1f7c20`, after `MiniGame_QTE::Update` — both from `IngameMain::Draw
 *   @0x1c78dc/@0x1c78e0`), so a phase of N cuts spans N+1 `__Update`s: the
 *   result is noticed to the owner N+1 frames after the state was entered
 *   (Success @0x1f7cf4 -> `__NoticeResult_ToOwner(1)` @0x1f7d10-0x1f7d12;
 *   Fail @0x1f7d18 -> 2). A standalone Tab writes the QTE verdict byte
 *   (`Base::__NoticeResult_ToOwner @0x1f7b2c` -> `__NoticeResult @0x1ffd60`);
 *   a chain child reports to its parent (`Tab::__NoticeResult_ToOwner
 *   @0x1f7b3c`, vptr+0x50). TIMELINE (frame 0 = the element's first
 *   `__Update`): APPEAR 0..10 (presses IGNORED = "early"), ChangeState(0)
 *   at 11 (the same frame's post-proc counter = 1), presses judged at
 *   12..10+budget (counter 1..budget-1), TIMEOUT at 11+budget ("late": the
 *   base check runs BEFORE the touch check, so a press on that frame loses),
 *   then the Fail/Success phase; `Tab::__ChangeState(0)` also runs
 *   `Tutorial::Run(2,0,0,0) @0x1f7f2e-0x1f7f34` (first-time help; NOT
 *   modelled — REFUSED BY NAME, `geom.paused` is the hook) and arms the ring
 *   animation step float(24)/float(budget) @0x1f7f3e-0x1f7f58 (cosmetic).
 * - RUSH    op135, QTEElementRush (0x9c @0x1a9e0a): EACH PRESS event inside
 *   the circle @0x1a3d10-@0x1a3d34 fills the bar: s(+0x98) += (+0x94),
 *   integer carry into +0x90 clamped 0..100 (@0x1a3d54-@0x1a3d70); rate =
 *   float(+0x7c)/float(+0x10) @0x1a474c-@0x1a4762, +0x10 = max(op135
 *   a1,1). WIN when +0x90 > 0x63 (@0x1a3a5e-@0x1a3a62); a press outside the
 *   circle does nothing (the collision gate @0x1a3d34 `beq` exits the fill).
 *   REFUSED BY NAME (narrowed by P6-AG): the rate's numerator +0x7c is no
 *   longer opaque — P6-AG read the store: +0x74=rec+6, +0x78=round(r6·rec+4/
 *   100)+0.5, +0x7c=round(r6·rec+6/100)+0.5 (rec+4/rec+6 = the widget's
 *   `cflImageInfo` w/h, div/bias literals @0x1a4774/@0x1a4778), and the rate
 *   `+0x94 = float(+0x7c)/float(+0x10)` is stored @0x1a45cc-@0x1a45e2 (release)
 *   / @0x1a474c-@0x1a4762 (rush), +0x10 = max(a1,1). So rate =
 *   round-half-even(scale·widgetHeight/100 + 0.5) / max(a1,1) — P6-BA
 *   SETTLED both unknowns (see the P6-BA block below): the scale is
 *   `roP6QteScaleFromWidth(hostWidth)` (100 on the 1280 design surface)
 *   and the widget frames are staged (set-27/28 img0 = 288x288, so the
 *   rate is 288/max(a1,1)); `geom.fillPerTap` stays as an explicit host
 *   override, and without either the stage stays inert.
 * - RELEASE op136, QTEElementRelease (0xa0 @0x1a9e82): HOLD inside the
 *   circle (+0x74/2 @0x1a3c2c): while the last touch point is inside,
 *   s(+0x98) += (+0x94) with the same carry-to-+0x90 clamp (@0x1a3c36-
 *   @0x1a3c54); on frames WITHOUT touch the bar DRAINS at 0.1*rate —
 *   `vmls s15, [+0x94], 0.1f` @0x1a3bbe-@0x1a3bd6 (literal 0.1f @0x1a3ca8)
 *   — and at <= -1.0f (literal @0x1a3cac) the press SFX stops (@0x1a3be0-
 *   @0x1a3bf8, vtbl+0x48 slot18 __StopTouchSEE). WIN +0x90 > 0x63
 *   (@0x1a3a46-@0x1a3a4e). The window/timeout legs (Timer::__ResultCheck
 *   @0x1a3a08: +0x4c == 1, elapsed(+0x58) >= total(+0x54) -> 2, gauge
 *   sprite +0x50 null -> 2) are ARMED only from Timer::__UpdateProc_Current
 *   @0x1a3948-@0x1a39e8 when (+0x8) > 0 and (+0x8) <= (+0xc) — P6-BA
 *   PROVED DEAD for both kinds, all operands: Timer C1 sets +0x4c = -1
 *   (@0x1a4464) and Play_* enter state 1 directly, so the arming block
 *   (needs +0x4c == 0 @0x1a3948) never runs and the +0x4c == 1 leg
 *   (@0x1a3a0c) never passes. Verdict = bar > 0x63 only; LOSE ids and
 *   the budget never fire here. (The old "percent never falls" and
 *   "0x54/0x58 width mix" notes are retired — see the P6-BA block.)
 *
 * OP DECODE (byte offsets inside the 8+8+argc command, corpus-verified):
 *   op135 u16@8 w?, u16@10 rate divisor(a1), u16@12 WIN, u16@14 LOSE, u32@16
 *   sfx — @0x1a9de8;  op136 same shape @0x1a9e60;  op137 u16@8, u16@10,
 *   u32@12 (-> timing __Init), u32@16 WIN, u32@20 LOSE, u32@24 extra —
 *   @0x1a9c0c;  op138 u32@8 keyOperand = bank offset of the digit-string node key (P6-AB SETTLED: GetText @0x200030 leg @0x14b85c), u32@12 rate divisor, u16@16 WIN, u16@18
 *   LOSE, u32@20 — @0x1a9c8c;  op139 u32@8 reserve-count (NOT the chain
 *   length), s16@12 WIN, s16@14 LOSE — THEATER @0x19bcc0 (Play_TabRush
 *   @0x1ffb8c);  op140 s16@8 budget, s16@10 x%, s16@12 y%, s16@14 delay,
 *   u32@16 sfx — THEATER @0x19bc96 (Set_TabRushNode @0x1ff97c);  op141
 *   u32@8 budget, s16@12 x%, s16@14 y%, s16@16 WIN, s16@18 LOSE, u32@20 sfx
 *   — THEATER @0x199acc (Play_Tab @0x1ffbf0).  (The round-9 lines here gave
 *   op140 as four anonymous halves and op141's x% as the "budget".)
 *
 * P6-BA SETTLED (this lane; the three refusals above are gone for
 * rush/release/timing — the model judges from spec + two host numbers):
 * - THE SCALE. `r6 = [singleton+0x9c]` is `cflUi +0x9c`, the UI zoom
 *   percent off the letterboxed 5:3 frame. Writers, complete by a
 *   full-segment byte-pattern scan (T3/T4/VSTR + ARM; the scan's first
 *   pass missed the `0xED80`-shaped VSTR and was re-run fixed): ONLY
 *   `cflUi::C1` (= 100 @0x1b31bc; +0x98 = 1.0f @0x1b31a2) and
 *   `cflUi::ChangeUIZoomRate` (@0x1b4c1e/@0x1b4c26). Sole caller @0x13f0c6
 *   in `cGameManager::InitOnStartUp` (non-virtual: `_ZTV5cflUi` @0x933e80
 *   holds no such entry; the `0x1b4bdc` literal appears NOWHERE in the
 *   binary) passes `[gmInstance+8]` = round(100·gIFBSizeW/1280 + 0.5)
 *   (@0x141d08-@0x141d2c, literals 1280.0f @0x141d68 / 0.5f @0x141d6c),
 *   and `gIFBSizeW @0x953828` = 5·min(floor(w/5),floor(h/3)) comes from
 *   `SetFrameBufferSizeByPercent @0x13ed24` (magics 0x66666667/0x55555556
 *   @0x13ed40-@0x13ed66, min @0x13ed6e-@0x13ed72, W = 5k @0x13ed74,
 *   H = 3k @0x13ed78; sole caller `CreateGraphics @0x13edf0`).
 *   `roP6QteScaleFromWidth(frameW)` replicates BOTH roundings: the gm8
 *   stage, then `+0x9c = RN(0.5 + (rate/100)·100)` (`vmla` @0x1b4c1a
 *   with the 0.5f init @0x1b4c34, `vcvt` @0x1b4c22 — AV7 C7; the second
 *   stage rounds odd gm8 outputs up). `roP6QteScaleFromSurface(w,h)`
 *   feeds it the letterboxed frame (`roP6QteFrameWidth`): 1280x768 ->
 *   100, 1280x720 -> 94, 1920x1080 -> 142. The deadband skips the
 *   rewrite at exactly 100 (@0x1b4bf8-@0x1b4c10), so +0x9c keeps the
 *   ctor's 100 there.
 * - THE WIDGET FRAMES. Rush `LoadImgSet(28)` (r1 = 0x1c @0x1a468e) and
 *   release `LoadImgSet(27)` (r1 = 0x1b @0x1a450e) — DIFFERENT sets —
 *   then the cflImageInfo getter (blx [vtbl,#0x28]) index 0 fills
 *   +0x70/+0x74/+0x78/+0x7c and index 1 fills +0x80/+0x84/+0x88/+0x8c.
 *   Staged bytes via the real loader: set-27 img0 = 288x288, set-28
 *   img0 = 288x288. So +0x7c = round-half-even(288.5) = 288 and the
 *   circle radius = 288>>1 = 144 for BOTH kinds; rate = 288/rateDiv.
 *   `roP6QteFillRate(widgetH, rateDiv, scale)` replicates the
 *   `float(+0x7c)/float(+0x10)` store @0x1a45cc-@0x1a45e2/@0x1a474c-62.
 * - THE CARRY IS ROUND-HALF-EVEN, not truncation: both fill legs carry
 *   via `vcvt.s32.f32` (@0x1a3d54 rush / @0x1a3c7e release / @0x1a3bfa
 *   drain). The release drain DOES move the percent: on no-touch/miss
 *   frames acc -= rate·0.1f (`vmls` @0x1a3bca; literals 0.1f @0x1a3ca8,
 *   -1.0f @0x1a3cac, 1.0f @0x1a3cb0, all read back) and when acc >=
 *   -1.0f (`bls` @0x1a3bde TAKEN) carry = RN(acc) lands in +0x90
 *   (negative carries included, clamped 0..100 @0x1a3c0c-@0x1a3c16) —
 *   the old "percent never falls" comment was wrong and is retired.
 * - NO RUSH/RELEASE TIMEOUT, EVER (stronger than "in shipped ranges"):
 *   Timer C1 sets +0x4c = -1 (@0x1a4464); Play_* enter state 1
 *   directly (@0x1a9e22/@0x1a9e9a/@0x1a9c50), and only state 0 would
 *   zero +0x4c (@0x1a38fc) — so the arming block (@0x1a3948, needs
 *   +0x4c == 0) and the Timer::__ResultCheck leg (needs +0x4c == 1
 *   @0x1a3a0c) are BOTH dead. Verdict = bar > 0x63 only; LOSE ids and
 *   the budget never fire for these two kinds (draw/gauge only).
 * - TIMING MAPPING (the single `bl` caller scan: Play_Timing has exactly
 *   one caller, the op137 case @0x149814): __Init(a1 = s16@8 [step],
 *   a2 = s16@10 [start], a3 = u32@12 [span]) — SIGNED halves (`ldrsh`
 *   @0x149802/@0x149806), WIN = u32@16, LOSE = u32@20, extra = u32@24.
 *   `roP6QteTimingScalars()` replicates the full @0x1a7b78-@0x1a7cf2 map
 *   incl. start = max(0,·) (@0x1a7c3c-@0x1a7c40) and the
 *   bound < start+span → start = bound-span clamp (@0x1a7c6c-@0x1a7c78).
 *   The window flag is INCLUSIVE both ends (@0x1a77d0-@0x1a7820).
 * - SIGNEDNESS: op135/136 halves are ALL `ldrsh` (@0x14aed0-@0x14aedc /
 *   @0x14af00-@0x14af0c): win/lose/budget/rateDiv are s16; negative
 *   WIN/LOSE ids skip the branch (@0x1a9bca blt). All 30
 *   shipped op135/136 rows are non-negative, so s16 == u16 on shipped
 *   data — the fix changes no shipped verdict.
 * - HOST CONTRACT (trap #4: no geom, no verdict): the model resolves
 *   rush/release from `geom.widgetH` (the staged set-27/28 img0 height
 *   the loop's `ensureQteWidget` already loads) + `geom.surfaceW`/
 *   `geom.surfaceH` (the loop's live surface dims, letterboxed per
 *   @0x13ed24), and timing from `geom.surfaceW`/`geom.surfaceH`; an
 *   explicit `geom.fillPerTap`/`fillPerSec`/`{bound,step,start,span}`
 *   still wins. Without them the stage stays alive, as before.
 */

import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../patches/policy.js';

function resolveQtePolicy(geom) {
  if (geom?.patchPolicy) return geom.patchPolicy;
  if (typeof geom?.patchMode === 'string') return resolveRoP6PatchPolicy(geom);
  return null;
}

function accumulateQteAdvance(cur, delta, patchPolicy, site) {
  if (cur > 0 && delta > 0 && applyRoP6Patch(patchPolicy, 'ROP6-B18', site, { cur, delta })) {
    return cur + delta;
  }
  return delta;
}

function makeQteFireSfx(geom) {
  const onSfx = typeof geom?.onSfx === 'function' ? geom.onSfx : null;
  return (op, rawId) => {
    if (!onSfx || !Number.isInteger(rawId)) return;
    const id = rawId | 0;
    if (id < 0) return;
    try { onSfx({ op, id }); } catch { /* expected: host audio optional */ }
  };
}


function qteGeomPaused(geom) {
  return typeof geom.paused === 'function' ? !!geom.paused() : !!geom.paused;
}

/** Element kind per op (MiniGame_QTE::Play_* callee, round-3 opcodes.js). */
export const ROP6_QTE_OPS = Object.freeze({
  135: 'rush', // Play_Rush @0x1a9de8
  136: 'release', // Play_Release @0x1a9e60
  137: 'timing', // Play_Timing @0x1a9c0c
  138: 'slide', // Play_Slide @0x1a9c8c
  139: 'tabRush', // Play_TabRush @0x1a9d04 (sync — opcodes.js act:return)
  140: 'tabRushNode', // Set_TabRushNode @0x1a9af4 (adds a node)
  141: 'tab', // Play_Tab @0x1a9d68
});

/** Verdict values written to MiniGame_QTE+0xc (@0x1a9ed8 + Success/Fail
 *  procs @0x1a38b0/@0x1a38d4). */
export const ROP6_QTE_VERDICT = Object.freeze({ pending: 0, win: 1, lose: 2 });

/** Widget image set per fill kind (the `LoadImgSet` argument: rush r1 =
 *  0x1c @0x1a468e, release r1 = 0x1b @0x1a450e; the rate/radius record is
 *  always getter index 0). Staged bytes via the real loader: set-27 img0
 *  = 288x288, set-28 img0 = 288x288. */
export const ROP6_QTE_WIDGET_SET = Object.freeze({ rush: 28, release: 27, widgetFrame: 0 });

/** Round-half-even. [p6-QX] NOT a device conversion any more: P6-BA read
 *  `vcvt.s32.f32` as FPSCR rounding, but the encoding (`EEBD 7AE7` / `EEFD
 *  7AE7`, op bit 7 = 1) is VCVT = round TOWARD ZERO on every device; the
 *  FPSCR form would be VCVTR (`EEBD 7A67`, capstone `vcvtr`), and the THEATER
 *  QTE code has ZERO of those (QX1 §1). Every device-side conversion below
 *  is `roP6QteTrunc`. Kept as an export for callers that pinned it. */
export function roP6QteRoundHalfEven(x) {
  const n = Math.floor(x);
  const f = x - n;
  if (f < 0.5) return n;
  if (f > 0.5) return n + 1;
  return (n % 2 === 0) ? n : n + 1;
}

/** [p6-QX] `vcvt.s32.f32` (op bit 7 = 1) = round TOWARD ZERO, both signs —
 *  THEATER sites: scale @0x1923a8 / @0x23f45a, rush/release +0x78/+0x7c
 *  @0x1f8b2e/@0x1f8b4c / @0x1f89ae/@0x1f89cc, carries @0x1f81b8 (rush),
 *  @0x1f80e2 (release fill), @0x1f805e (release drain), timing __Init
 *  @0x1fc062-@0x1fc11a, slide grid @0x200048/@0x200082. NaN converts to 0
 *  on the device (VCVT of a NaN); the port never feeds one. */
export function roP6QteTrunc(x) {
  return Number.isNaN(x) ? 0 : Math.trunc(x);
}

const f32 = (x) => Math.fround(x);

/** The letterboxed framebuffer width `gIFBSizeW @0x953828` for a host
 *  surface `w`x`h` (P6-BA/AV7): replicates `SetFrameBufferSizeByPercent
 *  @0x13ed24` — k = min(floor(w/5), floor(h/3)) (÷5/÷3 magics
 *  @0x13ed40-@0x13ed66, min @0x13ed6e-@0x13ed72), W = 5k @0x13ed74
 *  (stored @0x13ed80). Null unless both dims are finite non-negative
 *  numbers. 1280x768 -> 1280; 1280x720 -> 1200; 1920x1080 -> 1800. */
export function roP6QteFrameWidth(w, h) {
  if (typeof w !== 'number' || !Number.isFinite(w) || w < 0) return null;
  if (typeof h !== 'number' || !Number.isFinite(h) || h < 0) return null;
  return 5 * Math.min(Math.floor(Math.trunc(w) / 5), Math.floor(Math.trunc(h) / 3));
}

/** The settled UI-zoom scale `[cflUi+0x9c]` for a framebuffer width `w`
 *  (P6-BA/AV7 found the two stages; [p6-QX] both TRUNCATE on THEATER —
 *  see roP6QteZoomFromWidth for the addresses): gm8 = trunc(100·w/1280 +
 *  0.5), then +0x9c = trunc(0.5 + (gm8/100)·100) outside the deadband.
 *  1280 -> 100, 1200 -> 94, 1210 -> 95, 1800 -> 141, 390 -> 30. Null
 *  unless `w` is a finite non-negative number. */
export function roP6QteScaleFromWidth(w) {
  const z = roP6QteZoomFromWidth(w);
  return z ? z.scale : null;
}

/** [p6-QX] The UI zoom pair `{scale, zoom}` = `[cflUi+0x9c]` (int) and
 *  `[cflUi+0x98]` (f32) for a framebuffer width `w`, THEATER bytes, BOTH
 *  stages truncating:
 *  - `cGameManager::InitInstance @0x192364`: gm8 = vcvt(RZ)(f32(f32(100·W)
 *    /1280.0f) + 0.5f) (`mul` @0x192388, 1280.0f @0x1923e8, 0.5f @0x1923ec,
 *    `vcvt.s32.f32` EEFD 7AE7 @0x1923a8, `vstr [gm,#8]` @0x1923ac);
 *  - `cflUi::ChangeUIZoomRate @0x23f414`: z = f32(gm8)/100.0f (100.0f
 *    @0x23f464); inside the ±eps deadband around the current +0x98 (eps
 *    0x3727c5ac @0x23f468; the ctor's 1.0f) NOTHING is rewritten (+0x9c
 *    keeps the ctor's 100), else +0x98 = z (`vstr` @0x23f456) and +0x9c =
 *    vcvt(RZ)(0.5f + z·100.0f) (`vmla` @0x23f452, EEBD 7AC7 @0x23f45a).
 *  1280 -> {100, 1.0}; 1200 -> {94, f32(0.94)}; 1800 -> {141, f32(1.41)}
 *  (BA's round-half-even said 142); 390 -> {30, f32(0.30)} (BA said 32).
 *  Null unless `w` is a finite non-negative number. */
export function roP6QteZoomFromWidth(w) {
  if (typeof w !== 'number' || !Number.isFinite(w) || w < 0) return null;
  const gm8 = roP6QteTrunc(f32(f32(f32(100 * Math.trunc(w)) / 1280) + 0.5));
  const z = f32(f32(gm8) / 100);
  const eps = f32(9.999999747378752e-6); // 0x3727c5ac @0x23f468
  const cur = 1; // [cflUi+0x98] from the ctor (cflUi::C1 @0x23d9bc: 1.0f, +0x9c = 100)
  if (!(cur > f32(z + eps)) && !(cur < f32(z - eps))) return { scale: 100, zoom: cur, gm8 }; // bhi @0x23f438 / blt @0x23f446 not taken
  return { scale: roP6QteTrunc(f32(0.5 + f32(z * 100))), zoom: z, gm8 };
}

/** The scale for a host surface `w`x`h`: the letterboxed frame width
 *  through the two-stage pipeline. Null unless both dims resolve. */
export function roP6QteScaleFromSurface(w, h) {
  return roP6QteScaleFromWidth(roP6QteFrameWidth(w, h));
}

/** [p6-QX] The `{scale, zoom}` pair for a host surface (see roP6QteZoomFromWidth). */
export function roP6QteZoomFromSurface(w, h) {
  return roP6QteZoomFromWidth(roP6QteFrameWidth(w, h));
}

/** The `trunc(scale·px/100 + 0.5)` idiom behind +0x7c (rush/release,
 *  THEATER @0x1f8b4c/@0x1f89cc), every timing scalar (__Init @0x1fbfb0:
 *  @0x1fc062-@0x1fc11a) and the slide grid (@0x200048/@0x200082): integer
 *  multiply, `/100.0f`, `+0.5f`, `vcvt.s32.f32` = round TOWARD ZERO
 *  ([p6-QX]; BA rounded half-even). Null unless both inputs are finite
 *  numbers. */
export function roP6QteScaled(px, scale) {
  if (typeof px !== 'number' || !Number.isFinite(px)) return null;
  if (typeof scale !== 'number' || !Number.isFinite(scale)) return null;
  return roP6QteTrunc(f32(f32(f32(scale * Math.trunc(px)) / 100) + 0.5));
}

/** The full `QTEElementTiming::__Init @0x1a7b78` scalar map (P6-BA):
 *  step = scaled(a1), start0 = max(0, scaled(a2)) (@0x1a7c3c-@0x1a7c40),
 *  span = scaled(a3), bound = scaled(1000) (= trunc(10·scale+0.5) [p6-QX]
 *  @0x1a7c52-@0x1a7c6e), then `bound < start0+span → start = bound-span`
 *  (@0x1a7c6c-@0x1a7c78, stored unclamped). Null unless all three
 *  sources and the scale are finite numbers. */
export function roP6QteTimingScalars(stepSrc, startSrc, spanSrc, scale) {
  const step = roP6QteScaled(stepSrc, scale);
  const startRaw = roP6QteScaled(startSrc, scale);
  const span = roP6QteScaled(spanSrc, scale);
  const bound = roP6QteScaled(1000, scale);
  if (step == null || startRaw == null || span == null || bound == null) return null;
  const start0 = Math.max(0, startRaw);
  const start = (bound < start0 + span) ? bound - span : start0;
  return { bound, step, start, span };
}

/** The rush/release fill rate `+0x94 = float(+0x7c)/float(+0x10)` (P6-BA):
 *  replicates the store @0x1a45cc-@0x1a45e2 (release) /
 *  @0x1a474c-@0x1a4762 (rush) — `+0x7c = roP6QteScaled(widgetH, scale)`
 *  (the `cflImageInfo` height, `ldrh [REC,#6]` @0x1a46b0 rush /
 *  @0x1a4530 release), `+0x10 =
 *  max(rateDiv,1)`. Null unless all three inputs are finite
 *  (widgetH/rateDiv non-negative). `Math.fround(num/den)` is
 *  bit-identical to the engine's `vdiv.f32` on all 10 shipped divisors
 *  (checked against an independent BigInt long-division rounding). */
export function roP6QteFillRate(widgetH, rateDiv, scale) {
  if (typeof widgetH !== 'number' || !Number.isFinite(widgetH) || widgetH < 0) return null;
  if (typeof rateDiv !== 'number' || !Number.isFinite(rateDiv) || rateDiv < 0) return null;
  if (typeof scale !== 'number' || !Number.isFinite(scale)) return null;
  const num = roP6QteScaled(widgetH, scale);
  if (num == null) return null;
  return f32(f32(num) / f32(Math.max(1, Math.trunc(rateDiv))));
}

const u16 = (a, o) => (a && a.length > o + 1 ? a[o] | (a[o + 1] << 8) : 0);
const s16 = (a, o) => { const v = u16(a, o); return v > 0x7fff ? v - 0x10000 : v; }; // ldrsh case fetches (P6-BA)
const u32 = (a, o) => (a && a.length > o + 3
  ? ((a[o] | (a[o + 1] << 8) | (a[o + 2] << 16) | (a[o + 3] << 24)) >>> 0) : 0);
const i32 = (v) => (v > 0x7fffffff ? v - 0x100000000 : v);

/**
 * Decode one QTE park command (the VM's `k:'qte'` emits carry `args` = the
 * raw fwd bytes from +8). Returns the rule spec, with per-field byte
 * offsets. Every refused conversion is `null` — never a guessed constant.
 */
export function roP6QteSpec(op, args, opts = {}) {
  switch (op) {
    case 135: return {
      kind: 'rush',
      win: s16(args, 4), lose: s16(args, 6), sfx: u32(args, 8), // ldrsh @0x14af00-@0x14af0c; negative ids skip the branch (@0x1a9bca)
      rateDiv: Math.max(s16(args, 2), 1), budget: Math.max(s16(args, 0), 0), // +0x10 = max(a1,1) @0x1a43c2-@0x1a43fa; +8 = max(a0,0) @0x1a43c8
      widgetSet: ROP6_QTE_WIDGET_SET.rush, widgetFrame: ROP6_QTE_WIDGET_SET.widgetFrame, // LoadImgSet(28) @0x1a468e-@0x1a4690, getter idx 0
      fillPerTap: null, fillPerTapWhy: 'rate +0x94 = float(+0x7c)/float(+0x10) (THEATER @0x1f8bb0-@0x1f8bc6); +0x7c = trunc(scale·[REC+6=height]/100 + 0.5) (vcvt RZ @0x1f8b4c), +0x10 = max(a1,1); scale = roP6QteScaleFromSurface(geom.surfaceW, geom.surfaceH) (100 at 1280x768) and height = geom.widgetH (staged set-28 img0 = 288) — the model computes roP6QteFillRate when all are present, else a host fillPerTap wins, else inert',
      // [p6-QX] THEATER: the op135 first operand IS a frame time limit (QTEElementTimer): handler @0x19bd42-@0x19bd56
      // passes (s16@8, s16@10, s16@12, s16@14, u32@16) to Play_Rush @0x1ffc70 -> Rush C1 @0x1f8a6c -> Timer C1
      // @0x1f88ac(kind 1, A, B, sfx) -> Base C1 @0x1f8820: +8 = max(A,0) (`bic` @0x1f882c). Timer::__UpdateProc_Current
      // @0x1f7d9c arms +0x4c := 1 when budget <= counter (@0x1f7dae-@0x1f7db8, @0x1f7e4e) and the next frame's
      // Timer::__ResultCheck @0x1f7e68 returns 2 (no timer sprite, +0x50 == 0 @0x1f7e78 -> @0x1f7e96) -> FAIL -> LOSE.
      windowTotal: Math.max(s16(args, 0), 0), windowTotalWhy: 'THEATER Timer lose leg: +8 = max(a0,0) (Base C1 bic @0x1f882c); the CURRENT frame whose counter reaches the budget arms +0x4c (@0x1f7e4e), the next frame FAILS (@0x1f7e96)',
    };
    case 136: return {
      kind: 'release',
      win: s16(args, 4), lose: s16(args, 6), sfx: u32(args, 8), // ldrsh @0x14aed0-@0x14aedc; negative ids skip the branch (@0x1a9bca)
      rateDiv: Math.max(s16(args, 2), 1), budget: Math.max(s16(args, 0), 0), // +0x10 = max(a1,1); +8 = max(a0,0)
      widgetSet: ROP6_QTE_WIDGET_SET.release, widgetFrame: ROP6_QTE_WIDGET_SET.widgetFrame, // LoadImgSet(27) @0x1a450e-@0x1a4510, getter idx 0
      drainScale: 0.1, // literal 0.1f @0x1a3ca8, vmls @0x1a3bca
      fillPerTap: null, fillPerTapWhy: 'same rate store @0x1a45cc-@0x1a45e2 (float(+0x7c)/float(+0x10), +0x10 = max(a1,1)); Release C1 @0x1a4484 passes (0,a0,a1,a4) to Timer::C1 @0x1a4448; the model computes roP6QteFillRate(geom.widgetH, rateDiv, scale) when geom carries widgetH+surfaceW+surfaceH (staged set-27 img0 = 288), else a host fillPerTap/fillPerSec wins, else inert',
      // [p6-QX] THEATER: the same Timer lose leg (handler @0x19bd0a-@0x19bd1e -> Play_Release @0x1ffce8 -> Release C1
      // @0x1f88e8 -> Timer C1(kind 0, A, B, sfx)), BUT a frame whose pressed finger is inside the circle runs
      // `counter -= 1` (@0x1f80b8-@0x1f80c8) before Base::__Update adds 1 (@0x1f821e-@0x1f8222): the clock STANDS
      // while the player holds inside and only counts the frames without that hold.
      windowTotal: Math.max(s16(args, 0), 0), windowTotalWhy: 'THEATER Timer lose leg: +8 = max(a0,0); counts only the CURRENT frames with no in-circle hold (@0x1f80c8), arms at budget <= counter (@0x1f7e4e), FAILS the next frame (@0x1f7e96)',
    };
    case 137: return {
      kind: 'timing',
      win: i32(u32(args, 8)), lose: i32(u32(args, 12)), extra: u32(args, 16),
      stepSrc: s16(args, 0), startSrc: s16(args, 2), spanSrc: i32(u32(args, 4)), // __Init(a1,a2,a3): ldrsh @0x149802/@0x149806, GetScriptValue<int> @0x148970
      step: null, bound: null, start: null, span: null,
      why: 'timing __Init @0x1a7b78 stores an INTEGER (vcvt.s32.f32 @0x1a7c2a then vstr @0x1a7c38, bit-preserving — NOT a width mix) = trunc((op·[singleton+0x9c])/100.0 + 0.5) ([p6-QX]: `vcvt.s32.f32` is round TOWARD ZERO, THEATER __Init @0x1fc062-@0x1fc11a), divisor @0x1a7d64 / bias @0x1a7d68; the scale [singleton+0x9c] @0x1a7b94 is SETTLED (P6-BA) = roP6QteScaleFromSurface(geom.surfaceW, geom.surfaceH), 100 at the 1280x768 design surface — the model resolves {bound,step,start,span} = roP6QteTimingScalars(stepSrc,startSrc,spanSrc,scale) when geom.surfaceW/surfaceH are present (an explicit tuple still wins), else the stage stays alive',
    };
    case 138: {
      // [p6-QX] THEATER handler @0x199a42-@0x199ac4: GetScriptValue<int>(cmd,0) = the key's bank offset (r7),
      // <int>(cmd,4) = u32@12 (r8 -> Play_Slide r1), <short>(cmd,8)/(cmd,0xa) = s16@16/s16@18 (`ldrsh` @0x199ab6/
      // @0x199abc -> r2/r3 = WIN/LOSE), <int>(cmd,0xc) = u32@20 (sb -> sp0 = extra). Play_Slide @0x1ffb14 ->
      // QTEElementSlide C1 @0x200be8(key, a1, extra) -> Base C1(kind 5, budget a1, 1, extra): +8 = max(a1,0) is the
      // slide's TIME LIMIT in frames (the timer sprite runs its 25 cuts in +8 frames, EvtHdr @0x2002ce-@0x2002ea).
      const spec = {
        kind: 'slide',
        win: s16(args, 8), lose: s16(args, 10), extra: u32(args, 12),
        keyOperand: u32(args, 0), // bank offset: key = GetText(u32@8) — resolved stream[bank+keyOperand]
        budget: Math.max(i32(u32(args, 4)), 0), // [p6-QX] +8 = max(a1,0) (Base C1 `bic` @0x1f882c) = frames of the timer
        rateDiv: Math.max(u32(args, 4), 1), // round-9 (ORIGINAL) name for the same word, kept for callers that pinned it
        nodes: null, nodesWhy: 'pass opts.keyText = resolveRoP6Text(stream, bank, u32@8).text — the node digit string (THEATER __Init @0x200a38: strlen <= 1 builds no node @0x200a54-@0x200a58; per char `subs #0x31; uxtb; cmp #8; bhi skip` @0x200a82-@0x200a8a)',
      };
      if (typeof opts.keyText === 'string') {
        // __Init skips any char outside '1'..'9' (@0x200a8a bhi); the surviving digits index the 3x3 checkpoint
        // grid s_ptCheckPointPosList (`add r1, r3, r1, lsl #3` @0x200aaa: digit d -> point d-1).
        spec.nodes = [...opts.keyText].filter((ch) => ch >= '1' && ch <= '9')
          .map((ch) => ch.charCodeAt(0) - 0x30); // '1' -> 1 .. '9' -> 9
        if (opts.keyText.length <= 1) spec.nodes = []; // strlen <= 1: no node at all (@0x200a54-@0x200a58)
      }
      return spec;
    }
    case 139: return {
      kind: 'tabRush',
      nodes: u32(args, 0), // vector::reserve(count) ONLY (C1 @0x1f8db8-0x1f8dfa) — the chain is the op140 rows actually added
      win: s16(args, 4), lose: s16(args, 6), // ldrsh @0x19bcdc/@0x19bce0 -> Play_TabRush a2/a3 -> [QTE+4]/[QTE+8] @0x1ffbbe/@0x1ffbc0
    };
    case 140: return {
      kind: 'tabRushNode',
      // THEATER handler @0x19bc96: ldrsh [sp+0x6a]=s16@10 (x%), [sp+0x6c]=s16@12 (y%),
      // [sp+0x68]=s16@8 (budget), [sp+0x6e]=s16@14 (delay), [sp+0x88]=u32@16 (sfx)
      // -> Set_TabRushNode(a1..a5) @0x19bcb8 -> __SetNode @0x1f8f30 node{+0 x,+4 y,+8 budget,+0xc delay,+0x10 sfx}
      budget: s16(args, 0), x: s16(args, 2), y: s16(args, 4), delay: s16(args, 6), sfx: u32(args, 8),
      a0: u16(args, 0), a1: u16(args, 2), a2: u16(args, 4), a3: u16(args, 6), // raw halves (round-9 names, kept for the record)
    };
    case 141: return {
      kind: 'tab',
      // THEATER handler call @0x199b46: Play_Tab(x% = s16@12, y% = s16@14, budget = u32@8,
      // win = s16@16, lose = s16@18, sfx = u32@20) — all signed halves (ldrsh @0x199b30-0x199b42)
      budget: i32(u32(args, 0)), x: s16(args, 4), y: s16(args, 6),
      win: s16(args, 8), lose: s16(args, 10), sfx: u32(args, 12),
      extra: u32(args, 12), // round-9 name for the sfx word
    };
    default: return null;
  }
}

// ---------------------------------------------------------------------------
// P6-QT: the tab family (op141 Tab, op139+op140 TabRush chain) — THEATER rules
// ---------------------------------------------------------------------------

/** `QTEElementBase +0x18` state numbering on the THEATER build (member-pointer
 *  table @0x85bfb8 through `__ChangeState`'s `tbb @0x1f7606`: state 0 ->
 *  `__UpdateProc_Current`, 1 -> `_Appear`, 2 -> `_Success`, 3 -> `_Fail`).
 *  NOTE: this model's own `state.phase` keeps the round-9 numbering
 *  (0 appear, 1 current, 2 success, 3 fail) for every kind — the device's
 *  numbering lives on `state.children[i].state`. */
export const ROP6_QTE_ELEMENT_STATE = Object.freeze({ current: 0, appear: 1, success: 2, fail: 3 });
const TAB_STATE_NAME = Object.freeze(['current', 'appear', 'success', 'fail']);
const TAB_PHASE = Object.freeze({ appear: 0, current: 1, success: 2, fail: 3 }); // the model's own `state.phase` numbers

/** Everything the tab family reads from the guest, by address (THEATER):
 *  - sprite set 29 (`QTEElementTab::__GetBaseSpriteInfo @0x1f77bc`, `movs
 *    r0,#0x1d`), motions by state (`tbb @0x1f77c4`: state 0 -> 1, 1 -> 0,
 *    2 -> 2, 3 -> 3); a state lasts the CUT COUNT of its motion
 *    (`SetBaseSprite_byState @0x1f7ac4` stores `GetCutCount @0x24dde0` in
 *    +0x2c @0x1f7b1e-0x1f7b22): set 29 data[0..3] = 11 / 24 / 25 / 21 cuts
 *    (pinned from `sprite.png/1_29.bin` in tests/rop6-qte-judges.test.js);
 *  - the hit radius 75 (`movs r2,#0x4b` @0x1f8148);
 *  - the view box the % positions scale by: words 2/3 of
 *    `cflGraphics::flGetViewBox @0x274b20` = 1280x768 on the design surface. */
export const ROP6_QTE_TAB = Object.freeze({
  set: 29,
  motion: Object.freeze({ current: 1, appear: 0, success: 2, fail: 3 }),
  cuts: Object.freeze({ appear: 11, current: 24, success: 25, fail: 21 }),
  radius: 0x4b,
  view: Object.freeze({ w: 1280, h: 768 }),
});

/** A tab/chain-node centre from its % operands — `(trunc(x*W/100), trunc(y*H/100))`
 *  exactly as `QTEElementTab::C1 @0x1f8bec` computes it (`mul` @0x1f8c32/@0x1f8c38
 *  then the signed /100 magic 0x51eb851f @0x1f8c3c-0x1f8c4e; stores +0x34/+0x38
 *  @0x1f8c4c/@0x1f8c52). A missing operand falls back to the view-box centre
 *  (`QTEElementBase::C1 @0x1f888e-0x1f8896`: words 2/3 >> 1). */
export function roP6QteTabCentre(xPct, yPct, view = ROP6_QTE_TAB.view) {
  const w = Number.isFinite(view && view.w) ? view.w : ROP6_QTE_TAB.view.w;
  const h = Number.isFinite(view && view.h) ? view.h : ROP6_QTE_TAB.view.h;
  const hx = Number.isFinite(xPct) ? Math.trunc((Math.trunc(xPct) * w) / 100) : (w >> 1);
  const hy = Number.isFinite(yPct) ? Math.trunc((Math.trunc(yPct) * h) / 100) : (h >> 1);
  return { x: hx, y: hy };
}

/** One QTEElementTab frame machine (`QTEElementBase::__Update @0x1f81f4` ->
 *  the state's UpdateProc, then the same frame's Draw advance). `press` is
 *  null or the touch-DOWN point of THIS frame. `notify(result, el)` is
 *  `__NoticeResult_ToOwner @0x1f7b3c` (result 1 win / 2 lose). */
function createTabElement({
  x, y, budget, sfx, notify, cuts = ROP6_QTE_TAB.cuts, radius = ROP6_QTE_TAB.radius, patchPolicy = null, fireSfx = null,
}) {
  const cutsOf = (s) => [cuts.current, cuts.appear, cuts.success, cuts.fail][s];
  const el = {
    x, y, radius,
    budget: Math.max(Number.isFinite(budget) ? Math.trunc(budget) : 0, 0), // Base::C1 `bic r2,r2,r2,asr#31` @0x1f882c -> +8
    sfx: Number.isFinite(sfx) ? sfx : -1, // +0x14 @0x1f8844 (PlayTouchSEE @0x1f7fb4 plays it when >= 0)
    state: ROP6_QTE_ELEMENT_STATE.appear, // Play_Tab @0x1ffc3a / the chain spawn @0x1f8d10: __ChangeState(1)
    elapsed: 0, // +0x28 (advanced by the frame's Draw @0x1f7c16-0x1f7c20)
    duration: cuts.appear, // +0x2c = GetCutCount(motion) @0x1f7b22
    advance: 0, // +0x24 (set by the UpdateProcs, consumed by Draw)
    counter: 0, // +0xc (Base::__Update @0x1f8212-0x1f8224: state 0 only, budget > 0)
    acc: 0, step: 0, // +0x54 / +0x50: the ring animation accumulator (cosmetic)
    age: 0, // frames since the element's first __Update
    hit: null, // {x,y} of the press that won
    done: false,
    tag: 0,
  };
  const addAdvance = (n) => {
    el.advance = accumulateQteAdvance(el.advance, n, patchPolicy, 'qte.tabAccumulateAdvance');
  };
  const enter = (s) => { // Base::__ChangeState @0x1f75f4 + Tab::__ChangeState @0x1f7f20
    if (el.state === s) return; // `cmp r1,r2; beq` @0x1f75fe-0x1f7600
    el.state = s;
    el.elapsed = 0; el.advance = 0; // SetBaseSprite_byState zeroes +0x24/+0x28 @0x1f7ad8-0x1f7ade
    el.duration = cutsOf(s);
    if (s === ROP6_QTE_ELEMENT_STATE.current && el.budget > 0) {
      el.step = f32(f32(el.duration) / f32(el.budget)); // @0x1f7f3e-0x1f7f58
    }
  };
  const resultCheck = (press) => {
    // Base::__ResultCheck @0x1f76b4: budget <= 0 -> 0; budget <= counter -> 2
    if (el.budget > 0 && el.budget <= el.counter) return 2;
    if (!press) return 0; // BeenTouchDown @0x27b844 (status bit 0x40): no touch-down this frame
    const dx = press.x - el.x; const dy = press.y - el.y;
    if (dx * dx + dy * dy > el.radius * el.radius) return 0; // __CollisionCheck @0x1f76cc: dist^2 <= r^2
    el.hit = { x: press.x, y: press.y };
    if (typeof fireSfx === 'function') fireSfx('play', el.sfx);
    return 1; // + __PlayTouchSEE(1) @0x1f8152-0x1f815c
  };
  const proc = (press) => {
    switch (el.state) {
      case ROP6_QTE_ELEMENT_STATE.appear: // __UpdateProc_Appear @0x1f7cd0
        if (el.elapsed < el.duration) addAdvance(1); else enter(ROP6_QTE_ELEMENT_STATE.current); // @0x1f7ce6-0x1f7cea ChangeState(0)
        break;
      case ROP6_QTE_ELEMENT_STATE.current: { // Tab::__UpdateProc_Current @0x1f7ecc -> Base @0x1f7c9c
        const r = resultCheck(press);
        if (r === 1) enter(ROP6_QTE_ELEMENT_STATE.success); // @0x1f7cb4-0x1f7cbc
        else if (r === 2) enter(ROP6_QTE_ELEMENT_STATE.fail); // @0x1f7cc2-0x1f7cca
        else if (el.budget > 0) { // the ring accumulator @0x1f7ee0-0x1f7f0e (vcvt.s32.f32 = round toward zero)
          el.acc = f32(el.acc + el.step);
          if (el.acc >= 1) { const n = Math.trunc(el.acc); addAdvance(n); el.acc = f32(el.acc - f32(n)); }
        }
        break;
      }
      case ROP6_QTE_ELEMENT_STATE.success: // __UpdateProc_Success @0x1f7cf4
        if (el.elapsed < el.duration) addAdvance(1); else { el.advance = 0; el.done = true; notify(1, el); } // vptr+0x3c(1) @0x1f7d10-0x1f7d12
        break;
      default: // fail: __UpdateProc_Fail @0x1f7d18
        if (el.elapsed < el.duration) addAdvance(1); else { el.advance = 0; el.done = true; notify(2, el); }
        break;
    }
  };
  el.draw = () => {
    if (el.advance) { el.elapsed += el.advance; el.advance = 0; } // Base::__Draw @0x1f7c16-0x1f7c20
  };
  el.update = (press, doDraw = true) => {
    el.age += 1;
    proc(press);
    if (el.state === ROP6_QTE_ELEMENT_STATE.current && el.budget > 0) el.counter += 1; // Base::__Update post @0x1f8212-0x1f8224
    if (doDraw) el.draw();
  };
  el.snapshot = () => ({
    tag: el.tag, x: el.x, y: el.y, radius: el.radius,
    state: el.state, name: TAB_STATE_NAME[el.state],
    elapsed: el.elapsed, duration: el.duration, counter: el.counter, budget: el.budget,
    left: el.budget > 0 ? Math.max(el.budget - el.counter, 0) : null, // frames of the CURRENT window still to run
    age: el.age, sfx: el.sfx,
  });
  return el;
}

/** The tab-family stage model: a standalone Tab (op141) or the TabRush chain
 *  (op139 + op140 rows). Same public shape as the other kinds
 *  (`tick/plan/verdict/state/addNode/kind`); `tick(touch)` treats a
 *  `{press:true,x,y}` call as the touch-DOWN EVENT that arrives BETWEEN frames
 *  (the device's per-frame `BeenTouchDown @0x27b844` flag): it is queued and
 *  judged by the NEXT frame tick — never an extra tick — so the tick counts
 *  stay the guest's. Coordinates are DESIGN units (1280x768). */
function createTabFamilyState(kind) {
  return {
    kind,
    phase: 0, // this model's own numbering (see ROP6_QTE_ELEMENT_STATE)
    verdict: 0, // MiniGame_QTE +0xc
    frames: 0, elapsed: 0,
    bar: 0, barF: 0, holding: false, pos: 0, dir: 1, inWindow: false, // other kinds' fields (inert here)
    scale: null, rate: null, window: null, drag: 0, dragging: false,
    taps: 0, // press events judged
    outside: 0, // judged presses that hit no ring (they cost nothing on the device)
    queued: 0, // press events received
    nodes: [], // the chain's stTabNodeData rows (op140)
    nodesDone: 0, // children finished (either result)
    spawned: 0, hits: 0, misses: 0, // chain: children spawned / succeeded / failed
    chainCounter: 0, // TabRush +0x64
    children: [], // live QTEElementTab snapshots (plan order)
  };
}

function finishTabFamily(ctx, result) { // `__NoticeResult` @0x1ffd60 then Update's verdict read @0x1ffa3c
  const { state } = ctx;
  if (state.verdict) return;
  state.verdict = result === 1 ? ROP6_QTE_VERDICT.win : ROP6_QTE_VERDICT.lose;
  state.phase = result === 1 ? TAB_PHASE.success : TAB_PHASE.fail;
}

function notifyTabChild(ctx, result, child) { // QTEElementTabRush::__NoticeResult_ChildNode @0x1f791c
  const i = ctx.live.indexOf(child);
  if (i < 0) return; // not in the list: the loop at @0x1f7928-0x1f7938 falls out
  ctx.live.splice(i, 1);
  ctx.state.nodesDone += 1;
  if (result === 1) { ctx.success += 1; ctx.state.hits = ctx.success; } else ctx.state.misses += 1; // @0x1f7950-0x1f7958
}

function spawnTabChild(ctx, node) { // @0x1f8cec-0x1f8d2e (the caller owns the chain index)
  const c = roP6QteTabCentre(node.x, node.y, ctx.view);
  const child = createTabElement({
    x: c.x, y: c.y, budget: node.budget, sfx: node.sfx, cuts: ctx.cuts, radius: ctx.radius,
    patchPolicy: ctx.patchPolicy, fireSfx: ctx.fireSfx, notify: (r, el) => notifyTabChild(ctx, r, el),
  });
  ctx.state.spawned += 1;
  child.tag = ctx.state.spawned;
  ctx.live.push(child);
  ctx.state.chainCounter = 0; // str r8(=0),[r4,#0x64] @0x1f8d28
}

function stepTabChainNodes(state, live, nextIdx, spawnFn) {
  const n = state.nodes.length;
  let idx = nextIdx;
  let counter = state.chainCounter;
  for (;;) {
    const node = state.nodes[idx];
    if (node.delay <= counter || live.length === 0) { // `cmp r3,r2; ble` @0x1f8cb2-0x1f8cb4 / empty list `beq` @0x1f8cbc
      spawnFn(node);
      idx += 1;
      if (idx >= n) break; // `bge` @0x1f8d32
      counter = 0; // `movs r2,#0` @0x1f8d36 — the next node is tested at counter 0 THIS frame
      continue;
    }
    state.chainCounter = counter + 1; // @0x1f8cbe-0x1f8cc0
    break;
  }
  return idx;
}

function stepTabChainFrame(ctx, press, doDraw) { // QTEElementTabRush::__Update @0x1f8c6c
  const n = ctx.state.nodes.length;
  // __ResultCheck @0x1f7808: nodes left -> 0; live children -> 0; else success >= N ? 1 : 2
  if (ctx.nextIdx >= n && ctx.live.length === 0) { finishTabFamily(ctx, ctx.success >= n ? 1 : 2); return; }
  if (ctx.nextIdx < n) { // @0x1f8c96-0x1f8d38
    ctx.nextIdx = stepTabChainNodes(ctx.state, ctx.live, ctx.nextIdx, (node) => spawnTabChild(ctx, node));
  }
  for (const child of ctx.live.slice()) child.update(press, doDraw); // @0x1f8cc2-0x1f8cd8 (vptr+8 per child, list order)
}

function refreshTabChildren(ctx) {
  const els = ctx.kind === 'tab' ? (ctx.solo ? [ctx.solo] : []) : ctx.live;
  ctx.state.children = els.map((e) => e.snapshot());
  if (ctx.kind === 'tab' && ctx.solo) ctx.state.phase = TAB_PHASE[TAB_STATE_NAME[ctx.solo.state]];
  else if (ctx.kind === 'tabRush' && !ctx.state.verdict) ctx.state.phase = TAB_PHASE.current; // the chain element itself never leaves state -1
}

function isTabHitAnywhere(ctx, press) {
  const els = ctx.kind === 'tab' ? (ctx.solo ? [ctx.solo] : []) : ctx.live;
  return els.some((e) => {
    const dx = press.x - e.x; const dy = press.y - e.y;
    return dx * dx + dy * dy <= e.radius * e.radius;
  });
}

function planTabFamilyModelOps(state, cuts) {
  if (state.frames === 0 && state.verdict === 0) return [];
  const ops = [{ op: 'qteDim', rgb: [0, 0, 0], alpha: 0x50 }];
  for (const c of state.children) {
    const motion = ROP6_QTE_TAB.motion[c.name];
    const count = [cuts.current, cuts.appear, cuts.success, cuts.fail][c.state];
    ops.push({
      op: 'sprite', set: ROP6_QTE_TAB.set, motion, cut: Math.max(0, Math.min(c.elapsed, count - 1)),
      x: c.x, y: c.y, radius: c.radius, state: c.name, tag: c.tag, left: c.left, budget: c.budget,
    });
  }
  return ops;
}

function tickTabFamilyModel(ctx, touch = null, tickOpts = null) {
  const { state } = ctx;
  if (touch && touch.press) { // BeenTouchDown's status bit (+0x10 & 0x40) — one per frame, the latest down wins
    ctx.pending = { x: Number(touch.x), y: Number(touch.y) };
    state.queued += 1;
    return planTabFamilyModelOps(state, ctx.cuts);
  }
  // [p6-QX] a MOVE or UP edge is a parser bit too (TMove @0x27b5e0 / TUp @0x27b5b4), never a frame.
  // In strict-original, TMove clobbers the +0x24 down point; under ROP6-B18, TDown stays separate.
  if (touch && touch.move) {
    if (ctx.pending && Number.isFinite(Number(touch.x)) && Number.isFinite(Number(touch.y))
      && !applyRoP6Patch(ctx.patchPolicy, 'ROP6-B18', 'qte.tabPreserveDownPoint', {
        downPt: ctx.pending, movePt: { x: Number(touch.x), y: Number(touch.y) },
      })) {
      ctx.pending = { x: Number(touch.x), y: Number(touch.y) };
    }
    return planTabFamilyModelOps(state, ctx.cuts);
  }
  if (touch && touch.lift) return planTabFamilyModelOps(state, ctx.cuts);
  state.frames += 1;
  const press = ctx.pending && Number.isFinite(ctx.pending.x) && Number.isFinite(ctx.pending.y) ? ctx.pending : null;
  ctx.pending = null;
  if (state.verdict) { refreshTabChildren(ctx); return planTabFamilyModelOps(state, ctx.cuts); }
  if (qteGeomPaused(ctx.geom)) { refreshTabChildren(ctx); return planTabFamilyModelOps(state, ctx.cuts); } // Singleton<Tutorial> alive: @0x1f81f4-0x1f8202 / @0x1f8c6c-0x1f8c80
  if (press) {
    state.taps += 1;
    if (!isTabHitAnywhere(ctx, press)) state.outside += 1; // judged against the rings alive at the START of the frame
  }
  const doDraw = tickOpts?.draw !== false;
  if (ctx.kind === 'tab') ctx.solo.update(press, doDraw);
  else stepTabChainFrame(ctx, press, doDraw);
  refreshTabChildren(ctx);
  return planTabFamilyModelOps(state, ctx.cuts);
}

function drawTabFamilyModel(ctx) {
  if (ctx.kind === 'tab' && ctx.solo) ctx.solo.draw();
  else for (const child of ctx.live) child.draw();
  refreshTabChildren(ctx);
  return planTabFamilyModelOps(ctx.state, ctx.cuts);
}

function createTabFamilyModel(spec, geom) {
  const kind = spec.kind;
  const ctx = {
    spec, geom, kind,
    fireSfx: makeQteFireSfx(geom),
    patchPolicy: resolveQtePolicy(geom),
    view: {
      w: Number.isFinite(geom.viewW) ? geom.viewW : ROP6_QTE_TAB.view.w,
      h: Number.isFinite(geom.viewH) ? geom.viewH : ROP6_QTE_TAB.view.h,
    },
    cuts: geom.cuts || ROP6_QTE_TAB.cuts,
    radius: Number.isFinite(geom.tabRadius) ? geom.tabRadius : ROP6_QTE_TAB.radius,
    state: createTabFamilyState(kind),
    pending: null, // the touch-down event waiting for the next frame
    live: [], // the chain's live child list (+0x58): QTEElementTab elements in spawn order
    nextIdx: 0, // TabRush +0x60
    success: 0, // TabRush +0x68
    solo: null,
  };
  if (kind === 'tab') {
    const c = roP6QteTabCentre(spec.x, spec.y, ctx.view);
    ctx.solo = createTabElement({
      x: c.x, y: c.y, budget: spec.budget, sfx: spec.sfx ?? spec.extra, cuts: ctx.cuts, radius: ctx.radius,
      patchPolicy: ctx.patchPolicy, fireSfx: ctx.fireSfx, notify: (r) => finishTabFamily(ctx, r),
    });
    ctx.solo.tag = 1;
  }
  const { state } = ctx;
  return {
    state,
    kind: () => kind,
    verdict: () => state.verdict,
    /** Set_TabRushNode @0x1ff97c -> __SetNode @0x1f8f30: append one stTabNodeData
     *  (only while a TabRush is live: the guard `+4 == 3` @0x1ff994-0x1ff998). */
    addNode(node) {
      if (kind !== 'tabRush' || state.verdict) return false;
      state.nodes.push({
        budget: Number.isFinite(node.budget) ? node.budget : (node.a0 ?? 0),
        x: Number.isFinite(node.x) ? node.x : (node.a1 ?? 0),
        y: Number.isFinite(node.y) ? node.y : (node.a2 ?? 0),
        delay: Number.isFinite(node.delay) ? node.delay : (node.a3 ?? 0),
        sfx: node.sfx ?? -1,
      });
      return true;
    },
    /**
     * `touch` = null | {x,y} (held point / move — no effect) | {lift:true} |
     * {press:true,x,y} (the touch-DOWN event; QUEUED for the next frame tick).
     * A frame tick = `MiniGame_QTE::Update @0x1ffa1c` (the element `__Update`,
     * then the verdict read). Nothing ever wins by itself: a timeout is a LOSE.
     */
    tick(touch = null, tickOpts = null) {
      return tickTabFamilyModel(ctx, touch, tickOpts);
    },
    draw() {
      return drawTabFamilyModel(ctx);
    },
    /** Frame ops for the renderer: the 80% dim (@0x1ff9de-0x1ffa00) and one set-29
     *  sprite per live ring (`Base::__Draw @0x1f7b58`: motion by state, cut
     *  = elapsed clamped to the motion's cuts). The hit circle is `radius`. */
    plan() {
      return planTabFamilyModelOps(state, ctx.cuts);
    },
  };
}


// ---------------------------------------------------------------------------
// [p6-QX] the touch parser bits, rush/release (the Timer family) and the slide
// checkpoint chain — THEATER rules, record .analysis/rop6/audit/QX1-qte-fidelity.md
// ---------------------------------------------------------------------------

/** [p6-QX] One frame's view of `cflInputSingleTouchParser` (THEATER). Events arrive BETWEEN frames and set
 *  status bits at +0x10: TDown `orr #0x42` (@0x27b590: 0x40 down edge + 2 pressed), TMove `orr #0x82`
 *  (@0x27b5e0), TUp `bic #2; orr #0x400` (@0x27b5b4). The event point goes to +0x20 for every type and, for a
 *  down or a move, also to +0x24 (`ite ls` @0x27b7aa-@0x27b7b4). The frame reads BeenTouchDown @0x27b844 (0x40,
 *  point +0x24), BeenTouchMove @0x27b884 (0x80, point +0x24) and IsTouchPressed @0x27b824 (2, point +0x20), and
 *  `cflInputSingleTouchParser::Unlock` @0x27b7e0 (`and #0xf`) drops every edge bit at the frame's end — an
 *  edge is seen by exactly one frame (the next one), and a down + lift inside one frame is a down edge with no
 *  pressed bit. The PRESSED point itself is the host's per-tick `tick({x,y})` (the loop's held finger). */
function createParserEdges(patchPolicy = null) {
  let down = false;
  let move = false;
  let up = false;
  let pt = null;
  let downPt = null;
  let movePt = null;
  let downs = 0;
  const pointOf = (t) => (Number.isFinite(Number(t.x)) && Number.isFinite(Number(t.y)) ? { x: Number(t.x), y: Number(t.y) } : null);
  return {
    /** Queue an edge. True when `touch` WAS an edge: no frame tick may run for it. */
    push(touch) {
      if (!touch) return false;
      if (touch.press) {
        const next = pointOf(touch);
        down = true;
        if (next) { downPt = next; pt = next; } else if (!downPt) downPt = pt;
        downs += 1;
        return true;
      }
      if (touch.move) {
        const next = pointOf(touch);
        move = true;
        if (next) {
          movePt = next;
          const keepDown = down && downPt !== null
            && applyRoP6Patch(patchPolicy, 'ROP6-B18', 'qte.parserEdgesPreserveDownPoint', { downPt, movePt: next });
          if (!keepDown) {
            pt = next;
            if (down) downPt = next;
          }
        } else if (!movePt) movePt = pt;
        return true;
      }
      if (touch.lift) { up = true; return true; }
      return false;
    },
    /** The frame's edges (then `Unlock`). */
    take() {
      const e = {
        down, move, up,
        pt: (down || move) ? pt : null,
        downPt: down ? (downPt ?? pt) : null,
        movePt: move ? (movePt ?? pt) : null,
      };
      down = false; move = false; up = false;
      downPt = null; movePt = null;
      return e;
    },
    downs: () => downs,
  };
}

const ELEMENT_STATE_NAME = Object.freeze(['current', 'appear', 'success', 'fail']);
const MODEL_PHASE_OF = Object.freeze([1, 0, 2, 3]); // device state (0 current, 1 appear, 2 success, 3 fail) -> state.phase

/** [p6-QX] Rush (op135) / Release (op136) art and phase lengths (THEATER). `__GetBaseSpriteInfo` rush @0x1f7764
 *  (set 0x1c; motion by state, `tbb` @0x1f776c: CURRENT 5, APPEAR 4, SUCCESS 6, FAIL 7) and release @0x1f7728
 *  (set 0x1b: 1, 0, 2, 3); a phase lasts the CUT COUNT of its motion (`SetBaseSprite_byState` @0x1f7ac4 stores
 *  GetCutCount in +0x2c @0x1f7b1e-@0x1f7b22; `Base::__Draw` adds +0x24 to +0x28 straight, @0x1f7c16-@0x1f7c20, so
 *  the per-cut durations play no part): APPEAR 18, CURRENT 1, SUCCESS 17, FAIL 27 cuts in BOTH sets (pinned from
 *  `sprite.png/1_27.bin` and `1_28.bin` in tests/rop6-qte-judges.test.js). */
export const ROP6_QTE_FILL = Object.freeze({
  rush: Object.freeze({ set: 28, motion: Object.freeze({ current: 5, appear: 4, success: 6, fail: 7 }) }),
  release: Object.freeze({ set: 27, motion: Object.freeze({ current: 1, appear: 0, success: 2, fail: 3 }) }),
  cuts: Object.freeze({ appear: 18, current: 1, success: 17, fail: 27 }),
});

/** [p6-QX] The rush / release element on the THEATER blob (`QTEElementRush` 0x9c / `QTEElementRelease` 0xa0, both
 *  over `QTEElementTimer` @0x1f88ac over `QTEElementBase` @0x1f8820). One `tick(null | {x,y})` = one frame =
 *  `Base::__Update` @0x1f81f4 (the state's proc, then `counter += 1` in CURRENT when budget > 0 @0x1f8212-@0x1f8222)
 *  then the same frame's `Base::__Draw` cut advance; `{press|move|lift}` only queue parser edges.
 *  - APPEAR (`Play_*` -> ChangeState(1) @0x1ffcaa / @0x1ffd22): 18 frames, input ignored; the next frame enters
 *    CURRENT (`Base::__UpdateProc_Appear` @0x1f7cd0-@0x1f7cea), where `Timer::__ChangeState(0)` @0x1f7d3c zeroes
 *    the clock latch +0x4c (@0x1f7d5c; C1 left -1 @0x1f88c8).
 *  - CURRENT (`Rush::__UpdateProc_Current` @0x1f8160 / `Release::...` @0x1f7ffc, both through
 *    `Timer::__UpdateProc_Current` @0x1f7d9c): the RESULT CHECK RUNS FIRST (`Base::__UpdateProc_Current` @0x1f7c9c
 *    -> vtbl+0x38): `Timer::__ResultCheck` @0x1f7e68 returns 2 once +0x4c == 1 (no timer sprite: +0x50 == 0 ->
 *    @0x1f7e96), else +0x90 > 0x63 -> 1 (@0x1f7eb4 rush / @0x1f7e9c release) — the clock beats a same-frame fill.
 *    Then the clock: +0x4c := 1 when budget > 0 && budget <= counter (@0x1f7dae-@0x1f7db8 -> @0x1f7e48-@0x1f7e4e).
 *    Then the input: RUSH fills on the frame's touch-DOWN edge (`BeenTouchDown` vtbl+0x5c @0x1f8172-@0x1f8182)
 *    inside the circle (vtbl+0x40, r = +0x74>>1 @0x1f8188-@0x1f8194); RELEASE polls `IsTouchPressed` (vtbl+0x58)
 *    EVERY frame (@0x1f800e-@0x1f801e): pressed inside -> fill AND `counter -= 1` (@0x1f80b8-@0x1f80c8: the clock
 *    stands while the player holds), else the drain `acc -= rate·0.1f` (vmls @0x1f802e) whose carry lands only
 *    when acc <= -1.0f (`bls` @0x1f8042 -> @0x1f805e; -1.0f @0x1f8110). Every carry is `vcvt.s32.f32` = round
 *    TOWARD ZERO (@0x1f81b8 rush, @0x1f80e2 fill, @0x1f805e drain), clamped 0..100 (`cmp #0x64; it ge; bic`).
 *  - SUCCESS 17 / FAIL 27 frames (`__UpdateProc_Success` @0x1f7cf4 / `_Fail` @0x1f7d18), then
 *    `__NoticeResult_ToOwner(1|2)` -> the verdict byte (`MiniGame_QTE::Update` @0x1ffa1c reads it that frame).
 *  Nothing wins by itself: an idle element times out into the LOSE script after its budget of CURRENT frames.
 *  An unresolved widget (no rate: geom.widgetH/surfaceW/surfaceH missing — or a 0 rate / 0 radius, the loop's
 *  pre-landing getter shape [p6-QX2 MF1]) FREEZES the element — it never judges and never times out (named in QX1 §8:
 *  the port's async widget read, not a device state; the device loads the widget synchronously in the ctor). */
function createTimerFamilyState(spec, cuts) {
  return {
    kind: spec.kind,
    phase: 0, // the model's numbering (0 appear, 1 current, 2 success, 3 fail) — device numbering in `el`
    verdict: 0, // MiniGame_QTE +0xc
    frames: 0,
    elapsed: 0, // +0x28 (advanced by the frame's Draw)
    bar: 0, // +0x90 percent
    barF: 0, // +0x98 f32 accumulator
    holding: false, // release +0x9c
    taps: 0, // rush: touch-down edges judged inside the circle
    outside: 0, // touch-down edges (rush) judged outside the circle
    queued: 0, // touch-down edges received
    pos: 0, dir: 1, inWindow: false, // timing fields (inert here)
    scale: null, rate: null, window: null,
    nodes: [], nodesDone: 0, drag: 0, dragging: false,
    el: ROP6_QTE_ELEMENT_STATE.appear, // QTEElementBase +0x18 (device numbering)
    elName: 'appear',
    duration: cuts.appear, // +0x2c
    counter: 0, // +0xc
    budget: Math.max(Number.isFinite(spec.budget) ? Math.trunc(spec.budget) : 0, 0), // +8
    armed: -1, // Timer +0x4c
    left: null, // CURRENT frames the clock still allows before it arms (null outside CURRENT)
    held: 0, // CURRENT frames whose in-circle hold stood the clock (release)
    frozen: 0, // frames the element did not run (unresolved widget / geom.paused)
  };
}

function carryQteTimerBar(state, acc) { // vcvt.s32.f32 RZ @0x1f81b8 / @0x1f80e2 / @0x1f805e, then the 0..100 clamp
  const carry = roP6QteTrunc(acc);
  state.bar = Math.min(100, Math.max(0, state.bar + carry)); // `cmp r3,#0x64; it ge; movs #0x64; bic r3,r3,r3,asr#31`
  state.barF = f32(acc - f32(carry)); // vsub s15, s15, s13 (s13 = float(carry))
}

function enterTimerFamilyState(ctx, s) { // Base::__ChangeState @0x1f75f4 (+ Timer::__ChangeState @0x1f7d3c)
  const { state } = ctx;
  const S = ROP6_QTE_ELEMENT_STATE;
  if (state.el === s) return; // `cmp r1,r2; beq` @0x1f75fe-@0x1f7600
  const leavingCurrent = state.el === S.current && state.holding;
  state.el = s;
  state.elName = ELEMENT_STATE_NAME[s];
  state.phase = MODEL_PHASE_OF[s];
  state.elapsed = 0; ctx.advance = 0; // SetBaseSprite_byState zeroes +0x24/+0x28 @0x1f7adc-@0x1f7ade
  state.duration = [ctx.cuts.current, ctx.cuts.appear, ctx.cuts.success, ctx.cuts.fail][s];
  if (s === S.current) state.armed = 0; // Timer::__ChangeState(0): `str r1(=0),[r4,#0x4c]` @0x1f7d5c
  if (leavingCurrent) { state.holding = false; ctx.fireSfx('stop', ctx.sfxId); }
}

function addTimerAdvance(ctx, n) {
  ctx.advance = accumulateQteAdvance(ctx.advance, n, ctx.patchPolicy, 'qte.timerAccumulateAdvance');
}

function flushTimerDraw(ctx) {
  if (ctx.advance) { ctx.state.elapsed += ctx.advance; ctx.advance = 0; } // the same frame's Base::__Draw @0x1f7c16-@0x1f7c20
}

function isTimerPointInside(ctx, t) {
  if (!t || !Number.isFinite(t.x) || !Number.isFinite(t.y)) return false;
  const dx = t.x - (ctx.geom.cx ?? 0); const dy = t.y - (ctx.geom.cy ?? 0);
  const r = ctx.geom.radius ?? 0;
  return dx * dx + dy * dy <= r * r; // __CollisionCheck @0x1f76cc (inclusive: cmp; ite gt @0x1f76e6)
}

function timerScaleOf(ctx) {
  const s = roP6QteScaleFromSurface(ctx.geom.surfaceW, ctx.geom.surfaceH);
  ctx.state.scale = s;
  return s;
}

function timerRateOf(ctx) {
  const { geom, spec, kind, state } = ctx;
  const explicit = (kind === 'release') ? (geom.fillPerSec ?? geom.fillPerTap ?? null) : (geom.fillPerTap ?? null);
  if (explicit != null && Number.isFinite(explicit)) { state.rate = explicit; timerScaleOf(ctx); return explicit; }
  const r = roP6QteFillRate(geom.widgetH, spec.rateDiv, timerScaleOf(ctx));
  state.rate = r;
  return r;
}

function applyTimerExactFrameTieWin(ctx, armedNow) {
  if (!armedNow || ctx.state.bar < 100) return;
  if (applyRoP6Patch(ctx.patchPolicy, 'ROP6-B18', 'qte.timerExactFrameBar100TieWin', {
    kind: ctx.kind, bar: ctx.state.bar, counter: ctx.state.counter, budget: ctx.state.budget,
  })) {
    ctx.state.armed = 0;
  }
}

function stepQteTimerCurrent(ctx, rate, e, pressed) {
  const { state, kind, spec } = ctx;
  const S = ROP6_QTE_ELEMENT_STATE;
  const r = state.armed === 1 ? 2 : (state.bar > 0x63 ? 1 : 0); // Timer::__ResultCheck FIRST, then +0x90 > 0x63
  if (r === 1) { enterTimerFamilyState(ctx, S.success); return; } // vtbl+0x10 ChangeState(2) @0x1f7cb4-@0x1f7cbc
  if (r === 2) { enterTimerFamilyState(ctx, S.fail); return; } // ChangeState(3) @0x1f7cc2-@0x1f7cca
  const armedNow = state.armed === 0 && state.budget > 0 && state.budget <= state.counter;
  if (armedNow) state.armed = 1; // @0x1f7e4e
  if (kind === 'rush') {
    const downPt = e.downPt ?? e.pt;
    if (!e.down || !downPt) return; // BeenTouchDown: no down edge this frame
    if (!isTimerPointInside(ctx, downPt)) { state.outside += 1; return; } // the collision `beq` @0x1f8198 skips the fill
    state.taps += 1;
    const acc = f32(state.barF + rate); // vadd @0x1f81a2
    state.barF = acc; // vstr FIRST @0x1f81ae
    if (acc >= 1) carryQteTimerBar(state, acc); // `blt` @0x1f81b6 skips acc < 1.0f (@0x1f81f0)
    applyTimerExactFrameTieWin(ctx, armedNow);
    ctx.fireSfx('play', ctx.sfxId);
    return; // __PlayTouchSEE(1) @0x1f81e0-@0x1f81e8 (sound — not modelled)
  }
  if (pressed && isTimerPointInside(ctx, pressed)) { // IsTouchPressed + collision @0x1f8088-@0x1f8098
    const acc = f32(state.barF + rate); // vadd @0x1f80a2
    state.barF = acc; // vstr FIRST @0x1f80ae
    if (acc >= 1) carryQteTimerBar(state, acc); // `bge` @0x1f80b6 -> @0x1f80e2
    applyTimerExactFrameTieWin(ctx, armedNow);
    state.counter -= 1; // @0x1f80c2/@0x1f80c8: the clock stands this frame (Base::__Update adds it back)
    state.held += 1;
    const wasHolding = state.holding;
    state.holding = true; // +0x9c := 1 (+ PlayTouchSEE on the first held frame @0x1f80ce-@0x1f80dc)
    if (!wasHolding) ctx.fireSfx('play', ctx.sfxId);
    return;
  }
  const drain = f32(f32(rate) * f32(spec.drainScale ?? 0.1)); // vmls s15, s13(+0x94), s14(0.1f @0x1f810c)
  const acc = f32(state.barF - drain);
  state.barF = acc; // vstr @0x1f803a
  if (acc <= -1) carryQteTimerBar(state, acc); // `bls` @0x1f8042: only a whole negative unit carries
  const wasHolding = state.holding;
  state.holding = false; // +0x9c := 0 + __StopTouchSEE @0x1f8044-@0x1f8056
  if (wasHolding) ctx.fireSfx('stop', ctx.sfxId);
}

function refreshQteTimerLeft(ctx) {
  const { state } = ctx;
  state.left = state.el === ROP6_QTE_ELEMENT_STATE.current
    ? (state.armed === 1 ? 0 : Math.max(state.budget - state.counter, 0)) : null;
}

function planQteTimerOps(ctx) {
  const { state, geom, art, kind } = ctx;
  if (state.frames === 0 && state.verdict === 0) return [];
  const ops = [{ op: 'qteDim', rgb: [0, 0, 0], alpha: 0x50 }];
  ops.push({
    op: 'sprite', set: art.set, motion: art.motion[state.elName],
    cut: Math.max(0, Math.min(state.elapsed, state.duration - 1)),
    x: geom.cx ?? 640, y: geom.cy ?? 384, radius: geom.radius ?? null,
    state: state.elName, bar: state.bar, left: state.left, budget: state.budget, kind,
  });
  return ops;
}

function tickTimerFamilyModel(ctx, touch = null, tickOpts = null) {
  const { state, geom } = ctx;
  const S = ROP6_QTE_ELEMENT_STATE;
  if (ctx.edges.push(touch)) { state.queued = ctx.edges.downs(); return planQteTimerOps(ctx); }
  state.frames += 1;
  const e = ctx.edges.take();
  const pressed = touch && Number.isFinite(Number(touch.x)) && Number.isFinite(Number(touch.y))
    ? { x: Number(touch.x), y: Number(touch.y) } : null;
  if (state.verdict) return planQteTimerOps(ctx);
  const rate = timerRateOf(ctx);
  // [p6-QX2 MF1] A 0 rate or a 0 radius is the same unresolved widget (the loop's getters read 0 until the async
  // staged read lands; the device loads the widget synchronously inside the element ctor — LoadImgSet @0x1f44bc from
  // bl LoadImgSet @0x1f8af4/@0x1f8974 inside Rush C1 @0x1f8a6c / Release C1 @0x1f88e8, before APPEAR is even entered @0x1ffcae — so it never runs a frame with
  // rate 0 / radius 0). Freeze instead of running the new time limit into a LOSE the player never earned.
  if (rate == null || !(rate > 0) || !(Number(geom.radius) > 0) || qteGeomPaused(geom)) { state.frozen += 1; refreshQteTimerLeft(ctx); return planQteTimerOps(ctx); }
  switch (state.el) {
    case S.appear: // __UpdateProc_Appear @0x1f7cd0: the parser bits are not read
      if (state.elapsed < state.duration) addTimerAdvance(ctx, 1); else enterTimerFamilyState(ctx, S.current); // ChangeState(0) @0x1f7ce6-@0x1f7cea
      break;
    case S.current:
      stepQteTimerCurrent(ctx, rate, e, pressed);
      break;
    default: // __UpdateProc_Success @0x1f7cf4 / _Fail @0x1f7d18
      if (state.elapsed < state.duration) addTimerAdvance(ctx, 1);
      else { ctx.advance = 0; state.verdict = state.el === S.success ? ROP6_QTE_VERDICT.win : ROP6_QTE_VERDICT.lose; } // vptr+0x3c(1|2)
      break;
  }
  if (state.el === S.current && state.budget > 0) state.counter += 1; // Base::__Update post @0x1f8212-@0x1f8222
  if (tickOpts?.draw !== false) flushTimerDraw(ctx);
  refreshQteTimerLeft(ctx);
  return planQteTimerOps(ctx);
}

function drawTimerFamilyModel(ctx) {
  flushTimerDraw(ctx);
  refreshQteTimerLeft(ctx);
  return planQteTimerOps(ctx);
}

function createTimerFamilyModel(spec, geom) {
  const kind = spec.kind;
  const cuts = geom.fillCuts || ROP6_QTE_FILL.cuts;
  const patchPolicy = resolveQtePolicy(geom);
  const ctx = {
    spec, geom, kind,
    fireSfx: makeQteFireSfx(geom),
    sfxId: spec.sfx ?? spec.extra ?? -1,
    patchPolicy,
    art: ROP6_QTE_FILL[kind],
    cuts,
    edges: createParserEdges(patchPolicy),
    state: createTimerFamilyState(spec, cuts),
    advance: 0,
  };
  const { state } = ctx;
  return {
    state,
    kind: () => kind,
    verdict: () => state.verdict,
    addNode() { return false; }, // Set_TabRushNode guards on a live TabRush (+4 == 3 @0x1ff994-0x1ff998)
    /**
     * `touch` = null | {x,y} (a FRAME: the finger pressed at x,y, or none) | {press|move|lift:true,x,y} (a
     * parser edge between frames: queued for the next frame, never a frame itself).
     */
    tick(touch = null, tickOpts = null) {
      return tickTimerFamilyModel(ctx, touch, tickOpts);
    },
    draw() {
      return drawTimerFamilyModel(ctx);
    },
    /** The 80% dim + the widget (set 28 rush / 27 release; motion by the device state) at the circle. */
    plan() {
      return planQteTimerOps(ctx);
    },
  };
}


/** [p6-QX] The slide quick-time on the THEATER blob: a CHECKPOINT-NODE CHAIN (`QTEElementSlide`, 0x16c,
 *  C1 @0x200be8). Constants by address:
 *  - the grid `s_ptCheckPointPosList` @0xa06a80 (built once, `__InitCheckPointPosList` @0x200000, guard byte
 *    @0x20000a/@0x2000d2): X = {126, 640, 1154}, Y = {176, 406, 636} (source words @0x85c4f8), each
 *    `trunc(scale·v/100.0f + 0.5f)` (`vcvt.s32.f32` RZ @0x200048/@0x200082), point i = (X[i%3], Y[i/3])
 *    (`smull` by 0x55555556 @0x2000a0); key digit d is point d-1 (`add r1, r3, r1, lsl #3` @0x200aaa);
 *  - the hit: (tx-nx)² + (ty-ny)² <= (110.0f · [cflUi+0x98])², all f32 (`QTEElementSlide_Node::__CollisionCheck`
 *    @0x2007d4; 110.0f @0x20083c; `vcmpe; ite lt` @0x200828-@0x200834);
 *  - the guide speed 60.0f · [cflUi+0x98] (@0x200124-@0x20013a; 60.0f @0x200280);
 *  - set 224 (0xe0): banner +0xf0 Init(15,16,17,-1) @0x200b36-@0x200b4a; timer +0x118 Init(7,6,-1,-1)
 *    @0x20022a-@0x20023c; result +0x140 Init(18,19,20) SUCCESS @0x200588-@0x20059c / (21,22,23) FAIL
 *    @0x200558-@0x20056c; the per-cut durations below are the cut records' byte +8 (cGameSprite::NextCut @0x24dc44
 *    stays on a cut while duration >= ++counter @0x24dc98-@0x24dcb0), pinned from `sprite.png/1_224.bin`;
 *  - the timer loop motion 6 has 25 cuts: +0x80 = float(25)/float(+8) @0x2002ce-@0x2002ea, and the slide FAILS
 *    once that sprite stands on its last cut (`GetCutCount - 1 <= cut` @0x1ffe9e-@0x1ffeaa);
 *  - the result hold: 30 loop frames (`+0x54 > 0x1d` @0x2004da-@0x2004e2). */
export const ROP6_QTE_SLIDE = Object.freeze({
  set: 224,
  gridX: Object.freeze([126, 640, 1154]),
  gridY: Object.freeze([176, 406, 636]),
  radius: 110,
  guideSpeed: 60,
  timerCuts: 25,
  resultHold: 30,
  motion: Object.freeze({
    bannerAppear: 15, bannerLoop: 16, bannerEnd: 17, timerAppear: 7, timerLoop: 6,
    success: 18, successLoop: 19, successEnd: 20, fail: 21, failLoop: 22, failEnd: 23, guide: 24,
  }),
  durations: Object.freeze({
    6: Object.freeze(new Array(25).fill(0)),
    7: Object.freeze(new Array(9).fill(0)),
    15: Object.freeze(new Array(9).fill(0)),
    17: Object.freeze(new Array(10).fill(0)),
    18: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1]),
    21: Object.freeze([0, 0, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]),
  }),
});

/** [p6-QX] The nine checkpoint points at UI scale `scale` (`__InitCheckPointPosList` @0x200000; framebuffer
 *  pixels = design units at scale 100). Null unless `scale` is a finite number. */
export function roP6QteSlideGrid(scale) {
  if (typeof scale !== 'number' || !Number.isFinite(scale)) return null;
  const X = ROP6_QTE_SLIDE.gridX.map((v) => roP6QteScaled(v, scale));
  const Y = ROP6_QTE_SLIDE.gridY.map((v) => roP6QteScaled(v, scale));
  return Array.from({ length: 9 }, (_, i) => ({ x: X[i % 3], y: Y[Math.trunc(i / 3)] }));
}

/** [p6-QX] A UIHelper_StateSprite (THEATER, 0x28 bytes): `Init(set, m0..m3)` @0x1f25f4 starts in state
 *  (m0 < 0 ? 1 : 0) via `ChangeState` @0x1f24b8 (new sprite for motion[s] when s <= 3 and motion >= 0, then the
 *  callback with the OLD state); `ToNextCut(loop)` @0x1f250c advances a cut (cGameSprite::NextCut @0x24dc44:
 *  a cut lasts duration+1 calls) until the last cut, where state 0 -> 1, 1 -> restart if `loop`, 2 -> -1,
 *  3 -> 1 (`tbb` @0x1f252a). Motions without pinned durations hold their cut (cosmetic loops only). */
function createStateSprite(onChange = null) {
  const h = { state: -1, motions: [-1, -1, -1, -1], motion: -1, cut: 0, sub: 0, has: false };
  h.change = (s) => {
    if (h.state === s) return;
    const old = h.state;
    h.has = false; h.motion = -1; h.cut = 0; h.sub = 0;
    if (s >= 0 && s <= 3 && h.motions[s] >= 0) { h.has = true; h.motion = h.motions[s]; }
    h.state = s;
    if (onChange) onChange(h, old);
  };
  h.init = (motions, quiet = false) => { // Init @0x1f25f4 (the callback slot is armed by the caller afterwards)
    h.motions = motions.slice();
    const cb = onChange;
    if (quiet) onChange = null;
    h.change(motions[0] < 0 ? 1 : 0);
    onChange = cb;
  };
  h.next = (loop) => {
    if (!h.has) return;
    const durs = ROP6_QTE_SLIDE.durations[h.motion];
    if (!durs) return; // an unpinned (cosmetic) motion: no state rides on it
    if (durs.length - 1 > h.cut) { // `cmp r0, r5; bgt` @0x1f2520-@0x1f2522 -> NextCut
      h.sub += 1;
      if (durs[h.cut] >= h.sub) return; // @0x24dcae-@0x24dcb0
      h.sub = 0; h.cut += 1;
      return;
    }
    if (h.state === 0 || h.state === 3) h.change(1);
    else if (h.state === 1) { if (loop) { h.cut = 0; h.sub = 0; } } // ToFirstCut @0x24dd58
    else if (h.state === 2) h.change(-1);
  };
  return h;
}

/** [p6-QX] The slide element (THEATER). One `tick(null | {x,y})` = one frame = `Base::__Update` @0x1f81f4 (the
 *  state's proc) then `Slide::__Draw` @0x200640 (which advances the banner and result sprites);
 *  `{press|move|lift}` only queue parser edges.
 *  - APPEAR (`__UpdateProc_Appear` @0x200328), sub-state +0x4c: -1 while the banner's appear motion plays (9
 *    frames; its end calls `__ChangeSubState(0)` from `EvtHdr_ChangedSpriteState` @0x200290 with old state 0);
 *    0 = the GUIDE: a point runs along the node path at 60·zoom px a frame (@0x200336-@0x2003bc; the overshoot
 *    carries into the next segment @0x2003be-@0x200496) — the device's own demonstration of the trace; at the
 *    path's end `__ChangeSubState(1)` (@0x200368-@0x20037e) starts the timer sprite's 9-cut appear, advanced one
 *    cut a frame (@0x20049c), whose end enters CURRENT (EvtHdr old 0 -> ChangeState(0), +0x80 = 25/+8).
 *    EVERY appear frame except the guide's last one also runs the CURRENT proc (vtbl+0x28 @0x20038c-@0x200392),
 *    so nodes struck during the demonstration COUNT; the result check stays inert until the timer loops.
 *  - CURRENT (`__UpdateProc_Current` @0x200844): (1) `__ResultCheck` @0x1ffe74 — only while the timer helper is in
 *    its loop state ([+0x124] == 1): node index +0x50 >= N -> WIN (checked first), else the timer sprite on its last
 *    cut -> FAIL; (2) while +0x50 < N: the frame's MOVE edge (`BeenTouchMove` vtbl+0x64 @0x2008e2), else its DOWN
 *    edge (vtbl+0x5c @0x2008f8), is collided with nodes[+0x50] only (@0x200900-@0x20090e) and a hit advances +0x50
 *    by ONE (@0x200920-@0x200928) — one node per frame, in key order; (3) the timer: +0x84 += +0x80, one cut per
 *    whole unit (@0x200872-@0x2008b0). There is no lift judgement and no distance.
 *  - SUCCESS / FAIL (@0x200574 / @0x200544): the result sprite plays its appear motion, holds 30 loop frames
 *    (`ResultCommon` @0x2004cc), sends every sprite to its end state; the banner's end motion (10 cuts) then
 *    notifies the owner (EvtHdr old 2 @0x2002f8-@0x20030c) during the Draw, and `MiniGame_QTE::Update` reads the
 *    verdict at the next frame.
 *  Frozen (never judges, never times out) until the zoom (geom.surfaceW/surfaceH) and the node key resolve. */
function createSlideModelState(spec) {
  const budget = Math.max(Number.isFinite(spec.budget) ? Math.trunc(spec.budget) : 0, 0);
  return {
    kind: 'slide',
    phase: 0, verdict: 0, frames: 0, elapsed: 0,
    bar: 0, barF: 0, holding: false, taps: 0, outside: 0, queued: 0,
    pos: 0, dir: 1, inWindow: false, scale: null, zoom: null, rate: null, window: null,
    nodes: [], // [{digit, x, y, hit}] in key order (the chain), framebuffer units
    idle: [], // the checkpoints the key does not use (drawn, never collided)
    nodesDone: 0, // +0x50
    drag: 0, dragging: false,
    el: ROP6_QTE_ELEMENT_STATE.appear, elName: 'appear',
    sub: -1, // +0x4c
    seg: 0, // +0x58 (guide segment; = N-1 once the guide is done)
    guide: null, // {x,y} while the guide runs (+0x6c/+0x70)
    budget, // +8
    step: 0, acc: 0, // +0x80 / +0x84
    timer: { state: -1, cut: 0 }, // +0x118 helper (state 1 = the countdown loop)
    banner: { state: 0, cut: 0 }, // +0xf0
    result: { state: -1, cut: 0, hold: 0 }, // +0x140 helper / +0x54
    frozen: 0,
    radius: null, // 110·zoom (framebuffer units)
  };
}

function slideSegmentFrom(a, b) { // the direction / length idiom @0x200128-@0x2001fc and @0x2003c0-@0x200466
  const dx = f32(f32(b.x) - f32(a.x));
  const dy = f32(f32(b.y) - f32(a.y));
  const len = f32(Math.sqrt(f32(f32(dy * dy) + f32(dx * dx)))); // vmul + vmla (f32), vsqrt.f64, vcvt.f32.f64
  return { len, x: f32(dx / len), y: f32(dy / len) };
}

function enterSlideState(ctx, s) { // Base::__ChangeState @0x1f75f4 (+ Slide::__ChangeState @0x1fffe4: Tutorial::Run(6) on 0)
  if (ctx.state.el === s) return;
  ctx.state.el = s;
  ctx.state.elName = ELEMENT_STATE_NAME[s];
  ctx.state.phase = MODEL_PHASE_OF[s];
  ctx.state.elapsed = 0;
}

function changeSlideSubState(ctx, s0) { // __ChangeSubState @0x2000f8
  const { state } = ctx;
  const SL = ROP6_QTE_SLIDE;
  let s = s0;
  if (s === state.sub) return;
  if (s === 0) {
    state.seg = 0; // @0x200116
    if (ctx.pts.length >= 2) { // byte size > 7 @0x20011a-@0x20011c
      ctx.speed = f32(f32(state.zoom) * f32(SL.guideSpeed)); // @0x200132-@0x20013a
      const g = slideSegmentFrom(ctx.pts[0], ctx.pts[1]);
      ctx.rem = g.len; // +0x60 @0x2001c8
      ctx.dir = { x: g.x, y: g.y }; // +0x64/+0x68 @0x2001fc-@0x200200
      state.guide = { x: f32(ctx.pts[0].x), y: f32(ctx.pts[0].y) }; // +0x6c/+0x70 @0x200204
      state.sub = 0; // @0x200214
      return;
    }
    s = 1; // fewer than two nodes: no guide (@0x20011e-@0x200120)
    if (s === state.sub) return;
  }
  if (s === 1) {
    ctx.timerH.init([SL.motion.timerAppear, SL.motion.timerLoop, -1, -1], true); // @0x20022a-@0x20023c (callback armed after @0x200240-@0x20024c)
    state.sub = 1;
    return;
  }
  state.sub = s;
}

function createSlideSprites(ctx) {
  const SL = ROP6_QTE_SLIDE;
  const S = ROP6_QTE_ELEMENT_STATE;
  ctx.timerH = createStateSprite((h, old) => { // EvtHdr_ChangedSpriteState @0x200290, helper == this+0x118
    if (old !== 0) return; // `cmp r2,#0; bne` @0x2002ac-@0x2002ae
    changeSlideSubState(ctx, -1); // @0x2002b2-@0x2002b8
    enterSlideState(ctx, S.current); // vtbl+0x10 ChangeState(0) @0x2002bc-@0x2002c6
    ctx.state.step = ctx.budget > 0 ? f32(f32(SL.timerCuts) / f32(ctx.budget)) : 0; // @0x2002c8-@0x2002ea / @0x200310
    ctx.state.acc = 0; // @0x2002ee-@0x2002f0
  });
  ctx.resultH = createStateSprite(null); // +0x140: no callback (its slots stay 0 from the C1 @0x200c86-@0x200c8c)
  ctx.banner = createStateSprite((h, old) => { // EvtHdr, helper == this+0xf0
    if (old === 0) changeSlideSubState(ctx, 0); // `cbz r2` @0x2002f6 -> b.w __ChangeSubState(0) @0x200318-@0x200322
    else if (old === 2) ctx.noticed = ctx.state.el === S.success ? 1 : 2; // vtbl+0x3c(state == 2 ? 1 : 2) @0x2002f8-@0x20030c
  });
}

function slideNodeHit(ctx, node, p) { // QTEElementSlide_Node::__CollisionCheck @0x2007d4 (all f32)
  const dy = f32(f32(p.y) - f32(node.y));
  const dx = f32(f32(p.x) - f32(node.x));
  const d2 = f32(f32(dy * dy) + f32(dx * dx)); // vmul + vmla @0x200810/@0x200820
  const r = f32(f32(ctx.state.zoom) * f32(ROP6_QTE_SLIDE.radius)); // @0x20081c
  return !(f32(r * r) < d2); // vcmpe s14, s15; ite lt -> 0 / 1 @0x200828-@0x200834
}

function slideResultCheck(ctx) { // __ResultCheck @0x1ffe74
  const { state, timerH } = ctx;
  if (timerH.state !== 1) return 0; // [+0x124] == 1 @0x1ffe76-@0x1ffe7c
  if (state.nodesDone >= ctx.pts.length) return 1; // `cmp.w r3, r2, asr #2; bhs` @0x1ffe8e-@0x1ffe92
  if (!timerH.has) return 2; // +0x13c null @0x1ffe98
  return (ROP6_QTE_SLIDE.timerCuts - 1 <= timerH.cut) ? 2 : 0; // @0x1ffe9e-@0x1ffeaa
}

function stepSlideCurrent(ctx, e) { // __UpdateProc_Current @0x200844
  const { state, spec } = ctx;
  const S = ROP6_QTE_ELEMENT_STATE;
  const r = slideResultCheck(ctx);
  if (r === 1) { enterSlideState(ctx, S.success); return; } // @0x2008c8-@0x2008d0
  if (r === 2) { enterSlideState(ctx, S.fail); return; } // @0x2008bc-@0x2008c4
  const idx = state.nodesDone;
  const hitPt = e.move ? (e.movePt ?? e.pt) : (e.downPt ?? e.pt);
  if (idx >= 0 && idx < ctx.pts.length && (e.move || e.down) && hitPt) { // move edge first, else down (@0x2008d4-@0x2008fe)
    state.taps += 1;
    if (slideNodeHit(ctx, state.nodes[idx], hitPt)) { // nodes[+0x50] only @0x200900-@0x20090e
      state.nodes[idx].hit = true; // Node::__ChangeState(2) @0x20091a
      ctx.fireSfx('play', spec.sfx ?? spec.extra ?? -1);
      state.nodesDone = idx + 1; // @0x200920-@0x200928 (+ __PlayTouchSEE(1))
    } else state.outside += 1;
  }
  state.acc = f32(state.acc + state.step); // @0x200872-@0x200886
  while (state.acc >= 1) { // 1.0f @0x200930
    state.acc = f32(state.acc - 1);
    ctx.timerH.next(0); // ToNextCut(+0x118, 0) @0x2008a0
  }
}

function stepSlideAppearGuide(ctx, e) { // __UpdateProc_Appear @0x200328
  const { state } = ctx;
  if (state.sub === 0) {
    ctx.rem = f32(ctx.rem - ctx.speed); // @0x20033e
    if (ctx.rem > 0) { // `bhi` @0x20034e
      state.guide = { x: f32(state.guide.x + f32(ctx.speed * ctx.dir.x)), y: f32(state.guide.y + f32(ctx.speed * ctx.dir.y)) }; // vmla @0x2003ac-@0x2003b0
      stepSlideCurrent(ctx, e);
      return;
    }
    state.seg += 1; // @0x20035c-@0x20035e
    if (state.seg >= ctx.pts.length - 1) { // `blo` @0x200366 not taken
      state.guide = null; // the guide sprite +0x168 is deleted @0x200368-@0x20037a
      changeSlideSubState(ctx, 1); // @0x20037e — and NO current proc this frame (`movs r0,#1; b` @0x200382)
      return;
    }
    const a = ctx.pts[state.seg];
    const g = slideSegmentFrom(a, ctx.pts[state.seg + 1]);
    ctx.dir = { x: g.x, y: g.y };
    const over = f32(-ctx.rem); // vneg @0x20046e
    state.guide = { x: f32(f32(a.x) + f32(over * ctx.dir.x)), y: f32(f32(a.y) + f32(over * ctx.dir.y)) }; // @0x200476-@0x20047a
    ctx.rem = f32(ctx.rem + g.len); // @0x200492
    stepSlideCurrent(ctx, e);
    return;
  }
  if (state.sub === 1) ctx.timerH.next(1); // @0x20049c-@0x2004a0 (its end may enter CURRENT through the callback)
  stepSlideCurrent(ctx, e); // vtbl+0x28 @0x20038c-@0x200392
}

function stepSlideResult(ctx) { // __UpdateProc_Success @0x200574 / _Fail @0x200544
  const { state, resultH, banner, timerH } = ctx;
  const SL = ROP6_QTE_SLIDE;
  const S = ROP6_QTE_ELEMENT_STATE;
  if (!resultH.has) { // +0x164 == 0 -> Init (@0x200578-@0x20059c / @0x200548-@0x20056c)
    resultH.init(state.el === S.success
      ? [SL.motion.success, SL.motion.successLoop, SL.motion.successEnd, -1]
      : [SL.motion.fail, SL.motion.failLoop, SL.motion.failEnd, -1]);
    return;
  }
  if (resultH.state !== 1) return; // ResultCommon @0x2004d0-@0x2004d6
  state.result.hold += 1; // +0x54 @0x2004da-@0x2004de
  if (state.result.hold <= SL.resultHold - 1) return; // `cmp #0x1d; ble` @0x2004e0-@0x2004e2
  resultH.change(2); // every sprite to its END state (@0x2004e4-@0x200530)
  banner.change(2);
  timerH.change(2);
}

function resolveSlideModel(ctx) {
  if (ctx.pts) return true;
  const { state, spec, geom } = ctx;
  const SL = ROP6_QTE_SLIDE;
  const z = roP6QteZoomFromSurface(geom.surfaceW, geom.surfaceH);
  if (!z || !Array.isArray(spec.nodes) || spec.nodes.length === 0) return false;
  const grid = roP6QteSlideGrid(z.scale);
  state.scale = z.scale;
  state.zoom = z.zoom;
  state.radius = f32(f32(z.zoom) * f32(SL.radius));
  ctx.pts = spec.nodes.map((d) => grid[d - 1]);
  state.nodes = spec.nodes.map((d) => ({ digit: d, x: grid[d - 1].x, y: grid[d - 1].y, hit: false }));
  state.idle = grid.map((p, i) => ({ digit: i + 1, x: p.x, y: p.y })).filter((p) => !spec.nodes.includes(p.digit));
  ctx.banner.init([SL.motion.bannerAppear, SL.motion.bannerLoop, SL.motion.bannerEnd, -1], true); // __Init @0x200b36-@0x200b4a
  return true;
}

function publishSlideSprites(ctx) {
  const { state, timerH, banner, resultH } = ctx;
  state.timer = { state: timerH.state, cut: timerH.cut };
  state.banner = { state: banner.state, cut: banner.cut };
  state.result = { state: resultH.state, cut: resultH.cut, hold: state.result.hold };
}

function planSlideModelOps(ctx) {
  const { state } = ctx;
  const SL = ROP6_QTE_SLIDE;
  if (state.frames === 0 && state.verdict === 0) return [];
  const ops = [{ op: 'qteDim', rgb: [0, 0, 0], alpha: 0x50 }];
  if (!ctx.pts) return ops;
  for (const p of state.idle) ops.push({ op: 'slideNode', x: p.x, y: p.y, radius: state.radius, digit: p.digit, order: -1, role: 'idle' });
  state.nodes.forEach((n, i) => ops.push({
    op: 'slideNode', x: n.x, y: n.y, radius: state.radius, digit: n.digit, order: i,
    role: n.hit ? 'hit' : (i === state.nodesDone ? 'next' : 'wait'),
  }));
  const segs = Math.min(state.seg, state.nodes.length - 1);
  for (let i = 0; i < segs; i += 1) {
    ops.push({ op: 'slideLine', x0: state.nodes[i].x, y0: state.nodes[i].y, x1: state.nodes[i + 1].x, y1: state.nodes[i + 1].y });
  }
  if (state.sub === 0 && state.guide) {
    const a = state.nodes[state.seg];
    const gx = roP6QteTrunc(f32(state.guide.x + 0.5)); const gy = roP6QteTrunc(f32(state.guide.y + 0.5)); // @0x20074c-@0x200770
    ops.push({ op: 'slideLine', x0: a.x, y0: a.y, x1: gx, y1: gy, live: true });
    ops.push({ op: 'slideGuide', x: gx, y: gy });
  }
  const last = state.nodes[state.nodes.length - 1];
  ops.push({ op: 'slideTimer', x: last.x, y: last.y, state: ctx.timerH.state, cut: ctx.timerH.cut, cuts: SL.timerCuts, budget: ctx.budget });
  return ops;
}

function tickSlideModel(ctx, touch = null) {
  const { state, edges } = ctx;
  const S = ROP6_QTE_ELEMENT_STATE;
  if (edges.push(touch)) { state.queued = edges.downs(); return planSlideModelOps(ctx); }
  state.frames += 1;
  const e = edges.take();
  if (state.verdict) return planSlideModelOps(ctx);
  if (qteGeomPaused(ctx.geom) || !resolveSlideModel(ctx)) { state.frozen += 1; return planSlideModelOps(ctx); }
  if (state.el === S.appear) stepSlideAppearGuide(ctx, e);
  else if (state.el === S.current) stepSlideCurrent(ctx, e);
  else stepSlideResult(ctx);
  if (ctx.noticed) { // MiniGame_QTE::Update @0x1ffa1c reads +0xc AFTER the element update (@0x1ffa3c)
    state.verdict = ctx.noticed === 1 ? ROP6_QTE_VERDICT.win : ROP6_QTE_VERDICT.lose;
    publishSlideSprites(ctx);
    return planSlideModelOps(ctx);
  }
  // the same frame's Draw (@0x200640): the banner always (Draw(adv 1) @0x20072e-@0x20073a), the result
  // sprite in SUCCESS/FAIL (@0x20073e-@0x2007c2) — the timer helper is drawn with adv 0 (@0x2006a2-@0x2006ae)
  ctx.banner.next(1);
  if (state.el === S.success || state.el === S.fail) ctx.resultH.next(1);
  publishSlideSprites(ctx);
  return planSlideModelOps(ctx);
}

function createSlideModel(spec, geom) {
  const state = createSlideModelState(spec);
  const ctx = {
    spec, geom, state,
    fireSfx: makeQteFireSfx(geom),
    edges: createParserEdges(resolveQtePolicy(geom)),
    budget: state.budget,
    pts: null, // resolved key points
    speed: 0, // +0x5c
    rem: 0, // +0x60
    dir: { x: 0, y: 0 }, // +0x64/+0x68
    noticed: 0, // the verdict byte the banner's end wrote during the last Draw
    timerH: null, resultH: null, banner: null,
  };
  createSlideSprites(ctx);
  return {
    state,
    kind: () => 'slide',
    verdict: () => state.verdict,
    addNode() { return false; },
    /** `touch` as for rush/release: null | {x,y} = a frame; {press|move|lift:true,x,y} = a queued parser edge. */
    tick(touch = null) {
      return tickSlideModel(ctx, touch);
    },
    /** The dim, every checkpoint (the key's nodes in order + the idle ones), the trail the guide has drawn
     *  (`__DrawLine` per finished segment @0x2006ba-@0x2006e0, the live segment to the guide point
     *  @0x20074c-@0x200782), the guide, and the timer drawn at the LAST node (@0x20069e-@0x2006ae). */
    plan() {
      return planSlideModelOps(ctx);
    },
  };
}


/** [PG6-30] Timing QTE (op 137) art & timing constants from `QTEElementTiming`
 *  (@T `0x1fbcd4` 9-cut banner appear set 225 motion 16; `0x1fc2a4` 30-frame
 *  `ResultCommon` hold `cmp #0x1d; ble` before closing). */
export const ROP6_QTE_TIMING = Object.freeze({
  set: 225,
  appearMotion: 16,
  appearCuts: 9,
  resultHold: 30,
});

function createTimingFallbackModel(spec, geom) {
  const fireSfx = makeQteFireSfx(geom);
  const kind = spec && spec.kind;
  const appear = geom.appearFrames ?? ROP6_QTE_TIMING.appearCuts;
  const resultHoldTarget = geom.resultHoldFrames ?? ROP6_QTE_TIMING.resultHold;
  const paused = () => (typeof geom.paused === 'function' ? !!geom.paused() : !!geom.paused);
  const state = {
    kind: kind || null,
    phase: 0, // the model's numbering: 0 appear, 1 current, 2 success, 3 fail
    verdict: 0, // MiniGame_QTE +0xc
    frames: 0,
    elapsed: 0,
    appearCut: 0,
    resultHold: 0, // ResultCommon +0x7c @T 0x1fc2b2 (`cmp #0x1d; ble`)
    frozen: 0,
    bar: 0, barF: 0, holding: false, // (fill kinds live in createTimerFamilyModel; kept so every kind has the same keys)
    taps: 0,
    pos: 0, dir: 1, inWindow: false, // +0x54/+0x5c/+0x6c
    scale: null, // P6-BA: resolved [cflUi+0x9c], or null when geom.surfaceW/surfaceH are absent
    rate: null,
    window: null, // P6-BA: resolved {bound, step, start, span} (timing), or null when unjudgeable
    nodes: [], nodesDone: 0, drag: 0, dragging: false,
  };
  // P6-BA: the settled scale + scalar resolution, read per tick (geom may carry live getters); an explicit
  // host tuple always wins; null keeps the stage inert.
  const scaleOf = () => {
    const s = roP6QteScaleFromSurface(geom.surfaceW, geom.surfaceH);
    state.scale = s;
    return s;
  };
  const windowOf = () => {
    if (geom.bound != null && geom.step != null && geom.start != null && geom.span != null) {
      state.window = { bound: geom.bound, step: geom.step, start: geom.start, span: geom.span };
      scaleOf();
      return state.window;
    }
    const w = (spec && spec.kind === 'timing')
      ? roP6QteTimingScalars(spec.stepSrc, spec.startSrc, spec.spanSrc, scaleOf())
      : null;
    state.window = w;
    return w;
  };
  const finishOutcome = () => {
    state.verdict = state.phase === 2 ? ROP6_QTE_VERDICT.win : ROP6_QTE_VERDICT.lose;
  };
  const enterResult = (won) => {
    if (state.verdict) return;
    state.phase = won ? 2 : 3;
    state.elapsed = 0;
    state.resultHold = 0;
    if (resultHoldTarget <= 0) finishOutcome();
  };
  const stepAppear = () => {
    state.elapsed += 1;
    if (state.elapsed >= appear) {
      state.phase = 1;
      state.elapsed = 0;
      state.appearCut = Math.max(0, appear - 1);
      return;
    }
    state.appearCut = state.elapsed;
  };
  const stepTimingCurrent = (touch) => {
    if (kind !== 'timing') return;
    // RESULT CHECK FIRST (THEATER `__UpdateProc_Current` @0x1fbbd4: `__ResultCheck` @0x1fbbd8-@0x1fbbdc runs
    // BEFORE the marker moves):
    const hadWindow = state.window !== null;
    const tw = windowOf();
    if (!hadWindow && tw) state.inWindow = state.pos >= tw.start && state.pos <= tw.start + tw.span;
    if (touch && touch.press) {
      if (tw) { fireSfx('play', spec.sfx ?? spec.extra ?? -1); enterResult(state.inWindow); } // flag set -> 2 (success), clear -> 3 (fail) (`ite eq` @0x1fbcca-@0x1fbcce)
      return;
    }
    if (!tw) return;
    state.pos += state.dir * tw.step; // mla @0x1fbbee
    if (state.pos >= tw.bound) { state.pos = tw.bound; state.dir = -1; } // `blt` @0x1fbbfa skips only pos < bound
    // Fidelity note (AV7 D2): the lower clamp's dir == 0 bypass is unreachable (only +-1 is ever written).
    else if (state.pos <= 0 && state.dir <= 0) { state.pos = 0; state.dir = 1; } // @0x1fbc5a-@0x1fbc68
    state.inWindow = state.pos >= tw.start && state.pos <= tw.start + tw.span; // inclusive @0x1fbc06-@0x1fbc56
  };
  const stepResultHold = () => {
    state.elapsed += 1;
    state.resultHold += 1;
    // `ResultCommon @T 0x1fc2a4..0x1fc2ba`: `cmp r3, #0x1d; ble` holds for 30 frames before closing.
    if (state.resultHold > resultHoldTarget - 1) finishOutcome();
  };
  const plan = () => {
    if (state.phase === 0 && state.verdict === 0 && state.frames === 0) return [];
    const ops = [{ op: 'qteDim', rgb: [0, 0, 0], alpha: 0x50 }];
    if (state.kind) {
      const op = {
        op: 'sprite', set: 0xe1, motion: state.phase,
        x: geom.cx ?? 640, y: geom.cy ?? 384,
      };
      if (state.phase === 0) op.cut = Math.min(state.appearCut, Math.max(0, appear - 1));
      else if (state.phase === 2 || state.phase === 3) op.hold = state.resultHold;
      ops.push(op);
    }
    return ops;
  };
  return {
    state,
    kind: () => kind,
    verdict: () => state.verdict,
    /** Set_TabRushNode @0x1ff97c guards on the live element being a TabRush (+4 == 3
     *  @0x1ff994-0x1ff998): every other kind ignores the op140 row. */
    addNode() { return false; },
    /**
     * Advance one frame exactly like Update->element __Update: verdict only ever arrives from player
     * input; a missing parameter (null) keeps the stage waiting — never auto-resolved (trap #4).
     */
    tick(touch = null) {
      // [p6-QX] a move or a lift is a parser edge, never a frame: the timing widget reads only the down
      // (`QTEElementTiming::__ResultCheck` @0x1fbc9c -> BeenTouchDown with NULL out-pointers @0x1fbca4-@0x1fbcb0).
      // Press edges outside CURRENT (during appear or result hold) are likewise ignored without advancing frames.
      if (touch && (touch.move || touch.lift)) return plan();
      if (touch && touch.press && state.phase !== 1) return plan();
      if (!touch) state.frames += 1;
      if (state.verdict) return plan();
      if (paused()) { state.frozen += 1; return plan(); }
      if (state.phase === 0) stepAppear();
      else if (state.phase === 1) stepTimingCurrent(touch);
      else stepResultHold();
      return plan();
    },
    /** Frame ops for the renderer: the dim while active (@0x1ff9de-0x1ffa00) + the live widget sprite (set 225,
     *  the timing art — painted by render/rop6/timing-paint.js from the live state). */
    plan,
  };
}

/**
 * Tickable QTE stage model (the byte-faithful machine of MiniGame_QTE + its live element). `spec` from
 * roP6QteSpec; `geom` = {cx, cy, radius} (the host's widget circle: radius = widget HEIGHT/2, `[+0x74]>>1`
 * from `ldrh [REC,#6]`) plus `geom.surfaceW`/`geom.surfaceH` (the framebuffer the UI scale and zoom follow:
 * 100 / 1.0 at the 1280x768 design frame) and, for rush/release, `geom.widgetH` (the staged set-27/28 img0
 * height). An explicit `geom.fillPerTap`/`fillPerSec`/`{bound,step,start,span}` still wins; without the
 * geometry a stage never judges (trap #4).
 *
 * [p6-QX] `tick(touch)` — the device's per-frame input (QX1 §2): null = a FRAME with no finger pressed;
 * {x,y} = a FRAME with the finger pressed at x,y (`IsTouchPressed` @0x27b824 is polled once per frame);
 * {press|move|lift: true, x, y} = a parser EDGE between frames (BeenTouchDown / BeenTouchMove / BeenTouchUp),
 * queued for the NEXT frame and never a frame itself (rush, release, slide, tab, tabRush). The timing press
 * keeps P6-TQ's shape: it is judged at the event against the window flag the last frame computed (the flag the
 * device's next frame reads first, `__ResultCheck` before the move @0x1fbbd8), without moving the marker.
 * Returns the frame ops for the renderer and `verdict()` 0|1|2 — at 1/2 the host MUST, exactly like
 * `MiniGame_QTE::Update @0x1ffa1c`, run spec.win / spec.lose (when >= 0) and then close the stage.
 */
export function createRoP6QteModel(spec, geom = {}) {
  const kind = spec && spec.kind;
  if (kind === 'tab' || kind === 'tabRush') return createTabFamilyModel(spec, geom); // P6-QT: THEATER rules, see the block above
  if (kind === 'rush' || kind === 'release') return createTimerFamilyModel(spec, geom); // [p6-QX] THEATER Timer family
  if (kind === 'slide') return createSlideModel(spec, geom); // [p6-QX] THEATER checkpoint chain
  return createTimingFallbackModel(spec, geom);
}
