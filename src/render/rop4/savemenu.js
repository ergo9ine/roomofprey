/** GAME-PACK 4 (RoP4) SAVE FRAME (2,28) SelSaveSlotFrame: the `14_NEW_LOAD`
 *  three-slot list + overwrite popup, laid on the LIVE display halves. Pure
 *  plan builder + hit-test + host-chrome records; no DOM, no VM import, no
 *  fs, no image opened anywhere.
 *
 *  Native ground (all `libroomofprey4.arm32`; save-help-frames.md §2.1/§3.2/§4,
 *  save-record.md §1):
 *  - Frame: `SelSaveSlotFrame` ctor @0xc8ff0, uiScene 14 `14_NEW_LOAD`
 *    (loaded @0x98224 `mov r1,#0xe`), entered from state-4 Save row
 *    (`ChangeFrame(2,28) @0x97258`).
 *  - Slots (comps 4/5/6 `newload_01..03`, blob art 101):
 *    `isSaveAbleSlot @0xc84d8` — slot 0 unconditionally (@0xc84dc/@0xc84e8,
 *    `mov r0,#1 @0xc8528`); slots 1/2 via `CheckBuyItem @0x91404 @0xc8510`
 *    (item id from the RAM table `[r3,#0x90] @0xc850c`), which reads the
 *    CASH bits `gd+0x1845 bit 5` / `gd+0x1847 bit 7` through
 *    `GetBitSwitch @0x8fefc` (@0x9143c/@0x91454 — the save-record CashData
 *    `0x1845-47` bytes); slots > 2 rejected (@0xc84f4) — the port THROWS,
 *    never clamps. Unbought slot tap -> `ChangeFrame(2,20)` (Shop) @0xc85f4.
 *  - Slot tap (@0xc8538 release): saveable + OCCUPIED -> SetWarnPop(true)
 *    @0xc8390 @0xc864c (overwrite popup, comps 7..10); saveable + EMPTY ->
 *    `DoSaveSlot @0xc8160` (via @0xc84a8) — sets `[GameApp+0x10] := 1`
 *    (mode 1, `mov ip,#1 @0xc8168`) and hands off `ChangeFrame(2,13)`
 *    (QuickSave @0xc8180 -> ProcessSave @0xc5da8 busy chain: state 1->2
 *    dialog @0xc5e74, saving at live centre ((W>>1)-80,(H>>1)-40)
 *    PostRender @0xc5b6c, 2->3 complete @0xc5e68; `QuickQuit @0xc59ac`
 *    pops ChangeFrame(3,2)).
 *  - Popup taps: btn_ok (comp 9) sets `[+0x9c] := 1` @0xc8604 +
 *    SetWarnPop(false) @0xc8610 -> ClosePop @0xc818c fires DoSaveSlot @0xc81f0;
 *    btn_no (comp 10) / 00_c_popclos (comp 8) dismiss WITHOUT saving.
 *  - Close comp 11 -> `ChangeFrame(3,2) @0xc862c` (ReturnFrame pops to
 *    GameFrame — the state-4 system menu stays where it was).
 *  - Slot line reader `NewLoad::NL_DrawSlotData @0xb9448`: map title by the
 *    record mapId byte (`ldrsb r2,[r6,#4] @0xb9604` — DGame +0x36 is the port
 *    `saveByte4` lane, strb @0x8ec84; the row is Table 10, the same reader
 *    minimap4.js `goalTextFor` names), play time u64 ms
 *    (`ldrd @0xb963c` -> div 3,600,000 @0xb9640/@0xb9644 -> 60,000
 *    @0xb9670/@0xb9678 -> 1,000 @0xb9724, ':' 0x3a @0xb9614) -> `HH:MM:SS`,
 *    episode byte `ldrsb [r6,#0x10] @0xb976c` +1 @0xb9778; NO calendar date
 *    ever. Empty slot -> GetText(0x23) @0xc86e4/@0xc86e8 (t_ko string 35
 *    "NO DATA"); unbought row line -> GetText(0x10) @0xc88c4 ("구입 후
 *    저장가능"). Overwrite yes/no labels: t_ko 0x1f '예' / 0x20 '아니오'
 *    (button art wire 102/103, containers unstaged).
 *  - Paint colors: text 0x00cbc4ba (literal @0xc8ba0) over shadow 0x00222222
 *    (@0xc8b9c); live halves read in PostRender @0xc8660 / NL_DrawSlotData.
 *
 *  Port lanes: THE READER DECIDES — the slot line paints what the save store
 *  returns. The play-time part FAILS CLOSED BY NAME (save-record.md D9: KGame
 *  playtime gd+0x1890 has no VM cell; the cells this would need are the
 *  `playTime4`/`allClear4` lanes of save-record.md §7 — a vm-rop4.js DIFF,
 *  sibling-owned). Slots 1/2 buy flags ride `gates.slotBuy` the host reads
 *  from the live purchase bytes (CashData analogue, run-only `buyItems` lane)
 *  — never baked.
 *
 *  Geometry: scene-14 blob cells (record df1882_0 `at` offsets, re-walked by
 *  tests/rop4-save-slots.test.js); rect = baseX + dx + trunc(wp*W/100) on the
 *  LIVE halves. Chrome art (wire 50/101/102/103/2/3, bgs 91/92/54): UI-auto
 *  containers UNSTAGED -> named, stroke-only (the charactermenu precedent).
 */

import { UISCENE_BLOB_ROP4, touchInRegion4 } from './controls.js';
import { goalTextFor } from '../../game/rop4/minimap4.js';

/** Frame id (CreateFrame slot 0x98024 -> arm @0x98340 -> ctor @0xc8ff0). */
export const ROP4_SAVE_FRAME = Object.freeze({
  verb: 2, frame: 28, cls: 'SelSaveSlotFrame', ctor: 0xc8ff0, uiScene: '14_NEW_LOAD',
  sceneLoad: 0x98224, openVia: 'SelectSystemMenu(0) gate pass @0x971e4 -> ChangeFrame(2,28) @0x97258',
  preRender: 0xc8ba4, postRender: 0xc8660, onPressed: 0xc8280, onReleased: 0xc8538,
  doSaveSlot: 0xc8160, closePop: 0xc818c, setWarnPop: 0xc8390, isSaveAbleSlot: 0xc84d8,
});

/** The native trio (`isSaveAbleSlot @0xc84d8`: `cmp #2 @0xc84ec`). */
export const ROP4_SAVE_SLOTS = 3;

/** QuickSave handoff (`DoSaveSlot @0xc8160`). */
export const ROP4_QUICKSAVE_HANDOFF_ROP4 = Object.freeze({
  mode: 1, modeAddr: 0xc8168, // `mov ip,#1` ([GameApp+0x10] := 1)
  changeFrame: Object.freeze([2, 13]), changeAddr: 0xc8180,
  processSave: 0xc5da8,
  busy: 'ProcessSave @0xc5da8 states: 1->2 @0xc5e74 (dialog at ((W>>1)-80,(H>>1)-40) @0xc5b6c), 2->3 @0xc5e68 (complete msg [r5+0x84] GetText(0x14..0x17) @0xc5e60/@0xc5ea4: bank strings 20 "3번 슬롯 저장 완료" / 23 "저장 완료"), tap exits QuickQuit @0xc59ac -> ChangeFrame(3,2) @0xc59f4 arm',
  portVerdict: 'the port writes the slot envelope through save4.js `saveRoP4Slot(storage, session, {slot})` in the SAME tap (tap-driven host: the busy dialog is a paint state, not a frame queue)',
});

/** Scene-14 blob cells (at = byte offset inside df1882_0). */
export const SAVE_SCENE14_BLOBS = Object.freeze({
  record: UISCENE_BLOB_ROP4.record,
  comps: Object.freeze({
    0: Object.freeze({ at: 12752, label: '01_m_bg', x: 0, y: 0, wp: 0, hp: 0, art: 54, frame: null }),
    1: Object.freeze({ at: 12771, label: '05_time_bg', x: -131, y: -119, wp: 50, hp: 50, art: 91, frame: null }),
    2: Object.freeze({ at: 12793, label: '05_time_chain', x: -171, y: -245, wp: 50, hp: 50, art: 92, frame: null }),
    3: Object.freeze({ at: 12818, label: '04_c_back', x: 92, y: 93, wp: 50, hp: 50, art: 50, frame: Object.freeze({ dx: 1, dy: -1, w: 50, h: 24 }) }),
    4: Object.freeze({ at: 12847, label: 'newload_01', x: -109, y: -85, wp: 50, hp: 50, art: 101, frame: Object.freeze({ dx: 0, dy: 5, w: 225, h: 47 }) }),
    5: Object.freeze({ at: 12877, label: 'newload_02', x: -108, y: -24, wp: 50, hp: 50, art: 101, act: 2, frame: Object.freeze({ dx: 0, dy: 5, w: 225, h: 47 }) }),
    6: Object.freeze({ at: 12907, label: 'newload_03', x: -107, y: 38, wp: 50, hp: 50, art: 101, act: 4, frame: Object.freeze({ dx: 0, dy: 5, w: 225, h: 47 }) }),
    7: Object.freeze({ at: 12937, label: '00_c_popb', x: -81, y: -67, wp: 50, hp: 50, art: 3, frame: null }),
    8: Object.freeze({ at: 12958, label: '00_c_popclos', x: 66, y: -60, wp: 50, hp: 50, art: 2, frame: Object.freeze({ dx: 0, dy: 0, w: 17, h: 17 }) }),
    9: Object.freeze({ at: 12990, label: 'btn_ok', x: -54, y: 23, wp: 50, hp: 50, art: 102, frame: Object.freeze({ dx: 11, dy: 7, w: 34, h: 26 }) }),
    10: Object.freeze({ at: 13016, label: 'btn_no', x: 8, y: 23, wp: 50, hp: 50, art: 103, frame: Object.freeze({ dx: 15, dy: 7, w: 34, h: 26 }) }),
    11: Object.freeze({ at: 13042, label: '00_c_close', x: 118, y: -117, wp: 50, hp: 50, art: 2, frame: Object.freeze({ dx: -7, dy: -3, w: 30, h: 30 }) }),
  }),
});

/** Slot comps in native order: slot N -> comp 4+N (`newload_01..03`). */
export const ROP4_SAVE_SLOT_COMPS = Object.freeze([4, 5, 6]);

/** Overwrite popup text ids (t_ko bank, staged data/t_ko.json). */
export const ROP4_SAVE_TEXT_IDS_ROP4 = Object.freeze({
  empty: 0x23, // 35 "NO DATA" (GetText @0xc86e8; faithful-pinned id)
  unbought: 0x10, // 16 "구입 후 저장가능" (@0xc88c4)
  yes: 0x1f, // 31 "예" (btn_ok label source; button art wire 102)
  no: 0x20, // 32 "아니오" (btn_no label source; button art wire 103)
});

/** Paint colors (PostRender literals). */
export const ROP4_SAVE_TEXT_ROP4 = Object.freeze({
  text: 0x00cbc4ba, textAddr: 0xc8ba0,
  shadow: 0x00222222, shadowAddr: 0xc8b9c,
});

/** Play-time fail-closed word (save-record.md D9 — no gd+0x1890 cell). */
export const ROP4_PLAYTIME_FAIL_CLOSED = 'save:unbuilt-playtime-gd+0x1890 (KGameData playtime u64 has no VM cell — save-record.md D9; needs the playTime4/allClear4 lanes as a vm-rop4.js DIFF)';

function fail(what, msg) {
  throw new RangeError(`rop4 savemenu: ${what} ${msg}`);
}

function blobRect(cell, display) {
  const { w, h } = display;
  const f = cell.frame;
  return Object.freeze({
    x: cell.x + (f ? f.dx : 0) + Math.trunc((cell.wp * w) / 100),
    y: cell.y + (f ? f.dy : 0) + Math.trunc((cell.hp * h) / 100),
    w: f ? f.w : 0,
    h: f ? f.h : 0,
  });
}

/**
 * HH:MM:SS exactly as NL_DrawSlotData divides it (@0xb9640 3,600,000 ->
 * @0xb9670 60,000 -> @0xb9724 1,000, ':' 0x3a @0xb9614). Null (no cell)
 * never reaches here — the CALLER fails the line closed by name.
 */
export function formatRoP4PlayTime(playTimeMs) {
  if (!Number.isInteger(playTimeMs) || playTimeMs < 0) {
    fail('playtime', `u64 ms integer required (NL_DrawSlotData @0xb963c reads a whole millisecond count), got ${String(playTimeMs)}`);
  }
  const hours = Math.floor(playTimeMs / 3600000);
  const minutes = Math.floor((playTimeMs % 3600000) / 60000);
  const seconds = Math.floor((playTimeMs % 60000) / 1000);
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/** isSaveAbleSlot @0xc84d8 as the port models it: slot 0 true, slots 1/2
 *  only when the host's LIVE buy flags say so (CashData gd+0x1845 bit5 /
 *  gd+0x1847 bit7 through CheckBuyItem @0x91404 @0xc8510); slot > 2 throws. */
export function roP4SaveSlotSaveable(slot, gates = null) {
  if (!Number.isInteger(slot) || slot < 0 || slot >= ROP4_SAVE_SLOTS) {
    fail(`slot ${String(slot)}`, 'outside the native trio (isSaveAbleSlot rejects > 2 @0xc84f4 — never a silent clamp)');
  }
  if (slot === 0) return true;
  return gates && Array.isArray(gates.slotBuy) ? gates.slotBuy[slot] === true : false;
}

/**
 * Lay the three slot lines out at the LIVE halves.
 * @param slots the save-store rows (one per slot, save4.js `listRoP4Slots`
 *   shape: `{slot, present, ok, envelope}`) — the reader decides what paints.
 * @param table10 the parsed Table 10 (df1592_0 via minimap4.js) for the map
 *   title by `saveByte4`; bank the decoded t_ko strings (optional; ids are
 *   carried either way).
 * @param playTimeMs the LIVE play-time cell when one exists (none today —
 *   omitted => the time part fails closed by name, D9).
 */
export function buildRoP4SaveSlotsPage({
  w, h, slots = [], table10 = null, bank = null, playTimeMs = null, gates = null, popupSlot = null,
} = {}) {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) {
    fail('layout', `LIVE display halves {w,h} required (DEVICE-DERIVED [graphics+0x20]/[+0x24] — never baked), got ${JSON.stringify({ w, h })}`);
  }
  const display = Object.freeze({ w, h });
  const rows = ROP4_SAVE_SLOT_COMPS.map((comp, slot) => {
    const cell = SAVE_SCENE14_BLOBS.comps[comp];
    const rect = blobRect(cell, display);
    const record = slots[slot] ?? null;
    const occupied = !!record?.present;
    const checkpoint = record?.ok ? record.envelope?.checkpoint ?? null : null;
    const saveable = roP4SaveSlotSaveable(slot, gates);
    const line = { slot, comp, occupied, saveable };
    if (occupied && checkpoint) {
      // NL_DrawSlotData reads: map title (@0xb9604 ldrsb +4 — the port's
      // saveByte4 DGame lane @0x8ec84) through Table 10 (goalTextFor); NO
      // calendar date ever.
      if (table10 && Number.isInteger(checkpoint.saveByte4)) {
        try {
          line.mapTitle = goalTextFor(table10, checkpoint.saveByte4).mapTitle;
        } catch (error) {
          line.mapTitleFailClosed = `savemenu: ${String(error?.message ?? error)}`;
        }
      } else {
        line.mapTitleFailClosed = 'save:unbuilt-table10 (df1592_0 unserved — title id carried: saveByte4 '
          + String(checkpoint.saveByte4) + ')';
      }
      // [rop4-parity-saves] NL_SetSlotData @0x98dc reads EACH slot's K record
      // (`FS_LoadSlotKData @0x9998`: u64 play time at +0, `@0xb99dc ldrd`) — the
      // per-slot `kgame4.playTimeMs` of the stored checkpoint; an explicit
      // `playTimeMs` argument (a caller that already holds the ms) overrides it.
      const slotPlay = checkpoint.kgame4?.playTimeMs;
      const shown = Number.isInteger(playTimeMs) ? playTimeMs
        : (Number.isInteger(slotPlay) && slotPlay >= 0 ? slotPlay : playTimeMs);
      line.playTime = Number.isInteger(shown)
        ? formatRoP4PlayTime(shown)
        : ROP4_PLAYTIME_FAIL_CLOSED;
      line.episode = 'slot +0x10 byte (ldrsb @0xb976c +1 @0xb9778) — no port lane; fails closed by name';
    } else if (occupied && !record.ok) {
      line.corrupt = `save:envelope-refused (${String(record?.reason ?? 'corrupt/foreign')})`;
    } else {
      const id = ROP4_SAVE_TEXT_IDS_ROP4.empty;
      line.emptyText = bank && typeof bank[id] === 'string' ? bank[id] : `UNKNOWN-ui-string-${id} (id carried, bank unserved)`;
      if (!saveable) {
        line.unboughtText = bank && typeof bank[ROP4_SAVE_TEXT_IDS_ROP4.unbought] === 'string'
          ? bank[ROP4_SAVE_TEXT_IDS_ROP4.unbought]
          : `UNKNOWN-ui-string-${ROP4_SAVE_TEXT_IDS_ROP4.unbought} (id carried)`;
      }
    }
    return Object.freeze({ ...line, rect, label: cell.label, art: cell.art });
  });
  const popup = popupSlot === null ? null : (() => {
    if (!Number.isInteger(popupSlot) || popupSlot < 0 || popupSlot >= ROP4_SAVE_SLOTS) {
      fail('popup', `popupSlot ${String(popupSlot)} outside the trio`);
    }
    return Object.freeze({
      popupSlot,
      bg: Object.freeze({ comp: 7, rect: blobRect(SAVE_SCENE14_BLOBS.comps[7], display), art: 3 }),
      close: Object.freeze({ comp: 8, rect: blobRect(SAVE_SCENE14_BLOBS.comps[8], display), art: 2 }),
      ok: Object.freeze({ comp: 9, rect: blobRect(SAVE_SCENE14_BLOBS.comps[9], display), art: 102, textId: ROP4_SAVE_TEXT_IDS_ROP4.yes }),
      no: Object.freeze({ comp: 10, rect: blobRect(SAVE_SCENE14_BLOBS.comps[10], display), art: 103, textId: ROP4_SAVE_TEXT_IDS_ROP4.no }),
      via: 'SetWarnPop(true) @0xc8390 @0xc864c ([+0x9a] flag; ClosePop @0xc818c reads [+0x9c])',
    });
  })();
  return Object.freeze({
    display,
    rows: Object.freeze(rows),
    back: Object.freeze({ comp: 3, rect: blobRect(SAVE_SCENE14_BLOBS.comps[3], display), art: 50 }),
    close: Object.freeze({ comp: 11, rect: blobRect(SAVE_SCENE14_BLOBS.comps[11], display), art: 2 }),
    popup,
    lineAnchor: Object.freeze({ dx: -86, dy: 90, note: 'NL_DrawSlotData line anchor (W/2-86, H/2+90) — save-record.md §5 DEVICE-DERIVED; per-line pitch inside the card UNKNOWN (only the cited anchor is pinned)' }),
    colors: ROP4_SAVE_TEXT_ROP4,
  });
}

/** Inclusive AABB hit (`Touch_IsInRegion @0x97e24`); popup wins when up
 *  (native: the [0x9a] branch runs FIRST in @0xc8538). */
export function hitRoP4SaveSlots(plan, x, y) {
  if (!plan || !Array.isArray(plan.rows)) fail('hit', 'plan from buildRoP4SaveSlotsPage required');
  if (!Number.isInteger(x) || !Number.isInteger(y)) return null;
  if (plan.popup) {
    const p = plan.popup;
    for (const part of [p.ok, p.no, p.close]) {
      if (touchInRegion4(x, y, part.rect.x, part.rect.y, part.rect.w, part.rect.h)) {
        return Object.freeze({ kind: 'popup', comp: part.comp });
      }
    }
    return null; // popup active: outside the popup nothing dispatches (@0xc8538 branch)
  }
  for (const row of plan.rows) {
    if (touchInRegion4(x, y, row.rect.x, row.rect.y, row.rect.w, row.rect.h)) {
      return Object.freeze({ kind: 'slot', slot: row.slot, comp: row.comp, row });
    }
  }
  for (const [kind, part] of [['back', plan.back], ['close', plan.close]]) {
    if (touchInRegion4(x, y, part.rect.x, part.rect.y, part.rect.w, part.rect.h)) {
      return Object.freeze({ kind, comp: part.comp });
    }
  }
  return null;
}

/** Host-chrome draw records (assertable, never pixels). */
export function describeRoP4SaveSlotsDraw(plan) {
  if (!plan || !Array.isArray(plan.rows)) fail('draw', 'plan from buildRoP4SaveSlotsPage required');
  const calls = [];
  const art = (id) => `UNKNOWN-ui-auto-wire-${id} (container unstaged; uiauto.md §5) — stroke-only host chrome, cited not composited`;
  for (const row of plan.rows) {
    calls.push(Object.freeze({
      kind: 'save-slot-cell', slot: row.slot, comp: row.comp, label: row.label,
      rect: { ...row.rect }, art: row.art, staged: art(row.art),
      line: row.mapTitle ?? row.emptyText ?? row.corrupt ?? null,
      lineText: row.playTime ?? null,
      colors: { fg: plan.colors.text, shadow: plan.colors.shadow },
    }));
  }
  calls.push(Object.freeze({ kind: 'save-back', comp: 3, rect: { ...plan.back.rect }, art: 50, staged: art(50) }));
  calls.push(Object.freeze({ kind: 'save-close', comp: 11, rect: { ...plan.close.rect }, art: 2, staged: art(2) }));
  if (plan.popup) {
    for (const part of [plan.popup.bg, plan.popup.close, plan.popup.ok, plan.popup.no]) {
      calls.push(Object.freeze({ kind: 'save-popup-part', comp: part.comp, rect: { ...part.rect }, art: part.art, staged: art(part.art), textId: part.textId ?? null }));
    }
  }
  return Object.freeze({
    calls: Object.freeze(calls),
    geometry: `NATIVE: scene-14 (14_NEW_LOAD) blob cells at the LIVE ${plan.display.w}x${plan.display.h} halves (record ${SAVE_SCENE14_BLOBS.record})`,
    transparency: 'no staged pixels composited; black 0x0000 stays opaque per decodeChildToRgba',
  });
}
