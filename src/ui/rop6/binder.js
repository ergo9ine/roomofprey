/** RoP6 (회색도시 2) UI BINDER LANE — the joins between an on-screen control
 *  and a handler, settled from pack-6 bytes (job rop6-ui2 / P6-AD; record
 *  `.analysis/rop6/audit/AD-ui2.md`). Every address below was re-read THIS
 *  round from `.analysis/rop6/native/assets/guest/
 *  libmyst2.original.4a6c17d3.arm32` (THUMB — the `cBaseForm*::OnConstruct`
 *  symbols carry LSB 1, e.g. 0x12b035, so the region is the scanner's own
 *  mode; round X's ARM warning was a false alarm). Pack-5 addresses were used
 *  only as the map of what to look for.
 *
 * THE MECHANISM (four lanes, each byte-settled):
 *
 * 1. THE NAME FIELD. Every control record carries its own name as a u32 pool
 *    offset at rec+0x10 — the word round 3 called the "s32 link word".
 *    `cflUiElement::Construct @0x1b81c8`: `ldr r2,[r2,#0x10]` (forms.js
 *    `link`) -> `cmp r2,#0; blt` skip @0x1b8260-@0x1b8262 ->
 *    `[el+0x34] = poolBase + link` @0x1b8264-@0x1b8272, where poolBase =
 *    [[0x953a60]]+0x14 — the slot `cflUiDataManager::LoadInfo @0x1b4d39`
 *    fills with `base + u32[info+4]` (@0x1b4d4e-@0x1b4d50; the shipped
 *    gameui info has u32@4 = 12, so pool = `gameui.png/0.bin` bytes 12+).
 *    Unnamed records (offset -1) keep [el+0x34] = 0.
 * 2. THE MAP. `cBaseForm*::Register(el)` (e.g. @0x1127b8) skips [el+0x34]==0
 *    — the round-3 "link gate" is a NAMED-element gate — and inserts
 *    `std::map<std::string, cflUiElement*>` (@0x1127d0 @0x74f32c ctor,
 *    @0x1127de -> insert @0x112ff0) keyed by the element's OWN name at
 *    form+0x88. The generated OnConstructs then resolve each member through
 *    `@0x113150` — a find-or-insert-null `map[name]` (the miss leg
 *    @0x1131c4 inserts value 0 via @0x112ff0 with `str r3=0,[sp,#4]`
 *    @0x1131d4 — so a missing control yields NULL, never a crash), storing
 *    `ldr r2,[r0]` -> [form+member] (@0x1131ba returns node+0x14, the value
 *    slot; 1504 call sites — `xref 0x113150`).
 * 3. THE HANDLERS. After the lookups the same OnConstruct runs a bind loop
 *    (first site @0x12bd42 in cBaseFormTalent): `ldr r0,[r4,#M]; movs r1,#id;
 *    ldr.w r2,[pc,#imm]; ldr r3,[r0]; ldr r2,[r7,r2]; ldr.w r3,[r3,#0x94];
 *    blx r3` — `cflUiElement::SetEventHandler @0x1bb128` via vtbl+0x94
 *    (cflUiElement vtable @0x9343a8 slot +0x94 = 0x1bb129, verified; panel
 *    override @0x1bb15c id1 -> [+0x5c] @0x1bb16a, id7 -> [+0x60] @0x1bb172;
 *    SpriteGroup @0x1bb23c id2 -> [+0x7c] @0x1bb25a, id4 -> [+0x80]
 *    @0x1bb24a; base id3 -> [+0x10] @0x1bb130; mask
 *    `updateHandlerMask @0x1bb108` sets bit 1<<id at [el+0x2c]).
 *    The handler VALUE comes from `ldr r2,[r7,r2]` where r7 = 0x93FB9C
 *    (`ldr.w r7,[pc,#0xbac]` @0x12b048 + `add r7,pc` @0x12b05a` for Talent;
 *    the same 0x814b3e literal in every binder) — a slot in the GLOBAL stub
 *    pointer table T @0x93c888 (447 entries, stride 4) whose values are the
 *    12-byte generated thunks of the arena 0x10f365..0x11084d (stride 0xc).
 *    Each thunk adapts the C signature into a form-vtable slot — e.g.
 *    `cBaseFormTalent___sgYesBut0__OnAction @0x11000c`: `ldr r3,[r0]; ldr.w
 *    r3,[r3,#0x154]; blx r3` — so the derived class (`Talent`, vtable
 *    @0x92ed98) overrides it with the real handler. The THUNK SYMBOL NAME
 *    embeds the member and the event kind: `cBaseFormTalent___sgYesBut0__OnAction`
 *    = member `_sgYesBut0`, kind OnAction. Event ids, read off the stub
 *    kinds: {1:OnKeypress, 2:OnAction, 3:OnDraw, 4:OnSpriteEnd, 6:OnProcess}.
 *    Trap #2 honoured: the stubs' only references are T + PLT-style veneers
 *    @0xfe130+ (an 8-byte (0x17, slot) walk is .rel.dyn, R_ARM_RELATIVE —
 *    NOT a handler table), so NO direct bl-site was expected or needed.
 * 4. THE PARENT LINK. `cflUiSpriteGroup::GetLinkedElementName @0x1b852c`
 *    returns pool + [el+0x64] (the SpriteGroup tail copy
 *    `cflUiSpriteGroup::Construct @0x1bc7e8` `blx memcpy @0x10e1d0`
 *    (this+0x3c, rec, 0x30) @0x1bc7f4-@0x1bc7fc puts rec+0x28 at +0x64 and
 *    rec+0x2c at +0x68 — the latter becomes the std::string at +0x78
 *    @0x1bc800-@0x1bc82e). `cflUiForm::OnConstruct @0x1bf318` calls vtbl+0x54
 *    per element and pairs equal names into the sibling list at [el+0x38]
 *    (@0x1bf374-@0x1bf396 with find @0x1bf2a4 = `_Rb_tree::find`) — the
 *    parent-link graph that names which SpriteGroup hangs under which panel.
 *
 * THE THREE JOINS (the X-screens2 refusals this round retires):
 *  - TALENT cells: form 23 ships 76 named elements (rec+0x10); the yes/no
 *    twins `_sgYesBut0/1` + `_sgNoBut0/1` resolve to members +0x108/+0x144 /
 *    +0x110/+0x148 (lookups @0x12b44a/@0x12b6a2/@0x12b49a/@0x12b6ca) and
 *    bind id2 OnAction (T[270]/T[280]/T[273]/T[282] @0x11000d/0x110085/
 *    0x110031/0x11009d) whose derived bodies pass the verdict byte —
 *    `Talent::_sgYesBut0__OnAction @0x15b45d movs r1,#0`,
 *    `_sgYesBut1 @0x15b445 movs r1,#0`, `_sgNoBut0 @0x15b451 movs r1,#1`,
 *    `_sgNoBut1 @0x15b439 movs r1,#1` -> `Talent::SelectTrueLieBut @0x15b394`
 *    (X settled the args; the NAMES they reach are settled here). Skip
 *    `_sgSkipBut` (member +0xd8, T[267] OnAction) and cancel `_sgCancelBut`
 *    (member +0x128, T[276] OnAction) join the same way.
 *  - KEYPAD cells: form 11 names all 12 digit panels `m_pnlTouch_Key0..9` +
 *    `_KeyStar`/`_KeySharp` at rec+0x10; the base lookups put Key1->+0x100,
 *    Key2->+0x104, ... Key0->+0x128, KeySharp->+0x12c, and
 *    `MiniGame_Keypad::OnConstruct @0x1a8db4` (i) writes the KEY INDEX into
 *    each control's runtime word +0x30 @0x1a8dcc-@0x1a8e26 (0..11 — exactly
 *    the order the base lookups name them) and (ii) binds each cell id 1
 *    (OnKeypress) with fn = [0x93d8e0] = `0x1a9415` — the static thunk
 *    `b.w MiniGame_Keypad::OnKeypress_NumberKey @0x1a9364` (bind sites
 *    @0x1a8e28-@0x1a8ede). Back/Enter come from the base binds T[115]/T[116]
 *    (@0x110f8c9? no — 0x10f8c9/0x10f8d5, members +0x130/+0x134 @0x11734a/
 *    @0x11735e). Cell -> key -> char is fully settled; the digit APPEND rule
 *    stays keypad.js (X), the verdict stays P6-R's.
 *  - COSTUME ARROWS: form 20's same-rect pairs are distinguished BY NAME at
 *    rec+0x10 — @0x1fa8 `m_pnlTouch_Costume_Head_LeftBtn` / @0x1fc8
 *    `..._RightBtn`, @0x2068/@0x2088 Body, @0x2a60/@0x2a80 CharacterList —
 *    and their sprite twins bind id2 OnAction to
 *    `m_sgCostume_Head_LeftBtn__OnAction` (member +0x130, T[217] @0x10fd91)
 *    and `..._RightBtn__OnAction` (member +0x134, T[218] @0x10fd9d), Body
 *    +0x16c/+0x170 T[222]/T[223], CharList +0x1ac/+0x1b0 T[230]/T[231]; the
 *    derived bodies route Left -> `SetAlignTargetValue_PrevItem @0x19e548`
 *    and Right -> `..._NextItem @0x19e560` (X). The character-list TOUCH
 *    panels additionally bind through `CharacterMenu::OnConstruct @0x180f70`
 *    to `CharacterMenu::OnTouchEvt_CharacterList_LeftBtn @0x182710` /
 *    `..._RightBtn @0x182744` (id 1, sites @0x180f96/@0x180faa).
 *    `rop6-ui-cos-arrow-order` is RETIRED: the winner of a pair tap is the
 *    later-drawn cell (reverse z, ChildHitTest @0x1bd131) and its NAME says
 *    which side it is.
 *
 * What stays REFUSED (returned, never thrown, never guessed): the
 * keypad/talent VERDICTs (P6-R's models), the sprite frame-rect hit lane in
 * the field layer, and the derived `UIHelper_ScrollContainer::Init @0x19cb09`
 * runtime children (created at runtime, not in the blob).
 *
 * EVENT ID 7 — SETTLED (job rop6-ui3 §4, this round's re-read):
 * `cflUiPanel::SetEventHandler @0x1bb15c` maps id 1 -> [+0x5c] (@0x1bb168-
 * @0x1bb16a) and id 7 -> [+0x60] (@0x1bb16e-@0x1bb172) — and the id-7 leg
 * immediately CALLS the handler ONCE at bind time: `cbz r2` skip @0x1bb174,
 * arg {sp+0:[&static], sp+4:this, sp+8:id, sp+0xc:0, sp+0x10:0} built
 * @0x1bb176-@0x1bb18c, `r0=[this+0xc]` (form) @0x1bb17a, `blx r6` @0x1bb18e.
 * It is a one-shot INIT callback, not an event stream. NO generated stub
 * carries kind 7: the 447-entry thunk census is exactly 151 OnAction + 194
 * OnDraw + 40 OnKeypress + 8 OnProcess + 54 OnSpriteEnd = 447, and a scan of
 * the whole code range 0x10e400-0x201000 for `movs r1,#7` ahead of a
 * `blx r3` vtbl+0x94 bind finds ZERO sites. The slot is dead code in this
 * build. (Contrast `cflUiSplitContainer::SetEventHandler @0x1bb13c`: id 1 ->
 * [+0x60] @0x1bb140, id 5 -> [+0x5c] @0x1bb148 — the SAME two slots, the
 * INVERSE kind map, and NO immediate call (both legs merge at the mask
 * update @0x1bb14c-@0x1bb152, tail `b.w #0x1bb128` @0x1bb156): slot meanings
 * are per-class, never global.)
 *
 * Pure: no canvas, no DOM, no game-layer import (the UI never resolves
 * anything — it publishes which handler a cell reaches).
 * @module ui/rop6/binder
 */
import { RoP6UiError } from './errors.js';

/** Global generated-handler thunk table (values are THUMB code pointers into
 *  the 12-byte thunk arena 0x10f365..0x11084d; stride 4, 447 entries). */
export const ROP6_STUB_TABLE = Object.freeze({ base: 0x93c888, entries: 447, arenaLo: 0x10f365, arenaHi: 0x11084d });

/** Event ids as the bind loops use them (stub-name kinds, cite per row). */
export const ROP6_UI_EVENT_IDS = Object.freeze({
  1: 'OnKeypress', // e.g. cBaseFormTalent___pnlTText__OnKeypress T[283] @0x1100a9
  2: 'OnAction', // cflUiSpriteGroup::SetEventHandler id2 -> [+0x7c] @0x1bb25a
  3: 'OnDraw', // cflUiElement::SetEventHandler id3 -> [+0x10] @0x1bb130
  4: 'OnSpriteEnd', // cflUiSpriteGroup id4 -> [+0x80] @0x1bb24a
  6: 'OnProcess', // cBaseFormTalent___cusAfterCheck__OnProcess T[295] @0x110139
});

/** The settled id-7 verdict (P6-AP round, header block): a bind-time ONE-SHOT
 *  INIT callback on cflUiPanel — never an event stream, and UNBOUND in this
 *  build (0 stub names of kind 7 in the 447-entry census, 0 bind sites). */
export const ROP6_UI_EVENT_ID7 = Object.freeze({
  kind: 'init-on-bind (panel slot +0x60), dead in this build',
  store: 'cflUiPanel::SetEventHandler @0x1bb16e-@0x1bb172',
  callOnce: '@0x1bb174 (cbz skip) arg build @0x1bb176-@0x1bb18c, blx r6 @0x1bb18e with (form,[arg])',
  census: '447 = 151 OnAction + 194 OnDraw + 40 OnKeypress + 8 OnProcess + 54 OnSpriteEnd; no kind-7 thunk',
  bindSites: 'scan 0x10e400-0x201000, `movs r1,#7` before `blx r3` vtbl+0x94: 0',
  splitMap: 'cflUiSplitContainer::SetEventHandler @0x1bb13c: id1 -> +0x60 @0x1bb140, id5 -> +0x5c @0x1bb148 (inverse, no call)',
});

/** The gameui name pool lives at `0.bin` + u32@+4 (LoadInfo @0x1b4d4e; the
 *  shipped info says 12). */
export const ROP6_UI_POOL_OFF = 12;

function ascii(bytes) {
  let s = '';
  for (let k = 0; k < bytes.length; k += 1) s += String.fromCharCode(bytes[k]);
  return s;
}

function u32(b, at) {
  if (at + 4 > b.length) throw new RoP6UiError('binder-short', `u32 @${at} past ${b.length}`);
  return ((b[at]) | (b[at + 1] << 8) | (b[at + 2] << 16) | (b[at + 3] << 24)) >>> 0;
}

/** Decode one element's OWN name (u32 at formBytes[rec+0x10] -> pool string),
 *  or null when unnamed (-1 / out of pool / non-printable). */
export function rop6UiElementName(formBytes, infoBytes, control) {
  if (control.offset + 0x14 > formBytes.length) return null;
  const off = u32(formBytes, control.offset + 0x10);
  if (off === 0xffffffff) return null;
  const start = ROP6_UI_POOL_OFF + off;
  if (start < ROP6_UI_POOL_OFF || start >= infoBytes.length) return null;
  let z = start;
  while (z < infoBytes.length && infoBytes[z] !== 0) z += 1;
  if (z === start) return null;
  for (let k = start; k < z; k += 1) if (infoBytes[k] < 0x20 || infoBytes[k] > 0x7e) return null;
  return ascii(infoBytes.subarray(start, z));
}

/** Every named element of one shipped form: {name, offset, kind, kindName,
 *  id16, rect (absolute form-frame — the sum of ancestor runtime X/Y, the
 *  walk J-ui §1.4/`formHitAt` use), linkName (rec+0x28 parent-link name,
 *  SpriteGroup only)}. */
export function rop6UiFormElements(formBytes, infoBytes, form) {
  const rows = [];
  const walk = (c, ax, ay) => {
    const x = ax + c.runtimeX;
    const y = ay + c.runtimeY;
    const name = rop6UiElementName(formBytes, infoBytes, c);
    if (name) {
      let linkName = null;
      if (c.kind === 4 && c.offset + 0x2c < formBytes.length) {
        const lo = u32(formBytes, c.offset + 0x28);
        linkName = lo === 0xffffffff ? null : poolAt(infoBytes, lo);
      }
      rows.push({ name, offset: c.offset, kind: c.kind, kindName: c.kindName, id16: c.id16, rect: { x, y, w: c.runtimeW, h: c.runtimeH }, linkName });
    }
    for (const k of c.children) walk(k, x, y);
  };
  for (const c of form.children) walk(c, 0, 0);
  return rows;
}

function poolAt(infoBytes, off) {
  const start = ROP6_UI_POOL_OFF + off;
  if (start >= infoBytes.length) return null;
  let z = start;
  while (z < infoBytes.length && infoBytes[z] !== 0) z += 1;
  return z === start ? null : ascii(infoBytes.subarray(start, z));
}

/* ---------------------------------------------------------------------------
 * The join tables — extracted from the bind/lookup sequences above (probes
 * scratch/rop6-AD/binder4.py; regenerator tests/fixtures/rop6-field/
 * regen-binder.mjs re-derives and diffs them against the bytes every run).
 * Row = { name, member, event, id, bindSite, stub (thunk addr) }.
 * ------------------------------------------------------------------------- */

export const ROP6_TALENT_BINDS = Object.freeze([
  // name, member, event, id, bind site, stub addr (T[i])
  ['_pnlBlackBack', 0xa4, 'OnDraw', 3, 0x12bd42, 0x10ff95],
  ['_sgColorBack', 0xa8, 'OnSpriteEnd', 4, 0x12bd56, 0x10ffa1],
  ['_pnlCutIn', 0xb8, 'OnDraw', 3, 0x12bd6a, 0x10ffad],
  ['_sgText', 0xc8, 'OnSpriteEnd', 4, 0x12bd7e, 0x10ffb9],
  ['_pnlText', 0xcc, 'OnDraw', 3, 0x12bd92, 0x10ffc5],
  ['_sgNameTag', 0xd0, 'OnSpriteEnd', 4, 0x12bda6, 0x10ffd1],
  ['_pnlNameTag', 0xd4, 'OnDraw', 3, 0x12bdba, 0x10ffdd],
  ['_sgSkipBut', 0xd8, 'OnAction', 2, 0x12bdce, 0x10ffe9],
  ['_sgSkipBut', 0xd8, 'OnSpriteEnd', 4, 0x12bde2, 0x10fff5],
  ['_pnlLimitTime', 0x104, 'OnDraw', 3, 0x12bdf6, 0x110001],
  ['_sgYesBut0', 0x108, 'OnAction', 2, 0x12be0a, 0x11000d],
  ['_sgYesBut0', 0x108, 'OnSpriteEnd', 4, 0x12be1e, 0x110019],
  ['_sgTrueInfo', 0x10c, 'OnSpriteEnd', 4, 0x12be32, 0x110025],
  ['_sgNoBut0', 0x110, 'OnAction', 2, 0x12be46, 0x110031],
  ['_sgTalkStopInfo', 0x120, 'OnSpriteEnd', 4, 0x12be5a, 0x11003d],
  ['_pnlTalkStop', 0x124, 'OnDraw', 3, 0x12be6e, 0x110049],
  ['_sgCancelBut', 0x128, 'OnAction', 2, 0x12be82, 0x110055],
  ['_sgCancelBut', 0x128, 'OnSpriteEnd', 4, 0x12be96, 0x110061],
  ['_pnlMonoText', 0x12c, 'OnDraw', 3, 0x12beaa, 0x11006d],
  ['_pnlAttackRed', 0x140, 'OnDraw', 3, 0x12bebe, 0x110079],
  ['_sgYesBut1', 0x144, 'OnAction', 2, 0x12bed2, 0x110085],
  ['_sgYesBut1', 0x144, 'OnSpriteEnd', 4, 0x12bee6, 0x110091],
  ['_sgNoBut1', 0x148, 'OnAction', 2, 0x12befa, 0x11009d],
  ['_pnlTText', 0x14c, 'OnKeypress', 1, 0x12bf0e, 0x1100a9],
  ['_pnlTitleBlackBack', 0x168, 'OnDraw', 3, 0x12bf22, 0x1100b5],
  ['_sgStart', 0x178, 'OnSpriteEnd', 4, 0x12bf36, 0x1100c1],
  ['_pnlTitleText', 0x17c, 'OnDraw', 3, 0x12bf4a, 0x1100cd],
  ['_sgRestart', 0x180, 'OnSpriteEnd', 4, 0x12bf5e, 0x1100d9],
  ['_sprTitleGaugeChg0', 0x190, 'OnSpriteEnd', 4, 0x12bf72, 0x1100e5],
  ['_sprTitleGaugeChg1', 0x19c, 'OnSpriteEnd', 4, 0x12bf86, 0x1100f1],
  ['_sprTitleGaugeChg2', 0x1a8, 'OnSpriteEnd', 4, 0x12bf9a, 0x1100fd],
  ['_sprTitleGaugeChg3', 0x1b4, 'OnSpriteEnd', 4, 0x12bfae, 0x110109],
  ['_sprTitleGaugeChg4', 0x1c0, 'OnSpriteEnd', 4, 0x12bfc2, 0x110115],
  ['_sgSuccess', 0x1c4, 'OnSpriteEnd', 4, 0x12bfd6, 0x110121],
  ['_pnlSuccessText', 0x1c8, 'OnDraw', 3, 0x12bfea, 0x11012d],
  ['_cusAfterCheck', 0x1cc, 'OnProcess', 6, 0x12bffe, 0x110139],
  ['_pnlTAll', 0x1d0, 'OnKeypress', 1, 0x12c012, 0x110145],
].map(([name, member, event, id, bindSite, stub]) => Object.freeze({ name, member, event, id, bindSite, stub })));

/** The four answer twins + skip/cancel, with the verdict byte each passes
 *  (X settled the thunk bodies; the NAMES they reach are settled here). */
/** Each row names the handler-carrying SpriteGroup AND the SHOWN-touchable
 *  panel its rec+0x28 link names (`cflUiForm::OnConstruct @0x1bf318` pairs
 *  them through [el+0x38]; the blob link read here: `_sgYesBut0`.linkName ===
 *  '_pnlTYesBut0' @0x6ac+0x28 = 0x427e into the pool). The finger hits the
 *  panel; the answer byte lives on the sprite's OnAction thunk. */
export const ROP6_TALENT_ANSWER_CELLS = Object.freeze([
  { name: '_sgYesBut0', panel: '_pnlTYesBut0', member: 0x108, answer: 0, lies: false, body: 0x15b45d, cite: 'Talent::_sgYesBut0__OnAction @0x15b45d movs r1,#0; bl SelectTrueLieBut @0x15b394' },
  { name: '_sgYesBut1', panel: '_pnlTYesBut1', member: 0x144, answer: 0, lies: false, body: 0x15b445, cite: 'Talent::_sgYesBut1__OnAction @0x15b445 movs r1,#0' },
  { name: '_sgNoBut0', panel: '_pnlTNoBut0', member: 0x110, answer: 1, lies: true, body: 0x15b451, cite: 'Talent::_sgNoBut0__OnAction @0x15b451 movs r1,#1' },
  { name: '_sgNoBut1', panel: '_pnlTNoBut1', member: 0x148, answer: 1, lies: true, body: 0x15b439, cite: 'Talent::_sgNoBut1__OnAction @0x15b439 movs r1,#1' },
  { name: '_sgSkipBut', panel: '_pnlTSkip', member: 0xd8, answer: null, action: 'skip', body: 0x10ffe9, cite: 'cBaseFormTalent___sgSkipBut__OnAction T[267] @0x10ffe9' },
  { name: '_sgCancelBut', panel: '_pnlTCancelBut', member: 0x128, answer: null, action: 'cancel', body: 0x110055, cite: 'cBaseFormTalent___sgCancelBut__OnAction T[276] @0x110055' },
]);

/** Keypad: name -> key index (the base-lookup member + the derived key store
 *  order @0x1a8dcc-@0x1a8e26 are independent witnesses; members/cites:
 *  `m_pnlTouch_Key1 -> +0x100 -> key 1` etc.). `OnKeypress_NumberKey` thunk
 *  @0x1a9415 = b.w @0x1a9364; slot [0x93d8e0] = 0x1a9415. */
export const ROP6_KEYPAD_CELL_JOIN = Object.freeze([
  { name: 'm_pnlTouch_Key0', member: 0x128, key: 0, char: '0', store: 0x1a8dcc, bindSite: 0x1a8e28 },
  { name: 'm_pnlTouch_Key1', member: 0x100, key: 1, char: '1', store: 0x1a8dd8, bindSite: 0x1a8e34 },
  { name: 'm_pnlTouch_Key2', member: 0x104, key: 2, char: '2', store: 0x1a8dde, bindSite: 0x1a8e44 },
  { name: 'm_pnlTouch_Key3', member: 0x108, key: 3, char: '3', store: 0x1a8de6, bindSite: 0x1a8e54 },
  { name: 'm_pnlTouch_Key4', member: 0x10c, key: 4, char: '4', store: 0x1a8dee, bindSite: 0x1a8e64 },
  { name: 'm_pnlTouch_Key5', member: 0x110, key: 5, char: '5', store: 0x1a8df6, bindSite: 0x1a8e74 },
  { name: 'm_pnlTouch_Key6', member: 0x114, key: 6, char: '6', store: 0x1a8dfe, bindSite: 0x1a8e84 },
  { name: 'm_pnlTouch_Key7', member: 0x118, key: 7, char: '7', store: 0x1a8e06, bindSite: 0x1a8e94 },
  { name: 'm_pnlTouch_Key8', member: 0x11c, key: 8, char: '8', store: 0x1a8e0e, bindSite: 0x1a8ea4 },
  { name: 'm_pnlTouch_Key9', member: 0x120, key: 9, char: '9', store: 0x1a8e16, bindSite: 0x1a8eb4 },
  { name: 'm_pnlTouch_KeyStar', member: 0x124, key: 10, char: '*', store: 0x1a8e1e, bindSite: 0x1a8ec4 },
  { name: 'm_pnlTouch_KeySharp', member: 0x12c, key: 11, char: '#', store: 0x1a8e26, bindSite: 0x1a8ed4 },
]);

export const ROP6_KEYPAD_EXTRA_JOIN = Object.freeze([
  { name: 'm_pnlTouch_KeyBack', member: 0x130, event: 'OnKeypress', id: 1, bindSite: 0x11734a, stub: 0x10f8c9, action: 'back' },
  { name: 'm_pnlTouch_KeyEnter', member: 0x134, event: 'OnKeypress', id: 1, bindSite: 0x11735e, stub: 0x10f8d5, action: 'enter' },
  { name: 'm_sgCancelBtn', member: 0xf8, event: 'OnAction', id: 2, bindSite: 0x117336, stub: 0x10f8bd, action: 'cancel' },
]);

/** Costume arrows (form 20): the same-rect pair cells are distinguished by
 *  their blob name; dir = the derived body's tail call (X). CharList touch
 *  panels bind through `CharacterMenu::OnConstruct @0x180f70` to
 *  `OnTouchEvt_CharacterList_{Left,Right}Btn @0x182710/@0x182744`. */
export const ROP6_COS_ARROW_JOIN = Object.freeze([
  { cell: 'm_pnlTouch_Costume_Head_LeftBtn', cellAt: 0x1fa8, id16: 58, twin: 'm_sgCostume_Head_LeftBtn', twinMember: 0x130, twinStub: 0x10fd91, dir: 'prev', cite: 'CharacterMenu::m_sgCostume_Head_LeftBtn__OnAction @0x180c44 tail bl SetAlignTargetValue_PrevItem @0x19e548' },
  { cell: 'm_pnlTouch_Costume_Head_RightBtn', cellAt: 0x1fc8, id16: 59, twin: 'm_sgCostume_Head_RightBtn', twinMember: 0x134, twinStub: 0x10fd9d, dir: 'next', cite: 'CharacterMenu::m_sgCostume_Head_RightBtn__OnAction @0x180c24 tail bl ..._NextItem @0x19e560' },
  { cell: 'm_pnlTouch_Costume_Body_LeftBtn', cellAt: 0x2068, id16: 61, twin: 'm_sgCostume_Body_LeftBtn', twinMember: 0x16c, twinStub: 0x10fdcd, dir: 'prev', cite: '@0x180c34 -> Prev @0x19e548' },
  { cell: 'm_pnlTouch_Costume_Body_RightBtn', cellAt: 0x2088, id16: 62, twin: 'm_sgCostume_Body_RightBtn', twinMember: 0x170, twinStub: 0x10fdd9, dir: 'next', cite: '@0x180c14 -> Next @0x19e560' },
  { cell: 'm_pnlTouch_CharacterList_LeftBtn', cellAt: 0x2a60, id16: 82, twin: 'm_sgCharacterList_LeftBtn', twinMember: 0x1ac, twinStub: 0x10fe2d, derived: { bindSite: 0x180f96, member: 0x1e8, id: 1, handler: 0x182710 }, dir: 'prev', cite: 'OnTouchEvt_CharacterList_LeftBtn @0x182710 (base stub T[230] @0x10fe2d OnAction)' },
  { cell: 'm_pnlTouch_CharacterList_RightBtn', cellAt: 0x2a80, id16: 83, twin: 'm_sgCharacterList_RightBtn', twinMember: 0x1b0, twinStub: 0x10fe39, derived: { bindSite: 0x180faa, member: 0x1ec, id: 1, handler: 0x182744 }, dir: 'next', cite: 'OnTouchEvt_CharacterList_RightBtn @0x182744 (base stub T[231] @0x10fe39 OnAction)' },
]);

/** Map a joined talent cell name to its verdict byte (never computes any
 *  verdict — it only names which handler the cell reaches). */
export function roP6TalentCellAnswer(name) {
  const row = ROP6_TALENT_ANSWER_CELLS.find((r) => r.name === name);
  return row ? { answer: row.answer, lies: row.lies, action: row.action ?? null, cite: row.cite } : null;
}

/* P6-AZ TALENT MEMBER->NAME JOIN (job P6-AZ §2). All 76
 * `cBaseFormTalent::OnConstruct @0x12b035` lookups (`bl #0x113150`), member
 * order +0xa4..+0x1d0 contiguous — the names match form 23's 76 named
 * elements EXACTLY (blob walk), so every SetState member offset below joins
 * to its panel. Row = { member, name, lookupSite }. */
export const ROP6_TALENT_MEMBERS = Object.freeze([
  { member: 0xa4, name: '_pnlBlackBack', lookupSite: 0x12b05c },
  { member: 0xa8, name: '_sgColorBack', lookupSite: 0x12b08a },
  { member: 0xac, name: '_sgShadow0', lookupSite: 0x12b0b2 },
  { member: 0xb0, name: '_sgShadow1', lookupSite: 0x12b0da },
  { member: 0xb4, name: '_sgShadow2', lookupSite: 0x12b102 },
  { member: 0xb8, name: '_pnlCutIn', lookupSite: 0x12b12a },
  { member: 0xbc, name: '_pnlCutInPos0', lookupSite: 0x12b152 },
  { member: 0xc0, name: '_pnlCutInPos1', lookupSite: 0x12b17a },
  { member: 0xc4, name: '_pnlCutInPos2', lookupSite: 0x12b1a2 },
  { member: 0xc8, name: '_sgText', lookupSite: 0x12b1ca },
  { member: 0xcc, name: '_pnlText', lookupSite: 0x12b1f2 },
  { member: 0xd0, name: '_sgNameTag', lookupSite: 0x12b21a },
  { member: 0xd4, name: '_pnlNameTag', lookupSite: 0x12b242 },
  { member: 0xd8, name: '_sgSkipBut', lookupSite: 0x12b26a },
  { member: 0xdc, name: '_sgGaugeEmpty0', lookupSite: 0x12b292 },
  { member: 0xe0, name: '_sgGaugeFull0', lookupSite: 0x12b2ba },
  { member: 0xe4, name: '_sgGaugeEmpty1', lookupSite: 0x12b2e2 },
  { member: 0xe8, name: '_sgGaugeFull1', lookupSite: 0x12b30a },
  { member: 0xec, name: '_sgGaugeEmpty2', lookupSite: 0x12b332 },
  { member: 0xf0, name: '_sgGaugeFull2', lookupSite: 0x12b35a },
  { member: 0xf4, name: '_sgGaugeEmpty3', lookupSite: 0x12b382 },
  { member: 0xf8, name: '_sgGaugeFull3', lookupSite: 0x12b3aa },
  { member: 0xfc, name: '_sgGaugeEmpty4', lookupSite: 0x12b3d2 },
  { member: 0x100, name: '_sgGaugeFull4', lookupSite: 0x12b3fa },
  { member: 0x104, name: '_pnlLimitTime', lookupSite: 0x12b422 },
  { member: 0x108, name: '_sgYesBut0', lookupSite: 0x12b44a },
  { member: 0x10c, name: '_sgTrueInfo', lookupSite: 0x12b472 },
  { member: 0x110, name: '_sgNoBut0', lookupSite: 0x12b49a },
  { member: 0x114, name: '_sgLieInfo', lookupSite: 0x12b4c2 },
  { member: 0x118, name: '_sgTalkStopEff', lookupSite: 0x12b4ea },
  { member: 0x11c, name: '_sgTalkStopEffArrow', lookupSite: 0x12b512 },
  { member: 0x120, name: '_sgTalkStopInfo', lookupSite: 0x12b53a },
  { member: 0x124, name: '_pnlTalkStop', lookupSite: 0x12b562 },
  { member: 0x128, name: '_sgCancelBut', lookupSite: 0x12b58a },
  { member: 0x12c, name: '_pnlMonoText', lookupSite: 0x12b5b2 },
  { member: 0x130, name: '_pnlMono0', lookupSite: 0x12b5da },
  { member: 0x134, name: '_pnlMono1', lookupSite: 0x12b602 },
  { member: 0x138, name: '_pnlMono2', lookupSite: 0x12b62a },
  { member: 0x13c, name: '_pnlMono3', lookupSite: 0x12b652 },
  { member: 0x140, name: '_pnlAttackRed', lookupSite: 0x12b67a },
  { member: 0x144, name: '_sgYesBut1', lookupSite: 0x12b6a2 },
  { member: 0x148, name: '_sgNoBut1', lookupSite: 0x12b6ca },
  { member: 0x14c, name: '_pnlTText', lookupSite: 0x12b6f2 },
  { member: 0x150, name: '_pnlTSkip', lookupSite: 0x12b71a },
  { member: 0x154, name: '_pnlTYesBut0', lookupSite: 0x12b742 },
  { member: 0x158, name: '_pnlTNoBut0', lookupSite: 0x12b76a },
  { member: 0x15c, name: '_pnlTCancelBut', lookupSite: 0x12b792 },
  { member: 0x160, name: '_pnlTYesBut1', lookupSite: 0x12b7ba },
  { member: 0x164, name: '_pnlTNoBut1', lookupSite: 0x12b7e2 },
  { member: 0x168, name: '_pnlTitleBlackBack', lookupSite: 0x12b80a },
  { member: 0x16c, name: '_sgBotLight', lookupSite: 0x12b832 },
  { member: 0x170, name: '_sgBotBack', lookupSite: 0x12b85a },
  { member: 0x174, name: '_sgUpBack', lookupSite: 0x12b882 },
  { member: 0x178, name: '_sgStart', lookupSite: 0x12b8aa },
  { member: 0x17c, name: '_pnlTitleText', lookupSite: 0x12b8d2 },
  { member: 0x180, name: '_sgRestart', lookupSite: 0x12b8f8 },
  { member: 0x184, name: '_sgRestartInfo', lookupSite: 0x12b91e },
  { member: 0x188, name: '_sgTitleGaugeEmpty0', lookupSite: 0x12b944 },
  { member: 0x18c, name: '_sgTitleGaugeFull0', lookupSite: 0x12b96a },
  { member: 0x190, name: '_sprTitleGaugeChg0', lookupSite: 0x12b990 },
  { member: 0x194, name: '_sgTitleGaugeEmpty1', lookupSite: 0x12b9b6 },
  { member: 0x198, name: '_sgTitleGaugeFull1', lookupSite: 0x12b9dc },
  { member: 0x19c, name: '_sprTitleGaugeChg1', lookupSite: 0x12ba02 },
  { member: 0x1a0, name: '_sgTitleGaugeEmpty2', lookupSite: 0x12ba28 },
  { member: 0x1a4, name: '_sgTitleGaugeFull2', lookupSite: 0x12ba4e },
  { member: 0x1a8, name: '_sprTitleGaugeChg2', lookupSite: 0x12ba74 },
  { member: 0x1ac, name: '_sgTitleGaugeEmpty3', lookupSite: 0x12ba9a },
  { member: 0x1b0, name: '_sgTitleGaugeFull3', lookupSite: 0x12bac0 },
  { member: 0x1b4, name: '_sprTitleGaugeChg3', lookupSite: 0x12bae6 },
  { member: 0x1b8, name: '_sgTitleGaugeEmpty4', lookupSite: 0x12bb0c },
  { member: 0x1bc, name: '_sgTitleGaugeFull4', lookupSite: 0x12bb32 },
  { member: 0x1c0, name: '_sprTitleGaugeChg4', lookupSite: 0x12bb58 },
  { member: 0x1c4, name: '_sgSuccess', lookupSite: 0x12bb7e },
  { member: 0x1c8, name: '_pnlSuccessText', lookupSite: 0x12bba4 },
  { member: 0x1cc, name: '_cusAfterCheck', lookupSite: 0x12bbca },
  { member: 0x1d0, name: '_pnlTAll', lookupSite: 0x12bd2c },
]);

/* P6-AZ TALENT PER-STAGE SHOW SETS (job P6-AZ §2; cites corrected per gate
 * P6-AV5 D5). `Talent::SetState @0x15b5c4` head: `_pnlTAll` shown iff new==0
 * or new==8 (@0x15b5f2-@0x15b60a), hidden otherwise; old==17 path hides TAll
 * and runs the 19-leg (@0x15b642). tbh @0x15b614 (table @0x15b618, 20
 * halfwords): 0->@0x15b85c, 1/13/14/18->@0x15b67e (store only), 2->@0x15b678
 * ([0x264]=10), 3->@0x15b80e, 4/16->@0x15b7b6, 5->@0x15b7ae, 6/8->@0x15b74c,
 * 7->@0x15b6fe, 9->@0x15b6f6, 10->@0x15b6dc, 11->@0x15b6ca, 12->@0x15b6be,
 * 15->@0x15b684, 17 tbh-dead (intercept @0x15b650), 19->@0x15b8c4. Helpers:
 * SetStartPnl(b) @0x15a818 (kind=s8[sing+4]: 0 Start/TitleText, 1
 * Restart/RestartInfo, 2 Success/SuccessText; b==1 Shows at
 * @0x15a8b2/@0x15a89c/@0x15a8bc; kind-1 b==0 ChangeStates the text, no
 * Show — the text-Show note holds only for kinds 0/2);
 * HideTextUI @0x15aa74 (hide _pnlText/_pnlNameTag @0x15aa7c/@0x15aa9c);
 * SetGauge(1) @0x15aac8 (per i: level=s8[sing+5]>i ? Full(1)+Empty(0) :
 * Full(0)+Empty(1) @0x15aae6-@0x15ab12; arrays +0x224 Empty / +0x238 Full
 * from OnConstruct @0x15c1f8-@0x15c27a); SetShadow(1) @0x15ab44 (per i:
 * count=s8[sing+8]>i shows @0x15ab7c; array +0x210 from OnConstruct
 * @0x15c1dc-@0x15c24e); SetGauge(0)/SetShadow(0) ChangeState(2) only, NO
 * Show. SetAttack @0x15ac58 / StopVoice @0x15ad1c / SetMonoState @0x15b2ac /
 * CloseAllMono @0x15b36c = NO Show (data/audio only). LoadMono @0x15af94
 * shows _pnlMonoText @0x15af9c. CORRECTION to AX-ui4 §3: state 5 calls ONLY
 * StopVoice (@0x15b7ae-@0x15b7b4) — the SetGauge/SetShadow calls at
 * @0x15b7ba/@0x15b7c2 belong to STATE 4.
 * `show`/`hide` name the PANELS the leg Shows (ChangeState-only effects are
 * visuals, not visibility, and are cited in `cite`). `answerPair` (state 7)
 * = the [0x25c]/[0x260] pointers: SHOWN by state 7 @0x15b6fe, read by
 * SelectTrueLieBut @0x15b3a2/@0x15b3ba/@0x15b414 — WRITER SETTLED (gate D1):
 * `Talent::SetSelect(s8) @0x15b4b8` (sole writer: the only str to
 * 0x25c/0x260 in 0x159000-0x15e000, at @0x15b4c2/@0x15b4c6/@0x15b4d4/
 * @0x15b4d8): s8==0 (cbz @0x15b4b8) -> But0 sprites +0x108/+0x110
 * (@0x15b4cc-@0x15b4d8), else But1 +0x144/+0x148 (@0x15b4ba-@0x15b4c6);
 * sole caller `EventTalent::SetSelect @0x15c7c0` (1 xref; it then fires
 * SetState(7) @0x15c7cc), whose own sole caller is op145's case
 * (@0x149a22 -> @0x15c784) passing s16(op u16@+8) in r1 — the pair bit is
 * op145's first-operand low byte (H-AZ2). See ROP6_TALENT_PAIR. */
export const ROP6_TALENT_STATE_SHOW = Object.freeze([
  { state: 0, leg: 0x15b85c, tall: 1, show: ['_pnlTitleBlackBack', '_sgBotLight', '_sgBotBack', '_sgUpBack'], hide: [], helper: 'SetTitleGauge @0x15a7dc if kind==1 (bl @0x15b8f8 via @0x15b8f6); SetStartPnl(1) (bl @0x15b8ae)', cite: 'Show TitleBlackBack/BotLight/BotBack/UpBack @0x15b868-@0x15b89a' },
  { state: 1, leg: 0x15b67e, tall: 0, show: [], hide: [], helper: null, cite: 'store [0x274] only @0x15b678-@0x15b67e' },
  { state: 2, leg: 0x15b678, tall: 0, show: [], hide: [], helper: null, cite: '[0x264]=10 @0x15b67a + store' },
  { state: 3, leg: 0x15b80e, tall: 0, show: [], hide: [], helper: 'SetStartPnl(0) @0x15b812 (shows the kind text panel for kinds 0/2; kind-1 ChangeStates); ChangeState BotLight/BotBack/UpBack(2) @0x15b81a-@0x15b83c + title-gauge Empty/Full(2) if visible @0x15b8b4/@0x15b8bc', cite: 'no direct Show except via SetStartPnl(0)' },
  { state: 4, leg: 0x15b7b6, tall: 0, show: ['_pnlBlackBack', '_sgColorBack', '_sgCancelBut'], hide: ['_pnlTitleText', '_pnlTitleBlackBack'], helper: 'SetGauge(1) @0x15b7ba + SetShadow(1) @0x15b7c2; if ColorBack visible: tail QuitGameStart @0x15bc54 (@0x15b8ca, does NOT store [0x274]) instead of the inline Shows', cite: 'Show TitleText/TitleBlackBack(0) + BlackBack/ColorBack/CancelBut(1) @0x15b7d2-@0x15b806' },
  { state: 5, leg: 0x15b7ae, tall: 0, show: [], hide: [], helper: 'StopVoice @0x15ad1c (audio only — NO Show; AX §3 listed SetGauge/SetShadow here in error)', cite: 'bl @0x15b7b2 then store-return @0x15b7b4' },
  { state: 6, leg: 0x15b74c, tall: 0, show: ['_sgNameTag', '_sgText', '_pnlTText', '_sgSkipBut'], hide: [], helper: 'NameTag(1) iff s16[sing+0x1a]!=-1 @0x15b756; Text(1) +PlayVoice iff visible @0x15b778/@0x15b8dc; TText(1) @0x15b780; Skip(1) iff u8[sing+0x28]!=0 @0x15b8e8', cite: 'shows are conditional (host inputs); unconditional core = Text+TText' },
  { state: 7, leg: 0x15b6fe, tall: 0, show: ['+0x25c', '+0x260'], hide: ['_sgSkipBut'], helper: 'TrueInfo+LieInfo(1) iff GetTalentSound(0x10)==0 @0x15b730; +0x25c/+0x260 = current answer pair per ROP6_TALENT_PAIR (SetSelect @0x15b4b8: s8==0 -> But0, else But1)', cite: 'Show [0x25c]/[0x260](1) @0x15b706/@0x15b710; Show Skip(0) @0x15b71c', answerPair: true },
  { state: 8, leg: 0x15b74c, tall: 1, show: ['_sgNameTag', '_sgText', '_pnlTText', '_sgSkipBut'], hide: [], helper: 'same leg as 6 + [0x277]=0,[0x276]=0 @0x15b7a0 (clears the drag arm)', cite: 'shared leg @0x15b74c; TAll shown by the head rule (new==8)' },
  { state: 9, leg: 0x15b6f6, tall: 0, show: [], hide: ['_pnlText', '_pnlNameTag'], helper: 'HideTextUI @0x15aa74', cite: 'bl @0x15b6fa' },
  { state: 10, leg: 0x15b6dc, tall: 0, show: ['_pnlAttackRed'], hide: [], helper: 'SetAttack @0x15ac58 (data only — NO Show)', cite: '[0x264]=10 @0x15b6e0; Show AttackRed(1) @0x15b6ec' },
  { state: 11, leg: 0x15b6ca, tall: 0, show: ['_pnlMonoText'], hide: [], helper: 'LoadMono @0x15af94 (shows MonoText) + SetMonoState(r7,1) (no Show)', cite: 'bl LoadMono @0x15b6d0' },
  { state: 12, leg: 0x15b6be, tall: 0, show: [], hide: [], helper: 'SetMonoState(r7,3) (no Show)', cite: 'bl @0x15b6c2 then store-return' },
  { state: 13, leg: 0x15b67e, tall: 0, show: [], hide: [], helper: null, cite: 'store only (shared leg with 1)' },
  { state: 14, leg: 0x15b67e, tall: 0, show: [], hide: [], helper: null, cite: 'store only (shared leg with 1)' },
  { state: 15, leg: 0x15b684, tall: 0, show: [], hide: ['_pnlText', '_pnlNameTag'], helper: 'HideTextUI @0x15b688 + SetGauge(0) @0x15b68c + SetShadow(0) @0x15b690 (ChangeState-only) + CloseAllMono @0x15b6a8 (UNCONDITIONAL, both legs converge @0x15b6a6; no Show) + CancelBut ChangeState(2) (cond @0x15b6b2)', cite: 'Show effects = HideTextUI only' },
  { state: 16, leg: 0x15b7b6, tall: 0, show: ['_pnlBlackBack', '_sgColorBack', '_sgCancelBut'], hide: ['_pnlTitleText', '_pnlTitleBlackBack'], helper: 'shared leg with 4 (SetGauge(1)+SetShadow(1)+inline/QuitGameStart)', cite: 'tbh entry 16 -> @0x15b7b6' },
  { state: 17, leg: 0x15b650, tall: 0, show: [], hide: ['_sgCancelBut'], helper: 'intercept (tbh entry dead): CancelBut visible -> run 15-leg (stores 17); else Show CancelBut(0) + bl #0x1be43c + store -1, WITHOUT storing [0x274] @0x15b65a-@0x15b676', cite: 'TAll hidden by head (new==17); [0x274] store skipped on the hidden leg' },
  { state: 18, leg: 0x15b67e, tall: 0, show: [], hide: [], helper: null, cite: 'store only (shared leg with 1)' },
  { state: 19, leg: 0x15b8c4, tall: 0, show: [], hide: ['_sgCancelBut'], helper: 'Show CancelBut(0) + bl #0x1be43c + store -1, WITHOUT storing [0x274] (shared tail with 17-hidden @0x15b65a)', cite: 'TAll hidden by head (new==19); old==17 head path also lands here (@0x15b642)' },
]);

/* P6-AZ TALENT ANSWER-PAIR SELECT (gate P6-AV5 D1 — retires
 * `rop6-ui-talent-answerpair-unmapped`). `Talent::SetSelect(s8) @0x15b4b8`
 * is the SOLE writer of [0x25c]/[0x260] (only str to either offset in
 * 0x159000-0x15e000, at @0x15b4c2/@0x15b4c6/@0x15b4d4/@0x15b4d8): `cbz r1`
 * @0x15b4b8 sends s8==0 to the But0 leg (@0x15b4cc: [0x25c]=[0x108]
 * _sgYesBut0, [0x260]=[0x110] _sgNoBut0) and nonzero to the But1 leg
 * (@0x15b4ba: [0x25c]=[0x144] _sgYesBut1, [0x260]=[0x148] _sgNoBut1).
 * Sole caller `EventTalent::SetSelect @0x15c7c0` (1 xref of @0x15b4b8),
 * which then fires SetState(7) @0x15c7cc; its own sole caller is op145
 * SetSelect's case (@0x149a22 -> @0x15c784, 1 xref of @0x15c784) passing
 * s16(op u16@+8) in r1 (untouched through @0x15c7c0). So the pair bit is
 * op145's first-operand low byte: 0 -> But0, nonzero -> But1 (H-AZ2: the
 * loop publishes it; finger takes it as `talentPair`). Each row joins the
 * shown SPRITES to their touch PANELS (ROP6_TALENT_ANSWER_CELLS links). */
export const ROP6_TALENT_PAIR = Object.freeze([
  { pair: 0, sprites: Object.freeze(['_sgYesBut0', '_sgNoBut0']), spriteMembers: Object.freeze([0x108, 0x110]), panels: Object.freeze(['_pnlTYesBut0', '_pnlTNoBut0']), cite: 's8==0 leg @0x15b4cc-@0x15b4d8' },
  { pair: 1, sprites: Object.freeze(['_sgYesBut1', '_sgNoBut1']), spriteMembers: Object.freeze([0x144, 0x148]), panels: Object.freeze(['_pnlTYesBut1', '_pnlTNoBut1']), cite: 'nonzero leg @0x15b4ba-@0x15b4c6 (cbz @0x15b4b8)' },
]);

/** Map a keypad cell name to its key/char (null = not a digit cell). */
export function roP6KeypadCellKey(name) {
  const row = ROP6_KEYPAD_CELL_JOIN.find((r) => r.name === name);
  return row ? { key: row.key, char: row.char, member: row.member } : null;
}
