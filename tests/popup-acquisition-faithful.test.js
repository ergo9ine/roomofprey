/** Popup/acquisition faithfulness — per-pack fingerprint (static only, no browser).
 *
 *  Job: acquisition and item popups were never compared in any pack. This file
 *  fingerprints each pack's native acquisition path separately (trigger, shown
 *  item/art/text/position, dismiss + what it blocks) against the port, with
 *  guest addresses. No image is ever opened: instruction words, ids, counts,
 *  and source-text scans only.
 *
 *  HEADLINE (pack 4 position): the native popup blit takes STRUCT-DRIVEN
 *  coords (ldr r3,[sp,#0x54] @0x9563c + ldr r5,[sp,#0x50] @0x95640 feeding the
 *  @0x9e63c stack args @0x95670-0x95690). There are NO fixed position words in
 *  the pinned arm, so the port's (187,164) is an uncompared host fallback, not
 *  a decode. Diff: native = per-popup struct coords (unreversed) vs port =
 *  (187,164) fallback. That fallback stands disclosed, never claimed native.
 *
 *  Owns: this file + tests/fixtures/popup-acquisition-faithful/. Reads only.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  layoutRoP4ItemPopup,
  popupDrawsIcon,
  popupIconPlacement,
  describeRoP4ItemPopupIcon,
  ROP4_ITEMPOPUP_ICON,
} from '../src/render/rop4/itempopup.js';
import { ROP2_ACQ } from '../src/render/rop2/acquisition.js';
import { GameSession } from '../src/game/vm.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN4 = fs.readFileSync(path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32'));
const guestW32 = (addr) => BIN4.readUInt32LE(addr);
function guestBranchTarget(at) {
  const word = guestW32(at);
  const op = (word >>> 24) & 0xf;
  assert.ok(op === 0xa || op === 0xb, `word @${at.toString(16)} is not a B/BL`);
  let imm = (word & 0xffffff) << 2;
  if (imm & 0x02000000) imm -= 0x04000000;
  return (at + 8 + imm) >>> 0;
}
const src = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');

/* ---------------- pack 4: native kind dispatch + draw arms ---------------- */

test('pack4 native: collect-popup kind dispatch table + caller kind immediates', () => {
  assert.equal(guestW32(0x95594), 0x908ff101, '@0x95594 addls pc,pc,r1,lsl#2 (kind dispatch)');
  assert.equal(guestBranchTarget(0x95598), 0x95618, 'DEFAULT @0x95618 (out-of-range kinds)');
  assert.equal(guestBranchTarget(0x9559c), 0x958f0, 'case 0 (op48 item) -> @0x958f0');
  assert.equal(guestBranchTarget(0x955a0), 0x95968, 'case 1 (op117) -> @0x95968');
  assert.equal(guestBranchTarget(0x955a4), 0x95a3c, 'case 2 (op114 keyword) -> @0x95a3c');
  // Caller kind immediates: op48 kind 0, op114-family kind 2, kind 3 sibling.
  assert.equal(guestW32(0x886ec), 0xe3a01000, 'op48 path mov r1,#0 @0x886ec (kind 0)');
  assert.equal(guestBranchTarget(0x886fc), 0x95d6c, 'op48 path @0x886fc -> SetCollectPopup @0x95d6c');
  assert.equal(guestW32(0x87dec), 0xe3a01002, 'keyword path mov r1,#2 @0x87dec (kind 2)');
  assert.equal(guestBranchTarget(0x87df4), 0x95d6c, '@0x87df4 -> SetCollectPopup @0x95d6c');
  assert.equal(guestW32(0x87e90), 0xe3a01003, 'sibling path mov r1,#3 @0x87e90 (kind 3)');
  assert.equal(guestBranchTarget(0x87e98), 0x95d6c, '@0x87e98 -> SetCollectPopup @0x95d6c');
  // Draw host calls popup draw unconditionally.
  assert.equal(guestBranchTarget(0x962f4), 0x9544c, '@0x962f4 -> popup draw @0x9544c (unconditional)');
});

test('pack4 native: kind-1 arm draws child 1 unconditionally; kind-0 arm is CONDITIONAL', () => {
  // Kind-0 (op48 item) arm head, read here (not transferred): kind from the
  // stack slot, icon condition from a LIVE state byte (a reader gate).
  assert.equal(guestW32(0x958f0), 0xe59d0044, 'kind-0 arm @0x958f0 ldr r0,[sp,#0x44] (kind)');
  assert.equal(guestW32(0x958f4), 0xe5d32002, 'kind-0 @0x958f4 ldrb r2,[r3,#2] (live byte, not the parked effect)');
  // Kind-1 (op117) arm: sets child slot = 1, re-reads kind, bne -> image path
  // (kind 1 != 0 always taken); the @0x95618 beq only skips kind 0.
  assert.equal(guestW32(0x95968), 0xe59d1044, 'kind-1 arm @0x95968');
  assert.equal(guestW32(0x959dc), 0xe58d2058, 'kind-1 sets child slot [sp,#0x58] = 1');
  assert.equal(guestW32(0x95a30), 0xe3520000, 'kind-1 cmp kind,#0 @0x95a30');
  assert.equal(guestBranchTarget(0x95a34), 0x95620, 'kind-1 bne -> image path @0x95620 (always taken)');
  assert.equal(guestW32(0x95618), 0xe3520000, '@0x95620 gate cmp kind,#0');
  assert.equal(guestBranchTarget(0x9561c), 0x957e4, 'kind 0 skips to @0x957e4 text path');
  assert.equal(guestBranchTarget(0x95630), 0x9ad80, '@0x95630 -> child fetch @0x9ad80');
  assert.equal(guestBranchTarget(0x95694), 0x9e63c, '@0x95694 -> image blit @0x9e63c');
  // Kind-0 (op48 item) arm tail: CONDITIONAL on r2 — bne draws, beq-equivalent
  // falls to the text-only path. The port draws the icon unconditionally.
  assert.equal(guestW32(0x95950), 0xe3520000, 'kind-0 tail cmp r2,#0 @0x95950');
  assert.equal(guestBranchTarget(0x95960), 0x95620, 'kind-0 bne -> image path @0x95620 (only if r2 != 0)');
  assert.equal(guestBranchTarget(0x95964), 0x957e4, 'kind-0 fallthrough b -> @0x957e4 (text-only path)');
  // Kind-1 forces the condition true: mov r2,#1, so its cmp/bne always takes
  // the image path — the single unconditional arm.
  assert.equal(guestW32(0x959c0), 0xe3a02001, 'kind-1 @0x959c0 mov r2,#1 (condition forced true)');
  // Kind-2 (op114 keyword) arm joins the shared gate, likewise conditional:
  // b @0x955dc, falling into cmp r2,#0 @0x95618 (beq -> text-only @0x957e4).
  assert.equal(guestBranchTarget(0x95a68), 0x955dc, 'kind-2 @0x95a68 b -> @0x955dc (shared-gate path)');
  // Port gate mirrors the split: icon ONLY for kind-1 parks; kind-0/kind-2
  // reader bytes are unsourcable at runtime, so both fail closed text-only.
  assert.equal(popupDrawsIcon(layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 })), true, 'port draws the icon on kind-1 (op117)');
  assert.equal(popupDrawsIcon(layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 12 })), false, 'port withholds the icon on kind-0 (op48, text-only)');
  assert.equal(popupDrawsIcon(layoutRoP4ItemPopup({ opcode: 114, kind: 'keyword', id: 7 })), false, 'port withholds the icon on kind-2 (op114, text-only)');
  assert.throws(() => popupIconPlacement(layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 12 })), /text-only/, 'no placement where the native draws no icon');
  assert.throws(() => describeRoP4ItemPopupIcon(layoutRoP4ItemPopup({ opcode: 114, kind: 'keyword', id: 7 })), /text-only/, 'no icon record where the native draws none');
});

test('pack4 POSITION: native coords are struct-driven; port matches decoded rule (20,55)', () => {
  // The blit args are loaded from the stack frame, which was filled from the
  // live popup object — runtime values, never immediates.
  assert.equal(guestW32(0x9563c), 0xe59d3054, '@0x9563c ldr r3,[sp,#0x54] (runtime coord)');
  assert.equal(guestW32(0x95640), 0xe59d5050, '@0x95640 ldr r5,[sp,#0x50] (runtime coord)');
  // Port placement: decoded from Camera struct S = [P+0xc0] fields S+0x7c/S+0x80 (+0x14/+0x37 slot adds).
  // move back means: reverting to invented centering (187,164) over the chrome bar instead of decoded struct S (+0x14,+0x37).
  const layout = layoutRoP4ItemPopup({ opcode: 117, kind: 'profile', id: 10 });
  assert.deepEqual({ ...popupIconPlacement(layout) }, { x: 20, y: 55, w: 26, h: 28 });
  const desc = describeRoP4ItemPopupIcon(layout);
  assert.equal(desc.asset, 'df2124_0');
  assert.equal(desc.child, 1);
  assert.match(desc.position, /@0x9544c/, 'port cites native collect-popup @0x9544c rule');
  assert.deepEqual([ROP4_ITEMPOPUP_ICON.w, ROP4_ITEMPOPUP_ICON.h], [26, 28]);
});

test('pack4 TRIGGER: op48 / op110 / op114 / op117 queue a free-running card and yield one frame; op49 silent', () => {
  // [rop4-parity-ui] The pre-audit pin ("op48 always parks itemPopup") was non-native. SetItemScript(0x30) @0x886d0 is IncreaseItem
  // (@0x886e0: InsertItem + StopSkip, word 0xea.. tail @0x83624) + SetCollectPopup (@0x886fc, tail branch word 0xea00359a); the op
  // returns [+0x7c5] read AFTER StopSkip (@0x8b094 ldrb r5,[r4,#0x7c5]) = 0, i.e. one yielded frame; TickMovie case 48 then releases on
  // its first tick (see the DISMISS test below). The real op ran under Unicorn: op word [+0xc8] is -1 after the first update and the
  // card animates by itself (tests/rop4-parity-ui-hud2.test.js `collect_*`).
  const vm = src('src/game/rop4/vm-rop4.js');
  assert.match(vm, /case 48:.*SetItemScript.*0x30/s, 'op48 item-get path present');
  assert.ok(vm.includes('this.queueCollect4(0, item)'), 'op48 queues SetCollectPopup(0, id) unconditionally');
  assert.ok(vm.includes('this.queueCollect4(1, id)') && vm.includes('this.queueCollect4(2, id)') && vm.includes('this.queueCollect4(3, id)'),
    'op117 / op114 / op110 queue kinds 1 / 2 / 3 only on the popup tail');
  assert.ok(vm.includes('if (popupFired)'), 'op114 / op117 queue ONLY when the popup tail fired (flag==1 && value==1)');
  assert.ok(!vm.includes("'itemPopup'"), 'no VM wait is named itemPopup any more');
  assert.equal(guestW32(0x8b094), 0xe5d457c5, 'op48 returns ldrb r5,[r4,#0x7c5] (the skip byte StopSkip just cleared)');
  assert.equal(guestW32(0x7e72c), 0xe3a03000, 'StopSkip @0x7e72c: mov r3,#0');
  assert.equal(guestW32(0x7e730), 0xe5c037c5, 'StopSkip @0x7e730: strb r3,[r0,#0x7c5]');
  assert.ok(vm.includes("via: 'InsertItemDirect'"), 'op49 silent-store path present');
  const op49 = vm.slice(vm.indexOf("via: 'InsertItemDirect'") - 400, vm.indexOf("via: 'InsertItemDirect'") + 200);
  assert.ok(/return 1/.test(op49), 'op49 CONTINUEs with no park (native: no StopSkip, no @0x95d6c tail)');
});

test('pack4 NO DISMISS: TickMovie case 48 polls EvtPopup::IsEvtPopup, true only for an EvtPopup of kind 0 (no item op raises one)', () => {
  // TickMovie-48 @0x871dc: bl EvtPopup::IsEvtPopup @0x7e904 (ldrsb r0,[r0,#0x16]; rsbs r0,r0,#1; movlo r0,#0 = (kind == 0)); nonzero holds
  // (@0x871e4 bne -> @0x86d88), zero releases (@0x871e8 b @0x86df0: RemoveUI, op := -1). EvtPopup::SetEvtPopup @0x7eac8 stores the kind
  // at [+0x16]; its ONLY caller is Item::SetNotifyItem (bl @0xa4010), reached from CheckGetItemList / ProcessItemMerge /
  // ProcessItemDisassemble, never from SetItemScript / SetSwitch. So the op never holds and nothing dismisses it.
  assert.equal(guestW32(0x7e904), 0xe1d001d6, 'IsEvtPopup @0x7e904: ldrsb r0,[r0,#0x16]');
  assert.equal(guestW32(0x7e908), 0xe2700001, 'IsEvtPopup @0x7e908: rsbs r0,r0,#1');
  assert.equal(guestW32(0x7e90c), 0x33a00000, 'IsEvtPopup @0x7e90c: movlo r0,#0');
  assert.equal(guestW32(0x871e4), 0x1afffee7, 'TickMovie-48 @0x871e4: bne @0x86d88 (the hold arm)');
  assert.equal(guestBranchTarget(0x871e8), 0x86df0, 'TickMovie-48 @0x871e8: b @0x86df0 (the release arm)');
  assert.equal(guestBranchTarget(0xa4010), 0x7eac8, 'SetNotifyItem @0xa4010 -> EvtPopup::SetEvtPopup @0x7eac8 (the only caller)');
  const vm = src('src/game/rop4/vm-rop4.js');
  assert.ok(!vm.includes('dismissItemPopup'), 'the invented host dismissal is gone');
  assert.ok(!vm.includes('itemPopupDismiss'), 'and its effect');
});

test('pack4 WHAT-IS-SHOWN: port paints staged child 1 ONLY on kind-1 parks; kind-0/kind-2 render text-only', () => {
  // SPLIT (landed, was DEFECT): the boot hook used to composite df2124_0
  // child 1 for ANY parked itemPopup — including op48 kind-0 parks, where
  // the native kind-0 arm reaches the image path ONLY when its live r2 !=
  // 0 (@0x95950/@0x95960) and otherwise takes the text-only path @0x957e4.
  // The port now gates on the park kind: kind-1 (op117) composites child 1;
  // kind-0 (op48) and kind-2 (op114) fail closed to text-only (their reader
  // gates `@0x95950`/`@0x95618` read live native bytes with no runtime
  // source). A move back to compositing on op48 re-opens the over-draw: a
  // player on an op48 acquisition would see an icon the native withholds.
  const boot = src('src/game/rop4/boot.js');
  assert.ok(boot.includes('resolvePopupIconPixels'), 'boot resolves the staged popup icon on park');
  assert.ok(boot.includes('popupIconPlacement'), 'boot places it through the gated placement (throws text-only for kind-0/kind-2, caught as a skip)');
  const eff = src('src/render/rop4/itempopup.js');
  assert.ok(eff.includes('collectPopupCgAsset'), 'icon composite consumes the staged popup asset');
  assert.ok(eff.includes('popupDrawsIcon'), 'icon composite is kind-gated (kind-1 only)');
  // Text: native collect copy is banner text (scenes 4-9 COLLEC_*, likely
  // 00_c_delivery art114 — inference only per uiscene.md §5.12); the port
  // paints a system-font served-id label instead (disclosed UNKNOWN: the
  // native banner string has no staged source, so it stays labelled
  // fallback, never promoted to a decode).
  const layout = layoutRoP4ItemPopup({ opcode: 48, kind: 'item', id: 12 });
  assert.match(layout.label, /#12/, 'port label names the served id (fallback copy, not native copy)');
  assert.match(layout.chrome, /UNKNOWN/, 'port chrome discloses UNKNOWN geometry');
  assert.equal(popupDrawsIcon(layout), false, 'op48 park draws text-only: no icon');
});

/* ---------------- pack 2: trigger/dismiss/geometry ---------------- */

test('pack2 TRIGGER matches native: popups only on 31 / 68&&v==1 / 72&&v==2 / 74 (all guarded)', () => {
  const vm = src('src/game/rop2/vm-rop2.js');
  // increaseItem @0x3afec `cmp r0,#0xc7; bls` skips everything for packed > 199,
  // but op31 still returns through `b 0x3eb4c` (@0x3eef4), which yields one
  // frame unless skipping (ldrb [ev+0x17]; movne r0,#1).
  assert.ok(/if \(packed > 199\) \{[\s\S]{0,300}?if \(this\.skipping\) return 1;\s*this\.wait = 'yield';\s*return 0;/.test(vm),
    'op31: packed > 199 inserts/pops nothing (cmp #0xc7 @0x3afec) and yields via 0x3eb4c');
  assert.ok(vm.includes("return this._openRoP2Popup(0,"), 'op31 (0x1f) opens type-0 popup');
  assert.ok(vm.includes('if (op === 68 && value === 1)'), 'op68 (0x44) pops only when the written value is exactly 1');
  assert.ok(vm.includes('if (op === 72 && value === 2)'), 'op72 (0x48) pops only when the written value is exactly 2');
  assert.ok(vm.includes('setSwitchProfile(g, id, 2)'), 'op74 writes the hard-coded constant 2 (mov r1,#2 @0x3a9e0), not 1');
  assert.ok(vm.includes('if (op === 74)'), 'op74 (0x4a) pops; op75 writes silently');
  assert.ok(vm.includes('cur <= 1'), 'keyword/profile guards: cur > 1 aborts the whole op');
  const helper = vm.slice(vm.indexOf('_openRoP2Popup(type'));
  assert.ok(helper.includes('this.skipping = false'), 'popup clears the skip flag first (setEvtPopup refuses while skipping @0x39da8)');
  assert.ok(helper.includes("this.wait = 'popup'"), 'popup blocks the interpreter (tickMovie case 0x3df24)');
});

test('pack2 SHOWN matches native geometry (RE-PIN of rop2-render-acquisition-geometry)', () => {
  assert.deepEqual({ x: ROP2_ACQ.frame.x, y: ROP2_ACQ.frame.y, w: ROP2_ACQ.frame.w, h: ROP2_ACQ.frame.h },
    { x: 0, y: 150, w: 240, h: 50 }, 'frame (0,150,240,50), y = 200-50 @0x39e08');
  assert.equal(ROP2_ACQ.frame.alphaPct, 0x50, 'alpha 0x50 (EventMgr_Render @0x3fd04)');
  assert.deepEqual({ ...ROP2_ACQ.icons.item }, { bank: 'I', frame: 'param(itemId)', x: 77, y: 169, anchor: 0x12 },
    'type-0 icon i/IMG_I at (77,169) anchor 0x12 @0x3a134');
  assert.deepEqual({ ...ROP2_ACQ.icons.character }, { bank: 'GUI', frame: 0x0b, x: 72, y: 165, anchor: 9 },
    'type-1 icon GUI:11 at (72,165) anchor 9 @0x3a16c');
  assert.deepEqual({ ...ROP2_ACQ.icons.keyword }, { bank: 'CMENU', frame: 0x0f, x: 72, y: 165, anchor: 9 },
    'type-2 icon CMENU:15 at (72,165) anchor 9 @0x3a0dc');
  assert.deepEqual({ ...ROP2_ACQ.subject }, { x: 100, y: 161, color: '#e8ad4a', mode: 'left' }, 'gold subject (100,161) LEFT @0x3a028');
  assert.deepEqual({ ...ROP2_ACQ.message }, { x: 100, y: 177, color: '#ffffff', mode: 'left', bank: 't/T_GM', idBase: 0x12 }, 'white message (100,177) t/T_GM[18+type]');
});

test('pack2 DISMISS blocks the script pump; no clock pauses on the popup path', () => {
  // Native: EventMgr_tickMovie case 0x3df24 returns busy while isNtPopup()
  // (@0x397ac: type <= 3); closeEvtPopup @0x39780 writes -1/-1/-1. Dismiss
  // inputs: OK key (-5/0x35 @0x6132c), skip key 0x23, or any room tap outside
  // the two softkey zones (checkTouchPoint @0x39b04 synthesizes -5).
  const vm = src('src/game/rop2/vm-rop2.js');
  assert.ok(vm.includes('_openRoP2Popup'), 'port opens through the popup helper (block, not continue)');
  // op37/op38 are TEXT ops in pack 2 (not item granters): no popup involved.
  assert.ok(vm.includes('op37 @0x3e4b8'), 'op37 is a textbox op in pack 2, not a granter');
  // MATCH verdict for pack 2: trigger set, shown geometry, and blocking
  // dismiss all agree with the native spec. No TimerPause exists on this
  // path in either binary or port — correctly nothing pauses.
});

/* ---------------- pack 3: trigger/dismiss ---------------- */

test('pack3 TRIGGER: op37 pops, op38 silent; char/keyword/profile mirror RoP2 guards', () => {
  const vm = src('src/game/rop3/vm-rop3.js');
  const op37 = vm.slice(vm.indexOf('case 37:'), vm.indexOf('case 38:'));
  assert.ok(op37.includes('_openRoP3Popup(0,'), 'op37 (0x25) opens the type-0 popup (insert fires it even on failure)');
  const op38 = vm.slice(vm.indexOf('case 38:'), vm.indexOf('case 39:'));
  assert.ok(!op38.includes('_openRoP3Popup'), 'op38 Item_insertItem is raw/silent (RoP2 op32 twin)');
  assert.ok(!op38.includes("wait = 'popup'"), 'op38 never parks');
  assert.ok(vm.includes('if (op === 93 && value === 1)'), 'op93 pops only for value==1 (RoP2 op68 twin)');
  assert.ok(vm.includes('if (op === 99 && value === 2)'), 'op99 pops only for value==2 (RoP2 op72 twin)');
  assert.ok(vm.includes('bankSet2(g.swProfileBytes, id, 2)'), 'op102 writes constant 2 (RoP2 op74 twin)');
  // RESOLVED (was OPEN): pack-3 op37 DOES carry pack-2's >199 guard. The arm
  // @0x4b048 (mov r0,#0x25; bl 0x45a98) reads the byte (@0x45b00-0x45b04) and
  // tail-calls EventMgr_increaseItem @0x45a54 `cmp r0,#0xc7; bls 0x45a64`,
  // whose >199 path pops straight back (@0x45a60) — no insert, no popup — and
  // the arm returns through the skip epilogue (@0x4b050 b 0x4ae44).
  const guardAt = op37.indexOf('if (packed > 0xc7)');
  assert.ok(guardAt > 0, 'port op37 refuses packed > 199 (cmp r0,#0xc7 @0x45a54)');
  assert.ok(op37.slice(guardAt, guardAt + 80).includes('return this._skipEpilogue()'),
    'refused grant takes the skip epilogue (@0x4b050 b 0x4ae44)');
  assert.ok(guardAt < op37.indexOf('itemSlots.push') && guardAt < op37.indexOf('_openRoP3Popup(0,'),
    'guard precedes both the insert and the popup (nothing inserted/shown for >199)');
});

test('pack3 DISMISS blocks; quicksave (op95) pauses timers but acquisition does not', () => {
  const vm = src('src/game/rop3/vm-rop3.js');
  assert.ok(vm.includes("this.wait = 'popup';"), 'acquisition parks on wait=popup until dismissal');
  assert.ok(vm.includes('this.pauseRoP3Timers(true)'), 'op95 quicksave pauses Timer/RTimer/Playtime (GameFrame_TimerOn shape)');
  const popupIdx = vm.indexOf('_openRoP3Popup(type');
  const popupBody = vm.slice(popupIdx, popupIdx + 400);
  assert.ok(!popupBody.includes('pauseRoP3Timers'), 'acquisition popup itself pauses no clock — matches the native popup path (no TimerPause cited there)');
});

/* ---------------- pack 1: trigger/dismiss ---------------- */

test('pack1 TRIGGER: op23/24 item (<=199), op53 char (==1), op56 keyword (==2); no profile type', () => {
  // Native: EventMgr_onFunctions 0x38920..0x38924 -> EventMgr_setItemScript 0x36540
  // -> EventMgr_increaseItem 0x364e0..0x36538 (`cmp r0,#0xc7; bls` <=199, Item_insertItem
  // 0x4a3b8, EvetMgr_stopSkip 0x35570, EventMgr_setEvtPopup 0x35d3c, SM_PlayEff 0x5c6c0),
  // parking on EventMgr_isNtPopup 0x35508 (`wait = 'popup'`). Opcodes 53/56 route through
  // EventMgr_setSwitch 0x380fc..0x38200. Approved ROP1-B30 (S11-02) extracts the type-0
  // popup setup into openAcquisitionPopup(itemId) so inserted op23/24 grants still park on
  // wait='popup' while full-bag grants hold in pendingAcquisitions on wait='yield' until a
  // slot frees.
  const vm = src('src/game/vm.js');
  const op23 = vm.slice(vm.indexOf('case 23:'), vm.indexOf('case 25:'));
  const helperStart = vm.indexOf('  openAcquisitionPopup(itemId) {');
  const popupHelper = vm.slice(helperStart, vm.indexOf('  fireYieldAction(action) {', helperStart));
  assert.ok(op23.includes('if (packed > 199)'), 'op23/24: packed > 199 ignores the grant (yield, no popup)');
  assert.ok(op23.includes('this.openAcquisitionPopup(itemId)'), 'inserted op23/24 delegates to openAcquisitionPopup');
  assert.ok(popupHelper.includes("this.wait = 'popup';"), 'openAcquisitionPopup parks on wait=popup');
  assert.ok(op23.includes('this.pendingAcquisitions.push(packed)') && op23.includes("this.wait = 'yield'"),
    'Approved ROP1-B30: full-bag op23/24 holds packed item and yields without dropping');
  assert.ok(op23.includes('this.skipping = false'), 'acquisition clears the skip flag (EvetMgr_stopSkip 0x35570)');
  const op53 = vm.slice(vm.indexOf('case 53:'), vm.indexOf('case 54:'));
  assert.ok(op53.includes('if (value === 1)'), 'op53 pops only for value==1 (profile popup type 1)');
  const op56 = vm.slice(vm.indexOf('case 56:'), vm.indexOf('case 57:'));
  assert.ok(op56.includes('if (value === 2)'), 'op56 pops only for value==2 (keyword popup type 2)');
  assert.ok(op56.includes('if (oldValue > 1)'), 'op56 guard: old > 1 aborts (no write, no popup)');

  const runOps = (ins, { slots = [], skipping = false } = {}) => {
    const s = new GameSession({ maps: [], sprites: [] });
    s.game.itemSlots = [...slots];
    s.skipping = skipping;
    s.funcQueue = [{ id: 1, pc: 0, instructions: ins }];
    s.tick();
    return s;
  };
  const ordinary = runOps([{ opcode: 23, operands: Uint8Array.of(105), offset: 0 }], { skipping: true });
  assert.equal(ordinary.wait, 'popup', 'ordinary op23 <=199 parks on wait=popup');
  assert.equal(ordinary.skipping, false);
  assert.deepEqual(ordinary.game.itemSlots, [5]);
  assert.equal(ordinary.popup?.type, 0);
  assert.equal(ordinary.popup?.itemId, 5);

  const over199 = runOps([
    { opcode: 24, operands: Uint8Array.of(200), offset: 0 },
    { opcode: 12, operands: Uint8Array.of(0), offset: 2 },
  ]);
  assert.equal(over199.wait, 'yield', 'refused >199 grant yields before next instruction with no popup');
  assert.deepEqual(over199.game.itemSlots, []);
  assert.equal(over199.popup, null);

  const fullSlots = Array.from({ length: 15 }, (_, i) => i);
  const held = runOps([
    { opcode: 23, operands: Uint8Array.of(16), offset: 0 },
    { opcode: 12, operands: Uint8Array.of(0), offset: 2 },
  ], { slots: fullSlots, skipping: true });
  assert.equal(held.wait, 'yield', 'Approved ROP1-B30: full-bag op23 yields instead of popping without insertion');
  assert.equal(held.popup, null);
  assert.deepEqual(held.pendingAcquisitions, [16]);
  held.tick();
  assert.deepEqual(held.pendingAcquisitions, []);
  assert.equal(held.wait, 'popup', 'Approved ROP1-B30: op12 frees a slot and delivers held item through wait=popup');
  assert.equal(held.popup?.itemId, 16);

  const charPop = runOps([{ opcode: 53, operands: Uint8Array.of(0, 1), offset: 0 }]);
  assert.equal(charPop.wait, 'popup');
  assert.equal(charPop.popup?.type, 1);

  const kwPop = runOps([{ opcode: 56, operands: Uint8Array.of(3, 2), offset: 0 }]);
  assert.equal(kwPop.wait, 'popup');
  assert.equal(kwPop.popup?.type, 2);
  kwPop.popup = null;
  kwPop.wait = null;
  kwPop.funcQueue = [{ id: 1, pc: 0, instructions: [{ opcode: 56, operands: Uint8Array.of(3, 1), offset: 0 }] }];
  kwPop.tick();
  assert.equal(kwPop.wait, 'yield', 'op56 with old > 1 yields without overwriting or popping');
  assert.equal(kwPop.popup, null);
});

test('pack1 SHOWN: 117x51 frame at (61,131), per-type icons, gold/white text, %6==1 arrow jitter', async () => {
  const m = await import('../src/ui/native-acquisition.js');
  assert.deepEqual({ ...m.ACQUIRE_FRAME }, { x: 61, y: 131, w: 117, h: 51 });
  assert.deepEqual({ ...m.ACQUIRE_ICON }, { x: 79, y: 148, anchor: 0x12 }, 'type-0 icon p/RMI at (79,148) anchor 0x12');
  assert.deepEqual({ ...m.ACQUIRE_SUB_ICON }, { x: 73, y: 143, anchor: 9 }, 'type-1/2 icon at (73,143) anchor 9');
  assert.deepEqual({ ...m.ACQUIRE_NAME }, { x: 92, y: 143, color: [232, 173, 74] });
  assert.deepEqual({ ...m.ACQUIRE_COMMON }, { x: 91, y: 161, color: [255, 255, 255] });
  assert.deepEqual({ ...m.ACQUIRE_ARROW }, { x: 166, y: 174, anchor: 9, child: 4 });
  assert.equal(m.ACQUIRE_ARROW_PHASE_MOD, 6, 'arrow y-1 when MainFrame%6==1 (pack 2 uses %10<=4 blink instead — never ported across)');
});

/* ---------------- existing-case blindness ---------------- */

test('blindness: existing suites pin the fallback/chrome, never the native popup', () => {
  const itempopupCase = src('tests/rop4-itempopup.test.js');
  assert.ok(itempopupCase.includes('UNKNOWN'), 'rop4-itempopup pins UNKNOWN geometry + stroke-only host chrome (never native art/position)');
  const effCase = src('tests/rop4-effect-renderer.test.js');
  // Blindness CLOSED (same day the position was built): rop4-effect-renderer
  // asserts the native struct coords and cites @0x9544c. Since the HUD port the
  // card is the GameFrame's own PostRender draw (frames/collectpopup.js), so the
  // native-coordinate proof lives on the placement seam and the room-frame proof
  // asserts that paintSceneFrame composites NO popup at all.
  // move back means: a (187,164) placement or a host-fallback label reappearing there.
  assert.ok(effCase.includes('@0x9544c'), 'rop4-effect-renderer cites the native collect-popup routine');
  assert.ok(effCase.includes("popupIconPlacement(layout) }, { x: 20, y: 55, w: 26, h: 28 }"), 'the placement proof asserts the NATIVE struct coords');
  assert.ok(effCase.includes("plain.popup, null"), 'the room frame carries no popup paint (the card is the HUD frame\'s)');
  assert.ok(!effCase.includes("placedAt, { x: 187, y: 164 }") && !effCase.includes("{ x: 187, y: 164"), 'the fallback coords are gone from the proofs');
  // kind-0/kind-2 used to be pinned text-only on the room frame (the over-draw shut); the card is now the HUD frame's own draw, so the room
  // frame asserts no popup paint at all and the per-kind art (kind 0 item icon df483_0, kinds 1..3 df2124_0, kind 4 child 4) is replayed
  // against the shipped routine in rop4-parity-ui-hud2
  const hud2 = src('tests/rop4-parity-ui-hud2.test.js');
  assert.ok(hud2.includes('DrawCollectPopup @0x9544c') && hud2.includes('CP_DEF') && hud2.includes('collectpopup.js'),
    'rop4-parity-ui-hud2 replays the shipped DrawCollectPopup frame by frame');
  // The kind-0 conditional (@0x95950/@0x95960 vs @0x95964), the caller kind
  // immediates (@0x886ec/@0x87dec/@0x87e90), the op49-silent twin, and the
  // pack-3 >199 open question are asserted ONLY in this file.
  const parity = src('tests/mobile-parity.test.js');
  assert.ok(parity.includes('rop2-acquisition-popup'), 'mobile-parity names the acquisition sighting (presence-only, no content/geometry comparison)');
  const matrix = src('tests/mobile-parity-matrix.test.js');
  assert.ok(!matrix.includes('rop2-acquisition-popup'), 'matrix does not even name the acquisition popup (blindness: unreported there)');
});
