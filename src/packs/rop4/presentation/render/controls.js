// @ts-check
/* GAME-PACK 4 (RoP4) on-screen controls: menu button, skip button and the rest.
 *
 * Native source (all `libroomofprey4.arm32`; every address pins a claim):
 *
 * LAYOUT STRUCT (reversed, data-driven — values live in UI scene data, the
 * SHAPE lives in code). Collision rect for component (comp, state):
 * - `UI_GetComponentCollisionX/Y/W/H 0x4914c/0x49148/0x49144/0x49140`
 *   (BaseFrame veneers) -> `UICore::getComponentSize*` trampolines
 *   `0xce6c0/0xce6b8/0xce6b0/0xce6a8` -> `UIInterpreter::Event_GetComponent
 *   Collision{X 0xd06c8, Y 0xd0734, W 0xd07a0, H 0xd07d0}`.
 * - Page table: `[[ui+0x110]+0x40][0]` (`0xd06d4/0xd06e0`), page selected by
 *   `[ui+0x88]`, page-entry STRIDE 36 (`mov r4,#0x24 0xd06dc`, `mla 0xd06e8`).
 * - Component array: `[page+0x18]` (`0xd06ec`), entry STRIDE 64
 *   (`add r1,r0,r1,lsl #6 0xd06f0`).
 * - Entry fields: `+0x14` u16 baseX (`ldrh 0xd06fc`), `+0x16` u16 baseY
 *   (Y getter `+0x16 0xd0764`), `+0x18` u8 X-scale (`ldrb 0xd06f4`),
 *   `+0x19` u8 Y-scale, `+0x20` ptr to state cells (`ldr 0xd06f8`).
 * - State cell STRIDE 8 (`r2<<3 0xd06e4`, `+r2,lsl #3` in W/H getters):
 *   `+0` s16 dx (`ldrh 0xd0704`), `+2` s16 dy, `+4` s16 W (`ldrsh 0xd07c8`),
 *   `+6` s16 H (`ldrsh 0xd07f8`). X = baseX + dx + scale adjust.
 * - Hit test: `Touch_IsInRegion 0x97e24` is an INCLUSIVE AABB
 *   (`x>=rx && x<=rx+rw && y>=ry && y<=ry+rh`; see `touchInRegion4`).
 * - Count bound: `UI_GetComponentSize 0x49118` (veneer `-> 0xd0800`).
 * Because every rect VALUE is UI-scene data (no immediates in code), all
 * concrete rects below are named UNKNOWNs. The ids, gates and actions are
 * exact.
 *
 * THE BUTTON THAT REACHES MovieSkip/StopSkip:
 * `EventMgr::onReleasedComponent 0x86480` (r1 = component, r2 = state):
 * - Scene gate: `UI_GetSceneIndex 0x49668`; scene 1 (`cmp 0x864e4`) maps
 *   skip->comp `0xe`, menu->comp `0x1a` (`moveq 0x864e8-0x864ec`); scene 2
 *   (`cmp #2 0x86504`) maps skip->`0x11`, menu->`0x15` (`0x86508-0x86514`).
 * - comp == skip id -> `KeyReleased(0x40000)` (`mov r1,#0x40000 0x8669c`,
 *   `bl KeyReleased 0x866a0`): the skip button SYNTHESIZES the skip key.
 * - comp == menu id (and `[evmgr+#0x7c4] > 0 0x86528-0x86534`) ->
 *   `GotoCharacterMenu 0x80428` (`bl 0x866b0`): the menu button.
 * - RouteSelect (movie op `0x29 0x86644`): comps `0x14/0x15/0x16` ->
 *   `KeyPressRouteSel(8/4/0x10)` (`0x8664c-0x866e8`, `KeyRouteSel 0x82dd4`).
 * - Select-box ops (`0x68-0x6b`): the PARKED op selects the comp —
 *   op68->`0x10`, op69->`0x0f` (`0x866c4`), op6a->`0x12/0x11` on
 *   `[evmgr+0x741]` (`0x866cc-0x866dc`), op6b->`0x10/0x0f` on `[0x741]`
 *   (`0x866b8-0x866c0`); scene-1 comp `0x16` confirms via
 *   `KeyReleased(0x10)` (`0x86614-0x86624`). The `0x10` arm -> select
 *   sound `0x66a` + `Menu::SetCurSel/GetCurSel 0xab6fc/0xab740` +
 *   `SetSelectSelMot 0x7f87c` (`0x8658c-0x865fc`).
 * - Minigame frame (`[evmgr+#0xf4] == 1 0x864cc`) -> `MiniGame::
 *   onReleasedComponent 0xafbb8` (`0x86600-0x86610`).
 * - QTE frame (`[evmgr+#0xba] != 0`) -> `QTE::Touch_Proc 0xc5154`
 *   (tail `0x891a0-0x891a8` from `EventMgr::Touch_Proc 0x89124`).
 *
 * SKIP ARMING: `onFunction 0x8add8` calls `SetDefSkip 0x7f4ec` for EVERY
 * opcode (`bl 0x8adf4`, after parking op at `[evmgr+#0xc8] 0x8ade8`); battle
 * UI setup also calls it (`bl 0x83524`). SetDefSkip toggles component
 * Action/Single states (`UI_SetComponentAction 0x492e4`,
 * `UI_SetComponentSingle 0x49584`) keyed on the parked movie op — e.g. the
 * `op-0x68 <= 3` select-box branch `0x7f62c-0x7f63c` — and exits through
 * `SetNonKeyFrm 0x7e8f4`. `SetSkipButOutMot 0x7e900` is a 4-byte stub.
 *
 * Pure mapping: no DOM, no VM import. Rect VALUES are data (UNKNOWN here);
 * everything else is code-pinned.
 *
 * UI-SCENE BLOB (values decoded — see UISCENE_BLOB_ROP4 + uiscene.md):
 * record df1882_0 (manifest index 980, 19718 bytes, sha256 pinned in the
 * fixture), parsed by `UIData::load 0xcee3c`; 27/27 scenes, 685/685
 * components, 472/472 frames, 0 subs, exact-EOF. Runtime rect for
 * (comp, state): X = baseX + dx + wp*scaleW/100, Y = baseY + dy +
 * hp*scaleH/100 (K = round(2^37/100) = 0x51EB851F 0xd0730 exact),
 * W/H = frame w/h; scaleW/H = s16 [[ui+0x110]+8/+0xa] (400/240).
 * Fully-pinned controls below carry concrete rects + wire art ids;
 * the rest keep their named UNKNOWNs with the reason inline.
 */

/* Pack geometry (landscape; cursor clamps reference runtime bgW/H). */
export const SCREEN_ROP4 = Object.freeze({ w: 400, h: 240 });

/* Named UNKNOWN rects: reversed ids, unreversed values. */
export const UNKNOWN_RECT_ROP4 = Object.freeze({
  skipButton: 'UNKNOWN_SKIP_BUTTON_RECT',
  menuButton: 'UNKNOWN_MENU_BUTTON_RECT',
  submenuCell: 'UNKNOWN_SUBMENU_CELL_RECT',
  menuLockPopup: 'UNKNOWN_MENULOCK_POPUP_RECT',
  collectPopup: 'UNKNOWN_COLLECT_POPUP_RECT',
  inventoryCell: 'UNKNOWN_INVENTORY_CELL_RECT',
  keywordCell: 'UNKNOWN_KEYWORD_CELL_RECT',
  qteHotspot: 'UNKNOWN_QTE_HOTSPOT_RECT',
  selectBox: 'UNKNOWN_SELECT_BOX_RECT',
  routeSelect: 'UNKNOWN_ROUTESELECT_RECT',
  staffRoll: 'UNKNOWN_STAFF_ROLL_RECT',
  titleTouch: 'UNKNOWN_TITLE_TOUCH_RECT',
  optionTouch: 'UNKNOWN_OPTION_TOUCH_RECT',
  minigameTouch: 'UNKNOWN_MINIGAME_TOUCH_RECT',
  submenuArt: 'UNKNOWN_SUBMENU_ART_ID',
  skipArt: 'UNKNOWN_SKIP_BUTTON_ART_ID',
  menuArt: 'UNKNOWN_MENU_BUTTON_ART_ID',
});

/* The reversed component-collision layout struct (shape exact, values data). */
export const LAYOUT_STRUCT_ROP4 = Object.freeze({
  pageTable: Object.freeze({
    path: '[[ui+0x110]+0x40][0]',
    pageIndex: 'ui+0x88',
    pageStride: 36,
    addrs: Object.freeze({ loadRoot: 0xd06c8, loadTable: 0xd06d4, loadBase: 0xd06e0, stride: 0xd06dc, pageMla: 0xd06e8 }),
  }),
  componentEntry: Object.freeze({
    arrayAt: 'page+0x18',
    stride: 64,
    fields: Object.freeze({
      baseX: Object.freeze({ offset: 0x14, type: 'u16', addr: 0xd06fc }),
      baseY: Object.freeze({ offset: 0x16, type: 'u16', addr: 0xd0764 }),
      scaleX: Object.freeze({ offset: 0x18, type: 'u8', addr: 0xd06f4 }),
      scaleY: Object.freeze({ offset: 0x19, type: 'u8', addr: 0xd075c }),
      stateCells: Object.freeze({ offset: 0x20, type: 'ptr', addr: 0xd06f8 }),
    }),
    addr: 0xd06f0,
  }),
  stateCell: Object.freeze({
    stride: 8,
    fields: Object.freeze({
      dx: Object.freeze({ offset: 0, type: 's16', addr: 0xd0704 }),
      dy: Object.freeze({ offset: 2, type: 's16', addr: 0xd076c }),
      w: Object.freeze({ offset: 4, type: 's16', addr: 0xd07c8 }),
      h: Object.freeze({ offset: 6, type: 's16', addr: 0xd07f8 }),
    }),
  }),
  getters: Object.freeze({ x: 0xd06c8, y: 0xd0734, w: 0xd07a0, h: 0xd07d0 }),
  veneers: Object.freeze({ x: 0x4914c, y: 0x49148, w: 0x49144, h: 0x49140, size: 0x49118 }),
  hitTest: 0x97e24,
  scales: Object.freeze({ w: 0xd06dc, h: 0xd0748, fixedK: 0xd0730 }),
});

/*
 * The UI-scene blob the rect/art VALUES live in (decoded — uiscene.md).
 * Record df1882_0 (manifest index 980, 19718 bytes); walk 27/27 scenes,
 * 685/685 components, 472/472 frames, 0 subs, exact-EOF. Wire framing per
 * `UIData::load 0xcee3c` (s16 reader `getFromBuffer 0xcea50`):
 * header u8-namelen 0xcee44 / u8 sceneCount 0xcee98 (0x1b at file+0x11);
 * per scene u8-namelen 0xceecc / u8 flag->[+0x14] 0xceef4 /
 * u8 compCount 0xcef04; per comp name 0xcef34 / s16 x->[+0x14] 0xcef58 /
 * s16 y->[+0x16] 0xcef68 / u8 wp->[+0x18] 0xcef78 / u8 hp->[+0x19]
 * 0xcef88 / u8 artId->[+0x1a] 0xcef98 / u8 action->[+0x1c] 0xcefa8 /
 * u8 frames 0xcefac / 8B frames 0xcefe0-0xcf004 / u8 subs 0xcf02c.
 * Runtime rect = (baseX + dx + wp*scaleW/100, baseY + dy + hp*scaleH/100,
 * frameW, frameH); rects below are measured at scaleW/H = 400/240.
 */
export const UISCENE_BLOB_ROP4 = Object.freeze({
  record: 'df1882_0',
  recordIndex: 980,
  recordSize: 19718,
  recordSha256: '06b10d66c95924d86d0e7ed0c36b822c4ece1e414782a01249fb6baee1c34d42',
  walk: Object.freeze({ scenes: 27, components: 685, frames: 472, subs: 0 }),
  loader: 0xcee3c,
  fixture: 'tests/fixtures/rop4-controls/uiscene.json',
});

/*
 * `Touch_IsInRegion 0x97e24`: inclusive AABB.
 * (x>=rx && x<=rx+rw && y>=ry && y<=ry+rh; `0x97e28-0x97e74`.)
 */
/**
 * @param {any} x
 * @param {any} y
 * @param {any} rx
 * @param {any} ry
 * @param {any} rw
 * @param {any} rh
 */
export function touchInRegion4(x, y, rx, ry, rw, rh) {
  return x >= rx && x <= rx + rw && y >= ry && y <= ry + rh;
}

/* Skip/menu component ids by UI scene (`onReleasedComponent 0x86480`). */
export const SCENE_BUTTONS_ROP4 = Object.freeze({
  scene1: Object.freeze({ skipComp: 0x0e, menuComp: 0x1a }),
  scene2: Object.freeze({ skipComp: 0x11, menuComp: 0x15 }),
  other: Object.freeze({ skipComp: 0x00, menuComp: 0x00 }),
  menuGateOffset: 0x7c4,
  addrs: Object.freeze({
    onReleasedComponent: 0x86480,
    sceneCheck1: 0x864e4,
    sceneCheck2: 0x86504,
    skipArm: 0x86698,
    skipKeySynth: 0x8669c,
    menuArm: 0x866ac,
    gotoCharacterMenu: 0x80428,
  }),
});

/* Key bits the engine actually tests (word-scan + handler pinned). */
export const KEY_ROP4 = Object.freeze({
  skipBit: 0x40000,
  cancelBit: 0x80000,
  okBits: Object.freeze([0x10, 0x1000]),
  dirBits: Object.freeze([1, 2, 4, 8, 0x200, 0x800, 0x2000, 0x8000]),
  addrs: Object.freeze({
    skipArm: 0x86310,
    skipSynth: 0x8669c,
    isCancelKey: 0xabccc,
    menuFrameCancel: 0xabe80,
    isOkKey: 0x93dcc,
    isDirectionKey: 0x93d8c,
  }),
});

/*
 * MovieSkip arm per parked movie opcode (dispatch `cmp #0x75 0x8676c`,
 * table base `0x86778`, 118 entries; decoded from slot words).
 * Arm semantics (all inside `MovieSkip 0x86758`, returns 1 = skip takes):
 * - 'release': unconditional release (`0x86968`).
 * - 'refuse': return 0, skip denied (`0x8697c`).
 * - 'camera': release iff Camera proc returns 0 (`0x86950`, via `0xa79c4`).
 * - 'camera2': release iff second Camera proc returns 0 (`0x86984`).
 * - 'cursor': release iff Cursor proc path clears (`0x869ac`, via `0x5fb14`).
 * - 'countdown': clear `[evmgr+#0xc4]`, release (`0x869d4`).
 * - 'flag788': return `[evmgr+#0x788]` byte (`0x869e4`).
 * - 'flagf7': return `[evmgr+#0xf7]` byte (`0x869ec`).
 * - 'gated764': `ProcEvt 0x7e0e0` iff `[evmgr+#0x764]!=0`, else release
 *   (`0x869f4`; both paths release — the gate only adds the ProcEvt call).
 * - 'showTitle': `FreeShowTitle 0x80a28`, release (`0x86a0c`).
 * - 'popup': release iff `IsEvtPopup==0` (`0x86a18`, via `0x7e904`).
 * - 'text3340': text-script skip (`0x86a40`, via `0x851b0`).
 * - 'text58': text variant (`0x86a4c`).
 * - 'battle60': battle-start skip (`0x86a64`).
 * - 'textRest': text-script skip (`0x86a78`).
 * - 'title62': show-title skip (`0x86a84`).
 * - 'route41': route-select skip (`0x86aa0`).
 * - 'switch110': `StopSkip` + refuse iff `[evmgr+#0xd6]==1`, else refuse
 *   (`0x86970`/`0x86a30`: never releases — skip is eaten here).
 * - 'selectBox': `StopSkip` + refuse path (`0x86a30` tail of the 0x86970 arm
 *   family for ops 110/114/117; ops 104-107/others refuse at `0x8697c`
 *   unless their wait already released).
 */
export const MOVIE_SKIP_ARM_ROP4 = Object.freeze({
  addrs: Object.freeze({ movieSkip: 0x86758, dispatch: 0x8676c, table: 0x86778, tickMovieCall: 0x86d54 }),
  arms: Object.freeze({
    release: Object.freeze([35, 43, 45]),
    refuse: Object.freeze([7, 13, 14, 15, 17, 18, 19, 22, 23, 24, 26, 27, 28, 29, 30, 31, 32, 33, 34, 36, 37, 38, 39, 40, 42, 44, 46, 47, 49, 50, 51, 52, 53, 54, 59, 68, 75, 76, 77, 79, 80, 82, 83, 88, 90, 93, 94, 96, 98, 104, 105, 106, 107, 108, 109, 111, 112, 113, 115, 116]),
    camera: Object.freeze([0, 2, 4, 5, 6, 8, 84, 87, 89, 91, 92, 99, 101, 102, 103]),
    camera2: Object.freeze([1, 3]),
    cursor: Object.freeze([9, 10, 11, 12]),
    countdown: Object.freeze([16, 65]),
    flag788: Object.freeze([20, 21]),
    flagf7: Object.freeze([25]),
    gated764: Object.freeze([85, 86, 95, 97, 100]),
    showTitle: Object.freeze([81]),
    popup: Object.freeze([48]),
    text3340: Object.freeze([55, 56, 57]),
    text58: Object.freeze([58]),
    battle60: Object.freeze([60]),
    textRest: Object.freeze([61, 63, 64, 66, 67, 69, 70, 71, 72, 73, 74, 78]),
    title62: Object.freeze([62]),
    route41: Object.freeze([41]),
    switch110: Object.freeze([110, 114, 117]),
  }),
});

/* Reverse lookup: parked op -> arm name (null outside 0..117). */
/**
 * @param {any} op
 */
export function movieSkipArm4(op) {
  if (!Number.isInteger(op) || op < 0 || op > 117) return null;
  for (const [arm, ops] of Object.entries(MOVIE_SKIP_ARM_ROP4.arms)) {
    if (ops.includes(op)) return arm;
  }
  return null;
}

/*
 * Soft in-game menu (`GameFrame::SelectMenu 0x9727c`, r1 = 0..6;
 * dispatch `cmp #6 0x97294`, table `0x972a0`). CORRECTED against slot
 * words: cases 3/4/5 dispatch to 0x973ec/0x97364/0x973c4 respectively.
 */
export const SELECT_MENU_ROP4 = Object.freeze([
  Object.freeze({ index: 0, target: 0x972d8, effect: 'sound-bank switch + pause timers', changeFrame: null }),
  Object.freeze({ index: 1, target: 0x97304, effect: 'ChangeFrame(2,3) if unlocked else menu-lock popup', changeFrame: [2, 3] }),
  Object.freeze({ index: 2, target: 0x97324, effect: 'ChangeFrame(2,4) if unlocked else menu-lock popup', changeFrame: [2, 4] }),
  Object.freeze({ index: 3, target: 0x973ec, effect: 'ChangeFrame(2,14) gated on gd+0x1879/0x192b else lock', changeFrame: [2, 14] }),
  Object.freeze({ index: 4, target: 0x97364, effect: 'ChangeFrame(2,15) gated on gd+0x187a + mission switch else lock', changeFrame: [2, 15] }),
  Object.freeze({ index: 5, target: 0x973c4, effect: 'CheckAndDoEvent(evt 4, trigger -1) if frame+0xd0', changeFrame: null }),
  Object.freeze({ index: 6, target: 0x972bc, effect: 'dismiss via @0x97458 (sound stop + AllTimerPause) or return 0', changeFrame: null }),
]);

/*
 * System menu (`GameFrame::SelectSystemMenu 0x97128`, r1 = 0..4;
 * dispatch `cmp #4 0x97140`, table `0x97148`). Reached from component
 * `0x11` release (`bl 0x975b0`).
 */
export const SELECT_SYSTEM_MENU_ROP4 = Object.freeze([
  Object.freeze({ index: 0, target: 0x971d0, effect: 'menu-lock popup or ChangeFrame(2,28)', changeFrame: [2, 28] }),
  Object.freeze({ index: 1, target: 0x971fc, effect: 'ChangeFrame(2,27)', changeFrame: [2, 27] }),
  Object.freeze({ index: 2, target: 0x9721c, effect: 'ChangeFrame(2,25)', changeFrame: [2, 25] }),
  Object.freeze({ index: 3, target: 0x9722c, effect: 'sound + ChangeFrame(1,0)', changeFrame: [1, 0] }),
  Object.freeze({ index: 4, target: 0x97160, effect: 'UI scene change + cleanup', changeFrame: null }),
]);

/* Menu-frame twin dispatch (`MenuFrame::SelectMenu 0xac0b4`, r1 = 0..6). */
export const MENUFRAME_SELECT_ROP4 = Object.freeze({
  addrs: Object.freeze({ selectMenu: 0xac0b4, dispatch: 0xac0c4, table: 0xac0cc }),
  targets: Object.freeze([0xac0f0, 0xac114, 0xac150, 0xac15c, 0xac190, 0xac1a4, 0xac1b0]),
});

/*
 * Submenu components (`GameFrame::onReleasedComponent 0x974c8`,
 * `onPressedComponent 0x94628`, draw `UI_DrawSubMenu 0x94b88`).
 * Release dispatch `sub r1,#4 / cmp #8 0x975e0-0x975e4` (comps 4..12).
 */
export const SUBMENU_COMP_ROP4 = Object.freeze({
  press: Object.freeze({ comp4: 0x946b0, comp5: 0x946c8, comp6_7: 0x94760, comp8_12: 0x9474c, hoverSound: 0x652 }),
  release: Object.freeze([
    Object.freeze({ comp: 4, selectMenu: 5, addr: 0x976a4 }),
    Object.freeze({ comp: 5, selectMenu: null, addr: 0x97514 }),
    Object.freeze({ comp: 6, selectMenu: 0, addr: 0x97690 }),
    Object.freeze({ comp: 7, selectMenu: 0, addr: 0x97690 }),
    Object.freeze({ comp: 8, selectMenu: 1, addr: 0x9767c }),
    Object.freeze({ comp: 9, selectMenu: 2, addr: 0x97668 }),
    Object.freeze({ comp: 10, selectMenu: 3, addr: 0x97654 }),
    Object.freeze({ comp: 11, selectMenu: 4, addr: 0x97640 }),
    Object.freeze({ comp: 12, selectMenu: 6, addr: 0x97614 }),
  ]),
  openButtons: Object.freeze({
    menu13: Object.freeze({ comp: 0x0d, release: 0x97560, sound: 0x652 }),
    system17: Object.freeze({ comp: 0x11, release: 0x975a0, systemMenu: 4, sound: 0x656 }),
  }),
  drawn: Object.freeze([5, 6, 8, 9, 10, 11, 12]),
  drawAddr: 0x94b88,
  drawSingle: 0x49964,
});

/*
 * Keyword press dispatch (`Keyword::onPressedComponent 0xa4850`, r1 = comp):
 * `sub r3,r1,#0x10 0xa4850`, `cmp r3,#0xd 0xa4860`, `addls pc,pc,r3,lsl#2
 * 0xa4864` (table 0xa486c, 14 slots 0x10..0x1d; out-of-range falls to the
 * default `b 0xa48b0`). Slot words verified: comp 0x10 -> 0xa48a4,
 * comps 0x11..0x1c -> 0xa48c0, comp 0x1d -> 0xa48a4.
 * - `0xa48a4` arm: `UI_SetComponentAction 0x492e4` (r2=1,r3=0).
 * - `0xa48c0` arm: `UI_GetComponentSingle 0x492b0` state ladder
 *   (0xa48c8/0xa48e0/0xa48f8/0xa4910) — the 12 key cells' select path.
 * Bank coherence (domain pair): scene 7 `7_COLLEC_KEY` ships exactly 14
 * framed comps (16..29: boxmore + key01-12 + close) for the 14 table slots;
 * no other scene carries `04_c_key*` labels. Scene attribution is
 * bank-coherence (no scene cmp on the press path — the entry is reached via
 * virtual dispatch), flagged in the keyword control's blob cite.
 */
export const KEYWORD_PRESS_ROP4 = Object.freeze({
  addrs: Object.freeze({ press: 0xa4850, sub: 0xa4850, cmp: 0xa4860, table: 0xa486c, actionArm: 0xa48a4, singleArm: 0xa48c0, default: 0xa48b0, drag: 0xa471c, page: 0xa4b48 }),
  range: Object.freeze({ first: 0x10, last: 0x1d }),
  arms: Object.freeze({
    action: Object.freeze([0x10, 0x1d]),
    single: Object.freeze([0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c]),
  }),
});

/*
 * Keyword select ladder (`GetComponentSingle` arm `0xa48c0` of
 * `KEYWORD_PRESS_ROP4`, over the pressed comp 0x11..0x1c): reads
 * `UI_GetComponentSingle 0x492b0` (`bl 0xa48c0`, low byte `ands
 * 0xa48c4`) and writes `UI_SetComponentAction 0x492e4` with a value per
 * state — 0 -> 2 (`0xa494c`), 1 -> 3 (`0xa4960`), 4 -> 6 (`0xa4978`),
 * 5 -> 7 (`0xa4990`), 8 -> 9 (`0xa4934`); any other state falls through
 * to the drag-clear tail (`0xa48b0 -> 0xa46e4`, +0xb2 = -1). Decided on
 * the reader: the Single states it reads are written by the page-paint
 * `0xa4b48` loop (`SetComponentSingle 0x493c8` per bank field).
 */
export const KEYWORD_SELECT_LADDER_ROP4 = Object.freeze({
  addrs: Object.freeze({ singleArm: 0xa48c0, readSingle: 0xa48c0, maskByte: 0xa48c4, setAction: 0x492e4, getSingle: 0x492b0, clearTail: 0xa48b0 }),
  arms: Object.freeze([
    Object.freeze({ single: 0, action: 2, addr: 0xa494c }),
    Object.freeze({ single: 1, action: 3, addr: 0xa4960 }),
    Object.freeze({ single: 4, action: 6, addr: 0xa4978 }),
    Object.freeze({ single: 5, action: 7, addr: 0xa4990 }),
    Object.freeze({ single: 8, action: 9, addr: 0xa4934 }),
  ]),
});
/*
 * Every in-game control the engine draws or polls. `rect` is a concrete
 * `{x,y,w,h}` where a single blob rect is pinned, a frozen per-scene map
 * `{ sceneN: {x,y,w,h} }` where the scene switches it, or a named UNKNOWN
 * from UNKNOWN_RECT_ROP4 with the reason in `why`. `art` is the wire art id
 * (u8, blob mem +0x1a — pixels NOT in the blob) or a named UNKNOWN art id.
 * `blob` cites scene/comp/label/wire offset per resolved rect.
 */
export const CONTROLS_ROP4 = Object.freeze([
  Object.freeze({ control: 'skip-button', comps: Object.freeze([0x0e, 0x11]), rect: Object.freeze({ scene1: Object.freeze({ x: 361, y: 206, w: 39, h: 27 }), scene2: Object.freeze({ x: 362, y: 206, w: 38, h: 27 }) }), art: 19, blob: Object.freeze([{ scene: 1, comp: 14, label: '02_t_skip', at: 0x3e6 }, { scene: 2, comp: 17, label: '02_t_skip', at: 0x747 }]), enabled: 'onReleasedComponent scene mapping (scene1:0xe scene2:0x11) + SetDefSkip per-op arming; gate [frame+0xa9]==0', action: 'synthesizes KeyReleased(0x40000) @0x86698; sets [evmgr+0x7c5]=1 @0x86338 when IsEvtPopup==0', addrs: Object.freeze({ release: 0x86698, keyArm: 0x86338, arming: 0x7f4ec }) }),
  Object.freeze({ control: 'menu-button', comps: Object.freeze([0x1a, 0x15]), rect: Object.freeze({ scene1: Object.freeze({ x: 363, y: 203, w: 38, h: 36 }), scene2: Object.freeze({ x: 362, y: 204, w: 40, h: 37 }) }), art: 152, blob: Object.freeze([{ scene: 1, comp: 26, label: 'info', at: 0x571 }, { scene: 2, comp: 21, label: 'info', at: 0x7be }]), enabled: 'scene mapping (scene1:0x1a scene2:0x15) AND [evmgr+0x7c4]>0 @0x86528', action: 'GotoCharacterMenu @0x80428 (labelled info in both scenes: name undersells it)', addrs: Object.freeze({ release: 0x866ac }) }),
  Object.freeze({ control: 'submenu-cell', comps: Object.freeze([4, 5, 6, 7, 8, 9, 10, 11, 12]), rect: Object.freeze({ comp4: Object.freeze({ x: 46, y: 203, w: 43, h: 31 }), comp5: Object.freeze({ x: 351, y: 1, w: 0, h: 0 }), comp6: Object.freeze({ x: 359, y: 1, w: 41, h: 49 }), comp7: Object.freeze({ x: 359, y: 1, w: 41, h: 49 }), comp8: Object.freeze({ x: 367, y: 61, w: 29, h: 34 }), comp9: Object.freeze({ x: 368, y: 103, w: 29, h: 31 }), comp10: Object.freeze({ x: 368, y: 178, w: 27, h: 28 }), comp11: Object.freeze({ x: 367, y: 144, w: 27, h: 27 }), comp12: Object.freeze({ x: 366, y: 215, w: 32, h: 22 }) }), art: Object.freeze({ comp4: 1, comp5: 8, comp6: 9, comp7: 10, comp8: 11, comp9: 12, comp10: 13, comp11: 14, comp12: 15 }), blob: Object.freeze({ scene: 0, labels: '00_c_icontalk,01_m_bg,01_m_hand,01_m_chang,01_m_inven,01_m_collect,01_m_time,01_m_map,01_m_menu', at: 0x83 }), enabled: 'scene 0_COMMON (only scene where 4..12 all ship frames); frame-state 0x99==3 (press @0x94668) / release dispatch @0x975e0; comp5 inert + 0x0 box', action: 'SelectMenu(idx) per SUBMENU_COMP_ROP4.release; press highlights + hover sound 0x652', addrs: Object.freeze({ press: 0x94628, release: 0x974c8, draw: 0x94b88 }) }),
  Object.freeze({ control: 'submenu-open-13', comps: Object.freeze([0x0d]), rect: Object.freeze({ state0: Object.freeze({ x: 103, y: 43, w: 77, h: 37 }), state1: Object.freeze({ x: 191, y: 48, w: 77, h: 36 }), state2: Object.freeze({ x: 100, y: 91, w: 67, h: 34 }), state3: Object.freeze({ x: 174, y: 95, w: 95, h: 37 }) }), art: 87, blob: Object.freeze({ scene: 0, comp: 13, label: '06_system', at: 0x18e }), enabled: 'frame-state 0x99==4 (release @0x97504)', action: 'sound 0x652 + touch reset (opens submenu); default state0', addrs: Object.freeze({ release: 0x97560 }) }),
  Object.freeze({ control: 'system-menu-17', comps: Object.freeze([0x11]), rect: Object.freeze({ x: 357, y: 203, w: 45, h: 34 }), art: 20, blob: Object.freeze({ scene: 0, comp: 17, label: '03_i_btn_back', at: 0x220 }), enabled: 'frame-state 0x99==4 (release @0x97504); scene-2 comp17 is the skip button so scene 0 is the only host', action: 'SelectSystemMenu(4) + sound 0x656 + PlayGameBgMusic (labelled btn_back: code wins)', addrs: Object.freeze({ release: 0x975a0 }) }),
  Object.freeze({ control: 'menu-lock-popup', comps: Object.freeze([0x18, 0x19]), rect: Object.freeze({ scene1close: Object.freeze({ x: 234, y: 66, w: 28, h: 28 }), scene0close: Object.freeze({ x: 235, y: 66, w: 26, h: 27 }) }), art: 2, blob: Object.freeze([{ scene: 1, comp: 25, label: '00_c_popclos', at: 0x551 }, { scene: 0, comp: 1, label: '00_c_popclos', at: 0x35 }]), enabled: 'SetMenuLockPop @0x95228 toggles Single(0x18/0x19) when scene==1 @0x952bc-0x952e0; scene-0 draw path draws comp 1', action: 'draw @0x950ec (body text-drawn via @0x7c6d8: no blob rect); dismiss FreeMenuLockPop @0x94bec', addrs: Object.freeze({ draw: 0x950ec, set: 0x95228, free: 0x94bec }) }),
  Object.freeze({ control: 'select-box', comps: Object.freeze([0x0f, 0x10, 0x11, 0x12, 0x16]), rect: Object.freeze({ scene1row15: Object.freeze({ x: 98, y: 55, w: 171, h: 25 }), scene1row16: Object.freeze({ x: 98, y: 54, w: 172, h: 27 }), scene1row17: Object.freeze({ x: 97, y: 55, w: 173, h: 26 }), scene1row18: Object.freeze({ x: 96, y: 54, w: 174, h: 25 }), scene1confirm22: Object.freeze({ x: 361, y: 205, w: 40, h: 29 }), scene2row15: Object.freeze({ x: 91, y: 176, w: 173, h: 24 }), scene2row16: Object.freeze({ x: 91, y: 146, w: 174, h: 25 }) }), art: Object.freeze({ scene1row15: 4, scene1row16: 5, scene1row17: 6, scene1row18: 7, scene1confirm22: 151, scene2row15: 153, scene2row16: 154 }), blob: Object.freeze({ scene: 1, labels: '00_c_choice2,00_c_choice2t,00_c_choice3,00_c_choice3t,btn_ok', at: 0x403 }), enabled: 'parked op 0x68->comp0x10, 0x69->comp0x0f, 0x6a->comp0x12/0x11 on [evmgr+0x741], 0x6b->comp0x10/0x0f on [evmgr+0x741]; scene-1 comp0x16 confirms', action: 'select sound 0x66a + SetCurSel/GetCurSel + SetSelectSelMot; row = state frame; release via SetSelectOkKey @0x85990', addrs: Object.freeze({ touch: 0x8658c, parkedOp: 0x86558, flag741: [0x866b8, 0x866cc], confirm16: 0x86614, okKey: 0x85990 }) }),
  Object.freeze({ control: 'routeselect', comps: Object.freeze([0x14, 0x15, 0x16]), rect: Object.freeze({ comp20: Object.freeze({ x: 247, y: 1, w: 66, h: 36 }), comp21: Object.freeze({ x: 40, y: 0, w: 81, h: 37 }), comp22: Object.freeze({ x: 361, y: 205, w: 40, h: 29 }) }), art: Object.freeze({ comp20: 21, comp21: 23, comp22: 151 }), blob: Object.freeze({ scene: 1, labels: '02_t_next_,02_t_pre_,btn_ok', at: 0x4d6, inferred: true }), enabled: 'movie op 0x29 (RouteSelect); scene 0 impossible (21 comps), scene-2 comp22 frameless', action: 'KeyPressRouteSel(8/4/0x10); keys 4/8/0x10/0x100/0x400/0x1000 @0x82dd4', addrs: Object.freeze({ touch: 0x86644, key: 0x82dd4 }) }),
  Object.freeze({ control: 'textbox-advance', comps: Object.freeze([]), rect: UNKNOWN_RECT_ROP4.selectBox, art: UNKNOWN_RECT_ROP4.submenuArt, why: 'no component on the path: OK-key advance via KeyPressedInTextBox @0x85874; look-same hint scene-1 comp0 02_t_bg art16 (frameless full-bleed)', enabled: 'text parked ([evmgr+0x35c] etc.); OK key path via KeyReleased', action: 'KeyPressedInTextBox @0x85874: advance/fast-forward, tail InitTextBox @0x8579c', addrs: Object.freeze({ key: 0x85874 }) }),
  Object.freeze({ control: 'big-popup-close', comps: Object.freeze([]), rect: Object.freeze({ x: UNKNOWN_RECT_ROP4.menuLockPopup, y: UNKNOWN_RECT_ROP4.menuLockPopup, w: 32, h: 32 }), art: 2, blob: Object.freeze({ anchors: '00_c_popclos/00_c_close per current scene (s0 (235,66,26,27), s1 (234,66,28,28), s2 (235,66,26,27), s3 (237,69,23,23)+(252,4,29,28))', at: 0x35 }), enabled: 'popup shown', action: 'touch close; 32x32 region at (anchorX-0x12, anchorY) @0x4ab20-0x4ab48; second 32x32 at ([r0+2]-0x33,[r0+4]+0x21) @0x4ab68+; art (26-33px) < slop (32px)', addrs: Object.freeze({ touch: 0x4abec, region: 0x97e24 }) }),
  Object.freeze({ control: 'qte-hotspot', comps: Object.freeze([]), rect: UNKNOWN_RECT_ROP4.qteHotspot, art: UNKNOWN_RECT_ROP4.submenuArt, why: 'not in the blob: rect from QTE runtime struct fields +0x44/0x48/0x7c/0x80/0x8c/0x90', enabled: 'QTE active ([evmgr+0xba]!=0); rect from QTE struct fields +0x44/0x48/0x7c/0x80/0x8c/0x90', action: 'touch -> keyPressed(0x10)/handler @0xc49bc; key 0x40000 SWALLOWED @0xc5068', addrs: Object.freeze({ touch: 0xc5154, key: 0xc5068, regions: [0xc51c0, 0xc5210] }) }),
  Object.freeze({ control: 'collect-popup', comps: Object.freeze([]), rect: UNKNOWN_RECT_ROP4.collectPopup, art: UNKNOWN_RECT_ROP4.submenuArt, why: 'SkipCollectPopup @0x953f4 takes no touch point (state checks only): no collision comp; visual bank scenes 4-9, likely 00_c_delivery art114 (frameless)', enabled: 'collect event', action: 'SkipCollectPopup @0x953f4 (collect, not skip); draw @0x9544c', addrs: Object.freeze({ touch: 0x953f4, draw: 0x9544c }) }),
  Object.freeze({ control: 'inventory', comps: Object.freeze([2, 1, 3, 5, 6, 24, 25, 26, 27, 28]), rect: Object.freeze({ cell0: Object.freeze({ x: 97, y: 46, w: 39, h: 30 }), cell1: Object.freeze({ x: 141, y: 47, w: 39, h: 28 }), cell2: Object.freeze({ x: 186, y: 47, w: 40, h: 27 }), cell3: Object.freeze({ x: 233, y: 47, w: 38, h: 27 }), cell4: Object.freeze({ x: 96, y: 81, w: 39, h: 35 }), cell5: Object.freeze({ x: 142, y: 81, w: 38, h: 34 }), cell6: Object.freeze({ x: 186, y: 81, w: 41, h: 33 }), cell7: Object.freeze({ x: 233, y: 81, w: 37, h: 33 }), cellChrome1: Object.freeze([Object.freeze({ x: 105, y: 135, w: 44, h: 30 }), Object.freeze({ x: 163, y: 128, w: 44, h: 31 }), Object.freeze({ x: 222, y: 137, w: 44, h: 32 })]), cellChrome3: Object.freeze({ x: 126, y: 170, w: 118, h: 50 }), cellChrome5: Object.freeze({ x: 251, y: 181, w: 40, h: 33 }), cellChrome6: Object.freeze({ x: 83, y: 183, w: 38, h: 28 }), cellChrome24: Object.freeze({ x: 237, y: 69, w: 23, h: 23 }), cellChrome25: Object.freeze({ x: 252, y: 4, w: 29, h: 28 }), cellChrome26: Object.freeze({ x: 275, y: 62, w: 30, h: 32 }), cellChrome27: Object.freeze({ x: 64, y: 63, w: 30, h: 29 }), cellChrome28: Object.freeze({ x: 357, y: 204, w: 44, h: 32 }) }), art: Object.freeze({ cell: 24, cellChrome1: 104, cellChrome3: UNKNOWN_RECT_ROP4.submenuArt, cellChrome5: UNKNOWN_RECT_ROP4.submenuArt, cellChrome6: UNKNOWN_RECT_ROP4.submenuArt, cellChrome24: 2, cellChrome25: 2, cellChrome26: 105, cellChrome27: 106, cellChrome28: 20 }), blob: Object.freeze({ scene: 3, labels: '03_i_item_all,03_i_3btn,03_i_prolist,03_i_next,03_i_pre,00_c_popclos,00_c_close,03_i_btn_next,03_i_btn_pre,03_i_btn_back', at: 0x80b, compOffsets: Object.freeze({ comp2: 0x85f, comp1: 0x832, comp3: 0x8b8, comp5: 0x8f1, comp6: 0x90e, comp24: 0xaa9, comp25: 0xac9, comp26: 0xae7, comp27: 0xb08, comp28: 0xb28 }), wires: Object.freeze({ comp2: 24, comp1: 104, comp3: 26, comp5: 28, comp6: 29, comp24: 2, comp25: 2, comp26: 105, comp27: 106, comp28: 20 }), wireNote: 'wires 26/28/29 (defs 1971/1973/1974, ui-auto family with EMPTY pairing — no table, no staged container) stay UNKNOWN art until the images owner stages them; every other wire resolves through ROP4_UI_WIRE_IMAGE' }), enabled: 'inventory frame (bank: scene 3, 45 comps; cells = comp 2 frames 0..7, guarded cmp r7,#7 @0xa33a0; paging comps 26/27 + 5/6; close 24/25; back 28)', action: 'draw @0xa1f04 (item sprites positioned @0xa1fbc/@0xa1fd4, drawn @0xa3f1c @0xa2034; checks 15..23 via @0x49964 @0xa20bc); touch @0xa2e5c -> @0xa2dac (Single/Action onto comp 0x17) -> release table @0xa3284 (comp 2 -> cell arm @0xa3398: slot = (page-1)*8 + cell @0xa33bc-0xa33d0, SetCurSel @0xa33dc); buttons SelectButton @0xa30f8 (r1 = button 0 use / 1 next / 2 back)', addrs: Object.freeze({ draw: 0xa1f04, touch: 0xa2e5c, releaseGate: 0xa2f3c, cellArm: 0xa3398, cellGuard: 0xa33a0, buttons: [0xa30f8, 0xa31e4] }) }),
  Object.freeze({ control: 'keyword', comps: Object.freeze([0x10, 0x11, 0x12, 0x13, 0x14, 0x15, 0x16, 0x17, 0x18, 0x19, 0x1a, 0x1b, 0x1c, 0x1d]), rect: Object.freeze({ comp16: Object.freeze({ x: 267, y: 202, w: 76, h: 28 }), comp17: Object.freeze({ x: 116, y: 93, w: 32, h: 51 }), comp18: Object.freeze({ x: 150, y: 93, w: 35, h: 51 }), comp19: Object.freeze({ x: 188, y: 93, w: 35, h: 51 }), comp20: Object.freeze({ x: 226, y: 93, w: 35, h: 51 }), comp21: Object.freeze({ x: 263, y: 93, w: 36, h: 52 }), comp22: Object.freeze({ x: 302, y: 93, w: 33, h: 52 }), comp23: Object.freeze({ x: 116, y: 148, w: 32, h: 52 }), comp24: Object.freeze({ x: 150, y: 149, w: 35, h: 50 }), comp25: Object.freeze({ x: 188, y: 149, w: 35, h: 50 }), comp26: Object.freeze({ x: 226, y: 149, w: 35, h: 50 }), comp27: Object.freeze({ x: 263, y: 150, w: 36, h: 49 }), comp28: Object.freeze({ x: 302, y: 150, w: 33, h: 50 }), comp29: Object.freeze({ x: 330, y: 1, w: 31, h: 32 }) }), art: Object.freeze({ comp16: 49, comp17: 51, comp18: 51, comp19: 51, comp20: 51, comp21: 51, comp22: 51, comp23: 51, comp24: 51, comp25: 51, comp26: 51, comp27: 51, comp28: 51, comp29: 2 }), blob: Object.freeze({ scene: 7, labels: '04_c_boxmore,04_c_key01-12,00_c_close', at: 0x17ba, bankCoherence: true }), enabled: 'keyword frame (bank: scene 7, 32 comps; exactly 14 framed comps 16..29 match the 14 press slots); press dispatch sub r1,#0x10/cmp #0xd/table @0xa486c', action: 'comp 0x10/0x1d -> SetComponentAction arm @0xa48a4; comps 0x11..0x1c (key01-12) -> GetComponentSingle ladder @0xa48c0; drag @0xa471c; page @0xa4b48', addrs: Object.freeze({ press: 0xa4850, table: 0xa486c, actionArm: 0xa48a4, singleArm: 0xa48c0, drag: 0xa471c, page: 0xa4b48 }) }),
  Object.freeze({ control: 'title-touch', comps: Object.freeze([]), rect: Object.freeze({ x: 0, y: 0, w: 400, h: 240 }), art: 169, blob: Object.freeze({ scene: 25, comp: 0, label: '00', at: 0x4b6c }), fullscreen: true, enabled: 'title frame (bank: scene 25, exactly 1 comp, 0 frames: no sub-rect exists)', action: 'TitleFrame::Touch_Proc @0xcdb34 carries no comp compare (state gates on [frame+0x79]/[frame+0xd0] only; BigPopup arm @0xcdb78; tails @0x97d98/@0x97dac): any tap advances -> fullscreen port rect', addrs: Object.freeze({ touch: 0xcdb34, popup: 0x4abec, tail: 0x97d98 }) }),
  Object.freeze({ control: 'option-touch', comps: Object.freeze([]), rect: UNKNOWN_RECT_ROP4.optionTouch, art: UNKNOWN_RECT_ROP4.submenuArt, why: 'bank scene 15 fully decoded (30 comps); entry @0xbf7c4 reads [.+0x88] scene (cmp #0 @0xbf800) then BigPopup @0x4abec (@0xbf808): no comp-id dispatch on the touch path, per-row logic is state/coordinate code — needs that row logic read before rects can be claimed', enabled: 'option frame (bank: scene 15, 30 comps)', action: 'Option::Touch_Proc @0xbf7c4 (scene-0 BigPopup arm + row logic)', addrs: Object.freeze({ touch: 0xbf7c4, popup: 0x4abec }) }),
  Object.freeze({ control: 'minigame-touch', comps: Object.freeze([]), rect: UNKNOWN_RECT_ROP4.minigameTouch, art: UNKNOWN_RECT_ROP4.submenuArt, why: 'bank scene 23 fully decoded (11 comps); MiniGame_checkTouchPoint @0xb1cf4 tries BigPopup @0x4abec first (@0xb1d1c) then raw x/y coordinate regions (@0xb1e64+: cmp r3/r2 against immediates, not comp ids) — rects are immediates in code, not blob comps; needs the region immediates tabulated', enabled: 'minigame frame ([evmgr+0xf4]==1); bank: scene 23, 11 comps', action: 'MiniGame_checkTouchPoint @0xb1cf4 (BigPopup arm + coordinate regions); per-game KeyProcs @0xaceb4-0xad938 each test 0x40000', addrs: Object.freeze({ touch: 0xb1cf4, popup: 0x4abec }) }),
  Object.freeze({ control: 'menu-frame', comps: Object.freeze([]), rect: UNKNOWN_RECT_ROP4.menuLockPopup, art: UNKNOWN_RECT_ROP4.submenuArt, why: 'scene inference flagged: popup set = scene-0 comps 0/1/15/19/20; twin SelectMenu @0xac0b4 targets re-pinned in test', enabled: 'menu frame ([menuf+0x79]==1)', action: 'Touch_Proc @0xac204 delegates to BigPopup touch; SelectMenu twin @0xac0b4; cancel key 0x80000 @0xabe80', addrs: Object.freeze({ touch: 0xac204, select: 0xac0b4, key: 0xabe4c }) }),
  Object.freeze({ control: 'staff-roll', comps: Object.freeze([]), rect: UNKNOWN_RECT_ROP4.staffRoll, art: UNKNOWN_RECT_ROP4.submenuArt, why: 'no staff|roll|credit|ending|movie label in any of the 685 components: credits (op43) are text-drawn via the release arm @0x86968, not a UI component', enabled: 'credits/staff (movie op 43, unconditional release arm)', action: 'skippable via MovieSkip release arm; no touch component', addrs: Object.freeze({ arm: 0x86968 }) }),
]);

/*
 * HOST in-game control adjudication (pure: no DOM, no VM import — the zero-
 * import pin in tests/rop4-controls.test.js covers this module).
 *
 * Native ground (all `libroomofprey4.arm32`):
 * - Hit regions are the blob rects on CONTROLS_ROP4 (`skip-button` scene1
 *   (361,206,39,27) / scene2 (362,206,38,27); `menu-button` scene1
 *   (363,203,38,36) / scene2 (362,204,40,37)), tested with the inclusive
 *   AABB `Touch_IsInRegion 0x97e24` (`touchInRegion4`).
 * - Which UI scene (1 or 2) is live in each game-phase mode is UNKNOWN (both
 *   carry both buttons, so the host tests the UNION). Overlap (most of the
 *   skip rect sits inside the menu rect) resolves to SKIP: the skip comp
 *   index is lower in both scenes (s1 0x0e < 0x1a, s2 0x11 < 0x15) and the
 *   skip synth (`mov r1,#0x40000 0x8669c`) precedes the menu arm
 *   (`bl GotoCharacterMenu 0x866b0`) in `onReleasedComponent 0x86480`.
 *   The order is a documented tie-break inference, not a slot-word pin.
 * - Menu gate: `comp == menu id AND [evmgr+#0x7c4] > 0 0x86528-0x86534`.
 *   The writer of `[evmgr+0x7c4]` is UNAUDITED, so the host gate is
 *   conservative and fail-closed: the menu region dispatches only at room
 *   idle (`wait == null`, the event-idle play state the gameplay UI scenes
 *   1/2 belong to). While any wait parks the frame the tap belongs to that
 *   wait's contract (the skip path adjudicates it). Possible over-offer at
 *   idle-if-locked is disclosed UNKNOWN, never a placeholder screen.
 * - Skip refusals (explicit: the host never pulses the VM for these):
 *   - 'route': case `0x8b6bc` calls `StopSkip 0x7e72c` FIRST (the flag is
 *     eaten at entry); `TickMovie` case 41 `0x86d7c` holds until
 *     `+0x1D8 == 0xFF` (answer commits via `FreeRouteSelect 0x81B4C`).
 *   - 'gameover': `MovieSkip` refuse arm `0x8697c` (return 0, skip denied);
 *     the host verdict is `FreeGameOver 0x809a0` (`resolveGameOver`).
 * - 'dialogue': the VM is NEVER pulsed here — NOT MovieSkip (OK-advance
 *   via `KeyPressedInTextBox 0x85874`), and a pulse would over-release
 *   (the shared `tickSkipping` dialogue arm discards the whole string,
 *   while native HELD 0x40000 only fast-forwards inside `DrawTextFrame
 *   0x83e40` (`cmp 0x83f40/0x8402c`)). The SKIP BUTTON still applies to
 *   dialogue: the host routes skip-region taps to the dialogue-advance
 *   path (one press = one page turn, whole-string advance on the last
 *   page — the port-granularity equivalent of the held-key fast-forward),
 *   published as `skip:released-dialogue`. So 'dialogue' names the
 *   no-pulse mechanism guard, not a dead button.
 *   - 'select': select-box arms take the `StopSkip` + refuse path
 *     (`0x86a30` tail of the 0x86970 family; others refuse at `0x8697c`).
 *   - 'qte': 0x40000 is SWALLOWED (`beq return 0xc5074` in `keyPressed
 *     0xc5068`). Pulsing would over-release (the port's tick clears qte
 *     on skip); refuse.
 *   - 'minigame': per-game KeyProcs test 0x40000 (`0xaceb4-0xad938`) with
 *     per-proc effect, not a global skip; the frame KeyProc `0xac7d8` is
 *     a stub. Refuse.
 *   - 'itemPopup': switch110 arm `0x86970`/`0x86a30` never releases (skip
 *     is eaten here); the port's tick arm is left unpulsed to match.
 * - Everything else pulses the VM's own arms (`setSkipEvent(true); tick();
 *   setSkipEvent(false)`): tone/showTitle/screen/hold release there, and
 *   battle/popup-class parks stay parked there — no new mechanism.
 */

/* Menu gate cell (`[evmgr+#0x7c4] > 0 0x86528`; writer unaudited). */
export const MENU_GATE_ROP4 = Object.freeze({
  flagOffset: 0x7c4,
  testAddr: 0x86528,
  gotoCharacterMenu: 0x80428,
  menuArm: 0x866ac,
});

/*
 * Menu dispatch fail-closed sentinel: `null` now that the in-game character /
 * collection menu surface (`GameHud` + `CharMenu` / frames 4..9, 14..19) is built.
 */
export const MENU_FAIL_CLOSED_ROP4 = null;

/*
 * `GotoCharacterMenu 0x80428` leads to the character/submenu SelectMenu
 * surface (scene 0_COMMON overlay, comps 4..12 -> `GameFrame::SelectMenu
 * 0x9727c` idx 0..6), now backed by live `GameHud` + `CharMenu` / subframes.
 */
export const CHARACTER_MENU_DEST_ROP4 = Object.freeze({
  gotoCharacterMenu: 0x80428,
  surface: 'scene 0_COMMON overlay comps 4..12 -> GameFrame::SelectMenu @0x9727c',
  portHasIt: true,
  target: 'GameHud / CharMenu (frames 4..9, 14..19)',
  failClosed: MENU_FAIL_CLOSED_ROP4,
});

/* Host menu gate: open only at room idle (see the gate note above). */
/**
 * @param {any} wait
 */
export function menuGateOpen4(wait) {
  return wait === null || wait === undefined;
}

/*
 * Character-menu timer-pause contract (`GameFrame::SelectMenu 0x9727c`).
 * Reversed from slot words (re-read from the binary for this fix):
 * - idx0 `0x972d8`: sound-bank switch (`bl 0x949b8`) + TimerPause(1)
 *   (`mov r1,#1; bl 0x91cd8`) + InsTimerPause(1) (`mov r1,#1; bl 0x91b28`).
 *   The port opens the overlay here: timers pause, sound bank switch is
 *   unmodelled (the audio host has no bank concept — disclosed, not faked).
 * - idx6 dismiss `0x97458`: sound stop (`bl 0xc9570`) + AllTimerPause(1)
 *   (`mov r1,#1; bl 0x91d88`). The pause STANDS through dismiss — neither
 *   arm unpauses; resume is the frame-level room edge (the next room-idle
 *   processing lifts it, exactly like the pack-2 GameFrame_Process 0x45948
 *   edge). A pause that never lifts would be worse than none, so the host
 *   clears the latch on the first room-idle tap tail after dismiss.
 * The port steps no clock behind the menu today (tap-driven host, idle-only
 * gate), so the latch is the enforcement record: any host tick path created
 * later must consult it before stepping tone/select/countdown cells.
 */
export const SELECT_MENU_PAUSE_ROP4 = Object.freeze({
  open: Object.freeze({
    selectMenu: 0, target: 0x972d8, timers: 'paused',
    addrs: Object.freeze({ soundBankSwitch: 0x949b8, timerPause: 0x91cd8, insTimerPause: 0x91b28 }),
  }),
  dismiss: Object.freeze({
    selectMenu: 6, target: 0x97458, timers: 'all-paused',
    addrs: Object.freeze({ soundStop: 0xc9570, allTimerPause: 0x91d88 }),
  }),
});

/* Host timer-pause latch words published on dataset.rop4MenuPause. */
export const MENU_PAUSE_LATCH_ROP4 = Object.freeze({
  open: 'paused:timers',
  dismissed: 'dismissed:all-timers',
});

/* Latch word for a menu transition ('open' | 'dismiss'); null clears. */
/**
 * @param {any} transition
 */
export function menuPauseLatch4(transition) {
  if (transition === 'open') return MENU_PAUSE_LATCH_ROP4.open;
  if (transition === 'dismiss') return MENU_PAUSE_LATCH_ROP4.dismissed;
  return null;
}

/* Waits the host skip button refuses WITHOUT pulsing the VM (pins above). */
export const SKIP_REFUSE_WAIT4 = Object.freeze([
  'route', 'gameover', 'dialogue', 'select', 'qte', 'minigame', 'itemPopup',
]);

/* True when the host must refuse the skip tap for this wait (no pulse). */
/**
 * @param {any} wait
 */
export function skipRefusedWait4(wait) {
  return SKIP_REFUSE_WAIT4.includes(wait);
}

/*
 * Map a logical 400x240 canvas point to the in-game control under it
 * (union over UI scenes 1/2; skip wins the overlap). Returns
 * 'skip' | 'menu' | null. Pure inclusive-AABB (`0x97e24`) over the
 * blob rects on CONTROLS_ROP4.
 */
/**
 * @param {any} x
 * @param {any} y
 */
export function hitIngameControl4(x, y) {
  const byName = new Map(CONTROLS_ROP4.map(/** @param {any} c */ (c) => [c.control, c]));
  const skip = byName.get('skip-button').rect;
  const menu = byName.get('menu-button').rect;
  const inSkip = touchInRegion4(x, y, skip.scene1.x, skip.scene1.y, skip.scene1.w, skip.scene1.h)
    || touchInRegion4(x, y, skip.scene2.x, skip.scene2.y, skip.scene2.w, skip.scene2.h);
  const inMenu = touchInRegion4(x, y, menu.scene1.x, menu.scene1.y, menu.scene1.w, menu.scene1.h)
    || touchInRegion4(x, y, menu.scene2.x, menu.scene2.y, menu.scene2.w, menu.scene2.h);
  if (inSkip) return 'skip';
  if (inMenu) return 'menu';
  return null;
}

/*
 * Skip dispatch word for the tap publication (`skip:43` precedent):
 * 'skip:idle' (pulse at room idle), 'skip:released-<wait>',
 * 'skip:refused-<wait>'.
 */
/**
 * @param {any} outcome
 * @param {any} [wait]
 */
export function skipDispatch4(outcome, wait = null) {
  if (outcome === 'idle') return 'skip:idle';
  return `skip:${outcome}-${wait ?? 'idle'}`;
}

/*
 * Back-affordance verdict: NO global back key. The original has a
 * CANCEL key (mask 0x80000) honored ONLY in menu-class contexts, and
 * touch-driven closes elsewhere:
 * - `Menu::IsCancelKey 0xabccc`: 0x80000 -> 1 (sibling of IsOkKey).
 * - `MenuFrame::KeyPressed 0xabe4c`: 0x80000 -> dismiss (`0xabe80-0xabea4`).
 * - `QuickSave::KeyReleased 0xc5b28`: tests 0x80000 (`0xc5b3c`).
 * - `MiniGame_KeyPadKeyProc 0xad3ec`: tests 0x80000 (`0xad474`).
 * - `SDKCanvas::unTranslateCode 0x61720`: 0x80000 survives translation
 *   (`cmp 0x61768`) — a real hardware key bit, not an alias.
 * - Every other frame `KeyPressed/KeyReleased` override is a 4-byte stub
 *   (`bx lr`); popup/menu exit is touch (`BigPopup::Touch_Proc 0x4abec`)
 *   or a SelectMenu index. No long-press / corner-region path found
 *   (Touch_Proc arms are press/move/release + component collision only).
 */
export const BACK_AFFORDANCE_ROP4 = Object.freeze({
  hasGlobalBackKey: false,
  cancelBit: 0x80000,
  honoredAt: Object.freeze([
    Object.freeze({ where: 'Menu::IsCancelKey', addr: 0xabccc }),
    Object.freeze({ where: 'MenuFrame::KeyPressed', addr: 0xabe80 }),
    Object.freeze({ where: 'QuickSave::KeyReleased', addr: 0xc5b3c }),
    Object.freeze({ where: 'MiniGame_KeyPadKeyProc', addr: 0xad474 }),
    Object.freeze({ where: 'SDKCanvas::unTranslateCode', addr: 0x61768 }),
  ]),
  touchClose: Object.freeze({ where: 'BigPopup::Touch_Proc', addr: 0x4abec, region: 0x97e24 }),
});

/*
 * What "skip" does per context (key 0x40000 on release -> `[evmgr+0x7c5]=1
 * 0x86338`, gated on `IsEvtPopup==0 0x8631c` and `[evmgr+0x319]==0 0x86328`;
 * cleared by `StopSkip 0x7e72c`; consumed by `MovieSkip 0x86758` via
 * `TickMovie 0x86d54`):
 * - dialogue/text: NOT MovieSkip — OK-key advance via KeyPressedInTextBox
 *   `0x85874`; HELD 0x40000 fast-forwards inside `DrawTextFrame 0x83e40`
 *   (`cmp 0x83f40/0x8402c`).
 * - movie/ops: MovieSkip arm per parked op (see MOVIE_SKIP_ARM_ROP4);
 *   op35 (HOLD-forever wait) releases unconditionally; op81 frees the title;
 *   op97 takes the gated764 arm; ops 110/114/117 EAT the flag (StopSkip).
 * - minigame: each per-game KeyProc tests 0x40000 (MicroScope 0xaced8,
 *   Lock 0xad0c8, DoorBlock 0xad2e0, KeyPad 0xad4d8, BlockPuzzle 0xad818,
 *   Synchro 0xad95c) — per-proc effect, not a global skip; the minigame
 *   frame KeyProc `0xac7d8` itself is a stub.
 * - QTE: 0x40000 is SWALLOWED (`beq return 0xc5074` in `keyPressed 0xc5068`).
 * - credits/staff (op43): unconditional release arm — skippable.
 * - battle (op59/60): dedicated arms (battle60/title62).
 */
export const SKIP_BEHAVIOR_ROP4 = Object.freeze({
  flagOffset: 0x7c5,
  addrs: Object.freeze({
    setArm: 0x86338,
    gatePopup: 0x8631c,
    stopSkip: 0x7e72c,
    tickMovieCall: 0x86d54,
    textFastForward: [0x83f40, 0x8402c],
    qteSwallow: 0xc5074,
  }),
});
