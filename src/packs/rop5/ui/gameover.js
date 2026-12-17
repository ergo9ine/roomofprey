/**
 * RoP5 (Gray City) GAME-OVER popup — the op255 death screen as a real,
 * finger-answerable form (P5-FC).
 *
 * The native chain (guest `libmyst.original.arm32`, THUMB; every address
 * re-read from the bytes THIS session with `.analysis/rop5/probe/fc/td.py`
 * over `tools/rop-audit/native_elf.py` — .dynsym, SYM = CODE + 1):
 *
 *  - op255 case @0x113955 (SetThreadFunc arm; u32@8 operand load @0x11395a)
 *    -> `cGameInGameEvent::SetGameOverRetryPop(int retry, int giveUp)`
 *    @0x1423bc: `str r1,[ev+0x234]` @0x1423be (RETRY script),
 *    `str r2,[ev+0x238]` @0x1423c2 (GIVE-UP script), `strb r0(0),[ev+0x23c]`
 *    @0x1423c6 (the park byte), tail `b.w StartNetworkGetRevengeCharge`
 *    @0x1423ca (@0x14233c; `SetNetworkCB` @0x1856bc @0x142346,
 *    `movs r1,#0x33` @0x142396 -> `StartNetwork(0x33)` — req 0x33).
 *  - The script thread parks at @0x1104ba: `ldrb r0,[r3,#0x23c]` @0x1104bc —
 *    the RAW byte (no AND-7 leg; the compare-remap trap does NOT bite here —
 *    @0x142492/@0x14246c/@0x142512-0x142546 are plain beq/cbz/bne/bgt,
 *    re-checked for the `==1`-then-remap idiom).
 *  - `GameOverRetry_NetCB` @0x142510: `cmp r1,#0x33` @0x142512; a reply with
 *    r3 <= 0 does NOTHING (@0x14251a-1c `ble @0x14254a`); r3 > 0 tail-calls
 *    `StartGameOverRetryPop` @0x142524 (@0x1423d0). `cmp r1,#0x1d` @0x142528:
 *    r3 > 0 -> `RunGameOverRetryScp(true)` @0x14252c-38; r0 == 2 ->
 *    `SetGameOverShopPop` @0x14253c-46 (@0x14241e -> ShowForm<cGameShopMenu_
 *    PointShop> @0x1755f8 — the out-of-credits shop lane, refused).
 *  - `StartGameOverRetryPop` @0x1423d0: text =
 *    `GameUtilXls::GetXlsString([mgr+0x90 -> +0x284])` @0x1423d4-@0x1423f0
 *    (GetXlsString @0x18d465: string-table base [+0x20] + the pool offset —
 *    the +0x284 field is RUNTIME-computed, so the exact pool offset is NOT
 *    offline-resolvable: `rop5-gameover-text-offset-runtime`), then
 *    `movs r2,#2` @0x1423f4 and `bl #0x176c28` @0x1423fc =
 *    `cGameSmallPopupForm::ShowPopup_CostToken(int, char const*, s8, u8)`
 *    (SYM @0x176c29): `__CreateForm` @0x176c34 (-> @0x176ad8;
 *    `movs r1,#0x3b` = FORM 59 @0x176b28 -> ShowForm<cGameSmallPopupForm>
 *    @0x176a84; base id word `cBaseFormSmallPopup::ID` @0x2b6048 == 59) and
 *    `__StartUp(s8 type, s8, int, char const* text, bool)` @0x1763d9 with
 *    `movs r1,#5` @0x176c54 — TYPE 5, [form+0x1d4]=5 @0x1763dc,
 *    [form+0x1d5]=2 @0x1763e0 (the CloseBtn specialiser read @0x1763ae),
 *    text -> [form+0x1dc] @0x1763e8-@0x1763ee (strcpy @0x1da424).
 *    Tail `b.w cGameSmallPopupForm::SetCallBack(pArg, cb)` @0x14240c
 *    (@0x175b20: `[popup+0x23c]=pArg` @0x175b2a, `[popup+0x230]=cb` @0x175b2e;
 *    the cb literal @0x142418 -> GOT 0x2b4dac -> `GameOverRetry_PopupCB`
 *    @0x14248d).
 *  - Buttons (`cGameSmallPopupForm::_pnlTouch_*__OnKeypress`; the gate is
 *    `cflUiForm::CheckAreaTouchTypeState` @0x1a067e then
 *    `subs #1; cmp #3; bhi exit` — touch types 1..4 enter the tbb; ACT is
 *    type 3 = a RELEASE INSIDE, types 1/2/4 only swap the pressed sprite):
 *    `LeftBtn`  @0x176319 — type-3 arm @0x176344: click 0x7c (124) @0x176346
 *      (@0x10f758), `strb #1,[popup+0x240]` @0x176356 = YES, `__CloseForm`
 *      @0x17635a (@0x175f90).
 *    `RightBtn` @0x1762bd — type-3 arm @0x1762e4: click 0x7d (125) @0x1762ea,
 *      `strb #0,[popup+0x240]` @0x1762fa = NO, `__CloseForm` @0x1762fe.
 *    `CloseBtn` @0x176375 — type-3 arm @0x17639c: click 125, answer =
 *      ([popup+0x1d5] == 2 ? 0 : 1) @0x1763ae-@0x1763ba — for THIS popup
 *      ([0x1d5] == 2 @0x1423f4) the X answers NO.
 *  - The close-sprite end (`OnSpriteEnd` @0x176639) fires the stored
 *    callback: @0x1767dc `ldr r3,[popup+0x230]` (null -> skip),
 *    @0x1767e2 `ldrb r1,[popup+0x240]` (the answer), @0x1767e6
 *    `ldr r0,[popup+0x23c]` (pArg), `blx r3` @0x176698.
 *  - `GameOverRetry_PopupCB(pArg, bool yes)` @0x14248d:
 *    `cmp r1,#0; beq @0x1424f4` @0x142490-92 — the NO leg tail-calls
 *    `RunGameOverRetryScp(this,false)` @0x142502 (@0x142454):
 *    `strb #1,[ev+0x23c]` @0x142468 (the ONLY park releaser, poll @0x1104bc),
 *    @0x14246c `cbz r1` -> @0x142474 `ldr r1,[ev+0x238]` (GIVE-UP; yes leg
 *    @0x14246e reads [ev+0x234]), @0x14247e `bl RunEventScript` @0x150ea4.
 *    The YES leg @0x142494-@0x1424ec builds a zero-filled arg block and
 *    `StartNetwork(0x1d)` @0x1424e8 (`movs r1,#0x1d` @0x1424e8,
 *    `bl #0x183dac` @0x1424ec) — the revenge-charge PURCHASE request. Offline
 *    its reply never lands, so the port's YES answers NOTHING: named refusal
 *    `rop5-gameover-retry-charge-pending` (EB §4: no local writer of the
 *    0x33/0x1d replies exists anywhere).
 *
 * Wiring (base `cBaseFormSmallPopup::OnConstruct` @0x105944, 280 B): draw
 * event 3 on regs 0/13/19/25/66 (thunks @0x1058b5..@0x1058e5 — BGLayer,
 * LeftBtn_Text, RightBtn_Text, CenterBtn_Text, UserIDText) and KEYPRESS event
 * 1 on regs 76..82 (thunks @0x1058f1/@0x1058fd/@0x105909/@0x105915/@0x105921/
 * @0x10592d/@0x105939 — CloseBtn, LeftBtn, RightBtn, CenterBtn, CashSendBtn,
 * CPI_Icon, VoiceAllBuyBtn). The shipped form-59 blob parses to 33 controls
 * (`parseRoP5Forms` — this session), so regs 66/76..82 are RUNTIME-created
 * controls (the driver `Register(cflUiElement*)` @0x10751f, called by
 * `__CreateForm` @0x176ad8) whose rest layout `__ChangeVisibleUICtrl`
 * @0x175ccc drives per type — the same refused-layout family as the
 * collection tabs (@0x125e35) and the choice rows. The port page therefore
 * places the rows (every row rests inside the live surface) and the native
 * rest position stays REFUSED BY NAME: `rop5-gameover-layout-code-driven`.
 *
 * What this module ships: the popup as DATA for the P5-X router
 * (`ROP5_ROUTER_SCREENS.gameover`) — rows, hit-test, the exact touch
 * polarity, the two answer legs, and the paint plan (`roP5GameOverPlan`) so
 * the surface can be proven pixel-visible. NO works: it is the engine's own
 * give-up leg (park release + RunEventScript of [ev+0x238], the chapter-
 * clear death path the port already implements). YES refuses by name with
 * its network evidence — a working NO button does NOT imply the retry works.
 *
 * @module ui/rop5/gameover
 */
import { rop5UiError } from '../core/errors.js';
import { getRoP5Text } from '../core/tables.js';
import { popupYesNoLabels } from './screens.js';

/** The small-popup form (cBaseFormSmallPopup::ID @0x2b6048 == 59;
 *  __CreateForm `movs r1,#0x3b` @0x176b28). */
export const ROP5_FORM_SMALLPOPUP = 59;

/** `__StartUp` type word for the game-over cost-observe popup
 *  (`ShowPopup_CostToken` `movs r1,#5` @0x176c54, stored [popup+0x1d4]
 *  @0x1763dc). */
export const ROP5_GAMEOVER_POPUP_TYPE = 5;

/** Click sounds: YES `movs r1,#0x7c` @0x176346, NO/X `movs r1,#0x7d`
 *  @0x1762ea/@0x1763a2 (both through @0x10f758). */
export const ROP5_GAMEOVER_SOUND_YES = 0x7c; // 124
export const ROP5_GAMEOVER_SOUND_NO = 0x7d; // 125

/** Native base-form keypress regs (`cBaseFormSmallPopup::OnConstruct`
 *  @0x105944; reg = (slot-0x84)/4 from the `ldr.w r0,[r5,#slot]` immediates). */
export const ROP5_SMALLPOPUP_WIRING = Object.freeze([
  { reg: 0, ev: 3, panel: 'pnlBGLayer', code: 0x1058b5 },
  { reg: 13, ev: 3, panel: 'pnlLeftBtn_Text', code: 0x1058c1 },
  { reg: 19, ev: 3, panel: 'pnlRightBtn_Text', code: 0x1058cd },
  { reg: 25, ev: 3, panel: 'pnlCenterBtn_Text', code: 0x1058d9 },
  { reg: 66, ev: 3, panel: 'pnlUserIDText', code: 0x1058e5 },
  { reg: 76, ev: 1, panel: 'pnlTouch_CloseBtn', code: 0x1058f1 },
  { reg: 77, ev: 1, panel: 'pnlTouch_LeftBtn', code: 0x1058fd },
  { reg: 78, ev: 1, panel: 'pnlTouch_RightBtn', code: 0x105909 },
  { reg: 79, ev: 1, panel: 'pnlTouch_CenterBtn', code: 0x105915 },
  { reg: 80, ev: 1, panel: 'pnlTouch_CashSendBtn', code: 0x105921 },
  { reg: 81, ev: 1, panel: 'pnlTouch_CPI_Icon', code: 0x10592d },
  { reg: 82, ev: 1, panel: 'pnlTouch_VoiceAllBuyBtn', code: 0x105939 },
]);

function fail(kind, message) {
  throw rop5UiError(kind, message);
}

/** The named refusal the YES leg carries — the engine's YES is a network
 *  request (`StartNetwork(0x1d)` @0x1424e8), not a decision the client makes
 *  offline. Keep the string stable: the report, the census and the tests pin
 *  it verbatim. */
export const ROP5_GAMEOVER_YES_REFUSAL
  = 'rop5-gameover-retry-charge-pending (StartNetwork(0x1d) @0x1424e8; NetCB @0x142528 needs r3>0, the 0x33 reply @0x142512 too — no offline writer of either reply, EB §4)';

/** The named refusal for the popup TEXT: the engine resolves
 *  `GetXlsString([mgr]+0x90 -> +0x284)` @0x1423d4-@0x1423f0 from a
 *  RUNTIME-computed pool offset — not derivable from shipped bytes alone.
 *  A host that resolves the offset (e.g. by watching the real XLS init) can
 *  pass `model.text` and the refusal clears itself. */
export const ROP5_GAMEOVER_TEXT_REFUSAL
  = 'rop5-gameover-text-offset-runtime (pool field [mgr+0x284] @0x1423ec is set at load time; GetXlsString @0x18d465)';

/** `StartGameOverRetryPop` @0x1423d0 reads `GetXlsString([mgr+0x90] row 161)`
 *  (`0x284 / 4`): the prompt is the shipped SET_39[161] string. */
export const ROP5_GAMEOVER_TEXT_ROW = 161;
/** Time-up popup string row used when the view is opened for op256. */
export const ROP5_GAMEOVER_TIMEUP_TEXT_ROW = 162;

/** Localized offline fallback for the row-161 prompt (display copy only). */
export const ROP5_GAMEOVER_TEXT_FALLBACK = '토큰을 사용해\n즉시 재도전하실 수 있습니다.';

const GAMEOVER_DESIGN = Object.freeze({
  width: 960,
  height: 640,
  card: Object.freeze({ x: 268, y: 137, w: 423, h: 365 }),
  close: Object.freeze({ x: 612, y: 88, w: 120, h: 120 }),
  yes: Object.freeze({ x: 247, y: 380, w: 230, h: 109 }),
  no: Object.freeze({ x: 477, y: 380, w: 230, h: 109 }),
});

function cleanGameOverText(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/\u0007[\s\S]?/g, '')
    .replace(/[\u0008\u000b-\u000d]/g, '')
    .replace(/[\u0000-\u0006\u000e-\u001f]/g, '')
    .trim();
}

function readGameOverPrompt(tables, row = ROP5_GAMEOVER_TEXT_ROW) {
  const sheet = tables?.sheets?.SET_39;
  if (!sheet || sheet.stride < 4 || sheet.count <= row || !sheet.rows) return '';
  try {
    const base = sheet.rows.byteOffset + row * sheet.stride;
    const dv = new DataView(sheet.rows.buffer, base, 4);
    return cleanGameOverText(getRoP5Text(tables, 'pool', dv.getUint32(0, true)));
  } catch (err) {
    void err; // expected: partial/stub tables fall back to the localized prompt
    return '';
  }
}

function resolveGameOverTextRow(model) {
  return (model?.timeup === true || model?.opts?.timeup === true)
    ? ROP5_GAMEOVER_TIMEUP_TEXT_ROW
    : ROP5_GAMEOVER_TEXT_ROW;
}

function resolveGameOverText(model, row) {
  if (typeof model?.text === 'string') return model.text;
  return readGameOverPrompt(model?.tables, row) || ROP5_GAMEOVER_TEXT_FALLBACK;
}

function resolveGameOverTextRefusal(model, row) {
  if (typeof model?.text === 'string') return null;
  return readGameOverPrompt(model?.tables, row) ? null : ROP5_GAMEOVER_TEXT_REFUSAL;
}

function scaledGameOverRect(base, surfW, surfH) {
  const sx = surfW / GAMEOVER_DESIGN.width;
  const sy = surfH / GAMEOVER_DESIGN.height;
  const w = Math.max(1, Math.min(surfW, Math.round(base.w * sx)));
  const h = Math.max(1, Math.min(surfH, Math.round(base.h * sy)));
  const x = Math.max(0, Math.min(surfW - w, Math.round(base.x * sx)));
  const y = Math.max(0, Math.min(surfH - h, Math.round(base.y * sy)));
  return { x, y, w, h };
}

function gameOverLayout(surfW, surfH) {
  const sx = surfW / GAMEOVER_DESIGN.width;
  const sy = surfH / GAMEOVER_DESIGN.height;
  const cardW = Math.max(1, Math.min(surfW, Math.round(GAMEOVER_DESIGN.card.w * sx)));
  const cardH = Math.max(1, Math.min(surfH, Math.round(GAMEOVER_DESIGN.card.h * sy)));
  return {
    pnlCard: {
      x: Math.max(0, Math.floor((surfW - cardW) / 2)),
      y: Math.max(0, Math.floor((surfH - cardH) / 2)),
      w: cardW,
      h: cardH,
    },
    pnlTouch_CloseBtn: scaledGameOverRect(GAMEOVER_DESIGN.close, surfW, surfH),
    pnlTouch_LeftBtn: scaledGameOverRect(GAMEOVER_DESIGN.yes, surfW, surfH),
    pnlTouch_RightBtn: scaledGameOverRect(GAMEOVER_DESIGN.no, surfW, surfH),
  };
}

/**
 * The game-over popup view. `model`:
 *   retryScript    [ev+0x234] — op255 u32@8 (the RETRY id; host/server leg)
 *   giveUpScript   [ev+0x238] — op255 u32@12 (the GIVE-UP id; the offline leg)
 *   text           optional host-resolved popup string (see
 *                  ROP5_GAMEOVER_TEXT_REFUSAL for the default lane)
 *   cost           optional token cost (engine: the 0x33 reply arg drawn by
 *                  `OnDraw_CostText` @0x176964 through the `%d`-formatter
 *                  @0x181894; absent = the line omits the cost, never a
 *                  invented number)
 *   labels         optional {yes,no}; default via `popupYesNoLabels` when a
 *                  `tables` handle is passed (SET_39 rows 44/45 @0x12e10a/
 *                  @0x12e0ae — the proven Yes/No pair the CommonPopup uses;
 *                  the small popup draws the SAME pair from its button
 *                  sprites @0x1768e8/@0x1768d7 via `__DrawButtonText`
 *                  @0x176889)
 *   tables         optional parsed-xlsx handle for the default labels
 */
export function createRoP5GameOverView(model = {}) {
  const opts = model?.opts && typeof model.opts === 'object' ? model.opts : {};
  const source = { ...opts, ...model };
  const textRow = resolveGameOverTextRow(source);
  const idOrNull = (v) => (Number.isInteger(v) && v >= 0 ? v : null);
  let labels = source.labels && typeof source.labels === 'object'
    ? { yes: String(source.labels.yes ?? ''), no: String(source.labels.no ?? '') }
    : null;
  let labelRefusal = null;
  if (!labels) {
    try {
      labels = popupYesNoLabels(source.tables ?? null);
    } catch (err) {
      labels = null;
      labelRefusal = `rop5-gameover-labels-unresolved (${String(err?.message ?? err).slice(0, 80)})`;
    }
  }
  return Object.freeze({
    screen: 'gameover',
    formId: ROP5_FORM_SMALLPOPUP,
    popupType: ROP5_GAMEOVER_POPUP_TYPE, // [popup+0x1d4] @0x1763dc
    closeAnswersNo: true, // [popup+0x1d5] == 2 -> X arm @0x1763ae-ba yields 0
    retryScript: idOrNull(source.retryScript),
    giveUpScript: idOrNull(source.giveUpScript),
    text: resolveGameOverText(source, textRow),
    textRow,
    textRefusal: resolveGameOverTextRefusal(source, textRow),
    cost: Number.isInteger(source.cost) && source.cost >= 0 ? source.cost : null,
    labels: labels ? Object.freeze(labels) : null,
    labelRefusal,
    answer: null, // [popup+0x240]: null | 1 (YES) | 0 (NO)
    closed: false,
  });
}

/**
 * Port-page rows on the live surface aligned to Form 59 (`1_58.bin`) regs
 * 76/77/78: Close (reg 76), YES/Left (reg 77), NO/Right (reg 78), scaled
 * from the 960x640 rest rects. `opts.rects` overrides a reg/panel rect
 * (host-provided blob rects); partial overrides keep the Form 59 defaults.
 */
export function roP5GameOverRows(view, surfW, surfH, opts = {}) {
  if (!view || typeof view !== 'object') fail('gameover-shape', 'view required');
  if (!Number.isFinite(surfW) || !Number.isFinite(surfH)) fail('surface', 'surfW/surfH required');
  if (view.closed) return Object.freeze([]);
  const rects = opts.rects ?? {};
  const layout = gameOverLayout(surfW, surfH);
  const regOf = Object.fromEntries(ROP5_SMALLPOPUP_WIRING.map((w) => [w.panel, w.reg]));
  const rows = [];
  const push = (panel, kind) => {
    const reg = regOf[panel];
    const rect = rects[reg] ?? rects[panel] ?? layout[panel];
    if (!rect) return;
    rows.push(Object.freeze({
      kind,
      panel,
      reg: reg ?? -1, // the card has no native reg: it hit-TESTS FIRST
      rect: Object.freeze({ ...rect }),
    }));
  };
  push('pnlCard', 'card'); // backdrop: never answers (the native card has no keypress row)
  push('pnlTouch_CloseBtn', 'button'); // X = NO for THIS type (@0x1763ae-ba)
  push('pnlTouch_LeftBtn', 'yes'); // YES
  push('pnlTouch_RightBtn', 'no'); // NO
  return Object.freeze(rows);
}

export function roP5GameOverHit(rows, x, y) {
  let best = null;
  for (const row of rows) {
    const r = row.rect;
    if (!(x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h)) continue;
    if (!best || best.kind === 'card') best = row;
  }
  return best;
}

/**
 * A release INSIDE a row (activation = touch type 3 @0x1a067e; types 1/2
 * never answer — the @0x176320-24 `subs #1; cmp #3; bhi` gate only swaps the
 * pressed sprite, the ACT is the type-3 arm). Returns `{view, fx}`; fx are
 * data, never a throw:
 *   - {type:'sound', id}                 click 124/125 (@0x176346/@0x1762ea)
 *   - {type:'vm-verb', verb}             the answer leg for the host loop
 *   - {type:'refusal', reason}           the YES network leg (named)
 *   - {type:'close'}                     __CloseForm @0x175f90 (the frame
 *                                        leaves; the CB leg is the verb)
 */
export function roP5GameOverActivate(view, row) {
  if (!view || typeof view !== 'object' || !row || typeof row !== 'object') {
    fail('gameover-shape', 'view + row required');
  }
  if (view.closed) {
    return { view, fx: [{ type: 'note', kind: 'gameover-already-closed' }] };
  }
  const panel = row.panel;
  if (panel === 'pnlTouch_LeftBtn') {
    // YES: the popup closes (answer 1 @0x176356, __CloseForm @0x17635a) and
    // the CB would post `StartNetwork(0x1d)` @0x1424e8 — NO release verb is
    // queued: the park byte [ev+0x23c] stays 0 until the server answers, and
    // offline it never does. The refusal is the honest face of the YES arm.
    return {
      view: Object.freeze({ ...view, answer: 1, closed: true }),
      fx: [
        { type: 'sound', id: ROP5_GAMEOVER_SOUND_YES },
        { type: 'refusal', reason: ROP5_GAMEOVER_YES_REFUSAL },
        { type: 'close' },
      ],
    };
  }
  if (panel === 'pnlTouch_RightBtn') {
    // NO: [popup+0x240]=0 @0x1762fa -> __CloseForm -> OnSpriteEnd CB
    // (@0x1767dc-98) -> PopupCB NO arm @0x1424f4 -> RunGameOverRetryScp(false)
    // @0x142454: release [ev+0x23c] @0x142468 + RunEventScript([ev+0x238])
    // @0x14247e/@0x150ea4. The boot drain maps this verb to
    // `session.answerGameOverRetry(false)` (vm.js resolveGameOverRetry @
    // [ev+0x23c]=1 + fire give-up + defOffset @0x150f0e).
    return {
      view: Object.freeze({ ...view, answer: 0, closed: true }),
      fx: [
        { type: 'sound', id: ROP5_GAMEOVER_SOUND_NO },
        { type: 'vm-verb', verb: 'answerGameOverRetryGiveUp' },
        { type: 'close' },
      ],
    };
  }
  if (panel === 'pnlTouch_CloseBtn') {
    // X on THIS popup answers NO (@0x1763ae-@0x1763ba: [popup+0x1d5]==2 ->
    // strb 0,[0x240]); the give-up leg is identical to RightBtn.
    return {
      view: Object.freeze({ ...view, answer: 0, closed: true }),
      fx: [
        { type: 'sound', id: ROP5_GAMEOVER_SOUND_NO },
        { type: 'vm-verb', verb: 'answerGameOverRetryGiveUp' },
        { type: 'close' },
      ],
    };
  }
  return {
    view,
    fx: [{ type: 'refusal', reason: `rop5-gameover-row-inert:${panel ?? '?'} (no keypress arm @0x105944 ev-1 regs 76..82)` }],
  };
}

/**
 * The paint plan for the popup — data for the host's compositor (and the
 * pixel proof). The engine draws the card through its sprite/notice painters
 * (`OnDraw_NoticeText` @0x1768fd, `OnDraw_CostText` @0x176964 with the
 * %d-formatter @0x181894); the port paints the shipped strings. Colours are
 * PORT markers (the native card is sprite art from the runtime-created
 * controls) — every op carries the cite of the string/geometry it models.
 */
export function roP5GameOverPlan(view, rows) {
  if (!view || typeof view !== 'object') fail('gameover-shape', 'view required');
  const ops = [];
  const card = rows.find((r) => r.kind === 'card');
  if (!card) return Object.freeze({ ops, shown: false });
  ops.push({
    kind: 'rect',
    op: 'fill',
    color: 0xff000000,
    alpha: 0x70 / 255,
    rect: card.rect,
    addr: '@0x176ad8',
    note: 'port dim behind the card (the native full-screen blackout is the form BG sprite pnlBGLayer @0x1058b5)',
  });
  const line = typeof view.text === 'string' ? view.text : '';
  ops.push({
    kind: 'text',
    text: formatGameOverText(line, view.cost),
    rect: card.rect,
    color: 0xffffffff,
    addr: '@0x1768fd',
    note: 'SET_39 row 161 (StartGameOverRetryPop @0x1423d0; GetXlsString @0x18d465)',
  });
  const yes = rows.find((r) => r.kind === 'yes');
  const no = rows.find((r) => r.kind === 'no');
  if (view.labels && yes) {
    ops.push({
      kind: 'text', text: view.labels.yes, rect: yes.rect, color: 0xffffffff,
      addr: '@0x12e10a', note: 'SET_39 row 44 (popupYesNoLabels; drawn through __DrawButtonText @0x176889)',
    });
  }
  if (view.labels && no) {
    ops.push({
      kind: 'text', text: view.labels.no, rect: no.rect, color: 0xffffffff,
      addr: '@0x12e0ae', note: 'SET_39 row 45 (popupYesNoLabels)',
    });
  }
  return Object.freeze({ ops: Object.freeze(ops), shown: true });
}

/** The `%d`-formatter's offline twin: substitute the cost ONLY when the host
 *  supplied one (`OnDraw_CostText @0x1769a0 feeds [popup+0x1d8] to @0x181894`);
 *  a missing cost drops the placeholder rather than inventing a number. */
export function formatGameOverText(text, cost) {
  const s = String(text ?? '');
  if (Number.isInteger(cost) && cost >= 0) return s.replace(/%d/g, String(cost));
  return s.replace(/%d/g, '—');
}

/** Resolve the popup's Yes/No labels from the real pack tables (SET_39 rows
 *  44/45, @0x12e10a/@0x12e0ae) and verify they survive a UTF-8 decode.
 *  Returns {yes,no} or a named refusal. */
export function roP5GameOverLabels(tables) {
  try {
    return Object.freeze(popupYesNoLabels(tables ?? null));
  } catch (err) {
    return Object.freeze({ refusal: `rop5-gameover-labels-unresolved (${String(err?.message ?? err).slice(0, 80)})` });
  }
}

/** Pool-offset reader for the host that resolved the runtime string: reads a
 *  UTF-8 pack string straight out of the shipped xlsx pool (the same table
 *  GetXlsString @0x18d465 indexes). Returns {text} or a named refusal. */
export function roP5GameOverTextFromPool(tables, poolOffset) {
  try {
    return Object.freeze({ text: getRoP5Text(tables, 'pool', poolOffset) });
  } catch (err) {
    return Object.freeze({ refusal: `rop5-gameover-text-pool-read (${String(err?.message ?? err).slice(0, 80)})` });
  }
}
