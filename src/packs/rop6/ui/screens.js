/** RoP6 (회색도시 2) screen layer: mount a shipped form so a finger can use it.
 *
 * Round 3 settled WHICH forms exist and WHICH open (`src/ui/rop6/forms.js`
 * ROP6_FORM_MAP — now 50 local / 4 server-fed / 2 never after the P6-X H7
 * + [p6-EB §S7] + P6-CI D1 + P6-TM H2 reclassifications (EpisodeMenu,
 * RecommendMenu, shop/cashshop/postbox, theater 43..56 rows local). This module turns the local ones —
 * prioritised by the reachability fixture's verdict seams (talent 315, qte 181,
 * minigame 101; tests/fixtures/rop6-vm/reachability.json) — into screens a real
 * tap drives.
 *
 * It is built ONLY on pack-6's re-derived model (forms/hittest/input), never on
 * pack 5's reshuffled-kind or link-gate assumptions (J-ui §2: the factory moved
 * Button..SplitCell +1 and the Register gate is the record link word, not id
 * bit0 — anything built on pack 5's numbers mis-builds). A form is opened with the
 * RUNTIME "shown" view: Show(1) clears id bit15 (@0x1ba4a0-0x1ba4a6), which is what
 * reveals the authored-hidden answer cells (talk @836 is already visible; the
 * Sel2/Sel3 and Talent rows ship authored-hidden at id-word 0xc001).
 *
 * Census seams -> local form ids (ROP6_FORM_MAP drivers, all byte-cited in
 * forms.js) — see ROP6_SEAM_SCREENS below.
 *
 * P6-X H4 CORRECTION (the round-4/5 gate; settles this file's stale rows):
 * the net-family parks are NOT verdicts and NOT refused verdicts. The engine
 * releases every one of them locally (EndScript `strb.w 1,[r0,#0x36d]`
 * @0x1486c4 + `str r4,[r3,#0x1ac]` @0x1486ce, reached offline by
 * IngameMain::NotifyResume bl @0x17794a, the NetCB error legs @0x14858a and
 * the popup-OK leg), and `src/game/rop6/vm.js` now drives network/clear/
 * costume as motion parks released by `resolveNet` (ROP6_VM_NET_PARK_KINDS).
 * What those seams LACK is offline CONTENT — ops 114/116/198/79/197 construct
 * no form on the device either (save/run/bit-write lanes), so they stay
 * `motion` rows with a named no-content note. The ONLY surviving server-side
 * refusal in this registry is the costume/episode purchase GRANT (the single
 * 2-bit-pool writer is the NetCB lane SetCosBuyState @0x151f54 tail b.w
 * Set2BitSwitch @0x150238 @0x151f76 — offline no grant ever lands).
 * Refusal contract, settled: seam OPENING never throws at a caller
 * (`openRoP6Seam` returns named info for motion rows and unknown-ish kinds);
 * the only throws in this file are ARGUMENT validation (`mountRoP6Screen`
 * bad form, `roP6TalentSurface`/`roP6QteSurface` wrong form id,
 * `openRoP6Seam` unknown kind) and they throw named RoP6UiErrors.
 * `rop6MinigameFormForOp` is a pure lookup: it returns `null` off the
 * 225..230 band (P6-X contract decision; it no longer throws).
 *
 * P6-S CORRECTIONS to this file's round-4 state (each byte-derived from the
 * pack-6 guest THIS round; record `.analysis/rop6/audit/S-touch.md`):
 *   - costume is NOT "no offline form": the economy screen is CharacterMenu
 *     (form 20) with named handlers (`m_pnlCostume_HeadArea__OnKeypress`
 *     @0x182e85, arrow pairs @0x180c25/@0x180c45/@0x180c15/@0x180c35,
 *     `m_sgCostume_DefaultBtn__OnAction` @0x183a65) over the local GS arrays
 *     wear@0x33c/buy@0x340 + 2-bit owned pool @0x344 (GetCosData @0x151eb9,
 *     GetCosBuyState @0x152090, SetCosData @0x1520ac, SaveCosData @0x151da9).
 *     Only the PURCHASE GRANT stays the server verdict (ops 246/247 park).
 *     The row became `local` with `park` naming the remaining grant leg
 *     (P6-X: the park itself is motion — vm.js releases it via resolveNet).
 *   - the minigame op->form selection O-screens refused IS derivable: each
 *     op's stage-2 body calls exactly one `MiniGame_*::Create` (opcodes.js
 *     `calls` column, verified against .dynsym this round) — see
 *     ROP6_MINIGAME_OP_FORM below.
 *   - the QTE band names its five widgets from `.dynsym` (Play_Timing
 *     @0x1a9c0d, Play_Slide @0x1a9c8d, Play_TabRush @0x1a9d05, Play_Tab
 *     @0x1a9d69, Play_Rush @0x1a9de9, Play_Release @0x1a9e61, gate
 *     IsActivated @0x1a9b35); the verdict stays refused (P6-R owns the rules).
 *
 * Pure: no canvas, no DOM. Coordinates are design units == surface px at the
 * default zoom (J-ui §1.1, 1 design unit = 1 px), so a host feeds raw touch px.
 * Records: `.analysis/rop6/audit/O-screens.md`, `.analysis/rop6/audit/S-touch.md`,
 * `.analysis/rop6/audit/X-screens2.md` (this round's H4/H7 + episode lane).
 * @module ui/rop6/screens
 */
import { rop6UiError, isRop6UiError } from './errors.js';
import { ROP6_ID_HIDDEN, ROP6_ID_SELF_HIT, ROP6_ID_TOUCHABLE_MASK, rop6FormClassById } from './forms.js';
import { formHitAt, isAreaInner } from './hittest.js';
import { createUiSession, dispatchKeypress, ROP6_TOUCHTYPE_RELEASE_IN } from './input.js';
import { ROP6_TALENT_ANSWER_CELLS, ROP6_TALENT_BINDS, ROP6_TALENT_PAIR, ROP6_TALENT_STATE_SHOW, rop6UiFormElements } from './binder.js';
import { backRoP6Popup, closeRoP6Popup, mountRoP6Popup, showRoP6Popup, stepRoP6Popup, tapRoP6Popup } from './popup.js';
import { ROP6_POPUP_DIM_ALPHA, popupPaintOps } from '../render/popup-paint.js';
import { mountRoP6SummaryScreen } from './summary.js';
import { mountRoP6BacklogScreen } from './backlog.js';
import { createRoP6ItemPop, createRoP6MapBanner, createRoP6Mono, createRoP6SkipAuto, mountRoP6TalkextrasForm, roP6BannerTap, roP6CommonTap, roP6ItemPopTap, roP6NarrTap, roP6OnlySkipTap, roP6TalkAutoToggle, roP6TalkTap } from './talk-extras.js';
import { createRoP6ScreenRate, mountRoP6ScreenRate, roP6ScreenRateShouldShow, roP6ScreenRateTap } from './screen-rate.js';
import { createRoP6EventPopup, mountRoP6EventPopup, roP6EventPopupTap } from './event-popup.js';
import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';

const policyOf = (opts) => (
  opts && (opts.patchPolicy != null || typeof opts.patchMode === 'string' || typeof opts.search === 'string')
    ? resolveRoP6PatchPolicy(opts)
    : null
);

const EPISODE_MODEL_POLICY = new WeakMap();

/**
 * op -> the MiniGame form the op actually constructs, settled for ALL 9
 * THEATER ops 225-233 by joining each stage-2 case body's `Create` call target
 * against `.dynsym` in `libmyst2.theater.5579f076.arm32` (preserving ORIGINAL
 * `@0x...` citations from `libmyst2.original.4a6c17d3.arm32` alongside THEATER):
 *   225 -> form 8  (`MiniGame_Lockpick::Create`   THEATER @0x1f7548 / ORIGINAL @0x1a30e8)
 *   226 -> form 9  (`MiniGame_Jigsaw::Create`     THEATER @0x1f6268 / ORIGINAL @0x1a1e08)
 *   227 -> form 10 (`MiniGame_Scratch::Create`    THEATER @0x1fa70c / ORIGINAL @0x1a62d4)
 *   228 -> form 11 (`MiniGame_Keypad::Create`     THEATER @0x1ff828 / ORIGINAL @0x1a99a4, normal)
 *   229 -> form 11 (`MiniGame_Keypad::CreateType2`THEATER @0x1ff7d0, type2 `[+0x1e0]=1`)
 *   230 -> form 11 (`MiniGame_Keypad::Create`     THEATER @0x1ff828, bool=1 morse)
 *   231 -> form 12 (`MiniGame_RollNumber::Create` THEATER @0x1fe678 / ORIGINAL @0x1a8bec)
 *   232 -> form 13 (`MiniGame_DialLock::Create`   THEATER @0x1fba3c / ORIGINAL @0x1a7604)
 *   233 -> form 42 (`MiniGame_PassDecode::Create` THEATER @0x1fd9b4, r1=42 @0x1fd9d2)
 */
export const ROP6_MINIGAME_OP_FORM = Object.freeze({
  225: 8, // MiniGame_Lockpick::Create THEATER @0x1f7548 (ORIGINAL @0x1a30e8)
  226: 9, // MiniGame_Jigsaw::Create THEATER @0x1f6268 (ORIGINAL @0x1a1e08)
  227: 10, // MiniGame_Scratch::Create THEATER @0x1fa70c (ORIGINAL @0x1a62d4)
  228: 11, // MiniGame_Keypad::Create THEATER @0x1ff828 (ORIGINAL @0x1a99a4, normal)
  229: 11, // MiniGame_Keypad::CreateType2 THEATER @0x1ff7d0 (type2)
  230: 11, // MiniGame_Keypad::Create THEATER @0x1ff828 (bool=1 morse)
  231: 12, // MiniGame_RollNumber::Create THEATER @0x1fe678 (ORIGINAL @0x1a8bec)
  232: 13, // MiniGame_DialLock::Create THEATER @0x1fba3c (ORIGINAL @0x1a7604)
  233: 42, // MiniGame_PassDecode::Create THEATER @0x1fd9b4 (r1 = 42 @0x1fd9d2)
});

/**
 * The op -> form lookup behind ROP6_MINIGAME_OP_FORM. P6-X contract decision
 * (gate H4): this is a PURE LOOKUP — off-band ops return `null`, they do NOT
 * throw (the file's refusals-returned-never-thrown promise now holds for the
 * whole module; callers that require a form must check for null).
 */
export function rop6MinigameFormForOp(op) {
  return ROP6_MINIGAME_OP_FORM[op] ?? null;
}

/** The QTE widgets, one per park op, named from .dynsym (record S-touch):
 *  op135 Play_Rush @0x1a9de9, op136 Play_Release @0x1a9e61, op137
 *  Play_Timing @0x1a9c0d, op138 Play_Slide @0x1a9c8d, op139 Play_TabRush
 *  @0x1a9d05 (SYNC — no park, vm case 139), op140 Set_TabRushNode @0x1a9af4
 *  (config), op141 Play_Tab @0x1a9d69. Element classes
 *  QTEElementTab/Timer/Rush/Release/TabRush __ChangeState lanes @0x1a3195..
 *  (registry row 36 cite). */
export const ROP6_QTE_KINDS = Object.freeze({
  135: { kind: 'rush', fn: 0x1a9de9, parks: true },
  136: { kind: 'release', fn: 0x1a9e61, parks: true },
  137: { kind: 'timing', fn: 0x1a9c0d, parks: true },
  138: { kind: 'slide', fn: 0x1a9c8d, parks: true },
  139: { kind: 'tabrush', fn: 0x1a9d05, parks: false }, // park byte 0 -> SYNC
  140: { kind: 'tabrush-node', fn: 0x1a9af4, parks: true },
  141: { kind: 'tab', fn: 0x1a9d69, parks: true },
});

/**
 * One row per census seam kind -> the local form(s) that present it, or a
 * named motion/no-content note. `blocks` counts are pinned to the SHIPPED
 * reachability fixture (tests/fixtures/rop6-vm/reachability.json tally —
 * talent 315, qte 186, minigame 101; the P6-X refresh: the old 309/171/86/162/
 * 1333/6 numbers are the round-3/round-4 fixture, superseded when the net
 * parks moved to motion). `verdict`:
 *   - 'local'  a shipped form presents the seam (ROP6_FORM_MAP driver, cited);
 *   - 'motion' no form exists on the device either — the VM releases the park
 *     through resolveNet; opening returns named info, never throws.
 * The purchase GRANT (costume op246/247, episode short unlock) is the only
 * server-side refusal left — its park releases locally but no offline lane
 * writes the owned bit, so the refusal belongs to the GRANT, not the park.
 */
export const ROP6_SEAM_SCREENS = Object.freeze({
  talk: { census: 'print (motion)', blocks: 4636, formIds: [2, 16], verdict: 'local', cite: 'ManageShowForm<EventTalk> @0x163e99; EventTalkNarr @0x163f91 (forms.js)' },
  choice: { census: 'tap', blocks: 149, formIds: [4, 5], verdict: 'local', cite: 'ManageShowForm<EventSelectTwo> @0x164205 / <Three> @0x164441 (forms.js)' },
  itempop: { census: 'tap', blocks: null, formIds: [15], verdict: 'local', cite: 'ShowForm<ItemPop> @0x148b15 <- GameScript::SetThreadFunc @0x14ac58 (forms.js)' },
  printpopup: { census: 'tap', blocks: null, formIds: [3], verdict: 'local', cite: 'CommonPop::CreateForm @0x18f7f0 / ShowPopup_* @0x18f806.. (forms.js)' },
  talent: { census: 'motion park (fixture: no talent seam remains)', blocks: null, formIds: [23], verdict: 'local', cite: 'ManageShowForm<Talent> @0x15ccb9 <- EventTalent::StartTalent @0x15cdb1 tail b.w @0x15ce2c; [loop step 5] the five talent ops ride talk MOTION (ProcessStart +0x274>4 @0x15a68c via the resolve path @0x148252/@0x148224/@0x1481fc) and answers fire modelessly via session.resolveTalent (QuitSelectState @0x15bc9c shape); the cell->member->handler JOIN is P6-AD (binder.js ROP6_TALENT_ANSWER_CELLS)', joinCite: 'P6-AD binder lane: blob name rec+0x10 (pool @0x1b8264-@0x1b8272) -> Register insert @0x1127b8 -> map[name] @0x113150 -> member; bind id2 OnAction @0x12be0a/@0x12bee0/@0x12be46/@0x12befa -> stubs 0x11000d/0x110085/0x110031/0x11009d -> Talent::_sgYesBut{0,1}/_sgNoBut{0,1}__OnAction @0x15b45d/0x15b445/0x15b451/0x15b439', park: { refusal: 'rop6-ui-talent-verdict-unresolved', cite: 'nothing parks (315 roots = 310 done + 5 now-qte); each answer still needs its earned tap — session.resolveTalent(scp) fires the op145 triple modelessly (loop H-BB3); the finger reports the unresolved verdict per talent state' } },
  minigame: { census: 'fixture seam:wait:minigame', blocks: 101, formIds: [8, 9, 10, 11, 12, 13], verdict: 'local', cite: 'op225->Create @0x1a30e8 Lockpick, op226->@0x1a1e08 Jigsaw, op227->@0x1a62d4 Scratch, op228->@0x1a99a4 Keypad, op229->@0x1a8bec RollNumber, op230->@0x1a7604 DialLock (.dynsym-verified; O-screens REFUSAL RETIRED by P6-S); the keypad digit lane is settled P6-X (keypad.js). THEATER (P6-AW round 10, verified): form 42 (gameui 1_41.bin, 69 named elements) is the PassDecode surface — T233 Create @0x1fd9b4, ShowForm(42) @0x1fd6b4, r1 = 42 @0x1fd9d2, wire ids 0..11 digits + 12 back + 13 enter (OnKeyPress legs @0x1fd592/@0x1fd5a8); form 11 (1_10.bin, 51 elements) carries BOTH key grids — normal m_sprKeyPush_{1..9,Star,0,Sharp} vs m_sprKeyPush_Morse_* at the SAME rects (12/12 digit twins same-rect; Back/Enter shared), the T230 bool selects the skin (widget sets @0x1ff604; Create @0x1ff828 / CreateType2 @0x1ff7d0, r1 = 11)', opForm: ROP6_MINIGAME_OP_FORM },
  qte: { census: 'fixture seam:wait:qte', blocks: 186, formIds: [36], verdict: 'local', cite: 'Tutorial::Run @0x1548b8 + MiniGame_QTE Play_{Timing@0x1a9c0d,Slide@0x1a9c8d,TabRush@0x1a9d05,Tab@0x1a9d69,Rush@0x1a9de9,Release@0x1a9e61}; gate IsActivated @0x1a9b35; ops 135-141 park (vm ROP6_VM_WAITS.qte=null — never auto-resolved); [loop step 5] 181 + 5 blocks whose talent leg now drives through to a qte park', kinds: ROP6_QTE_KINDS, verdictRefusal: 'rop6-ui-qte-verdict-unresolved' },
  // P6-X refresh of the P6-S row: the op246/247 PARK releases locally like the
  // rest of the net family (vm ROP6_VM_NET_PARK_KINDS includes costume;
  // EndScript strb @0x1486c4). The census no longer counts costume roots at
  // all (they drive to done), so blocks is null. What stays server-only is
  // the GRANT: SetCosBuyState's only callers are NetCB/Init lanes (T-gate2
  // §1b), so an offline buy never lands an owned bit.
  costume: { census: 'motion park (fixture: no costume seam remains)', blocks: null, formIds: [20], verdict: 'local', cite: 'screen: CharacterMenu form 20 (m_pnlCostume_HeadArea__OnKeypress @0x182e85, arrow bodies @0x180c14-@0x180c52 -> UIHelper_ScrollContainer Prev @0x19e548 / Next @0x19e560, DefaultBtn @0x183a65) over wear@GS+0x33c/buy@GS+0x340 + 2-bit owned@GS+0x344 (GetCosData @0x151eb9, GetCosBuyState @0x152090, SetCosData @0x1520ac, SaveCosData @0x151da9 -> A sub-slot 7); PARK ops 246/247: GetCosBuyState @0x152090 + StartScriptNetwork @0x1484f8 releases via resolveNet', park: { refusal: 'rop6-ui-cos-buy-is-server-verdict', cite: 'the grant has NO offline writer: the ONLY buy write is the T23-grant leg @0x199e16-@0x199e58 (bl SetCosBuyState(char,part,cos,2) @0x199e58 -> @0x151f54, tail b.w Set2BitSwitch @0x150238 @0x151f76) — NetCB_BuyCostume @0x183785 only re-reads (GetCosBuyState @0x152090 @0x1837d6, cmp #2 @0x1837da) + repaints, never writes (H-AM4); the park itself is motion (vm.js ROP6_VM_WAITS.costume=resolveNet); InitCosBuyableData @0x151f88 seeds only the BASE pool state 2 (@0x151fd8-@0x151ff0); a tap grants nothing' } },
  clear: { census: 'motion park (no offline form on device either)', blocks: 0, formIds: [], verdict: 'motion', refusal: 'rop6-ui-no-offline-content', cite: 'ops 79/197 SetSwitchClear @0x1485a0: LOCAL bl SetEpiState @0x1485bc (value 3 = cleared @GS+0x32550) + Save @0x19c838 + StartScriptNetwork(0x22) @0x1485da; the park releases via resolveNet (EndScript @0x1486c4); no form is constructed — the refusal names the MISSING CONTENT, not a stopped loop' },
  network: { census: 'motion park (no offline form on device either)', blocks: 0, formIds: [], verdict: 'motion', refusal: 'rop6-ui-no-offline-content', cite: 'ops 114/116 Save @0x14ab54 + 198 Run — StartScriptNetwork @0x1484f8 parks [eng+0x36d] and releases locally (NetCB error legs @0x14858a, NotifyResume->EndScript @0x17794a/@0x1486c4); the success leg stores a CONSTANT 1 (@0x148594-9a), so no response content is ever shown or read (T-gate2 THE OFFLINE VERDICT)' },
});

/** Census-seam kinds this layer can actually open, sorted by reach. */
export function rop6OpenableSeams() {
  return Object.keys(ROP6_SEAM_SCREENS)
    .filter((k) => ROP6_SEAM_SCREENS[k].verdict === 'local' && ROP6_SEAM_SCREENS[k].formIds.length > 0)
    .sort((a, b) => (ROP6_SEAM_SCREENS[b].blocks ?? 0) - (ROP6_SEAM_SCREENS[a].blocks ?? 0));
}

/** A "shown" id-word view: clear bit15 (Show @0x1ba4a0) so hidden cells become
 *  hit-testable, leaving every other bit (self-hit, drag, swallow, modal) intact. */
export function rop6ShownIdWord(control) {
  return ((control.idWord >>> 0) & ~ROP6_ID_HIDDEN) >>> 0;
}

/** Controls visible+tappable in the shown view: `(shown & 0x1c000) == 0x4000`. */
export function rop6ScreenControls(form) {
  return form.regOrder
    .filter((c) => (rop6ShownIdWord(c) & ROP6_ID_TOUCHABLE_MASK) === ROP6_ID_SELF_HIT)
    .map((c) => ({
      control: c,
      offset: c.offset,
      kindName: c.kindName,
      id16: c.id16,
      authoredHidden: (c.idWord & ROP6_ID_HIDDEN) !== 0,
      rect: { x: c.runtimeX, y: c.runtimeY, w: c.runtimeW, h: c.runtimeH },
    }));
}

/**
 * Mount one shipped form as a tappable screen. `runtime` optional: {originX,
 * originY, runtimeW, runtimeH, formIdWord} for a host that has repositioned the
 * form (ShowForm -> SetFormPos centers at origin (0,0) at the default viewBox).
 * Returns a session-driven screen whose `tap(designX, designY)` performs a real
 * press+release and reports the control that ACTIVATED (release inside, type 3).
 *
 * @param {object} form parsed form (parseRoP6Form result).
 * @param {{wiring?:Map, handlers?:Map, runtime?:object, showHidden?:boolean, idWordOf?:Function}} opts
 *  `idWordOf`, when supplied, overrides the runtime id-word view per control
 *  (P6-AZ: the in-game menu hides its Save/Load touch twins exactly the way
 *  `InGameMenu::__Init` does — `Show([+0x12c],0)` @0x178c9a,
 *  `Show([+0x130],0)` @0x178ca6 — while keeping every other control authored).
 */
export function mountRoP6Screen(form, opts = {}) {
  if (!form || !Array.isArray(form.children)) {
    throw rop6UiError('bad-form', 'mount needs a parseRoP6Form result');
  }
  const runtime = opts.runtime ?? {};
  const idWordOf = opts.idWordOf ?? (opts.showHidden === false ? undefined : rop6ShownIdWord); // default: the shown view
  const hitOpts = {
    originX: runtime.originX ?? 0,
    originY: runtime.originY ?? 0,
    runtimeW: runtime.runtimeW,
    runtimeH: runtime.runtimeH,
    formIdWord: runtime.formIdWord,
    idWordOf,
  };
  const session = createUiSession(form, {
    ...runtime,
    wiring: opts.wiring ?? new Map(),
    idWordOf,
    patchPolicy: policyOf(opts),
  });
  const formOrigin = { x: hitOpts.originX, y: hitOpts.originY, runtimeX: hitOpts.originX, runtimeY: hitOpts.originY };
  const screen = {
    form,
    formId: form.formId,
    driver: rop6FormClassById(form.formId).driver,
    verdict: rop6FormClassById(form.formId).verdict,
    controls: rop6ScreenControls(form),
    session,

    /** Which shown, touchable control a raw design point resolves to (mirrors
     *  `cflUiForm::HitTest` @0x1b8e65 + HitTestImpl walk-up @0x1bd2aa). */
    hitAt(dx, dy) {
      const hit = formHitAt(form, Math.trunc(dx), Math.trunc(dy), hitOpts);
      if (!hit || !hit.control) return hit ? { form: true, control: null } : null;
      return { offset: hit.control.offset, kindName: hit.control.kindName, id16: hit.control.id16, chain: hit.chain };
    },

    /** A real tap: press then release at one design point. Reports the control the
     *  touch resolved to and whether the release landed INSIDE it (the engine's
     *  type-3 activation, J-ui §1.3). With `handlers` wired, its dispatch result. */
    tap(dx, dy) {
      const x = Math.trunc(dx);
      const y = Math.trunc(dy);
      const hit = screen.hitAt(x, y);
      const onControl = Boolean(hit && hit.offset !== undefined);
      const control = onControl ? hitChainControl(screen, hit.offset) : null;
      const inside = onControl && isAreaInner(control, x, y, (hit.chain ?? []).concat([formOrigin]));
      session.press(x, y);
      const up = session.release(x, y);
      const pub = {
        x, y,
        status: up.status,
        hit: onControl ? hit.offset : null,
        hitKind: onControl ? hit.kindName : null,
        hitId16: onControl ? hit.id16 : null,
        releasedInside: inside,
        // The engine activates on a RELEASE INSIDE (type 3); a press alone never does.
        activated: onControl && inside && up.status !== 'miss'
          && (up.status === 'fire' ? up.event.touchType === ROP6_TOUCHTYPE_RELEASE_IN : true),
        touchType: up.status === 'fire' ? up.event.touchType : null,
      };
      if (up.status === 'fire' && opts.handlers) {
        try { pub.dispatched = dispatchKeypress(form, up, opts.handlers).result; } catch (err) {
          if (isRop6UiError(err)) pub.dispatchError = err.code; else throw err;
        }
      }
      screen.last = pub;
      return pub;
    },
  };
  return screen;
}

function hitChainControl(screen, offset) {
  return screen.controls.find((c) => c.offset === offset)?.control
    ?? screen.form.regOrder.find((c) => c.offset === offset);
}

/**
 * Open the screen for a census seam kind. `formFor` resolves a form id to a parsed
 * form (the host owns the gameui decode + which specific minigame the op picked).
 * Returns `{kind, screens:[...]}` for local kinds, or `{kind, refused, why, cite}`
 * for the netFlag verdicts — a refusal never throws at the caller (the loop keeps
 * running and simply reports the seam).
 */
export function openRoP6Seam(kind, { formFor } = {}) {
  const row = ROP6_SEAM_SCREENS[kind];
  if (!row) throw rop6UiError('unknown-seam', `no census seam '${String(kind)}'`);
  if (row.verdict === 'motion') {
    return { kind, verdict: 'motion', motion: 'resolveNet', refusal: row.refusal, why: 'no offline CONTENT (the park releases locally: EndScript strb 1,[eng+0x36d] @0x1486c4)', cite: row.cite, blocks: row.blocks, screens: [] };
  }
  const screens = [];
  const refusals = [];
  for (const formId of row.formIds) {
    const registry = rop6FormClassById(formId);
    if (registry.verdict !== 'local') { refusals.push({ formId, refusal: 'rop6-ui-form-not-local', why: registry.verdict }); continue; }
    const form = typeof formFor === 'function' ? formFor(formId) : null;
    if (!form) { refusals.push({ formId, refusal: 'rop6-ui-form-not-supplied' }); continue; }
    screens.push(mountRoP6Screen(form));
  }
  return { kind, verdict: row.verdict, cite: row.cite, screens, refusals, park: row.park ?? null };
}

/**
 * Absolute (form-frame) rects of every registered control: the engine tests
 * children in the PARENT frame by subtracting each container's own runtime
 * X/Y on descent (`Container::HitTest` @0x1bd262-0x1bd26c, FindLogPos
 * @0x1bd2f2), so a control's form-frame rect is its authored-runtime rect
 * shifted by the SUM of all ancestor runtime X/Y. Verified against the real
 * hit-test by `rop6FindTapPointFor` (a control whose centre does NOT hit
 * itself is simply not reported by the finder).
 */
export function rop6AbsoluteRects(form) {
  const out = new Map();
  const walk = (control, ax, ay) => {
    const x = ax + control.runtimeX;
    const y = ay + control.runtimeY;
    out.set(control.offset, { x, y, w: control.runtimeW, h: control.runtimeH });
    for (const child of control.children) walk(child, x, y);
  };
  for (const child of form.children) walk(child, 0, 0);
  return out;
}

/**
 * Deterministically find a design-space tap point that the REAL hit-test
 * resolves to `offset` (centre-outward scan over the control's absolute
 * rect at `step` px). Returns {x,y} or null — never a guess: the point is
 * probed through the same `mountRoP6Screen.hitAt` the tap uses.
 */
export function rop6FindTapPointFor(screen, offset, { step = 3 } = {}) {
  const abs = rop6AbsoluteRects(screen.form).get(offset);
  if (!abs) return null;
  const cx = abs.x + Math.trunc(abs.w / 2);
  const cy = abs.y + Math.trunc(abs.h / 2);
  for (let ring = 0; ring < Math.max(abs.w, abs.h); ring += step) {
    for (let dy = -ring; dy <= ring; dy += step) {
      for (let dx = -ring; dx <= ring; dx += step) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== ring && ring > 0) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (x < abs.x || x >= abs.x + abs.w || y < abs.y || y >= abs.y + abs.h) continue;
        const hit = screen.hitAt(x, y);
        if (hit && hit.offset === offset) return { x, y };
      }
    }
  }
  return null;
}

/**
 * THE TALENT FINGER, routed the way `cflUiPanel::ProcTouchEventImpl @0x1bc734`
 * routes it (job rop6-ui3 §3, all re-read THIS round from the pack-6 guest):
 *  1. GATE: the panel's own id word bit16 (SWALLOW, forms.js
 *     ROP6_ID_SWALLOW) — `ldr r3,[this,#0x14]; lsls #0xf; bmi`
 *     @0x1bc738-@0x1bc744 — a swallow panel returns r0=1 (the `movs r0,#1`
 *     @0x1bc73c executes before the branch).
 *  2. HANDLER-FIRST, RESULT-DISCARDED: r3 = [this+0x5c] (the id-1
 *     OnKeypress slot @0x1bb16a). NULL -> jump straight to the linked-sprite
 *     leg @0x1bc746-@0x1bc74a. Set -> touch types != 6 read the coordinates
 *     (`blx [touch vtbl+0x14]` @0x1bc770), run `ProcMsgEvent` (vtbl+0x88
 *     @0x1bc77a/@0x1bc782 — the inside test whose result lands at arg+0x14
 *     @0x1bc786), then `blx [this+0x5c]` (form,[arg]) @0x1bc784-@0x1bc78c —
 *     and then, whatever the handler returned, fall through @0x1bc78e-
 *     @0x1bc798 to the SAME linked-sprite leg: `movs r0` reloads, the handler
 *     result is OVERWRITTEN. The impl's return value is
 *     `__ChangeLinkedSpriteGroupState_byInput`'s, which is 0 on every leg
 *     (@0x1bc6aa `movs r0,#0` — gates AND ChangeState legs alike). So a
 *     shown, non-swallow panel NEVER consumes the touch by itself.
 *  3. THE LINKED-SPRITE ROUTE: `cflUiElement::__ChangeLinkedSpriteGroupState_
 *     byInput @0x1bc698` — r4 = [this+0x38] (the runtime sibling link, paired
 *     by name in `cflUiForm::OnConstruct @0x1bf318`, the same pairing the
 *     binder lane reads at rec+0x28); requires kind==4 SpriteGroup
 *     (`ldrb [r4,#0x1a]; cmp #4` @0x1bc6a4-@0x1bc6a8), link id bit15 clear
 *     @0x1bc6b0-@0x1bc6b4, the auto-anim flag [sg+0x74] (from id bit22
 *     `ubfx #0x16,#1` @0x1bc806/@0x1bc80a) @0x1bc6b6, and state [sg+0x70]
 *     in {1,3} (@0x1bc6be-@0x1bc6d4: s-1 tests + `cmp #3`, trap-1 read:
 *     0 and 2 SKIP, 1 and 3 pass) — then per touch type
 *     ([touch+0x6] byte @0x1bc6f6): 6 (press) -> `ChangeState(3)` @0x1bc704-
 *     @0x1bc70c; 7 (release) -> `ChangeState(inside ? 1 : 3)` @0x1bc70e-
 *     @0x1bc71c; 10 (move) -> same @0x1bc71e-@0x1bc72e — `blx` into
 *     `cflUiSpriteGroup::ChangeState @0x1bc431`.
 *  4. THE VERDICT BYTE: fired NOT by the touch but by the sprite's own tick:
 *     `cflUiSpriteGroup::ProcessTick @0x1bc5dd` reads the state, and on the
 *     animation-complete leg `cmp r0,#1` (@0x1bc5fc) with state 2 (@0x1bc60c)
 *     takes @0x1bc66e `ldr r3,[this,#0x7c]` (the id-2 OnAction slot
 *     @0x1bb25a) -> `blx r3` @0x1bc68c — that is the `movs r1,#0; bl
 *     SelectTrueLieBut @0x15b394` body. So the answer panel's handler is the
 *     LINKED SPRITE'S OnAction, reached through the panel's [el+0x38] link —
 *     the binder join (ROP6_TALENT_ANSWER_CELLS.panel) IS the device route.
 *  5. WHAT `_pnlTAll`'s OnKeypress IS: `Talent::_pnlTAll__OnKeypress
 *     @0x15c079` (thunk @0x110145 -> vtbl+0x1bc) is a DRAG detector, not a
 *     router: stage gate s8 [Talent+0x274] (==8 @0x15c086 runs the drag leg,
 *     ==2 @0x15c082 takes @0x15c10e: `[Talent+0x264] > 0x14 -> SetState(3,-1)`
 *     @0x15c112-@0x15c11c), arm byte [Talent+0x276] @0x15c094, live point
 *     read through [[input mgr]+0x80] vtbl+0x5c/+0x60/+0x64
 *     (@0x15c0a6-@0x15c0d0), thresholds `|dx| > 0x63` / `|dy| > 0x63` (99 px)
 *     @0x15c0e2/@0x15c154, winner legs @0x15ad1c/@0x15ae5c. It never touches
 *     SelectTrueLieBut and never routes to an answer cell.
 * Port consequence (this round's fix): the shown view reveals BOTH the
 * fullscreen `_pnlTAll` (regIndex 75) and the authored-hidden answer panels
 * (regIndex 44/45/47/48); the port's reverse-z walk stopped at the overlay.
 * The device's impl returns 0 from the overlay leg (§2), and the answer
 * panel underneath — which has NO [+0x5c] of its own — is what takes the
 * touch and drives its linked sprite (§3). `roP6TalentSurface.finger()`
 * therefore descends the shown z-stack to the first ANSWER cell at the point
 * and publishes the overlay as `overlayRunsFirst` (drag lane, §5), never as
 * the answer.
 */
export const ROP6_TALENT_FINGER_ROUTE = Object.freeze({
  impl: 'cflUiPanel::ProcTouchEventImpl @0x1bc734',
  swallowGate: 'id bit16 @0x1bc740 (r0=1 @0x1bc73c)',
  handlerSlot: '[this+0x5c] (id 1 @0x1bb16a), result DISCARDED — impl returns __ChangeLinkedSpriteGroupState_byInput\'s 0 (@0x1bc798-@0x1bc79e/@0x1bc6aa)',
  linkedRoute: 'cflUiElement::__ChangeLinkedSpriteGroupState_byInput @0x1bc698: [el+0x38] kind4 @0x1bc6a4, bit15 @0x1bc6b4, [sg+0x74] @0x1bc6b6, state {1,3} @0x1bc6be-0xd4, type6 press->ChangeState(3) @0x1bc704, type7 release->inside?1:3 @0x1bc70e, type10 same @0x1bc71e',
  onActionFire: 'cflUiSpriteGroup::ProcessTick @0x1bc5dd state2 @0x1bc60c, anim done @0x1bc5fc, blx [this+0x7c] @0x1bc66e/@0x1bc68c',
  overlayLane: 'Talent::_pnlTAll__OnKeypress @0x15c079: [Talent+0x274] 8/2 gates @0x15c082/@0x15c086, [Talent+0x276] @0x15c094, 99 px (0x63) @0x15c0e2/@0x15c154 — a drag detector, NOT a router',
  citeForm23: 'blob regIndex: _pnlTAll @0x124c=75 (fullscreen, OnKeypress bind @0x12c012), _pnlTText @0xae8=42 (fullscreen, OnKeypress @0x12bf0e), answer panels @0xb28/@0xb48/@0xb88/@0xba8 = 44/45/47/48 (NO own bind), sprites _sgYesBut0/1 @0x6ac/@0xa34 + _sgNoBut0/1 @0x754/@0xa88 carry the id-2 OnAction (id-word 0x408001: bit22 = the +0x74 anim flag @0x1bc806, bit15 authored-hidden, NOT touchable — (id&0x1c000)==0x8000)',
  pumpNote: 'SETTLED (P6-AX): cflUiElement::ProcTouchEvent @0x1b8310 runs the SELF impl unless id-bit15 is set (bpl @0x1b831e-@0x1b8322), then ascends the PARENT chain via [el+8] (blx [parent vtbl+0x78] @0x1b8324-@0x1b832e); the first nonzero wins normalized to 1 (@0x1b8332-@0x1b8346) and a NULL parent ends the walk with 0 (cbz @0x1b8326). There is NO sibling walk — the hit-test descends to ONE element (deepest, ChildHitTest @0x1bd131) and the pump ascends. Consequence: the overlay and the answer NEVER both run in one touch — either the overlay is shown (its [+0x5c] runs, e.g. the _pnlTAll drag lane) or it is stage-hidden and the answer panel is hit (its LINKED sprite arms @0x1bc698, ProcessTick fires OnAction @0x1bc66e). STAGED (P6-AZ, binder.js ROP6_TALENT_STATE_SHOW + ROP6_TALENT_PAIR): _pnlTAll is shown iff stage==0/8 (SetState head @0x15b5f2-@0x15b60a) and the answer pair [0x25c]/[0x260] is shown by stage 7 only (@0x15b706/@0x15b710) — finger(x,y,{talentStage,talentPair}) gates the chain on the stage and the SetSelect pair bit (Talent::SetSelect @0x15b4b8: s8==0 -> But0, else But1; bit = op145 u16@+8 low byte, H-AZ2). Residual: post-7 stickiness (no leg hides the pair, so visibility after stage 7 needs history the port does not keep)',
});

/**
 * The TALENT surface (census seam 315). Form 23 ships its option cells
 * authored-HIDDEN (Show reveals them, @0x1ba4a0); the screen opens and a real
 * tap activates. P6-X settles the SELECTION LANES from the bytes: the four
 * true/lie buttons each pass their verdict byte in the 12-byte handler body —
 * `Talent::_sgYesBut0__OnAction @0x15b45d movs r1,#0`, `_sgYesBut1 @0x15b445
 * movs r1,#0`, `_sgNoBut0 @0x15b451 movs r1,#1`, `_sgNoBut1 @0x15b439
 * movs r1,#1` — all four bl `Talent::SelectTrueLieBut(r1) @0x15b394`, which
 * stores the byte at [this+0x275] (@0x15b3a6 strb.w r1,[r4,#0x275], read past
 * the visibility tests @0x15b39e-0x15b3cc). The polled state is the triple:
 * `EventTalent::SetSelect @0x15c784` stores the three script numbers at
 * +0x38/+0x2c/+0x3c/+0x40 (@0x15c78a/@0x15c792/@0x15c796/@0x15c79a — trap-1
 * clean, no post-cmp remap in the stores), and `GetSelectScpNum(state)
 * @0x15a5f8` returns `[this+0x38+4*state]` for state<=2 (@0x15a5fa cmp #2 /
 * @0x15a600 ldr [r0,r1 lsl#2] with r1=state+0xe) else -1. StartTalent
 * @0x15cdb0 stores the triple at +8/+0xc/+0x10 (@0x15cde6/@0x15cdee/@0x15cdf2)
 * and the state byte 5 at +5 (@0x15cdd8, saved by SaveTalentData @0x15a3b9 as
 * the D-lane 1-byte talent). The cell-id join was RETIRED by P6-AD: the blob
 * DOES carry names — every control's OWN name is the u32 pool offset at
 * rec+0x10 (the round-3 "link word"; `cflUiElement::Construct @0x1b825e-
 * @0x1b8272` puts `poolBase + rec[+0x10]` at [el+0x34], pool = gameui 0.bin +
 * u32@4 = +12 via `LoadInfo @0x1b4d4e`), `cBaseForm*::Register @0x1127b8`
 * inserts named elements into the `map<string, cflUiElement*>` at form+0x88,
 * and the generated OnConstruct resolves members through that map
 * (`@0x113150`, find-or-insert-null — a miss yields NULL, never a crash). The
 * bind loop @0x12bd42+ (`blx` vtbl+0x94 = `SetEventHandler @0x1bb128`) then
 * wires each member to a generated thunk from the table @0x93c888 whose
 * SYMBOL names the member and the kind — `cBaseFormTalent___sgYesBut0__OnAction
 * @0x11000d` reads `ldr.w r3,[r3,#0x154]` — the Talent vtable (@0x92ed98)
 * override is the `movs r1,#0; bl SelectTrueLieBut @0x15b394` body X settled.
 * WHERE THE FINGER LANDS is settled by ROP6_TALENT_FINGER_ROUTE above (the
 * round-6 view left it on `_pnlTAll`; @0x1bc734 descends it to the answer
 * panel and its linked sprite). The pass/fail rule STAYS refused here
 * (`rop6-ui-talent-verdict-unresolved` — P6-R's `ProcessTalent @0x15a645`
 * polls the print-stack state @0x15a65a ldrh #0x17; the verdict is the
 * model's + the host verbs'). This surface publishes the pick, the joined
 * cell (name/member/verdict byte), the finger route and the selection lanes;
 * never a result.
 */
export function roP6TalentSurface(form, opts = {}) {
  if (!form || form.formId !== 23) {
    throw rop6UiError('not-talent-form', `talent surface needs form 23, got ${form ? form.formId : String(form)}`);
  }
  const screen = mountRoP6Screen(form);
  const nameByOffset = new Map();
  if (opts.formBytes && opts.infoBytes) {
    for (const el of rop6UiFormElements(opts.formBytes, opts.infoBytes, form)) nameByOffset.set(el.offset, el);
  }
  /** The P6-AD join: answer cell by name -> blob rect (abs, form-frame). */
  const elements = opts.formBytes && opts.infoBytes ? rop6UiFormElements(opts.formBytes, opts.infoBytes, form) : [];
  const rectsOf = (nm) => elements.filter((e) => e.name === nm).map((e) => ({ offset: e.offset, rect: e.rect, id16: e.id16 }));
  // P6-AP round: the flat z-stack of SHOWN touchable controls with blob names
  // (regOrder = construction order; ChildHitTest @0x1bd131 walks LAST first).
  const absOf = rop6AbsoluteRects(form);
  const zIndexOf = new Map(form.regOrder.map((c, i) => [c.offset, i]));
  const zList = screen.controls
    .map((c) => ({
      offset: c.offset,
      name: nameByOffset.get(c.offset)?.name ?? null,
      abs: absOf.get(c.offset) ?? null,
      z: zIndexOf.get(c.offset) ?? -1,
    }))
    .filter((c) => c.abs)
    .sort((a, b) => b.z - a.z);
  const answerCells = ROP6_TALENT_ANSWER_CELLS.map((r) => Object.freeze({
    ...r,
    rects: rectsOf(r.name),
    /** The SHOWN-touchable panel the sprite's rec+0x28 link names — the
     *  surface a finger actually hits (link pairing @0x1bf318, [el+0x38]). */
    panelRects: rectsOf(r.panel),
  }));
  const surface = {
    ...screen,
    screen,
    cells: screen.controls.map((c) => ({ offset: c.offset, id16: c.id16, authoredHidden: c.authoredHidden, rect: c.rect, name: nameByOffset.get(c.offset)?.name ?? null })),
    answerCells,
    /** The P6-X byte-settled selection lanes (cites above) + the P6-AD join. */
    selection: Object.freeze({
      trueLieByte: '[this+0x275] strb @0x15b3a6',
      buttonArgs: Object.freeze({ yesBut0: { fn: 0x15b45d, lies: 0 }, yesBut1: { fn: 0x15b445, lies: 0 }, noBut0: { fn: 0x15b451, lies: 1 }, noBut1: { fn: 0x15b439, lies: 1 } }),
      scpTriple: '+0x38/+0x3c/+0x40 (SetSelect @0x15c784)',
      scpPoll: 'GetSelectScpNum state<=2 -> [this+0x38+4*state] @0x15a5f8 (else -1 @0x15a606)',
      cellIdJoin: Object.freeze({
        settled: true,
        cite: 'P6-AD: name u32 rec+0x10 -> pool (0.bin+12) via [el+0x34] @0x1b8264; Register insert @0x1127b8/@0x112ff0 into map@form+0x88; map[name] @0x113150; bind id2 @0x12be0a (T[270] @0x11000d _sgYesBut0__OnAction -> vtbl+0x154) etc. (binder.js ROP6_TALENT_BINDS/ROP6_TALENT_ANSWER_CELLS)',
      }),
    }),
    /** Join a control offset to its answer cell. A hit on the SHOWN-touchable
     *  panel resolves VIA its linked sprite (`_pnlTYesBut0` -> `_sgYesBut0`);
     *  a hit on the sprite itself resolves directly. Never invents a join. */
    joinOf(offset) {
      const el = nameByOffset.get(offset);
      if (!el) return null;
      const row = ROP6_TALENT_ANSWER_CELLS.find((r) => r.name === el.name)
        ?? ROP6_TALENT_ANSWER_CELLS.find((r) => r.panel === el.name);
      if (row) {
        return {
          name: el.name,
          via: row.panel === el.name ? row.name : null,
          offset,
          member: row.member,
          answer: row.answer,
          action: row.action ?? null,
          cite: row.cite,
        };
      }
      // Not an answer row — still join it through the binder when it has a
      // bind (event kind + member + stub), e.g. the `_pnlTAll` overlay whose
      // OnKeypress runs first on every shown tap (bind @0x12c012, body
      // @0x15c079 — the DRAG lane, see ROP6_TALENT_FINGER_ROUTE §5).
      const bind = ROP6_TALENT_BINDS.find((r) => r.name === el.name);
      return {
        name: el.name,
        via: null,
        offset,
        member: bind ? bind.member : null,
        event: bind ? bind.event : null,
        bindSite: bind ? bind.bindSite : null,
        answer: null,
        action: null,
        cite: bind ? `ROP6_TALENT_BINDS ${bind.event} @0x${bind.bindSite.toString(16)} -> thunk @0x${bind.stub.toString(16)}` : 'named element without a bind',
      };
    },
    /** P6-AP §3 (P6-AX corrected, P6-AZ staged, AV5-D1 pair-gated): the
     *  device's finger route at a design point (cite block:
     *  ROP6_TALENT_FINGER_ROUTE). The device hit-tests to ONE element and
     *  ASCENDS the parent chain (@0x1b8310 — no sibling walk), so this
     *  returns the CANDIDATE chain top-down: `runsFirst` = the bound
     *  overlay/panel the device would run IF it is the shown hit (its
     *  handler executes, its impl returns 0 — @0x1bc784-@0x1bc79e), and
     *  `land` = the first ANSWER cell underneath, which the touch reaches
     *  only when the stage hides the overlay (no own [+0x5c] handler ->
     *  the linked sprite of ROP6_TALENT_ANSWER_CELLS -> ChangeState ->
     *  OnAction). Needs the blob bytes for names; without them it refuses
     *  by name, never guesses. With `{ talentStage }` (the host's
     *  [Talent+0x274], 0..19) the chain is STAGE-GATED (binder.js
     *  ROP6_TALENT_STATE_SHOW): the _pnlTAll overlay runs only in stages
     *  0/8 (SetState head @0x15b5f2-@0x15b60a) and the answer pair lands
     *  only in stage 7 (the sole shower @0x15b706/@0x15b710); other stages
     *  hide the pair unless stage 7 was visited earlier — history the port
     *  does not keep, so `land` is null there with `stageNote` (never a
     *  guess). With `{ talentPair }` (the host's op145 u16@+8 low byte,
     *  H-AZ2) stage-7 land is restricted to the live pair's panels
     *  (ROP6_TALENT_PAIR: 0 -> But0, nonzero -> But1 per the cbz @0x15b4b8;
     *  a tap on the other pair's panel lands nowhere). An out-of-range
     *  stage is ignored (unstaged candidate chain); a non-integer pair is
     *  ignored (either pair may land). */
    finger(x, y, { talentStage, talentPair } = {}) {
      if (!opts.formBytes || !opts.infoBytes) {
        return { refusal: 'rop6-ui-talent-finger-needs-blob', why: 'mount opts {formBytes, infoBytes} resolve control names (u32 rec+0x10 @0x1b8264); the route descends BY NAME' };
      }
      const staged = Number.isInteger(talentStage) && talentStage >= 0 && talentStage <= 19;
      const stageRow = staged ? ROP6_TALENT_STATE_SHOW.find((r) => r.state === talentStage) : null;
      const paired = Number.isInteger(talentPair) ? (talentPair === 0 ? 0 : 1) : null;
      const pairPanels = paired === null ? null : new Set(ROP6_TALENT_PAIR[paired].panels);
      const px = Math.trunc(x);
      const py = Math.trunc(y);
      const stack = zList.filter((c) => px >= c.abs.x && px < c.abs.x + c.abs.w && py >= c.abs.y && py < c.abs.y + c.abs.h);
      const runs = [];
      let land = null;
      for (const c of stack) {
        const j = c.name ? surface.joinOf(c.offset) : null;
        // LAND only via the device's lane: the ANSWER PANEL (no own [+0x5c]
        // bind) whose [el+0x38] link drives the SpriteGroup's OnAction
        // (@0x1bc746 beq -> @0x1bc798/@0x1bc698). A bare sprite hit routes
        // nothing (element::ProcTouchEventImpl @0x10f329 = movs r0,#0; bx lr).
        // Pair-gated (AV5-D1): the But0/But1 panels coincide geometrically
        // (Yes (-311,302,220,180), No (78,302,220,180) for both), so skip
        // the idle pair's panels and land on the LIVE pair's (deeper in z).
        if (j && j.via) {
          if (pairPanels && !pairPanels.has(j.name)) continue;
          land = { ...j, point: [px, py] };
          break;
        }
        if (j && j.event === 'OnKeypress') runs.push({ name: j.name, member: j.member, lane: 'drag detector @0x15c079 (stage-gated, 99 px)', runsFirst: true });
      }
      const out = {
        point: [px, py],
        stack: stack.map((c) => ({ offset: c.offset, name: c.name, z: c.z })),
        runsFirst: runs,
        land,
        cite: ROP6_TALENT_FINGER_ROUTE,
      };
      if (!staged) return out;
      out.talentStage = talentStage;
      out.stageLeg = `0x${stageRow.leg.toString(16)}`;
      // The overlay is stage-EXACT (SetState Shows/Hides it every
      // transition — no history): keep it only in stages 0/8.
      out.runsFirst = runs.filter((r) => (r.name === '_pnlTAll' ? stageRow.tall === 1 : true));
      // The answer pair is shown ONLY by stage 7 (@0x15b706/@0x15b710) and
      // no leg hides it — so in stage 7 it lands, and elsewhere its
      // visibility needs visit history the port does not keep.
      if (talentStage === 7) {
        if (paired !== null) {
          out.talentPair = paired;
          // `land` already holds the live pair's panel (the loop skips the
          // idle pair's coincident bands) or null when the tap is outside
          // both bands — exactly as the device's hidden sprites take no
          // linked input.
          out.stageNote = `answer pair ${paired} live (SetSelect @0x15b4b8; ROP6_TALENT_PAIR[${paired}]); tap ${land ? `lands ${land.name}` : 'outside the live pair lands nowhere'}`;
        } else {
          out.stageNote = 'answer pair shown by this stage (ROP6_TALENT_STATE_SHOW[7]); pair bit absent — either pair may land (H-AZ2)';
        }
      } else {
        out.land = null;
        out.stageNote = `answer pair hidden at stage ${talentStage} unless stage 7 was visited earlier (stickiness unmodelled — no history); overlay ${stageRow.tall === 1 ? 'shown' : 'hidden'} by the head rule`;
      }
      return out;
    },
    tap(x, y) {
      const out = screen.tap(x, y);
      out.pick = out.activated ? { offset: out.hit, id16: out.hitId16 } : null;
      if (out.pick) out.join = surface.joinOf(out.pick.offset);
      if (out.activated) {
        const f = surface.finger(x, y);
        out.finger = f;
        if (!f.refusal && f.land && f.land.offset !== out.hit) {
          out.answer = f.land; // the device route BELOW the overlay — never a verdict
        }
      }
      out.verdict = { refusal: 'rop6-ui-talent-verdict-unresolved', cite: 'ops 142/151-154 park (vm ROP6_VM_WAITS.talent=null); ProcessTalent @0x15a645 polls print state 0x17 @0x15a65e; StartTalent state byte @0x15cdd8 (EventTalent+5, saved by SaveTalentData @0x15a3b9 as the D-lane 1-byte talent)' };
      return out;
    },
  };
  return surface;
}

/**
 * The QTE surface (census seam 181). The visible touch catcher is form 36's
 * full-frame panel (@72, (-1,-1,1285,773)); the widget per park op comes from
 * ROP6_QTE_KINDS. `Play_*` argument slots are u16 engine-register reads
 * (opcodes.js `av`), NOT proven to be coordinates this round — the surface
 * therefore publishes a REAL tap on the catcher plus the op identity and
 * leaves hit-zone geometry and the verdict REFUSED BY NAME
 * (`rop6-ui-qte-zone-unresolved` / `rop6-ui-qte-verdict-unresolved`; element
 * collision lives in `QTEElementBase::__CollisionCheck @0x1a326d`, P6-R).
 */
export function roP6QteSurface(form, qteEvent = null) {
  if (!form || form.formId !== 36) {
    throw rop6UiError('not-qte-form', `qte surface needs form 36, got ${form ? form.formId : String(form)}`);
  }
  const screen = mountRoP6Screen(form);
  const kind = qteEvent && Number.isInteger(qteEvent.op) ? ROP6_QTE_KINDS[qteEvent.op] ?? null : null;
  return {
    ...screen,
    screen,
    kind,
    tap(x, y) {
      const out = screen.tap(x, y);
      out.qte = {
        op: kind ? undefined : null,
        kind: kind ? kind.kind : null,
        activated: out.activated,
        zone: { refusal: 'rop6-ui-qte-zone-unresolved', cite: 'Play_* arg slots u16@8/10/12/14 are engine regs (opcodes.js 135-141 av); __CollisionCheck @0x1a326d reads runtime element state' },
        verdict: { refusal: 'rop6-ui-qte-verdict-unresolved', cite: 'vm ROP6_VM_WAITS.qte = null; IsActivated gate @0x1a9b35 polled by the park @0x148260' },
      };
      return out;
    },
  };
}

/* ---------------------------------------------------------------------------
 * THE EPISODE (chapter-select) LANE — gate H7, settled from pack-6 bytes.
 *
 * forms.js row 28 carried verdict `server-fed` because the Create body calls
 * StartNetwork(0x13) @0x189ee4. Reading the ROW-POPULATION function disproves
 * the label for the LIST (the local-writer-first rule that retired five such
 * labels in packs 4-5):
 *   `EpisodeMenu::__Init @0x18bc44` builds every row from LOCAL sources —
 *   bl GetXlsCount(0xf) @0x18bc62 (SET_15, 24 records x 0x1c, array at the
 *   sheet-cache field +0x38 @0x18bc60, s16@+2 = the loop's row-index gate
 *   @0x18bc80) + `GameSwitch::GetEpiState(i) @0x152c88` (2-bit pool at
 *   GS+0x32550, guard id<=0xc7 @0x152c88, tail b.w Get2BitSwitch @0x150204
 *   @0x152c96; bl @0x18bcca) + `GameUtilSave::IsExistContinueFile(i) @0x19bb8c`
 *   (bl @0x18bd1c, strh result at stEpisodeData+0 — a SAVE-FILE check, no
 *   network). Rows with type==1 push the raw record (bl GetEpisodeType
 *   @0x14fe48 @0x18bcb6; the store-override leg @0x14fbe0 returns null offline,
 *   so the sheet's own u16@+0 stands, @0x14fe60-66).
 *   The CLEAR writer is local: `GameScript::SetSwitchClear @0x1485a0` bl
 *   `SetEpiState(id, 3, 0) @0x152e70` @0x1485bc (the `adds r5,r1,#1` +
 *   `it eq ldrsh [r0,#6]` @0x1485a6-1485b4 is the read-through guard: an -1
 *   argument means "use the running script's chapter slot +6"), and the callee
 *   writes VALUE 3 (r6) through Set2BitSwitch @0x150238 @0x152e98 with a
 *   `cmp r6,#3 -> SetEpiTab(1,id,1) @0x152cbc` new-mark tail @0x152eac. The
 *   SetEpiState caller set is exactly SIX: two local (@0x1485bc,
 *   SetClearMainEpi @0x152f08) and four in GameUtilNetwork::OnHttpSuccess
 *   (@0x199e76/@0x19a5de/@0x19a868/@0x19a940 = the paid-unlock lanes).
 * What IS server-fed (keep as the narrow label): the cashPoint/coupon panels
 * (Create's StartNetwork(0x13) @0x189ee4 feeds [this+0x288], drawn verbatim by
 * m_pnlCashPointArea__OnDraw @0x186b74; coupon count @0x186b54) and the
 * request legs — mission start = StartNetwork(0x20) from PopupCB_MissionStart
 * @0x1877d4 and OnAction_MissionItemBtn_Start @0x188dea, short unlock =
 * m_sgEpisodeUnlockBtn__OnAction @0x187668 bl StartNetwork @0x18773c with
 * NetCB_BuyShortStory @0x1878bc / NetCB_BeginEpisode @0x1898e8 /
 * NetCB_CheckEpisode @0x18b324 callbacks. (Round-4 gate: every such park
 * releases locally; the offline device simply never receives a grant.)
 * ------------------------------------------------------------------------- */

export const ROP6_EPISODE_FORM = 28; // cBaseFormEpisodeMenu / EpisodeMenu

/** The shipped episode sheet: SET_15 (enum 0xf -> cache field +0x38,
 *  ROP6_XLSX_ENUM_FIELDS in tables.js; count via GetXlsCount @0x19229c). */
export const ROP6_EPISODE_SET = 15;
export const ROP6_EPISODE_RECORD_SIZE = 0x1c; // stride @0x18bc44 loop (adds r6,#0x1c @0x18bcaa)

/* P6-AP ROUND-7 ROW->GOAL BIND (job rop6-ui3 §1), all from pack-6 bytes:
 *   `EpisodeMenu::__Init @0x18bc44` @0x18bd50-0x18bdd0 walks the SET_16 goal
 *   table ([[GameUtilXls manager]+0x3c], 278 x 20-byte rows — the same base and
 *   stride as `Map::SetCurActiveMapIdxByEpiGoalIdx @0x176408` `add r3,r3,r3,lsl#2`
 *   +`add r1,r1,r3,lsl#2` @0x176412/@0x17641e): for each record r5 it reads
 *   `s32@+0xc` and keeps only 0 <= v < (episode row count) (@0x18bd98-@0x18bda0),
 *   indexes the EPISODE row struct by it (`ldr r0,[r2,r3,lsl#2]` @0x18bda6,
 *   [this+0x3a8] = epi -> row struct, cce @0x18a28e) and pushes the RECORD
 *   POINTER into the row's list — s16@+4 == 0 -> the main vector
 *   ({begin +0x1c, end +0x20, cap +0x24} push @0x18bd76-@0x18bd86), s16@+4 != 0
 *   -> the second vector (@0x18bdae-@0x18bdc8). Push order = ascending SET_16
 *   index (@0x18bd72-@0x18bd96 loop), so the first main-list row of an episode is
 *   its LOWEST-indexed type-0 record.
 *   The tap: `OnAction_MissionItemBtn_Start @0x188cfd` leg-1 (page field
 *   [this+0x258]==0 @0x188d14-16): refuses without a row (@0x188d0c beq) and
 *   with a NULL record (`ldr r3,[r0,#8]; cmp #0; beq` @0x188d18-@0x188d1c —
 *   no field is written, no request, return 1); otherwise writes mode 3
 *   (+0x260 @0x188d24), `+0x264 = [this+0x3b4]` = the selected episode row
 *   (@0x188d20/@0x188d32), byte `+0x26c = 1` (@0x188d44), and
 *   `+0x268 = (recordPtr - [[mgr]+0x3c]) / 20` — `subs r3,r6,r3 @0x188d48`,
 *   `umull ..,#0xCCCCCDCC,lsr #4` @0x188d4a/@0x188d4e — the exact SET_16 row
 *   index. `bl StartNetwork(0x20)` @0x188dea is the server REPORT; the start
 *   itself is LOCAL: `OnSpriteEnd_CheckClose @0x188194` (ldr +0x260 @0x1881be,
 *   tbb @0x1881c6; action-3 case body @0x1881d0)
 *   -> `IngameMain::StartGame(1, [+0x26c], [+0x264], [+0x268])` @0x188206-
 *   @0x188216 -> `SetCurActiveMapIdxByEpiGoalIdx(b2!=0)` @0x177818-@0x177824 ->
 *   `Map+0x18 = u32[SET_16[goal]+8]` @0x176422-@0x176424, tail
 *   `SetState(5)` @0x17780e-@0x177814 -> the armed id fires raw @0x177a44
 *   (P6-AJ). The sibling `m_sgNewStartBtn__OnAction @0x1877ec` leg writes the
 *   SAME mode 3 with `+0x268 = -1` (@0x18780e/@0x187816) and `+0x26c =
 *   [this+0x254]` (=0 on this leg, gate @0x1877f8) — the FALSE arming leg
 *   @0x176438-@0x176452 (Map+0x18=-1, Map+8 = s16@[mgr+0x38]+28*epi+0x14), so
 *   the port models it as startEpisode({epiNum}) WITHOUT a goal.
 *   `GetBigGoalIdxByEpiNum @0x1507d8` — what __ChangeCurrentEpisode caches at
 *   EpisodeMenu+0x250 for episodes WITH a continue file (@0x18ae58-@0x18ae5e;
 *   without one the cache is -1 @0x18a2a6) — reads u32 `GS+0xc + 4*epi`
 *   (guard epi <= 0xc7 @0x1507d8, itet legs @0x1507da-@0x1507e4). Writers,
 *   both in-binary (P6-AX2): op220's SetGoalState state-1 leg stores idx at
 *   the CURRENT episode's slot (`str` @0x152e26, [GS+6] s16 read @0x152e1e),
 *   and op223's state-2 leg clears it to -1 via `InitCurBigGoal @0x152880`
 *   (@0x152dea; `str` @0x1528d0, also called by `InitSaveDGameData @0x1535a0`
 *   on a new game). So the tap goal is the row binding above, proven, and
 *   byte 2 marks the big goal's row — a label marker only (draw treats 1/2
 *   identically @0x18933e-@0x18934a; the tap never reads the byte). */
export const ROP6_EPISODE_GOAL_SET = 16;
export const ROP6_EPISODE_GOAL_RECORD_SIZE = 20; // [[mgr]+0x3c] stride @0x176412/@0x188d50
export const ROP6_EPISODE_GOAL_FIRST_SCRIPT_AT = 8; // ldr r3,[r3,#8] @0x176422
export const ROP6_EPISODE_GOAL_EPI_AT = 12; // s32 [rec+0xc] @0x18bd98
export const ROP6_EPISODE_GOAL_TYPE_AT = 4; // s16 [rec+4]: 0 = main list @0x18bdaa
export const ROP6_EPISODE_GOAL_LABEL_AT = 0; // u32 [rec+0] pool offset -> GetXlsString @0x1922ac @0x18b1ba-@0x18b1c2
export const ROP6_EPISODE_GOAL_ORDINAL_AT = 16; // s16 [rec+0x10]: MainMissionCompare @0x18681c sort key (std::sort @0x18be1c)

/* P6-AX MISSION-LIST GEOMETRY (job rop6-ax §1+§3), all from pack-6 bytes:
 *   Each episode's mission page (page vector {begin +0x3e0, end +0x3e4} of
 *   `this+0x2c*page` — `mla` @0x188bde, draw @0x1893e0-@0x1893ec, hittest
 *   page base @0x18894e-@0x188954 + vector begin/end @0x188958/@0x18895c)
 *   EpisodeMenu+0x4d0 (`GetDrawItemIndex @0x19cd58` bl @0x189418):
 *   itemH = [+0xc]+[+0x10], scroll = [+0x18], viewport = [+8], count = [+0x14];
 *   first = scroll/itemH (`__aeabi_idiv` blx @0x19cd6e), y0 = first*itemH-scroll
 *   (@0x19cd72-@0x19cd7e), last = (scroll+viewport)/itemH (-1 when exact:
 *   cbnz @0x19cd9c, subs @0x19cd9e) clamped to count-1 (@0x19cda0-@0x19cdaa);
 *   rows step by itemH (rowH load [[+0x1d4]+0x28] @0x18942a-@0x189436, row
 *   bl @0x189464, y-step @0x18946c).
 *   The container's Init call (`UIHelper_ScrollContainer::Init @0x19cb08` bl
 *   @0x187066) passes itemH = [[EpisodeMenu+0x1d4]+0x28] (@0x187036-@0x18704c)
 *   and viewport = [[EpisodeMenu+0x1d0]+0x28] (@0x18703e-@0x187054), and the
 *   generated bind (`cBaseFormEpisodeMenu::OnConstruct @0x131274`) names them:
 *   [+0x1d0] = m_pnlMissionListArea (bind str @0x13205e, name literal
 *   0x67ccc0 -> 0x7aed04), [+0x1d4] = m_pnlMissionItem (bind str @0x13208c,
 *   literal 0x67cca8 -> 0x7aed1c). The shipped blob rects (form 28):
 *   m_pnlMissionListArea @0x1450 (130,244,980,508), m_pnlMissionItem @0x1474
 *   (130,244,980,96) — so rowH = 96, viewportH = 508, and the row-i rect is
 *   (130, 244+y0+i*96, 980, 96). Scroll clamps 0..maxScroll
 *   (`SetCurrentValue @0x19cfe0`: <0 -> 0 @0x19cfe6-@0x19cfe8, >[+0x1c] ->
 *   [+0x1c] @0x19cfea-@0x19cff0), maxScroll = max(0, count*96-508)
 *   (`__SetMaxValue @0x19cd0c`: count*itemH @0x19cd10-@0x19cd16, minus
 *   viewport unless smaller @0x19cd28-@0x19cd36).
 *   Row children (clone sources named via the bind table @0x7aed30+):
 *   states 1/2 bind m_sgMissionItem_StartBtn->[item+0x20] +
 *   m_pnlTouch_MissionItem_StartBtn->[item+0x28] (@0x18aadc-@0x18ab0e) and,
 *   only with sub-goals, m_sgMissionItem_DetailBtn->[item+0x24] +
 *   m_pnlTouch_MissionItem_DetailBtn->[item+0x2c] (@0x18ab14-@0x18ab52);
 *   state 3 binds the Unlock pair (@0x18a4e8-@0x18a514). The touch twins'
 *   within-row offsets (blob minus the (130,244) item origin): Start
 *   (850,5,114,85) (@0x17ac), Detail (734,5,114,85) (@0x178c), Unlock
 *   (733,5,232,85) (@0x17ec). `__HitTest_MissionItem @0x188930` tests the
 *   CLONES only ([this+0x48c]==0 -> the +0x20/+0x28 pair @0x1889c0/@0x1889c2,
 *   ==1 -> the +0x24/+0x2c pair @0x188982/@0x188984); the [child+0x30] item
 *   index is written at build (@0x18a540) and read by
 *   `__MissionItemBtn_CommonProc @0x188bc4` ([[arg+4]+0x30] @0x188bd4-@0x188bd6,
 *   page = [this+0x258] gated <= 2 @0x188bd0-@0x188bd2). */
export const ROP6_MISSION_LIST = Object.freeze({
  formId: 28,
  viewport: Object.freeze({ x: 130, y: 244, w: 980, h: 508 }), // [+0x1d0]+0x28 -> Init +8
  rowH: 96, // [+0x1d4]+0x28 -> Init +0xc (+0x10 = 0, so itemH = 96 exactly)
  rowW: 980,
  origin: Object.freeze({ x: 130, y: 244 }), // the item template origin (@0x1474)
  twins: Object.freeze({
    start: Object.freeze({ dx: 850, dy: 5, w: 114, h: 85 }), // m_pnlTouch_MissionItem_StartBtn @0x17ac
    detail: Object.freeze({ dx: 734, dy: 5, w: 114, h: 85 }), // m_pnlTouch_MissionItem_DetailBtn @0x178c
    unlock: Object.freeze({ dx: 733, dy: 5, w: 232, h: 85 }), // m_pnlTouch_MissionItem_UnlockBtn @0x17ec (state 3 only)
  }),
});

/** The device's visible-window math (`GetDrawItemIndex @0x19cd58` +
 *  `__SetMaxValue @0x19cd0c`), verbatim: signed divide, the exact-remainder
 *  -1 (@0x19cd8c-@0x19cd9e), the count-1 clamp (@0x19cda0-@0x19cdaa).
 *  [p6-EP] `viewportH` = the container's Init viewport [+8]; the default is
 *  the AUTHORED 508 (AX's paths). The device's Init reads the ANCHORED 507
 *  (ROP6_EP_LIST_AREA below), which the EP production path passes.
 *  @returns {{first:number,last:number,y0:number,max:number,count:number,scroll:number}} */
export function rop6MissionScroll(count, scroll, viewportH = ROP6_MISSION_LIST.viewport.h) { // [p6-EP] viewportH
  const n = Math.max(0, Math.trunc(count) || 0);
  const max = Math.max(0, n * ROP6_MISSION_LIST.rowH - viewportH); // [p6-EP]
  const s = Math.min(Math.max(0, Math.trunc(scroll) || 0), max); // SetCurrentValue @0x19cfe0-@0x19cff2
  if (n === 0) return { first: 0, last: -1, y0: 0, max, count: 0, scroll: s };
  const itemH = ROP6_MISSION_LIST.rowH;
  const first = Math.trunc(s / itemH);
  const span = s + viewportH; // [p6-EP]
  let last = Math.trunc(span / itemH);
  if (span % itemH === 0) last -= 1;
  if (last > n - 1) last = n - 1;
  return { first, last, y0: first * itemH - s, max, count: n, scroll: s };
}

/** Row slot i's rect at scroll state `sc` (from rop6MissionScroll): the
 *  draw loop starts y at y0 for slot `first` and steps itemH per row
 *  (@0x189414 y0, @0x18946c += rowH), so slot s sits (s-first) rows down. */
export function rop6MissionRowRect(slot, sc) {
  const v = ROP6_MISSION_LIST;
  return { x: v.origin.x, y: v.viewport.y + sc.y0 + (slot - sc.first) * v.rowH, w: v.rowW, h: v.rowH };
}

/** A touch twin's rect inside a row rect (device clones the template twin
 *  into each row; the within-row offset is the blob's). */
export function rop6MissionTwinRect(rowRect, twin) {
  const t = ROP6_MISSION_LIST.twins[twin];
  if (!t) throw rop6UiError('mission-twin', `unknown mission twin ${String(twin)} (start/detail/unlock)`);
  return { x: rowRect.x + t.dx, y: rowRect.y + t.dy, w: t.w, h: t.h };
}

/** SET_15 field map — slot names are what __Init USES them for (cites above);
 *  slots +0x8/+0x14/+0x18 carry NO proven interpretation here and stay raw. */
export const ROP6_EPISODE_FIELDS = Object.freeze({
  typeU16At0: 0, // u16@+0: 0 = main (EpiState lane @0x18bcc0), 1 = special (raw push @0x18bf10); GetEpisodeType @0x14fe48
  groupS16At2: 2, // s16@+2: specials 0..5 (the SetClearMainEpi group match @0x152ee4), mains -1 (the >=0 gate @0x18bc84 skips them from the type-vector lane)
  titleSetAt4: 4, // THEATER __ChangeCurrentEpisode @0x1dc2fc, m_pnlTitleArea @0x1d8268
  backgroundSetAt6: 6, // @0x1dc336, m_pnlBGArea @0x1d8310
  raw8At8: 8, // raw u32: mains 247, 569..573; specials 0xffffffff — NEVER reinterpreted here
  titlePoolAt12: 12, // pool string @+0xc (stEpisodeData +4 store @0x18bcee)
  summaryPoolAt16: 16, // pool string — +8 store @0x18bcf2
  raw20At20: 20,
  raw24At24: 24,
});

function episodeSheetFields(dv, o, textAt) {
  return {
    titleSet: dv.getInt16(o + ROP6_EPISODE_FIELDS.titleSetAt4, true),
    backgroundSet: dv.getInt16(o + ROP6_EPISODE_FIELDS.backgroundSetAt6, true),
    raw8: dv.getUint32(o + ROP6_EPISODE_FIELDS.raw8At8, true),
    summary: textAt(dv.getUint32(o + ROP6_EPISODE_FIELDS.summaryPoolAt16, true)),
    raw20: dv.getUint32(o + ROP6_EPISODE_FIELDS.raw20At20, true), // s16 half consumed by SetCurActiveMapIdxByEpiGoalIdx's false leg -> Map+8 (@0x17644e)
    raw24: dv.getUint32(o + ROP6_EPISODE_FIELDS.raw24At24, true),
  };
}

/** EpiState values with byte-proven writers (SetEpiState caller set above).
 *  P6-AX §13: 1/2/3 append an episode struct in __Init (tbh @0x18bd04 cases
 *  1/2/3 -> @0x18bf60/@0x18bd10 + the @0x18bd26 append); 0 frees it
 *  (@0x18bf80, no append) — a state-0 main episode has no tab and no rows. */
export const ROP6_EPI_STATE = Object.freeze({
  cleared: 3, // the value op79/197 SetSwitchClear writes @0x1485bc (r2=3 -> str through @0x152e96-98) + the SetEpiTab new-mark tail @0x152eac
  opened: 2, // the T34 chapter door writes the bridge echo (SetEpiState(idx,sw,0) @0x19a940; sw is always 2 offline) + the task-22 purchase leg (@0x199e5e via tbh case 0 @0x198e80)
  storeMarked: 1, // SetClearMainEpi @0x152f08 writes 1 over the group's type-1 rows (callerless offline) + paid episodes (pages-1/2 unlock rows, refused)
  fresh: 0, // GS+0x32550 bits are 0 before any write (2-bit pool default) — __Init DELETES the struct (tbh case 0 @0x18bd04 -> free @0x18bf80)
});

/**
 * Build the episode list exactly the way `EpisodeMenu::__Init @0x18bc44`
 * reads it — pure data in, pure data out. With `goalRecords`/`goalCount`
 * (the SET_16 goal sheet) every row additionally carries the byte-proven
 * row->goal bind the device builds at @0x18bd50-@0x18bdd0 (see the block
 * comment above ROP6_EPISODE_GOAL_SET): `goalList` = the ascending indices of
 * the type-0 (main-list) records whose s32@+0xc names this row (the PUSH
 * order), and `goalIdx` = the first pushed record.
 *
 * P6-AX ROUND (job rop6-ax §1): the push is NOT the list the device shows.
 * `__Init` sorts each episode's main vector ascending by s16 record+0x10
 * (`MainMissionCompare @0x18681c` — `ldrsh [r0,#0x10]` vs `ldrsh [r1,#0x10]`,
 * `std::sort` @0x18be1c over `begin=[struct+0x1c]`/`end=[struct+0x20]`
 * @0x18bdf8/@0x18bdfa), and `__ChangeCurrentEpisode` lists a goal ONLY when
 * `GameSwitch::GetClearGoalState(goalIdx) != 0` (`cmp r0,#0; beq skip`
 * @0x18b0c2-@0x18b0c4; the 2-bit clear pool is GS+0x31663 via Get2BitSwitch
 * @0x15012c @0x15245e-@0x152474, written from SCRIPT ops 220/223 through
 * `SetGoalState @0x152d00` @0x14a658/@0x14a720). So each row also carries
 * `missions` = the ORDINAL-sorted type-0 records (the shown order), each
 * `{ goalIdx, ordinal, label, firstScript }` (label = `GetXlsString(u32@+0)`
 * @0x1922ac @0x18b1ba-@0x18b1c2; the shipped ordinals are unique 0..93, one
 * contiguous band per episode), `listedMissions` = the missions whose
 * `clearStateOf(goalIdx)` is nonzero — clear 1 (armed, op220 @0x14a720) AND
 * clear 2 (completed, op223 @0x14a658; sticky — @0x152d88 never overwrites
 * a 2) both list. There is NO sequential/+8-next leg: the full 4224 B
 * `__ChangeCurrentEpisode` is mapped and the only page-0 gate is `cmp r0,#0;
 * beq skip` @0x18b0c2-@0x18b0c4 — the "next" goal lists because op220 armed
 * it (clear 1), from predecessor play, a hub prologue, or the server
 * (`OnHttpSuccess` state-1 arm @0x19a7b8). Each listed row carries the
 * device item byte: 2 iff `goalIdx` equals the [menu+0x250] cache else 1
 * (`ite ne` @0x18b11c-@0x18b122); the cache holds `bigGoalIdxOf(epi)` ONLY
 * for episodes with a continue file (struct-s16@+0 = `IsExistContinueFile`
 * @0x19bb8c, strh @0x18bd20; ==1 -> `GetBigGoalIdxByEpiNum` @0x18ae58-
 * @0x18ae5e, else -1 @0x18a2a6), and `unlistedGoals` = the hidden rest
 * (clear-state 0, no row is built).
 *
 * P6-AX §13 (AV28-F4 — the §9 rule was HALF the device's gate): a main row
 * lists NOTHING without its episode STRUCT. `__Init` appends a struct only
 * for mains whose EpiState is nonzero (tbh @0x18bd04: case 0 frees the
 * 0x4c record @0x18bf80 with no append; cases 1/2/3 append via
 * @0x18bf60/@0x18bd10 + @0x18bd26; the s16=3/4 leg @0x18bfd4 needs a
 * negative server type and is dead offline). So `listedMissions` =
 * struct-present AND clear!=0, where the struct's goal vector binds goals
 * by STRUCT POSITION (a type-0 goal with s32@+0xc = g lands in the g-th
 * struct, `ldr [vec+g*4]` @0x18bda6, dropped past the struct count
 * @0x18bd9e) — identical to the episode binding while opened episodes form
 * a prefix, which the offline unlock order (local 3 + T34 2) guarantees.
 * Sides (type 1) never append: they attach their record to
 * struct[group]+0x28 @0x18bf10 iff group < struct-count (@0x18bc80-@0x18bc96)
 * and surface only in the pages-1/2 loop (EpiState-gated @0x18a382, still
 * refused). Each row therefore carries `structIdx` (its struct-vector
 * position, -1 = none), `hasStruct`, the struct s16@+0 (`s16`: 2 on paid
 * state-1 @0x18bf62, the continue file on 2/3 @0x18bd20, 0 on the bhi leg,
 * null without a struct) and `attached`; the model carries `tabs` (the
 * struct vector in order = the device's episode tabs, [0x3b8] count) and
 * `structCount`. The item-byte cache is s16==1-gated (`cmp #1` @0x18a29a):
 * a PAID episode (s16 2) with a continue file still caches -1 — every row
 * byte 1. `missions`/`goalList`/`goalIdx` stay the SHEET truth (ungated)
 * so the ordinal ladder remains introspectable; the VISIBLE list is
 * `listedMissions`, and `unlistedGoals` = sheet-bound but not listed
 * (hidden by EITHER gate).
 * @param {{records: Uint8Array, count: number, textAt: (poolOffset:number)=>string,
 *          epiStateOf?: (i:number)=>number, continueOf?: (i:number)=>boolean,
 *          goalRecords?: Uint8Array, goalCount?: number,
 *          clearStateOf?: (goalIdx:number)=>number, bigGoalIdxOf?: (epi:number)=>number}} src
 *   records = the SET_15 row bytes (count*0x1c), textAt resolves a pool
 *   offset to the UTF-8 string (the host owns the string pool).
 *   clearStateOf reads the 2-bit clear pool GS+0x31663 (default: fresh-zero
 *   — a fresh device lists NO mission rows); continueOf reports the
 *   episode's continue file (default false); bigGoalIdxOf reads
 *   [GS+0xc+4*epi] (default -1). The byte-2 cache = continueOf(epi) ?
 *   bigGoalIdxOf(epi) : -1 (@0x18a2a6/@0x18ae58-@0x18ae5e).
 */
function resolveEpisodeEpiIndex(row, policy, site) {
  if (row.structIdx >= 0 && row.structIdx !== row.index
      && applyRoP6Patch(policy, 'ROP6-B24', site, { index: row.index, structIdx: row.structIdx })) {
    return row.index;
  }
  return row.structIdx;
}

function buildEpisodeRowMissions({ i, hasStruct, s16, structPos, modelPolicy, missionObjs, bigGoalIdxOf, clearStateOf }) {
  const missions = Object.freeze(missionObjs(i));
  const epiKey = hasStruct
    ? resolveEpisodeEpiIndex({ index: i, structIdx: structPos[i] }, modelPolicy, 'ui/screens.roP6EpisodeRowsModel')
    : structPos[i];
  const big = s16 === 1 ? bigGoalIdxOf(epiKey) : -1;
  if (!hasStruct) {
    return {
      missions,
      listedMissions: Object.freeze([]),
      unlistedGoals: Object.freeze(missions.map((m) => m.goalIdx)),
    };
  }
  const structAll = missionObjs(epiKey);
  const listedMissions = Object.freeze(structAll
    .filter((m) => clearStateOf(m.goalIdx) !== 0)
    .map((m) => Object.freeze({ ...m, itemState: m.goalIdx === big ? 2 : 1 })));
  const listedSet = new Set(listedMissions.map((m) => m.goalIdx));
  const unlistedGoals = Object.freeze(missions.filter((m) => !listedSet.has(m.goalIdx)).map((m) => m.goalIdx));
  return { missions, listedMissions, unlistedGoals };
}

export function roP6EpisodeRowsModel(src = {}) {
  const { records, count, textAt, epiStateOf = () => 0, continueOf = () => false, clearStateOf = () => 0, bigGoalIdxOf = () => -1, extraOf = null, charOf = null, completionTables = null } = src;
  const modelPolicy = policyOf(src);
  // [P6-UI-33] Live header state shared by every row's `title` getter: the
  // mounted screen's side page flips this object, so the Episode painter
  // (which reads `w.model.rows[selected].title`) swaps `"2부. 늪 속으로"`
  // for `"단편 극장"` the moment the Short tab opens. The object itself is
  // mutable while the row/model wrappers stay frozen.
  const headerState = { page: 0 };
  if (!(records instanceof Uint8Array) || !Number.isInteger(count) || count < 0) {
    throw rop6UiError('episode-rows', 'needs {records: Uint8Array, count}');
  }
  if (records.length < count * ROP6_EPISODE_RECORD_SIZE) {
    throw rop6UiError('episode-rows', `records ${records.length} < count*${ROP6_EPISODE_RECORD_SIZE}`);
  }
  if (typeof textAt !== 'function') throw rop6UiError('episode-rows', 'textAt must be a function');
  let gdv = null;
  let gcount = 0;
  if (src.goalRecords !== undefined || src.goalCount !== undefined) {
    if (!(src.goalRecords instanceof Uint8Array) || !Number.isInteger(src.goalCount) || src.goalCount < 0) {
      throw rop6UiError('episode-goals', 'needs {goalRecords: Uint8Array, goalCount}');
    }
    if (src.goalRecords.length < src.goalCount * ROP6_EPISODE_GOAL_RECORD_SIZE) {
      throw rop6UiError('episode-goals', `goalRecords ${src.goalRecords.length} < goalCount*${ROP6_EPISODE_GOAL_RECORD_SIZE}`);
    }
    gdv = new DataView(src.goalRecords.buffer, src.goalRecords.byteOffset, src.goalRecords.byteLength);
    gcount = src.goalCount;
  }
  const dv = new DataView(records.buffer, records.byteOffset, records.byteLength);
  // P6-AX §13: the episode STRUCTS (the device's tabs). __Init walks SET_15
  // in index order; a main (GetEpisodeType @0x14fe48 = sheet u16@+0 offline:
  // 0 = main, 1 = side) appends its 0x4c struct iff EpiState != 0 (tbh
  // @0x18bd04: case 0 frees @0x18bf80 with no append; cases 1/2/3 append;
  // >3 appends via bhi @0x18bd02 — unreachable on the 2-bit pool). Sides
  // never append (the @0x18bc80 lane pushes into struct[group]+0x28/@0x18bef8
  // +0x34 instead). Struct order = SET_15 main order with state-0 rows cut.
  const epiStates = [];
  for (let i = 0; i < count; i += 1) {
    const raw = epiStateOf(i);
    epiStates.push(Number.isInteger(raw) ? raw : 0);
  }
  const structPos = new Array(count).fill(-1); // SET_15 idx -> struct-vector position
  const structEpis = []; // struct-vector position -> SET_15 idx ([0x3a8..0x3ac], count [0x3b8])
  for (let i = 0; i < count; i += 1) {
    const o = i * ROP6_EPISODE_RECORD_SIZE;
    if (dv.getUint16(o + ROP6_EPISODE_FIELDS.typeU16At0, true) !== 0) continue; // sides never append
    if (epiStates[i] === 0) continue; // tbh case 0 -> free @0x18bf80, no append
    structPos[i] = structEpis.length;
    structEpis.push(i);
  }
  // The device scan is over goal records, pushing ASCENDING (@0x18bd72-
  // @0x18bd96); replicate that walk so `goalList` is the engine's push order.
  // NOTE the push target is the g-th STRUCT (`ldr [vec+g*4]` @0x18bda6, g =
  // s32@+0xc gated g < struct-count @0x18bd9e): perRow[g] below is keyed by
  // that same g, so the struct at position p lists perRow[p] — the episode
  // binding while opened episodes form a prefix (the offline unlock order).
  const perRow = gdv ? Array.from({ length: count }, () => []) : null;
  if (gdv) {
    for (let j = 0; j < gcount; j += 1) {
      const go = j * ROP6_EPISODE_GOAL_RECORD_SIZE;
      const epi = gdv.getInt32(go + ROP6_EPISODE_GOAL_EPI_AT, true);
      if (epi < 0 || epi >= count) continue; // @0x18bd9c blt / @0x18bda0 bge
      if (gdv.getInt16(go + ROP6_EPISODE_GOAL_TYPE_AT, true) !== 0) continue; // main vector leg @0x18bdaa
      perRow[epi].push(j);
    }
  }
  // P6-AX round 10: the SIDE attach (pages 1/2). __Init's @0x18bc80 lane
  // walks SET_15 in index order; a side (type != 0) attaches its RECORD
  // POINTER (r6, the walking record @0x18bc88-@0x18bcaa) to
  // struct[group]+0x28 (@0x18bef8 — the page-1 vector) iff group <
  // struct-count (@0x18bc84-@0x18bc96). No sort: CCE's page-1 loop is a
  // plain post-increment walk (@0x18a34e-@0x18a356), so attach order =
  // ascending SET_15 index. The +0x34 vector (page 2) takes only type-2
  // rows (@0x18bd1c-@0x18bd20) and stays empty on the shipped sheet
  // (types {0, 1} only) — sideMissions2 below is the empty page-2 vector,
  // not a refusal.
  const sideVec = Array.from({ length: count }, () => []); // struct position -> attached side SET_15 idx
  for (let i = 0; i < count; i += 1) {
    const o = i * ROP6_EPISODE_RECORD_SIZE;
    if (dv.getUint16(o + ROP6_EPISODE_FIELDS.typeU16At0, true) === 0) continue;
    const g = dv.getInt16(o + ROP6_EPISODE_FIELDS.groupS16At2, true);
    if (g < 0 || g >= structEpis.length) continue; // @0x18bc84 blt / @0x18bc96 bhs
    sideVec[g].push(i);
  }
  const missionObjs = (g) => perRow[g].map((j) => {
    const go = j * ROP6_EPISODE_GOAL_RECORD_SIZE;
    return Object.freeze({
      goalIdx: j,
      ordinal: gdv.getInt16(go + ROP6_EPISODE_GOAL_ORDINAL_AT, true),
      label: textAt(gdv.getUint32(go + ROP6_EPISODE_GOAL_LABEL_AT, true)),
      firstScript: gdv.getUint32(go + ROP6_EPISODE_GOAL_FIRST_SCRIPT_AT, true),
    });
  }).sort((a, b) => (a.ordinal - b.ordinal) || (a.goalIdx - b.goalIdx));
  const rows = [];
  for (let i = 0; i < count; i += 1) {
    const o = i * ROP6_EPISODE_RECORD_SIZE;
    const type = dv.getUint16(o + ROP6_EPISODE_FIELDS.typeU16At0, true);
    const group = dv.getInt16(o + ROP6_EPISODE_FIELDS.groupS16At2, true);
    const state = epiStates[i];
    const hasStruct = type === 0 && structPos[i] >= 0;
    // The struct s16@+0: paid state-1 -> 2 (@0x18bf60-@0x18bf62); state 2/3 ->
    // IsExistContinueFile @0x19bb8c (strh @0x18bd20); other nonzero (the bhi
    // @0x18bd02 leg) keeps the memset 0; no struct -> null.
    const s16 = !hasStruct ? null : (state === 1 ? 2 : ((state === 2 || state === 3) ? (continueOf(i) ? 1 : 0) : 0));
    // Sides attach iff group < struct-count (@0x18bc84 blt / @0x18bc96 bhs
    // skip); mains attach by having a struct. (The device checks the count
    // at side-processing time; the shipped sheet lists all mains first, so
    // it is the final count.)
    const attached = type === 0 ? hasStruct : (group >= 0 && group < structEpis.length);
    const goalList = perRow ? Object.freeze(perRow[i].slice()) : null;
    // P6-AX: the SHOWN order — MainMissionCompare @0x18681c sorts ascending
    // by s16 record+0x10 (the shipped ordinals are unique, so the sort is
    // total). Listed = struct-present AND clear-state nonzero (@0x18b0c2-
    // @0x18b0c4): armed (1) rows list alongside completed (2) rows — the
    // "next" goal lists because op220 armed it, never through a sequential
    // leg (none exists). Without a struct NOTHING lists (tbh case 0).
    let missions = null;
    let listedMissions = null;
    let unlistedGoals = null;
    if (gdv) {
      ({ missions, listedMissions, unlistedGoals } = buildEpisodeRowMissions({
        i, hasStruct, s16, structPos, modelPolicy, missionObjs, bigGoalIdxOf, clearStateOf,
      }));
    }
    // P6-AX round 10: the page-1/2 SIDE lists of this row's STRUCT (the
    // tab at structPos[i] shows struct+0x28/+0x34). CCE's page loop (p =
    // 0..2 @0x18a650-@0x18a658) lists a side iff EpiState(side) != 0
    // (@0x18a37c-@0x18a384 — the idx is the SIGNED (rec-base)/28 @0x18a35a-
    // @0x18a376); the item byte is 3 iff EpiState == 1 else 1 (`cmp #1; ite
    // ne` @0x18a3d6-@0x18a3de — trap-1 clean, no remap). Byte 3 binds the
    // Unlock twin (@0x18a506), byte 1/2 the Start twin (@0x18aaf8); Detail
    // never binds on sides (item+0x10 = 0 @0x18a39a, so the sub-goal gate
    // @0x18ab14-@0x18ab1c fails — the NetCB rebind @0x187984-@0x1879f4
    // clones the Start pair only). The row text is item+0x3c =
    // GetXlsString(u32 rec+0x10) (@0x18a3e8/@0x18a3f4 — the +16 string,
    // NOT the +12 short title). hub = s16@+0x14 (the FALSE-leg hub
    // @0x17644e): sides 113..130.
    let sideMissions = null;
    let sideMissions2 = null;
    if (hasStruct) {
      const pose = structPos[i];
      sideMissions = Object.freeze(sideVec[pose]
        .filter((s) => epiStates[s] !== 0)
        .map((s) => {
          const so = s * ROP6_EPISODE_RECORD_SIZE;
          const st = epiStates[s];
          return Object.freeze({
            epi: s,
            group: dv.getInt16(so + ROP6_EPISODE_FIELDS.groupS16At2, true),
            title: textAt(dv.getUint32(so + ROP6_EPISODE_FIELDS.titlePoolAt12, true)),
            label: textAt(dv.getUint32(so + ROP6_EPISODE_FIELDS.summaryPoolAt16, true)),
            hub: (dv.getUint32(so + ROP6_EPISODE_FIELDS.raw20At20, true) << 16) >> 16,
            epiState: st,
            itemState: st === 1 ? 3 : 1,
            unlockable: st === 1, // byte 3 -> Unlock twin -> task 22 (0x16 @0x188cd8)
            startable: st !== 1, // byte 1 -> Start twin -> task 32 + goal -1 (@0x188e3a-@0x188eb8)
          });
        }));
      sideMissions2 = Object.freeze([]); // the +0x34 page-2 vector: type-2 rows only (@0x18bd1c-@0x18bd20), empty on the shipped sheet
    }
    // [P6-UI-24] The medals % is the achievement line's numeric tail
    // (`@0x18aa6e` sprintf "%d%%"): keep the formatted string on the row so
    // every painter emits the number instead of the bare label.
    const completion = completionTables
      ? Object.freeze(roP6EpisodeCompletion(completionTables, { extraOf, charOf }, i))
      : null;
    rows.push(Object.freeze({
      index: i,
      type, // 0 = main (EpiState lane @0x18bcc0), 1 = special (attach @0x18bf10)
      group, // specials 0..5; mains -1 (@0x18bc84 gate)
      ...episodeSheetFields(dv, o, textAt),
      // [P6-UI-33] Dynamic chapter banner: page 1 (Short) always resolves to
      // `단편 극장`; page 0 returns the shipped SET_15 title.
      get title() {
        return headerState.page === 1
          ? ROP6_EP_SHORT_HEADER
          : textAt(dv.getUint32(o + ROP6_EPISODE_FIELDS.titlePoolAt12, true));
      },
      epiState: state,
      cleared: state === ROP6_EPI_STATE.cleared, // @0x1485bc writes 3
      hasContinue: state >= 2 ? Boolean(continueOf(i)) : false, // strh leg only on the state2/3 arm @0x18bd10-0x18bd20 (= s16 === 1)
      structIdx: type === 0 ? structPos[i] : -1, // struct-vector position (@0x18bd26 append order); -1 = no struct (tbh case 0 @0x18bf80 / side)
      hasStruct, // mains: EpiState != 0 (the tab exists); sides never have one
      s16, // struct s16@+0: 2 paid / 1 continued / 0 plain-or-bhi / null structless
      attached, // in the menu: mains via struct, sides via group < struct-count (@0x18bc96)
      goalList, // ascending SET_16 type-0 rows bound to this episode (@0x18bd50-@0x18bdd0) — the PUSH order
      goalIdx: goalList && goalList.length > 0 ? goalList[0] : null, // the first pushed record
      missions, // ordinal-sorted SHEET truth (the ladder per episode); null without the goal sheet
      listedMissions, // VISIBLE rows: struct-present AND clear-state != 0 (@0x18b0c2-@0x18b0c4); item byte 2 iff s16==1 current
      unlistedGoals, // sheet-bound but hidden (by EITHER gate)
      sideMissions, // P6-AX round 10: the page-1 rows (struct+0x28, EpiState != 0 @0x18a37c-@0x18a384); null without a struct
      sideMissions2, // the page-2 rows (struct+0x34 — empty on the shipped sheet); null without a struct
      // H-CC4: the medals % = 100*(charGot+collGot)/(charTotal+collTotal)
      // (@0x18aa5c-@0x18aa62 over @0x1819cc/@0x167194 accumulations) — NOT
      // clear states (the ui4 wording is corrected); null without tables.
      completion,
      // [P6-UI-24] the numeric prompt (`@0x18aa6e`): "에피소드 달성도 XX%".
      achievementText: completion ? rop6EpisodeAchievementText(completion) : null,
      achievementLine: completion ? rop6EpisodeAchievementLine(completion, true) : null,
    }));
  }
  const model = Object.freeze({
    lane: Object.freeze({
      population: 'EpisodeMenu::__Init @0x18bc44 (GETXLSSET15 @0x18bc62 + GetEpiState @0x18bcca + IsExistContinueFile @0x18bd1c — ALL LOCAL; P6-AX §13: the tbh @0x18bd04 appends a struct per main with EpiState != 0 — case 0 frees @0x18bf80, cases 1/2/3 append, sides attach to struct[group]+0x28 @0x18bf10 iff group < struct-count @0x18bc96)',
      clearWriter: 'GameScript::SetSwitchClear @0x1485a0 bl SetEpiState(...,3,...) @0x1485bc; caller set of SetEpiState = 6 (2 local @0x1485bc/@0x152f08, 4 OnHttpSuccess @0x199e76/@0x19a5de/@0x19a868/@0x19a940)',
      serverPanels: 'Create bl StartNetwork(0x13) @0x189ee4 -> cashPoint/coupon panels ([this+0x288] read @0x186b76, @0x186b54)',
      requestLegs: 'start = StartNetwork(0x20) @0x1877d4/@0x188dea is the server REPORT — the start itself is local: mode 3 written on the tap (@0x188d24), OnSpriteEnd_CheckClose mode-3 leg @0x188206-@0x188216 bl StartGame @0x177784, tail SetState(5) @0x177814; the unlock sends task 22 (0x16): episode button @0x187668 bl @0x18773c (r0 = 0x16 @0x187732) AND the row twin @0x188c18 bl @0x188ce0 (r0 = 0x16 @0x188cd8 — round-10 correction: §1b read 0x20 here, but 0x20 is the START twin report @0x188de0/@0x188eb8 and NewStart @0x1878a2); NetCB_BuyShortStory @0x1878bc proceeds iff EpiState(epi) > 1 unsigned (@0x18792c/@0x187930-@0x187932), rebinds the Start pair (@0x187984-@0x1879f4) and clears [0x490] (@0x1879fc); override lane ItemPriceInfo @0x14fbe0 (null offline -> sheet value stands @0x14fe60; its 10 callers never touch the unlock path — the 3 CCE callers skip price display on NULL @0x18a956/@0x18ab6e/@0x18ad76)',
      goalBind: gdv
        ? 'SET_16 walked @0x18bd50-@0x18bdd0: s32@+0xc = g lands in the g-th STRUCT (`ldr [vec+g*4]` @0x18bda6, gate g < struct-count @0x18bd9e), s16@+4 == 0 -> main list (@0x18bdaa); SHOWN order = ascending s16@+0x10 (MainMissionCompare @0x18681c, sort @0x18be1c); LISTED iff the struct exists (EpiState != 0, tbh @0x18bd04) AND GetClearGoalState(goalIdx) != 0 (@0x18b0c2-@0x18b0c4; pool GS+0x31663 @0x152458, script writers ops 220/223 @0x14a658/@0x14a720 via SetGoalState @0x152d00); item byte 2 iff goal == [menu+0x250] else 1 (@0x18b11c-@0x18b122; the cache loads only when s16@+0==1 @0x18a29a -> @0x18ae58, else -1 @0x18a2a6); label = GetXlsString(u32@+0) @0x1922ac; tap goal = (recPtr - [[mgr]+0x3c])/20 @0x188d48-@0x188d50; start arms Map+0x18 = u32[SET_16[goal]+8] @0x176422'
        : null,
      bigGoalCache: 'GetBigGoalIdxByEpiNum @0x1507d8 reads u32 GS+0xc+4*epi (guard epi<=0xc7); __ChangeCurrentEpisode caches it at EpisodeMenu+0x250 ONLY when s16@+0==1 (@0x18a29a -> @0x18ae58-@0x18ae5e, else -1 @0x18a2a6 — so paid state-1 episodes, s16 2 @0x18bf62, never mark); writers: op220 SetGoalState state-1 leg str idx @0x152e26, op223 state-2 leg clears to -1 via InitCurBigGoal @0x152880/@0x152dea; byte 2 is a label marker (@0x18b1de beq @0x18b22a) — draw treats 1/2 identically (@0x18933e-@0x18934a) and the tap never reads the byte',
      completionPct: 'H-CC4 medals %: 100*got/total @0x18aa5c-@0x18aa62 over GetCharInfoCount_byEpsoide @0x1819cc (SET_14 s16+2==epi, @0x151a74) + GetCollectionInfoCount_byEpisode @0x167194 (SET_20 s16+16 / SET_21 s16+2 / SET_22 s16+10 via GetSwitchExtra @0x150ad8); raw trunc, NO min-1% rule (unlike the collection screen @0x16929a)',
    }),
    refusals: Object.freeze({
      rowRect: { refusal: 'rop6-ui-episode-row-rect-unresolved', cite: 'rows are DRAWN (m_pnlMissionListArea__OnDraw @0x1893c5 -> __DrawMissionItem @0x188f00) and hit-tested against RUNTIME item children (__HitTest_MissionItem @0x188930 reads [this+0x488]/[item+0x24/0x28] @0x18894a-0x188992) — not blob geometry; P6-AX models the runtime rects (viewport + GetDrawItemIndex scroll + rowH — ROP6_MISSION_LIST) and tapMissionRow resolves against them' },
      startRequest: { refusal: 'rop6-ui-episode-start-report-not-modelled', why: 'the tap also reports StartNetwork(0x20) @0x188dea (page 0) / @0x188eb8 (pages 1/2) to the server, then NetCB_CheckEpisode @0x18b324 chains task 33 begin @0x18b3d8-@0x18b3e2 on verify-OK; the port never fakes those requests — the START itself is local (action-word(+0x260) 3 @0x188d24/@0x188dfe -> StartGame @0x188216; a side start arms +0x268 = -1 @0x188e3a with +0x264 = the SIDE ROW @0x188e66, then the FALSE leg hubs it @0x17644e)' },
      typeOverride: { refusal: 'rop6-ui-episode-type-override-unresolved', cite: 'GetEpisodeInfoByEpiIdx @0x14fbe0 walks the store-fed ItemPriceInfo records; offline the walk yields null and the sheet u16@+0 stands (@0x14fe60 cbz -> keep r4)' },
      bigGoalWriter: { refusal: 'rop6-ui-biggoal-array-writer', cite: 'SETTLED (P6-AX2): positive writer op220 SetGoalState state-1 leg str idx,[GS+0xc+4*curEpi] @0x152e26; cleared to -1 by InitCurBigGoal @0x1528d0 (op223 leg @0x152dea, new game @0x1535a0); the menu caches it at +0x250 only when s16@+0==1 (@0x18ae58, else -1 @0x18a2a6)' },
      goalSheet: { refusal: 'rop6-ui-episode-goalsheet-absent', why: 'no {goalRecords, goalCount} passed — rows carry goalList:null and every startFromRow refuses by name' },
      sideArming: { refusal: 'rop6-ui-episode-side-arm-unwritten', cite: 'P6-AX round 10: pages 1/2 LIST for real now (row.sideMissions/sideMissions2 — the struct loop @0x18a356 over [struct+p*12+0x1c], EpiState(side)!=0 @0x18a37c-@0x18a384, item 3 iff ==1 @0x18a3d6-@0x18a3de). What stays open is the ARM: a side reaches EpiState 1 (paid, unlockable) only via SetClearMainEpi @0x152eb4 (0 direct xrefs — callerless offline; the T32 @0x19a5de leg needs a -32 the bridge never sends, and T19 fills only the purchaseItems mirror — AV33 defect 8: @0x199e5e-8c is the LIVE purchase leg, not a zero-trip loop). Under the bridge premise the grant past 1 IS shipped (task-22 purchaseItem at price 0 -> SetEpiState(epi,2) @0x199e76) — the port takes EpiState as host input and the unlock (1->2) is real once armed; fresh/login sides hold 0 and pages 1/2 list empty BY DESIGN' },
      itemContinue: { refusal: 'rop6-ui-episode-item-continue-unbound', cite: 'OnAction_MissionItemBtn_Continue @0x188ed0 has NO SetEventHandler bind site: __ChangeCurrentEpisode binds exactly 3 handlers (@0x18a506 unlock / @0x18aaf8 start / @0x18ab3e detail) and never loads the ContinueBtn members [+0x1f0]/[+0x20c] — the m_sgMissionItem_ContinueBtn template (@0x1614) is never cloned into a row; continue is EPISODE-level (m_sgContinueBtn @0x187230 -> mode 4 -> StartGame(0,0,epi,-1))' },
      entryRect: { refusal: 'rop6-ui-episode-entrybtn-rect-unresolved', cite: 'm_sgNewStartBtn @0x950 + m_sgContinueBtn @0x9a4 are children of runtime-positioned panels (@0x92c at (-142,-82), @0x980 at (-146,23)) — no static tap rect; the intents (new = startEpisode({epi, goalIdx:-1}) false leg @0x18780e-@0x187816, continue = startEpisode({epi}) mode-4 leg @0x187242 — epi = [0x3b4] = structIdx when a struct exists (@0x1877fc/@0x187812/@0x18723a/@0x187252), else the selected row (fresh [0x3b4] = -1 @0x187d20; list-mode CCE writes selected via `bls @0x18aa94` — the fallback matches the device normal path) are wired as verbs' },
      noStruct: { refusal: 'rop6-ui-episode-row-no-struct', cite: 'tbh @0x18bd04 case 0 -> free @0x18bf80 (no append): a state-0 main episode has no struct, so __ChangeCurrentEpisode takes the OOB tail @0x18aa8c (empty pages) and no row can start' },
    }),
    rows: Object.freeze(rows),
    // [P6-UI-33] the mutable page cell behind every row's `title` getter.
    headerState,
    tabs: Object.freeze(structEpis.map((epi, structIdx) => Object.freeze({
      structIdx, // struct-vector position ([0x3a8..0x3ac] order) — what __ChangeCurrentEpisode selects ([0x3b4]) and the tap reports (+0x264 @0x188d32)
      epi, // the SET_15 row behind this tab
      epiState: epiStates[epi],
      s16: rows[epi].s16,
      title: rows[epi].title,
    }))),
    structCount: structEpis.length, // [EpisodeMenu+0x3b8] @0x18bde0 — the tab count (0 fresh: every struct freed)
  });
  EPISODE_MODEL_POLICY.set(model, modelPolicy);
  return model;
}

/** The agreed contract with the play lane (job rop6-ui3 §1): the session
 *  exposes `startEpisode({ epiNum, goalIdx })` (boot.js `startEpisode` —
 *  landed round 6, the StartGame arm), and answers the armed goal row or a
 *  named refusal. Never throw at a missing/partial verb. */
export const ROP6_EPISODESTART_CONTRACT = Object.freeze({
  verb: 'session.startEpisode',
  arg: '{ epiNum = the STRUCT position (= EpisodeMenu+0x264 = [this+0x3b4] @0x188d20/@0x188d32, written by __ChangeCurrentEpisode @0x18aac0; equals the SET_15 row while opened episodes form a prefix — P6-AX §14) — EXCEPT side starts (P6-AX round 10: +0x264 = the SIDE ROW, (recPtr-base)/28 @0x188e42-@0x188e66), goalIdx = the SET_16 row index (= EpisodeMenu+0x268, (recPtr - [[mgr]+0x3c])/20 @0x188d50; -1 for entries and side starts @0x18780e/@0x188e3a) }',
  returns: '{ epiNum, goal } the StartGame arm (word+8 -> Map+0x18 @0x176424), or { refusal }',
  cite: 'OnAction_MissionItemBtn_Start @0x188cfd; OnSpriteEnd_CheckClose ldr +0x260 @0x1881be / tbb @0x1881c6 (action-3 case body @0x1881d0); StartGame @0x177784 -> SetCurActiveMapIdxByEpiGoalIdx @0x176408',
});

/* P6-AX round 10: the EpisodeMenu entry-leg fields (whole-method scans —
 * every EpisodeMenu method disassembled for these offsets):
 * - [menu+0x254] = the MODE id. Ctor writes -1 (@0x187c6a); ONLY
 *   `__ChangeMode @0x1882ac` writes after (@0x18835c/@0x188386/@0x1884de
 *   store the new mode; old == new exits at once (cmp @0x1882bc / beq
 *   @0x1882be -> @0x188360 — AV33 defect 4: @0x1882c8-2cc is the [0x3b4]
 *   bounds check). 9
 *   callers: __Init -> 0 (@0x18beea), CCE -> 0 (@0x18ad0e), ProcessTick ->
 *   (old==2)?1:0 (@0x18b7d2), Down 0->2 (@0x189b7c), Up 1->3 (@0x189b18),
 *   BackButton 1->3 (@0x189a14), Close ->3 (@0x1885c6),
 *   NetCB_BeginEpisode ->3 when [0x254]!=0 (@0x18997e), and the dead
 *   MissionItemBtn_Continue ->3 (@0x188ef4). ORIGINAL/THEATER split (THEATER
 *   mode word = [this+0x264], `__ChangeMode @0x1d9a5c`; both builds agree on
 *   the SEMANTICS): 0 = OVERVIEW (Down/NewStart/Continue/CloseBtn gate ==0),
 *   1 = LIST (Up/Close/OnKeypress gate ==1), 2 = slide-in (list Show(1),
 *   SetLocation(0,[0x454])), 3 = slide-out. The THEATER mode legs and slide
 *   tables are modelled by `createRoP6EpisodeModeMachine` below.
 * - [menu+0x24c] = the CREATED episode. Ctor writes 0 (@0x187c5c);
 *   `Create(epi) @0x189e30` stores its arg (@0x189e86); the MainMenu
 *   callers pass [mainmenu+0x2dc] (@0x1910a8) — the same word as the
 *   continue epi (@0x190f64). CCE's initial selection clamps it
 *   (@0x18bec4-@0x18bed6). The port keeps selected-as-row (host input).
 * - [menu+0x260] = the CLOSE-ACTION word (AV33 defect 5: NOT the +0x254
 *   mode — the taps' "mode 3/4" writes land here and OnSpriteEnd_CheckClose
 *   dispatches on it (ldr @0x1881be, tbb @0x1881c6; action-3 body @0x1881d0):
 *   Start 3 @0x188d24/@0x188dfe, NewStart 3
 *   @0x187804, Continue 4 @0x187242; 11 unique writers per AV33's masked
 *   scan incl. banner/preview/close/backbutton).
 * - [menu+0x258] = the PAGE (0/1/2 — the CCE page loop @0x18a650).
 * - [menu+0x3b4] = the CCE-selected STRUCT position (written @0x18aac0);
 *   the row Start (@0x188d20/@0x188d32) AND both entries (NewStart
 *   @0x1877fc/@0x187812, Continue @0x18723a/@0x187252) report it. */
export const ROP6_EPISODE_MENU_STATE = Object.freeze({
  modeOffset: 0x254,
  createdEpiOffset: 0x24c,
  pageOffset: 0x258,
  selectedStructOffset: 0x3b4,
  modeFresh: -1, // ctor @0x187c6a
  modeOverview: 0, // __Init/CCE target; Down/NewStart/Continue/CloseBtn gate [0x254] == 0
  modeList: 1, // Up/Close/OnKeypress gate [0x254] == 1; ProcessTick land (old==2)?1:0
  modeSlideIn: 2, // Down 0->__ChangeMode(2, false), then 12-frame list slide
  modeCloseStart: 3, // Up(current)/BackButton/Close/BeginEpisode target; 9-frame slide-out
});

/* P6-AZ EPISODE ENTRY TOUCH RECTS (job P6-AZ §3 — the form-28 entry-button
 * hit rects are SETTLED; the SPRITE rects stay refused; wording corrected
 * per gate P6-AV5 D6). The TOUCH twins hang under the ANONYMOUS fullscreen
 * panel @0xea8 (id-word 0, (0,0,1280,768), link 0xffffffff → no name, no
 * member bind, nothing repositions it) — NOT under the runtime-positioned
 * entry parents: m_pnlTouch_NewStartBtn @0x1030 (id16 59, member +0x17c,
 * lookup @0x131b48) at (-142,-83,290,123) and m_pnlTouch_ContinueBtn @0x1050
 * (id16 60, member +0x180, lookup @0x131b7a) at (-146,34,300,95) — static
 * authored rects (gameui 1_27.bin). The SPRITES (m_sgNewStartBtn @0x950
 * under @0x92c at (-142,-82), m_sgContinueBtn @0x9a4 under @0x980 at
 * (-146,23)) ARE runtime-positioned (parents id-word 0x0) — refused.
 * LEGACY (P6-B006 / MEH-F9): this AUTHORED lane is device-FALSE — the THEATER
 * twins anchor via the fullscreen panel @0xea8 align 0x44 to NEW 497,300,289,123
 * and CONT 493,418,299,95 (the THEATER members are 0x18c/0x190, not 0x17c/0x180).
 * The host uses these anchored entries and ROP6_EP_OVERVIEW_TWINS.
 * VISIBILITY (P6-B006 retracts the old "the element HitTest has NO visibility
 * gate" claim): Show IS the touch gate. Every overview twin head is 0xc001
 * (touchable 0x4000 + hidden 0x8000; cflUiElement::Construct @0x242a0e stores
 * it as [+0x14], Show(0) sets 0x8000 @0x243d36); cflUiElement::BeenHit @0x247d64
 * returns 0 on 0x8000 (@0x247d7c-@0x247d82) and Touchable @0x1495f4 requires
 * (flags&0x1c000)==0x4000. The linked sprite's ChangeState @0x246c68 shows/hides
 * the twin (cflUiSpriteGroup::ProcessTick @0x246e14 promotes 0->1 when the appear
 * anim ends @0x246e7a). So a hidden twin is not hittable.
 * The port assumes the applicable twin is shown (the chapter select must
 * be tappable) and flags every coordinate hit with it: the old name
 * rop6-ui-episode-entry-visibility-unmapped stays (hosts match it). */
export const ROP6_EPISODE_ENTRY_RECTS = Object.freeze({
  new: Object.freeze({ name: 'm_pnlTouch_NewStartBtn', id16: 59, offset: 0x1030, member: 0x18c, rect: Object.freeze({ x: 497, y: 300, w: 289, h: 123 }) }),
  continue: Object.freeze({ name: 'm_pnlTouch_ContinueBtn', id16: 60, offset: 0x1050, member: 0x190, rect: Object.freeze({ x: 493, y: 418, w: 299, h: 95 }) }),
});

/** [p6-HUB] G1: the episode screen's hub-back twin. m_pnlTouch_CloseBtn
 *  @0xef0 rect (0,0,139,139) id 0xc001, sibling of the entry twins under
 *  the @0xea8 panel (anchored at top-left, disjoint from anchored entry twins). */
export const ROP6_EP_CLOSE = Object.freeze({ name: 'm_pnlTouch_CloseBtn', offset: 0xef0, rect: Object.freeze({ x: 0, y: 0, w: 139, h: 139 }) });

/** [p6-HUB] G1: pure rect test on ROP6_EP_CLOSE — the twin descriptor or null. */
export function rop6EpCloseHit(x, y) {
  const px = Math.trunc(x);
  const py = Math.trunc(y);
  const r = ROP6_EP_CLOSE.rect;
  if (px >= r.x && px < r.x + r.w && py >= r.y && py < r.y + r.h) {
    return { close: true, name: ROP6_EP_CLOSE.name, offset: ROP6_EP_CLOSE.offset };
  }
  return null;
}

/** Coordinate hit for the anchored episode-level entries: 'new' | 'continue' | null
 *  (ChildHitTest LAST->FIRST order: Continue @0x1050 over NewStart @0x1030 on y 418..422). */
export function rop6EpisodeEntryHit(x, y, hasContinue = true) {
  const px = Math.trunc(x);
  const py = Math.trunc(y);
  for (const kind of ['continue', 'new']) {
    if (kind === 'continue' && !hasContinue) continue;
    const e = ROP6_EPISODE_ENTRY_RECTS[kind];
    if (px >= e.rect.x && px < e.rect.x + e.rect.w && py >= e.rect.y && py < e.rect.y + e.rect.h) {
      return {
        entry: kind,
        name: e.name,
        id16: e.id16,
        offset: e.offset,
        visibility: 'rop6-ui-episode-entry-visibility-unmapped',
        visibilityWhy: 'twins hidden by the __ChangeCurrentEpisode hide run (@0x18a6fc/@0x18a708) with no twin Show(1) anywhere in the function nor __Init (byte census); the port assumes the layout leg shows the applicable twin',
      };
    }
  }
  return null;
}

/** Pure join: the START intent a tapped row publishes — `{ epiNum, goalIdx,
 *  firstScript }` for a bound row (the engine's own argument pair), or a
 *  named refusal exactly where the device returns without writing the start
 *  fields (@0x188d18-@0x188d1c NULL record / @0x188d0c missing row). */
export function roP6EpisodeStartFromRow(model, index) {
  const opts = arguments[2] ?? null;
  if (!model || !Array.isArray(model.rows)) throw rop6UiError('episode-model', 'startFromRow needs a roP6EpisodeRowsModel result');
  const row = model.rows.find((r) => r.index === index);
  if (!row) return { epiNum: null, goalIdx: null, refusal: `rop6-ui-episode-row-unknown:${String(index)}`, cite: 'the loop bound is GetXlsCount(0xf) @0x18bc62; an index past it has no row struct' };
  if (row.goalList === null) return { epiNum: null, goalIdx: null, refusal: model.refusals.goalSheet.refusal, why: model.refusals.goalSheet.why };
  // P6-AX §13: a state-0 main has no struct (tbh case 0 @0x18bf80), so the
  // device builds no pages for it (OOB tail @0x18aa8c) and no row can start.
  if (row.type === 0 && row.hasStruct === false) {
    return {
      epiNum: null,
      goalIdx: null,
      refusal: model.refusals.noStruct.refusal,
      why: `episode row ${index} has EpiState 0 — __Init freed its struct, so the device shows no tab and no rows for it`,
      cite: model.refusals.noStruct.cite,
    };
  }
  if (row.goalIdx === null) {
    return {
      epiNum: null,
      goalIdx: null,
      refusal: 'rop6-ui-episode-row-no-bound-goal',
      why: `episode row ${index} (type ${row.type}) has NO type-0 SET_16 record naming it at +0xc`,
      cite: 'device: [item+8] NULL -> beq @0x188d1c returns 1 writing nothing (StartNetwork(0x20) never sent); the shipped sheet binds only rows 0..5 (all SET_16 s32@+0xc in 0..5)',
    };
  }
  // [P6-UI-18] Enforce the native ownership/unlock gate: a paid row
  // (EpiState 1) must be purchased before it can start (NetCB_BuyShortStory
  // proceeds only when EpiState > 1, @0x18792c-@0x187932).
  const lock = rop6EpisodeLockState(row, opts ?? {});
  if (!lock.startable) {
    return {
      epiNum: null,
      goalIdx: null,
      refusal: lock.refusal,
      why: lock.why,
      cite: lock.cite,
      unlockable: lock.unlockable,
      epiState: lock.epiState,
    };
  }
  const policy = policyOf(opts) ?? EPISODE_MODEL_POLICY.get(model) ?? null;
  const epiNum = resolveEpisodeEpiIndex(row, policy, 'ui/screens.roP6EpisodeStartFromRow');
  return {
    epiNum,
    goalIdx: row.goalIdx,
    goalList: row.goalList,
    firstScript: null, // resolved by the SESSION side from the sheet (@0x176422) — the UI never invents it
    cite: 'action-word(+0x260) 3 @0x188d24, +0x264 = [this+0x3b4] @0x188d20/@0x188d32, +0x268 = goal @0x188d50, +0x26c = 1 @0x188d44',
  };
}

function episodeNewStartBoundsRefusal(kind, row, selected, model, policy) {
  if (kind !== 'new' || row.type === 0) return null;
  if (!applyRoP6Patch(policy, 'ROP6-B24', 'ui/screens.tapEpisodeEntryNewBounds', { selected, rowType: row.type, structCount: model.structCount })) {
    return null;
  }
  return {
    started: false,
    entry: kind,
    refusal: 'rop6-ui-episode-newstart-out-of-bounds',
    why: `episode ${selected} (type ${row.type}) is out of main-episode bounds for NewStartBtn`,
    cite: 'ROP6-B24: EpisodeMenu::m_sgNewStartBtn__OnAction @T 0x1d8f7c bounds check on selected episode',
  };
}

function findEpisodeFormCells(form, opts) {
  let startCell = null;
  let listAreaCell = null;
  let itemCell = null;
  if (opts.formBytes && opts.infoBytes) {
    for (const el of rop6UiFormElements(opts.formBytes, opts.infoBytes, form)) {
      if (el.name === 'm_pnlTouch_MissionItem_StartBtn') startCell = el;
      else if (el.name === 'm_pnlMissionListArea') listAreaCell = el;
      else if (el.name === 'm_pnlMissionItem') itemCell = el;
    }
  }
  return { startCell, listAreaCell, itemCell };
}

/** Apply the intent through the session verb (missing verb -> named refusal,
 *  never a throw, never a silent fire). */
export function roP6EpisodeStartApply(session, intent = {}) {
  if (intent.refusal) return { fired: null, intent };
  if (!session || typeof session.startEpisode !== 'function') {
    return {
      fired: null,
      intent,
      refusal: 'rop6-ui-episode-start-verb-missing',
      why: 'the play lane owns session.startEpisode({epiNum, goalIdx}); this layer never arms Map+0x18 itself',
      contract: ROP6_EPISODESTART_CONTRACT,
    };
  }
  const out = session.startEpisode({ epiNum: intent.epiNum, goalIdx: intent.goalIdx });
  return { fired: out ?? null, intent };
}

/**
 * Mount form 28 as the CHAPTER-SELECT screen: the real hit-test drives its
 * shown controls; `model` (roP6EpisodeRowsModel) publishes the local row
 * list; a tap INSIDE the drawn row band publishes the model plus the named
 * row-rect refusal (never a fake row id).
 *
 * P6-AX ROUND (job rop6-ax §1) replaces the template-band START lane with
 * the device's mission rows: `missionScroll` (setScroll/drag, clamped
 * 0..maxScroll @0x19cfe0), `missionRows()` (the visible listed rows with
 * their `GetDrawItemIndex`-exact rects), and `tapMissionRow(x, y)` — a tap on
 * a listed row's Start twin publishes the engine's own
 * `startEpisode({epiNum, goalIdx})` pair (action-word(+0x260) 3 @0x188d24, +0x268 =
 * (recPtr-base)/20 @0x188d50) and applies it when a session verb is
 * supplied; a tap on the Detail twin stashes the row's detail
 * (`[this+0x530] = item` @0x188c0a, no session call); taps past the listed
 * rows / on unbound episodes get the named refusal the device performs
 * (clear-state 0 builds no row @0x18b0c2-@0x18b0c4; NULL [item+8] returns
 * without writing @0x188d18-@0x188d1c). The episode-level entries are
 * `tapEpisodeEntry('new'|'continue')` (P6-AZ: touch-twin hit rects static
 * via `rop6EpisodeEntryHit(x, y)`; sprite rects still refused) plus the
 * mission-item Continue handler is dead GLOBALLY (P6-AZ cite in
 * tapMissionRow — no continue twin exists on any page-0 row).
 *
 * P6-AX ROUND 10 adds the side pages: `sidePage()`/`setSidePage(p)` (the
 * [0x258] page; a switch resets the scroll like SetFirstItem(0)
 * @0x18ad4a), `sideRows()` (the selected struct's page-1/2 rows with the
 * page-0 geometry machine), and `tapSideRow(x, y)` — the Unlock twin
 * purchases through the real net handle (task 22 @0x188ce0) and the
 * Start twin emits the side-start intent (+0x264 = the side ROW
 * @0x188e66, goal -1 @0x188e3a). Entries source [0x3b4] = structIdx.
 */
export function mountRoP6EpisodeScreen(form, model, opts = {}) {
  if (!form || form.formId !== ROP6_EPISODE_FORM) {
    throw rop6UiError('not-episode-form', `episode screen needs form ${String(ROP6_EPISODE_FORM)}, got ${form ? form.formId : String(form)}`);
  }
  if (!model || !Array.isArray(model.rows)) {
    throw rop6UiError('not-episode-model', 'episode screen needs a roP6EpisodeRowsModel result');
  }
  const patchPolicy = policyOf(opts) ?? EPISODE_MODEL_POLICY.get(model) ?? null;
  const screen = mountRoP6Screen(form, { patchPolicy });
  const selected = Number.isInteger(opts.selected) ? opts.selected : 0;
  let sidePage = 0;
  // [P6-UI-33] a mount always starts on page 0 (fresh __Init [0x258] = 0).
  if (model.headerState && typeof model.headerState === 'object') model.headerState.page = 0;
  let hostMode = Number.isInteger(opts.mode) ? opts.mode : null;
  const { startCell, listAreaCell, itemCell } = findEpisodeFormCells(form, opts);
  const selRow = () => model.rows.find((r) => r.index === selected) ?? null;
  let missionScrollPx = 0; // the ScrollContainer [+0x18] value (SetCurrentValue @0x19cfe0 clamps 0..max)
  // [p6-EP] the list area the rows are windowed, clipped and hit-tested in:
  // AX's AUTHORED viewport until setMissionScroll hands the RUNTIME one (the
  // EP production path passes the anchored ROP6_EP_LIST_AREA, the rect the
  // device's ONE container reads at Init — V-EP MF2).
  let listArea = ROP6_MISSION_LIST.viewport;
  function missionScrollState() {
    const row = selRow();
    const n = row && row.listedMissions ? row.listedMissions.length : 0;
    return rop6MissionScroll(n, missionScrollPx, listArea.h); // [p6-EP]
  }
  function missionRowList() {
    const row = selRow();
    const sc = missionScrollState();
    if (!row || !row.listedMissions || sc.last < sc.first) return [];
    const out = [];
    for (let slot = sc.first; slot <= sc.last; slot += 1) {
      const m = row.listedMissions[slot];
      const rect = rop6MissionRowRect(slot, sc);
      out.push({
        slot,
        goalIdx: m.goalIdx,
        ordinal: m.ordinal,
        label: m.label,
        firstScript: m.firstScript,
        itemState: m.itemState,
        rect,
        startTwin: rop6MissionTwinRect(rect, 'start'),
        detailTwin: rop6MissionTwinRect(rect, 'detail'),
      });
    }
    return out;
  }
  function inRect(x, y, r) {
    return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  }
  // P6-AX round 10: the side-page row machine — the SAME ScrollContainer
  // geometry as page 0 (viewport + GetDrawItemIndex scroll + rowH), driven
  // by the selected struct's side vector ([struct+p*12+0x1c] @0x18a356).
  function sideVecOf() {
    const row = selRow();
    if (!row) return [];
    if (sidePage === 1) return row.sideMissions || [];
    if (sidePage === 2) return row.sideMissions2 || [];
    return [];
  }
  function sideScrollState() {
    return rop6MissionScroll(sideVecOf().length, missionScrollPx, listArea.h); // [p6-EP]
  }
  function sideRowList() {
    const vec = sideVecOf();
    const sc = sideScrollState();
    if (vec.length === 0 || sc.last < sc.first) return [];
    const out = [];
    for (let slot = sc.first; slot <= sc.last; slot += 1) {
      const m = vec[slot];
      const rect = rop6MissionRowRect(slot, sc);
      out.push({
        slot,
        epi: m.epi,
        group: m.group,
        title: m.title,
        label: m.label,
        hub: m.hub,
        epiState: m.epiState,
        itemState: m.itemState,
        rect,
        // Byte 3 binds Unlock (@0x18a506), byte 1/2 Start (@0x18aaf8);
        // sides never bind Detail (item+0x10 = 0 @0x18a39a).
        unlockTwin: m.itemState === 3 ? rop6MissionTwinRect(rect, 'unlock') : null,
        startTwin: m.itemState !== 3 ? rop6MissionTwinRect(rect, 'start') : null,
      });
    }
    return out;
  }
  return {
    ...screen,
    screen,
    model,
    rows: model.rows,
    selected,
    serverPanels: model.lane.serverPanels,
    startCell: startCell ?? null,
    listAreaCell: listAreaCell ?? null,
    itemCell: itemCell ?? null,
    /** [p6-B006] The host-handed mode (null = the legacy composite host). */
    episodeMode() {
      return hostMode;
    },
    /** [p6-B006] Hand the host's mode machine value; a non-integer clears it
     *  (the legacy composite). Returns the stored value. */
    setEpisodeMode(m) {
      hostMode = Number.isInteger(m) ? m : null;
      return hostMode;
    },
    tapEpisode(x, y) {
      const out = screen.tap(x, y);
      out.episode = {
        rowCount: model.rows.length,
        mainRows: model.rows.filter((r) => r.type === 0).map((r) => r.index),
        specialRows: model.rows.filter((r) => r.type !== 0).map((r) => r.index),
        tabs: (model.tabs ?? []).map((t) => t.epi), // P6-AX §13: the device's tabs = structs in vector order ([0x3b8] count)
        rowRect: model.refusals.rowRect,
        startRequest: model.refusals.startRequest,
      };
      return out;
    },
    /** The pure join (no session needed): the tapped row's START intent. */
    startFromRow(index = selected) {
      return roP6EpisodeStartFromRow(model, index, { patchPolicy });
    },
    /** The scroll state ([+0x18]) for the selected episode's listed rows. */
    missionScroll() {
      return missionScrollState();
    },
    /** Set the scroll position (device clamp 0..maxScroll @0x19cfe0).
     *  [p6-EP] `area` (optional) = the runtime list-area rect {x,y,w,h}; it
     *  sticks for the mount's later windows, clips and taps. */
    setMissionScroll(px, area) {
      const row = selRow();
      if (area && Number.isInteger(area.h) && area.h > 0) listArea = { x: area.x, y: area.y, w: area.w, h: area.h }; // [p6-EP]
      // [p6-EP] ONE ScrollContainer serves the shown page: its count is the
      // CURRENT page's (THEATER SetItemCount @0x1dacfe / @0x1dc786), so the
      // clamp reads the side vector on pages 1/2.
      const n = sidePage !== 0 ? sideVecOf().length : (row && row.listedMissions ? row.listedMissions.length : 0);
      missionScrollPx = rop6MissionScroll(n, px, listArea.h).scroll; // [p6-EP]
      return sidePage !== 0 ? sideScrollState() : missionScrollState();
    },
    /** A finger drag of `dyPx` design units (up = negative): the device
     *  routes drags through `InputProc @0x19d35c` — touch types 6/7/9/10
     *  dispatch to vtbl +0x34/+0x3c/+0x40/+0x38 (jump table @0x19d38c:
     *  type 8 ignored @0x19d371; P6-AZ decode). P6-AX round 10: the move
     *  leg (+0x3c = `__InputProc_TouchMove @0x19d210`, stored-relative slot
     *  0x9329a4 of the vtable at 0x932960 — AV33 defect 6: the object vtbl
     *  is table+8, so the literal absolute 0x93299c would read TouchDown)
     *  is READ — scroll -= delta where delta = cur - last
     *  on the Init-direction axis (@0x19d260-@0x19d26c), the deadzone
     *  u32[0x38] is 0 (ctor @0x19e514; `SetDragBound @0x180a4c` is
     *  callerless), the latch is TouchDown ([0x30]=1, last=down point
     *  @0x19d084-@0x19d098) / TouchUp ([0x30]=[0x31]=0 @0x19d140-
     *  @0x19d144), and the mission list is vertical (Init r1 = 0 @0x187022/
     *  @0x187042). So scroll -= dy is EXACT (one latched move), and the
     *  clamp is the device's (`SetCurrentValue @0x19cfe0`). The flick tail
     *  (`__InputProc_TouchFlick @0x19d1b4`) is not modelled. Returns the
     *  new scroll state. */
    dragMissionList(dyPx) {
      return this.setMissionScroll(missionScrollPx - dyPx);
    },
    /** The visible listed rows with their device-exact rects. */
    missionRows() {
      return missionRowList();
    },
    /** Tap a mission row of the selected episode: the device hit-tests the
     *  RUNTIME CLONES (`__HitTest_MissionItem @0x188930`), so this resolves
     *  against the model geometry (viewport + scroll + rowH), not the blob.
     *  Start twin -> the engine's startEpisode pair (action-word(+0x260) 3 @0x188d24);
     *  Detail twin -> the stashed detail (`[this+0x530] = item` @0x188c0a,
     *  no session call). Page-0 rows never carry the Unlock twin (state-3
     *  items come only from the pages-1/2 loop @0x18a3d6-@0x18a3de), and
     *  the mission-item Continue handler is DEAD (P6-AZ:
     *  `OnAction_MissionItemBtn_Continue @0x188ed1`, thunk @0x188efd —
     *  zero xrefs, absent from the 447-entry stub table @0x93c888, zero
     *  literals outside its own .dynsym entries — unbound GLOBALLY, so
     *  the port correctly has no mission-item continue twin). */
    tapMissionRow(x, y, { session } = {}) {
      const row = selRow();
      const sc = missionScrollState();
      const out = { started: false, x, y, selected, scroll: sc.scroll };
      // [p6-B006] the mode gate (m_pnlMissionListArea__OnKeypress @0x1da2de-
      // @0x1da2e6: [0x264] != 1 returns 1). Off for the legacy composite host.
      if (hostMode !== null && hostMode !== 1) {
        return { ...out, refusal: 'rop6-ui-episode-list-mode', mode: hostMode, cite: 'm_pnlMissionListArea__OnKeypress @0x1da2de-@0x1da2e6: [0x264] != 1 returns 1' };
      }
      if (!row) {
        out.refusal = `rop6-ui-episode-row-unknown:${String(selected)}`;
        out.cite = 'the loop bound is GetXlsCount(0xf) @0x18bc62; an index past it has no row struct';
        return out;
      }
      if (!row.listedMissions) {
        out.refusal = model.refusals.goalSheet.refusal;
        out.why = model.refusals.goalSheet.why;
        return out;
      }
      if (row.missions.length === 0) {
        return {
          ...out,
          refusal: 'rop6-ui-episode-row-no-bound-goal',
          why: `episode row ${selected} (type ${row.type}) has NO type-0 SET_16 record naming it at +0xc — the page vector is empty`,
          cite: 'device: [item+8] NULL -> beq @0x188d1c returns 1 writing nothing; the shipped sheet binds only rows 0..5',
        };
      }
      // [P6-UI-18] A paid-but-unpurchased episode never starts its missions.
      const lock = rop6EpisodeLockState(row);
      if (!lock.startable) {
        return { ...out, refusal: lock.refusal, why: lock.why, cite: lock.cite, unlockable: lock.unlockable, epiState: lock.epiState };
      }
      const v = listArea; // [p6-EP] the runtime list area (authored until handed one)
      if (!inRect(x, y, v)) {
        out.startRefusal = `rop6-ui-episode-start-hit-elsewhere:(${String(x)},${String(y)})`;
        return out;
      }
      const rows = missionRowList();
      const hitRow = rows.find((r) => inRect(x, y, r.rect)) ?? null;
      if (!hitRow) {
        // P6-AX §13: a structless main hides its goals behind the STRUCT
        // gate (tbh case 0 @0x18bf80 — clear states unread), not the clear
        // gate; the refusal NAME stays (hosts match it) while the why names
        // the actual gate.
        const structless = row.type === 0 && row.hasStruct === false;
        return {
          ...out,
          started: false,
          refusal: 'rop6-ui-episode-row-unlisted',
          why: structless
            ? `episode ${selected} has no struct (EpiState 0 -> freed @0x18bf80): its ${row.unlistedGoals.length} goals build no rows regardless of clear state`
            : `slot past the ${sc.count} listed rows of episode ${selected} (clear-state 0 builds no row: ${row.unlistedGoals.length} goals hidden)`,
          cite: structless
            ? 'tbh @0x18bd04 case 0 -> free @0x18bf80 (no append); the OOB tail @0x18aa8c builds empty pages — the tap lands on the list background'
            : 'cmp r0,#0; beq skip @0x18b0c2-@0x18b0c4 — unlisted goals leave no gap, the tap lands on the list background',
          unlistedGoals: row.unlistedGoals.slice(),
        };
      }
      out.slot = hitRow.slot;
      out.goalIdx = hitRow.goalIdx;
      out.ordinal = hitRow.ordinal;
      out.label = hitRow.label;
      if (inRect(x, y, hitRow.detailTwin)) {
        out.twin = 'detail';
        out.detail = { goalIdx: hitRow.goalIdx, ordinal: hitRow.ordinal, label: hitRow.label };
        out.cite = '[this+0x530] = item @0x188c0a (CommonProc @0x188bc4 non-null @0x188c08); no session call — the detail panel reads the stash';
        return out;
      }
      if (!inRect(x, y, hitRow.startTwin)) {
        out.twin = null;
        out.refusal = 'rop6-ui-episode-row-background';
        out.why = `inside row slot ${hitRow.slot} (goal ${hitRow.goalIdx}) but on no touch twin`;
        out.cite = '__HitTest_MissionItem @0x188930 tests the CLONES only (+0x20/+0x28 @0x1889c0/@0x1889c2, +0x24/+0x2c @0x188982/@0x188984)';
        return out;
      }
      out.twin = 'start';
      const epiNum = resolveEpisodeEpiIndex(row, patchPolicy, 'ui/screens.tapMissionRow');
      const intent = {
        epiNum,
        goalIdx: hitRow.goalIdx,
        ordinal: hitRow.ordinal,
        via: 'start',
        cite: 'action-word(+0x260) 3 @0x188d24, +0x264 = [this+0x3b4] @0x188d20/@0x188d32, +0x268 = goal @0x188d50, +0x26c = 1 @0x188d44',
      };
      out.started = true;
      out.start = intent;
      if (typeof session !== 'undefined') out.startResult = roP6EpisodeStartApply(session, intent);
      return out;
    },
    /** The side page ([EpisodeMenu+0x258]): 0 = main goals (page 0),
     *  1/2 = the attached-side vectors (struct+0x28/+0x34 @0x18a356).
     *  Setting the page resets the scroll to 0 (SetFirstItem(0) @0x18ad4a). */
    sidePage() {
      return sidePage;
    },
    /** [P6-UI-33] The chapter banner text: the selected episode's title on
     *  page 0, `단편 극장` on the Short page. Never leaves the previous
     *  episode's `"2부. 늪 속으로"` string mounted behind the Short tab. */
    headerText() {
      return rop6EpHeaderText(model, selected, sidePage);
    },
    /** [P6-UI-24] The achievement line with its numeric `%` tail. */
    achievementText() {
      const row = selRow();
      return row && row.achievementLine ? row.achievementLine : '';
    },
    setSidePage(p) {
      const next = (p === 1 || p === 2) ? p : 0;
      // [p6-EP] THEATER __ChangeMissionListType @0x1dacac returns early when
      // [0x268] already holds the type (cmp/beq @0x1dacb6-@0x1dacb8): no
      // SetFirstItem, so re-applying the shown page keeps the scroll.
      if (next !== sidePage) {
        sidePage = next;
        missionScrollPx = 0;
      }
      // [P6-UI-33] keep the live chapter banner in lockstep with the tab.
      if (model.headerState && typeof model.headerState === 'object') model.headerState.page = sidePage;
      return { sidePage, scroll: sideScrollState() };
    },
    /** The visible side rows of the selected struct's current side page,
     *  with device-exact rects (the page-0 geometry machine). */
    sideRows() {
      return sideRowList();
    },
    /** Tap a side row (pages 1/2): the Unlock twin (item byte 3) purchases
     *  through the REAL net handle (`session.net.purchase`, task 22 =
     *  shop/purchaseItem — `movs r0,#0x16` @0x188cd8, bl StartNetwork
     *  @0x188ce0; the bridge answers price 0 and the result-0 leg writes
     *  SetEpiState(epi,2,0)+Save @0x199e76 — the caller rebuilds the model
     *  to see the rebound row, exactly like the NetCB rebind @0x187984-
     *  @0x1879f4). The Start twin (item byte 1) emits the side-start
     *  intent (+0x264 = the SIDE ROW @0x188e66, +0x268 = -1 @0x188e3a)
     *  and applies it when a session is present. Sides never bind Detail.
     *  Without `session.net` the unlock refuses BY NAME, never throws. */
    tapSideRow(x, y, { session } = {}) {
      const row = selRow();
      const sc = sideScrollState();
      const out = { started: false, unlocked: false, x, y, selected, sidePage, scroll: sc.scroll };
      // [p6-B006] the same mode gate as tapMissionRow (the list area keypress).
      if (hostMode !== null && hostMode !== 1) {
        return { ...out, refusal: 'rop6-ui-episode-list-mode', mode: hostMode, cite: 'm_pnlMissionListArea__OnKeypress @0x1da2de-@0x1da2e6: [0x264] != 1 returns 1' };
      }
      if (!row) {
        out.refusal = `rop6-ui-episode-row-unknown:${String(selected)}`;
        out.cite = 'the loop bound is GetXlsCount(0xf) @0x18bc62; an index past it has no row struct';
        return out;
      }
      if (sidePage !== 1 && sidePage !== 2) {
        out.refusal = 'rop6-ui-episode-side-page-unset';
        out.why = `side rows need page 1/2 ([this+0x258]); page ${sidePage} shows the main goals`;
        out.cite = '[this+0x258]-1 <= 1 unsigned @0x188c36-@0x188c3e (the Unlock twin runs only on pages 1/2)';
        return out;
      }
      const v = listArea; // [p6-EP] the runtime list area (authored until handed one)
      if (!inRect(x, y, v)) {
        out.startRefusal = `rop6-ui-episode-side-hit-elsewhere:(${String(x)},${String(y)})`;
        return out;
      }
      const rows = sideRowList();
      const hitRow = rows.find((r) => inRect(x, y, r.rect)) ?? null;
      if (!hitRow) {
        const structless = row.type === 0 && row.hasStruct === false;
        out.refusal = 'rop6-ui-episode-side-unlisted';
        out.why = structless
          ? `episode ${selected} has no struct (EpiState 0 -> freed @0x18bf80): the OOB tail @0x18aa8c builds no side rows`
          : `slot past the ${sc.count} side rows on page ${sidePage} (EpiState 0 builds no row @0x18a37c-@0x18a384)`;
        out.cite = structless
          ? 'tbh @0x18bd04 case 0 -> free @0x18bf80 (no append); the OOB tail @0x18aa8c builds empty pages'
          : 'GetEpiState(side) == 0 -> skip @0x18a382-@0x18a384 — unlisted sides leave no gap';
        return out;
      }
      out.slot = hitRow.slot;
      out.epi = hitRow.epi;
      out.hub = hitRow.hub;
      out.itemState = hitRow.itemState;
      if (hitRow.unlockTwin && inRect(x, y, hitRow.unlockTwin)) {
        out.twin = 'unlock';
        out.cite = 'OnAction_MissionItemBtn_Unlock @0x188c18: item byte 3 @0x188c28-@0x188c2c, page 1/2 @0x188c36-@0x188c3e, task 22 (r0 = 0x16 @0x188cd8) bl @0x188ce0, [0x490] = item @0x188ce8; the result-0 leg writes SetEpiState(epi,2,0)+Save @0x199e76 and NetCB_BuyShortStory @0x1878bc rebinds the Start pair';
        if (!session || !session.net || typeof session.net.purchase !== 'function') {
          out.refusal = 'rop6-ui-episode-unlock-net-missing';
          out.why = `side ${hitRow.epi} is paid (EpiState 1) but no net handle is present — the purchase (task 22) cannot run`;
          return out;
        }
        const receipt = session.net.purchase({ task: 22, epiIdx: hitRow.epi, cb: 'EpisodeMenu::NetCB_BuyShortStory' });
        out.unlocked = receipt !== null && receipt !== undefined && receipt.result === 0;
        out.purchase = receipt;
        return out;
      }
      // [P6-UI-18] A side story starts only after its purchase (EpiState >= 2);
      // state 1 rows are unlock-only, exactly like the main rows above.
      const sideState = Number.isInteger(hitRow.epiState) ? hitRow.epiState : 0;
      if (sideState < 2) {
        out.twin = null;
        out.refusal = 'rop6-ui-episode-locked';
        out.why = `side ${hitRow.epi} is not owned (EpiState ${String(sideState)}); the Unlock twin purchases it first`;
        out.cite = 'NetCB_BuyShortStory proceeds iff EpiState(epi) > 1 unsigned @0x18792c-@0x187932';
        return out;
      }
      if (!hitRow.startTwin || !inRect(x, y, hitRow.startTwin)) {
        out.twin = null;
        out.refusal = 'rop6-ui-episode-side-background';
        out.why = `inside side slot ${hitRow.slot} (epi ${hitRow.epi}) but on no touch twin`;
        out.cite = '__HitTest_MissionItem @0x188930 tests the CLONES only (+0x20/+0x28 @0x1889c0/@0x1889c2, +0x24/+0x2c @0x188982/@0x188984)';
        return out;
      }
      // P6-AX round 10: +0x264 = the SIDE ROW — `sb = (recPtr-base)/28`
      // @0x188e42-@0x188e50 stored @0x188e66 — NOT the struct position
      // (the page-0/mains asymmetry: mains report [0x3b4], sides report
      // the recPtr-derived SET_15 index). +0x268 = -1 @0x188e3a.
      out.twin = 'start';
      const intent = {
        epiNum: hitRow.epi,
        goalIdx: -1,
        hub: hitRow.hub,
        via: 'side-start',
        cite: 'action-word(+0x260) 3 @0x188dfe, +0x268 = -1 @0x188e3a, +0x26c = 0 @0x188e48, +0x264 = side row @0x188e66 -> StartGame -> FALSE arm (hub map s16@+0x14 @0x17644e, Map+0x18=-1 @0x17643c)',
      };
      out.started = true;
      out.start = intent;
      if (typeof session !== 'undefined') out.startResult = roP6EpisodeStartApply(session, intent);
      return out;
    },
    /** The episode-level entries (P6-AZ: the TOUCH-twin hit rects are
     *  static — ROP6_EPISODE_ENTRY_RECTS + `rop6EpisodeEntryHit(x, y)` —
     *  while the SPRITE rects stay runtime-positioned, see the `entryRect`
     *  refusal). `kind = 'new'` is the NewStart false leg (`+0x268 = -1`
     *  @0x18780e-@0x187816, Map+0x18=-1 + hub map @0x176438-@0x176452);
     *  `kind = 'continue'` is the mode-4 leg (`m_sgContinueBtn @0x187230`
     *  -> `StartGame(0,0,epi,-1)` @0x188262-@0x188270 ->
     *  `GameUtilSave::Load @0x177808`). Continue needs the episode's
     *  continue file (`IsExistContinueFile @0x19bb8c` arm). P6-AX round 10:
     *  BOTH entries source [0x3b4] = the STRUCT position (NewStart
     *  @0x1877fc/@0x187812, Continue @0x18723a/@0x187252 — the §14 ruling
     *  extends to the entries, identical under the offline prefix). */
    tapEpisodeEntry(kind, { session, hasContinueFile, patchPolicy: callPolicy } = {}) {
      if (kind !== 'new' && kind !== 'continue') {
        throw rop6UiError('episode-entry', `unknown episode entry ${String(kind)} ('new'|'continue')`);
      }
      // [p6-B006] the entry mode gate (m_sgNewStartBtn__OnAction @0x1d8f82-@0x1d8f8a /
      // m_sgContinueBtn__OnAction @0x1db14e-@0x1db152: [0x264] != 0 returns).
      if (hostMode !== null && hostMode !== 0) {
        return { started: false, entry: kind, refusal: 'rop6-ui-episode-entry-mode', mode: hostMode, cite: 'm_sgNewStartBtn__OnAction @0x1d8f82-@0x1d8f8a / m_sgContinueBtn__OnAction @0x1db14e-@0x1db152: [0x264] != 0 returns' };
      }
      const row = selRow();
      if (!row) {
        return { started: false, refusal: `rop6-ui-episode-row-unknown:${String(selected)}`, cite: 'GetXlsCount(0xf) @0x18bc62 bounds the row structs' };
      }
      // [P6-UI-18] A paid-but-unpurchased row never starts directly; the
      // native purchase leg (task 22) raises EpiState to 2 first
      // (@0x199e76, NetCB_BuyShortStory @0x18792c-@0x187932).
      if (kind === 'new') {
        const lock = rop6EpisodeLockState(row);
        if (!lock.startable) {
          return {
            started: false,
            entry: kind,
            refusal: lock.refusal,
            why: lock.why,
            cite: lock.cite,
            unlockable: lock.unlockable,
            epiState: lock.epiState,
          };
        }
      }
      if (kind === 'continue' && !hasContinueFile) {
        return {
          started: false,
          refusal: 'rop6-ui-episode-entry-no-continue-file',
          why: `episode ${selected} has no continue file (the strh arm needs state>=2 + IsExistContinueFile @0x18bd10-@0x18bd20)`,
          cite: 'm_sgContinueBtn__OnAction @0x187230 gates [this+0x254] == 0 (ldr @0x187234, cbnz @0x187238); without the file the device shows NewStart instead',
        };
      }
      const effectivePolicy = callPolicy ?? patchPolicy;
      const boundsRefusal = episodeNewStartBoundsRefusal(kind, row, selected, model, effectivePolicy);
      if (boundsRefusal) return boundsRefusal;
      const epi = row.structIdx >= 0
        ? resolveEpisodeEpiIndex(row, effectivePolicy, 'ui/screens.tapEpisodeEntry')
        : selected;
      const intent = kind === 'new'
        ? {
          epiNum: epi, goalIdx: -1, via: 'new', cite: 'action-word(+0x260) 3 @0x187804, +0x264 = [0x3b4] @0x1877fc/@0x187812 (structless: the selected row — list-mode CCE writes it via `bls @0x18aa94`; fresh [0x3b4] = -1 @0x187d20), +0x268 = -1 @0x18780e-@0x187816, +0x26c = [this+0x254] = 0 @0x187806 (gate @0x1877f8) -> false arm Map+0x18=-1 @0x17643c, hub map @0x17644e; skip corner ([0x254]>=1, empty pages) @0x18aaba',
        }
        : {
          epiNum: epi, goalIdx: null, via: 'continue', cite: 'mode 4 @0x187242, +0x264 = [0x3b4] @0x18723a/@0x187252 (selected-row fallback when structless), +0x268 = -1 @0x18724e -> sprite-end @0x18822c StartGame(0,0,epi,-1) -> GameUtilSave::Load @0x177808 (no map arm)',
        };
      const out = { started: true, entry: kind, start: intent };
      if (typeof session !== 'undefined') out.startResult = roP6EpisodeStartApply(session, intent);
      return out;
    },
  };
}

/* [p6-EP] THE EPISODE SCREEN BY TOUCH: episode switch, mission-type tabs and
 * the finger-scrolled row list, read from the THEATER build the device runs
 * (libmyst2.theater.5579f076.arm32; every address in this block is THUMB in
 * that blob; the AX cites above are the ORIGINAL build's).
 *
 * EPISODE SWITCH (the "tab"): form 28 carries no per-episode tab. The episode
 * changes through the two arrows under m_pnlEpChangeDir (@0x1a00, Show(1) in
 * EpisodeMenu::OnConstruct @0x1d8484-@0x1d848e): m_sgLeftScrollBtn [+0x244] /
 * m_pnlTouch_LeftScrollBtn [+0x248] and m_sgRightScrollBtn [+0x24c] /
 * m_pnlTouch_RightScrollBtn [+0x250] (cBaseFormEpisodeMenu::OnConstruct binds
 * @0x168d70-@0x168e02). m_sgRightScrollBtn__OnAction @0x1da124 /
 * m_sgLeftScrollBtn__OnAction @0x1da140: mode [0x264] <= 1 unsigned (cmp/bls
 * @0x1da12a-@0x1da12c) -> __EpisodeTransration([0x3c0] +1 / -1) @0x1d9d98.
 * There: count = [0x3c4] (the struct vector, __Init str @0x1dd84c); count <= 1
 * or target == current exits (@0x1d9da0-@0x1d9dac); target >= count wraps to 0
 * (`ite gt` @0x1d9dc2-@0x1d9dc6), target < 0 wraps to count-1 (@0x1d9f4a);
 * [0x26e] = target, [0x26d] = 1, DeltaFrame(+0x290).Init(100, 0, 10)
 * (@0x1d9dc8-@0x1d9ddc). ProcessTick @0x1dcf10 updates the frame each tick;
 * at value 0 it runs __ChangeCurrentEpisode([0x26e], 1, 1, 1) and Init(0, 100,
 * 10) (@0x1dd240-@0x1dd25e); at >99 [0x26d] = 0 (@0x1dcf8e-@0x1dcf92). The
 * dim is m_pnlEpChangeDir__OnDraw @0x1d8930: FillAlphaRect(alpha 100-[0x29c]).
 * DeltaFrame::Init(from,to,n) @0x1f2398 = linear (to-from)/n per Update
 * @0x1f23e4, clamped. So the switch lands on tick 10 after the tap and the
 * screen is live again on tick 20. Which episodes: the struct vector = the
 * mains whose EpiState != 0 (__Init tbh @0x1dd77a: case 0 frees @0x1dda50),
 * in SET_15 order; the arrows Show(1) only when the count > 1
 * (@0x1dd8a0-@0x1dd8b8, else Show(0) @0x1dda36-@0x1dda4c). The switch keeps
 * the list type [0x268] unless the new episode's page is empty (then
 * __ChangeMissionListType(0) @0x1dc9b8-@0x1dc9c2) and resets the scroll
 * (SetFirstItem(0) @0x1dc78e; arg2 = 1 from @0x1dd248).
 *
 * MISSION-TYPE TABS (pages 0/1/2 = [0x268]): OnConstruct tags the Down
 * buttons +0x30 = 0 Main [+0xcc] (@0x1d83b8), 1 ShortStory [+0xf4]
 * (@0x1d83da), 2 Secret [+0xd0] (@0x1d83f2), fills the page structs
 * this+0x3d0+0x2c*p (Act sprite +0xc, NoAct +0x10, Up touch twin +0x14 —
 * @0x1d84a0-@0x1d8536) and tags each Up twin +0x30 = p (@0x1d8594).
 * Page p lists struct+0x1c+12p (CCE @0x1dbbf4-@0x1dbc04): 0 = main goals, 1 =
 * type-1 sides (struct+0x28), 2 = type-2 sides (struct+0x34, none offline).
 * CCE shows a NON-EMPTY page's tab (Act iff current, NoAct otherwise, twin
 * Show(1) @0x1dc5b6-@0x1dc5e4) and hides an empty page's art + twin
 * (@0x1dc7c8-@0x1dc7e6). OnAction_MissionListBtn_Up @0x1db368 (mode 1,
 * release inside = CheckAreaTouchTypeState 3 @0x1db38a-@0x1db392): the
 * current tab closes the list (__ChangeMode(3) @0x1db3cc), another tab runs
 * __ChangeMissionListType(p) @0x1db3a8 = SetItemCount + SetFirstItem(0)
 * (@0x1dacfe/@0x1dad06). BOTH legs then branch on the page (@0x1db3ac) and
 * play its UI sound (cSoundEngineController::PlayUISoundFx @0x18e774, the
 * controller from GOT 0x9ef680): page 0 "episode_menu_main_mission_btn"
 * (@0x85ad28, bl @0x1db3be), pages 1 and 2 "episode_menu_secret_mission_btn"
 * (@0x85ad48, bl @0x1db3ec / @0x1db3dc), then __TabNewMarkOff (bl @0x1db3c4).
 *
 * THE ROW LIST: one UIHelper_ScrollContainer at EpisodeMenu+0x4dc, Init
 * @0x1d86f4 (axis r1 = 0 vertical, viewport [[+0x1e0]+0x28] = 507, itemH
 * [[+0x1e4]+0x28] = 96, gap 0, panel m_pnlMissionListArea). The viewport is
 * the ANCHORED height: cflUiForm::Construct sizes the form to the view box
 * (flGetViewBox bl @0x245bce, SetSize vcall @0x245bdc -> [+0x24]/[+0x28] +
 * OnResize(2) @0x242c2e) BEFORE it calls OnConstruct (vcall @0x245bf6), so the
 * authored 980x508 under the 1281x769 base reads as 979x507 (ROP6_EP_LIST_AREA;
 * V-EP MF2). Touches reach it
 * through m_pnlMissionListArea__OnKeypress @0x1da2d8 (createRoP6EpisodeListInput
 * below). The container itself is createRoP6ScrollContainer below, and the
 * flick event comes from the touch session (rop6TouchFlickEvent below).
 * The device's mode split (overview mode 0 with the Down buttons, list mode 1
 * entered by OnAction_MissionListBtn_Down @0x1db40c -> __ChangeMode(2)
 * @0x1db430) is MODELLED by `createRoP6EpisodeModeMachine` below (THEATER
 * [0x264]). The live host passes the current mode to the mount through
 * setEpisodeMode. Isolated users without a host keep the ungated API. */

/** The episode arrows' TOUCH twins: runtime (anchored) rects of form 28
 *  (gameui 1_27.bin) — authored (0,-79,100,118) under the anchored parents
 *  @0x1a20/@0x1a94, placed by fnUiAdjustAreaByAnchor (theater @0x23e0b4, the
 *  same 638 B as the original's @0x1b387c except one PLT-relative blx
 *  @0x23e0c8) = rop6AdjustFormTree (summary.js). Pinned against that
 *  function on the shipped bytes in tests/rop6-ep.test.js. */
export const ROP6_EP_ARROWS = Object.freeze({
  left: Object.freeze({ name: 'm_pnlTouch_LeftScrollBtn', sprite: 'm_sgLeftScrollBtn', offset: 0x1a74, member: 0x248, dir: -1, onAction: 0x1da140, rect: Object.freeze({ x: 0, y: 304, w: 100, h: 118 }) }),
  right: Object.freeze({ name: 'm_pnlTouch_RightScrollBtn', sprite: 'm_sgRightScrollBtn', offset: 0x1ae8, member: 0x250, dir: 1, onAction: 0x1da124, rect: Object.freeze({ x: 1180, y: 304, w: 100, h: 118 }) }),
});

/** The mission-type tabs (the Up touch twins) and their art, by PAGE
 *  ([0x268]): page 0 Main, page 1 ShortStory (the side stories), page 2
 *  Secret. Rects = rop6AdjustFormTree on form 28 (pinned in the EP test).
 *  `sound` = the SET_03 UI sound name OnAction_MissionListBtn_Up plays for
 *  the page (V-EP MF1; cites in the block comment above). */
export const ROP6_EP_TABS = Object.freeze([
  Object.freeze({ page: 0, name: 'm_pnlTouch_MainMissionBtn_Up', offset: 0x1960, act: 'm_sprMainMissionBtn_Up_Act', noact: 'm_sprMainMissionBtn_Up_NoAct', rect: Object.freeze({ x: 500, y: 137, w: 289, h: 104 }), actRect: Object.freeze({ x: 500, y: 137, w: 289, h: 74 }), noactRect: Object.freeze({ x: 500, y: 137, w: 295, h: 104 }), sound: 'episode_menu_main_mission_btn' }),
  Object.freeze({ page: 1, name: 'm_pnlTouch_ShortStoryBtn_Up', offset: 0x19a0, act: 'm_sprShortStoryBtn_Up_Act', noact: 'm_sprShortStoryBtn_Up_NoAct', rect: Object.freeze({ x: 841, y: 137, w: 295, h: 97 }), actRect: Object.freeze({ x: 841, y: 142, w: 295, h: 67 }), noactRect: Object.freeze({ x: 841, y: 142, w: 295, h: 97 }), sound: 'episode_menu_secret_mission_btn' }),
  Object.freeze({ page: 2, name: 'm_pnlTouch_SecretMissionBtn_Up', offset: 0x1980, act: 'm_sprSecretMissionBtn_Up_Act', noact: 'm_sprSecretMissionBtn_Up_NoAct', rect: Object.freeze({ x: 150, y: 137, w: 295, h: 97 }), actRect: Object.freeze({ x: 151, y: 142, w: 295, h: 67 }), noactRect: Object.freeze({ x: 151, y: 142, w: 295, h: 97 }), sound: 'episode_menu_secret_mission_btn' }),
]);

/** The UI sound a tap on page `page`'s tab plays (both the current-tab and
 *  the other-tab leg reach it, @0x1db3ac-@0x1db3ec), or null. */
export function rop6EpTabSound(page) {
  const t = ROP6_EP_TABS.find((x) => x.page === page);
  return t ? t.sound : null;
}

/** The RUNTIME m_pnlMissionListArea rect (V-EP MF2): the authored
 *  (130,244,980,508) re-anchored by the form resize that cflUiForm::Construct
 *  runs before OnConstruct (cites in the block comment above) =
 *  rop6AdjustFormTree on form 28 (pinned in the EP test). The device's
 *  container reads its h as the viewport (Init @0x1d86f4 via @0x1d86dc), and
 *  m_pnlMissionListArea__OnKeypress receives the touches inside it. */
export const ROP6_EP_LIST_AREA = Object.freeze({ x: 130, y: 244, w: 979, h: 507 });

/** cflInput's gesture defaults (ctor @0x27c718; no other writer found: the
 *  93 cflInput::GetInstance call sites carry no store to these offsets and
 *  the 28 cflInput methods have no setter for them). Times are milliseconds
 *  (cNixSystem::GetMsec64 @0x297b48 = sec*1000 + usec/1000, the vptr+8 slot
 *  the touch session calls). flags = 0 -> bit 1 clear -> the release runs the
 *  flick test (lsls/bpl @0x27cbb8-@0x27cbc0). */
export const ROP6_EP_GESTURE = Object.freeze({
  flags: 0, // [+0x34] @0x27c77a
  tapMaxMs: 800, // [+0x38] @0x27c754
  tapMaxDist: 16, // [+0x3c] @0x27c75a
  flickMaxMs: 500, // [+0x44] @0x27c764
  flickMinDist: 16, // [+0x48] @0x27c75c
  flickNorm: 80, // [+0x4c] @0x27c77e
});

/** The transition (fade) timing, in guest ticks (ProcessTick runs per frame
 *  at the guest rate). */
export const ROP6_EP_FADE = Object.freeze({ outTicks: 10, inTicks: 10 });

/** Arrow hit (release inside): 'left' | 'right' | null. */
export function rop6EpArrowHit(x, y) {
  for (const k of ['left', 'right']) {
    const r = ROP6_EP_ARROWS[k].rect;
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return k;
  }
  return null;
}

/** Tab hit: the page whose Up twin contains (x,y) and is SHOWN (CCE shows
 *  a page's twin only when its vector is non-empty, @0x1dc5dc-@0x1dc5e4;
 *  empty pages hide art + twin @0x1dc7c8-@0x1dc7e6), else null. A hidden
 *  twin is refused — the refusal is DEVICE-EXACT (P6-B006): cflUiElement::
 *  BeenHit @0x247d64 returns 0 on the hidden flag 0x8000 (@0x247d7c-@0x247d82)
 *  and Touchable @0x1495f4 requires (flags&0x1c000)==0x4000, so a Show(0)'d
 *  twin is not hittable. The string rop6-ep-tab-hidden-twin stays.
 *  `counts` = [page0, page1, page2] item counts. */
export function rop6EpTabHit(x, y, counts) {
  for (const t of ROP6_EP_TABS) {
    const r = t.rect;
    if (!(x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
    const n = Array.isArray(counts) ? counts[t.page] | 0 : 0;
    return n > 0 ? { page: t.page, name: t.name } : { page: null, name: t.name, refusal: 'rop6-ep-tab-hidden-twin' };
  }
  return null;
}

/** __EpisodeTransration's target rule (@0x1d9d9c-@0x1d9dc6 / @0x1d9f3e-
 *  @0x1d9f4c): null when it exits (count <= 1, or target == current). */
export function rop6EpArrowTarget(count, current, dir) {
  const n = Math.trunc(count) || 0;
  if (n <= 1) return null;
  let t = Math.trunc(current) + (dir < 0 ? -1 : 1);
  if (t === current) return null;
  if (t < 0) t = n - 1;
  else if (t >= n) t = 0;
  return t;
}

/** The release leg of cflTouchSession::ProcIncomingTouchImpl @0x27ca30 (the
 *  r1 == 2 case @0x27cb82): with flags bit 1 clear it tests the gesture from
 *  the DOWN point/time to the release point/time: elapsed < flickMaxMs
 *  (cmp/bge @0x27ccaa-@0x27ccb6) and dx^2+dy^2 >= flickMinDist^2
 *  (@0x27ccd6-@0x27cce4) make a flick (type 9, generated BEFORE the release
 *  type 10: @0x27cd98 then @0x27cc5a); else type 8 (ignored by the list).
 *  Speeds: elapsed <= 0 -> 100/100 (@0x27ccea-@0x27ccfc); else per axis
 *  min(100, trunc(trunc(d*10/elapsed)*100/flickNorm)) (@0x27cd02-@0x27cd4a)
 *  -> bytes +0x18 (x) / +0x19 (y). Points are integer design units, times ms.
 *  Returns the flick event or null. */
export function rop6TouchFlickEvent(down, up, gesture = ROP6_EP_GESTURE) {
  if (!down || !up) return null;
  if ((gesture.flags & 2) !== 0) return null;
  const elapsed = Math.trunc(up.t - down.t);
  if (elapsed >= gesture.flickMaxMs) return null;
  const dx = Math.abs(Math.trunc(up.x) - Math.trunc(down.x));
  const dy = Math.abs(Math.trunc(up.y) - Math.trunc(down.y));
  if (dx * dx + dy * dy < gesture.flickMinDist * gesture.flickMinDist) return null;
  const speed = (d) => Math.min(100, Math.trunc((Math.trunc((d * 10) / elapsed) * 100) / gesture.flickNorm));
  return {
    type: 9,
    down: { x: Math.trunc(down.x), y: Math.trunc(down.y) },
    cur: { x: Math.trunc(up.x), y: Math.trunc(up.y) },
    elapsed,
    speedX: elapsed <= 0 ? 100 : speed(dx),
    speedY: elapsed <= 0 ? 100 : speed(dy),
  };
}

/**
 * UIHelper_ScrollContainer, THEATER build, verbatim (vtable @0x9e31c8):
 * ctor @0x1f28e4 ([+0x44] align on = 1, [+0x33] flick divisor 10, speeds
 * [+0x4c]/[+0x50] = 1.0f, deadzone [+0x38] = 0), Init @0x1f0f20, SetItemCount
 * @0x1f1578 (-> __SetMaxValue @0x1f1128), SetFirstItem @0x1f10f0,
 * SetCurrentValue @0x1f13fc (clamp 0..max), InputProc @0x1f1778 (type 6 down
 * @0x1f1488, 7 move @0x1f162c, 8 ignored, 9 flick @0x1f15d0, 10 up @0x1f1554 —
 * jump table @0x1f17a8 to vptr+0x34/+0x3c/+0x40/+0x38), Update @0x1f14b8
 * (latched -> nothing; flicking -> __FlickMoveProc @0x1f0f68; else align on
 * -> __ItemAlignProc @0x1f0fec), __SetFlickTargetValue @0x1f1094,
 * __GetAlignBaseValue @0x1f1068, IsScrolling @0x1f158c, GetDrawItemIndex
 * @0x1f1174. The drag is 1:1 (scroll -= cur - last on the Init axis,
 * @0x1f1698-@0x1f16a8 then SetCurrentValue @0x1f1688), the deadzone is 0 for
 * the mission list (SetDragBound @0x1d20f0 = `str r1,[r0,#0x38]` has NO
 * direct caller — a raw Thumb branch scan of the whole blob; the xref tool's
 * "CashShopMenu::__Init @0x1d1326" is a 16-bit `b` (e3e6 -> 0x1d10f0) it did
 * not sign-extend; EpisodeMenu stores to none of the container's config
 * words), a release without a flick snaps to the nearest
 * row (align), a flick moves trunc(speed/10) rows past the release value and
 * snaps; both animate per tick by (|d|>>2)+4 (f32 0.5 + n*1.0, truncated),
 * never overshooting. NO row-change sound: SetCurrentValue's sound leg
 * (@0x1f1428) needs a non-empty SE name ([+0x28] COW length, cbnz
 * @0x1f1412-@0x1f1418), the ctor builds it from "" (0x85be1c, blx @0x1f2912)
 * and its only writer SetItemScrollSE @0x1d25f8 has no direct caller and is
 * never reached on EpisodeMenu's container (V-EP MF1: F8 retracted).
 * The default viewport is the episode list's anchored 507 (ROP6_EP_LIST_AREA).
 */
export function createRoP6ScrollContainer({ axis = 0, viewport = ROP6_EP_LIST_AREA.h, itemH = ROP6_MISSION_LIST.rowH, gap = 0 } = {}) {
  const s = {
    axis, viewport, itemH, gap,
    count: 0, value: 0, max: 0, rowIdx: 0,
    latched: false, dragging: false, flicking: false,
    flickDiv: 10, flickTarget: 0, deadzone: 0, lastX: 0, lastY: 0,
    alignOn: true, alignTarget: 0, flickSpeed: 1, alignSpeed: 1,
  };
  const pitch = () => s.itemH + s.gap;
  function setCurrentValue(v) {
    const n = Math.trunc(v);
    s.value = n < 0 ? 0 : (n < s.max ? n : s.max);
    return s.value;
  }
  function getAlignBaseValue(v) {
    if (v + (s.itemH >> 2) >= s.max) return s.max;
    const q = Math.trunc((v + (s.itemH >> 1) + (s.gap >> 1)) / pitch());
    return Math.max(0, q) * pitch();
  }
  function setItemAlignBaseValue() {
    s.alignTarget = getAlignBaseValue(s.value);
  }
  function setMaxValue() {
    let span = s.itemH * s.count;
    if (s.count > 1 && s.gap > 0) span += (s.count - 1) * s.gap;
    s.max = span > s.viewport ? span - s.viewport : 0;
    setCurrentValue(s.value);
    setItemAlignBaseValue();
  }
  function step(target, speed) {
    const d = Math.abs(target - s.value);
    let st = Math.trunc(Math.fround(0.5 + Math.fround(((d >> 2) + 4) * speed)));
    if (st < 1) st = 1;
    const next = s.value > target ? Math.max(s.value - st, target) : Math.min(s.value + st, target);
    setCurrentValue(next);
  }
  return {
    state: s,
    setItemCount(n) {
      const c = Math.max(0, Math.trunc(n) || 0);
      if (c !== s.count) { s.count = c; setMaxValue(); }
      return s.count;
    },
    setFirstItem(i) {
      setCurrentValue(Math.trunc(i) * pitch());
      s.flickTarget = s.value;
      s.flicking = false;
      s.rowIdx = Math.trunc(s.value / pitch());
      setItemAlignBaseValue();
      return s.value;
    },
    setCurrentValue,
    getAlignBaseValue,
    isScrolling() {
      if (s.dragging || s.flicking) return true;
      return s.alignOn ? s.value !== s.alignTarget : false;
    },
    touchDown(pt) {
      s.latched = true;
      s.flicking = false;
      s.lastX = Math.trunc(pt.x);
      s.lastY = Math.trunc(pt.y);
    },
    touchMove(pt) {
      if (!s.latched) return s.value;
      const x = Math.trunc(pt.x);
      const y = Math.trunc(pt.y);
      let d = s.axis === 1 ? x - s.lastX : (s.axis === 0 ? y - s.lastY : 0);
      if (!s.dragging) {
        if (Math.abs(d) < s.deadzone) return s.value;
        d = d > 0 ? d - s.deadzone : d + s.deadzone;
        s.dragging = true;
      }
      setCurrentValue(s.value - d);
      s.lastX = x;
      s.lastY = y;
      return s.value;
    },
    touchFlick(ev) {
      if (!s.latched || !ev) return false;
      const dir = s.axis === 1 ? (ev.cur.x > ev.down.x ? -1 : 1) : (ev.cur.y > ev.down.y ? -1 : 1);
      const v = s.axis === 1 ? ev.speedX : ev.speedY;
      const n = Math.trunc(v / s.flickDiv);
      if (dir === 0 || n <= 0) { s.flicking = false; return false; }
      const target = dir > 0 ? s.value + n * pitch() : s.value - n * pitch();
      s.flickTarget = getAlignBaseValue(target);
      s.flicking = s.flickTarget !== s.value;
      return s.flicking;
    },
    touchUp() {
      s.latched = false;
      s.dragging = false;
      if (s.alignOn && !s.flicking) setItemAlignBaseValue();
    },
    update() {
      if (s.latched) return s.value;
      if (s.flicking) {
        if (s.value === s.flickTarget) {
          s.flicking = false;
          if (s.alignOn) setItemAlignBaseValue();
        } else {
          step(s.flickTarget, s.flickSpeed);
        }
      } else if (s.alignOn && s.value !== s.alignTarget) {
        step(s.alignTarget, s.alignSpeed);
      }
      return s.value;
    },
    drawItemIndex() {
      return rop6MissionScroll(s.count, s.value, s.viewport); // GetDrawItemIndex reads the container's own [+8]
    },
    snapshot() {
      return {
        value: s.value, max: s.max, count: s.count, latched: s.latched, dragging: s.dragging,
        flicking: s.flicking, flickTarget: s.flickTarget, alignTarget: s.alignTarget,
        scrolling: this.isScrolling(),
      };
    },
  };
}

/** The Detail bind gate: a page-0 item binds the Detail pair only when its
 *  sub-goal vector is non-empty (cmp/beq @0x1dc450-@0x1dc452). That vector
 *  holds the struct's small goals whose s16@+6 names the item's goal (CCE
 *  @0x1dcafc-@0x1dcb20, `ldrsh r2,[r4,#6]` vs the goal index); the small goals
 *  are the SET_16 records with s16@+4 != 0, filed under struct s32@+0xc
 *  (__Init @0x1dd80e-@0x1dd844, struct+0x40). Returns Map(structPos ->
 *  Set(parent goal index)). Positional like every struct key. */
export function rop6EpSubGoalParents(goalRecords, goalCount) {
  const out = new Map();
  if (!(goalRecords instanceof Uint8Array) || !Number.isInteger(goalCount)) return out;
  const n = Math.min(goalCount, Math.floor(goalRecords.length / ROP6_EPISODE_GOAL_RECORD_SIZE));
  const dv = new DataView(goalRecords.buffer, goalRecords.byteOffset, goalRecords.byteLength);
  for (let i = 0; i < n; i += 1) {
    const o = i * ROP6_EPISODE_GOAL_RECORD_SIZE;
    if (dv.getInt16(o + ROP6_EPISODE_GOAL_TYPE_AT, true) === 0) continue;
    const g = dv.getInt32(o + ROP6_EPISODE_GOAL_EPI_AT, true);
    if (!out.has(g)) out.set(g, new Set());
    out.get(g).add(dv.getInt16(o + 6, true));
  }
  return out;
}

/**
 * m_pnlMissionListArea__OnKeypress @0x1da2d8 + __HitTest_MissionItem
 * @0x1da15c as a pure machine over the shown rows (each row: { slot, startTwin,
 * detailTwin }, null twins = unbound). Gate (@0x1da2de-@0x1da30c): mode 1, no
 * transition ([0x26d] == 0, [0x29c] == 100), [0x282] == [0x283] == 0 — the
 * caller passes `live`. While the container IsScrolling, touches go to it
 * (a down never presses an item; a release clears the press [0x494] = -1,
 * @0x1da320-@0x1da33a). Otherwise a DOWN on a shown row's pair-0 twin
 * (tested first) or pair-1 twin presses it ([0x494]/[0x498],
 * @0x1da1f2-@0x1da2aa) and the container never sees that touch; a down
 * elsewhere latches the container. Pair 0 ([item+0x20]/[item+0x28]) holds the
 * Start clones (@0x1dc41e/@0x1dc446) or, on a paid item (byte 3), the Unlock
 * clones (@0x1dbdfa/@0x1dbe28); pair 1 ([item+0x24]/[item+0x2c]) holds the
 * Detail clones, bound only when the item has sub-goals (cmp/beq
 * @0x1dc450-@0x1dc452; see rop6EpSubGoalParents). A RELEASE inside the
 * pressed twin fires it ([0x283] = 1, ChangeState 5 @0x1da2c2-@0x1da2cc);
 * anywhere else it does not. Returns per event what the device did.
 */
export function createRoP6EpisodeListInput(container) {
  let pressed = null;
  const inR = (r, x, y) => !!r && x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
  const pair0 = (r) => (r.startTwin ? { rect: r.startTwin, twin: 'start' } : (r.unlockTwin ? { rect: r.unlockTwin, twin: 'unlock' } : null));
  const twinOf = (r, name) => (name === 'start' ? r.startTwin : (name === 'unlock' ? r.unlockTwin : r.detailTwin));
  return {
    pressed: () => (pressed ? { ...pressed } : null),
    down(pt, rows, live = true) {
      if (!live) return { kind: 'gated' };
      if (container.isScrolling()) {
        if (pressed) return { kind: 'held' };
        container.touchDown(pt);
        return { kind: 'container', reason: 'scrolling' };
      }
      for (const r of rows || []) {
        const p0 = pair0(r);
        if (p0 && inR(p0.rect, pt.x, pt.y)) { pressed = { slot: r.slot, twin: p0.twin }; return { kind: 'press', ...pressed }; }
        if (inR(r.detailTwin, pt.x, pt.y)) { pressed = { slot: r.slot, twin: 'detail' }; return { kind: 'press', ...pressed }; }
      }
      container.touchDown(pt);
      return { kind: 'container' };
    },
    move(pt, live = true) {
      if (!live) return { kind: 'gated' };
      if (pressed) return { kind: 'held' };
      return { kind: 'container', value: container.touchMove(pt) };
    },
    flick(ev, live = true) {
      if (!live || pressed || !ev) return { kind: pressed ? 'held' : 'none' };
      return { kind: 'container', flicking: container.touchFlick(ev) };
    },
    up(pt, rows, live = true) {
      if (!live) { pressed = null; return { kind: 'gated', fire: null }; }
      let fire = null;
      if (pressed && !container.isScrolling()) {
        const r = (rows || []).find((x) => x.slot === pressed.slot) ?? null;
        const twin = r ? twinOf(r, pressed.twin) : null;
        if (inR(twin, pt.x, pt.y)) fire = { ...pressed };
      }
      pressed = null;
      container.touchUp();
      return { kind: fire ? 'fire' : 'release', fire };
    },
    cancel() {
      pressed = null;
      container.touchUp();
    },
  };
}

/** The episode switch as the device runs it: `start(count, current, dir)`
 *  = __EpisodeTransration (null when it exits); `tick()` = one ProcessTick of
 *  DeltaFrame(+0x290): returns { switchTo } on the tick the fade reaches 0
 *  (the CCE call @0x1dd252) and { done } when it passes 99 (@0x1dcf8e). A new
 *  arrow tap during a fade restarts the fade-out from the CURRENT episode
 *  (the OnAction legs read [0x3c0], which moves only at the switch). */
export function createRoP6EpisodeTransition() {
  const st = { active: false, target: -1, dir: 0, v: 100, to: 100, step: 0, ticks: 0 };
  const init = (from, to, n) => { st.v = from; st.to = to; st.step = n > 1 ? (to - from) / n : (to - from); };
  return {
    state: st,
    active: () => st.active,
    alpha: () => Math.trunc(st.v + 0.5),
    /** A fresh EpisodeMenu (Create -> __Init): no fade, value 100
     *  (__Init's DeltaFrame(+0x290).Init(100, 100, 0) @0x1dd938-@0x1dd942). */
    cancel() {
      st.active = false;
      st.target = -1;
      st.ticks = 0;
      init(100, 100, 0);
      st.step = 0;
    },
    start(count, current, dir) {
      const t = rop6EpArrowTarget(count, current, dir);
      if (t === null) { st.active = false; return null; }
      st.active = true;
      st.target = t;
      st.dir = dir < 0 ? -1 : 1;
      st.ticks = 0;
      init(100, 0, ROP6_EP_FADE.outTicks);
      return t;
    },
    tick() {
      if (st.step !== 0) {
        st.v = Math.fround(st.v + st.step);
        if ((st.step > 0 && st.v > st.to) || (st.step < 0 && st.v < st.to)) st.v = st.to;
      }
      if (!st.active) return null;
      st.ticks += 1;
      const a = Math.trunc(st.v + 0.5);
      if (a > 99) { st.active = false; st.step = 0; return { done: true, ticks: st.ticks }; }
      if (a <= 0) { init(0, 100, ROP6_EP_FADE.inTicks); return { switchTo: st.target, ticks: st.ticks }; }
      return null;
    },
  };
}

/* [p6-B006] THE EPISODE MODES (P6-C25). THEATER build
 * (libmyst2.theater.5579f076.arm32; every address THUMB). Form 28 handles
 * overview and list input on separate layers in the live host.
 *
 * `EpisodeMenu::__ChangeMode(m, appear) @0x1d9a5c`: mode word [this+0x264]
 * (ORIGINAL: [0x254]). old==m returns (@0x1d9a6c). Pre-switch on the old mode
 * (@0x1d9a8e): old 0 hides the Down SG/NewMark/twin for the three pages
 * (@0x1d9a98-@0x1d9ac8), [0xf8] (@0x1d9aca) and the hub Close twin [0x164]
 * (@0x1d9ad6); old 3 Show(0)s the list base then the old-2 step; old 2 clears
 * [0x488]/[0x48c]/[0x490] (@0x1d9b22-@0x1d9b2c); old 1/-1 nothing. Then
 * r8 = appear^1 (@0x1d9ae2) and a tbb on m (@0x1d9aea); m>3 stores only. Legs:
 *   m=0 @0x1d9c02: each non-empty page's Down SG Show(1)+ChangeState(r8),
 *     NewMarks, hub Close twin Show(1) (@0x1d9c52), list base Show(0)
 *     (@0x1d9c5e), [0xf8] per struct byte 0xf, store (@0x1d9c92).
 *   m=1 @0x1d9af8: list base SetLocation(0,0) (@0x1d9b00-@0x1d9b04),
 *     [0x458]=0 (@0x1d9b08), store.
 *   m=2 @0x1d9b4e: list base Show(1), SetLocation(0,[0x454]), [0x458]=[0x454],
 *     [0x488]=this+0x45c (12 deltas), [0x48c]=12 (@0x1d9b86), [0x490]=0.
 *   m=3 @0x1d9b32: store, [0x488]=this+0x474 (9 deltas), [0x48c]=9 (@0x1d9b40),
 *     [0x490]=0.
 * `ProcessTick` slide leg @0x1dd094 (mode 2/3), counter loop @0x1dd14a,
 * delta+SetLocation @0x1dd2e2, counter++ @0x1dd302, land
 * `__ChangeMode(mode==2?1:0, 0)` @0x1dd158, begin-pending @0x1dd16a.
 *
 * Handler gates: Down @0x1db40c (mode 0, tag<=2) -> __ChangeMissionListType +
 * __ChangeMode(2,0) + __TabNewMarkOff; Up @0x1db368 (mode 1, area 3) -> current
 * tab __ChangeMode(3,0), other tab __ChangeMissionListType, both page sound;
 * Close band m_pnlTouch_MissionList_Close__OnKeypress @0x1d9d50 (mode 1, type
 * 3) -> __ChangeMode(3,0) + "episode_menu_list_close_area" (@0x85acd0);
 * OnProc_BackButton @0x1db298 (fade idle) -> mode 0 hub / mode 1
 * __ChangeMode(3,0); NewStart @0x1d8f7c / Continue @0x1db14c / CloseBtn
 * @0x1db0e0 gate mode 0; NetCB_BeginEpisode @0x1db19c (mode!=0) sets [0x281]=1
 * and __ChangeMode(3,0); CCE @0x1dbaf0 (mode not in {-1,0}, all pages empty)
 * -> __ChangeMode(0,0); __Init @0x1dd63c -> CCE then __ChangeMode(0,true).
 *
 * Visibility IS the touch gate: every overview twin head is 0xc001 (touchable
 * 0x4000 + hidden 0x8000; cflUiElement::Construct @0x242a0e stores it as
 * [+0x14]; Show(0) sets 0x8000 @0x243d36), BeenHit @0x247d64 returns 0 on
 * 0x8000 (@0x247d7c), and Touchable @0x1495f4 requires (flags&0x1c000)==0x4000.
 * cflUiSpriteGroup::ChangeState @0x246c68 shows/hides the linked twin for states
 * 1/3 (SG::ProcessTick @0x246e14 promotes 0->1 when the appear anim ends).
 * APPEAR GATE (`rop6-ep-down-appear-anim`): __ChangeMode(0, true) calls
 * ChangeState(r8 = appear^1 = 0) on a non-empty page's Down SG (@0x1d9c34), so
 * state 0 hides its linked Down twin until SG::ProcessTick @0x246e7a promotes
 * 0->1 (-> ChangeState(1)) when the appear animation ends; __ChangeMode(0,
 * false) selects state 1 and the twin is hittable at once. So a non-empty page's
 * Down twin is hittable iff mode 0 AND its appear has ended (BeenHit @0x247d7c).
 * downAppearEnd() is the host's animation-end event; no duration is guessed.
 */
export const ROP6_EP_MODE = Object.freeze({ fresh: -1, overview: 0, list: 1, slideIn: 2, slideOut: 3 });

/** The list-base slide (OnConstruct @0x1d85b8-@0x1d85f2; tables @0x85abb8 /
 *  @0x85abd0, copied to this+0x45c / this+0x474; zoom 100 -> cflMath::Round
 *  identity). inDeltas (12) sum -527 = the start y0; outDeltas (9) sum 572. */
export const ROP6_EP_SLIDE = Object.freeze({
  y0: 527,
  inDeltas: Object.freeze([-100, -100, -80, -60, -40, -30, -25, -25, -25, -25, -12, -5]),
  outDeltas: Object.freeze([7, 15, 25, 50, 75, 100, 100, 100, 100]),
});

/** m_pnlTouch_MissionList_Close (child of the list base; rect relative to it). */
export const ROP6_EP_LIST_CLOSE = Object.freeze({ name: 'm_pnlTouch_MissionList_Close', offset: 0x1940, member: 0x230, rect: Object.freeze({ x: 0, y: 0, w: 1280, h: 135 }), sound: 'episode_menu_list_close_area' });

/** The EpisodeMenu mode machine (§1.2-§1.4): verb-for-verb the THEATER legs.
 *  `changeMode(m, appear?)` returns `{from,to}` or null (no-op); each handler
 *  verb returns its effect or a named refusal, never throws. */
export function createRoP6EpisodeModeMachine({ slide = ROP6_EP_SLIDE } = {}) {
  const st = { mode: -1, listShown: false, listY: slide.y0, deltas: null, frames: 0, counter: 0, beginPending: false, downAppear: false };
  const countOf = (counts, p) => (Array.isArray(counts) ? counts[p] | 0 : 0);
  function changeMode(m, appear = false) {
    const old = st.mode;
    if (old === m) return null;
    if (old === 3) st.listShown = false;
    if (old === 2 || old === 3) { st.deltas = null; st.frames = 0; st.counter = 0; }
    if (m === 0) { st.listShown = false; st.downAppear = !!appear; }
    else if (m === 1) st.listY = 0;
    else if (m === 2) { st.listShown = true; st.listY = slide.y0; st.deltas = slide.inDeltas; st.frames = slide.inDeltas.length; st.counter = 0; }
    else if (m === 3) { st.deltas = slide.outDeltas; st.frames = slide.outDeltas.length; st.counter = 0; }
    st.mode = m;
    return { from: old, to: m };
  }
  return {
    state: st,
    changeMode,
    reset() { st.mode = -1; st.listShown = false; st.listY = slide.y0; st.deltas = null; st.frames = 0; st.counter = 0; st.beginPending = false; st.downAppear = false; },
    init() { return changeMode(0, true); },
    tick() {
      if (st.mode !== 2 && st.mode !== 3) return null;
      if (st.counter < st.frames) { st.listY += st.deltas[st.counter]; st.counter += 1; return { slide: st.listY, counter: st.counter, frames: st.frames }; }
      const to = st.mode === 2 ? 1 : 0;
      changeMode(to, false);
      if (to === 0 && st.beginPending) { st.beginPending = false; return { entered: 0, begin: true }; }
      return { entered: to };
    },
    down(page, counts, curPage) {
      if (st.mode !== ROP6_EP_MODE.overview) return { refusal: 'rop6-ep-down-mode', mode: st.mode };
      const p = Math.trunc(page);
      if (!(p >= 0 && p <= 2)) return { refusal: 'rop6-ep-down-tag', page };
      if (countOf(counts, p) <= 0) return { refusal: 'rop6-ep-down-hidden', page: p, cite: '__ChangeMode @0x1d9c1e-@0x1d9c22; CCE @0x1dc7b4; BeenHit @0x247d7c' };
      const keepScroll = p === curPage;
      changeMode(ROP6_EP_MODE.slideIn, false);
      return { page: p, keepScroll };
    },
    up(page, curPage, counts) {
      if (st.mode !== ROP6_EP_MODE.list) return { refusal: 'rop6-ep-up-mode', mode: st.mode };
      const p = Math.trunc(page);
      if (!(p >= 0 && p <= 2) || countOf(counts, p) <= 0) return { refusal: 'rop6-ep-tab-hidden-twin', page: p };
      if (p === curPage) { changeMode(ROP6_EP_MODE.slideOut, false); return { close: true, page: p, sound: rop6EpTabSound(p) }; }
      return { switchTo: p, sound: rop6EpTabSound(p) };
    },
    closeList() {
      if (st.mode !== ROP6_EP_MODE.list) return { refusal: 'rop6-ep-list-close-mode', mode: st.mode };
      changeMode(ROP6_EP_MODE.slideOut, false);
      return { close: true, sound: ROP6_EP_LIST_CLOSE.sound };
    },
    back() {
      if (st.mode === ROP6_EP_MODE.overview) return { hub: true };
      if (st.mode === ROP6_EP_MODE.list) { changeMode(ROP6_EP_MODE.slideOut, false); return { close: true }; }
      return null;
    },
    /** The linked Down SG appear animation ended (cflUiSpriteGroup::ProcessTick
     *  @0x246e7a promotes state 0->1 -> ChangeState(1) shows the twin). The host
     *  fires this when its sprite animation reports end — no duration is guessed.
     *  Returns true when a pending appear (set by __ChangeMode(0, true)) cleared. */
    downAppearEnd() {
      if (!st.downAppear) return false;
      st.downAppear = false;
      return true;
    },
    beginEpisode() {
      if (st.mode === ROP6_EP_MODE.overview) return { now: true };
      st.beginPending = true;
      changeMode(ROP6_EP_MODE.slideOut, false);
      return { deferred: true };
    },
    afterEpisodeSwitch(counts) {
      if (st.mode === ROP6_EP_MODE.fresh || st.mode === ROP6_EP_MODE.overview) return null;
      return countOf(counts, 0) + countOf(counts, 1) + countOf(counts, 2) > 0 ? null : changeMode(ROP6_EP_MODE.overview, false);
    },
    visibility(counts) {
      const m = st.mode;
      return {
        mode: m, listShown: st.listShown, listY: st.listY, listLive: m === 1, overviewLive: m === 0, arrowsLive: m === 0 || m === 1,
        sliding: m === 2 || m === 3, hubClose: m === 0,
        // A Down twin is hittable iff mode 0 AND the page is non-empty AND the
        // linked SG's appear animation has ended (BeenHit @0x247d7c).
        down: [0, 1, 2].map((p) => m === 0 && !st.downAppear && countOf(counts, p) > 0),
      };
    },
    snapshot() { return { ...st, deltas: undefined }; },
  };
}

/** The overview layer's touch twins (children of the fullscreen panel @0xea8), in FORM ORDER
 *  (ascending offset). Rects = rop6AdjustFormTree (align 0x44 / 0x48 / 0x00); members = theater
 *  cBaseFormEpisodeMenu::OnConstruct binds (@0x1681dc/@0x16820e/@0x16823c/@0x16826e/@0x1683ba/
 *  @0x1683ea); art = the linked sprite group. Head flags 0xc001 (touchable + hidden, Show(0/1)).
 *  ChildHitTest tests children LAST->FIRST, so rop6EpOverviewHit iterates this array BACKWARDS
 *  (cflUiContainer::ChildHitTest @0x247968, `subs r4,r3,#1` @0x247976). */
export const ROP6_EP_OVERVIEW_TWINS = Object.freeze([
  Object.freeze({ key: 'close', kind: 'hub-close', name: 'm_pnlTouch_CloseBtn', offset: 0xef0, member: 0x164, rect: Object.freeze({ x: 0, y: 0, w: 139, h: 139 }), art: 'm_sgCloseBtn', artOffset: 0xbc, artMember: 0xa8, artRect: Object.freeze({ x: 0, y: 0, w: 219, h: 139 }) }),
  Object.freeze({ key: 'downMain', kind: 'down', page: 0, name: 'm_pnlTouch_MainMissionBtn_Down', offset: 0xf10, member: 0x168, rect: Object.freeze({ x: 500, y: 694, w: 289, h: 74 }), art: 'm_sgMainMissionBtn_Down', artOffset: 0x314, artMember: 0xcc, artRect: Object.freeze({ x: 500, y: 672, w: 289, h: 104 }) }),
  Object.freeze({ key: 'downSecret', kind: 'down', page: 2, name: 'm_pnlTouch_SecretMissionBtn_Down', offset: 0xf30, member: 0x16c, rect: Object.freeze({ x: 151, y: 701, w: 295, h: 67 }), art: 'm_sgSecretMissionBtn_Down', artOffset: 0x368, artMember: 0xd0, artRect: Object.freeze({ x: 151, y: 687, w: 295, h: 97 }) }),
  Object.freeze({ key: 'downShortStory', kind: 'down', page: 1, name: 'm_pnlTouch_ShortStoryBtn_Down', offset: 0xf50, member: 0x170, rect: Object.freeze({ x: 841, y: 701, w: 295, h: 67 }), art: 'm_sgShortStoryBtn_Down', artOffset: 0x65c, artMember: 0xf4, artRect: Object.freeze({ x: 841, y: 687, w: 295, h: 97 }) }),
  Object.freeze({ key: 'new', kind: 'entry', entry: 'new', name: 'm_pnlTouch_NewStartBtn', offset: 0x1030, member: 0x18c, rect: Object.freeze({ x: 497, y: 300, w: 289, h: 123 }), art: 'm_sgNewStartBtn', artOffset: 0x950, artMember: 0x110, artRect: Object.freeze({ x: 497, y: 301, w: 289, h: 123 }) }),
  Object.freeze({ key: 'continue', kind: 'entry', entry: 'continue', name: 'm_pnlTouch_ContinueBtn', offset: 0x1050, member: 0x190, rect: Object.freeze({ x: 493, y: 418, w: 299, h: 95 }), art: 'm_sgContinueBtn', artOffset: 0x9a4, artMember: 0x114, artRect: Object.freeze({ x: 493, y: 407, w: 299, h: 123 }) }),
]);

const inR = (r, x, y) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;

/** The overview-layer hit (P6-C25 / MEH-F9): the ANCHORED form-28 twins at their
 *  rop6AdjustFormTree rects (NEW 497,300,289,123; CONT 493,418,299,95), LAST->FIRST
 *  (ChildHitTest @0x247976). A hidden twin is not hit, so the loop falls through to
 *  what lies under it — visibility IS the touch gate (BeenHit @0x247d7c, Touchable
 *  @0x1495f4). `vis` = createRoP6EpisodeModeMachine().visibility(counts);
 *  `entries` overrides the two entry twins (default both shown). Returns the twin
 *  descriptor + `live` (= vis.overviewLive: the handler OnAction gates on mode 0),
 *  or null. */
export function rop6EpOverviewHit(x, y, vis, entries = { new: true, continue: true }) {
  const px = Math.trunc(x);
  const py = Math.trunc(y);
  for (let i = ROP6_EP_OVERVIEW_TWINS.length - 1; i >= 0; i -= 1) {
    const t = ROP6_EP_OVERVIEW_TWINS[i];
    if (!inR(t.rect, px, py)) continue;
    const shown = t.kind === 'hub-close' ? vis.hubClose : (t.kind === 'down' ? vis.down[t.page] : entries[t.entry] !== false);
    if (!shown) continue;
    return { target: t.kind, key: t.key, name: t.name, offset: t.offset, page: t.page ?? null, entry: t.entry ?? null, live: vis.overviewLive };
  }
  return null;
}

/** The list-layer hit (modes 1/2/3): the list base's children at y + vis.listY.
 *  Host test order (native ChildHitTest LAST->FIRST): the shown Up tabs (descending
 *  offset), then the Close band, then the list area; panels fall through. A tab is
 *  hit only when its page has items (CCE shows a non-empty page's twin, @0x1dc5dc).
 *  `live` = vis.listLive: the handlers act only in mode 1; in 2/3 the touch is
 *  swallowed. Returns the descriptor or null. */
export function rop6EpListLayerHit(x, y, vis, counts) {
  if (!vis || !vis.listShown) return null;
  const px = Math.trunc(x);
  const py = Math.trunc(y) - vis.listY;
  const tabs = [...ROP6_EP_TABS].sort((a, b) => b.offset - a.offset);
  for (const t of tabs) {
    if ((Array.isArray(counts) ? counts[t.page] | 0 : 0) <= 0) continue;
    if (inR(t.rect, px, py)) return { target: 'tab', page: t.page, name: t.name, live: vis.listLive };
  }
  if (inR(ROP6_EP_LIST_CLOSE.rect, px, py)) return { target: 'list-close', name: ROP6_EP_LIST_CLOSE.name, live: vis.listLive };
  if (inR(ROP6_EP_LIST_AREA, px, py)) return { target: 'list-area', live: vis.listLive };
  return null;
}

/* P6-AX MAINMENU CONTINUE (job rop6-ax §2), all from pack-6 bytes:
 *   `MainMenu::m_sgContinueBtn__OnAction @0x190f4c` (gate [this+0x2e8] == 0
 *   @0x190f52-@0x190f56; episode = [this+0x2dc] @0x190f64) checks
 *   `VoiceDownloadForm::IsExistDownloadbleData(epi) @0x16e570` (epi @0x190f86,
 *   bl @0x190f8a) and, on the NO-popup legs (no-episode-info @0x190f72,
 *   type != 1, voice-check == 0 @0x190f90), arms [this+0x188] = 8 via
 *   `__Disappear` @0x190f7c-@0x190f80 (the popup leg @0x190f92-@0x190fc4,
 *   `ShowPopup_OnlyText @0x18f980`, does not arm 8 here); then
 *   `MainMenu::OnSpriteEnd_CheckClose @0x190fd8`'s jump table (`[this+0x188]-1`,
 *   8 cases @0x191002-@0x19100a) case 7 (@0x19102c) fires
 *   `IngameMain::StartGame(b1=0, b2=0, epi=s16[GS+6], goal=-1)` @0x191062-
 *   @0x19107c: b1 == 0 skips the goal arm (`cmp r7,#0; bne` @0x1777c4),
 *   `GameUtilSave::Load` runs @0x177808, the save's scene resumes. Fresh
 *   [GS+6] = -1 (`InitSaveCompareDGameData @0x1507a0`); the K leg restores
 *   the save's episode (`LoadKData @0x151939` bl @0x15079c @0x151978). So
 *   "continue resumes" = the SAVE's episode (the port envelope `epi` field,
 *   save.js) through `startEpisode({ epiNum })` — the boot continue lane
 *   (hub map + `armMapFirstScript(-1)` @0x17643c).
 *   The shipped form-25 touch cell is m_pnlTouch_ContinueBtn @0xefc
 *   (0,151,262,88); the voice gate has no offline payload (the download
 *   lane ships no bytes — the port wires the LOAD, never the popup). */
export const ROP6_MAINMENU_FORM = 25;
export const ROP6_MAINMENU_CONTINUE_CELL = 'm_pnlTouch_ContinueBtn';

/** Mount form 25 (MainMenu, the post-title hub) for the continue tap. */
export function mountRoP6MainMenuScreen(form, opts = {}) {
  if (!form || form.formId !== ROP6_MAINMENU_FORM) {
    throw rop6UiError('not-mainmenu-form', `mainmenu screen needs form ${String(ROP6_MAINMENU_FORM)}, got ${form ? form.formId : String(form)}`);
  }
  const screen = mountRoP6Screen(form);
  let continueCell = null;
  if (opts.formBytes && opts.infoBytes) {
    for (const el of rop6UiFormElements(opts.formBytes, opts.infoBytes, form)) {
      if (el.name === ROP6_MAINMENU_CONTINUE_CELL) continueCell = el;
    }
  }
  return {
    ...screen,
    screen,
    continueCell: continueCell ?? null,
    /** Tap the Continue button: resumes the SAVE's episode (`continueEpi`,
     *  the port envelope `epi` = [GS+6] restored by LoadKData @0x151978).
     *  Without a save there is nothing to resume (fresh [GS+6] = -1). */
    tapContinue(x, y, { session, continueEpi } = {}) {
      const out = { started: false, x, y };
      if (!continueCell) {
        out.refusal = 'rop6-ui-mainmenu-continue-cells-absent';
        out.why = `mount needs {formBytes, infoBytes} to resolve the blob name ${ROP6_MAINMENU_CONTINUE_CELL} @0xefc`;
        return out;
      }
      const r = continueCell.rect;
      const inside = x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
      const tap = screen.tap(x, y);
      out.hit = tap.hit;
      out.activated = tap.activated;
      if (!tap.activated || !inside) {
        out.startRefusal = `rop6-ui-mainmenu-continue-hit-elsewhere:${String(tap.hit)}`;
        return out;
      }
      if (continueEpi === null || continueEpi === undefined) {
        out.refusal = 'rop6-ui-continue-no-save';
        out.why = 'no save envelope names an episode (fresh [GS+6] = -1 @0x1507a0) — the device shows New Game instead';
        out.cite = 'StartGame(0,0,[GS+6],-1) @0x19107c; the [GS+6] epi leg gates on the restored word @0x17782a';
        return out;
      }
      const intent = {
        epiNum: continueEpi,
        goalIdx: null,
        via: 'mainmenu-continue',
        cite: 'mode 8 @0x19102c -> StartGame(0,0,s16[GS+6],-1) @0x19107c -> GameUtilSave::Load @0x177808 (no goal arm: b1 == 0 skips @0x1777c4)',
      };
      out.started = true;
      out.start = intent;
      if (typeof session !== 'undefined') out.startResult = roP6EpisodeStartApply(session, intent);
      return out;
    },
  };
}

// ------------------------------------------------- P6-AX surface router
/** The popup origin policy (CA §8, ROUTER POLICY): form 3 mixes a
 *  center-relative main cluster with screen-absolute agree/curpoint/X cells
 *  and no repositioning code exists anywhere in CommonPop (refused
 *  `popup-layout-reconciliation`), so the host offsets per mode: modes
 *  0/1/2/4 centre the main cluster at (640,384); mode 3 stays (0,0) with
 *  its title parked offscreen as authored. The DIM always paints
 *  screen-fixed (alpha 0x50 over the fullscreen panel,
 *  `_pnlBlack__OnDraw @0x18e04c` -> FillAlphaRect @0x1a057c) — never with
 *  the cluster origin. */
export const ROP6_POPUP_ORIGIN_POLICY = Object.freeze({
  main: Object.freeze({ x: 640, y: 384 }),
  agree: Object.freeze({ x: 0, y: 0 }),
  cite: 'CA §8: union x-span 1520 > 1280 forces a per-mode host origin; dim alpha 0x50 @0x18e062, bl @0x1a057c @0x18e06e',
});
/** The popup intent table (H-CA1, re-derived): tap/back/close intents the
 *  host (app.js) and the loop (H-CA2 resume) consume. */
export const ROP6_POPUP_INTENTS = Object.freeze({
  press: 'rop6-popup {button, pressed, confirm[, via]} — ids/confirm per CA §4 (Restart/Yes/Ok 0, No 1, Cancel/X 2, Buy 3, Free 4; button null on the gt4 bhi leg @0x18e7a6)',
  agree: 'rop6-popup-agree {side, value, agreed} — PushAgreeBut @0x18ebd0 flips [0x1f2]/[0x1f3]; both-on auto-runs DoAgree @0x18eccc ([0x1f1]=1, close)',
  read: 'rop6-popup-read {side} — ShowUseAgreeWeb @0x18ed0c (web content refused -> host toast/drop)',
  close: 'rop6-popup-close {confirm, pressed} at fade 0 — the [0x220]/[0x224] pair @0x18e7ce-@0x18e7ec (bool [0x1f1] then s8 [0x1f0]) -> H-CA2 resume',
  back: 'back: {propagate:true} in mode 3 (@0x18e794 return 0); swallow-null when phase != shown (@0x18e75c-@0x18e760 return 1); else a press-equivalent intent (bool==0 -> Cancel @0x18e762-@0x18e76e; bool==1 -> tbb 03 0a 03 11 0f @0x18e784)',
});
/** Mount the shared popup ONCE (H-CA1): `form` = parsed form 3, formBytes =
 *  blob 1_2.bin, infoBytes = 0.bin. Returns the host driver `{ mount, show,
 *  step, tap, back, close, paint }`; `show` applies ROP6_POPUP_ORIGIN_POLICY
 *  by short unless `opts.origin` overrides. Paint ops come from
 *  popupPaintOps — the host paints the DIM screen-fixed (see the policy). */
export function createRoP6PopupHost({ form, formBytes, infoBytes } = {}) {
  const mount = mountRoP6Popup(form, formBytes, infoBytes);
  return {
    mount,
    formId: 3,
    dimAlpha: ROP6_POPUP_DIM_ALPHA,
    show(opts = {}) {
      const short = opts.short ?? null;
      const origin = opts.origin ?? (short === 3
        ? { ...ROP6_POPUP_ORIGIN_POLICY.agree }
        : { ...ROP6_POPUP_ORIGIN_POLICY.main });
      return showRoP6Popup({ ...opts, mount, origin });
    },
    step(pop) { return stepRoP6Popup(pop); },
    tap(pop, x, y) { return tapRoP6Popup(pop, x, y); },
    back(pop) { return backRoP6Popup(pop); },
    close(pop) { return closeRoP6Popup(pop); },
    paint(pop) { return popupPaintOps(pop); },
    intents: ROP6_POPUP_INTENTS,
  };
}
/** Mount the standalone summary (H-CB4, MainMenu `Create(0)` @0x191096):
 *  close ends at SetDead(1) (`bl @0x1565b8`, state==2 leg @0x1565aa-b0);
 *  the close intent keeps `to: 'mainmenu'` (re-creation UNPROVEN,
 *  `rop6-summary-mainmenu-recreate`). Pool + maxEpi are loop H-CB1. */
export function mountRoP6SummaryStandalone({ tables, pool, maxEpi = 0 } = {}) {
  return mountRoP6SummaryScreen({ tables, pool, maxEpi, mode: 'standalone' });
}
/** Mount the backlog overlay over the loop's ev.backlog (H-CB4): tap
 *  'replay-voice' routes to audio ChStopSound(2,0) + ChPlaySound(2,voice,0,1)
 *  (@0x13dad0 @0x15da40 / @0x13dc94; voice<0 -> no-op @0x15da2e-32); 'close'
 *  dismisses and talk resumes. `leadId` = s16[EventChar+0x32c] when the loop
 *  models it (default -1 -> OTHER rule @0x161432). */
export function mountRoP6BacklogOverlay({ tables, lines = [], leadId = -1, measure = null, advance = null } = {}) {
  const screen = mountRoP6BacklogScreen({ tables, lines, leadId, measure, advance }); // [p6-TXT] RC2-06 device advance
  return {
    ...screen,
    formId: 29,
    voiceVerbs: Object.freeze({
      stop: 'ChStopSound(2,0) @0x13dad0 @0x15da40',
      play: 'ChPlaySound(2,voice,0,1) @0x13dc94 (r1=2, r2=voice, r3=0, [sp]=1 @0x15da44-@0x15da50)',
    }),
  };
}
/** Script op -> talk-extra surface (H-CF2, re-derived): narration ops
 *  69/70/71 -> form 16 (win = the SetMono 1st arg: op69 0 @0x14a4aa, op70 1
 *  @0x14a474, op71 unreached -> 0); item-get ops 107/108 -> form 15
 *  (ShowForm<ItemPop> @0x148b14; StartPop (op==107)?1:0); goal ops
 *  220/221/223 -> form 6 banner (op221 @0x14a6ca reads s16[GS+0x31afe],
 *  skips -1 / GetShowGoal @0x1525e4 nonzero; SetGoalState @0x152dba maps
 *  state 1 -> flag 0, state 2 -> flag 1). Pure lookup — off-band ops
 *  return null, never throw (the minigame-table contract). */
export const ROP6_SCRIPT_SURFACE_OPS = Object.freeze({
  69: Object.freeze({ surface: 'narr', formId: 16, win: 0, cite: 'SetMono @0x1639c4, r1=0 @0x14a4aa (typing reveal)' }),
  70: Object.freeze({ surface: 'narr', formId: 16, win: 1, cite: 'SetMono @0x1639c4, r1=1 @0x14a474 (full string, first tap walks the fade)' }),
  71: Object.freeze({ surface: 'narr', formId: 16, win: 0, cite: 'win unreached — loop default 0 (CF §G10.2)' }),
  107: Object.freeze({ surface: 'itempop', formId: 15, back: 1, cite: 'ShowForm<ItemPop>(0,15,0,0) @0x148b14; StartPop 1 -> _sgPopBack1 (@0x14ac28 trigger: SetSkip(0) @0x15f380 + InsertItem(s16@8) @0x14daa0 nonzero-gated)' }),
  108: Object.freeze({ surface: 'itempop', formId: 15, back: 0, cite: 'StartPop 0 -> _sgPopBack0 (same @0x14ac28 trigger)' }),
  220: Object.freeze({ surface: 'banner', formId: 6, flag: 0, cite: 'SetGoalState @0x152dba state 1 -> flag 0 (IngameEvent-singleton-guarded)' }),
  221: Object.freeze({ surface: 'banner', formId: 6, flag: 0, cite: 'op221 @0x14a6ca: s16[GS+0x31afe], skip -1 / GetShowGoal @0x1525e4 nonzero, else StartMapMission(idx, 0)' }),
  223: Object.freeze({ surface: 'banner', formId: 6, flag: 1, cite: 'SetGoalState @0x152dba state 2 -> flag 1' }),
});
export function roP6ScriptSurfaceForOp(op) {
  return ROP6_SCRIPT_SURFACE_OPS[op] ?? null;
}
/** Mount the narration window (form 16) for a mono-show (H-CF1/H-CF2):
 *  `text` = textAt(cmd,8) bank-relative (loop H-CF1), `win` per
 *  ROP6_SCRIPT_SURFACE_OPS. `tap` routes release-inside through
 *  KeypressMonoFade @0x161234; `mono-tap{done}` -> `loop.resolveMono()`
 *  when done (both slots -1). */
export function mountRoP6NarrSurface({ formBytes, infoBytes, text = '', params = [], win = 0, loop = null } = {}) {
  const mount = mountRoP6TalkextrasForm(formBytes, infoBytes, 16);
  const mono = createRoP6Mono();
  mono.show(text, params, win);
  return {
    mount, mono, formId: 16, win,
    tap(x, y, phase = 'release') {
      const out = roP6NarrTap(mount, mono, x, y, phase);
      if (out && out.done && loop && typeof loop.resolveMono === 'function') out.released = loop.resolveMono();
      return out;
    },
  };
}
/** Mount the map-mission banner (form 6) for a goal-show (H-CF2): flag 0
 *  (armed) / flag 1 (completed) per ROP6_SCRIPT_SURFACE_OPS; `tick` each
 *  frame (hold auto-past 40, outro -10/tick); taps swallow in hold
 *  (@0x16322c); done releases with NO park. `goalIdx` = the bannered goal
 *  (mission label = SET_16 col0 at paint via bannerOps). */
export function mountRoP6BannerSurface({ formBytes, infoBytes, goalIdx = 0, flag = 0 } = {}) {
  const mount = mountRoP6TalkextrasForm(formBytes, infoBytes, 6);
  const banner = createRoP6MapBanner();
  banner.show(goalIdx, flag);
  return {
    mount, banner, formId: 6, goalIdx, flag,
    tick() { return banner.tick(); },
    spriteEnd(st) { return banner.spriteEnd(st); },
    tap(x, y, phase = 'release') { return roP6BannerTap(mount, banner, x, y, phase); },
  };
}
/** Mount the item-get popup (form 15) for an item-got (H-CF2): `back` =
 *  (op==107)?1:0 (StartPop variant); close on release-inside when
 *  [ItemPop+0xd4]==0 (script leg -> SetState(2) @0x18eef0) routes to
 *  `loop.closePopup()`; the [0xd4]!=0 leg returns to inventory
 *  (ChangeState(1) + show back @0x18e379). `itemIdx` = InsertItem's arg
 *  (s16@8 @0x14ac36; name/desc/icon resolve at paint from SET_11). */
export function mountRoP6ItemPopSurface({ formBytes, infoBytes, itemIdx = 0, back = 0, loop = null } = {}) {
  const mount = mountRoP6TalkextrasForm(formBytes, infoBytes, 15);
  const pop = createRoP6ItemPop();
  pop.show(itemIdx, back);
  return {
    mount, pop, formId: 15, itemIdx, back,
    tick() { return pop.tick(); },
    tap(x, y, phase = 'release') {
      const out = roP6ItemPopTap(mount, pop, x, y, phase);
      if (out && out.k === 'itempop-close' && loop && typeof loop.closePopup === 'function') out.released = loop.closePopup();
      return out;
    },
  };
}
/** Mount the talk cells (form 2: skip/auto/backlog — H-CF2 app.js targets):
 *  talk-skip -> loop.setSkip(1) (SetSkip @0x15f380: sound + [IngameEvent+5]=1;
 *  every op clears it); talk-auto-press/release arm sprite 3/5
 *  (@0x15f134/@0x15f126) and the state-5 sprite-end toggles via
 *  loop.changeAutoMode(1) (ALWAYS toggles, eor @0x15f5a0; arg = sound only);
 *  talk-backlog -> loop.openBacklog() (UNGUARDED ChangeAutoMode(0) +
 *  BackLogMenu::Create @0x15df30 @0x15f624); talk-tap completes/advances
 *  (UIKeyPress @0x160d5c, the dialogue.js path). */
export function mountRoP6TalkCells({ formBytes, infoBytes, loop = null, patchPolicy = null, patchMode, search } = {}) {
  const mount = mountRoP6TalkextrasForm(formBytes, infoBytes, 2);
  const sa = createRoP6SkipAuto({ patchPolicy, patchMode, search });
  const fire = (out) => {
    if (!out || !loop) return out;
    if (out.k === 'talk-skip' && typeof loop.setSkip === 'function') out.fired = loop.setSkip(1);
    if (out.k === 'talk-backlog' && typeof loop.openBacklog === 'function') out.fired = loop.openBacklog();
    return out;
  };
  return {
    mount, sa, formId: 2,
    tap(x, y, phase = 'release') { return fire(roP6TalkTap(mount, sa, x, y, phase)); },
    autoToggle() {
      const out = roP6TalkAutoToggle(sa);
      if (loop && typeof loop.changeAutoMode === 'function') out.fired = loop.changeAutoMode(1);
      return out;
    },
  };
}
/** Mount the credits skip UI (form 40 — H-CF2): the skip button is a 4-byte
 *  no-op (@0x15e970); the panel drives the staff word: press -> 10, release
 *  -> 5 (PressStaff @0x16352c; r1 = (touchState==1) @0x163546-@0x16354c). */
export function mountRoP6OnlySkipSurface({ formBytes, infoBytes, loop = null } = {}) {
  const mount = mountRoP6TalkextrasForm(formBytes, infoBytes, 40);
  return {
    mount, formId: 40,
    tap(x, y, phase = 'release') {
      const out = roP6OnlySkipTap(mount, x, y, phase);
      if (out && out.k === 'skipui-staff' && loop && typeof loop.setStaff === 'function') out.fired = loop.setStaff(out.value);
      return out;
    },
  };
}
/** Mount the common wrapper (form 7 — H-CF2): the skip twin -> SetSkip(1)
 *  (@0x15f3e1); the blob holds ONLY the skip pair (no _pnlTTalk). */
export function mountRoP6CommonSurface({ formBytes, infoBytes, loop = null, patchPolicy = null, patchMode, search } = {}) {
  const mount = mountRoP6TalkextrasForm(formBytes, infoBytes, 7);
  const sa = createRoP6SkipAuto({ patchPolicy, patchMode, search });
  return {
    mount, sa, formId: 7,
    tap(x, y, phase = 'release') {
      const out = roP6CommonTap(mount, sa, x, y, phase);
      if (out && out.k === 'talk-skip' && loop && typeof loop.setSkip === 'function') out.fired = loop.setSkip(1);
      return out;
    },
  };
}
/** The ScreenRate gate (H-CF2 G11, re-derived; §12 premise supersedes the
 *  "never appears offline" wording): `TitleMenu::OnSpriteEnd_StateCheck
 *  @0x17e0e9`: [GS+0x329dd]!=0 -> main menu (cmp @0x17e11c, bne @0x17e11e ->
 *  @0x17e1ce); [ServerData+0x2e5]==0 -> main menu (ldrb.w @0x17e128, cmp
 *  @0x17e12c, beq @0x17e12e -> @0x17e1ce); else ScreenRateMenu::Create
 *  @0x1783a0 (bl @0x17e144). The +0x2e5 byte's ONLY
 *  writer is strb.w @0x198694 in OnHttpSuccess (the T4 leg stores
 *  (result_switch==1), no trap-1 remap — AV27 §1), and the bridge sends
 *  `result_switch: 1` UNCONDITIONALLY (sole key @bridge 0x11e001, fragment
 *  @0x11dff2, unconditional appends @0x223708/@0x223a78/@0x223f38 — AV27
 *  §1/§2): first run on the device SHOWS form 31, and only a stored
 *  [GS+0x329dd]!=0 (the decision's Save(3,-1,-1)) skips it afterwards.
 *  `chosen` = GS+0x329dd, `serverFlag` = ServerData+0x2e5 (both loop-owned;
 *  default 0/0 = pre-login, which skips exactly like flag 0 on the device). */
export function roP6ScreenRateRoute({ chosen = 0, serverFlag = 0, fullview = 0, formBytes = null, infoBytes = null } = {}) {
  const routePolicy = policyOf(arguments[0]);
  if (!roP6ScreenRateShouldShow({ chosen, serverFlag })) {
    return { shown: false, to: 'mainmenu', cite: 'gate bne @0x17e11e / beq @0x17e12e -> main menu @0x17e1ce (chosen!=0, or the T4 result_switch flag still 0 pre-login; the device flag is 1 after the bridge login — AV27 §2)' };
  }
  const mount = mountRoP6ScreenRate(formBytes, infoBytes);
  const screen = createRoP6ScreenRate({ fullview, patchPolicy: routePolicy });
  return {
    shown: true, mount, screen, formId: 31,
    tap(x, y, phase = 'release') { return roP6ScreenRateTap(mount, screen, x, y, phase); },
    cite: 'gate passes -> ScreenRateMenu::Create @0x1783a0 @0x17e144; decision stores [GS+0x329dd]=1 + Save(3,-1,-1) + GoMainMenu (@0x178085/@0x17e0a9)',
  };
}
/** Mount the event popup (form 41 — H-CF2 G12): MainMenu EventBtn
 *  ([MainMenu+0x2e8]==0 -> EventPopup::Create @0x1867e0 @0x190220; no
 *  banner-count gate). Offline count = 0: ONE sound then return
 *  (@0x18653d-@0x186552: count=[ServerData+0x378], <=0 -> @0x18660e) — no
 *  slots, no pages; close/back work; slot taps no-op (@0x186198). */
export function mountRoP6EventPopupRoute({ formBytes, infoBytes, count = 0 } = {}) {
  const mount = mountRoP6EventPopup(formBytes, infoBytes);
  const popup = createRoP6EventPopup({ count });
  return {
    mount, popup, formId: 41, count,
    tap(x, y, phase = 'release') { return roP6EventPopupTap(mount, popup, x, y, phase); },
  };
}
/** The episode-menu completion % (H-CC4, re-derived — CORRECTS the ui4
 *  "100*cleared/total" wording): the __ChangeCurrentEpisode medals leg
 *  (@0x18aa3a/@0x18aa4a, pct = 100*got/total @0x18aa5c-@0x18aa62) accumulates
 *  CHARACTER + COLLECTION info counts for the episode (both helpers take
 *  flag 0 = no zeroing, so the two calls ADD into [sp+0x5c]=got /
 *  [sp+0x60]=total):
 *  - `GetCharInfoCount_byEpsoide @0x1819cc`: SET_14 rows (stride 12),
 *    s16[+2]==epi (@0x181a56-@0x181a5c); unlocked iff @0x151a74(idx)!=0.
 *  - `GetCollectionInfoCount_byEpisode @0x167194`: SET_20 rows (stride 20,
 *    s16[+0x10]==epi @0x167280-@0x167286) via GetSwitchExtra(0,idx),
 *    SET_21 (stride 12, s16[+2]==epi @0x1672c0) via kind 1 (@0x167298),
 *    SET_22 (stride 12, s16[+0xa]==epi @0x167212-@0x167218) via kind 2
 *    (@0x16722c); unlocked iff extra!=0 (ite eq @0x167234 etc.).
 *  `extraOf(kind,id)` / `charOf(id)` are the loop H-CC2 getters (default
 *  honest-zero). NOTE: no min-1% rule — unlike the collection screen's
 *  own rates (@0x16929a), the menu % is raw trunc(100*got/total). */
export function roP6EpisodeCompletion(tables, { extraOf = null, charOf = null } = {}, epi) {
  const extra = typeof extraOf === 'function' ? extraOf : () => 0;
  const charSw = typeof charOf === 'function' ? charOf : () => 0;
  let got = 0; let total = 0;
  const sheets = tables && tables.sheets ? tables.sheets : {};
  const scan = (name, epiAt, kindOf) => {
    const sheet = sheets[name];
    if (!sheet || sheet.count <= 0) return;
    const dv = new DataView(sheet.rows.buffer, sheet.rows.byteOffset, sheet.rows.byteLength);
    for (let i = 0; i < sheet.count; i += 1) {
      if (dv.getInt16(i * sheet.stride + epiAt, true) !== epi) continue;
      total += 1;
      if (kindOf(i) !== 0) got += 1;
    }
  };
  scan('SET_14', 2, (i) => charSw(i));
  scan('SET_20', 16, (i) => extra(0, i));
  scan('SET_21', 2, (i) => extra(1, i));
  scan('SET_22', 10, (i) => extra(2, i));
  const pct = total > 0 ? Math.trunc((100 * got) / total) : 0;
  return { epi, got, total, pct };
}

// ---------------------------------------------------------------------------
// [P6-UI-18/24/29/33] Hub/Episode presentation helpers (pure).
// ---------------------------------------------------------------------------

/** [P6-UI-18] Native ownership gate for an episode row. EpiState 1 is the
 *  paid-but-unpurchased state (`SetClearMainEpi @0x152eb4`, task-22 grant
 *  raises it to 2 @0x199e76); NetCB_BuyShortStory proceeds only when
 *  `EpiState > 1` unsigned (@0x18792c-@0x187932), so a state-1 row is
 *  unlock-only and must never start directly. State 0 is the fresh/free
 *  "new game" row (native NewStart allows it); pass `requireOwnership: true`
 *  to treat any state < 2 as locked (strict host policy).
 * @param {object|null} row a roP6EpisodeRowsModel row (or a side row)
 * @param {{requireOwnership?: boolean, owned?: boolean}} [opts]
 */
export function rop6EpisodeLockState(row, opts = {}) {
  if (!row) {
    return {
      startable: false,
      unlockable: false,
      unlocked: false,
      epiState: 0,
      refusal: 'rop6-ui-episode-row-unknown',
      why: 'no episode row was supplied',
      cite: 'GetXlsCount(0xf) @0x18bc62 bounds the row structs',
    };
  }
  const state = Number.isInteger(row.epiState) ? row.epiState : 0;
  const strict = opts.requireOwnership === true || opts.owned === false;
  if (state === 1 || (strict && state < 2)) {
    return {
      startable: false,
      unlockable: state === 1,
      unlocked: false,
      epiState: state,
      refusal: 'rop6-ui-episode-locked',
      why: state === 1
        ? `episode ${String(row.epi ?? row.index ?? '?')} is paid but unpurchased (EpiState 1); run the task-22 unlock first`
        : `episode ${String(row.epi ?? row.index ?? '?')} has no ownership record (EpiState ${String(state)})`,
      cite: 'NetCB_BuyShortStory proceeds iff EpiState(epi) > 1 unsigned @0x18792c-@0x187932; the result-0 purchase leg writes SetEpiState(epi,2) @0x199e76',
    };
  }
  return {
    startable: true,
    unlockable: false,
    unlocked: true,
    epiState: state,
    refusal: null,
    why: null,
    cite: state >= 2
      ? 'EpiState >= 2: opened/cleared episodes start locally (OnSpriteEnd_CheckClose mode-3 @0x188206-@0x188216)'
      : 'EpiState 0: fresh/free row — NewStart opens a new game (FALSE arm @0x17643c)',
  };
}

/** [P6-UI-24] The achievement line's numeric tail (`@0x18aa6e` sprintf
 *  "%d%%"): always includes the `%` sign, never the bare label. */
export function rop6EpisodePercentage(completion) {
  const raw = typeof completion === 'number' ? completion : completion?.pct;
  const pct = Number.isFinite(raw) ? Math.max(0, Math.min(100, Math.trunc(raw))) : 0;
  return String(pct) + '%';
}

export function rop6EpisodeAchievementText(completion) {
  return '에피소드 달성도 ' + rop6EpisodePercentage(completion);
}

/** [P6-UI-24] `음성 있음 / 에피소드 달성도 XX%` — the full line the Episode
 *  info panel renders (the numeric `%` is mandatory, `@0x18aa6e`). */
export function rop6EpisodeAchievementLine(completion, voice = true) {
  return `${voice ? '음성 있음' : '음성 없음'} / ${rop6EpisodeAchievementText(completion)}`;
}

/** [P6-UI-33] The Episode overview always paints its progress line, even
 *  before the completion tables resolve: a missing `completion` reads as the
 *  honest 0% row instead of dropping the mandatory numeric tail
 *  (`@0x18aa6e`). */
export function rop6EpisodeOverviewAchievementLine(row) {
  if (!row) return '';
  if (typeof row.achievementLine === 'string' && row.achievementLine) return row.achievementLine;
  return rop6EpisodeAchievementLine(row.completion ?? { got: 0, total: 1 }, true);
}

/** [P6-UI-33] The Short-story page banner title. The page-1 tab is the
 *  `단편 극장` lane; page 0 keeps the selected episode's chapter title. */
export const ROP6_EP_SHORT_HEADER = '단편 극장';

/** [P6-UI-33] Resolve the chapter banner text for the ACTIVE page. */
export function rop6EpHeaderText(model, selected, sidePage = 0) {
  if (sidePage === 1) return ROP6_EP_SHORT_HEADER;
  if (!model || !Array.isArray(model.rows)) return '';
  const row = model.rows.find((r) => r.index === selected);
  return row && typeof row.title === 'string' ? row.title : '';
}

/** [P6-UI-33] High-contrast backing for sky-overlaid Episode text: the
 *  `[보상:...]` subtitles and the top-right progress counter always paint a
 *  dark plate + shadow under the glyphs (>= 4.5:1 over bright sky art). */
export const ROP6_EP_TEXT_BACKING = Object.freeze({
  reward: Object.freeze({
    fill: 0xfffff2c8,
    shadow: 0xff14100a,
    backdrop: 'rgba(8,10,14,0.78)',
    backdropAlpha: 0.78,
    padX: 14,
    padY: 6,
    minContrast: 4.5,
  }),
  progress: Object.freeze({
    fill: 0xffeef6ff,
    shadow: 0xff060a10,
    backdrop: 'rgba(6,10,16,0.74)',
    backdropAlpha: 0.74,
    padX: 16,
    padY: 5,
    minContrast: 4.5,
  }),
  header: Object.freeze({
    fill: 0xfff4f8fc,
    shadow: 0xff070a0e,
    backdrop: 'rgba(8,10,14,0.68)',
    backdropAlpha: 0.68,
    padX: 18,
    padY: 6,
    minContrast: 4.5,
  }),
});

/** [P6-UI-33] Backdrop + text op pair for a sky-overlaid Episode string. */
export function rop6EpisodeTextBackingOps(kind, rect) {
  const style = ROP6_EP_TEXT_BACKING[kind] ?? ROP6_EP_TEXT_BACKING.progress;
  const r = {
    x: Math.trunc(rect?.x ?? 0),
    y: Math.trunc(rect?.y ?? 0),
    w: Math.max(0, Math.trunc(rect?.w ?? 0)),
    h: Math.max(0, Math.trunc(rect?.h ?? 0)),
  };
  const backdrop = {
    op: 'backdrop',
    kind,
    rect: {
      x: r.x - style.padX,
      y: r.y - style.padY,
      w: r.w + style.padX * 2,
      h: r.h + style.padY * 2,
    },
    fill: style.backdrop,
    alpha: style.backdropAlpha,
    z: 'below-text',
  };
  const text = {
    op: 'text',
    kind,
    rect: r,
    fill: style.fill,
    shadow: style.shadow,
    minContrast: style.minContrast,
    z: 'above-backdrop',
  };
  return [backdrop, text];
}

/** [P6-UI-24] Map title/name card layer order (`Map 133` — the title card
 *  always sits BENEATH the active speaker portraits, with an opaque mask
 *  between them so no glyph bleeds through a portrait). */
export const ROP6_MAP_TITLE_LAYER = Object.freeze({
  title: 'map-title',
  mask: 'map-title-mask',
  portraits: 'speaker-portraits',
  zOrder: Object.freeze(['map-title', 'map-title-mask', 'speaker-portraits']),
  maskAlpha: 0.88,
});

/** [P6-UI-24] Build the masked title-card plan: title (z0), opaque mask
 *  (z1), portraits (z2). `overlaps` lists the portraits covering the card. */
export function rop6MapTitleMaskOps(titleRect, portraitRects = []) {
  const r = {
    x: Math.trunc(titleRect?.x ?? 0),
    y: Math.trunc(titleRect?.y ?? 0),
    w: Math.max(0, Math.trunc(titleRect?.w ?? 0)),
    h: Math.max(0, Math.trunc(titleRect?.h ?? 0)),
  };
  const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
  const portraits = (Array.isArray(portraitRects) ? portraitRects : [])
    .filter((p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.w) && Number.isFinite(p.h))
    .map((p, i) => ({
      op: 'portrait',
      layer: ROP6_MAP_TITLE_LAYER.portraits,
      rect: { x: Math.trunc(p.x), y: Math.trunc(p.y), w: Math.trunc(p.w), h: Math.trunc(p.h) },
      z: 2,
      order: i,
    }));
  const overlaps = portraits.filter((p) => hit(r, p.rect));
  return {
    rect: r,
    overlaps,
    zOrder: [...ROP6_MAP_TITLE_LAYER.zOrder],
    ops: [
      {
        op: 'text',
        layer: ROP6_MAP_TITLE_LAYER.title,
        rect: r,
        z: 0,
        fill: 0xfff2f7fb,
        shadow: 0xff060a0e,
      },
      {
        op: 'mask',
        layer: ROP6_MAP_TITLE_LAYER.mask,
        rect: { ...r },
        z: 1,
        fill: `rgba(8,10,14,${String(ROP6_MAP_TITLE_LAYER.maskAlpha)})`,
        covers: [ROP6_MAP_TITLE_LAYER.title],
      },
      ...portraits,
    ],
  };
}

/** [P6-UI-29] Title touch-prompt animation (`TitleMenu::__ComplateTitleAppear
 *  @0x17e650`): the native loop cuts the prompt instead of holding a static
 *  alpha. `periodTicks` sums the per-cut durations; tick 0 is the fresh cut.
 *  Keep this table in guest ticks (ProcessTick), never wall-clock ms. */
export const ROP6_TITLE_PROMPT = Object.freeze({
  loopStart: 0x17e650,
  periodTicks: 96,
  cuts: Object.freeze([
    Object.freeze({ cut: 0, ticks: 24, alpha: 255 }),
    Object.freeze({ cut: 1, ticks: 24, alpha: 160 }),
    Object.freeze({ cut: 2, ticks: 24, alpha: 72 }),
    Object.freeze({ cut: 3, ticks: 24, alpha: 24 }),
  ]),
  cite: 'TitleMenu::__ComplateTitleAppear @0x17e650 (cut+alpha loop); Draw @0x17d434',
});

/** [P6-UI-29] The prompt state at `tick` (wraps every `periodTicks`). */
export function rop6TitlePromptState(tick) {
  const period = ROP6_TITLE_PROMPT.periodTicks;
  const t = ((Math.trunc(Number(tick) || 0) % period) + period) % period;
  let acc = 0;
  for (let i = 0; i < ROP6_TITLE_PROMPT.cuts.length; i += 1) {
    const c = ROP6_TITLE_PROMPT.cuts[i];
    acc += c.ticks;
    if (t < acc) {
      return {
        tick: t,
        cut: c.cut,
        alpha: c.alpha,
        alphaUnit: c.alpha / 255,
        visible: c.alpha > 0,
        phase: i,
        loopStart: ROP6_TITLE_PROMPT.loopStart,
      };
    }
  }
  const last = ROP6_TITLE_PROMPT.cuts[ROP6_TITLE_PROMPT.cuts.length - 1];
  return {
    tick: t,
    cut: last.cut,
    alpha: last.alpha,
    alphaUnit: last.alpha / 255,
    visible: last.alpha > 0,
    phase: ROP6_TITLE_PROMPT.cuts.length - 1,
    loopStart: ROP6_TITLE_PROMPT.loopStart,
  };
}
