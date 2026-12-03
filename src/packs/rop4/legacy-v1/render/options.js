/** GAME-PACK 4 (RoP4) OPTIONS screen — the `15_OPTION` paint plan (class
 *  `Option`, frame 2 sub 27, ctor @0xbff30). Was ABSENT: the port modelled the
 *  option BYTES only (titleflow.js ROP4_OPTION_BYTES + the boot.js adapter)
 *  and the title row 2 landed on a named placeholder
 *  (`tests/rop4-options-gauges-hud-faithful.test.js` pinned the screen absent;
 *  full finding `.analysis/rop4/spec-content/options-gauges-hud.md` §1).
 *
 *  Open sites (native): title MenuFrame row 2 `SelectMenu @0xac0b4` case 2
 *  (`mov r1,#0x1b @0xac150`, ChangeFrame(2,27)) and the in-game system menu
 *  `GameFrame::SelectSystemMenu @0x97128` case 1 (`@0x971fc -> @0x97204`).
 *  Back is a POP: close arm `@0xbf038` tails `mov r0,#3; mov r1,#2;
 *  bl ChangeFrame @0x97bc8 @0xbf070` (verb 3 ReturnFrame @0x4a138) after the
 *  sub-page commit `OptionDataSave @0xbe70c` (@0xbeffc); the `04_c_back` arm
 *  @0xbefd8 saves + falls to page 0 and plays SFX 0x656 (@0xbf00c add #6).
 *
 *  Art: EVERY component of blob scene 15 resolves through the UI-auto wire
 *  (def = art+1945, container = table+1886; images.js ROP4_UI_WIRE_IMAGE) to
 *  ALREADY-SERVED staged containers — rows/checks/points (art 108/109/110/
 *  111/112/155/156/161..164/170/173) all land on df1928_0, close art 2 on
 *  df1886_0, back art 50 on df1910_0. NO staging was needed (CG.count 31 band
 *  untouched). Which staged child a cell shows stays state-driven:
 *  ROP4_UNKNOWN_UI_CHILD_SELECT (never guessed; rasters are caller-supplied).
 *
 *  Component positions are CONSTANT-RAM blob cells (record df1882_0, scene 15,
 *  byte offsets cited per row) derived at the LIVE display size through the
 *  `UI_GetComponentPositionX/Y` r2!=0 arms (@0xd0498/@0x52c form:
 *  `base + trunc(wpct*W/100)`), exactly like achievement.js/controls.js.
 *  The popup/footer text anchor is DEVICE-DERIVED and read LIVE every call:
 *  `ldr r1,[graphics,#0x20] @0xbf8a0`, `asr #1 @0xbf8ac`, `sub #0x65 @0xbf8b0`
 *  => x = W/2 - 101; `ldr sb,[graphics,#0x24] @0xbf8bc`, `asr #1 @0xbf8cc`,
 *  `add #0x34 @0xbf8dc` => y = H/2 + 52. No display size is baked anywhere in
 *  this module (the 400x240 numbers live only in the proof test's inputs).
 *  Emission: `EFont::DrawSDKString @0x7c6d8` (`bl @0xbf914`), text ids are the
 *  constant-RAM footer cells Option+0x8c/+0x8e (strh 0x9f/0xaa @0xbea00-0x0c,
 *  string table [mgr,#0xac] @0xbf8b8); PostRender gates on frame state 5
 *  (`bl GetState @0x492b0; cmp #5 @0xbf86c-74`).
 *
 *  Tap semantics (state lives in src/ui/rop4/options.js): the sound row is
 *  touch comp 8 with release frames 0..3 dispatched @0xbf08c-@0xbf0a8 (BGM
 *  @0xbf3ac / SFX @0xbf430 / level DECREMENT @0xbf3f8 / INCREMENT @0xbf0ac,
 *  {0..4} wraps @0xbf0b4/@0xbf400-@0xbf408, UI redraw comp 0x16 @0xbf0d8);
 *  speed row comp 11 (frames -> bytes 4..6, `add r3,r7,#4 @0xbf2b8`);
 *  vibration row comp 12 (byte 3, redraw comp 19); checks 14/20 show bytes
 *  1/2 (SetOptionFrame sound-page arms @0xbe9a0-@0xbe9b4 enable comp 0xe/0x14
 *  only while the byte is nonzero); level strip comp 0x16 shows byte 0;
 *  slider comp 0x1b shows byte 8. The slider PAGE's release row is the
 *  zero-area `speed_fast_slow` blob cell — its pixel rects are NOT claimable
 *  (uiscene.md §5.16: no comp-id dispatch on the touch path; the LCD row
 *  shares the un-pinned SelectPop confirm table @0xbf4b4) and fail closed BY
 *  NAME, never through a labelled fallback.
 *
 *  Browser-safe: pure data. No DOM, no fetch, no audio, no image viewing.
 */
import { ROP4_UI_WIRE_IMAGE, ROP4_UNKNOWN_UI_CHILD_SELECT } from '../../render/images.js';
import { UISCENE_BLOB_ROP4 } from '../../render/controls.js';

/** The screen's native identity. */
export const ROP4_OPTIONS_FRAME = Object.freeze({
  frame: 2,
  sub: 27,
  cls: 'Option',
  ctor: '@0xbff30',
  uiScene: '15_OPTION',
  scene: 15,
  compTotal: 30,
  blobRecord: UISCENE_BLOB_ROP4.record,
  blobRecordIndex: UISCENE_BLOB_ROP4.recordIndex,
  blobRecordSha256: UISCENE_BLOB_ROP4.recordSha256,
  blobWalk: '@0xcee3c',
  openedFrom: Object.freeze([
    '@0xac150 MenuFrame::SelectMenu case2 mov r1,#0x1b -> ChangeFrame(2,27) (title row 2)',
    '@0x97204 GameFrame::SelectSystemMenu case1 arm @0x971fc -> ChangeFrame(2,27) (in-game menu)',
  ]),
  backArm: '@0xbf070 close: mov r0,#3; mov r1,#2; bl ChangeFrame @0x97bc8 (verb 3 ReturnFrame @0x4a138); sub-page back @0xbefd8 commits OptionDataSave @0xbe70c + SFX 0x656 @0xbf00c',
  commitChain: 'mirror Option+0x90+i (@0xbe734) -> FS_OptSetValue @0x8ce1c (@0xbe744) -> FS_SaveOptionData @0x8e398 (@0xbe760, 11-byte record from FS+0x12)',
});

/** Popup/footer text pass (DEVICE-DERIVED, live halves; never bake). */
export const ROP4_OPTIONS_POPUP = Object.freeze({
  draw: '@0xbf850 Option::PostRender (state-5 gate @0xbf86c-74)',
  textSink: 'EFont::DrawSDKString @0x7c6d8 (bl @0xbf914)',
  /** graphics+0x20 -> asr #1 -> sub #0x65 (@0xbf8a0/@0xbf8ac/@0xbf8b0). */
  xHalfAddr: 0x20, xShift: 1, xTailSub: 0x65,
  /** graphics+0x24 -> asr #1 -> add #0x34 (@0xbf8bc/@0xbf8cc/@0xbf8dc). */
  yHalfAddr: 0x24, yShift: 1, yTailAdd: 0x34,
  /** footer text ids from the constant-RAM cells (SetOptionFrame case tail). */
  textIds: Object.freeze([0x9f, 0xaa]),
  textIdCells: Object.freeze({ x: 'Option+0x8c', y: 'Option+0x8e' }),
  stringTable: '[mgr,#0xac] @0xbf8b8',
});

function needLiveSize(v, what) {
  if (!Number.isInteger(v) || v <= 0) {
    throw new RangeError(
      `rop4 options: ${what} ${String(v)} is not a live display size (graphics+0x20/+0x24 read LIVE at @0xbf8a0/@0xbf8bc — never bake a device value)`,
    );
  }
  return v;
}

/**
 * The DEVICE-DERIVED popup anchor (live halves in, position out):
 * x = asr1(W) - 0x65, y = asr1(H) + 0x34. At 400x240 that is (99,172); at
 * 800x480 it is (299,292) — FORMULA only, the numbers never live here.
 */
export function rop4OptionsPopupAnchor(displayW, displayH) {
  const w = needLiveSize(displayW, 'displayW');
  const h = needLiveSize(displayH, 'displayH');
  return Object.freeze({
    x: ((w | 0) >> ROP4_OPTIONS_POPUP.xShift) - ROP4_OPTIONS_POPUP.xTailSub,
    y: ((h | 0) >> ROP4_OPTIONS_POPUP.yShift) + ROP4_OPTIONS_POPUP.yTailAdd,
    via: '@0xbf8a0/@0xbf8ac/@0xbf8b0 (W) + @0xbf8bc/@0xbf8cc/@0xbf8dc (H)',
  });
}

/**
 * `UI_GetComponentPositionX/Y` r2!=0 arms (@0xd0498/@0xd052c):
 * pos = base + trunc(pct * liveHalf / 100) — CONSTANT-RAM cell x live size,
 * never a stored pair.
 */
export function rop4OptionsComponentPos(cell, displayW, displayH) {
  needLiveSize(displayW, 'displayW');
  needLiveSize(displayH, 'displayH');
  return Object.freeze({
    x: cell.baseX + Math.trunc((cell.wPct * displayW) / 100),
    y: cell.baseY + Math.trunc((cell.hPct * displayH) / 100),
  });
}

/** Scene-15 wire arts the images.js UI-auto table does not enumerate yet
 *  (their sprite defs are `1945+art` with ONE table slot; container =
 *  `1886+table`, defmap read of the parsed corpus — the same mechanism as
 *  the enumerated rows there). Every one lands on the already-served
 *  df1928_0 container: NO staging is needed for this screen. */
export const ROP4_OPTIONS_WIRE = Object.freeze({
  109: Object.freeze({ def: 2054, table: [42], images: Object.freeze(['df1928_0']) }),
  111: Object.freeze({ def: 2056, table: [42], images: Object.freeze(['df1928_0']) }),
  155: Object.freeze({ def: 2100, table: [42], images: Object.freeze(['df1928_0']) }),
  156: Object.freeze({ def: 2101, table: [42], images: Object.freeze(['df1928_0']) }),
  161: Object.freeze({ def: 2106, table: [42], images: Object.freeze(['df1928_0']) }),
  162: Object.freeze({ def: 2107, table: [42], images: Object.freeze(['df1928_0']) }),
  163: Object.freeze({ def: 2108, table: [42], images: Object.freeze(['df1928_0']) }),
  164: Object.freeze({ def: 2109, table: [42], images: Object.freeze(['df1928_0']) }),
  170: Object.freeze({ def: 2115, table: [42], images: Object.freeze(['df1928_0']) }),
  173: Object.freeze({ def: 2118, table: [42], images: Object.freeze(['df1928_0']) }),
});

/** Wire art -> staged container (images.js UI-auto resolver first, then the
 *  scene-15 table above; absent wire = no resolved container, never guessed). */
function wireAsset(art) {
  const hit = ROP4_UI_WIRE_IMAGE[art] ?? ROP4_OPTIONS_WIRE[art];
  return hit ? hit.images[0] : null;
}

/**
 * The frame's UI-list cells this screen paints, cited by blob byte offset
 * (record df1882_0, scene 15 `15_OPTION`, re-walk of @0xcee3c; the cells are
 * the values read from the record, offsets included so a drift fails loudly).
 * `comp` = the native touch id from onReleasedComponent @0xbee4c as named by
 * the finding (`sub r8,r8,#3 @0xbee90`, cmp #0x17); `blob` = the scene-15
 * component index (the UI list order — the two numberings differ by one for
 * the row widgets, never for the checks/points; both spellings are kept).
 */
export const ROP4_OPTIONS_CELLS = Object.freeze({
  soundRow: Object.freeze({
    comp: 8, blob: 7, label: 'opt_01_sound', at: 0x33df,
    baseX: -97, baseY: -81, wPct: 50, hPct: 50, art: 110,
    frames: Object.freeze([
      Object.freeze({ dx: 159, dy: 29, w: 24, h: 21, action: 'bgm' }),
      Object.freeze({ dx: 159, dy: 52, w: 24, h: 21, action: 'sfx' }),
      Object.freeze({ dx: 6, dy: 89, w: 57, h: 21, action: 'level-down' }),
      Object.freeze({ dx: 149, dy: 88, w: 54, h: 22, action: 'level-up' }),
      Object.freeze({ dx: 24, dy: 52, w: 58, h: 16 }),
      Object.freeze({ dx: 24, dy: 28, w: 58, h: 21 }),
      Object.freeze({ dx: 24, dy: 73, w: 58, h: 15 }),
    ]),
    dispatch: 'frames 0..3 @0xbf08c-@0xbf0a8 (cell==1 gate @0xbf080)',
  }),
  speedRow: Object.freeze({
    comp: 11, blob: 11, label: 'opt_03_speed', at: 0x34ba,
    baseX: -97, baseY: -82, wPct: 50, hPct: 50, art: 162,
    frames: Object.freeze([
      Object.freeze({ dx: 125, dy: 59, w: 27, h: 22, action: 'speed0' }),
      Object.freeze({ dx: 159, dy: 84, w: 24, h: 22, action: 'speed1' }),
      Object.freeze({ dx: 2, dy: 43, w: 64, h: 18, action: 'speed2' }),
      Object.freeze({ dx: 153, dy: 45, w: 58, h: 15 }),
      Object.freeze({ dx: 25, dy: 26, w: 64, h: 17 }),
      Object.freeze({ dx: 24, dy: 62, w: 63, h: 18 }),
      Object.freeze({ dx: 24, dy: 85, w: 65, h: 21 }),
    ]),
    dispatch: 'frames 0..2 -> bytes 4..6 (`add r3,r7,#4 @0xbf2b8`, `ldrsb [r3,#0x90] @0xbf2c0`, r7<3 gate @0xbf284)',
  }),
  vibrationRow: Object.freeze({
    comp: 12, blob: 12, label: 'opt_04_vibration', at: 0x350a,
    baseX: -97, baseY: -82, wPct: 50, hPct: 50, art: 163,
    frames: Object.freeze([
      Object.freeze({ dx: 159, dy: 47, w: 36, h: 36, action: 'vibrate' }),
      Object.freeze({ dx: 9, dy: 45, w: 74, h: 36 }),
    ]),
    dispatch: 'frame 0 @0xbef84 (cmp r7,#0), byte 3 mirror @0xbefac, selector #3 @0xbefc8',
  }),
  checkBgm: Object.freeze({
    comp: 14, blob: 14, label: 'check01_sound_bg', at: 0x355f,
    baseX: 67, baseY: -50, wPct: 50, hPct: 50, art: 112,
    frames: Object.freeze([Object.freeze({ dx: -2, dy: 1, w: 18, h: 18 })]),
    shows: 1,
    enable: 'sound page @0xbe9a0 ldrsb [r4,#0x91] != 0 -> comp 0xe state 1 @0xbed4c',
  }),
  checkVibration: Object.freeze({
    comp: 19, blob: 19, label: 'check06_vibration_screen', at: 0x3615,
    baseX: 74, baseY: -26, wPct: 50, hPct: 50, art: 112,
    frames: Object.freeze([Object.freeze({ dx: -3, dy: 0, w: 19, h: 18 })]),
    shows: 3,
    enable: 'comp 0x13 state from byte 3 (@0xbef8c eor/state @0xbefa8); page arm @0xbeaf8 enables only while byte != 0',
  }),
  checkSfx: Object.freeze({
    comp: 20, blob: 20, label: 'check07_sound_ef', at: 0x3641,
    baseX: 67, baseY: -29, wPct: 50, hPct: 50, art: 112,
    frames: Object.freeze([Object.freeze({ dx: -3, dy: 1, w: 18, h: 18 })]),
    shows: 2,
    enable: 'sound page @0xbe9ac ldrsb [r4,#0x92] != 0 -> comp 0x14 state 1 @0xbed38',
  }),
  levelPoint: Object.freeze({
    comp: 0x16, blob: 22, label: 'sound_point', at: 0x367e,
    baseX: -51, baseY: 13, wPct: 50, hPct: 50, art: 111,
    frames: Object.freeze([Object.freeze({ dx: -4, dy: -4, w: 24, h: 20 })]),
    shows: 0,
    enable: 'level redraw `mov r1,#0x16 @0xbf0d8` after every {0..4} wrap write',
  }),
  sliderPoint: Object.freeze({
    comp: 0x1b, blob: 27, label: 'speed_point', at: 0x36ff,
    baseX: -51, baseY: -34, wPct: 50, hPct: 50, art: 111,
    frames: Object.freeze([Object.freeze({ dx: 0, dy: -3, w: 16, h: 16 })]),
    shows: 8,
    enable: 'slider UI comp 0x1b (byte 8 up @0xbf2d8 / down @0xbf318)',
  }),
  checkBreath: Object.freeze({
    comp: 0x10, blob: 16, label: 'check03_breath', at: 0x35ac,
    baseX: 72, baseY: -54, wPct: 50, hPct: 50, art: 112,
    frames: Object.freeze([Object.freeze({ dx: -4, dy: 0, w: 19, h: 19 })]),
    shows: 4,
  }),
  checkParticle: Object.freeze({
    comp: 0x11, blob: 17, label: 'check04_particle', at: 0x35ce,
    baseX: 71, baseY: -27, wPct: 50, hPct: 50, art: 112,
    frames: Object.freeze([Object.freeze({ dx: -1, dy: 0, w: 17, h: 19 })]),
    shows: 5,
  }),
  checkMapAni: Object.freeze({
    comp: 0x12, blob: 18, label: 'check05_map_ani', at: 0x35f2,
    baseX: 71, baseY: 0, wPct: 50, hPct: 50, art: 112,
    frames: Object.freeze([Object.freeze({ dx: -2, dy: 0, w: 18, h: 18 })]),
    shows: 6,
  }),
  checkToggle: Object.freeze({
    comp: 0xf, blob: 15, label: 'check02_speed_menu_ef', at: 0x3583,
    baseX: 68, baseY: 4, wPct: 50, hPct: 50, art: 112,
    frames: Object.freeze([Object.freeze({ dx: -2, dy: 1, w: 17, h: 18 })]),
    shows: 10,
    enable: 'byte 10 invert @0xbf33c (UI comp 0xf)',
  }),
  smallReset: Object.freeze({
    comp: 0x15, blob: 21, label: 'small', at: 0x3665,
    baseX: 27, baseY: -22, wPct: 50, hPct: 50, art: 155,
    frames: Object.freeze([Object.freeze({ dx: 34, dy: -1, w: 28, h: 23 })]),
    shows: 9,
    enable: 'byte 9 paths := 0 @0xbf360 / := 1 @0xbf01c (UI comp 0x15)',
  }),
  back: Object.freeze({
    comp: 3, blob: 3, label: '04_c_back', at: 0x335f,
    baseX: 92, baseY: 93, wPct: 50, hPct: 50, art: 50,
    frames: Object.freeze([Object.freeze({ dx: 1, dy: -1, w: 50, h: 24, action: 'back' })]),
    arm: '@0xbefd8 (page != 0: OptionDataSave @0xbe70c + SetOptionFrame(0) + SFX 0x656)',
  }),
  close: Object.freeze({
    comp: 8, blob: 8, label: '00_c_close', at: 0x342f,
    compNote: 'release slot: addls @0xbee98 PC+8 base @0xbeea0 slot 5 (raw comp 8) -> @0xbf038; page-0 close only (cell==0 gate @0xbf03c)',
    baseX: 118, baseY: -117, wPct: 50, hPct: 50, art: 2,
    frames: Object.freeze([Object.freeze({ dx: -7, dy: -3, w: 31, h: 30, action: 'close' })]),
    arm: '@0xbf038 -> @0xbf070 ChangeFrame(3,2) ReturnFrame @0x4a138 (commit @0xbe70c precedes on the back path)',
  }),
});

/**
 * Fail-closed named gaps on the paint/tap surface (labelled absence, never a
 * decoded claim): the slider-page release row `speed_fast_slow` carries a
 * ZERO-area state cell (blob (0,0,0,0), uiscene.md §5.16 — Option::Touch_Proc
 * @0xbf7c4 has NO comp-id dispatch, so its pixel rects are unclaimable until
 * that row logic is read), and the LCD row (byte 7) rides the SelectPop
 * confirm table @0xbf4b4 whose arm words are not in the pinned fixture.
 */
export const ROP4_OPTIONS_FAIL_CLOSED = Object.freeze({
  sliderRects: 'UNKNOWN-option-slider-rects (speed_fast_slow blob cell 9 has w=h=0; uiscene.md §5.16: no comp-id dispatch on the Option touch path — pixel hit rects unclaimed, arms stay (comp,frame) taps)',
  lcdRow: 'UNKNOWN-option-lcd-arm (SelectPop confirm @0xbf4b4: compare-and-apply @0xbf544, bl FS_Option_Setting @0xbf578, commit OptionDataSave @0xbf6a8 — arm words not pinned in tests/fixtures/rop4-options-gauges-hud-faithful/words.json — tap fails closed by name)',
  childSelect: ROP4_UNKNOWN_UI_CHILD_SELECT,
});

/** The toggle-row order the screen paints (task-header comp set). */
export const ROP4_OPTIONS_ROWS = Object.freeze([
  Object.freeze({ comp: 8, cell: 'soundRow', byte: 1, role: 'sound-row (BGM/SFX/level taps @0xbf080)' }),
  Object.freeze({ comp: 11, cell: 'speedRow', byte: 4, role: 'speed-row (frames 0..2 -> bytes 4..6 @0xbf284)' }),
  Object.freeze({ comp: 12, cell: 'vibrationRow', byte: 3, role: 'vibration-row (byte 3 @0xbef84)' }),
  Object.freeze({ comp: 14, cell: 'checkBgm', byte: 1, role: 'BGM check (byte 1)' }),
  Object.freeze({ comp: 19, cell: 'checkVibration', byte: 3, role: 'vibration check (byte 3)' }),
  Object.freeze({ comp: 20, cell: 'checkSfx', byte: 2, role: 'SFX check (byte 2)' }),
  Object.freeze({ comp: 0x16, cell: 'levelPoint', byte: 0, role: 'level strip {0..4} (byte 0)' }),
  Object.freeze({ comp: 0x1b, cell: 'sliderPoint', byte: 8, role: 'speed_point slider {0..4} (byte 8)' }),
]);

function validateRow(bytes) {
  if (!Array.isArray(bytes) || bytes.length !== 11 || !bytes.every((v) => Number.isInteger(v) && v >= 0 && v <= 255)) {
    throw new RangeError(`rop4 options: paint plan needs the native 11-byte option row (FS+0x12 view), got ${String(bytes)}`);
  }
  return bytes;
}

/**
 * Build the per-frame paint plan at the LIVE display size. Every position is
 * DERIVED (blob cell + live halves), the popup anchor is the live formula,
 * and the row visibility folds the SetOptionFrame enable rules (checks paint
 * only while their byte is nonzero; the strips always paint at their cell).
 * `bytes` is the 11-byte option row (the ui module owns changes; this is the
 * read-only state view).
 */
export function buildRoP4OptionsPlan({ displayW, displayH, bytes } = {}) {
  const w = needLiveSize(displayW, 'displayW');
  const h = needLiveSize(displayH, 'displayH');
  const row = validateRow(bytes);
  const comps = [];
  for (const key of Object.keys(ROP4_OPTIONS_CELLS)) {
    const cell = ROP4_OPTIONS_CELLS[key];
    const pos = rop4OptionsComponentPos(cell, w, h);
    const lit = cell.shows === undefined ? null : row[cell.shows] !== 0;
    comps.push(Object.freeze({
      key,
      comp: cell.comp,
      blob: cell.blob,
      label: cell.label,
      blobAt: cell.at,
      container: wireAsset(cell.art),
      art: cell.art,
      byte: cell.shows === undefined ? null : cell.shows,
      base: pos,
      lit,
      cells: Object.freeze(cell.frames.map((f) => Object.freeze({
        x: pos.x + f.dx,
        y: pos.y + f.dy,
        w: f.w,
        h: f.h,
        action: f.action ?? null,
      }))),
    }));
  }
  return Object.freeze({
    format: 'roomofprey4-options-plan-v1',
    frame: { ...ROP4_OPTIONS_FRAME },
    display: Object.freeze({ w, h }),
    bytes: Object.freeze([...row]),
    popup: Object.freeze({
      ...ROP4_OPTIONS_POPUP,
      anchor: rop4OptionsPopupAnchor(w, h),
    }),
    components: Object.freeze(comps),
    failClosed: ROP4_OPTIONS_FAIL_CLOSED,
    childSelect: ROP4_UNKNOWN_UI_CHILD_SELECT,
  });
}

/**
 * Paint the plan into an ImageData-like target. `rasters` maps component key
 * -> the caller-expanded staged child {w,h,rgba} for that cell (the child
 * choice is state-driven — ROP4_UNKNOWN_UI_CHILD_SELECT — so this module
 * never picks a child and never decodes bytes; a component with no supplied
 * raster is SKIPPED and counted, and a raster whose size does not match the
 * blob cell throws: a wrong-size raster is a caller bug, not a pixel rule).
 * Pack-4 rule: black 0x0000 is OPAQUE; only alpha-0 (the 0xF81F key) skips.
 * Returns {painted, drawn, skipped}; a blank plan onto a blank canvas scores 0.
 */
export function paintRoP4Options(plan, target, rasters = {}) {
  if (!plan || plan.format !== 'roomofprey4-options-plan-v1') {
    throw new RangeError('rop4 options: paint needs a buildRoP4OptionsPlan plan (two-size positions come from the live halves)');
  }
  if (!target || !(target.data instanceof Uint8ClampedArray)
    || !Number.isInteger(target.width) || !Number.isInteger(target.height)) {
    throw new RangeError('rop4 options: canvas must be {width,height,data:Uint8ClampedArray} (a blank canvas is a legal target that scores 0)');
  }
  let painted = 0;
  let drawn = 0;
  const skipped = [];
  for (const comp of plan.components) {
    if (comp.cells.length === 0 || comp.cells.every((c) => c.w === 0 && c.h === 0)) {
      skipped.push(Object.freeze({ key: comp.key, reason: 'zero-area state cell (blob) — never painted' }));
      continue;
    }
    if (comp.lit === false) {
      skipped.push(Object.freeze({ key: comp.key, reason: `byte ${comp.byte} is 0: the SetOptionFrame enable rule hides the check (@0xbe9a0-@0xbe9b4)` }));
      continue;
    }
    const raster = rasters[comp.key];
    if (!raster || !(raster.rgba instanceof Uint8ClampedArray)
      || !Number.isInteger(raster.w) || !Number.isInteger(raster.h)) {
      skipped.push(Object.freeze({ key: comp.key, reason: `no caller-supplied raster for ${comp.container ?? `art ${comp.art}`} (child select ${ROP4_UNKNOWN_UI_CHILD_SELECT})` }));
      continue;
    }
    const cell = comp.cells[0];
    if (raster.w !== cell.w || raster.h !== cell.h) {
      throw new RangeError(`rop4 options: raster for ${comp.label} is ${raster.w}x${raster.h}, the blob cell says ${cell.w}x${cell.h} (record ${ROP4_OPTIONS_FRAME.blobRecord} comp ${comp.blob})`);
    }
    for (let sy = 0; sy < cell.h; sy += 1) {
      for (let sx = 0; sx < cell.w; sx += 1) {
        const dx = cell.x + sx;
        const dy = cell.y + sy;
        if (dx < 0 || dx >= target.width || dy < 0 || dy >= target.height) continue;
        const s = (sy * cell.w + sx) * 4;
        if (raster.rgba[s + 3] === 0) continue;
        const d = (dy * target.width + dx) * 4;
        target.data[d] = raster.rgba[s];
        target.data[d + 1] = raster.rgba[s + 1];
        target.data[d + 2] = raster.rgba[s + 2];
        target.data[d + 3] = 255;
        painted += 1;
      }
    }
    drawn += 1;
  }
  return Object.freeze({ painted, drawn, skipped: Object.freeze(skipped) });
}

/** Native cites kept importable for pins (ids, never pixels). */
export const ROP4_OPTIONS_NATIVE = Object.freeze({
  subPageCell: 'Option+0x7c (strb tail @0xbea18)',
  subPageTable: 'SetOptionFrame @0xbe76c, addls @0xbe944, PC+8 base @0xbe94c, DEFAULT slot @0xbe948 -> @0xbea18',
  onReleased: '@0xbee4c (sub r8,r8,#3 @0xbee90, cmp #0x17, addls @0xbee98)',
  levelWrap: 'cmp r2,#0x3000000 @0xbf0b4 / movle r2,#4 @0xbf408 (up @0xbf0ac / down @0xbf3f8)',
  settler: '@0x8cc94 (8-case PC+8 table, base @0x8ccdc, DEFAULT @0x8ccd8 -> @0x8cd0c = the selector-0 dead arm)',
  previewSfx: 1682,
  vibrateMs: 500,
  postRenderGate: 'frame state 5 (@0xbf86c-74)',
});
