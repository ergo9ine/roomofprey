/** RoP6 (회색도시 2) costume economy, settled end to end from pack-6 bytes.
 *
 * Round 4 refused the `costume` seam ("no offline form, server verdict"). The
 * refusal was half right: the op246/247 PARK releases LOCALLY (vm.js
 * ROP6_VM_WAITS.costume = resolveNet — EndScript strb @0x1486c4; P6-X H4
 * refresh of this file's round-5 wording), but the PURCHASE GRANT has no
 * offline writer: SetCosBuyState's callers are the NetCB/InitServerListData
 * lanes (T-gate2 §1b). The ECONOMY is local and its screen ships — it is the
 * CharacterMenu form (id 20, `forms.js` registry row 20). Every fact below is
 * re-derived from
 * `.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32` (P6-S,
 * arrows re-read P6-X); no pack-5 address is trusted, and no pack-4 costume
 * model was read. What it lists / what a selection does / where it is stored:
 *
 *  WHAT IT LISTS — two parts per character, cycled through a 200-wide slot
 *  band per part:
 *   - `GameSwitch::GetCosData(int i, char a, char what) @0x151eb9`:
 *     `what(=r3) uxtb <= 2` @0x151eda-0x151edc; a == -1 or i < 0 -> -1
 *     (@0x151eb8-0x151ed0 — the sub/19/rsbs/adc sign test READ THROUGH the
 *     remap, trap #1); array index = `a + i*2` (@0x151ede `add.w r1,r2,r1,lsl#1`);
 *     what==0 -> wear[a+2i]; what==1 -> buy[a+2i], falling back to wear when
 *     the buy entry is -1 (@0x151ef2-0x151ef8: `ldr r0,[buy,idx]; adds r3,r0,#1;
 *     bne return r0` else load wear @0x151efa); what==2 -> 0 (@0x151ee8).
 *   - ownership per (char, part, slot): `GetCosBuyState(i, a, s) @0x152090`
 *     = `Get2BitSwitch(gs+0x344, 400*i + 200*a + s)` — the multipliers are
 *     literal: `movs r4,#0xc8 (200)` @0x152092, `mov.w r4,#0x190 (400)`
 *     @0x152098, base `add.w r1,r0,#0x344` @0x1520a0, reader tail `b.w
 *     #0x150204` @0x1520a8. 2-bit states 0..3; `InitCosBuyableData @0x151f88`
 *     loops `movw r6,#0x2710 (10000)` entries @0x151f94 = 25 chars x 400 bits.
 *   - the UI lanes are named in `.dynsym` on form 20:
 *     `cBaseFormCharacterMenu__m_pnlCostume_HeadArea__OnKeypress` (+ veneer
 *     @0x10fdb5, real body `CharacterMenu::m_pnlCostume_HeadArea__OnKeypress
 *     @0x182e85`), `..._BodyArea__OnKeypress @0x182db9`,
 *     `m_sgCostume_Head_LeftBtn__OnAction @0x180c44 / _RightBtn @0x180c24 /
 *     Body_Left @0x180c34 / Body_Right @0x180c14` — the P6-X re-read settles
 *     what each DOES: all four are 16-byte bodies pointing at the part's
 *     SpriteGroup (`add r0,this,#0x450(head)/#0x4b0(body); adds #0xc`) and
 *     tail-calling `UIHelper_ScrollContainer::SetAlignTargetValue_PrevItem
 *     @0x19e548` (the Left handlers @0x180c34/@0x180c44) or
 *     `..._NextItem @0x19e560` (the Right handlers @0x180c14/@0x180c24) —
 *     Left DECREASES, Right INCREASES the scroll window, byte-proven;
 *     `m_sgCostume_DefaultBtn__OnAction @0x183a65` (walks BOTH slot vectors
 *     [this+0x444/0x448] and [this+0x450/0x454] for the entry whose
 *     `slot+0x34 == 0` @0x183a8e-0x183ad6 = costume index 0 = the default),
 *     `m_sgCharacterList_LeftBtn/RightBtn__OnAction` (veneers @0x10fe2d/
 *     @0x10fe39) for the character column. The blob carries NO names
 *     (`cflUiElement::GetLinkedElementName @0x10f31c` is a `movs r0,#0;
 *     bx lr` stub), so member<->id16 binding is proven HERE ONLY by geometry
 *     + kind + handler bodies (see ROP6_COS_ROLES), and WHICH control of a
 *     same-rect pair is wired to which handler is SETTLED P6-AD (binder.js
 *     `ROP6_COS_ARROW_JOIN`): the pair cells carry their OWN name at
 *     rec+0x10 (pool = gameui 0.bin + u32@4 = +12, `LoadInfo @0x1b4d4e`;
 *     `[el+0x34] = pool + v` @0x1b825e-@0x1b8272) — @0x1fa8
 *     `m_pnlTouch_Costume_Head_LeftBtn` / @0x1fc8 `..._RightBtn`, @0x2068 /
 *     @0x2088 Body, @0x2a60 / @0x2a80 CharacterList — and the sprite twins
 *     bind id2 OnAction (members +0x130/+0x134, thunks 0x10fd91/0x10fd9d;
 *     Body +0x16c/+0x170 = 0x10fdcd/0x10fdd9; CharList +0x1ac/+0x1b0 =
 *     0x10fe2d/0x10fe39; bind sites @0x12208c..@0x1221a4 in
 *     cBaseFormCharacterMenu::OnConstruct @0x121144), while the char-list
 *     TOUCH panels bind further through `CharacterMenu::OnConstruct
 *     @0x180f70` (@0x180f96/@0x180faa, id1) to
 *     `OnTouchEvt_CharacterList_LeftBtn @0x182710` / `..._RightBtn
 *     @0x182744`. A pair tap resolves to the later-drawn cell (reverse z
 *     @0x1bd131) and that cell's NAME carries the direction. The X-round
 *     "blob carries no names" note was the PARENT-LINK lane only
 *     (`GetLinkedElementName @0x10f31c` stub is cflUiElement's; SpriteGroup
 *     overrides it at @0x1b852c — rec+0x28 is the parent, not the member).
 *
 *  WHAT A SELECTION DOES — `SetCosData(i, a, cos, v, mode) @0x1520ac`
 *  (5th arg via stack @0x1520ca `ldrsb [sp,#0x18]`; 4th arg dead on every
 *  path, recorded raw):
 *   - mode==1 -> buy write: `str r7,[buy, (a+2i)*4]` @0x1520f2-0x1520fe
 *     (cos may be -1: that RESETS the override — `ReturnScriptCosData(i)
 *     @0x152121` calls it twice, parts 0 and 1, cos -1 @0x152121-0x152145);
 *   - mode==0 -> wear write GATED by ownership: `bl GetCosBuyState`
 *     @0x152106, `cmp r0,#1; ble` SKIP @0x15210a-0x15210c — equipping
 *     requires 2-bit state > 1, i.e. states 2/3 mean owned;
 *   - mode==2 -> no write @0x1520e8-0x1520ec; negative cos rejected per mode
 *     (@0x1520d6-0x1520e2: mode 0 needs cos >= 0, mode 1 allows -1).
 *   - script lanes: op244 `GameScript::ChangeScriptCos @0x14861d` calls
 *     SetCosData twice with mode 1 (buy) then snapshots the raw triple into
 *     the script record @ [this+0x18c]+0/4/8 (memcpy PLT @0x10e1d0, fwd 8);
 *     ops 246/247 first read `GetCosBuyState` @0x152090 into a var, then
 *     `AddExtraPop @0x18fd10` + `StartScriptNetwork @0x1484f8` — the PURCHASE
 *     leg is the server verdict the VM parks (frozen, `vm.js` case 246/247);
 *     offline the park releases with NO grant (P-gate d7051f7..4deef7c: 0 of
 *     1,501 blocks are truly network-bound; grants only ever land through
 *     `CharacterMenu::NetCB_BuyCostume @0x183785` writing `SetCosBuyState
 *     @0x151f54` -> `Set2BitSwitch @0x150238`, cited by the tail b.w
 *     @0x151f76). This module NEVER grants a purchase (no-auto-win): the
 *     host rule owner (P6-R) or a settled server reply decides; an equip of
 *     an unowned costume is `locked`, never silently allowed.
 *
 *  WHERE IT IS STORED — three regions, two persistence classes:
 *   - wear  i32[2*charCount] @GS+0x33c — fresh memset 0 @0x151e6a
 *     (`InitCosWearData @0x151e34`);
 *   - buy   i32[2*charCount] @GS+0x340 — fresh memset 0xff = -1 @0x151e72;
 *   - owned 2-bit @GS+0x344 (inline, 400 bits/char).
 *   `SaveCosData(ph buf, Pi off) @0x151da9` writes the lane: i32 charCount
 *   (`bl GetCharCnt @0x151618`) @0x151dbe-0x151dc6, then memcpy wear
 *   8*charCount bytes @0x151dd6-0x151ddc, then buy 8*charCount — total
 *   4 + 16*charCount, matching `GetUserCosDataSize @0x151e01`
 *   (`lsls #4; adds #4`). The lane is A-file sub-slot 7 (save.js
 *   `ROP6_A_SLOTS`, SaveAData tbb @0x19c684); `LoadCosData @0x15203d` mirrors
 *   it (InitCosWearData @0x15205c then two memcpys back). The OWNED table is
 *   NOT in any save lane (GetUserCosDataSize covers only wear+buy) — offline
 *   a session's grants die with the session, which is the engine's own
 *   behavior without the network. `encodeLane`/`decodeLane` below write and
 *   read the native layout byte-exactly.
 *
 *  THE CATALOGUE — the round-5 refusal `rop6-ui-cos-catalog-undecoded` is
 *  RETIRED by P6-AM: `cCostume_DataManager`'s costume.png parser is read to
 *  the end (`InitCostumeData @0x143199` opens the container,
 *  `LoadResourceData @0x144ff1` walks the {u32 28, u32 8} info + 28 inline
 *  model records; grammar, strides and every field byte-cited in
 *  `src/render/rop6/costume.js`). Per part the shipped bytes carry
 *  1..5 costumes (56 parts, 140 records, 2 hidden by flag==1 @0x1441a0) —
 *  the screen's LIST rows come from `__GetPartCostumeInfo_Common @0x144139`
 *  ({name = pool[rec+8], idx, rowSet = rec+0x10, rowCut = rec+0x14}) and
 *  each row's picture is `LoadImgSet(rowSet) @0x1a005c` -> image rowCut,
 *  built in `__InitCostumeSlotDataList @0x184b70/@0x184b7e`; the area tap is
 *  a POINT-SELECT of the row under the finger
 *  (`m_pnlCostume_HeadArea__OnKeypress @0x182e85`: type-0xa leg walks the
 *  window `[this+0x4b0..0x4b4]` (`UIHelper_ScrollContainer::GetDrawItemIndex
 *  @0x19cd58`: start/visible/end from position/target/item-size) and calls
 *  `__Proc_SelectedCostumeSlot @0x182c50`, which by the row state
 *  (mapping @0x1849b4-0x184af4: raw 0 -> 3, raw 1 -> 2, raw 2 -> 1/0):
 *   - state <= 1  -> `cCostumeModel::ChangeCostume(part, [slot+0x34], 1)`
 *     @0x182d7e/@0x182d88 — the live preview; persistence through the
 *     SetCosData lane @0x1520ac (the TAP writes wear directly; the CONFIRM
 *     popup rides request task 0xf — PopupCB_CostumeChangeEquip @0x1838ed,
 *     bl StartNetwork @0x1979ac @0x1839ae — answered by the bridge's
 *     offline /costume/wear; answerEquipQuestion drives it, round 10).
 *   - state 2     -> buy-question popup @0x182d22 (ShowPopup_Point @0x18f8d8,
 *     CB PopupCB_CostumeBuyQuestion @0x183841): YES sends task 23
 *     (shop/purchaseItem @0x1838d2/@0x1838dc), answered by the bridge at
 *     price 0, and the T23 leg grants SetCosBuyState(...,2) @0x199e58 —
 *     answerBuyQuestion drives it (round 10); the TAP alone still grants
 *     nothing (the pinned buy-question refusal below is now tap-scoped).
 *   - state 3     -> the tap stores the selection and returns (@0x182c90;
 *     no popup on a fresh state-3 row — the ShowPopup_OnlyText @0x18f980
 *     @0x182d18 fires on re-tapping the CURRENT row at state 0, and
 *     @0x183b30 is the Default button's change-to-default question, CB
 *     PopupCB_CostumeChangeDef @0x1839bd -> task 15 h=0/b=0; round 10).
 *
 * Pure: no canvas, no DOM, no VM import. Record: `.analysis/rop6/audit/S-touch.md`,
 * `.analysis/rop6/audit/AM-costume.md` (catalogue).
 * @module ui/rop6/costume
 */
import { rop6UiError } from './errors.js';
import { ROP6_ID_HIDDEN, ROP6_ID_SELF_HIT, ROP6_ID_TOUCHABLE_MASK } from './forms.js';
import { mountRoP6Screen, rop6ShownIdWord, rop6AbsoluteRects } from './screens.js';
import { rop6AdjustFormTree, rop6AnchorAdjustPanel, rop6CloneFormAdjusted, rop6ZoomScale100 } from './summary.js';
import { getRoP6Text } from '../core/tables.js';
import { showRoP6Popup, tapRoP6Popup } from './popup.js';
import { roP6CostumeRows, roP6CostumeLayerSet, roP6CostumeRestFrame, paintRoP6CostumePreview } from '../render/costume.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';

const policyOf = (opts) => (
  opts && (opts.patchPolicy != null || typeof opts.patchMode === 'string' || typeof opts.search === 'string')
    ? resolveRoP6PatchPolicy(opts)
    : null
);

export const ROP6_COSTUME_FORM = 20; // cBaseFormCharacterMenu / CharacterMenu (forms.js registry row 20)
export const ROP6_COSTUME_TABS = Object.freeze({ info: 0, costume: 1 });
export const ROP6_COSTUME_TAB_NAMES = Object.freeze({ 0: 'info', 1: 'costume' });
export const ROP6_COSTUME_CHAR_WIDTH = 129; // m_pnlTouch_CharacterBtn @10328 width in anchored Form 20
export const ROP6_COSTUME_SET07 = Object.freeze({
  infoTab: 21,
  costumeTab: 22,
  lockedChar: 25,
});
export const ROP6_COSTUME_DEFAULT_LABELS = Object.freeze({
  info: '인물정보',
  costume: '복장변경',
  lockedChar: '???',
});

/** Engine constants, each byte-cited above. */
export const ROP6_COS = Object.freeze({
  parts: Object.freeze({ 0: 'head', 1: 'body' }), // GetCosData uxtb<=2 @0x151eda; mode2->0 @0x151ee8
  slotPerChar: 2, // index a + i*2 @0x151ede
  ownedCharBits: 400, // mov.w #0x190 @0x152098
  ownedPartBits: 200, // movs #0xc8 @0x152092
  wearOff: 0x33c,
  buyOff: 0x340,
  ownedOff: 0x344, // base of Get2BitSwitch pool @0x1520a0
  ownGate: 2, // SetCosData mode0 requires GetCosBuyState > 1 @0x15210a
  freshWear: 0, // memset 0 @0x151e6a
  freshBuy: -1, // memset 0xff @0x151e72
  resetSentinel: -1, // ReturnScriptCosData writes -1 over both buy entries @0x15212c-0x152142
});

/** Role map over form 20's SHOWN-touchable controls (runtime view: Show clears
 *  bit15 @0x1ba4a0). id16 + authored rect from the shipped blob; each `cite`
 *  names the `.dynsym` handler that proves what the control DOES (P6-X: the
 *  arrow bodies resolve Prev @0x19e548 / Next @0x19e560 — see header). The
 *  same-rect pair identity is P6-AD's blob-name join (`dirs` below: the
 *  offset order is [Left, Right]; reverse-z makes the LATER cell — the
 *  Right one — win a pair tap). */
export const ROP6_COS_ROLES = Object.freeze([
  { role: 'head-area', offsets: [2312], id16: 38, part: 0, cite: 'm_pnlCostume_HeadArea__OnKeypress @0x182e85 (real) / veneer @0x10fdb5' },
  { role: 'body-area', offsets: [5136], id16: 53, part: 1, cite: 'm_pnlCostume_BodyArea__OnKeypress @0x182db9 (real) / veneer @0x10fdf1' },
  { role: 'head-arrows', offsets: [8104, 8136], id16: [58, 59], part: 0, dirs: ['prev', 'next'], cite: 'P6-AD: 8104=@0x1fa8 m_pnlTouch_Costume_Head_LeftBtn (twin +0x130 OnAction @0x180c44 -> Prev @0x19e548) / 8136=@0x1fc8 ..._RightBtn (+0x134 @0x180c24 -> Next @0x19e560); later cell wins = RIGHT' },
  { role: 'body-arrows', offsets: [8296, 8328], id16: [61, 62], part: 1, dirs: ['prev', 'next'], cite: 'P6-AD: 8296=@0x2068 ..._Body_LeftBtn (+0x16c @0x180c34 -> Prev) / 8328=@0x2088 ..._Body_RightBtn (+0x170 @0x180c14 -> Next); later cell wins = RIGHT' },
  { role: 'default', offsets: [8488], id16: 63, cite: 'm_sgCostume_DefaultBtn__OnAction @0x183a65 (walks both vectors for costumeIdx==0 @0x183a8e-0x183ad6)' },
  { role: 'char-arrows', offsets: [10848, 10880], id16: [82, 83], dirs: ['prev', 'next'], cite: 'P6-AD: 10848=@0x2a60 m_pnlTouch_CharacterList_LeftBtn -> OnTouchEvt_CharacterList_LeftBtn @0x182710 (bind @0x180f96) / 10880=@0x2a80 Right -> @0x182744 (@0x180faa); twins m_sgCharacterList_* members +0x1ac/+0x1b0' },
]);

export function createRoP6CostumeStore({ charCount = 1, theater = true } = {}) {
  if (!Number.isInteger(charCount) || charCount < 0) {
    throw rop6UiError('cos-char-count', `charCount ${String(charCount)} must be a non-negative integer`);
  }
  // Theater-device mode (round 10 step c): the T build stubs GetCosBuyState
  // to always-2 (T @0x1a2e44: `movs r0,#2; bx lr` = bytes 02 20 70 47,
  // verified in libmyst2.theater.5579f076.arm32), so every buy-state read
  // is owned and the unowned leg is dead. Default true = T behavior;
  // pass { theater: false } for the O pool semantics.
  const slots = ROP6_COS.slotPerChar * charCount;
  const wear = new Int32Array(slots).fill(ROP6_COS.freshWear); // GS+0x33c fresh memset 0
  const buy = new Int32Array(slots).fill(ROP6_COS.freshBuy); // GS+0x340 fresh memset -1
  const owned = new Uint8Array(slots * ROP6_COS.ownedPartBits); // GS+0x344 2-bit pool (flat 0..3)
  const store = {
    charCount,
    theater: theater === true,
    wear,
    buy,
    owned,
    /** GetCosData @0x151eb9, all four legs including the -1 error paths. */
    getCosData(i, a, what) {
      if (i < 0 || a === -1) return -1;
      if (a < 0 || a >= ROP6_COS.slotPerChar) return -1;
      const idx = a + i * ROP6_COS.slotPerChar;
      if (idx >= wear.length) return -1;
      const w = what >>> 0;
      if (w > 2) return -1;
      if (w === 2) return 0;
      if (w === 0) return wear[idx];
      const b = buy[idx];
      return b === -1 ? wear[idx] : b;
    },
    /** GetCosBuyState @0x152090: index 400*i + 200*a + s (the multipliers are
     *  literal `mov.w #0x190`/`movs #0xc8`); 2-bit state, out-of-pool reads 0.
     *  Theater-device mode: the T stub returns 2 for EVERY input (it ignores
     *  its args — no bounds check survives), so the unowned leg is dead. */
    getCosBuyState(i, a, s) {
      if (theater === true) return 2; // T @0x1a2e44: movs r0,#2; bx lr
      if (!Number.isInteger(i) || i < 0 || i >= charCount) return 0;
      if (!Number.isInteger(a) || a < 0 || a >= ROP6_COS.slotPerChar) return 0;
      if (!Number.isInteger(s) || s < 0 || s >= ROP6_COS.ownedPartBits) return 0;
      const k = i * ROP6_COS.ownedCharBits + a * ROP6_COS.ownedPartBits + s;
      return owned[k] & 3;
    },
    /** SetCosBuyState @0x151f54 (grant lane; host/verdict owner only — NEVER called by a tap here). */
    setCosBuyState(i, a, s, v) {
      if (!Number.isInteger(i) || i < 0 || i >= charCount
          || !Number.isInteger(a) || a < 0 || a >= ROP6_COS.slotPerChar
          || !Number.isInteger(s) || s < 0 || s >= ROP6_COS.ownedPartBits) {
        return `bad-cos-slot:${i}:${a}:${s}`;
      }
      const k = i * ROP6_COS.slotPerChar * ROP6_COS.ownedPartBits + a * ROP6_COS.ownedPartBits + s;
      owned[k] = v & 3;
      return null;
    },
    /** InitCosBuyableData phase 2 @0x151fdc-@0x152006 (round 10): for each
     *  character, SetCosBuyState(char, 0, 0, 2) @0x151ff0 and
     *  SetCosBuyState(char, 1, 0, 2) @0x152000 — costume 0 of each part is
     *  OWNED at boot (the constructor stays the raw alloc, all-zero, so the
     *  pinned fresh rows keep passing; the app/boot calls this verb — AO
     *  hunk — matching InitAllGameData @0x15366c -> InitAllCosData). */
    initCosBuyableData() {
      for (let i = 0; i < charCount; i += 1) {
        store.setCosBuyState(i, 0, 0, 2);
        store.setCosBuyState(i, 1, 0, 2);
      }
      return { seeded: charCount };
    },
    /** SetCosData @0x1520ac: mode 0 = gated wear equip, mode 1 = buy write
     *  (cos -1 allowed = reset), mode 2 = no-op. Returns what happened. */
    setCosData(i, a, cos, mode) {
      if (i < 0 || i >= charCount || a < 0 || a >= ROP6_COS.slotPerChar) {
        return { written: false, why: 'oob' };
      }
      const idx = a + i * ROP6_COS.slotPerChar;
      if (mode === 0) {
        if (cos < 0) return { written: false, why: 'cos-must-be-nonnegative' };
        const st = store.getCosBuyState(i, a, cos);
        if (st <= 1) return { written: false, why: 'locked', state: st }; // @0x15210a cmp #1; ble skip
        wear[idx] = cos;
        return { written: true, lane: 'wear', idx, cos };
      }
      if (mode === 1) {
        buy[idx] = cos; // @0x1520f6-0x1520fe
        return { written: true, lane: 'buy', idx, cos };
      }
      return { written: false, why: 'mode-2-noop' }; // @0x1520e8-0x1520ec
    },
    /** ReturnScriptCosData @0x152121: buy[2i] = buy[2i+1] = -1. */
    returnScriptCosData(i) {
      buy[i * 2] = ROP6_COS.resetSentinel;
      buy[i * 2 + 1] = ROP6_COS.resetSentinel;
      return true;
    },
    /** SaveCosData @0x151da9 byte-exact: i32 charCount + i32[2N] wear + i32[2N] buy. */
    encodeLane() {
      const out = new Uint8Array(4 + 16 * charCount);
      const dv = new DataView(out.buffer);
      dv.setInt32(0, charCount, true);
      for (let k = 0; k < wear.length; k += 1) dv.setInt32(4 + k * 4, wear[k], true);
      for (let k = 0; k < buy.length; k += 1) dv.setInt32(4 + wear.length * 4 + k * 4, buy[k], true);
      return out;
    },
    /** LoadCosData @0x15203d mirror: re-inits fresh, then copies back. */
    decodeLane(bytes) {
      if (!(bytes instanceof Uint8Array) || bytes.byteLength < 4) {
        return { refusal: `rop6-ui-cos-lane-short:0:${bytes ? bytes.byteLength : 0}` };
      }
      const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      const n = dv.getInt32(0, true);
      if (!Number.isInteger(n) || n < 0 || 4 + 16 * n > bytes.byteLength) {
        return { refusal: `rop6-ui-cos-lane-short:${n}:${bytes.byteLength}` };
      }
      wear.fill(ROP6_COS.freshWear);
      buy.fill(ROP6_COS.freshBuy);
      const copySlots = Math.min(n, charCount) * ROP6_COS.slotPerChar;
      const buyBase = 4 + 8 * n;
      for (let k = 0; k < copySlots; k += 1) wear[k] = dv.getInt32(4 + k * 4, true);
      for (let k = 0; k < copySlots; k += 1) buy[k] = dv.getInt32(buyBase + k * 4, true);
      return { charCount: n };
    },
  };
  return store;
}

/**
 * The ItemPriceInfo store (round 10) — `MakeCostumeInfo(char, count)
 * @0x14fabd` (frees rows[char] @0x14fac4-@0x14fadc, mallocs count*20
 * @0x14fae6-@0x14faec, counts[char] = count @0x14faf4-@0x14faf6),
 * `SetCostumeInfo(char, idx, localIdx, price, discount) @0x14fb01`
 * (NULL/negative/OOB all silently return @0x14fb08-@0x14fb16 — cbz @0x14fb08,
 * blt @0x14fb0c, bge @0x14fb16; gate C1: the row is 20 B: +0 = localIdx
 * bits[27:20] (ubfx @0x14fb1c), +4 = bits[19:12] (ubfx @0x14fb20),
 * +8 = bits[11:0] (lsl pair @0x14fb24/@0x14fb28, str @0x14fb3e), +0xc = price
 * @0x14fb4a, +0x10 = discount @0x14fb56), `GetCostumeInfo(char, b, c)
 * @0x14fb5c` (count<=0 returns NULL @0x14fb64/@0x14fb94; scans for
 * row+4==b AND row+8==c @0x14fb74-@0x14fb86 with NO early exit — the LAST
 * match wins). Fed ONLY by the T18 leg (costume_status.costume_items[]
 * @0x199a28-@0x199ab4; the bridge sends `[]`, so the store stays empty
 * and every lookup takes the slot-list NULL leg @0x184a5c-@0x184a60).
 */
export function createRoP6ItemPriceInfo() {
  const rows = new Map(); // char -> [{a, b, c, price, discount}]
  return {
    /** MakeCostumeInfo @0x14fabd: replace rows[char] with count empties. */
    make(char, count) {
      if (!Number.isInteger(char) || char < 0 || !Number.isInteger(count) || count < 0) return false;
      rows.set(char, Array.from({ length: count }, () => ({ a: 0, b: 0, c: 0, price: 0, discount: 0 })));
      return true;
    },
    /** SetCostumeInfo @0x14fb01: silent no-op unless rows[char] exists and 0 <= idx < count. */
    set(char, idx, localIdx, price, discount) {
      const list = rows.get(char);
      if (!list) return false; // cbz rows @0x14fb08
      if (!Number.isInteger(idx) || idx < 0 || idx >= list.length) return false; // blt @0x14fb0c / bge @0x14fb16
      const u = localIdx >>> 0;
      list[idx] = {
        a: (u >>> 20) & 0xff, // ubfx #0x14,#8 @0x14fb1c (gate C1)
        b: (u >>> 12) & 0xff, // ubfx #0xc,#8 @0x14fb20 (gate C1)
        c: u & 0xfff, // lsl pair @0x14fb24/@0x14fb28, str +8 @0x14fb3e (gate C1)
        price: price | 0,
        discount: discount | 0,
      };
      return true;
    },
    /** GetCostumeInfo @0x14fb5c: last row with b/c match, else null. */
    get(char, b, c) {
      const list = rows.get(char);
      if (!list || list.length === 0) return null; // ble/count<=0 @0x14fb64/@0x14fb94
      let found = null;
      for (const row of list) {
        if (row.b === b && row.c === c) found = row; // no early exit @0x14fb74-@0x14fb86
      }
      return found;
    },
    count(char) {
      const list = rows.get(char);
      return list ? list.length : 0;
    },
  };
}

/** Engine row-state mapping — `__SetCostumeSlotDataList @0x184901`: the raw
 *  2-bit GetCosBuyState value is RE-LABELLED for the UI in the trap-1 read
 *  legs (the `it ne` at @0x184b60 is not a mask): raw 1 -> 2 (@0x184a40-
 *  @0x184a4c+0x184ade...@0x184af0: the `cmp #1;beq` leg stores 2), raw != 1
 *  -> @0x1849b4 `cmp #2; beq` — raw 2 compares the costume idx against the
 *  CURRENT one (@0x184ae0 `cmp sl,r3` over [this+0x54c]) and stores 1 on
 *  equal / 0 else (@0x184ae4-@0x184af0), raw 0 -> 3 (@0x1849bc-@0x1849c0
 *  `cbz r0` leg stores 3), raw 3 keeps 0. <=1 equips (`bls` @0x182c8a),
 *  2 asks-to-buy, 3 is locked. */
export function roP6CosUiState(raw, isCurrent) {
  if (raw === 0) return 3;
  if (raw === 1) return 2;
  return raw === 2 && isCurrent ? 1 : 0;
}

/**
 * Mount the shipped CharacterMenu form as the COSTUME screen: the two part
 * bands, the arrow pairs, and the default button, all bound to a costume
 * store whose semantics replicate SetCosData/GetCosData byte-for-byte.
 * `tapCostume(x, y)` performs a REAL press+release through `mountRoP6Screen`
 * and reports the economy transition it published (never a throw for game
 * state: a locked costume comes back `{action:'locked'}`).
 * With a `catalog` (parseRoP6CostumeCatalog over the staged costume.png) the
 * listing and the area tap become the device's: real rows with names, real
 * row art (set/cut), point-select by row band (@0x182eb0/@0x182f1e). Without
 * one, listing() keeps the P6-X shape and the area tap cycles to the next
 * owned slot (the documented fallback — no bytes, no invention).
 */
const COSTUME_CTRL = Object.freeze({
  infoArea: 1764,
  headArea: 2312,
  bodyArea: 5136,
  headL: 8104,
  headR: 8136,
  slotTemplate: 8168,
  bodyL: 8296,
  bodyR: 8328,
  defaultBtn: 8488,
  cashShopBtn: 8520,
  charList: 10284,
  charBtnTemplate: 10328,
  charL: 10848,
  charR: 10880,
  infoTab: 10912,
  costumeTab: 10944,
  cancelBtn: 10976,
});

const COSTUME_MODE_ONLY_OFFSETS = new Set([
  COSTUME_CTRL.headArea, COSTUME_CTRL.bodyArea,
  COSTUME_CTRL.headL, COSTUME_CTRL.headR,
  COSTUME_CTRL.bodyL, COSTUME_CTRL.bodyR,
  COSTUME_CTRL.defaultBtn, COSTUME_CTRL.cashShopBtn,
]);

function buildPanelAdjustMap(form) {
  const out = new Map();
  const walk = (nodes, parentAbs) => {
    for (const node of nodes) {
      const align = node.tail ? node.tail.UNKNOWN_HEAD_U8_15 : 0;
      const raw = {
        x: rop6ZoomScale100(node.x), y: rop6ZoomScale100(node.y),
        w: rop6ZoomScale100(node.w), h: rop6ZoomScale100(node.h),
      };
      const isPanel = node.kindName === 'Panel' || node.kindName === 'DrawPanel' || node.kind === 9 || node.kind === 15;
      const rel = isPanel ? rop6AnchorAdjustPanel(raw, parentAbs, align) : { ...raw };
      const abs = { x: parentAbs.x + rel.x, y: parentAbs.y + rel.y, w: rel.w, h: rel.h };
      out.set(node.offset, { ...abs, align, r8: 0, r7: 0 });
      if (node.children && node.children.length) walk(node.children, abs);
    }
  };
  walk(form.children, { x: 0, y: 0, w: 1280, h: 768 });
  return out;
}

function adjustCostumeForm(form, formBytes) {
  const adj = formBytes ? rop6AdjustFormTree(form, formBytes) : buildPanelAdjustMap(form);
  const adjusted = rop6CloneFormAdjusted(form, adj);
  const byOff = new Map();
  const collect = (nodes) => {
    for (const n of nodes ?? []) {
      byOff.set(n.offset, n);
      if (n.children && n.children.length) collect(n.children);
    }
  };
  collect(adjusted.children);
  adjusted.regOrder = form.regOrder.map((c) => byOff.get(c.offset) ?? c);
  return adjusted;
}

function readCostumeSet07String(tables, row, fallback) {
  const s7 = tables?.sheets?.SET_07;
  if (!s7 || !s7.rows || row < 0 || row >= s7.count) return fallback;
  const dv = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  const text = getRoP6Text(tables, dv.getUint32(row * s7.stride, true));
  return text || fallback;
}

function decodeCostumeLabels(tables) {
  return {
    tabLabels: Object.freeze({
      info: readCostumeSet07String(tables, ROP6_COSTUME_SET07.infoTab, ROP6_COSTUME_DEFAULT_LABELS.info),
      costume: readCostumeSet07String(tables, ROP6_COSTUME_SET07.costumeTab, ROP6_COSTUME_DEFAULT_LABELS.costume),
    }),
    lockedCharLabel: readCostumeSet07String(tables, ROP6_COSTUME_SET07.lockedChar, ROP6_COSTUME_DEFAULT_LABELS.lockedChar),
  };
}

function decodeCostumeTables(tables) {
  if (!tables || !tables.sheets || !tables.sheets.SET_13 || !tables.sheets.SET_14) return null;
  const s13 = tables.sheets.SET_13;
  const dv13 = new DataView(s13.rows.buffer, s13.rows.byteOffset, s13.rows.byteLength);
  const characters = [];
  for (let i = 0; i < s13.count; i += 1) {
    const b = i * s13.stride;
    const sortOrder = s13.stride >= 6 ? dv13.getInt16(b + 4, true) : i;
    characters.push({ idx: i, sortOrder, name: getRoP6Text(tables, dv13.getUint32(b, true)) });
  }
  const s14 = tables.sheets.SET_14;
  const dv14 = new DataView(s14.rows.buffer, s14.rows.byteOffset, s14.rows.byteLength);
  const infoByChar = new Map();
  for (let i = 0; i < s14.count; i += 1) {
    const b = i * s14.stride;
    const charIdx = dv14.getInt16(b, true);
    const entry = {
      idx: i,
      charIdx,
      episode: dv14.getInt16(b + 2, true),
      title: getRoP6Text(tables, dv14.getUint32(b + 4, true)),
      detail: getRoP6Text(tables, dv14.getUint32(b + 8, true)),
    };
    const arr = infoByChar.get(charIdx);
    if (arr) arr.push(entry);
    else infoByChar.set(charIdx, [entry]);
  }
  return { characters, infoByChar };
}

function costumeIdWordForMode(control, getMode) {
  if (control.offset === COSTUME_CTRL.slotTemplate || control.offset === COSTUME_CTRL.charBtnTemplate) {
    return ((control.idWord >>> 0) | ROP6_ID_HIDDEN) >>> 0;
  }
  const shownWord = rop6ShownIdWord(control);
  if (control.offset === COSTUME_CTRL.infoArea) {
    return getMode() === 0 ? shownWord : (shownWord | ROP6_ID_HIDDEN) >>> 0;
  }
  if (COSTUME_MODE_ONLY_OFFSETS.has(control.offset)) {
    return getMode() === 1 ? shownWord : (shownWord | ROP6_ID_HIDDEN) >>> 0;
  }
  return shownWord;
}

function normalizeCostumeMode(mode) {
  if (mode === 0 || mode === 'info') return 0;
  if (mode === 1 || mode === 'costume' || mode === undefined || mode === null) return 1;
  throw rop6UiError('costume-bad-mode', `costume mode must be 0|1|'info'|'costume', got ${String(mode)}`);
}

function calcProfileRatePct(unlockedCount, totalCount) {
  if (totalCount <= 0) return 0;
  const pct = Math.trunc((100 * unlockedCount) / totalCount);
  return unlockedCount > 0 && pct === 0 ? 1 : pct;
}

function countUnlockedProfiles(rows, profileSwitch) {
  let n = 0;
  for (const r of rows) {
    const state = typeof profileSwitch === 'function' ? profileSwitch(r.idx) : 2;
    if (state !== 0) n += 1;
  }
  return n;
}

// Retain locked characters in the carousel (native CharacterMenu::__Init keeps
// every SET_13 row with sortOrder >= 0 sorted by sortOrder and draws locked
// entries as SET_07[25] "???").
function buildCostumeRoster(decodedTables, charCount, charSwitch, profileSwitch) {
  const hasCharSwitch = typeof charSwitch === 'function';
  if (decodedTables) {
    const ordered = decodedTables.characters
      .filter((c) => c.sortOrder >= 0)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    return ordered.map((c) => {
      const unlocked = hasCharSwitch ? Boolean(charSwitch(c.idx)) : true;
      const rows = decodedTables.infoByChar.get(c.idx) ?? [];
      const unlockedProfiles = unlocked ? countUnlockedProfiles(rows, profileSwitch) : 0;
      return {
        idx: c.idx,
        name: c.name,
        unlocked,
        profileUnlocked: unlockedProfiles,
        profileTotal: unlocked ? rows.length : 0,
        rate: unlocked ? calcProfileRatePct(unlockedProfiles, rows.length) : 0,
      };
    });
  }
  return Array.from({ length: Math.max(1, charCount) }, (_, idx) => ({
    idx,
    name: `#${idx}`,
    unlocked: hasCharSwitch ? Boolean(charSwitch(idx)) : true,
  }));
}

function resolveInitialCharIndex(charIndex, roster, charSwitch) {
  if (typeof charSwitch !== 'function') return charIndex;
  if (Number.isInteger(charIndex) && charIndex >= 0) {
    if (roster.some((c) => c.idx === charIndex && c.unlocked !== false)) return charIndex;
  }
  const firstUnlocked = roster.find((c) => c.unlocked !== false);
  return firstUnlocked ? firstUnlocked.idx : -1;
}

function computeTotalProfileRate(roster, decodedTables, charSwitch, profileSwitch) {
  if (typeof charSwitch === 'function' && roster.every((c) => c.unlocked === false)) return 0;
  if (!decodedTables || (typeof profileSwitch !== 'function' && typeof charSwitch !== 'function')) return null;
  let sumUnlocked = 0;
  let sumTotal = 0;
  for (const c of roster) {
    if (c.unlocked === false) continue;
    sumUnlocked += c.profileUnlocked ?? 0;
    sumTotal += c.profileTotal ?? 0;
  }
  return calcProfileRatePct(sumUnlocked, sumTotal);
}

function buildInfoList(st, decodedTables, profileSwitch) {
  if (!decodedTables) {
    return {
      mode: st.mode,
      tab: ROP6_COSTUME_TAB_NAMES[st.mode],
      charIndex: st.charIndex,
      items: [],
      refusal: 'rop6-ui-cos-info-no-tables',
      cite: '__Draw_InfoFile @T 0x1d4054 (needs tables SET_13/SET_14)',
    };
  }
  const charMeta = decodedTables.characters[st.charIndex] ?? null;
  const rows = decodedTables.infoByChar.get(st.charIndex) ?? [];
  const items = rows.map((r) => {
    const profileState = typeof profileSwitch === 'function' ? profileSwitch(r.idx) : 2;
    return {
      idx: r.idx,
      episode: r.episode,
      title: profileState === 0 ? '' : r.title,
      detail: profileState === 0 ? '' : r.detail,
      unlocked: profileState !== 0,
      unread: profileState === 1,
      state: profileState,
    };
  });
  return {
    mode: st.mode,
    tab: ROP6_COSTUME_TAB_NAMES[st.mode],
    charIndex: st.charIndex,
    characterName: charMeta ? charMeta.name : null,
    items,
    unlockedCount: items.filter((it) => it.unlocked).length,
    totalCount: items.length,
    cite: '__Draw_InfoFile @T 0x1d4054 + GetSwitchCharProfile @0x1a27c4',
  };
}

function resolveStripAreaTap(ctx, row, x) {
  const { st, store, realRows, selectRowAt } = ctx;
  const part = row.part;
  const rr = realRows(part);
  if (rr) {
    const at = selectRowAt(part, x);
    if (at === null || at >= rr.length) return { action: 'none', part, row: null, cite: row.cite };
    const r = rr[at];
    const uiState = roP6CosUiState(store.getCosBuyState(st.charIndex, part, r.idx), st.displayed[part] === r.idx);
    const base = { part, row: at, idx: r.idx, name: r.name, uiState, cite: row.cite };
    if (uiState <= 1) {
      const w = store.setCosData(st.charIndex, part, r.idx, 0);
      if (w.written) st.displayed[part] = r.idx;
      return { action: w.written ? 'equip' : 'locked', ...base, to: r.idx };
    }
    if (uiState === 2) return { action: 'buy-question', ...base, refusal: 'rop6-ui-cos-buy-is-server-verdict' };
    return { action: 'locked', ...base, cite: 'tap stores selection and returns @0x182c90 (no popup on fresh state 3)' };
  }
  const from = st.displayed[part];
  let next = -1;
  for (let k = 1; k <= ROP6_COS.ownedPartBits; k += 1) {
    const cand = (from + k) % ROP6_COS.ownedPartBits;
    if (store.getCosBuyState(st.charIndex, part, cand) > 1) { next = cand; break; }
  }
  if (next < 0) return { action: 'locked', part, tried: (from + 1) % ROP6_COS.ownedPartBits, cite: row.cite };
  const r = store.setCosData(st.charIndex, part, next, 0);
  if (r.written) st.displayed[part] = next;
  return { action: r.written ? 'equip' : 'locked', part, from, to: next, cite: row.cite };
}

function resolveStripArrowTap(ctx, row, hitOff) {
  const { cos, st, realRows, visibleCount } = ctx;
  const part = row.part;
  const idx = row.offsets.indexOf(hitOff);
  const dir = row.dirs && idx >= 0 ? row.dirs[idx] : 'next';
  if (realRows(part)) {
    const start = cos.scrollRow(part, dir);
    return { action: 'scroll', dir, part, windowStart: start, visible: visibleCount(part), writes: false, cite: row.cite };
  }
  st.displayed[part] = (st.displayed[part] + (dir === 'prev' ? ROP6_COS.ownedPartBits - 1 : 1)) % ROP6_COS.ownedPartBits;
  return { action: 'cycle-display', dir, part, to: st.displayed[part], writes: false, cite: row.cite };
}

function resolveExtraControlTap(hitOff, x, cos) {
  if (hitOff === COSTUME_CTRL.infoTab) {
    return { action: 'tab', ...cos.setTab('info'), cite: 'OnTouchEvt_TabBtn @T 0x1d4d80 -> __ChangeMode(0,0,1) @T 0x1d4b04' };
  }
  if (hitOff === COSTUME_CTRL.costumeTab) {
    return { action: 'tab', ...cos.setTab('costume'), cite: 'OnTouchEvt_TabBtn @T 0x1d4d80 -> __ChangeMode(1,0,1) @T 0x1d4b04' };
  }
  if (hitOff === COSTUME_CTRL.charList) {
    const picked = cos.charBands().find((b) => x >= b.left && x < b.right);
    if (!picked || picked.unlocked === false) return { action: 'none', hit: hitOff };
    return { action: 'char-select', ...cos.selectCharacter(picked.charIndex), cite: 'CharacterList__OnKeypress -> __ChangeSelectedCharacter' };
  }
  if (hitOff === COSTUME_CTRL.cancelBtn) return { action: 'close', cite: 'm_sgCancelBtn__OnAction @T 0x1d398c' };
  if (hitOff === COSTUME_CTRL.cashShopBtn) return { action: 'cashshop', cite: 'm_sgCashShopBtn__OnAction @T 0x1d22a4' };
  if (hitOff === COSTUME_CTRL.infoArea) return { action: 'info-area', mode: 0, info: cos.infoList(), cite: '__Draw_InfoFile @T 0x1d4054' };
  return { action: 'none', hit: hitOff };
}

function dispatchCostumeTap(ctx, x, y) {
  const { cos, screen, byOffset, st, store, roster } = ctx;
  const tap = screen.tap(x, y);
  const hitOff = tap.hit ?? null;
  const row = hitOff !== null ? byOffset.get(hitOff) : undefined;
  if (!row) {
    tap.economy = hitOff !== null ? resolveExtraControlTap(hitOff, x, cos) : { action: 'none', hit: null };
    cos.last = tap;
    return tap;
  }
  if (row.role === 'head-area' || row.role === 'body-area') {
    tap.economy = resolveStripAreaTap(ctx, row, x);
  } else if (row.role === 'head-arrows' || row.role === 'body-arrows') {
    tap.economy = resolveStripArrowTap(ctx, row, hitOff);
  } else if (row.role === 'default') {
    const r0 = store.setCosData(st.charIndex, 0, 0, 0);
    const r1 = store.setCosData(st.charIndex, 1, 0, 0);
    if (r0.written) st.displayed[0] = 0;
    if (r1.written) st.displayed[1] = 0;
    tap.economy = { action: r0.written || r1.written ? 'equip-default' : 'locked', parts: { head: r0.written, body: r1.written }, cite: row.cite };
  } else {
    const idx = row.offsets.indexOf(hitOff);
    const dir = row.dirs && idx >= 0 ? row.dirs[idx] : 'next';
    const windowStart = cos.charScroll(dir);
    tap.economy = { action: 'char-list', dir, windowStart, charCount: roster.length, cite: row.cite };
  }
  cos.last = tap;
  return tap;
}

function costumeLayerPlan(st, store, catalog) {
  if (!st.catalogModel) return { refusal: 'rop6-ui-cos-catalog-undecoded', layers: [] };
  const layers = st.catalogModel.layers.map((l) => {
    const cosIdx = store.getCosData(st.charIndex, l.partLink, 1);
    return {
      layer: l.index,
      partLink: l.partLink,
      costumeIdx: cosIdx,
      baseSet: l.baseSet,
      set: roP6CostumeLayerSet(catalog, st.catalogModel, l.partLink, cosIdx, l.index),
      anchorX: l.anchorX,
      anchorY: l.anchorY,
    };
  });
  return { layers, refusals: catalog.refusals };
}

function costumeArtPlan(part, ctx) {
  const { st, store, realRows, areaRect, rowBands, rowSize } = ctx;
  const bands = rowBands(part);
  const rr = realRows(part);
  if (!rr) return { refusal: 'rop6-ui-cos-catalog-undecoded', rows: [] };
  const worn = store.getCosData(st.charIndex, part, 1);
  return {
    part,
    origin: areaRect(part),
    rowSize,
    rows: bands.map((b) => {
      const r = rr[b.row];
      const uiState = roP6CosUiState(store.getCosBuyState(st.charIndex, part, r.idx), worn === r.idx);
      const locked = uiState === 3;
      return {
        row: b.row,
        name: r.name,
        uiState,
        art: locked ? { set: 100, cut: 6, locked: true } : { set: r.set, cut: r.cut, locked: false },
        rect: { x: b.left, y: b.y, w: b.right - b.left, h: b.h },
      };
    }),
  };
}

async function costumePaintRows(part, loadImage, ctx) {
  const plan = ctx.cos.artPlan(part);
  if (plan.refusal) return plan;
  const painted = [];
  for (const r of plan.rows) {
    if (!r.art.locked && r.art.set === 0xffffffff) { painted.push({ row: r.row, name: r.name, art: null }); continue; }
    const img = await loadImage(r.art.set, r.art.cut >>> 0);
    let opaque = 0;
    for (let i = 3; i < img.rgba.length; i += 4) if (img.rgba[i] !== 0) opaque += 1;
    painted.push({ row: r.row, name: r.name, locked: r.art.locked, art: { set: r.art.set, cut: r.art.cut, w: img.w, h: img.h, opaquePx: opaque } });
  }
  return { part, rowSize: ctx.rowSize, painted };
}

function costumeRefreshPrices(st, net, prices, t18) {
  if (!net || typeof net.costumeStatus !== 'function') {
    return { fetched: false, refusal: 'rop6-ui-cos-price-no-net', cite: 'T18 needs a createRoP6Net handle (EA owns net.js)' };
  }
  const exchange = net.costumeStatus(st.charIndex);
  const cst = (net.sd && net.sd.costumeInfo !== null && net.sd.costumeInfo !== undefined)
    ? net.sd.costumeInfo
    : (exchange && exchange.json ? exchange.json.costume_status : null);
  const items = cst && Array.isArray(cst.costume_items) ? cst.costume_items : null;
  if (!items || items.length === 0) {
    t18.fetched = true;
    t18.items = 0;
    return { fetched: true, items: 0, exchange, cite: 'count<=0 ble @0x199a62-@0x199a70 (bridge: [])' };
  }
  prices.make(st.charIndex, items.length);
  items.forEach((it, i) => {
    if (!it || typeof it !== 'object') return;
    prices.set(st.charIndex, i, (it.item_local_idx | 0) >>> 0, it.item_price | 0, it.item_discount_percent | 0);
  });
  t18.fetched = true;
  t18.items = items.length;
  return { fetched: true, items: items.length, exchange, cite: 'MakeCostumeInfo @0x14fabd + SetCostumeInfo @0x14fb01 per item' };
}

function costumeOpenBuyQuestion(rowIdx, part, origin, ctx) {
  const { cos, net, popupMount, realRows } = ctx;
  if (!popupMount || !popupMount.cells) {
    return { refusal: 'rop6-ui-cos-buy-no-popup-mount', cite: 'needs a mountRoP6Popup(form 3) mount (CF owns popup.js)' };
  }
  const rr = realRows(part);
  const row = rr ? rr[rowIdx] : null;
  const idx = row ? row.idx : rowIdx;
  if (!Number.isInteger(idx) || idx < 0) return { refusal: 'rop6-ui-cos-buy-no-row', cite: 'no such row' };
  const price = cos.priceOf(part, idx);
  const popup = showRoP6Popup({
    mount: popupMount,
    kind: 'point',
    text: row ? row.name : `#${idx}`,
    point: price.price,
    curPoint: net && net.sd && Number.isInteger(net.sd.point) ? net.sd.point : -1,
    ...(origin ? { origin } : {}),
  });
  return { popup, row: { part, idx, name: row ? row.name : null, price: price.price }, question: 'buy', cite: 'ShowPopup_Point @0x18f8d8 @0x182d78' };
}

function costumePreviewPlan(st, store, spriteSetOf) {
  if (!st.catalogModel) return { refusal: 'rop6-ui-cos-catalog-undecoded', layers: [] };
  const layers = st.catalogModel.layers.map((l) => {
    const worn = store.getCosData(st.charIndex, l.partLink, 0);
    const plan = roP6CostumeRestFrame({ model: st.catalogModel, layerIdx: l.index, costumeIdx: worn, spriteSetOf });
    return plan.skipped ? { layer: l.index, skipped: plan.skipped, cite: plan.cite } : plan;
  });
  return { layers };
}

async function costumePaintPreview(plans, loadImage, origin) {
  const list = plans && Array.isArray(plans.layers) ? plans.layers : [];
  const out = [];
  for (const plan of list) {
    if (!plan || plan.skipped || !Array.isArray(plan.parts)) {
      out.push({ layer: plan && plan.layer, skipped: plan && plan.skipped, cite: plan && plan.cite });
      continue;
    }
    out.push({ layer: plan.layer, parts: await paintRoP6CostumePreview(plan, loadImage, origin) });
  }
  return out;
}

function buildCostumeRowBands(part, ctx) {
  const { st, rowCount, areaRect, visibleCount, rowSize } = ctx;
  const a = areaRect(part);
  const n = rowCount(part);
  const start = Math.min(st.win[part], Math.max(0, n - 1));
  const out = [];
  for (let k = start; k < Math.min(start + visibleCount(part), n); k += 1) {
    out.push({ row: k, left: a.x + (k - start) * rowSize, right: a.x + (k - start + 1) * rowSize, y: a.y, h: a.h });
  }
  return out;
}

function buildCostumeCharBands(ctx) {
  const { st, roster, charAreaRect, visibleCharCount, charWidth } = ctx;
  const a = charAreaRect();
  const start = Math.min(st.charWinStart, Math.max(0, roster.length - 1));
  const out = [];
  for (let k = start; k < Math.min(start + visibleCharCount(), roster.length); k += 1) {
    const slot = k - start;
    const c = roster[k];
    const unlocked = c.unlocked !== false;
    out.push({
      slot,
      charIndex: c.idx,
      name: unlocked ? c.name : st.lockedCharLabel,
      unlocked,
      ...(unlocked && Number.isInteger(c.rate) ? { rate: c.rate } : {}),
      left: a.x + slot * charWidth,
      right: a.x + (slot + 1) * charWidth,
      y: a.y,
      h: a.h,
    });
  }
  return out;
}

function costumePriceOf(part, costumeIdx, st, prices) {
  const row = prices.get(st.charIndex, part, costumeIdx);
  if (!row) {
    if (applyRoP6Patch(st.patchPolicy, 'ROP6-B24', 'ui/costume.costumePriceOf', { charIndex: st.charIndex, part, costumeIdx })) {
      return { price: 0, discount: 0, text: '', cite: 'ROP6-B24: GetCostumeInfo NULL leg zero-initialized cleanly (price 0, discount 0, text "")' };
    }
    return { price: 0, discount: 0, text: '', cite: 'GetCostumeInfo NULL leg @0x184a5c-@0x184a60; slot+0x3c uninit (new @0x1849ca, zeroing ends +0x20 @0x1849e6)', quirk: 'rop6-ui-cos-price-uninit-slot' };
  }
  return { price: row.price, discount: row.discount, text: String(row.price), cite: 'slot+0x3c @0x184a7a-@0x184a7c (flag slot+0x40 @0x184a6a-@0x184a74)' };
}

function selectCostumeCharacter(nextIdx, st, store, catalog, cos, roster) {
  if (!Number.isInteger(nextIdx) || nextIdx < 0) return { changed: false, charIndex: st.charIndex };
  const entry = Array.isArray(roster) ? roster.find((c) => c && c.idx === nextIdx) : null;
  if (entry && entry.unlocked === false) return { changed: false, charIndex: st.charIndex, locked: true };
  const changed = nextIdx !== st.charIndex;
  st.charIndex = nextIdx;
  st.catalogModel = catalog ? catalog.modelForUid(nextIdx) : null;
  st.displayed[0] = store.getCosData(nextIdx, 0, 1);
  st.displayed[1] = store.getCosData(nextIdx, 1, 1);
  if (changed) { st.win[0] = 0; st.win[1] = 0; }
  cos.catalogModel = st.catalogModel;
  return { changed, charIndex: st.charIndex, catalogModel: st.catalogModel };
}

function buildCostumeScreenApi(ctx, adjustedForm, meta) {
  const { screen, st, store, roster, catalog, net, prices, t18, rowCount, visibleCount, visibleCharCount } = ctx;
  const { tabLabels, lockedCharLabel, profileCompletionRate, decodedTables, profileSwitch } = meta;
  const cos = {
    ...screen,
    screen,
    store,
    roles: ROP6_COS_ROLES,
    displayed: st.displayed,
    catalog,
    catalogModel: st.catalogModel,
    roster,
    tabLabels,
    lockedCharLabel,
    ...(profileCompletionRate !== null ? { completionRate: profileCompletionRate } : {}),
    get charIndex() { return st.charIndex; },
    get selectedIndex() {
      if (st.charIndex < 0) return -1;
      return roster.findIndex((c) => c.idx === st.charIndex && c.unlocked !== false);
    },
    get mode() { return st.mode; },
    get tab() { return ROP6_COSTUME_TAB_NAMES[st.mode]; },
    setMode(next) {
      const target = normalizeCostumeMode(next);
      const changed = st.mode !== target;
      st.mode = target;
      return { changed, mode: st.mode, tab: ROP6_COSTUME_TAB_NAMES[st.mode] };
    },
    setTab: (next) => cos.setMode(next),
    infoList: (targetChar = st.charIndex) => buildInfoList({ ...st, charIndex: targetChar }, decodedTables, profileSwitch),
    selectCharacter: (nextIdx) => selectCostumeCharacter(nextIdx, st, store, catalog, cos, roster),
    charWindowStart: () => st.charWinStart,
    charBands: () => buildCostumeCharBands(ctx),
    charScroll(dir) {
      const maxStart = Math.max(0, roster.length - visibleCharCount());
      st.charWinStart = Math.min(maxStart, Math.max(0, st.charWinStart + (dir === 'prev' ? -1 : 1)));
      return st.charWinStart;
    },
    scrollRow(part, dir) {
      const maxStart = Math.max(0, rowCount(part) - visibleCount(part));
      st.win[part] = Math.min(maxStart, Math.max(0, st.win[part] + (dir === 'prev' ? -1 : 1)));
      return st.win[part];
    },
    windowStart: (part) => st.win[part],
    rowBands: ctx.rowBands,
    listing: (part) => costumeListingData(part, ctx),
    characterLayerPlan: () => costumeLayerPlan(st, store, catalog),
    artPlan: (part) => costumeArtPlan(part, ctx),
    paintRows: (part, loadImage) => costumePaintRows(part, loadImage, ctx),
    tapCostume: (x, y) => dispatchCostumeTap(ctx, x, y),
    buy(slot, part = 0) {
      return {
        refused: 'rop6-ui-cos-buy-is-server-verdict',
        why: 'no offline grant writer: op246/247 read GetCosBuyState + StartScriptNetwork and the park releases, but only the NetCB lane lands the owned bit',
        slot,
        part,
        cite: 'GetCosBuyState + StartScriptNetwork (vm case 246/247 -> ROP6_VM_NET_PARK_KINDS); SetCosBuyState -> Set2BitSwitch; NetCB_BuyCostume (net.js purchase lane); InitCosBuyableData seeds base state 2 only',
      };
    },
    priceOf: (part, costumeIdx) => costumePriceOf(part, costumeIdx, st, prices),
    refreshPrices: () => costumeRefreshPrices(st, net, prices, t18),
    openBuyQuestion: (rowIdx, part, { origin } = {}) => costumeOpenBuyQuestion(rowIdx, part, origin, ctx),
    answerPopup: (popup, x, y) => (popup ? tapRoP6Popup(popup, x, y) : { intent: null, refusal: 'rop6-ui-cos-popup-unopened' }),
    answerBuyQuestion: (yes, { row } = {}) => costumeAnswerBuy(yes, row, st.charIndex, net, store, cos),
    answerEquipQuestion: (yes, { part, costume } = {}) => costumeAnswerEquip(yes, { part, costume }, st, net, store),
    answerDefaultQuestion: (yes) => costumeAnswerDefault(yes, st, net, store),
    previewPlan: ({ spriteSetOf } = {}) => costumePreviewPlan(st, store, spriteSetOf),
    paintPreview: (plans, loadImage, origin = {}) => costumePaintPreview(plans, loadImage, origin),
    authoredControls: adjustedForm.regOrder
      .filter((c) => ((c.idWord >>> 0) & ROP6_ID_TOUCHABLE_MASK) === ROP6_ID_SELF_HIT)
      .map((c) => ({ offset: c.offset, id16: c.id16, rect: { x: c.runtimeX, y: c.runtimeY, w: c.runtimeW, h: c.runtimeH } })),
    shownControls: screen.controls,
  };
  ctx.cos = cos;
  return cos;
}

/**
 * Mount the shipped CharacterMenu form (Form 20), adjusted through
 * `rop6AdjustFormTree` / `rop6CloneFormAdjusted` so `rowBands` aligns at
 * `x=532` (matching `render/costume-paint.js`), supporting both Costume mode
 * (`1`) and Info tab (`0`), plus character list paging/selection.
 */
export function mountRoP6CostumeScreen(form, {
  store = createRoP6CostumeStore(), charIndex = 0, zoom, catalog = null, rowSize = 162,
  net = null, popupMount = null, priceInfo = null, formBytes = null, mode = 1,
  tables = null, charSwitch = null, profileSwitch = null, charWidth = ROP6_COSTUME_CHAR_WIDTH,
  patchPolicy = null, patchMode, search,
} = {}) {
  if (!form || form.formId !== ROP6_COSTUME_FORM) {
    throw rop6UiError('not-costume-form', `costume screen needs form ${ROP6_COSTUME_FORM}, got ${form ? form.formId : String(form)}`);
  }
  void zoom;
  const resolvedPolicy = policyOf({ patchPolicy, patchMode, search });
  const adjustedForm = adjustCostumeForm(form, formBytes);
  const { tabLabels, lockedCharLabel } = decodeCostumeLabels(tables);
  const decodedTables = decodeCostumeTables(tables);
  const roster = buildCostumeRoster(decodedTables, store.charCount, charSwitch, profileSwitch);
  const initialCharIndex = resolveInitialCharIndex(charIndex, roster, charSwitch);
  const profileCompletionRate = computeTotalProfileRate(roster, decodedTables, charSwitch, profileSwitch);
  const st = {
    mode: normalizeCostumeMode(mode),
    charIndex: initialCharIndex,
    catalogModel: catalog && initialCharIndex >= 0 ? catalog.modelForUid(initialCharIndex) : null,
    displayed: { 0: store.getCosData(initialCharIndex, 0, 1), 1: store.getCosData(initialCharIndex, 1, 1) },
    win: { 0: 0, 1: 0 },
    charWinStart: 0,
    lockedCharLabel,
    patchPolicy: resolvedPolicy,
  };
  const screen = mountRoP6Screen(adjustedForm, {
    idWordOf: (control) => costumeIdWordForMode(control, () => st.mode),
    patchPolicy: resolvedPolicy,
  });
  const byOffset = new Map();
  for (const row of ROP6_COS_ROLES) for (const off of row.offsets) byOffset.set(off, row);
  const realRows = (part) => (st.catalogModel ? roP6CostumeRows(catalog, st.catalogModel, part) : null);
  const prices = priceInfo ?? createRoP6ItemPriceInfo();
  const t18 = { fetched: false, items: 0 };
  const abs = rop6AbsoluteRects(adjustedForm);
  const areaRect = (part) => abs.get(part === 0 ? COSTUME_CTRL.headArea : COSTUME_CTRL.bodyArea)
    ?? (part === 0 ? { x: 532, y: 144, w: 676, h: 176 } : { x: 532, y: 395, w: 676, h: 176 });
  const charAreaRect = () => abs.get(COSTUME_CTRL.charList) ?? { x: 549, y: 638, w: 645, h: 130 };
  const rowCount = (part) => { const r = realRows(part); return r ? r.length : ROP6_COS.ownedPartBits; };
  const visibleCount = (part) => Math.max(1, Math.floor(areaRect(part).w / rowSize));
  const visibleCharCount = () => Math.max(1, Math.floor(charAreaRect().w / charWidth));
  const ctx = {
    cos: null, screen, byOffset, st, store, roster, catalog, net, popupMount, prices, t18,
    realRows, areaRect, charAreaRect, rowCount, visibleCount, visibleCharCount,
    rowBands: null, selectRowAt: null, rowSize, charWidth,
  };
  ctx.rowBands = (part) => buildCostumeRowBands(part, ctx);
  ctx.selectRowAt = (part, x) => {
    const found = ctx.rowBands(part).find((b) => x >= b.left && x < b.right);
    return found ? found.row : null;
  };
  return buildCostumeScreenApi(ctx, adjustedForm, {
    tabLabels, lockedCharLabel, profileCompletionRate, decodedTables, profileSwitch,
  });
}

function costumeListingData(part, ctx) {
  const { cos, st, store, realRows, visibleCount, t18, rowSize } = ctx;
  const rr = realRows(part);
  if (rr) {
    const worn = store.getCosData(st.charIndex, part, 1);
    return {
      part,
      charIndex: st.charIndex,
      capacity: ROP6_COS.ownedPartBits,
      worn,
      rows: rr.map((r) => ({
        slot: r.idx,
        state: store.getCosBuyState(st.charIndex, part, r.idx),
        uiState: roP6CosUiState(store.getCosBuyState(st.charIndex, part, r.idx), worn === r.idx),
        owned: store.getCosBuyState(st.charIndex, part, r.idx) > 1,
        name: r.name,
        art: { set: r.set, cut: r.cut },
        priceKey: r.priceKey,
        price: cos.priceOf(part, r.idx),
        matches: r.matches,
      })),
      catalog: { refusal: null, cite: 'P6-AM: parseRoP6CostumeCatalog (render/rop6/costume.js) — LoadResourceData @0x144ff1 walk, 28/28 exact-EOF' },
      price: { source: 't18', fetched: t18.fetched, items: t18.items, cite: 'costume_status.costume_items[] -> MakeCostumeInfo @0x14fabd / SetCostumeInfo @0x14fb01 @0x199a76-@0x199aee; bridge sends [] so the store stays empty' },
      window: { start: st.win[part], count: visibleCount(part), stride: rowSize },
    };
  }
  const rows = [];
  for (let s = 0; s < ROP6_COS.ownedPartBits; s += 1) {
    rows.push({ slot: s, state: store.getCosBuyState(st.charIndex, part, s), owned: store.getCosBuyState(st.charIndex, part, s) > 1 });
  }
  return {
    part,
    charIndex: st.charIndex,
    capacity: ROP6_COS.ownedPartBits,
    worn: store.getCosData(st.charIndex, part, 1),
    rows,
    catalog: { refusal: 'rop6-ui-cos-catalog-undecoded', why: 'no catalog passed to mountRoP6CostumeScreen — the parser SHIPS (render/rop6/costume.js, P6-AM); pass {catalog} for the real listing', cite: '@0x143199/@0x1431e5/@0x14325d/@0x144ff1' },
  };
}

function costumeAnswerBuy(yes, row, charIndex, net, store, cos) {
  if (!yes) return { sent: false, cite: 'NO leg beq @0x1838e0 (pop/return, nothing sent)' };
  if (!row || !Number.isInteger(row.idx) || row.idx < 0) return { sent: false, refusal: 'rop6-ui-cos-buy-no-row' };
  if (!net || typeof net.purchase !== 'function') {
    return { sent: false, refusal: 'rop6-ui-cos-buy-no-net', cite: 'YES needs a createRoP6Net handle (EA owns net.js)' };
  }
  const part = row.part === 1 ? 1 : 0;
  const exchange = net.purchase({
    task: 23,
    cb: 'CharacterMenu::NetCB_BuyCostume',
    g_i: charIndex,
    c_i: part,
    t: row.idx,
    i: -1,
  });
  if (!exchange || exchange.result !== 0) return { sent: true, granted: false, exchange };
  const before = store.getCosBuyState(charIndex, part, row.idx);
  if (before !== 2) store.setCosBuyState(charIndex, part, row.idx, 2);
  const after = cos.listing(part);
  return {
    sent: true,
    granted: true,
    grantedVia: before === 2 ? 'already-owned' : 't23-leg',
    exchange,
    row: after.rows ? after.rows.find((r) => r.slot === row.idx) ?? null : null,
    cite: 'T23 grant SetCosBuyState @0x199e58 + NetCB_BuyCostume refresh @0x183785-@0x183840',
  };
}

function costumeAnswerEquip(yes, { part, costume }, st, net, store) {
  if (!yes) return { sent: false, cite: 'NO leg beq @0x1839b2 (pop/return, nothing sent)' };
  if (part !== 0 && part !== 1) return { sent: false, refusal: 'rop6-ui-cos-equip-no-row' };
  if (!Number.isInteger(costume) || costume < 0) return { sent: false, refusal: 'rop6-ui-cos-equip-no-row' };
  if (!net || typeof net.costumeWear !== 'function') {
    return { sent: false, refusal: 'rop6-ui-cos-equip-no-net', cite: 'YES needs a createRoP6Net handle (EA owns net.js)' };
  }
  const h = part === 0 ? costume : -99;
  const b = part === 1 ? costume : -99;
  const exchange = net.costumeWear(st.charIndex, h, b);
  if (!exchange || exchange.result !== 0) return { sent: true, worn: false, exchange };
  const w0 = h === -99 ? { written: false, why: 'skip-99' } : store.setCosData(st.charIndex, 0, h, 0);
  const w1 = b === -99 ? { written: false, why: 'skip-99' } : store.setCosData(st.charIndex, 1, b, 0);
  if ((part === 0 ? w0 : w1).written) st.displayed[part] = costume;
  return {
    sent: true,
    worn: true,
    writes: { head: w0, body: w1 },
    wear: Array.from(store.wear),
    displayed: { ...st.displayed },
    exchange,
    save: store.encodeLane(),
    cite: 'T15 SetCosData pair @0x1997bc/@0x1997f8 + Save(8) @0x1997fc + NetCB repaint @0x183c49',
  };
}

function costumeAnswerDefault(yes, st, net, store) {
  if (!yes) return { sent: false, cite: 'NO leg beq @0x1839c6->@0x183a5a (pop/return, nothing sent)' };
  if (!net || typeof net.costumeWear !== 'function') {
    return { sent: false, refusal: 'rop6-ui-cos-equip-no-net', cite: 'YES needs a createRoP6Net handle (EA owns net.js)' };
  }
  const exchange = net.costumeWear(st.charIndex, 0, 0);
  if (!exchange || exchange.result !== 0) return { sent: true, worn: false, exchange };
  const w0 = store.setCosData(st.charIndex, 0, 0, 0);
  const w1 = store.setCosData(st.charIndex, 1, 0, 0);
  if (w0.written) st.displayed[0] = 0;
  if (w1.written) st.displayed[1] = 0;
  return {
    sent: true,
    worn: true,
    writes: { head: w0, body: w1 },
    wear: Array.from(store.wear),
    displayed: { ...st.displayed },
    exchange,
    save: store.encodeLane(),
    cite: 'ChangeDef task 15 (0,0) @0x183a3c-@0x183a56 + T15 leg @0x199770-@0x1997fc',
  };
}

/** Both views of form 20's control roster, side by side — the tests pin the
 *  role cells authored-visible and name the four hidden extras. */
export function roP6CostumeViewProbe(form) {
  return form.regOrder.map((c) => ({
    offset: c.offset,
    id16: c.id16,
    authoredTouchable: ((c.idWord >>> 0) & ROP6_ID_TOUCHABLE_MASK) === ROP6_ID_SELF_HIT,
    shownTouchable: ((rop6ShownIdWord(c) & ROP6_ID_TOUCHABLE_MASK) === ROP6_ID_SELF_HIT),
    hidden: (c.idWord & ROP6_ID_HIDDEN) !== 0,
  }));
}
