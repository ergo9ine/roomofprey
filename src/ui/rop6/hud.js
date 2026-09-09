/** Pack-6 (회색도시 2) field HUD (gap G8 half 1): form-1 state + taps.
 *
 * Provenance: main binary `.analysis/rop6/native/assets/guest/
 * libmyst2.original.4a6c17d3.arm32`, `IngameGame` (`Ingame`, form id 1,
 * `cBaseFormIngame::ID @0x9400b0`, `OnConstruct @0x1131f1` /
 * `IngameGame::OnConstruct @0x15e2d4`), blob `1_0.bin` (1504 B, 38 controls /
 * 23 registered). Record: `.analysis/rop6/audit/CH-hud-inven.md`.
 *
 * WHAT THE DEVICE SHOWS (all member ids are `+0xa4+4j` over the blob
 * pre-order — the CommonPop/talent precedent, re-verified here by the name
 * pool run `@0x7aa6b0+` for form 14 and the same lookup shape `@0x1131f1`):
 *  - the four buttons Menu/Item/Back/Talk (`_sgMenuBut/_sgItemBut/_sgBackBut/
 *    _sgTalkBut` + their `_pnlT*` twins). The twins are the hit cells (topmost
 *    registered, `_pnlTMenuBut` 0x4001 shown from birth, the other five 0xc001;
 *    IngameGame never shows/hides a twin — no `+0xe8..+0xfc` access anywhere
 *    in its code — so hit-ability is static and 0xc001 twins take hits exactly
 *    like the repo's browser-proven MainMenu/Episode twins; the exact
 *    bit15-vs-hit interaction `@0x1bd546` is cited, not re-derived).
 *  - the item panel: `_sgItemOnBack/_sgItemOffBack` backs, `_sgItemTogOn/Off`
 *    toggle, `_sgUsing/_sgChecking` badges, `_pnlItemDraw` (armed-item icon +
 *    count digit), `_pnlPassFace/_pnlPassName` (pass-char indicator).
 *  - `_sgTimer/_pnlTimer` art (NO binds — static; the driver is refused).
 *
 * VISIBILITY (`IngameGame::OnConstruct @0x15e2d4`):
 *  - ItemBut shown iff `Item::GetItemGotCnt @0x14de54 > 0` (`ite le @0x15e2f4`).
 *  - the item/panel block runs iff `[Item+0x2a]+1 != 0` and the armed slot's
 *    item `+1 != 0` (`@0x15e2fc-@0x15e310`, else skip to `@0x15e396`).
 *  - `[Item+0x29]==0`: hide OnBack/TogOn/Using, show OffBack/TogOff/Checking
 *    (`@0x15e312-@0x15e384`); `!=0`: show OnBack/TogOn/Using, hide
 *    OffBack/TogOff/Checking (`@0x15e400-@0x15e43e`, rejoins `@0x15e360`).
 *  - ItemDraw/PassFace/PassName are shown in BOTH legs (`@0x15e360-@0x15e384`).
 *  - TalkBut shown iff `[S]+0x330 != -1` (`adds #1; it ne @0x15e3a6-@0x15e3b2`).
 *  - BackBut shown iff `[S2]+0x10 != -1` (same `adds #1; it ne`
 *    normalisation `@0x15e3c4-@0x15e3cc`). Both singletons arrive as host
 *    inputs (loop hunk H-CH3); the port never guesses them.
 *
 * TAPS (every twin returns 1 after `PressBut_Common @0x15e0cc`, which tracks
 * `[0x103] = key in {1,2}` and `[0x104] = key==3`; the `b` arg is IGNORED):
 *  - MenuBut `movs r1,#4 @0x15e6b6`, ItemBut `#0 @0x15e69e`, BackBut
 *    `#1 @0x15e692`, TalkBut `#2 @0x15e686` → `SetIngameCloseMot @0x15e504`.
 *  - TogOn → `ChangeItemToggleBut(1) @0x15e4ec`, TogOff → `(0) @0x15e4d4`
 *    (`[Item+0x29] = b^1 @0x15e45e`, anims, `PlayUISoundFx @0x13e0d8`).
 *  - `SetIngameCloseMot` arms `[0x114]` ONLY while -1 (`@0x15e508-@0x15e516`,
 *    the loop's `mot` sentinel), sets `[0x104]=1`, animates the visible
 *    members, and picks the sprite whose end lands the close in `[0x11c]`:
 *    1 while MenuBut shows (`r3=1 @0x15e528`, `bpl @0x15e536` -> strb
 *    `@0x15e556`; [p6-HT] T `@0x1af3a0/@0x1af3ae/@0x1af3ce`), else 2 while
 *    ItemBut shows, else 3 while BackBut shows, else 0 and `IngameClose` AT
 *    ONCE (`@0x15e64a-@0x15e652`; T `@0x1af4c2-@0x1af4ca`). The close lands
 *    through the sprite-ends: Menu→`CheckCloseMot(1)`, Item→`(2)`,
 *    Back→`(3)` (`@0x15e8ce/@0x15e89a/@0x15e1d2`; each requires ev-state 2
 *    AND `[0x11c]==arg @0x15e1b8`) — the ARGUMENT is the `[0x11c]` selector,
 *    NOT the close mode: `IngameClose` dispatches on `[0x114]` = the tapped
 *    button's mot (a Back tap = mode 1 even though MenuBut's end closes it).
 *    Talk has NO close-mot leg (its sprite-end only
 *    runs `TutorialRun(4)` on state 0 `@0x15e85e` else a click `@0x15e870`).
 *  - `IngameClose @0x15e13c`: 0 → `SetIngameState(2)` (inven-use), 1 →
 *    `RunEventScript([S1+0x10],0)`, 2 → `RunEventScript([S2+0x330],0)`, 3 →
 *    `RunSavedScriptNum @0x177964`, else → `SetIngameState(4)` (menu). The
 *    loop already runs this (`closeIngameMenu`); the HUD only arms the mot.
 *
 * Co-located TogOn/TogOff twins (both 0,125,65,77): the port disambiguates by
 * toggle state (open → TogOn live). Which twin wins the device tie is
 * REFUSED (`hud-toggle-twin-tie`).
 *
 * TWIN GEOMETRY [P6-C18]: cells store the OnResize-anchored rects
 * (`rop6AdjustFormTree`, Anchor2 writeback), not the authored blob rects.
 * Anchored (1280x768) the five twins are pairwise disjoint — Menu (0,0),
 * Item (1114,0), Back (576,705), Talk (1148,651), Tog (1215,125) — so the
 * old authored-origin overlap does not occur on device. Liveness still
 * follows sprite visibility (Menu always; Item iff gotCount>0; Talk iff
 * talkScript!=-1; Back iff backFlag!=-1 — the OnConstruct predicates) and
 * taps still resolve reverse-z; with disjoint rects that order only
 * matters if a host origin re-overlaps them. The sprite→twin Show
 * propagation is REFUSED (`hud-twin-show-link`).
 *
 * Owned by P6-CH. Imports siblings, edits none. Browser-safe (no fs).
 *
 * Round 10: resting frames are STATE 1 (pair1), not state 0 —
 * `cflUiSpriteGroup::Construct @0x1bc84e-0x1bc86e` fires `ChangeState(0)`
 * then `ChangeState(1)` when the pair-0 frame does NOT load (`+0x6c==0`,
 * `cbz @0x1bc858`), `Show @0x1bc5c0-0x1bc5d4` does the same (`cbz @0x1bc5c8`),
 * and `ProcessTick @0x1bc642-0x1bc648` auto-advances 0->1 at anim end (the
 * loaded-pair path). State 0 shows for ~1 tick after a Show; the port
 * paints the rest frame.
 * Pair = (spriteSetNo, spriteIdx) into `blobs/sprite.png/1_<set>.bin`
 * (`__SetSprite @0x1bc3d4` -> `ResolveSpriteInfoPtr @0x1b4a8c` +
 * `SetSpriteIndex @0x1c33f4`); art = cut-0 frame parts, resolved through the
 * sprite set (same pipeline as the title). `hud-pressbut-0x1ed40c` is
 * `cflInput::GetInstance()` + `Unlock()` (vtbl+0x28 = `cflInput::Unlock
 * @0x1e03b8` via `_ZTV8cflInput+0x28 @0x936968`): an input-unlock with no
 * port carrier, retired as a named no-op (call sites `@0x15e3f4/@0x15e4dc/
 * @0x15e4f4/@0x15e6a4/@0x15e6bc`). The timer art is NOT shown by IngameGame
 * (authored 0x8001; no Show in `@0x15e2d4-@0x15e3fe`) — its writer is
 * external and refused (`hud-timer-show-writer`).
 * [p6-CT] (THEATER, CT1-timers.md): the countdown is drawn by
 * EventTimer::DrawTimer(2,true) @0x1b59ac itself (its own set-8 sprite +
 * digit font, from IngameMain::Draw @0x1c7920), so showing the countdown needs
 * no Show of `_sgTimer`, which stays hidden here. Whether anything external
 * ever Shows `_sgTimer` stays UNPROVEN by name (`hud-timer-show-writer`): no
 * xref reads its name string @0x84ed7c and no absolute pointer to it exists,
 * but a zero from xref is not absence. Paint: `hudTimerOps` in
 * render/rop6/hud-paint.js.
 */
import { parseRoP6Form } from './forms.js';
import { rop6UiFormElements } from './binder.js';
import { rop6AdjustFormTree } from './summary.js';

/** Form 1 (`cBaseFormIngame::ID @0x9400b0`); blob `1_0.bin`. */
export const ROP6_HUD_FORM_ID = 1;
export const ROP6_HUD_FORM_INDEX = 0;

/** The four Mot arms (`SetIngameCloseMot @0x15e504` arg per OnAction). */
export const ROP6_HUD_BUTTONS = Object.freeze({
  menu: Object.freeze({ mot: 4, twin: '_pnlTMenuBut', sprite: '_sgMenuBut', cite: 'movs r1,#4 @0x15e6b6' }),
  item: Object.freeze({ mot: 0, twin: '_pnlTItemBut', sprite: '_sgItemBut', cite: 'movs r1,#0 @0x15e69e' }),
  back: Object.freeze({ mot: 1, twin: '_pnlTBackBut', sprite: '_sgBackBut', cite: 'movs r1,#1 @0x15e692' }),
  talk: Object.freeze({ mot: 2, twin: '_pnlTTalk', sprite: '_sgTalkBut', cite: 'movs r1,#2 @0x15e686' }),
});

/** Toggle twins → `ChangeItemToggleBut @0x15e44c` arg. */
export const ROP6_HUD_TOGGLES = Object.freeze({
  togOn: Object.freeze({ open: true, twin: '_pnlTItemTogOn', sprite: '_sgItemTogOn', cite: 'movs r1,#1 @0x15e4ee' }),
  togOff: Object.freeze({ open: false, twin: '_pnlTItemTogOff', sprite: '_sgItemTogOff', cite: 'movs r1,#0 @0x15e4d6' }),
});

/** Close-mot ids the sprite-ends check (`CheckCloseMot @0x15e1b8`): the
 *  `[0x11c]` sprite selector, not the `[0x114]` IngameClose mode ([p6-HT]). */
export const ROP6_HUD_CLOSE_MOTS = Object.freeze({ menu: 1, item: 2, back: 3 });

/** Tutorial ids on sprite-end state 0 (`TutorialRun @0x15e838`). */
export const ROP6_HUD_TUTORIALS = Object.freeze({ menu: 1, item: 0xb, talk: 4, togOn: 0xd });

/** Resting sprite state (Construct/Show/tick all settle here; see header). */
export const ROP6_HUD_FRAME_STATE = 1;

/** Kind-4 art cells that carry tail frames (form-1 blob names). */
export const ROP6_HUD_FRAME_CELLS = Object.freeze([
  '_sgMenuBut', '_sgTimer', '_sgItemOnBack', '_sgItemOffBack', '_sgItemBut',
  '_sgItemTogOn', '_sgItemTogOff', '_sgUsing', '_sgChecking', '_sgBackBut', '_sgTalkBut',
]);

function s16Pair(raw, at) {
  const a = raw[at] | (raw[at + 1] << 8);
  const b = raw[at + 2] | (raw[at + 3] << 8);
  return {
    set: a > 0x7fff ? a - 0x10000 : a,
    data: b > 0x7fff ? b - 0x10000 : b,
  };
}

/** Resting (state, set, data) per art cell from kind-4 leaf tails. */
function hudFrames(form, cells) {
  const byOff = new Map();
  const walk = (cs) => {
    for (const c of cs) {
      byOff.set(c.offset, c);
      if (c.children && c.children.length) walk(c.children);
    }
  };
  walk(form.children);
  const frames = {};
  for (const name of ROP6_HUD_FRAME_CELLS) {
    const cell = cells[name];
    const c = cell ? byOff.get(cell.offset) : null;
    const raw = c && c.kind === 4 && c.tail && c.tail.raw ? c.tail.raw : null;
    frames[name] = raw && raw.length >= 8
      ? { state: ROP6_HUD_FRAME_STATE, ...s16Pair(raw, 4) }
      : null;
  }
  return frames;
}

export class RoP6HudError extends Error {
  constructor(message, detail) {
    super(message);
    this.name = 'RoP6HudError';
    this.detail = detail;
  }
}

function fail(kind, message, detail) {
  throw new RoP6HudError(`rop6-hud:${kind}: ${message}`, detail);
}

/**
 * Mount form 1: name -> rect + blob offset over the supplied parsed form.
 * Pure; the caller owns loading (browser-safe, no fs here).
 */
export function mountRoP6Hud(form, formBytes, infoBytes) {
  if (!form || !Array.isArray(form.children)) fail('mount', 'a parsed form 1 is required', {});
  const els = rop6UiFormElements(formBytes, infoBytes, form);
  // [P6-C18] The device anchors every panel at resize (SetFormPos->SetSize->
  // OnResize->Anchor2 writeback; see summary.js rop6AdjustFormTree) and
  // hit-tests / paints the anchored rects, so cells store the ADJUSTED rect.
  // Twin anchors (form 1, 1280x768): Menu (0,0), Item (1114,0), Back
  // (576,705), Talk (1148,651), Tog (1215,125) — pairwise disjoint.
  // The device has no authored-rect fallback (Anchor2 writes back
  // unconditionally), so an anchor refusal is loud, never a silent
  // authored cluster (P6-B003 audit, muse A-03).
  let adj;
  try {
    adj = rop6AdjustFormTree(form, formBytes);
  } catch (err) {
    fail('mount', `anchor cascade refused (${err?.message ?? err})`, {});
  }
  const cells = {};
  for (const el of els) {
    if (!el.name) continue;
    const r = adj.get(el.offset);
    cells[el.name] = {
      x: r.x, y: r.y, w: r.w, h: r.h, offset: el.offset,
    };
  }
  return { formId: ROP6_HUD_FORM_ID, cells, frames: hudFrames(form, cells) };
}

/**
 * Show the HUD. Inputs (all host-read; the loop hunk H-CH3 types them):
 * `gotCount` (`GetItemGotCnt @0x14de54`), `useArmed` (`[Item+0x29]!=0`),
 * `armedSlot`/`armedItem` (`[Item+0x2a]` + its slot content, -1 = none),
 * `talkScript` (`[S]+0x330`, -1 hides TalkBut), `backFlag` (`[S2]+0x10`,
 * -1 hides BackBut; the loop refuses its writer so the default is -1),
 * `passChar` (`[Item+0x28]`, -1 = no pass art — `ChangePassMot @0x15e24c`
 * gates on it; AO hunk: the loop does not expose it yet), `passName` (the
 * pass-char name text, host-resolved; `GetPassCharName @0x1507e8` reads
 * `GS+0x32068/69`, likewise unexposed), `mot` (the armed `[0x114]`, -1
 * idle), `origin` (host form position).
 */
export function showRoP6Hud(opts = {}) {
  const { mount } = opts;
  if (!mount || !mount.cells || !mount.cells._sgMenuBut) {
    fail('mount', 'showRoP6Hud needs mountRoP6Hud() cells', {});
  }
  const gotCount = opts.gotCount === undefined ? 0 : opts.gotCount;
  const useArmed = opts.useArmed === true;
  const armedSlot = opts.armedSlot === undefined ? -1 : opts.armedSlot;
  const armedItem = opts.armedItem === undefined ? -1 : opts.armedItem;
  const talkScript = opts.talkScript === undefined ? -1 : opts.talkScript;
  const backFlag = opts.backFlag === undefined ? -1 : opts.backFlag;
  const passChar = opts.passChar === undefined ? -1 : opts.passChar;
  const passName = opts.passName === undefined ? null : opts.passName;
  const mot = opts.mot === undefined ? -1 : opts.mot;
  if (!Number.isInteger(mot)) fail('mot', `mot must be an int, got ${opts.mot}`, {});
  const origin = {
    x: opts.origin && Number.isInteger(opts.origin.x) ? opts.origin.x : 0,
    y: opts.origin && Number.isInteger(opts.origin.y) ? opts.origin.y : 0,
  };
  const state = {
    mount, gotCount, useArmed, armedSlot, armedItem, talkScript, backFlag,
    passChar, passName, mot, origin, pressed: null,
  };
  state.visible = visibleRoP6HudCells(state);
  state.hits = hitsRoP6Hud(state);
  return state;
}

/**
 * Visible art cells (`IngameGame::OnConstruct @0x15e2d4`):
 * MenuBut always (authored 0x400001, never touched); ItemBut iff
 * gotCount>0; the panel block iff an item is armed (slot and content both
 * != -1 `@0x15e2fc-@0x15e310`); toggle trios split by useArmed (`@0x15e312-
 * @0x15e384` vs `@0x15e400-@0x15e43e`); TalkBut iff talkScript!=-1; BackBut
 * iff backFlag!=-1. Timer art is authored hidden (0x8001) and IngameGame
 * never shows it — refused (`hud-timer-show-writer`), never listed.
 */
export function visibleRoP6HudCells(state) {
  const vis = ['_sgMenuBut'];
  if (state.gotCount > 0) vis.push('_sgItemBut');
  const panel = state.armedSlot !== -1 && state.armedItem !== -1;
  if (panel) {
    vis.push('_pnlItemDraw', '_pnlPassFace', '_pnlPassName');
    if (state.useArmed) vis.push('_sgItemOnBack', '_sgItemTogOn', '_sgUsing');
    else vis.push('_sgItemOffBack', '_sgItemTogOff', '_sgChecking');
  }
  if (state.talkScript !== -1) vis.push('_sgTalkBut');
  if (state.backFlag !== -1) vis.push('_sgBackBut');
  return vis;
}

/**
 * Hit list over TWIN rects plus the host origin. A button's twin is live
 * iff its sprite shows (the OnConstruct predicates — Menu always; Item iff
 * gotCount>0; Talk iff talkScript!=-1; Back iff backFlag!=-1); ties resolve
 * reverse-z (blob order). The co-located toggle twins disambiguate by
 * toggle state (`hud-toggle-twin-tie` + `hud-twin-show-link` refused).
 */
export function hitsRoP6Hud(state) {
  const { cells } = state.mount;
  const ox = state.origin ? state.origin.x : 0;
  const oy = state.origin ? state.origin.y : 0;
  const hits = [];
  const push = (twin, role, extra = {}) => {
    const c = cells[twin];
    if (!c) return;
    hits.push({ name: twin, x: c.x + ox, y: c.y + oy, w: c.w, h: c.h, role, ...extra });
  };
  const live = {
    menu: true,
    item: state.gotCount > 0,
    back: state.backFlag !== -1,
    talk: state.talkScript !== -1,
  };
  for (const [button, spec] of Object.entries(ROP6_HUD_BUTTONS)) {
    if (live[button]) push(spec.twin, 'button', { button, mot: spec.mot });
  }
  push(state.useArmed ? ROP6_HUD_TOGGLES.togOn.twin : ROP6_HUD_TOGGLES.togOff.twin,
    'toggle', { open: state.useArmed });
  return hits;
}

/**
 * Tap (release-inside per the repo tap convention; the device tracks the
 * press in `PressBut_Common @0x15e0cc`): a button arms its Mot
 * (`SetIngameCloseMot @0x15e504` — only from mot -1, else the tap is
 * swallowed `@0x15e508-@0x15e516`); a toggle flips `useArmed`
 * (`ChangeItemToggleBut @0x15e44c`). Returns `{intent}` or `{intent:null}`.
 * Intents: `{type:'rop6-hud-mot', button, mot}` (host: `openIngameMenu(mot)`,
 * then `closeIngameMenu()` at anim end — H-CH1) and
 * `{type:'rop6-hud-toggle', open}` (host: `[Item+0x29] = open?0:1` — H-CH3).
 */
export function tapRoP6Hud(state, x, y) {
  const hit = [...state.hits].reverse().find(
    (h) => x >= h.x && x < h.x + h.w && y >= h.y && y < h.y + h.h,
  );
  if (!hit) return { intent: null };
  if (hit.role === 'toggle') {
    state.useArmed = !state.useArmed;
    state.visible = visibleRoP6HudCells(state);
    state.hits = hitsRoP6Hud(state);
    return { intent: { type: 'rop6-hud-toggle', open: state.useArmed } };
  }
  if (state.mot !== -1) return { intent: null };
  state.mot = hit.mot;
  return { intent: { type: 'rop6-hud-mot', button: hit.button, mot: hit.mot } };
}

/**
 * Advance the close animation one step. The device lands the close through
 * the sprite-ends (`CheckCloseMot @0x15e1b8`: ev-state 2 + `[0x11c]==mot`);
 * sprite-end timing is refused (`hud-sprite-end-tick`), so one step closes.
 * Returns `{intent}` with `{type:'rop6-hud-close', mot}` (host:
 * `closeIngameMenu()` — H-CH1), or `{intent:null}` when idle.
 */
export function stepRoP6Hud(state) {
  if (state.mot === -1) return { intent: null };
  const mot = state.mot;
  state.mot = -1;
  return { intent: { type: 'rop6-hud-close', button: motButton(mot), mot } };
}

function motButton(mot) {
  for (const [button, spec] of Object.entries(ROP6_HUD_BUTTONS)) {
    if (spec.mot === mot) return button;
  }
  return null;
}
