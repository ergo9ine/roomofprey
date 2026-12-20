/** RoP6 (회색도시 2) Costume (CharacterMenu, form 20) mode paint: chrome +
 * costume strip rows over the device template.
 *
 * Pure ops (mission-paint idiom). Record: `.analysis/rop6/audit/VPF1-form-art.md`.
 * @module render/rop6/costume-paint
 */
import { planRoP6ImageFont } from './frame.js';
import { getRoP6Text } from '../core/tables.js';

/** [p6-VPF] F3: form-20 chrome sprite blobs (1_19.bin; rects = the cascade
 *  output, verified this round). */
export const ROP6_COSTUME_CHROME = Object.freeze({
  backdrop: 140, // m_sgBackGround anchored (-2,-2,1284,772), set 79 data 0
  contentBg: 256, // m_sgContentAreaBG anchored (461,0,920,768)
  infoTabNoAct: 344, // m_sgInfoTabBtn_NoAct (463,0,235,87)
  infoTabAct: 392, // m_sgInfoTabBtn_Act (463,0,235,87)
  costumeTabNoAct: 596, // m_sgCostumeTabBtn_NoAct (696,0,235,87)
  costumeTabAct: 644, // m_sgCostumeTabBtn_Act (696,0,235,87)
  infoEffect0: 508, // m_sgInfoTab_Effect0 (512,-8,138,105) set86 data9 shine
  costumeEffect0: 760, // m_sgCostumeTab_Effect0 (745,-8,138,105) set86 data9 shine
  infoEffect1: 10672, // m_sgInfoTab_Effect1 (456,-6,141,90) set99 data0 shine
  costumeEffect1: 10756, // m_sgCostumeTab_Effect1 (692,-6,141,90) set99 data0 shine
  infoBg0: 1104, // m_sgInfoFile_BG0 (463,86,822,203)
  infoBg1: 1188, // m_sgInfoFile_BG1 (463,86,822,203)
  infoBoundLine: 1368, // m_sgInfoFile_BoundLine (434,169,800,4)
  infoNewMark: 1484, // m_sgInfoFile_NewMark (484,78,73,52)
  bound0: 1896, // m_sgCostume_BoundLine0 (463,83,1200,128)
  bound1: 1980, // m_sgCostume_BoundLine1 (463,332,1200,128)
  bound2: 2064, // m_sgCostume_BoundLine2 (463,582,1200,128)
  headLeft: 2180, // m_sgCostume_Head_LeftBtn (463,187,63,81)
  headRight: 2264, // m_sgCostume_Head_RightBtn (1217,187,63,81)
  bodyLeft: 5004, // m_sgCostume_Body_LeftBtn (463,439,63,81)
  bodyRight: 5088, // m_sgCostume_Body_RightBtn (1217,439,63,81)
  defaultBtn: 7796, // m_sgCostume_DefaultBtn (458,579,192,81)
  cashBtn: 7996, // m_sgCashShopBtn (1214,582,66,66)
  rateBg: 8588, // m_sgTotalComplateRateBG (309,737,153,32)
  charLeft: 8704, // m_sgCharacterList_LeftBtn (464,638,86,130)
  charRight: 8788, // m_sgCharacterList_RightBtn (1194,638,86,130)
  charBtnNoAct: 8924, // m_sgCharacterBtn_NoAct (549,639,129,130)
  charBtnAct: 8972, // m_sgCharacterBtn_Act (549,639,129,130)
  cancel: 10588, // m_sgCancelBtn anchored (-4,0,135,106)
});

/** [p6-VPF] F3: strip areas, ANCHORED (cascade @2312/@5136). */
export const ROP6_COSTUME_STRIP_AREAS = Object.freeze([
  Object.freeze({ x: 532, y: 144, w: 676, h: 176 }),
  Object.freeze({ x: 532, y: 395, w: 676, h: 176 }),
]);
export const ROP6_COSTUME_STRIP_STRIDE = 162; // shipped row art is 162x162 (mount cite)

/** Part-tab captions (shipped SET_07[21] / SET_07[22] canonical defaults),
 *  locked-slot caption (SET_07[25]), and native rate ImageFont config. */
export const ROP6_COSTUME_TAB_LABELS = Object.freeze({ info: '인물정보', costume: '복장변경' });
export const ROP6_COSTUME_LOCKED_CHAR_LABEL = '???';
export const ROP6_COSTUME_RATE_FONT = Object.freeze({
  set: 99,
  baseImg: 7,
  tracking: 0,
  height: 17,
  alignFlags: 0x12,
  match: Object.freeze({
    48: 7, 49: 8, 50: 9, 51: 10, 52: 11, 53: 12, 54: 13, 55: 14, 56: 15, 57: 16, 37: 4,
  }),
});
export const ROP6_COSTUME_TOTAL_RATE_RECT = Object.freeze({ x: 409, y: 743, w: 30, h: 17 });
// Glyph fills are the EFont default white (native costume_default tab
// and char-name texts record #ffffff); the SetNOLFontColor words are
// outline inks carried as `shadow` (tab Act #ffffff / NoAct #d7d3be,
// char names #928e78). Name/title/bio constants were the outline words
// misread as fills.
export const ROP6_COSTUME_TEXT_STYLE = Object.freeze({
  tabActive: 0xffffffff, tabInactive: 0xffffffff, name: 0xffffffff, bio: 0xffffffff,
  title: 0xffffffff, rate: 0xffffffff, slot: 1, alignCenter: 0x12, alignLeft: 0x11,
  tabActiveShadow: 0xffffffff, tabInactiveShadow: 0xffd7d3be, charShadow: 0xff928e78,
  bioShadow: 0xff979777, titleShadow: 0xffe5e5c9,
});

function readSet07Label(tables, row) {
  const s7 = tables?.sheets?.SET_07;
  if (!s7 || !s7.rows || row < 0 || row >= s7.count) return '';
  const dv = new DataView(s7.rows.buffer, s7.rows.byteOffset, s7.rows.byteLength);
  return getRoP6Text(tables, dv.getUint32(row * s7.stride, true)) || '';
}

function costumeTabLabels(screen) {
  const info = (typeof screen?.tabLabels?.info === 'string' && screen.tabLabels.info)
    || readSet07Label(screen?.tables, 21)
    || ROP6_COSTUME_TAB_LABELS.info;
  const costume = (typeof screen?.tabLabels?.costume === 'string' && screen.tabLabels.costume)
    || readSet07Label(screen?.tables, 22)
    || ROP6_COSTUME_TAB_LABELS.costume;
  return { info, costume };
}

function costumeLockedCharLabel(screen) {
  return (typeof screen?.lockedCharLabel === 'string' && screen.lockedCharLabel)
    || readSet07Label(screen?.tables, 25)
    || ROP6_COSTUME_LOCKED_CHAR_LABEL;
}

function costumeHasSelectedChar(screen) {
  const idx = Number.isInteger(screen?.charIndex) ? screen.charIndex : null;
  if (idx !== null && idx < 0) return false;
  if (Number.isInteger(screen?.selectedIndex) && screen.selectedIndex < 0) return false;
  const roster = costumeFallbackRoster(screen);
  if (roster.length > 0 && roster.every((e) => e && e.unlocked === false)) return false;
  if (idx !== null) {
    const match = roster.find((e) => e && (e.idx === idx || e.charIndex === idx));
    if (match && match.unlocked === false) return false;
  }
  return true;
}

/** Completion rate: prefer an explicit host/profile value, return 0 when no
 *  character is unlocked/selected, else count owned rows across both parts. */
export function rop6CostumeCompletionRate(screen) {
  if (screen && Number.isInteger(screen.completionRate)) return screen.completionRate;
  if (!costumeHasSelectedChar(screen)) return 0;
  let owned = 0;
  let total = 0;
  for (let part = 0; part <= 1; part += 1) {
    let listing = null;
    try {
      listing = typeof screen?.listing === 'function' ? screen.listing(part) : null;
    } catch {
      continue; // expected: a missing part listing contributes no rows
    }
    for (const row of listing && Array.isArray(listing.rows) ? listing.rows : []) {
      if (!row) continue;
      total += 1;
      if (row.owned === true || (Number.isInteger(row.state) && row.state > 1)) owned += 1;
    }
  }
  return total > 0 ? Math.trunc((100 * owned) / total) : 0;
}

const ROP6_INFO_BASE_Y = 86;
const ROP6_INFO_ROW_PITCH = 203; // m_pnlInfoFileBase @1016 (h=203)
const ROP6_INFO_MAX_VISIBLE = 3; // m_pnlInfoBase @976 (h=584)

/** [P6-UI-21] Text anchors over the form-20 art (design px). */
export const ROP6_COSTUME_TEXT_AREAS = Object.freeze({
  // Tab label panels (440/692 anchored): the device draws the caption
  // centred in the panel, not the tab sprite.
  infoTab: Object.freeze({ x: 491, y: 22, w: 180, h: 35 }),
  costumeTab: Object.freeze({ x: 724, y: 22, w: 180, h: 35 }),
  // [P1-18] Left portrait/header block: x135..457 stays left of the char
  // arrows (464/1194) and the 5-slot carousel (549..1194, 638..768), and
  // ends above the rate strip (737) — zero overlap with any of them.
  charName: Object.freeze({ x: 135, y: 696, w: 322, h: 32 }),
  charBio: Object.freeze({ x: 135, y: 620, w: 322, h: 68 }),
  rate: Object.freeze({ x: 209, y: 737, w: 245, h: 32 }),
});

function costumeFallbackName(screen) {
  const roster = costumeFallbackRoster(screen);
  const idx = Number.isInteger(screen?.charIndex) ? screen.charIndex : 0;
  const match = roster.find((e) => e && (e.idx === idx || e.charIndex === idx)) ?? roster[idx] ?? null;
  if (!match || match.unlocked === false || typeof match.name !== 'string') return '';
  return /^#\d+$/.test(match.name) ? '' : match.name;
}

function costumeInfoBio(info) {
  const direct = info?.bio || info?.characterBio || '';
  if (direct) return direct;
  if (!Array.isArray(info?.items)) return '';
  const first = info.items.find((it) => it && it.unlocked !== false && (it.detail || it.title));
  return first ? (first.detail || first.title) : '';
}

function costumeInfoMeta(screen) {
  if (!costumeHasSelectedChar(screen)) return { name: '', bio: '' };
  let info = null;
  try {
    info = typeof screen?.infoList === 'function' ? screen.infoList() : null;
  } catch {
    info = null; // expected: a table-less mount has no profile rows
  }
  const name = info?.characterName || costumeFallbackName(screen);
  return { name, bio: costumeInfoBio(info) };
}

function pushCostumeText(ops, area, spec = {}) {
  const rect = ROP6_COSTUME_TEXT_AREAS[area];
  const align = spec.align ?? 'center';
  const op = {
    t: 'text', area, str: spec.str, x: align === 'left' ? rect.x : rect.x + (rect.w >> 1),
    y: rect.y + (rect.h >> 1), w: rect.w,
    mode: align === 'left' ? ROP6_COSTUME_TEXT_STYLE.alignLeft : ROP6_COSTUME_TEXT_STYLE.alignCenter,
    align, color: spec.color, shadow: spec.shadow,
    slot: spec.slot ?? ROP6_COSTUME_TEXT_STYLE.slot, alpha: 100, rectProof: 'byte',
  };
  if (spec.clip) op.clip = spec.clip;
  ops.push(op);
}

/** Short bio for the 68px-tall `charBio` band (620..688, above `charName`
 *  at y=696): collapse whitespace, keep short bios verbatim, else the first
 *  sentence when it fits in 32 chars, else a 32-char ellipsis truncation —
 *  long multi-sentence bios never collide downward into `charName`. */
export function costumeShortBio(raw) {
  const s = String(raw).replace(/\s+/gu, ' ').trim();
  if (!s) return '';
  if (s.length <= 32) return s;
  const m = s.match(/^[^.!?]+[.!?]/u);
  if (m && m[0].trim().length <= 32) return m[0].trim();
  return `${s.slice(0, 31).trimEnd()}…`;
}

function pushCostumeTabText(ops, area, label, active) {
  const S = ROP6_COSTUME_TEXT_STYLE;
  pushCostumeText(ops, area, {
    str: label,
    color: active ? S.tabActive : S.tabInactive,
    shadow: active ? S.tabActiveShadow : S.tabInactiveShadow,
    clip: ROP6_COSTUME_TEXT_AREAS[area],
  });
}

function pushCostumeTotalRateOp(screen, ops) {
  const pct = rop6CostumeCompletionRate(screen);
  const value = String(pct);
  const rect = ROP6_COSTUME_TOTAL_RATE_RECT;
  ops.push({
    t: 'imageNumber',
    op: 'imageNumber',
    area: 'totalRate',
    set: ROP6_COSTUME_RATE_FONT.set,
    baseImg: ROP6_COSTUME_RATE_FONT.baseImg,
    value,
    str: value,
    x: rect.x,
    y: rect.y,
    w: rect.w,
    h: rect.h,
    rect,
    align: ROP6_COSTUME_RATE_FONT.alignFlags,
    alpha: 100,
    digitGap: ROP6_COSTUME_RATE_FONT.tracking,
    height: ROP6_COSTUME_RATE_FONT.height,
    match: ROP6_COSTUME_RATE_FONT.match,
    clip: rect,
    rectProof: 'byte',
  });
}

function pushCostumeSelectedMetaTexts(screen, ops) {
  const S = ROP6_COSTUME_TEXT_STYLE;
  const meta = costumeInfoMeta(screen);
  if (meta.name) pushCostumeText(ops, 'charName', { str: meta.name, color: S.name });
  if (meta.bio) pushCostumeText(ops, 'charBio', { str: costumeShortBio(meta.bio), color: S.bio, shadow: S.bioShadow });
}

/** Bottom 5-character carousel geometry (`1_19.bin`): `m_pnlCharacterListBase`
 *  sits at (549,638) 645x130 = 5 slots of 129. Native `__Draw_CharacterBtn`
 *  places each button at y=638, name panel at (+4,684) 120x35 (center y=701),
 *  and unlocked completion-rate panel at (+40,721) 47x17. */
const ROP6_COSTUME_CHAR_BASE_X = 549;
const ROP6_COSTUME_CHAR_BTN_Y = 638;
const ROP6_COSTUME_CHAR_SLOT_W = 129;
const ROP6_COSTUME_CHAR_NAME_Y = 684;
const ROP6_COSTUME_CHAR_NAME_W = 120;
const ROP6_COSTUME_CHAR_RATE_Y = 721;
const ROP6_COSTUME_CHAR_RATE_W = 116;
const ROP6_COSTUME_CHAR_CLIP = Object.freeze({ x: 549, y: 638, w: 645, h: 130 });
/** Dark charcoal ink for the selected (bright `charBtnAct`) carousel slot. */
const ROP6_COSTUME_CHAR_SELECTED_INK = 0xff222a33;

function costumeApiValue(owner, key) {
  const value = owner?.[key];
  if (value === undefined || value === null) return null;
  if (typeof value !== 'function') return value;
  try {
    return owner[key]();
  } catch {
    return null; // expected: a mount without this window lane contributes no slots
  }
}

function costumeWindowStart(...values) {
  for (const value of values) {
    if (Number.isInteger(value) && value >= 0) return value;
  }
  return 0;
}

function costumeWindowList(win) {
  if (Array.isArray(win)) return win;
  if (!win || typeof win !== 'object') return null;
  const list = win.bands ?? win.slots ?? win.entries ?? win.items ?? win.visible
    ?? win.chars ?? win.characters ?? win.roster ?? win.window ?? null;
  return Array.isArray(list) ? list : null;
}

function normalizeCostumeCharEntry(entry, pos, start) {
  if (typeof entry === 'string') return { charIndex: start + pos, name: entry, unlocked: true };
  if (!entry || typeof entry !== 'object') return null;
  const slotPos = Number.isInteger(entry.slot) ? entry.slot : pos;
  const charIndex = entry.charIndex ?? entry.idx ?? entry.charIdx ?? entry.index ?? (start + slotPos);
  const name = typeof entry.name === 'string' ? entry.name
    : (typeof entry.title === 'string' ? entry.title : '');
  return { ...entry, charIndex, name, unlocked: entry.unlocked !== false };
}

/** First array roster on the screen (`roster`, then `characters`, then
 *  `chars`), or an empty list. Simple branches — no nested ternaries. */
function costumeFallbackRoster(screen) {
  if (Array.isArray(screen?.roster)) return screen.roster;
  if (Array.isArray(screen?.characters)) return screen.characters;
  if (Array.isArray(screen?.chars)) return screen.chars;
  return [];
}

/** [P1-18] Windowed carousel entries: `charListWindow()` when the mount
 *  exposes it, else `charBands()`, else `roster` sliced from the char
 *  window start (`charWindowStart()` / `charIndex` selection). */
function costumeCharEntries(screen) {
  const win = costumeApiValue(screen, 'charListWindow');
  let start = costumeWindowStart(win?.start, win?.windowStart, win?.charWindowStart, win?.charWinStart);
  let list = costumeWindowList(win);
  if (Array.isArray(list) && list.length > 5) list = list.slice(start, start + 5);
  if (!Array.isArray(list)) {
    const bands = costumeApiValue(screen, 'charBands');
    list = Array.isArray(bands) ? bands : null;
  }
  if (!Array.isArray(list)) {
    start = costumeWindowStart(start, costumeApiValue(screen, 'charWindowStart'),
      screen?.charWindowStart, screen?.charWinStart);
    const roster = costumeFallbackRoster(screen);
    list = roster.slice(start, start + 5);
  }
  return list.slice(0, 5).map((entry, i) => normalizeCostumeCharEntry(entry, i, start));
}

const ROP6_COSTUME_SLOT_RATE_KEYS = Object.freeze([
  'rateText', 'compRateText', 'rate', 'completionRate', 'compRate',
  'completeRate', 'pct', 'percent', 'achievementRate', 'achievement',
]);

function costumeSlotRateText(entry, screen, selected) {
  let raw;
  for (const key of ROP6_COSTUME_SLOT_RATE_KEYS) {
    if (entry?.[key] !== undefined && entry?.[key] !== null) { raw = entry[key]; break; }
  }
  const value = (raw === undefined || raw === null)
    ? (selected ? rop6CostumeCompletionRate(screen) : 0)
    : raw;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    return trimmed.endsWith('%') ? trimmed : `${trimmed}%`;
  }
  return Number.isFinite(value) ? `${Math.trunc(value)}%` : null;
}

function pushCostumeSlotText(ops, spec) {
  ops.push({
    t: 'text', ...spec,
    mode: ROP6_COSTUME_TEXT_STYLE.alignCenter, align: 'center',
    shadow: ROP6_COSTUME_TEXT_STYLE.charShadow,
    slot: ROP6_COSTUME_TEXT_STYLE.slot, alpha: 100, rectProof: 'byte',
  });
}

function pushOneCostumeCharSlot(ops, slot, entry, ctx) {
  const baseX = ROP6_COSTUME_CHAR_BASE_X + slot * ROP6_COSTUME_CHAR_SLOT_W;
  const unlocked = entry !== null && entry.unlocked !== false;
  const selected = unlocked && ctx.selectedIdx !== null && entry.charIndex === ctx.selectedIdx;
  ops.push({
    t: 'blob', name: `charSlot${slot}`,
    off: selected ? ROP6_COSTUME_CHROME.charBtnAct : ROP6_COSTUME_CHROME.charBtnNoAct,
    x: baseX, y: ROP6_COSTUME_CHAR_BTN_Y, state: 1, rectProof: 'blob',
    clip: ROP6_COSTUME_CHAR_CLIP,
  });
  if (!entry) return;
  const label = unlocked ? entry.name : ctx.lockedLabel;
  if (label) {
    pushCostumeSlotText(ops, {
      area: `charSlot${slot}-name`, str: label,
      x: baseX + 4 + (ROP6_COSTUME_CHAR_NAME_W >> 1), y: ROP6_COSTUME_CHAR_NAME_Y + 17,
      w: ROP6_COSTUME_CHAR_NAME_W,
      color: selected ? ROP6_COSTUME_CHAR_SELECTED_INK : ROP6_COSTUME_TEXT_STYLE.name,
      clip: ROP6_COSTUME_CHAR_CLIP,
    });
  }
  if (!unlocked) return;
  const rateText = costumeSlotRateText(entry, ctx.screen, selected);
  if (rateText) {
    pushCostumeSlotText(ops, {
      area: `charSlot${slot}-rate`, str: rateText,
      x: baseX + (ROP6_COSTUME_CHAR_SLOT_W >> 1), y: ROP6_COSTUME_CHAR_RATE_Y + 8,
      w: ROP6_COSTUME_CHAR_RATE_W,
      color: selected ? ROP6_COSTUME_CHAR_SELECTED_INK : ROP6_COSTUME_TEXT_STYLE.rate,
      clip: ROP6_COSTUME_CHAR_CLIP,
    });
  }
}

/** Emit the 5 bottom carousel slots (Act for the selected unlocked character,
 *  NoAct otherwise), drawing locked entries as `SET_07[25]` (`"???"`) with no
 *  per-slot rate text. */
function pushCostumeCharCarousel(screen, ops) {
  const entries = costumeCharEntries(screen);
  const rawSel = Number.isInteger(screen?.charIndex) ? screen.charIndex : null;
  const selectedIdx = rawSel !== null && rawSel >= 0 ? rawSel : null;
  const ctx = { screen, selectedIdx, lockedLabel: costumeLockedCharLabel(screen) };
  for (let slot = 0; slot < 5; slot += 1) {
    pushOneCostumeCharSlot(ops, slot, entries[slot] ?? null, ctx);
  }
}

function pushBlobList(ops, specs) {
  for (const [name, off, x, y, clip] of specs) {
    const op = { t: 'blob', name, off, x, y, state: 1, rectProof: 'blob' };
    if (clip) op.clip = clip;
    ops.push(op);
  }
}

function planCostumeInfoTab(screen, ops, refused) {
  const C = ROP6_COSTUME_CHROME;
  let info = null;
  if (typeof screen?.infoList === 'function') {
    try {
      info = screen.infoList();
    } catch {
      refused.push('rop6-costume-info-threw');
    }
  }
  const items = info && Array.isArray(info.items) ? info.items : [];
  const limit = Math.min(items.length, ROP6_INFO_MAX_VISIBLE);
  for (let i = 0; i < limit; i += 1) {
    const item = items[i];
    if (!item) continue;
    const rowY = ROP6_INFO_BASE_Y + i * ROP6_INFO_ROW_PITCH;
    const clip = { x: 463, y: ROP6_INFO_BASE_Y, w: 817, h: 584 };
    // Locked profile rows build no file clone on device (native
    // costume_default info base is empty at fresh-GS profile states).
    if (!item.unlocked) continue;
    ops.push({ t: 'blob', name: `info${i}Bg`, off: C.infoBg0, x: 463, y: rowY, state: 1, rectProof: 'blob', clip });
    // IndexBG plate (set94 img1, panel @1236 row-local (34,26,66,55)).
    ops.push({
      t: 'strip', area: `info${i}-indexBg`, set: 94, cut: 1,
      x: 497, y: rowY + 26, w: 66, h: 55, rectProof: 'byte',
    });
    ops.push({ t: 'blob', name: `info${i}Bound`, off: C.infoBoundLine, x: 434, y: rowY + 83, state: 1, rectProof: 'blob', clip });
    if (item.unread) {
      ops.push({ t: 'blob', name: `info${i}New`, off: C.infoNewMark, x: 484, y: rowY - 8, state: 1, rectProof: 'blob', clip });
    }
    ops.push({
      t: 'text', area: `info${i}-index`, str: String(i + 1).padStart(2, '0'),
      x: 530, y: rowY + 53, w: 66, mode: 0x12, align: 'center', color: 0xff2f2f34, slot: 1, alpha: 100, rectProof: 'byte',
    });
    if (item.title) {
      ops.push({
        t: 'text', area: `info${i}-title`, str: item.title,
        x: 568, y: rowY + 53, w: 617, mode: 0x11, align: 'left', color: 0xffc9e5e5, slot: 0, alpha: 100, rectProof: 'byte',
      });
    }
    if (item.detail) {
      ops.push({
        t: 'text', area: `info${i}-detail`, str: item.detail,
        x: 518, y: rowY + 131, w: 668, mode: 0x11, align: 'left', color: 0xff779797, slot: 1, alpha: 100, rectProof: 'byte',
      });
    }
  }
}

function planCostumeStripPart(screen, ops, refused, part) {
  let listing = null;
  try {
    listing = screen.listing(part);
  } catch {
    refused.push(`rop6-costume-listing-threw-${part}`);
    return;
  }
  const rows = listing && Array.isArray(listing.rows) ? listing.rows : [];
  if (!rows.some((r) => r && r.art && Number.isInteger(r.art.set))) return;
  const win = listing.window ?? { start: 0, count: rows.length, stride: ROP6_COSTUME_STRIP_STRIDE };
  const area = ROP6_COSTUME_STRIP_AREAS[part];
  const stride = win.stride ?? ROP6_COSTUME_STRIP_STRIDE;
  for (let k = win.start; k < Math.min(win.start + win.count, rows.length); k += 1) {
    const row = rows[k];
    if (!row || !row.art || !Number.isInteger(row.art.set)) continue;
    const rx = area.x + (k - win.start) * stride;
    ops.push({
      t: 'strip', area: `part${part}row${k}`, set: row.art.set, cut: row.art.cut ?? 0,
      x: rx, y: area.y, w: stride, h: stride,
      rectProof: 'byte',
    });
    if (row.name) {
      ops.push({
        t: 'text', area: `part${part}row${k}-title`, str: row.name,
        x: rx + (stride >> 1), y: area.y + 148, w: stride,
        mode: ROP6_COSTUME_TEXT_STYLE.alignCenter, align: 'center',
        color: ROP6_COSTUME_TEXT_STYLE.title, slot: ROP6_COSTUME_TEXT_STYLE.slot,
        alpha: 100, rectProof: 'byte',
      });
    }
  }
}

/** [p6-VPF] F3: ops plan for CharacterMenu (form 20). Branches on `screen.mode`:
 *  `0` = Info tab active + profile info rows; `1` (default) = Costume tab active
 *  + costume chrome + catalog-fed strip rows. */
export function planRoP6CostumePaint(screen) {
  const refused = [];
  const ops = [];
  const C = ROP6_COSTUME_CHROME;
  const infoMode = screen?.mode === 0;
  const tabLabels = costumeTabLabels(screen);
  // Form-20 regOrder (1_19.bin): backdrop140, content256, tabs304/556 (each
  // tab sprite followed by its caption and active shine), info976 / costume1796
  // containers, rateBg8588 + totalRate ImageFont8636, char arrows8668/8752,
  // char-list8836, cancel10552, active Effect1.
  pushBlobList(ops, [
    ['backdrop', C.backdrop, -2, -2, { x: 0, y: 0, w: 1280, h: 768 }],
    ['contentBg', C.contentBg, 461, 0, { x: 461, y: 0, w: 819, h: 768 }],
    ['infoTab', infoMode ? C.infoTabAct : C.infoTabNoAct, 463, 0, { x: 463, y: 0, w: 235, h: 87 }],
  ]);
  pushCostumeTabText(ops, 'infoTab', tabLabels.info, infoMode);
  if (infoMode) {
    pushBlobList(ops, [['infoEffect0', C.infoEffect0, 512, -8, { x: 512, y: 0, w: 135, h: 87 }]]);
  }
  pushBlobList(ops, [
    ['costumeTab', infoMode ? C.costumeTabNoAct : C.costumeTabAct, 696, 0, { x: 696, y: 0, w: 235, h: 87 }],
  ]);
  pushCostumeTabText(ops, 'costumeTab', tabLabels.costume, !infoMode);
  if (!infoMode) {
    pushBlobList(ops, [['costumeEffect0', C.costumeEffect0, 745, -8, { x: 745, y: 0, w: 135, h: 87 }]]);
  }
  if (infoMode) {
    planCostumeInfoTab(screen, ops, refused);
  } else {
    pushBlobList(ops, [
      ['bound0', C.bound0, 463, 82, { x: 463, y: 82, w: 817, h: 93 }],
      ['bound1', C.bound1, 463, 332, { x: 463, y: 332, w: 817, h: 93 }],
      ['bound2', C.bound2, 463, 582, { x: 463, y: 582, w: 817, h: 93 }],
      ['headLeft', C.headLeft, 463, 187],
      ['headRight', C.headRight, 1217, 187],
    ]);
    planCostumeStripPart(screen, ops, refused, 0);
    pushBlobList(ops, [
      ['bodyLeft', C.bodyLeft, 463, 439],
      ['bodyRight', C.bodyRight, 1217, 439],
    ]);
    planCostumeStripPart(screen, ops, refused, 1);
    pushBlobList(ops, [
      ['defaultBtn', C.defaultBtn, 458, 579],
      ['cashBtn', C.cashBtn, 1214, 582],
    ]);
  }
  pushBlobList(ops, [
    ['rateBg', C.rateBg, 309, 737, { x: 309, y: 737, w: 153, h: 31 }],
  ]);
  pushCostumeTotalRateOp(screen, ops);
  pushBlobList(ops, [
    ['charLeft', C.charLeft, 464, 638, { x: 464, y: 638, w: 86, h: 130 }],
    ['charRight', C.charRight, 1194, 638, { x: 1194, y: 638, w: 86, h: 130 }],
  ]);
  pushCostumeCharCarousel(screen, ops);
  pushBlobList(ops, [
    ['cancel', C.cancel, -4, 0, { x: 0, y: 0, w: 131, h: 106 }],
  ]);
  // Active tab's Effect1 shine after cancel (native info Effect1 at
  // (456,-6) set99 data0, clip [456,0,141,84]).
  if (infoMode) {
    pushBlobList(ops, [['infoEffect1', C.infoEffect1, 456, -6, { x: 456, y: 0, w: 141, h: 84 }]]);
  } else {
    pushBlobList(ops, [['costumeEffect1', C.costumeEffect1, 692, -6, { x: 692, y: 0, w: 141, h: 84 }]]);
  }
  pushCostumeSelectedMetaTexts(screen, ops);
  return { ops, refused };
}

function imageNumberConfigOf(op) {
  return {
    set: op.set,
    tracking: Number.isInteger(op.digitGap) ? op.digitGap : 0,
    height: Number.isInteger(op.height) ? op.height : ROP6_COSTUME_RATE_FONT.height,
    alignFlags: Number.isInteger(op.align) ? op.align : ROP6_COSTUME_RATE_FONT.alignFlags,
    match: op.match || ROP6_COSTUME_RATE_FONT.match,
  };
}

function paintCostumeImageNumber(op, target, art, painted, refused) {
  const direct = typeof target?.imageNumber === 'function'
    ? target.imageNumber
    : (typeof target?.drawImageNumber === 'function' ? target.drawImageNumber : null);
  if (direct) {
    direct.call(target, op);
    painted.imageNumber += 1;
    return;
  }
  if (typeof target?.strip !== 'function' || typeof art?.strip !== 'function') {
    painted.skipped += 1;
    refused.push(`rop6-costume-imageNumber-no-target-${op.area || '?'}`);
    return;
  }
  const cfg = imageNumberConfigOf(op);
  const box = op.rect || { x: op.x, y: op.y, w: op.w ?? 0, h: op.h ?? cfg.height };
  const fontPlan = planRoP6ImageFont(String(op.value ?? '0'), box, cfg, {
    glyphSize: (img) => art.strip(op.set, img),
  });
  let drew = 0;
  for (const g of fontPlan.glyphs) {
    if (!art.strip(op.set, g.image)) {
      painted.skipped += 1;
      refused.push(`rop6-costume-imageNumber-missing-${op.set}:${g.image}`);
      continue;
    }
    target.strip(op.set, g.image, g.x, g.y, g.w, g.h, { clip: op.clip ?? null, alpha: op.alpha ?? 100 });
    drew += 1;
  }
  if (drew > 0) painted.imageNumber += drew;
}

function paintCostumeTextOp(op, target, painted, refused) {
  if (!op.str || typeof target?.text !== 'function') {
    painted.skipped += 1;
    refused.push(`rop6-costume-text-${!op.str ? 'empty' : 'no-target'}-${op.area || '?'}`);
    return;
  }
  target.text(op.str, op.x, op.y, {
    area: op.area, w: op.w, mode: op.mode, align: op.align, color: op.color, shadow: op.shadow,
    slot: op.slot, alpha: op.alpha, ...(op.clip ? { clip: op.clip } : {}),
  });
  painted.text += 1;
}

function paintOneCostumeOp(op, target, art, painted, refused) {
  if (op.t === 'strip') {
    const im = typeof art?.strip === 'function' ? art.strip(op.set, op.cut) : null;
    if (!im) { painted.skipped += 1; refused.push(`rop6-costume-strip-missing-${op.set}:${op.cut}`); return; }
    target.strip(op.set, op.cut, op.x, op.y, op.w, op.h);
    painted.strip += 1;
    return;
  }
  if (op.t === 'imageNumber') { paintCostumeImageNumber(op, target, art, painted, refused); return; }
  if (op.t === 'blob') {
    const b = typeof art?.blob === 'function' ? art.blob(op.off) : null;
    if (!b) { painted.skipped += 1; refused.push(`rop6-costume-blob-missing-${op.off}`); return; }
    target.blitBlob(op.off, op.x, op.y, { state: op.state, clip: op.clip ?? null });
    painted.blob += 1;
    return;
  }
  if (op.t === 'text') { paintCostumeTextOp(op, target, painted, refused); return; }
  painted.skipped += 1;
  refused.push(`rop6-costume-unknown-op-${op.t || '?'}`);
}

/** [p6-VPF] F3: execute a costume plan onto `target` (`blitBlob/strip/text/imageNumber`)
 *  with `art` (`blob(off)->{}|null`, `strip(set,cut)->{w,h}|null`).
 *  Returns counts + named refusals. */
export function paintRoP6CostumePlan(plan, target, art) {
  const refused = [...(plan.refused || [])];
  const painted = { blob: 0, strip: 0, text: 0, imageNumber: 0, skipped: 0 };
  for (const op of plan.ops || []) {
    if (!op || typeof op.t !== 'string') {
      painted.skipped += 1;
      refused.push('rop6-costume-unknown-op-null');
      continue;
    }
    try {
      paintOneCostumeOp(op, target, art, painted, refused);
    } catch {
      painted.skipped += 1;
      refused.push(`rop6-costume-paint-threw-${op.area || op.name || op.t || '?'}`);
    }
  }
  return { painted, refused };
}
