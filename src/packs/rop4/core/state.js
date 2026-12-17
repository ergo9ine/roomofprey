/** GAME-PACK 4 (RoP4) run-state extension: the banks the RoP4 VM reads/writes.
 *
 * Pack-scoped sibling of `src/game/rop2/state2.js` / `src/game/rop3/state3.js`
 * so the shared `src/game/state.js` (frozen for RoP1) is never touched.
 *
 * BANK AUDIT (all `libroomofprey4.arm32`, re-derived for this port from the
 * accessor bodies, not the shape — reader/writer/disassembler agreed):
 *   - `selectBytes4` — 2-bit MSB-first run bank at gd+0x309 backing cond 10
 *     (`selectSwitchEq`, index `op1 + (op0<<2)` @0x8bd78, true iff the
 *     field == 1: `cmp #0x1000000` after `lsl #0x18 @0x8bd9c`). Audited:
 *     `GameData::GetSwitchSelect @0x909e4` -> `Get2BitSwitch @0x8fe70`
 *     (byte `bank[idx>>2]`, field shift `2*(3-(idx&3))`, `and #3`) and
 *     `GameData::SetSelectSwitch @0x90a04` -> `Set2BitSwitch @0x8fea8`
 *     with guard `idx < 0x190` (`bxhs lr` = silent drop, replicated by
 *     the VM, not here). Writers: `MakeSelectedData @0x90a2c` clears
 *     1 -> 2 at select-open; `SetSelectOkKey @0x85990` writes 1 on
 *     answer. (RoP2's 1-bit LSB shape does NOT apply.)
 *   - `situBytes4` — 1-bit run bank at gd+0x36e backing cond 11 (`situSwitchEq`
 *     @0x8bdb0 -> `GameData::GetSwitchSitu @0x90a88` -> `GetBitSwitch @0x8fefc`).
 *     PACKING VERIFIED LSB-FIRST (the select job's MSB flag is REFUTED):
 *     `@0x8fefc` computes shift `idx&7` for idx >= 0 (`rsb r3,r3,r2` =
 *     r2-r3 with the non-negative bias 0, byte `bank[idx>>3]`), and the
  *     writer `SetBitSwitch @0x8ff2c` clears/sets bit `idx&7` the same way.
  *     A sibling 1-bit LSB bank at gd+0x376 (reader `@0x90aa8`, writer
  *     `@0x93540`-extent) is banked as `situBBytes4`: op119's second arm
  *     writes it via `SetEachSituSwitch @0x93578` (guard sel <= 0xb3).
  *     Script-side writer of gd+0x36e: op119 (`ChangeEventCostume @0x8b12c`
  *     -> `SetSwitchSitu @0x93620`, guard id <= 59) — the "costume, no
  *     reader" attribution is refuted; cond 11 reads this bank.
 *   - `charBytes4` — 2-bit MSB-first bank at gd+0x2 backing cond 1
 *     (`charSwitchEq` @0x8bc04: `ldrsb id=[op0]`, `bl @0x90244` =
 *     `Get2BitSwitch(gd+2, s8(id))`, true iff `u8(op1) == s8(field)`).
 *     Writer: op110 (SetSwitch number 0x6e) via `@0x903c8` =
 *     `Set2BitSwitch(gd+2, s8(op1), u8(op2))` with guard `s8(op1) <= 8`
 *     (signed `ble`: above-8 returns silently, replicated by the VM as a
 *     halt — no corpus site exceeds 8). Zero cond-1 corpus sites, so the
 *     predicate is native-shape-only.
 *   - `charMirrorBytes4` — 2-bit MSB-first bank at gd+0x50. Written ONLY as
 *     op110's mirror (`@0x903ac` = `Set2BitSwitch(gd+0x50, id, value)`,
 *     unsigned `bxgt lr` drop above 8): written iff the value is 1 AND the
 *     mirror field `(@0x90260` = `Get2BitSwitch(gd+0x50, id)`) is not
 *     already 1. Read by NO cond, NO TickMovie arm, NO other op (the only
 *     `@0x90260` call sites are `@0x9031c/@0x90404` inside the op110 writer
 *     flow) — a write-only mirror, banked because the write is a pure byte
 *     op, flagged as effect-adjacent.
 *   - EVENT bank (shared `eventBytes`, 1-bit LSB-first): op112 (SetSwitch
 *     number 0x70 -> `@0x87d48`) writes via `@0x90434` =
 *     `SetBitSwitch(gd+0x5d, s16(op0,op1), s8(op2))`, dropping s16 -1
 *     (`cmn r1,#1; beq`) and guarding `id > 0x513` (`bxgt lr` silent drop).
 *     Read back by cond 3 (`OnCondDefaultSw @0x88d4c` over the same gd+0x5d
 *     cells: `@0x90428` = `GetBitSwitch(gd+0x5d, id)`). Op112 is AUDITED
 *     but left fail-closed (the hub never reaches it). The READER has no
 *     guard: cond-3 ids 1300..1303 read the unwritable high nibble of gd+0xff
 *     (always 0) and ids 1304..1391 read the ending bank gd+0x100 raw — the
 *     shipped id 1310 (banks 467/469 C0) is the LOW bit of ending 0's 2-bit
 *     field (RoP4GameSession.switchEventBit4, ROP4_EVENT_BANK_BYTES below).
  *   - `keywordBytes4` — 2-bit MSB-first run bank at gd+0x10b backing
  *     cond 7 (`keywordSwitchEq @0x8bcdc` -> `GameData::GetSwitchKeyword
  *     @0x90474` -> `Get2BitSwitch @0x8fe70`, s8-extended then `and #0xff`).
  *     Packing: byte `bank[idx>>2]`, shift `2*(3-(idx&3))`, `and #3`
  *     (re-decoded `@0x8fe70`: `rsb r3,r3,#3; lsl r3,r3,#1`). Writer:
  *     op114 (SetSwitch number 0x72 -> arm `@0x87d7c`) via
  *     `SetSwitchKeyword @0x90494` = `Set2BitSwitch(gd+0x10b, id, value)`
  *     with guard id > 199 (`cmp #0xc70000; bxhi lr` silent drop).
  *     Reader/writer pairing proved by corpus domain overlap (267 op114
  *     sites cover all 19 cond-7 test ids; hub keyword 0 set by hub F28).
  *   - `paramBytes4` — fifteen s8 cells backing cond 8 (`checkParamValue
  *     @0x8bd18` tail `b @0x909a4`: `mem = ldrsb [g90+id+0x2fa]`, GE arm
  *     `movge #1` / LT arm `movlt #1`). Plain byte array, no bit packing.
  *     Extent: loader extents copy 15 bytes (`r2 = #0xf`) into g90+0x2fa
  *     (`@0x8d7d4/@0x8dad4/@0x8ea20` via `@0x36378` — memcpy-shape
  *     analogy, flagged). Script writers: op116 (`SetParamValue @0x92ef8`:
  *     `cell[s8(t0)] += s8(t1)` clamped to [-10, 10], ids 1,3,6,7,8,9 over
  *     75 corpus sites) and op60 (cell 0 only, `strb @0x833a0` from
  *     `@0x83320` <- `@0x8b3f0`; zero cond-8 sites read cell 0). Op116's
  *     tail fires `SetMissionSwitch(12, 1) @0x92a48` iff s8(cell 0) > 9
  *     (mission-UI only, effect-class — the op115 precedent, banked
  *     nothing).
  *   - `profileBytes4` — 2-bit MSB-first bank at gd+0x2ce backing op117's
  *     own test-before-write (`GetSwitchProfile @0x908d0` =
  *     `Get2BitSwitch(gd+0x2ce, s8(t1)) @0x8fe70`, s8-extended; `ble
  *     @0x87d2c` takes the write path iff the field <= 0). Writer: op117
  *     (SetSwitch number 0x75 -> `@0x87d10`) via `SetSwitchProfile @0x90984`
  *     = `Set2BitSwitch(gd+0x2ce, id, 1)` with guard u8 id > 0x59
  *     (`cmp #0x59; bxgt lr` silent drop; corpus t1 max is 79: zero guard
  *     sites, port halts above it like op110's `<= 8` guard). READER SWEEP
  *     (whole-binary `bl` sweep over every PT_LOAD segment): NO cond body
  *     (`@0x8bbc4..@0x8bb88`), NO TickMovie arm (case 117 `@0x870f0` reads
  *     only the token byte t0), NO TickEvent latch arm, NO other op reads
  *     gd+0x2ce back. The only readers are op117 itself (`@0x87d20`),
  *     `GetCountEnableProfile @0x908f0` (UI-called: CharMenu
  *     `@0x50904`, CollectDetail `@0x54bfc`, ProfileBase `@0xC456c`) and
  *     UI toggles (CollectDetail::PD_SetInfo `@0x53b14/0x53bdc/0x53f50`,
  *     ProfileBase `@0xC3e08/0xC3ec4/0xC3f1c/0xC3f74/0xC45f4`). Banked
  *     STATE anyway: the write-vs-skip and popup-vs-yield decisions (and
  *     hence the itemPopup park) depend on the field, so the bank is load-
  *     bearing in-VM exactly like keywordBytes4 (the op108 precedent does
  *     NOT apply: op108's cell has no in-VM reader at all, not even self).
  *   - `objSwitch4` — 1-bit show/state/exist shadow bits the SetObjScript
  *     family (ops 50/51/52/54 via `EventMgr::SetObjScript @0x884d8`)
  *     persists per map (`SetBitSwitch @0x8ff2c`: shift `idx&7`, stored
  *     bit = (v==1)?1:0). Natively `bit = mapSlot*stride + recIndex` with
  *     per-lane base/stride/guard: `0x38d`/20/`<0xe10` (colAni show),
  *     `0xc59`/10/`<=0x707` (ncol show), `0x10c0`/5/`<0x384` (par show),
  *     `0x1131`/40/`<=0x1c1f` (zone show), `0x14b6`/10/`<=0x707` (door
  *     state), `0x1598`/10/`<=0x707` (door exist). The port keys by the id
  *     OPERAND (`"base:bit"`, base as `0x`-hex) — identical for kinds 2/5
  *     (direct index), divergent for 1/3/4 when evtIdx != position (KNOWN
  *     DIVERGENCE, behaviour-neutral in-VM: no cond, tick, or draw reader
  *     exists in the VM; a future Objects-runtime job closes it). Key is a
  *     `Map` (re-created by cloneState, never JSON). Two-phase init: Phase A
  *     `InitGameData @0x93810` leaves 0x38d at 0, Phase B New Game
  *     `FS_InitDGameData @0x8f8e8` memsets the lane to 0xff; the latter rides
  *     the `ROP4_COLANI_DEFAULT_ON_KEY` marker entry (see getObjSwitch4).
  *   - `objMotion4` — 4-bit mot nibble shadow for op50 (`Get4BitSwitch
  *     @0x8fdf8`/`Set4BitSwitch @0x8fe28`: byte `bank[bit>>1]`, even bit
  *     -> HIGH nibble, odd bit -> LOW nibble). Bases `0x550`/stride 20/
  *     `<0xe10` (colAni mot), `0xd3b`/stride 10/`<=0x707` (ncol mot);
  *     stored value = motA (the +0x16 value); motB is live-only. Same
  *     operand-keyed `Map` shape as objSwitch4.
 *   - ENDING bank at gd+0x100 (2-bit MSB: `GetSwitchEnd @0x90458`) — the
 *     shared profile bank, not a run bank.
 *   - `buyItems` — the two `GameData::GetBuyItem` flags cond 0 compares
 *     (`@0x8bbc4`: operand 0 -> false, else flag[operand-1] == 1; corpus
 *     domain {1,2}). No writer opcode is mapped yet (no implemented op
 *     stores them), so they start cleared.
 *   - `contextFlag` — the raw context byte cond 4 returns (`ldrb r0,[ctx+#0xf]
 *     @0x8bc78`, w0). Its writer is unaudited; default 0 (falsy).
 *   - `contextByte` — the s8 game-context byte cond 9 compares its u8 operand
 *     against (`ldrb op vs ldrsb [g+0x90]+0x1855 @0x8bd44`). Writer unaudited;
 *     default 0.
 *   - `timer4` — chapter countdown cond 12 would read (`@0x8bde0`, seconds ×
 *     0x3e8 unit). Cond 12 has ZERO corpus sites and no arming opcode is
 *     mapped, so the bank exists only to give the verified off-guard
 *     (limitMs == 0 -> false) a home; the predicate itself stays fail-closed.
 *   - `op80Transition` — RETIRED bank note (kept for archaeology): op 80's
 *     s16 cell was unaudited in wave-2 so the port kept `{raw, value}` on
 *     `game.op80Store`; RoP4 nav audited the destination (GOT+0x328 `+2`,
 *     the `ChangeLoadRes @0x96944` pending-scene cell), so op 80 now writes
 *     the shared `pendingMapId` directly and banks no pixel. `extendRoP4State`
 *     no longer creates `op80Store`; any surviving read is a stale fixture.
  *   - `frameDelay4` — the counted-wait counter op 16/65 arms (`str [evmgr+#0xc4]
  *     @0x8b27c`) and TickMovie decrements (`@0x87104`, release at <= 0).
  *   - `battleBusy4` / `battleId4` — the battle-busy byte and battle-id
  *     halfword op 60 arms (`[evmgr+#0x320] := 0`, `[evmgr+#0x3b0] := s16
  *     token byte 0` in `@0x83320`'s `@0x834b8/@0x8341c` stores).
  *     `TickMovie` case 60 `@0x86e2c` holds while `+0x320 <= 1` and releases
  *     past it; `TickMovie` case 59 `@0x86fa0` holds while `+0x320` reads
  *     4/5 (op 59's own teardown value and the verdict-table 5). Op 59
  *     (`@0x898ac`) writes `[evmgr+#0x320] := 4` (release for a parked 60)
  *     and `[evmgr+#0x321] := s8 result` (read only by the battle-verdict
  *     table `@0x89768/@0x89910` — engine-internal, no bank). Op 25
  *     (`@0x80fbc`) compares its s8 operand against `[evmgr+#0x3b0]`
  *     (`ldrsh @0x81018`) — the one script-side reader of byte 0. No cond
  *     body (`@0x8bbc4..@0x8bb88`) and no other TickMovie arm reads either
  *     cell (whole-arm sweep). Both default 0 (scene-init bulk clear with
  *     `mov r5,#0 @0x8bfc8`); evmgr-live, never save-round-tripped (like
  *     toneBusy4: checkpoint-excluded, reset by extendRoP4State on import).
 *   - `toneLeft4` / `toneBusy4` / `toneMode4` — the palette-tone wait cells op
 *     97 arms (`EventMgr::SetPTone @0x7de60`, slot `@0x88070` for op 97 =
 *     82+15): `+0x765` countdown (`strb ip`, ip = s8 token byte 7; forced to
 *     2 when s8 token byte 5 > 100), `+0x764` busy (`strb lr`, lr = 1),
 *     `+0x768` mode (`strb lr`, 1). `TickMovie @0x86f10` holds while
 *     `+0x764 != 0`; its hold tail `@0x86e68` pumps `EventMgr::ProcEvt
 *     @0x7e0e0` once per frame, and ProcEvt's mode-1 arm (`@0x7e2b0` ->
 *     `@0x7e42c`) decrements `+0x765` per pump, clearing `+0x764/+0x768`
 *     (`@0x7e2f0/@0x7e2ec` via `@0x7e2c4`) once it reads <= 0 — the next
 *     TickMovie then releases (`@0x86d30`). The `+0x760` word (UM token),
 *     `+0x75d/+0x766` (s8 bytes 6/5), `+0x75e` current and `+0x767` rate
 *     (`@0xe09dc`) drive the drawn ramp only — no park/release decision
 *     reads them. Op 100 (`SetSTone @0x7df98`, slot `@0x88138`) shares the
 *     mode-1 cells but stays fail-closed (not on any driven path).
  *   - `menuFlags4` — the three game-data bytes op 33 kind 0 writes
  *     (`gd+0x1878/0x1879/0x187a := 1 @0x8b970`; kinds 1/2 write `[0,1,1]` /
  *     `[0,1,0]`, kind 3 clears `@0x8b880/@0x8b9e8/@0x8ba24`). Read by
  *     `GameFrame::SelectMenu @0x9727c` (menu gating, host-side, unaudited
  *     callee) and round-tripped by `FS_LoadDGameData @0x8dd18` /
  *     `FS_SaveDGameData`; the port banks the bytes and records the effect.
  *   - `staffBusy4` — the staff-roll busy byte op 43 arms (`[evmgr+#0x77c]
  *     := 1` via `EventMgr::LoadStaff @0x83630` from case `@0x8b65c`, after
  *     `StopSkip @0x7e72c`). Read back by `TickMovie` case 43 `@0x870b0`
  *     (hold while != 0, release at 0) — so op 43 is banked STATE, not an
  *     effect. The clearer is Draw-side `FreeStaff @0x7ff90` (`+0x77c := 0`
  *     `@0x7ffc8`-adjacent `@0x7ffbc`, reached as the `DrawStaff @0x81e2c`
  *     completion tail `b @0x7ff90 @0x82068`); skipping bypasses the cell
  *     entirely (`MovieSkip` slot 43 `@0x86824` -> `@0x86968` `mov r0,#1`,
  *     the same instant-release as slot 35 — a skip-release, NOT the
  *     `@0x8697c` stay arm battle/minigame take). Pack 4 keys waits by
  *     opcode: RoP2's slot-26 (`EventMgr_freeStaff @0x3b844`) and RoP3's
  *     slot-30 (`@0x46120`) contracts do not apply and are not ported.
  *     Corpus: 2 sites (`bank:455:F0` paired in-chunk with ending-35 unlock
  *     `111(35)`; `bank:456:F0` mid-slideshow, unlock `111(36)` in F1) —
  *     the roll fires only where the script puts op 43, never per-ending.
  *     Evmgr-live, never save-round-tripped (checkpoint-excluded, default 0
  *     like toneBusy4).
  *   - `screenGate4` — the op 95 duration gate (`[evmgr+#0x776] := u8 token
  *     byte 1` in the SetScreenEffect slot k=13 tail `@0x7e790`, reached
  *     from handler `@0x88208` via `b @0x7e738 @0x8821c`). Read back by
  *     `TickMovie` case 95 `@0x86e4c` (hold while `+0x764 != 0 AND
  *     s8(+0x776) > 0`; release at busy 0 or gate <= 0) — so the gate is
  *     banked STATE, not an effect. The sibling ramp cells the same tail
  *     writes (`+0x774` rate, `+0x775` clamped `@0xe09dc` result) are
  *     effect-class: their only VM-context readers sit in ProcEvt
  *     sub-blocks off the mode-2 path (modes-1/3 ramp math `@0x7e1d4/
  *     @0x7e1d8`) or Draw code (`@0x8a5e4`); the mode-2 pump's own ramp
  *     tail (`@0x7e3d4`/`@0x7e1dc`, reached after the gate-zero) writes
  *     only those same Draw-side cells. No cond body (`@0x8bbc4..@0x8bb88`)
  *     and no TickMovie arm reads them back. The busy
  *     and mode cells op 95 arms are the SHARED tone banks (`+0x764 := 2`,
  *     `+0x768 := 2`, NOT the countdown `+0x765` — never written by this
  *     tail, never read by the mode-2 pump either). The ProcEvt mode-2
  *     block `@0x7e198` zeroes the gate (`@0x7e1b4`) on the first pump —
  *     entered with r2 = mode<<24 (`@0x7e0f0`), so the `cmp r2,#0x2000000`
  *     gate is TAKEN for mode 2 always (the caller-passed-latch reading
  *     is refuted) — touching neither busy/mode nor `+0x765`, so the park
  *     is always the dispatch tick plus exactly one held tick (busy/mode
  *     stay 2 past the release; RemoveUI `@0x8010c` is a no-op for op95).
  *     U8 verbatim (gate test s8-extends at read);
  *     corpus t1 is {1,5,10} (gate always open in-corpus; 0/128+ would
  *     arm-then-release next tick). Evmgr-live, checkpoint-excluded,
  *     default 0 like toneLeft4.
  *   - `showTitleBusy4` — the title-busy byte op 81 arms (`[evmgr+#0x18c] :=
  *     0` via `EventMgr::ChangeStateShowTitle @0x7e854` from
  *     `EventMgr::LoadShowTitle @0x81058`; mid-animation 1 via the Draw path
  *     `@0x82a00`; done `0xff` via `EventMgr::FreeShowTitle @0x80a28`).
  *     Read back by `TickMovie` case 81 `@0x86fb4` (hold while != 0xff) — so
  *     op 81 is banked STATE, not an effect. The motion byte `[evmgr+#0x18e]`
  *     (`GetShowTitleMotionEs @0x7e7fc` over the live 12-stride node table)
  *     is read only by `DrawShowTitle @0x8290c` (render-side): recorded in
  *     the effect as `motion: null` (live table bytes unaudited), no VM cell.
  *     `+0x18d/+0x1d0` are Draw-stepped progress — unmodelled.
 *   - `menuByte4` — the fourth menu-gating byte at gd+0x187B, written ONLY
 *     by op36 (`case @0x8b7c0`: `gd+0x187B := (u8t0 != 0)` via `subs/movne`
 *     `@0x8b7e0-4`, CONTINUE, TickMovie 36 -> DEFAULT `@0x86d30`). Read by
 *     `@0x971e4` (menu/UI gate `ldrb/cmp/beq`), `@0xc59e4/@0xc5fdc/
 *     @0xc60e4` flag checks, save round-trip `@0x8dd98` (same boolean
 *     normalize), bulk-clear `@0x8fbf8`. u8 boolean, default 0. SelectMenu
 *     `@0x9727c` reads the triple but NOT this byte; op33 kinds never touch
 *     it — own script writer, banked exactly like op33's triple.
 *   - `saveByte4` — the DGame byte at gd+0x187E, written ONLY by op113
 *     (`case @0x8b494`: `GetFuncByteToken(1) @0x874a4`, `gd+0x187E :=
 *     u8(token0)` via `mov r3,#0x1840 + add #0x3e @0x8b4ac-b4`, `mov r5,#0`
 *     unconditional yield; TickMovie case 113 -> DEFAULT `@0x86d30`).
 *     READER SWEEP (struct-level, not a glance): all 83 `mov *,#0x1840`
 *     sites classified — the only `add #0x3e` users are the op113 writer,
 *     the FS_LoadDGameData round-trip (`@0x8da8c/@0x8da9c` strb) and the
 *     `@0xb43c8` constant use (`mla`, address never dereferenced); the
 *     `@0xcb464/@0xcb470` render reads touch the NEIGHBOUR bytes 0x187C/
 *     0x187D only. No cond (all 19 bodies `@0x8bbc4..@0x8bb88`), no
 *     TickMovie arm, no op reads gd+0x187E back. Banked anyway: persistent
 *     gd state with an exact save round-trip (the op119-situB precedent —
 *     effect-class readers only, banked for the write path), u8, default 0.
 *     Corpus: 295 sites, domain {0..75} sparse (top: 1x60, 0x55, 12x55).
 *
 * Browser-safe: no DOM/Audio/Buffer/process/fs.
 */

/** RoP4 profile ending layout: 40 endings in `public/assets4/content.json`.
 *  The native Common record is 11 bytes for a 2-BIT bank (`GetSwitchEnd
 *  @0x90458` -> `Get2BitSwitch @0x8fe70` over gd+0x100; record memcpy len
 *  0xB `@0x8e2c4`/`@0x8d530`; init clears gd+0x100..0x10A `@0x938c8`);
 *  maxId 39 stands (writer guard `cmp #0x270000 @0x92f84`). 5 bytes cannot
 *  hold 40 2-bit slots (need >= 10) — the old 5-byte shape was the shared
 *  1-bit profile default sized with a neighbour bank's bit order. */
export const ROP4_ENDING_LAYOUT = Object.freeze({ bankBytes: 11, maxId: 39, bits: 2, order: 'msb' });

/** Generous id cap for the select/situ banks (native capacities unaudited). */
export const ROP4_SWITCH_ID_CAP = 1024;

/**
 * Native guard for the keyword writer (`lsl r3,r1,#0x10;
 * cmp r3,#0xc70000; bxhi lr @0x90494-9c` in `SetSwitchKeyword(gd+0x10b)
 * @0x90494`): ids above 199 never reach the field write (silent return).
 * The reader (`GetSwitchKeyword @0x90474`) takes a u8 id with no guard;
 * the VM halts above the writer guard instead of reading neighbour
 * game data. Corpus domain is 0..45.
 */
export const ROP4_KEYWORD_SWITCH_GUARD = 199;

/**
 * Native guard for the op117 writer (`cmp r1,#0x59; bxgt lr @0x90984-8c`
 * in `SetSwitchProfile(gd+0x2ce) @0x90984`): ids above 89 never reach the
 * field write (silent return). The reader (`GetSwitchProfile @0x908d0`)
 * takes an s8 id with no guard; the VM halts above the writer guard (and
 * on negative ids, whose native floor-map is unmodelled) instead of
 * touching neighbour game data. Corpus domain is 0..79.
 */
export const ROP4_PROFILE_SWITCH_GUARD = 0x59;

/**
 * Cond-8 param extent (`ldrsb [g90+id+0x2fa] @0x909a4`, s8 cells).
 * Loader extents (`@0x8d7d4/@0x8dad4/@0x8ea20`, `r2 = #0xf` via `@0x36378`)
 * copy 15 bytes there; corpus ids are 1..9. Negative ids floor-map
 * below the bank natively (unmodelled); ids past the extent read
 * unaudited struct (unmodelled).
 */
export const ROP4_PARAM_CELL_COUNT = 15;

/**
 * Pass-char s16-block extent (`strh` fill loop `@0x90fc0`, reached only
 * from op40's SetSwitch tier-2 slot 0 `@0x87d34`): 165 halfwords = 330
 * bytes at gd+0x16B8 (the `cmp r2,#0x14a` bound is a BYTE count stepped
 * 2 at a time). Save-persisted (DGame +0x140A, SlotEvent +VAR); default 0
 * (zero-filled DGame base); op40 stores -1 across the whole block.
 */
export const ROP4_PASSCHAR_CELL_COUNT = 165;

export function createRoP4Timer() {
  return { limitMs: 0, elapsedMs: 0, paused: true, loaded: false };
}

export function createRoP4InsTimer() {
  return { accMs: 0, baseMs: 0, runFlag: 0, durSs: 0, expiryEvt: 0 };
}

/**
 * Second ins-timer family (`GameData::InsTimerOn @0x91bd8` /
 * `InsTimerOff @0x91564`, gd+0x1900 block — NOT the op44/45/46
 * `TimerTimePlus @0x920a0` 0x189a-block above). `limitMs` = 64-bit ms at
 * gd+0x1910 (`smulbb value,#0x3e8 @0x887ec`, `strd @0x91be8`); `runFlag` =
 * u8 [gd+0x1929] (`:= 1 @0x91bf4`, `:= 0` by Off `@0x9157c`); `eventId` =
 * s8 [gd+0x190c] (`strb r7 @0x91c2c`, `:= 0xff` by Off `@0x91588`, i.e. -1).
 * `accMs` = the rebase accumulator [gd+0x1920] (`strd r8,sb @0x91c28` stores
 * 0 at On, `InsTimerPause @0x91b28` folds `(acc - stamp) + now` on pause
 * `@0x91b90-9c`) and `stampMs` = the wall-clock base [gd+0x1918] (`str r0
 * @0x91c08` from `currentTime @0x97f68 @0x91bfc`). The armed reader is
 * `GameData::ProcInsTimer @0x91e4c`, called from `GameFrame::PreRender`
 * (`bl @0x9672c`, gate `[gd+0x1929] != 0`) EVERY FRAME: elapsed =
 * `acc - stamp + now()` (wall arm `@0x91f04-38`) and expiry at
 * `limit <= elapsed` (`@0x91e94-0x91f44`) → `CheckAndDoEvent(ev, -1,
 * s8[gd+0x190c]) @0x88eb8 @0x91edc` + `InsTimerOff @0x91564 @0x91ee4`.
 * `RoP4GameSession.tickInsTimerB4` ports that pump (one step per host tick,
 * clock-injected like `tickTimer4`). Persisted: the DGame record saves the
 * REMAINING u64 via `GetInsTimerLimit @0x915a0` (`bl @0x8ec88`,
 * encode `@0xd2734` to record +0x3d) + the event byte (record +0x45
 * `strb @0x8ecb8`); the load side decodes `@0xd279c @0x8dab0` and RE-ARMS
 * (`InsTimerOn` callers `@0x8d8ec`/`@0x8ddc0`) — so a Continue keeps the
 * countdown with the saved remaining (the checkpoint's `insTimerB4` lane).
 * On-armed self-pause [gd+0x1928] rides 1 (On ends `pause(0)` `@0x91c30` +
 * tail `pause(1)` `@0x91c40` — the fold is a no-op at equal stamps); the
 * port never un-pauses it (no op30 in the corpus), and the live-chapter arm
 * of ProcInsTimer (`[gd+0x18b8] == 0`, acc path otherwise) is keyed on the
 * OP44 block's flag cell in-port (same byte natively) — see vm-rop4.js.
 */
export function createRoP4InsTimerB() {
  return { limitMs: 0, eventId: 0, runFlag: 0, accMs: 0, stampMs: null };
}

/**
 * The KGame record (`gd+0x1890` play-time u64 + `gd+0x192E` all-clear/id-36
 * side byte), re-derived [p4-H10] from BOTH directions (V2-A2/V2-D1 correction:
 * the save side DOES exist — the audit missed the misnamed symbol):
 *  - SAVE  `FS_SaveSGameData @0x8ef00` (symbol is a misnomer; `FS_SaveKGameData`
 *    does not exist, this is it). `@0x8ef24 bl @0xdb988` builds the 'SP'/'_a'
 *    per-slot path from GOT prefix `@0xe6b94`('SP') + suffix `@0xe6bcc`('_a')
 *    — the SAME the load reads (`@0x8f830/@0x8f82c` → identical GOT, base
 *    `r4=0x000f1b44`). `@0x8ef54 bl @0x919ac` = PausePlayTime(true) folds the
 *    u64; `@0x8ef64 ldrd [gd+0x1890]` → `@0x8ef70 bl @0xd2734` encode → record
 *    `[0..7]`; `@0x8ef80 ldrb [gd+0x192E]` → `@0x8ef8c strb [sp+8]` = record
 *    `[8]`; `@0x8ef88 mov r1,#9; @0x8ef90 bl @0x3edb8` DES + `@0x8ef9c mov
 *    r2,#9; @0x8efa4 bl @0xd2ae0` write 9 B. Flush: `bl @0x8ef00 @0x8efe8`
 *    (FS_SaveGameData save-all) + `b @0x8ef00 @0x8f0a0` (FS_SaveDataType 4).
 *  - LOAD  `FS_LoadKGameData @0x8f820`: `@0x8f874 bl @0xd2abc` read 9 B →
 *    `@0x8f888 bl @0x3ed00` decrypt → `@0x8f8a0 bl @0xd279c` decode →
 *    `@0x8f8ac strd [gd+0x1890]` + `@0x8f8b4/@0x8f8c0 ldrb [sp+8] → strb
 *    [gd+0x192E]`; read-fail → `bl @0x8f748` FS_InitKGameData (zeroes both).
 * `gd+0x192E` writer: `SetSwitchEnd @0x92fbc-@0x92fc4` sets it to 1 iff
 * value==1 AND id==0x24 (36) — the id-36 side flag; whole-binary `mov #0x1900
 * + add #0x2e` scan finds NO in-game reader (init/save/load/SetSwitchEnd only),
 * so it is a persisted side byte (like the other save-only banks). `playTimeMs`
 * is the accumulated ms (no in-port play-time pump yet → it round-trips as
 * captured; default 0 = the FS_InitKGameData install @0x8f748).
 */
export function createRoP4KGame() {
  return { playTimeMs: 0, allClear192E: 0 };
}


/**
 * The RoP4 camera-effect machine — the `[gctx+0x98]` CAMERA OBJECT every
 * screen effect op drives, re-read cell-by-cell from the guest:
 * `Camera::ProcCamera @0xa85d8` (state dispatch `ldrb [cam]; sub #1;
 * cmp #0x14; addls @0xa85f4-608`) pumped by the `GameFrame::Process` STATE-3 tail
 * (`b @0xa85d8 @0x9688c`, the idle room only — an event is state 2) and, during
 * an event, ONCE per parked frame by the TickMovie hold arms (`bl @0xa85d8
 * @0x871c4`) and MovieSkip (`@0x86ab4`).
 * The busy predicate `Camera::IsEffOn @0xa79c4` is `ldrb [cam,#0xc1]` and
 * `Camera::IsCursorMoving @0xa79cc` is `ldrb [cam,#0xc6]` — the TickMovie
 * parks `@0x87194` (ops 0,2,4-6,82,84,87,89,91,92,99,101-103), `@0x86dd8`
 * (ops 1/3 — release with one `@0xa84e0` pump; their onFunction cases
 * `@0x8b010` CONTINUE, so the arm is only reachable from a foreign park),
 * and `@0x87120` (ops 9-12, the Cursor-object getter) read them.
 * Cell mirror (native offsets in cites; the VM banks only the cells the
 * script arms — the X/Y walk cells +0x16..+0x1c are render-side and ride 0
 * in-port, disclosed per op):
 *  - `state` [+0x00] s8 (SetCameraState @0xa710c `strb r1,[r0]`;
 *    SetCameraEffOff @0xa7114 clears [+0xc1] then tail-stores 0).
 *  - `shakeX`/`shakeY` [+0xb8/+0xb9] s8 (shake state 4 draws a FRESH
 *    `UM_Rand(-5,5)` each pump `@0xa8930-48` — `mvn r0,#4`+`mov r1,#5`,
 *    inclusive both ends per `@0xd286c`; the shake-move pattern walk writes
 *    one axis per `axis` [+0xed] from `MAP_SHAKE_PATTERN_ROP4`).
 *  - `flashMode` [+0xba] (SetEffFlash @0xa7554), `count` [+0xbc] (every
 *    countdown/ramp arm), `step` [+0xbb] (cover/blind ramp step word),
 *    `phase` [+0xbd] (state 9 zoom-in walk), `zoomPhase` [+0xbe]
 *    (zoom-out ramp value / shake-move pattern index), `kind` [+0xc0]
 *    (cover kind byte `@0xa7ddc/@0xa7e8c`), `effOn` [+0xc1] (IsEffOn),
 *    `covered` [+0xc2] (the persistent covered gate — states 5/7 set it at
 *    the terminus `@0xa8970-90`, states 6/8 clear it; the setters' SKIP
 *    arms write it directly: CoverIn skip → 0 `@0xa7d80`, CoverOut skip →
 *    1 `@0xa7e44-48`, Blind arms `@0xa74cc/@0xa750c`), `zoomBusy` [+0xc3],
 *    `speedMode` [+0xc5] (move step: 2 default `@0xa831c`, t2=4→20
 *    `@0xa83d0`, t2=6→10 `@0xa83e4`, t2=10→5 `@0xa83f8`), `cursorBusy`
 *    [+0xc6], `zoomMoveFlag` [+0xc7], `zoomTarget` [+0xc8] (SetZoomOut
 *    @0xa7434 `strb r6,[r4,#0xc8] @0xa7470`), `axis` [+0xed] (op102).
 *  - Fade (SetFadeInOut @0xa7608, state 13 `@0xa7660-64`): `fadeDir` [+0xec]
 *    = r1 (in flag), `fadeDark` [+0xd3] = the end-state latch (skip arm
 *    `@0xa764c-58` stores the normalized flag and RETURNs — no state, no
 *    busy), `fadePct` [+0xe8] start 1 (out) / 0x64 (in) `@0xa766c-78`,
 *    `fadeColor` [+0xe4] word = `s8(t1)==0 ? 0xff000000 : 0x00ffffff`
 *    `@0xa7680-8c`, `fadeRate` [+0xe9] = `percent(100, t2)` (negative for
 *    in, `@0xa76a4-60`), `fadeStop` [+0xea] = stack arg (0 from op91).
 *    The state-13 pump walks pct (u8 add, s8 view) and terminates at
 *    pct > 99 (snap to 100, rate 0) or pct < fadeStop / rate 0
 *    (`@0xa8a8c-0xa8b0c`), latching [+0xd3] from [+0xec] at the terminus.
 *  - Tone (SetToneAlpha @0xa76c8, op103, state 15 `@0xa7734`):
 *    `toneActive` [+0xd4] := 1 (`@0xa7728`), `toneCur` [+0xd6] s16 walk
 *    value (target when fading in), `toneStep` [+0xd8] s8 =
 *    ±percent(target, dur) (`@0xe09dc` calls `@0xa7770/@0xa779c`),
 *    `toneColor` [+0xdc] word, `toneTarget` [+0xe0], `toneTail` [+0xeb];
 *    `count` [+0xbc] := s8(t7) duration, FORCED to 2 when s8(t5) > 100
 *    (`@0xa773c-44` — the op97 SetPTone clamp twin). Skip arms the SNAP
 *    `@0xa7704-20` (no state, no busy: active/toneCur/color land directly).
 *  - `Scene::InitVar @0xa7a04` (map load) clears [+0xf4]/[+0xcc]/[+0xd3]
 *    (fadeDark)/[+0xc2] (COVERED)/[+0xd4] (toneActive)/[+0xc6] (cursorBusy)
 *    and stores -1 to [+0xe8] — the covered-flag never leaks across a map
 *    (the pack-1 `camera+0x4c` precedent, pack-4 shape). state/+0xc1/+0xbc
 *    deliberately SURVIVE the load (InitVar writes none of them).
 * Run-state only: the camera object is `[gctx+0x98]`, and NO save record
 * lane exists (cash/common/costume/dgame/item/kgame/option/slotevent —
 * none copies it), so it is checkpoint-excluded and re-defaulted by
 * `extendRoP4State` / `resetTransient`.
 */
import { CAM4_CELLS } from './camera.js';
import { EVTFX4, createEvtFx4 } from './event-effects.js';
import { makeRoP4CostumeState } from './costume.js';

export const MAP_SHAKE_PATTERN_ROP4 = Object.freeze([
  -3, -6, -14, -7, -3, 0, 3, 6, 14, 7, 3, 0, // @0xe6c68 (12 s8, index 0..11)
]);

export function createRoP4CameraFx() {
  // Every native cell (src/game/rop4/camera4.js CAM4_CELLS: geometry +0x02..+0x27,
  // effect cells +0xb8..+0xf4) starts at the constructor value 0
  // (`Camera::Camera @0xa8f38` zero-stores them all).
  const fx = {};
  for (const [name] of CAM4_CELLS) fx[name] = 0;
  // Legacy aliases the earlier audit jobs pinned by name:
  fx.toneTail = 0;   // == toneBlend [cam+0xeb] (SetToneAlpha's blend byte)
  fx.mapDelete = 0;  // legacy name of the [cam+0xcc] cell (native SetMapReverse; == mapReverse)
  return fx;
}

/** The EventMgr screen-tone / mosaic lane (src/game/rop4/evtfx4.js, the cells `+0x750..+0x77f`) lives on
 *  `state.evtFx4`; the four cells the VM waits read keep their historical names as live views of it:
 *  `toneLeft4` = `+0x765` (frame counter), `toneBusy4` = `+0x764` (busy latch), `toneMode4` = `+0x768`
 *  (ProcEvt state), `screenGate4` = `+0x776` (mosaic frame gate). Idempotent; a plain-number copy (a
 *  restored checkpoint, a spread) is folded back into the lane. */
const EVTFX4_VIEWS = Object.freeze({
  toneLeft4: EVTFX4.COUNT, toneBusy4: EVTFX4.LATCH, toneMode4: EVTFX4.STATE, screenGate4: EVTFX4.M_FRAMES,
});
export function bindEvtFx4(state) {
  if (!state.evtFx4 || typeof state.evtFx4.r8 !== 'function') state.evtFx4 = createEvtFx4();
  const fx = state.evtFx4;
  for (const [name, off] of Object.entries(EVTFX4_VIEWS)) {
    const d = Object.getOwnPropertyDescriptor(state, name);
    if (d && 'value' in d && Number.isInteger(d.value)) fx.w8(off, d.value);
    Object.defineProperty(state, name, {
      get: () => fx.r8(off), set: (v) => { fx.w8(off, v); }, enumerable: true, configurable: true,
    });
  }
}

/** Attach the RoP4-only banks to a fresh run state (mutates, idempotent). */
export function extendRoP4State(state) {
  if (!state.selectBytes4) state.selectBytes4 = [];
  if (!state.situBytes4) state.situBytes4 = [];
  if (!state.charBytes4) state.charBytes4 = [];
  if (!state.charMirrorBytes4) state.charMirrorBytes4 = [];
  if (!Array.isArray(state.passCharBytes4)) state.passCharBytes4 = [];
  // gd+5 pass-char 2-bit bank (op37 writer, op13 reader): zero-filled DGame
  // base. PERSISTED natively by the DGame record lane +0x58 (gd+0x05/06/07
  // len 3, save `@0x8ece8-ff`, load `@0x8db08-1c` — the H1 finding that
  // identified layout.json's "UNKNOWN" lane) and carried by the checkpoint
  // `passCharBytes4` lane (padded to the 3-byte record width).
  if (!Array.isArray(state.buyItems) || state.buyItems.length !== 2) state.buyItems = [0, 0];
  if (!Number.isInteger(state.contextFlag)) state.contextFlag = 0;
  if (!Number.isInteger(state.contextByte)) state.contextByte = 0;
  if (!state.timer4) state.timer4 = createRoP4Timer();
  if (!Number.isInteger(state.frameDelay4)) state.frameDelay4 = 0;
  if (!Number.isInteger(state.battleBusy4)) state.battleBusy4 = 0;
  if (!Number.isInteger(state.battleId4)) state.battleId4 = -1; // [+0x3b0]: EventMgr::EventMgr leaves the -1 face template there
  if (!Number.isInteger(state.cam22Busy4)) state.cam22Busy4 = 0;
  if (!Number.isInteger(state.battleCheckHold4)) state.battleCheckHold4 = 0;
  // op22's `[evmgr+#0x7ba]` camera-work busy byte (@0x89264 arm, @0x88f1c
  // synchronous clear) and op25's `[evmgr+#0xf7]` battle-check hold (armed
  // @0x80fbc path, cleared Draw-side/minigame-side/bulk-init ONLY — the
  // host resolveBattleCheck verb releases it). Evmgr-live, checkpoint-
  // excluded, reset by enterMap's bulk-init mirror.
  bindEvtFx4(state); // toneLeft4 / toneBusy4 / toneMode4 / screenGate4 are views of the EventMgr tone lane
  if (!Number.isInteger(state.staffBusy4)) state.staffBusy4 = 0;
  if (!Number.isInteger(state.showTitleBusy4)) state.showTitleBusy4 = 0xff;
  if (!Array.isArray(state.menuFlags4) || state.menuFlags4.length !== 3) state.menuFlags4 = [0, 0, 0];
  if (!Number.isInteger(state.menuByte4)) state.menuByte4 = 0;
  if (!Number.isInteger(state.saveByte4)) state.saveByte4 = 0;
  if (!state.keywordBytes4) state.keywordBytes4 = [];
  if (!Array.isArray(state.paramBytes4) || state.paramBytes4.length !== ROP4_PARAM_CELL_COUNT) state.paramBytes4 = new Array(ROP4_PARAM_CELL_COUNT).fill(0);
  if (!state.profileBytes4) state.profileBytes4 = [];
  // The costume banks (GameData::ChangeEventCostume @0x91040 = op24 writes the event bank gd+8 and the mode bytes gd+0x187f+c; the readers
  // GetCostume @0x9110c / LoadFace @0x82e10 / LoadRouteChr @0x82ae0 resolve every sprite sheet through them; src/game/rop4/costume4.js):
  // the event bank rides the DGame checkpoint (+0x1559, 36 B), the equip bank gd+0x2c the Costume record (cos_c, 36 B) and the unlock bits
  // gd+0x1802 the Cash record (35 B after its two buy bytes); the mode bytes are in no record (a fresh process reads 0).
  {
    const fresh = makeRoP4CostumeState();
    for (const key of Object.keys(fresh)) if (!Array.isArray(state[key]) || state[key].length !== fresh[key].length) state[key] = fresh[key];
  }
  if (!(state.objSwitch4 instanceof Map)) state.objSwitch4 = new Map();
  if (!(state.objMotion4 instanceof Map)) state.objMotion4 = new Map();
  if (!Array.isArray(state.opaqueDGameBytes)) state.opaqueDGameBytes = [];
  // Every §4 UNKNOWN DGame lane (gd+0x1825/0x1839/0x05-07/0x08/0x58-5C and
  // the save-tail mirrors past @0x8ed88), keyed by record offset elsewhere.
  if (!Array.isArray(state.opaqueCommonBytes)) state.opaqueCommonBytes = [];
  // Every §4 UNKNOWN Common lane (gd+0x16AE/0x167A-C + flag bytes; gd+0x2CE
  // rides decoded as profileBytes4).
  // [rop4-parity-saves] The Common record's decoded lanes (src/game/rop4/common4.js: the layout is
  // pinned to `FS_SaveCommonDGameData @0x8e26c` by Unicorn vectors): mission bits gd+0x167a (4 B),
  // minimap visited bank gd+0x16ae (10 B), completion percent gd+0x192a, counters gd+0x192b..d.
  if (!Array.isArray(state.missionBytes4)) state.missionBytes4 = [0, 0, 0, 0];
  if (!Array.isArray(state.miniMapBytes4)) state.miniMapBytes4 = new Array(10).fill(0);
  if (!Number.isInteger(state.compPercent4)) state.compPercent4 = 0;
  if (!Array.isArray(state.counterBytes4) || state.counterBytes4.length !== 3) state.counterBytes4 = [0, 0, 0];
  if (!state.insTimer4 || typeof state.insTimer4 !== 'object') state.insTimer4 = null;
  if (state.insTimer4 === null) state.insTimer4 = createRoP4InsTimer();
  // GameData ins-timer: TimerTimePlus @0x920a0 cells. accMs = 64-bit ms at
  // gd+0x18a0/+0x18a4 (signed JS number); baseMs = [gd+0x18b0] baseline;
  // runFlag = u8 [gd+0x18b8]; durSs = s16 [gd+0x189a] (op46-programmed,
  // op44's stop/program arms reset it to -1 first; default 0); expiryEvt = u8 [gd+0x189c] (default 0). All default 0:
  // bulk-zeroed natively; @0x92044/@0x91500 write the -1/0xff stop pattern.
  if (!state.insTimerB4 || typeof state.insTimerB4 !== 'object') state.insTimerB4 = null;
  if (state.insTimerB4 === null) state.insTimerB4 = createRoP4InsTimerB();
  // Second ins-timer family (op29's `InsTimerOn @0x91bd8` /
  // `InsTimerOff @0x91564` gd+0x1900 block): TICKED by `tickInsTimerB4`
  // (the `ProcInsTimer @0x91e4c` per-frame pump) and CARRIED by the
  // checkpoint's `insTimerB4` lane (the DGame remaining-u64 + event-byte
  // lanes, see createRoP4InsTimerB's cites). Legacy bank objects (pre-H1
  // saves/fixtures) lack the acc/stamp cells — normalize them here so the
  // pump never reads `undefined`.
  if (!Number.isInteger(state.insTimerB4.accMs)) state.insTimerB4.accMs = 0;
  if (state.insTimerB4.stampMs !== null && !Number.isFinite(state.insTimerB4.stampMs)) state.insTimerB4.stampMs = null;
  if (!state.cameraFx4 || typeof state.cameraFx4 !== 'object') state.cameraFx4 = null;
  if (state.cameraFx4 === null) state.cameraFx4 = createRoP4CameraFx();
  // `[gctx+0x98]` camera object (the screen-effect machine above; run-state,
  // no record lane, no checkpoint lane).
  if (!Number.isInteger(state.timerLatch4)) state.timerLatch4 = -1;
  // evmgr+0xea timer latch (s8; -1 = idle/cleared = TickMovie-45 @0x870a0
  // releases). Scene-init writes -1 (@0x8bfd4/@0x8c4b0); op45 stores ret&0xff.
  if (!Array.isArray(state.situBBytes4)) state.situBBytes4 = [];
  // gd+0x376 sibling situ bank (1-bit LSB-first `@0x8ff2c`, 0x17 B = 184
  // bits, guard sel <= 0xb3 `@0x93580`): written by op119's second arm via
  // `SetEachSituSwitch @0x93578`. No cond reads it, but [p4-H10] V2-A4 pins
  // the live consumer: `Scene::ObjectAutoSet @0xa7ba0` (`bl @0xa7ba0 @0xab570`
  // in `Scene::LoadScene`) tail-calls `GameData::CheckSituSwOn @0x935d4` →
  // `bl @0x90aa8` `GetEachSituSwitch(gd+0x376, GetMapFileIdx() @0xa70d8)` →
  // `b GameFrame::SetSituDraw @0x93e1c` (per-map object auto-DRAW). See
  // `checkSituSwOn4` + `vm-rop4.js enterMap` for the VM-side gate.
  if (!Array.isArray(state.passChar4) || state.passChar4.length !== ROP4_PASSCHAR_CELL_COUNT) state.passChar4 = new Array(ROP4_PASSCHAR_CELL_COUNT).fill(0);
  // gd+0x16B8 pass-char s16 block (165 cells; op40's sole-script-writer
  // bulk clear, save-persisted DGame/SlotEvent lanes). Default 0.
  if (!Number.isInteger(state.situSelect4)) state.situSelect4 = 0;
  // op119's second situ-B write selector = the CURRENT scene's A-band map
  // file id (`Map::GetMapFileIdx @0xa70d8` = `[gctx+0x94]+0xa`, the scene
  // map-record byte 3, `ldrb [r1,#3] @0xab458`): `RoP4GameSession.enterMap`
  // writes `mapsById.get(mapId).mapFile` here on every map entry (the boot
  // maps carry it at boot.js:639), so `SetEachSituSwitch @0x93578`'s
  // per-map bit lands on the same index the native `CheckSituSwOn @0x935d4`
  // (via `Scene::ObjectAutoSet @0xa7c0c`) reads back live. Maps without a
  // staged `mapFile` (synthetic test banks) keep the previous value.
  if (!Number.isInteger(state.heroChar)) state.heroChar = 0;
  // [p4-H10] V2-D1/V2-A2: the KGame record (gd+0x1890 play-time u64 + gd+0x192E
  // id-36/all-clear side byte). PERSISTED per-slot by `FS_SaveSGameData @0x8ef00`
  // (the misnamed KGame save side the V2 audit called UNKNOWN), restored by
  // `FS_LoadKGameData @0x8f820`. Rides the run checkpoint `kgame4` lane.
  if (!state.kgame4 || typeof state.kgame4 !== 'object') state.kgame4 = null;
  if (state.kgame4 === null) state.kgame4 = createRoP4KGame();
  if (!Number.isFinite(state.kgame4.playTimeMs) || state.kgame4.playTimeMs < 0) state.kgame4.playTimeMs = 0;
  if (!Number.isInteger(state.kgame4.allClear192E)) state.kgame4.allClear192E = 0;
  // [p4-H10] V2-C1: `SelSaveSlotFrame::isSaveAbleSlot @0xc84d8` gates slots 1/2
  // on `GetBuyItem(gd, 0, slot-1) @0x91404` = `gd+0x1845` bit (slot-1) (the Cash
  // record `+0x00` buy byte — fsrecord §3, writer UNKNOWN, cash-file-only). This
  // byte is the run-only mirror of that bit bank (never in the checkpoint, like
  // `buyItems`); default 0 = slots 1/2 locked until a purchase sets them.
  if (!Number.isInteger(state.buyFlagCash4)) state.buyFlagCash4 = 0;
  // [rop4-parity-saves] `gd+0x1846` (Cash record byte 1, `GetBuyItem id 1 @0x91464`): the two "bonus item
  // granted" flags `CheckCollectBonus @0x92d4c/@0x92de0` / `InsertBonusItemInInventory @0x916f8/@0x91758` stamp
  // (src/game/rop4/bonus4.js). Run-only mirror like `buyFlagCash4`; persisted by the Cash satellite record.
  if (!Number.isInteger(state.buyBonus4)) state.buyBonus4 = 0;
  // `gd+0x58..0x5c`: the five Timeline tab switches (`SetSwitchTimeCharOn @0x9019c`, written by op28's tail).
  if (!Array.isArray(state.timeSwitches4) || state.timeSwitches4.length !== 5) state.timeSwitches4 = [0, 0, 0, 0, 0];
  // [p4-H10] V2-A4: `GameFrame::SetSituDraw @0x93e1c` [gf+0xcc]/+0xd0 latch,
  // armed at scene load by `Scene::ObjectAutoSet @0xa7ba0` (`bl @0xa7ba0
  // @0xab570`) tail-calling `GameData::CheckSituSwOn @0x935d4` →
  // `GetEachSituSwitch(gd+0x376, GetMapFileIdx() @0xa70d8) @0x90aa8`. The VM
  // banks the derived draw gate (the per-object render application is the
  // scene-object surface). Default 0.
  if (!Number.isInteger(state.situDrawOn4)) state.situDrawOn4 = 0;
  // [gd+0] hero byte (`GameData::SetHeroChar @0x901d8` `strb r1,[r5]`, op28
  // tail `@0x8b51c`). PERSISTED: DGame record +0x02 round-trips it exactly
  // (save `ldrb ip,[gd] @0x8ebb8; strb ip,[rec,#2] @0x8ebc4`, load
  // `strb r2,[gd] @0x8d9bc`) — the checkpoint carries the `heroChar` lane.
  if (!Number.isInteger(state.useDataChar)) state.useDataChar = 0;
  return state;
}

function requireSwitchId(id, label) {
  if (!Number.isInteger(id) || id < 0 || id >= ROP4_SWITCH_ID_CAP) {
    throw new RangeError(`rop4 ${label}: id ${id} outside 0..${ROP4_SWITCH_ID_CAP - 1} (native capacity unaudited)`);
  }
  return id;
}

function bitGet(bank, id) {
  return ((bank[id >> 3] ?? 0) >>> (id & 7)) & 1;
}

function bitSet(bank, id, value) {
  const index = id >> 3;
  const mask = 1 << (id & 7);
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = value === 1 ? (bank[index] | mask) & 0xff : (bank[index] & ~mask) & 0xff;
}

/**
 * 2-bit field access for the select bank (`Get2BitSwitch @0x8fe70`:
 * byte `bank[idx>>2]`, shift `2*(3-(idx&3))`, value `& 3`).
 */
function field2Get(bank, id) {
  return (((bank[id >> 2] ?? 0) >>> (2 * (3 - (id & 3)))) & 3);
}

function field2Set(bank, id, value) {
  const index = id >> 2;
  const shift = 2 * (3 - (id & 3));
  for (let i = bank.length; i <= index; i += 1) bank[i] = 0;
  bank[index] = ((bank[index] & ~(3 << shift)) | ((value & 3) << shift)) & 0xff;
}

/** Cond-10 bank read (2-bit field, true values compare == 1 at @0x8bd9c). */
export function getSwitchSelect4(state, id) {
  requireSwitchId(id, 'select');
  return field2Get(state.selectBytes4, id);
}

/**
 * Cond-10 bank write. Values are 0..3 (MakeSelectedData clears 1 -> 2,
 * OkKey latches 1); out-of-range values throw rather than truncate a
 * neighbouring field. The native `< 0x190` drop (@0x90a10) is replicated
 * by the VM call site, not here.
 */
export function setSwitchSelect4(state, id, value) {
  requireSwitchId(id, 'select');
  if (!Number.isInteger(value) || value < 0 || value > 3) {
    throw new RangeError(`rop4 select: value ${value} outside 0..3 (2-bit field)`);
  }
  field2Set(state.selectBytes4, id, value);
}

/** Cond-11 bank read (1-bit LSB-first, verified vs `@0x8fefc`: shift `id&7`). */
export function getSwitchSitu4(state, id) {
  requireSwitchId(id, 'situ');
  return bitGet(state.situBytes4, id);
}

/** Cond-11 bank write (same LSB-first packing as the read). */
export function setSwitchSitu4(state, id, value) {
  requireSwitchId(id, 'situ');
  bitSet(state.situBytes4, id, value);
}

/** Op33 menu-flag write (gd+0x1878/0x1879/0x187a; the SelectMenu gating bytes). */
export function setMenuFlags4(state, values) {
  if (!Array.isArray(values) || values.length !== 3) {
    throw new TypeError('rop4 menuFlags: expected a 3-tuple');
  }
  for (const value of values) {
    if (value !== 0 && value !== 1) {
      throw new RangeError(`rop4 menuFlags: value ${value} outside {0,1}`);
    }
  }
  state.menuFlags4 = [...values];
}

/** Op33 menu-flag read (copy; index 0 -> gd+0x1878). */
export function getMenuFlags4(state) {
  return [...state.menuFlags4];
}

/**
 * Native guard for the op112 writer (`cmp r1,#0x513; bxgt lr @0x9043c-44` in
 * `SetBitSwitch(gd+0x5d) @0x90434`): ids above 0x513 never reach the bit
 * write (silent return). Corpus domain is 16..1229 with zero -1 sites, so
 * the VM halts above the guard instead of emulating the drop.
 */
export const ROP4_EVENT_SWITCH_GUARD = 0x513;

/**
 * Extent of the EVENT bank: `GetSwitchEvent @0x90428` reads `GetBitSwitch(gd+0x5d, id)` and the
 * ending bank `GetSwitchEnd @0x90458` starts at gd+0x100 (`add r1,r0,#0x100 @0x90460`), so the
 * event bank is the 0xa3 bytes in between (ids 0..1303 = `eventBytes`). Unlike the writer guard
 * above, the READER has no guard: cond 3 ids from 1304 read the ending bank raw (switchEventBit4).
 */
export const ROP4_EVENT_BANK_BYTES = 0xa3;

/**
 * Native guard for the op110 writer (`cmp r1,#8; ble @0x903c8`): signed
 * ids above 8 never reach `Set2BitSwitch` (silent return). Corpus domain
 * is 0..8, so the VM halts above the guard instead of emulating the drop.
 */
export const ROP4_CHAR_SWITCH_GUARD = 8;

function requireCharSwitchId(id) {
  requireSwitchId(id, 'charSwitch');
  if (id > ROP4_CHAR_SWITCH_GUARD) {
    throw new RangeError(`rop4 charSwitch: id ${id} above the native <= 8 writer guard (@0x903c8)`);
  }
  return id;
}

/** Cond-1 bank read (2-bit MSB-first field at gd+2 via `@0x90244`). */
export function getSwitchChar4(state, id) {
  requireSwitchId(id, 'charSwitch');
  return field2Get(state.charBytes4, id);
}

/** Op110 bank write (same MSB-first packing; the `<= 8` guard lives here). */
export function setSwitchChar4(state, id, value) {
  requireCharSwitchId(id);
  if (!Number.isInteger(value) || value < 0 || value > 3) {
    throw new RangeError(`rop4 charSwitch: value ${value} outside 0..3 (2-bit field)`);
  }
  field2Set(state.charBytes4, id, value);
}

/** Op110 mirror-bank read (2-bit MSB-first field at gd+0x50 via `@0x90260`). */
export function getSwitchCharMirror4(state, id) {
  requireSwitchId(id, 'charSwitchMirror');
  return field2Get(state.charMirrorBytes4, id);
}

/** Op110 mirror-bank write (unsigned `bxgt lr` drop above 8 at `@0x903ac`). */
export function setSwitchCharMirror4(state, id, value) {
  requireSwitchId(id, 'charSwitchMirror');
  if (id > ROP4_CHAR_SWITCH_GUARD) {
    throw new RangeError(`rop4 charSwitchMirror: id ${id} above the native <= 8 writer guard (@0x903ac)`);
  }
  if (!Number.isInteger(value) || value < 0 || value > 3) {
    throw new RangeError(`rop4 charSwitchMirror: value ${value} outside 0..3 (2-bit field)`);
  }
  field2Set(state.charMirrorBytes4, id, value);
}

/**
 * Pass-char bank (2-bit MSB-first field at gd+5 via
 * `GameData::GetSwitchPassChar @0x90034` = `Get2BitSwitch(gd+5, id)`
 * `@0x8fe70`). Writer: op37's `@0x900bc` arm (`BitSet @0x8fea8(obj, obj+5,
 * t0, flag)` — unconditional on every op37 dispatch). SOLE script reader:
 * op13's `SetCursorType @0x888ac` arm, which calls
 * `GetCountEnableChar(gd, 0) @0x9027c` (the sole r1=0 caller binary-wide)
 * and keeps ids 0..8 with a nonzero field, minus the heroChar id
 * (`cmp r3,[gd+0] @0x902a8` skip). Same `<= 8` id shape as the charSwitch
 * guard (op37 corpus t0 is 0..7; op13 reads 0..8); above-8 writes halt
 * rather than corrupt neighbour bytes (the cond-1 negative-id precedent).
 * PERSISTED natively by the DGame +0x58 len-3 lane (gd+0x05/06/07, save
 * `@0x8ece8-ff`, load `@0x8db08-1c`) — the checkpoint carries the
 * `passCharBytes4` lane (H1 `passchar-save-lane-dropped`).
 */
export function getSwitchPassChar4(state, id) {
  requireSwitchId(id, 'passChar');
  return field2Get(state.passCharBytes4, id);
}

/** Op37 bank write (same MSB-first packing; above-8 halts: port guard —
 * native BitSet has no guard and would write neighbour bytes, unmodelled;
 * op13 reads ids 0..8, corpus writes are 0..7, so it never fires). */
export function setSwitchPassChar4(state, id, value) {
  requireSwitchId(id, 'passChar');
  if (id > ROP4_CHAR_SWITCH_GUARD) {
    throw new RangeError(`rop4 passChar: id ${id} above the native <= 8 reader guard (op13 scans 0..8 @0x902ec)`);
  }
  if (!Number.isInteger(value) || value < 0 || value > 3) {
    throw new RangeError(`rop4 passChar: value ${value} outside 0..3 (2-bit field)`);
  }
  field2Set(state.passCharBytes4, id, value);
}

/** Cond-7 bank read (2-bit MSB-first field at gd+0x10b via `@0x90474`). */
export function getSwitchKeyword4(state, id) {
  requireSwitchId(id, 'keywordSwitch');
  if (id > ROP4_KEYWORD_SWITCH_GUARD) {
    throw new RangeError(`rop4 keywordSwitch: id ${id} above the native <= 199 writer guard (@0x90494)`);
  }
  return field2Get(state.keywordBytes4, id);
}

/** Op114 bank write (same MSB-first packing; the `<= 199` guard lives here). */
export function setSwitchKeyword4(state, id, value) {
  requireSwitchId(id, 'keywordSwitch');
  if (id > ROP4_KEYWORD_SWITCH_GUARD) {
    throw new RangeError(`rop4 keywordSwitch: id ${id} above the native <= 199 writer guard (@0x90494)`);
  }
  if (!Number.isInteger(value) || value < 0 || value > 3) {
    throw new RangeError(`rop4 keywordSwitch: value ${value} outside 0..3 (2-bit field)`);
  }
  field2Set(state.keywordBytes4, id, value);
}

function requireParamCell(id) {
  if (!Number.isInteger(id) || id < 0 || id >= ROP4_PARAM_CELL_COUNT) {
    throw new RangeError(`rop4 param: id ${id} outside 0..${ROP4_PARAM_CELL_COUNT - 1} (15-cell save extent @0x909a4, loader r2=#0xf)`);
  }
  return id;
}

/** Cond-8 bank read (s8 cell at g90+0x2fa+id via `@0x909a4`). */
export function getParamValue4(state, id) {
  requireParamCell(id);
  const raw = state.paramBytes4[id] ?? 0;
  return raw >= 0x80 ? raw - 256 : raw;
}

/** Cond-8 bank write (script writers: op116 `SetParamValue`, op60 cell 0; load/minigame seam). */
export function setParamValue4(state, id, value) {
  requireParamCell(id);
  if (!Number.isInteger(value) || value < -128 || value > 127) {
    throw new RangeError(`rop4 param: value ${value} outside s8 (-128..127)`);
  }
  state.paramBytes4[id] = value;
}

/** Op117 bank read (2-bit MSB-first field at gd+0x2ce via `@0x908d0`). */
export function getSwitchProfile4(state, id) {
  requireSwitchId(id, 'profileSwitch');
  if (id > ROP4_PROFILE_SWITCH_GUARD) {
    throw new RangeError(`rop4 profileSwitch: id ${id} above the native <= 0x59 writer guard (@0x90984)`);
  }
  return field2Get(state.profileBytes4, id);
}

/** Op117 bank write (same MSB-first packing; the `<= 0x59` guard lives here). */
export function setSwitchProfile4(state, id, value) {
  requireSwitchId(id, 'profileSwitch');
  if (id > ROP4_PROFILE_SWITCH_GUARD) {
    throw new RangeError(`rop4 profileSwitch: id ${id} above the native <= 0x59 writer guard (@0x90984)`);
  }
  if (!Number.isInteger(value) || value < 0 || value > 3) {
    throw new RangeError(`rop4 profileSwitch: value ${value} outside 0..3 (2-bit field)`);
  }
  field2Set(state.profileBytes4, id, value);
}

/**
 * Native per-lane show/state/exist geometry for the SetObjScript family
 * (`EventMgr::SetObjScript @0x884d8`): stride and guard per persistence
 * base (`bit = mapSlot*stride + recIndex` natively; the port keys by the id
 * operand — see the objSwitch4 bank note). `exclusive: true` means the
 * guard is `<` (`<0xe10`, `<0x384`), else `<=`.
 */
export const ROP4_OBJ_SWITCH_LANES = Object.freeze({
  0x38d: Object.freeze({ stride: 20, guard: 0xe10, exclusive: true }), // colAni show
  0xc59: Object.freeze({ stride: 10, guard: 0x707, exclusive: false }), // ncol show
  0x10c0: Object.freeze({ stride: 5, guard: 0x384, exclusive: true }), // par show
  0x1131: Object.freeze({ stride: 40, guard: 0x1c1f, exclusive: false }), // zone show
  0x14b6: Object.freeze({ stride: 10, guard: 0x707, exclusive: false }), // door state
  0x1598: Object.freeze({ stride: 10, guard: 0x707, exclusive: false }), // door exist
});

/** Native per-lane mot-nibble geometry for op50 (same keying caveat). */
export const ROP4_OBJ_MOTION_LANES = Object.freeze({
  0x550: Object.freeze({ stride: 20, guard: 0xe10, exclusive: true }), // colAni mot
  0xd3b: Object.freeze({ stride: 10, guard: 0x707, exclusive: false }), // ncol mot
});

function objKey4(base, bit) {
  return `0x${base.toString(16)}:${bit}`;
}

/** Native guard test for one object lane (silent native drop -> false). */
export function objLaneOpen4(lanes, base, bit) {
  const lane = lanes[base];
  if (lane === undefined) return false;
  return lane.exclusive ? bit < lane.guard : bit <= lane.guard;
}

/**
 * Compact New-Game marker for `FS_InitDGameData @0x8f8e8`:
 * `memset(gd + 0x38d, 0xff, 0x1c3)` (`@0x8fa88-0x8faa0`) turns EVERY colAni show
 * bit (lane base 0x38d, 450 bytes / 0xe10 bits) ON — unlike Phase A
 * `GameData::InitGameData @0x93810`, which initialises the same lane to 0x00.
 * The marker lives inside the existing `objSwitch4` Map (already carried by
 * DGame / SlotEvent / cloneGameState) so `ROP4_SAVED_LANES` gains no key and
 * every explicit script write still wins: `getObjSwitch4` checks the real
 * `0x38d:<bit>` entry first and only then this lane default.
 */
export const ROP4_COLANI_DEFAULT_ON_KEY = '0x38d:*';

/** Object show/state/exist bit read (explicit script write, then the New-Game
 *  colAni lane default, then the InitGameData lane defaults). */
export function getObjSwitch4(state, base, bit) {
  const stored = state.objSwitch4.get(objKey4(base, bit));
  if (stored !== undefined) return stored;
  if (base === 0x38d && state.objSwitch4.get(ROP4_COLANI_DEFAULT_ON_KEY) === 1) return 1;
  return ROP4_OBJ_LANE_DEFAULT_ON.has(base) ? 1 : 0;
}

/** `GameData::InitGameData @0x93810` memsets these lanes to 0xff (@0x93a14 ncolAni show,
 *  @0x93a4c par show, @0x93a5c zone show, @0x93a8c door exist) and the rest to 0: new-game
 *  objects of those kinds are SHOWN / EXISTING until a script hides them; colAni show (0x38d)
 *  and the door state (0x14b6) start 0. Phase B (`FS_InitDGameData @0x8f8e8`, the New Game
 *  path) re-memsets colAni show to 0xff — `initNewGame4` records that with
 *  `ROP4_COLANI_DEFAULT_ON_KEY` (NOT by changing this InitGameData-parity set: the
 *  objset vectors replay `extendRoP4State(game)` alone and require 0x38d = 0). */
export const ROP4_OBJ_LANE_DEFAULT_ON = Object.freeze(new Set([0xc59, 0x10c0, 0x1131, 0x1598]));

/** Object show/state/exist bit write (`SetBitSwitch @0x8ff2c`: stored (v==1)?1:0). */
export function setObjSwitch4(state, base, bit, value) {
  state.objSwitch4.set(objKey4(base, bit), value === 1 ? 1 : 0);
}

/** Object mot-nibble read (0 when never written). */
export function getObjMotion4(state, base, bit) {
  return state.objMotion4.get(objKey4(base, bit)) ?? 0;
}

/** Object mot-nibble write (the +0x16 value = motA, 4-bit field 0..15). */
export function setObjMotion4(state, base, bit, value) {
  if (!Number.isInteger(value) || value < 0 || value > 15) {
    throw new RangeError(`rop4 objMotion: value ${value} outside 0..15 (4-bit nibble)`);
  }
  state.objMotion4.set(objKey4(base, bit), value);
}

/** Situ-B bank read (1-bit LSB-first at gd+0x376 via `@0x8ff2c`). */
export function getSwitchSituB4(state, id) {
  requireSwitchId(id, 'situB');
  return bitGet(state.situBBytes4, id);
}

/** Situ-B bank write (same LSB-first packing as the read). */
export function setSwitchSituB4(state, id, value) {
  requireSwitchId(id, 'situB');
  bitSet(state.situBBytes4, id, value);
}

/**
 * [p4-H10] V2-C1 `SelSaveSlotFrame::isSaveAbleSlot @0xc84d8` — native slot
 * gate. slot 0 → true unconditionally (`mov r0,#1 @0xc8528`, `cmp r1,#0
 * @0xc84dc`); slot 1/2 → true iff `GetBuyItem(gd, 0, slot-1) @0x91404` reads 1
 * (`@0xc8510 bl`, `@0xc8514 lsl #0x18 / @0xc8518 cmp #0x1000000`,
 * `moveq #1 / movne #0 @0xc851c/@0xc8520`) — the Cash `gd+0x1845` bit
 * (slot-1), mirrored in-port by `state.buyFlagCash4` (run-only, cash-file-only
 * like `buyItems` → no writer → default locked, exactly like a device with no
 * purchase); slot > 2 → false (`mov r0,#0 @0xc84f4`, `cmp r1,#2 / ble
 * @0xc84ec`). Never clamps out-of-trio slots (throw on the caller's side; the
 * native simply returns 0 for slot>2 which the picker maps to "not saveable").
 */
export function isSaveAbleSlot4(state, slot) {
  if (!Number.isInteger(slot) || slot < 0) return false; // native returns 0 (r0 never set to 1)
  if (slot === 0) return true; // @0xc8528
  if (slot > 2) return false; // @0xc84f4 cmp r1,#2 / ble @0xc84ec fall-through
  // @0xc8500 sub r2, slot-1 ; @0xc8504 mov r1,#0 ; @0xc8510 GetBuyItem ->
  // GetBitSwitch(gd+0x1845, slot-1) @0x9143c/@0x8fefc -> field == 1 (@0xc8518).
  return (((state.buyFlagCash4 ?? 0) >>> (slot - 1)) & 1) === 1;
}

/**
 * [p4-H10] V2-A4 `GameData::CheckSituSwOn @0x935d4` — the situ-B consumer.
 * `@0x935f4 bl GetMapFileIdx @0xa70d8` (`[gctx+0x94]+0xa`, in-port the current
 * scene's `state.situSelect4`) → `@0x93604 bl GetEachSituSwitch @0x90aa8` =
 * `GetBitSwitch(gd+0x376, idx)` (the situ-B bit at the map-file index) → tail
 * `@0x93614 b GameFrame::SetSituDraw @0x93e1c` (the object auto-DRAW latch).
 * Returns the 1-bit gate (0/1). Driven once per `Scene::LoadScene`
 * (`bl @0xa7ba0 @0xab570` → `b @0x935d4 @0xa7c0c`).
 */
export function checkSituSwOn4(state) {
  const idx = state.situSelect4 & 0xff; // GetMapFileIdx is a byte `ldrb [r3,#0xa] @0xa70ec`
  return getSwitchSituB4(state, idx);
}
