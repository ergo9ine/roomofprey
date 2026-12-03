/** RoP6 (회색도시 2) dialogue surface: the talk box, its reveal, and choices.
 *
 * This is the surface the player spends the most time on, so it is settled from
 * pack-6's OWN bytes — nothing inherited from pack 5's `src/ui/rop5/dialogue.js`.
 * Provenance (all re-derived this round; record `.analysis/rop6/audit/O-screens.md`):
 *
 *  TALK (form 2, `cBaseFormTalk`/driver `EventTalk`, registry cite
 *  `ManageShowForm<EventTalk> @0x163e99`, PrintTalk lanes `ShowPrintWindow
 *  @0x163b50` / `ShowNarrWindow @0x163928` in `src/ui/rop6/forms.js`):
 *   - op64 PrintTextStart @0x14a4c8 -> @0x163d5c (vm.js case 64): a talk line is
 *     {speaker:i16@8, voice:i16@10, text:u32@12 bank string}; it sets
 *     `typing=true, ack=false` and parks the `text` wait (release verb
 *     `advanceText` -> [ev+0xec]). The reveal is typewriter-gated; a player tap
 *     on the talk panel releases it. NO sound leg (p6 fwd=8 carries 3 args; p5's
 *     voice-sound split into ops 93..99 — do NOT reuse p5's 4-arg shape).
 *   - op65/66 SetPrintInputType @0x14a4e6/@0x14a504 (vm.js cases 65/66):
 *     inputMode a; auto-advance timer = a==0 ? b : 0. op67 @0x14a224
 *     ShowPrintWindow(obj,0) hides+resets the box.
 *   - The reveal-skip control: form 2 ships TWO always-visible touchable panels
 *     (authored id-word 0x4001, bit15 clear): @836 rect (0,0,1281,769) = the
 *     tap-anywhere-advance surface (its own full-frame swallow covers the band),
 *     and @900 rect (999,0,236,53) = the top-right skip/auto toggle. The rest
 *     (@868/@932/@964) are authored HIDDEN (id-word 0xc001: bit15 set), revealed
 *     only at Show.
 *
 *  CHOICES (form 4 `cBaseFormSel2` / form 5 `cBaseFormSel3`, registry cites
 *  `ManageShowForm<EventSelectTwo> @0x164205` / `<EventSelectThree> @0x164441`;
 *  the wrapper itself is reached by dispatch-lane, J-ui §2 — never absence):
 *   - op100 SetSelectStart @0x14ade2 -> @0x163cbc (T @0x1b4dc0) stores the form
 *     flag `[+0xc]` (cmd@10) and rows `[+0xd]` = flag ? 3 : 2, plus the seconds
 *     `[+0x14]` and default branch `[+0x12]`; timed selects pre-highlight row 0.
 *     op101 SetSelectQ @0x111751 (exact p5 join; the question also prints through
 *     the talk box), op102 SetSelectA @0x111795 (T @0x1b3e34; Sel2 keeps at most
 *     TWO answers, Sel3 at most THREE — a third Sel2 answer is DROPPED, e.g.
 *     25033/48204), op103 ShowSelect @0x14acae -> @0x164538 (T @0x1b563c) mounts
 *     form 4 for flag 0 / form 5 for flag 1 (`roP6ChoiceForm`), parks
 *     `[form+0x30]^1` and sets `select.open=true`.
 *   - The answer rows: form 4 ships 2 `cflUiPanel` answer cells, form 5 ships 3,
 *     each authored HIDDEN (id-word 0xc001) and revealed at Show. Their authored
 *     rects start at parent-local x = -639 (a wide 1351px band, so x in [0,712) of
 *     the 1280-wide design frame IS inside the hit rect) stacked at y 175/297 (2)
 *     or 139/241/343 (3). This is a different geometry from pack 5's negative-y
 *     unpinned-origin gap: here the tall band reaches into the frame so a real
 *     in-bounds phone tap answers a row without a re-placement pass. We still
 *     expose `placeRoP6ChoiceRows` to clamp rows into a caller box for hosts that
 *     want them centred, but the shipped rects are already tappable (pinned).
 *   - Activation is a RELEASE INSIDE (touch type 3), same rule as the whole form
 *     layer (J-ui §1.3, `CheckAreaTouchTypeState @0x1be48d`). A release inside a row
 *     reaches ChangeAnsMot (T @0x1b57b0): it HIGHLIGHTS an unhighlighted row
 *     (`select_first_select`) or CONFIRMS the highlighted one
 *     (`select_second_select`); the branch fires only at the TalkBack motion-2 end
 *     (TalkBack_SpriteEnd T @0x1b5954 -> SelectAns([+0x31])). The VM verbs are
 *     `releaseChoiceRow(row)` + `choiceTalkBackEnd()`; `answerChoice(index)` is the
 *     driver composite that collapses the close animation into one call.
 *
 *  TAG BYTES: shipped dialogue carries C0 control bytes (0x07 colour, 0x0b ruby
 *  — observed on real text e.g. block 5010) that `cflTagString::CalculateLine
 *  @0x1b1221` interprets. That rich-text VM is OUT OF THIS PORT'S PROVEN ENVELOPE
 *  (text.js refuses an unrecognised control byte by name). So the dialogue model
 *  hands the LAYOVER `layoutRoP6Text` with `allowTags` for a faithful glyph pass,
 *  and separately exposes a `plain` run with every C0 control byte removed — the
 *  removal is a DISPLAY approximation, never a claim about tag semantics.
 *
 * Text layout reuses `src/render/rop6/text.js` (the pack-6 wrap that CONTINUES on
 * an exact fit @0x192dc6 and the line height at EFont+0x2c @0x192b99 — BOTH differ
 * from pack 5, so pack 5's numbers are not used here).
 *
 * Pure: no canvas, no DOM, no VM import (it consumes the plain
 * `vmPrintState()` / `vmChoiceState()` shapes). @module ui/rop6/dialogue
 */
import { rop6UiError, isRop6UiError } from './errors.js';
import { ROP6_ID_HIDDEN, ROP6_ID_SELF_HIT, ROP6_ID_TOUCHABLE_MASK } from './forms.js';
import { rop6AdjustFormTree } from './summary.js'; // [p6-VPF] F8: rows tap/paint ANCHORED
import { layoutRoP6Text, roP6DeviceCharLen, roP6DeviceCodePoint } from '../render/text.js'; // [p6-TXT]
import { getRoP6Cell, getRoP6Text } from '../core/tables.js'; // [p6-TXT] F03
import { rop6BacklogSameCharacter } from './backlog.js'; // [p6-TXT] F03
import { applyRoP6Patch, resolveRoP6PatchPolicy } from '../core/patches/policy.js';

const policyOf = (opts) => (
  opts && (opts.patchPolicy != null || typeof opts.patchMode === 'string' || typeof opts.search === 'string')
    ? resolveRoP6PatchPolicy(opts)
    : null
);

/** Registry form ids (see `src/ui/rop6/forms.js` ROP6_FORM_MAP). */
export const ROP6_TALK_FORM = 2; // cBaseFormTalk / EventTalk
export const ROP6_TALK_NARR_FORM = 16; // cBaseFormTalkNarr / EventTalkNarr (mono narration)
export const ROP6_SELECT_TWO_FORM = 4; // cBaseFormSel2 / EventSelectTwo
export const ROP6_SELECT_THREE_FORM = 5; // cBaseFormSel3 / EventSelectThree

/** Form-2 controls that are touchable with bit15 clear (authored-visible). */
export const ROP6_TALK_ADVANCE_OFFSET = 836; // Panel (0,0,1281,769) id 0x4001: tap-anywhere reveal/advance
export const ROP6_TALK_SKIP_OFFSET = 900; // Panel (999,0,236,53) id 0x4001: top-right skip/auto

/** [p6-TXT] RC2-02: the plain text the device DRAWS, by its byte dispatch
 *  (cflTagString::CalculateLine theater @0x23ba58): 0x07 drops itself AND
 *  the next byte (the colour digit, `ldrb r0,[r3],#1` @0x23bc00; under
 *  `ROP6-B01`, only when the next byte is ASCII `'0'..'9'`), 0x08 and
 *  0x0b drop, 0x0c drops to the next 0x08/0x0b (GotoEndTag @0x23a5a8), 0x0d
 *  drops itself + 1; tab/newline stay (layout). Other bytes are device chars
 *  (0xF0/0xE0/0xC0 leads take 4/3/2 bytes, anything else ONE byte, so a
 *  stray continuation byte is a Latin-1 code unit, never U+FFFD). The old
 *  strip removed only the 0x07 byte and painted the digit (RC2-02). */
export function stripRoP6TagBytes(str, opts = null) {
  const bytes = str instanceof Uint8Array ? str : utf8Bytes(String(str ?? ''));
  const policy = policyOf(opts);
  let out = '';
  let p = 0;
  while (p < bytes.length) {
    const b = bytes[p];
    if (b === 0x07) {
      if (p + 1 >= bytes.length) { p += 1; continue; }
      const next = bytes[p + 1];
      if (next >= 0x30 && next <= 0x39) { p += 2; continue; }
      if (applyRoP6Patch(policy, 'ROP6-B01', 'ui/dialogue.stripRoP6TagBytes', { next, pos: p })) {
        p += 1;
        continue;
      }
      p += 2;
      continue;
    }
    if (b === 0x0d) { p += 2; continue; }
    if (b === 0x08 || b === 0x0b) { p += 1; continue; }
    if (b === 0x0c) {
      p += 1;
      while (p < bytes.length && bytes[p] !== 0x08 && bytes[p] !== 0x0b) p += 1;
      continue;
    }
    if (b === 0x00) break;
    const len = Math.min(roP6DeviceCharLen(b), bytes.length - p);
    out += String.fromCodePoint(roP6DeviceCodePoint(bytes, p, len));
    p += len;
  }
  return out;
}

/** [p6-TXT] F03 - PrintTalk::DrawNameTag (theater @0x1b250c). speaker -1 ->
 *  no tag (`adds r1,r2,#1; beq` @0x1b251a-1e). Colour = CheckSameCharacter
 *  (@0x1b233c; bl @0x1b2532) of the speaker and s16 [GameSwitch+0x330]
 *  (`ldrsh r1,[r3,#0x330]` @0x1b252e through GOT slot 0x9ef68c =
 *  Singleton<GameSwitch>::_pInstance @0xa06840 - the port's
 *  `gameSwitch.headSlot`, written by op193; RC3's "EventChar lead" label is
 *  a mislabel) ? 0xff94b8c0 : 0xff627fa2 (@0x1b253a-4e), slot 0
 *  (SetNOLFontColor(0,...) @0x1b2552). speaker <= 99 (`cmp #0x63; bgt`
 *  @0x1b2564-66) -> SET_13[speaker % 100] name (smull 0x51eb851f/mls
 *  @0x1b2568-84, `lsls #4` @0x1b258c: NO bound - rows past SET_13 refuse
 *  here by name); > 99 -> SET_07 row 75 (u32 +0x12c @0x1b25b2) "? ? ?".
 *  Drawn by DrawString(0, h>>1, w, 0x11) @0x1b2594-a2: x = the panel left
 *  (0x11 has no h bit, GetXByAlign @0x1e4ce8), v-centred. */
export const ROP6_NAMETAG_COLOR_SAME = 0xff94b8c0;
export const ROP6_NAMETAG_COLOR_OTHER = 0xff627fa2;
export const ROP6_NAMETAG_ALIGN = 0x11;
export function rop6TalkNameTag(tables, speaker, leadId = -1) {
  if (!Number.isInteger(speaker) || speaker === -1) return { text: null, color: null };
  const color = rop6BacklogSameCharacter(speaker, leadId) ? ROP6_NAMETAG_COLOR_SAME : ROP6_NAMETAG_COLOR_OTHER;
  if (speaker > 99) return { text: getRoP6Text(tables, getRoP6Cell(tables, 7, 75, 0)), color, variant: true };
  const row = speaker - Math.trunc(speaker / 100) * 100;
  const s13 = tables?.sheets?.SET_13;
  if (!s13 || row < 0 || row >= s13.count) {
    return { text: null, color, refusal: `rop6-nametag-row-${row} (the device reads past SET_13 with no bound @0x1b258c)` };
  }
  return { text: getRoP6Text(tables, getRoP6Cell(tables, 13, row, 0)), color };
}

function utf8Bytes(str) {
  return new globalThis.TextEncoder().encode(str);
}

/** Coarse per-unit glyph width (Hangul syllables full-size, ASCII half). The
 *  real per-glyph advance is font-cache driven (`flGetRenderCharWidth @0x1db7ad`);
 *  hosts pass their own `measure` for paint-accurate layout. This one exists so
 *  the WRAP RULE (which is what pack 6 changed) is testable deterministically. */
export function roP6CoarseMeasure(bytes, start, len) {
  const lead = bytes[start];
  const wide = len === 3 || (lead >= 0xe0); // 3-byte Hangul/CJK lead
  return wide ? 1 : 0; // one "em" per wide glyph, 0 reserved; hosts override
}

/**
 * Lay out one talk line into paint-ready rows using pack-6's wrap + pitch.
 * @param {{text:string}} line raw text (may carry tag control bytes).
 * @param {{x,y,width,height,lineHeight,letterSpace,align,maxLines,measure?}} opts
 * @returns {{plain:string, tagBytes:boolean, lines:Array, totalH:number, awaitingReveal:boolean}}
 */
export function roP6TalkLayout(print, opts = {}) {
  const raw = typeof print?.text === 'string' ? print.text : '';
  const hasTags = [...raw].some((ch) => {
    const c = ch.codePointAt(0);
    return c <= 0x08 || (c >= 0x0b && c <= 0x1f);
  });
  const plain = stripRoP6TagBytes(raw, opts);
  const measure = typeof opts.measure === 'function' ? opts.measure : defaultWidth(opts.size ?? 24);
  const bytes = utf8Bytes(plain);
  const font = {
    height: opts.height ?? opts.size ?? 24,
    lineHeight: opts.lineHeight ?? 0, // pack-6 default gap; SetLineHeight @0x192b99 stores +0x2c
    letterSpace: opts.letterSpace ?? 0,
  };
  const plan = layoutRoP6Text(
    bytes,
    opts.x ?? 0,
    opts.y ?? 0,
    opts.align ?? print.align ?? 0,
    font,
    measure,
    opts.width === undefined ? null : opts.width,
    opts.maxLines,
    { allowTags: true }, // tag control bytes already stripped into `plain`, so nothing throws; allowTags keeps the path honest
  );
  return {
    plain,
    tagBytes: hasTags,
    lines: plan.lines.map((l) => ({
      text: plain.length ? new globalThis.TextDecoder().decode(bytes.subarray(l.start, l.start + l.len)) : '',
      x: l.x, y: l.y, w: l.w,
    })),
    totalH: plan.totalH,
    speaker: print.nameId ?? -1,
    voice: print.voice ?? -1,
    // A reveal is "in progress" while typing and not yet acknowledged: the text
    // wait parks and the release verb is advanceText ([ev+0xec]).
    awaitingReveal: Boolean(print.typing) && !print.ack,
    autoAdvance: print.inputMode === 0 ? (print.autoTimer ?? 0) : 0,
    popup: print.popupText ?? null,
  };
}

function defaultWidth(px) {
  return (bytes, start, len) => {
    const lead = bytes[start];
    if (len === 3 || lead >= 0xe0) return px; // wide CJK/Hangul
    if (lead === 0x20) return Math.round(px / 2); // space
    return Math.round(px * 0.55); // ascii
  };
}

/**
 * The tap target that advances/reveals a talk line: the full-frame visible panel
 * (authored id 0x4001). Returns its surface-space rect, or throws by name if the
 * form is not the talk form (a refusal never crashes a caller).
 */
export function roP6TalkAdvanceTarget(form) {
  assertTalkForm(form);
  const panel = findRegistered(form, ROP6_TALK_ADVANCE_OFFSET);
  if (!panel) throw rop6UiError('talk-advance-missing', `form ${form.formId}: no @${ROP6_TALK_ADVANCE_OFFSET} panel`);
  return {
    control: panel,
    offset: panel.offset,
    rect: { x: panel.runtimeX, y: panel.runtimeY, w: panel.runtimeW, h: panel.runtimeH },
    // BeenHit @0x1bd52d gates on bit15/16; @836 is authored visible (bit15 clear)
    // so the tap reaches it without a Show pass.
    visibleWithoutShow: (panel.idWord & ROP6_ID_HIDDEN) === 0,
  };
}

/** [P6-C03] The select form the device mounts for a choice record — EventSelect::ShowSelect
 *  (T @0x1b563c) reads the op100 flag [+0xc]: 0 -> ManageShowForm<EventSelectTwo>(4) @0x1b569c,
 *  (s8)1 -> <EventSelectThree>(5) @0x1b56ea, anything else mounts NO form (@0x1b5664). Never the
 *  answer count (SetSelectA drops a third Sel2 answer, so the count is not the form). */
export function roP6ChoiceForm(choice) {
  const flag = choice ? choice.formFlag : undefined;
  if (flag === 0) return ROP6_SELECT_TWO_FORM;
  if (flag === 1) return ROP6_SELECT_THREE_FORM;
  return null;
}

/** Map a VM `vmChoiceState()` to the rows its form shows: [+0xd] = flag != 0 ? 3 : 2
 *  (SetSelectStart T @0x1b4de4-ea) is the row count ChangeAnsMot / DrawSelectAns walk. */
export function roP6ChoiceModel(choice, form) {
  const all = Array.isArray(choice?.answers) ? choice.answers : [];
  if (all.length > 3) throw rop6UiError('choice-too-many', `${all.length} answers > the 3 SetSelectA stores (T @0x1b3e5e)`);
  const formFlag = Number.isInteger(choice?.formFlag) ? choice.formFlag : null;
  const expectedForm = roP6ChoiceForm(choice);
  const rowCount = formFlag === null ? null : (Number.isInteger(choice.rowCount) ? choice.rowCount : (formFlag !== 0 ? 3 : 2));
  const answers = rowCount === null ? all : all.slice(0, rowCount);
  return {
    open: Boolean(choice?.open),
    question: choice?.question ?? null,
    answers: answers.map((a, i) => ({ index: i, text: a.text, branch: a.branch })),
    count: answers.length,
    formFlag,
    rowCount,
    highlighted: Number.isInteger(choice?.highlighted) ? choice.highlighted : -1,
    confirmLocked: choice?.confirmLocked === true,
    formId: form ? form.formId : null,
    expectedForm,
    ...(expectedForm === null ? { refusal: `rop6-choice-form-flag:${formFlag === null ? 'missing' : formFlag} (ShowSelect T @0x1b563c mounts form 4 for flag 0, form 5 for flag 1, none otherwise)` } : {}),
  };
}

/**
 * Real answer rows read from a shipped Sel2/Sel3 form under the RUNTIME "shown"
 * view (Show(1) clears bit15 @0x1ba4a0). Each row is a Panel whose authored rect
 * starts at local x=-639 with a 1351-wide band, so x in [0,712) is inside the hit
 * rect; rows stack in authored order (row 0 first). Returns them top-to-bottom.
 * [p6-VPF] F8: `opts.formBytes` runs the OnResize cascade and returns the
 * ANCHORED device rects (the twins anchor to x=0: Sel2 rows (0,175,1350,85)
 * + (0,296,1350,85)); without it the authored rects (legacy callers).
 */
export function roP6ChoiceRows(form, opts) {
  assertSelectForm(form);
  const rows = form.regOrder
    .filter((c) => (((c.idWord >>> 0) & ~ROP6_ID_HIDDEN) & ROP6_ID_TOUCHABLE_MASK) === ROP6_ID_SELF_HIT)
    .filter((c) => !isToggleCorner(c))
    .sort((a, b) => (a.runtimeY - b.runtimeY) || (a.runtimeX - b.runtimeX));
  const formBytes = opts ? opts.formBytes : null;
  let adj = null;
  if (formBytes instanceof Uint8Array) {
    try {
      adj = rop6AdjustFormTree(form, formBytes);
    } catch {
      adj = null;
    }
  }
  return rows.map((c, index) => {
    const a = adj ? adj.get(c.offset) : null;
    return {
      index,
      offset: c.offset,
      authoredHidden: (c.idWord & ROP6_ID_HIDDEN) !== 0,
      rect: a ? { x: a.x, y: a.y, w: a.w, h: a.h } : { x: c.runtimeX, y: c.runtimeY, w: c.runtimeW, h: c.runtimeH },
      anchored: Boolean(a),
    };
  });
}

/** [p6-VPF] F8: Sel2/Sel3 row art blobs (1_3.bin / 1_4.bin). `_sgAns{n}`
 *  is the steady row art (anchored (-1,159/280,1480,120) Sel2, off-view
 *  right; VPF3: slot 1 = set-9 data 0, the 180-cut slide loop);
 *  `_sgSAns{n}` the selected-row variant (no cursor model feeds it
 *  yet — recorded). Text panels `_pnlAns{n}` are cascade-fixed. */
export const ROP6_CHOICE_ART = Object.freeze({
  4: Object.freeze({
    ans: Object.freeze([248, 412]),
    sans: Object.freeze([296, 460]),
    text: Object.freeze(['_pnlAns0', '_pnlAns1']),
  }),
  5: Object.freeze({
    ans: Object.freeze([252, 416, 580]),
    sans: Object.freeze([300, 464, 628]),
    text: Object.freeze(['_pnlAns0', '_pnlAns1', '_pnlAns2']),
  }),
});

// The Sel2/Sel3 forms ship one 116x116 corner panel (a close/skip toggle at
// (0,0)); it is not an answer row, so it is excluded by size, not by index.
function isToggleCorner(c) {
  return c.runtimeW === 116 && c.runtimeH === 116;
}

/**
 * Clamp N answer rows into a caller box (a host that wants them centred rather
 * than at the authored off-centre band). Pure placement; returns surface rects.
 */
export function placeRoP6ChoiceRows(count, box) {
  if (!Number.isInteger(count) || count < 1 || count > 3) throw rop6UiError('row-count', `count ${count} outside 1..3`);
  const rowH = box.rowHeight ?? 85;
  const gap = box.gap ?? 12;
  const totalH = count * rowH + (count - 1) * gap;
  const top = box.y + Math.max(0, Math.round(((box.h ?? 768) - totalH) / 2));
  return Array.from({ length: count }, (_, i) => ({
    index: i,
    rect: { x: box.x, y: top + i * (rowH + gap), w: box.w, h: rowH },
  }));
}

/** Hit-test a surface point against placed/shipped rows -> answer index or null. */
export function roP6HitChoice(rows, x, y) {
  for (let i = rows.length - 1; i >= 0; i -= 1) { // reverse z (later rows drawn last)
    const r = rows[i].rect;
    if (x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) return rows[i].index;
  }
  return null;
}

function assertTalkForm(form) {
  if (!form || form.formId !== ROP6_TALK_FORM) {
    throw rop6UiError('not-talk-form', `dialogue reveal needs form ${ROP6_TALK_FORM}, got ${form ? form.formId : String(form)}`);
  }
}
function assertSelectForm(form) {
  if (!form || (form.formId !== ROP6_SELECT_TWO_FORM && form.formId !== ROP6_SELECT_THREE_FORM)) {
    throw rop6UiError('not-select-form', `choice rows need form 4 or 5, got ${form ? form.formId : String(form)}`);
  }
}
function findRegistered(form, offset) {
  return form.regOrder.find((c) => c.offset === offset) ?? null;
}

/**
 * Compose the whole talk+choice surface for one VM snapshot into the state a
 * host paints and hit-tests. `print`/`choice` are the plain `vmPrintState()` /
 * `vmChoiceState()` objects; `talkForm`/`selectForm` are parsed (optional — when
 * absent the reveal target is reported unavailable, never thrown).
 */
function dialogueSurfaceBox(opts) {
  const baseBox = opts.box ?? {
    x: 0, y: opts.talkY ?? 560, w: 1280, h: 180,
    size: opts.size ?? 26, lineHeight: opts.lineHeight ?? 8, align: 0,
  };
  const policy = policyOf(opts);
  if (!policy || baseBox.patchPolicy != null) return baseBox;
  return { ...baseBox, patchPolicy: policy };
}

export function roP6DialogueSurface(vm, opts = {}) {
  const print = typeof vm?.vmPrintState === 'function' ? vm.vmPrintState() : (vm?.print ?? null);
  const choice = typeof vm?.vmChoiceState === 'function' ? vm.vmChoiceState() : (vm?.choice ?? null);
  const box = dialogueSurfaceBox(opts);
  const talk = print ? roP6TalkLayout(print, box) : null;
  const shown = choice && choice.open;
  return {
    talk,
    advance: opts.talkForm ? safe(() => roP6TalkAdvanceTarget(opts.talkForm)) : null,
    choice: choice && (shown || (choice.answers && choice.answers.length)) ? roP6ChoiceModel(choice) : null,
    choiceRows: shown && opts.selectForm ? safe(() => roP6ChoiceRows(opts.selectForm)) : null,
    // Which surface owns the current touch: an open select captures the touch
    // (ShowSelect parks [form+0x30]); otherwise the talk band does.
    mode: shown ? 'choice' : (talk && talk.plain ? 'talk' : (talk && talk.popup ? 'popup' : 'idle')),
  };
}

function safe(fn) {
  try { return fn(); } catch (err) { if (isRop6UiError(err)) return { refusal: { name: err.code, why: err.message } }; throw err; }
}
