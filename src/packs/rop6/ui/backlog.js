/** RoP6 (회색도시 2) BackLog screen (gap G6) — in-block dialogue history.
 *
 * Form 29, `BackLogMenu` (`cBaseFormBackLog::OnConstruct @0x134299`, 11 binds,
 * all decoded this round: +0xa4 BG, +0xa8 LeftFrame, +0xac ContentsArea,
 * +0xb0 Base, +0xb4 Top, +0xb8 Body, +0xbc Bottom, +0xc0 CloseBtn,
 * +0xc4 Touch_Close, +0xc8/+0xcc voice templates). Every address cites the
 * pack-6 main binary (libmyst2.original.4a6c17d3.arm32).
 *
 * SETTLED THIS ROUND:
 *  - stLogData (28 B, `operator new(0x1c)` @0x15d176-7a): +0 speaker s16
 *    (`strh r5,[r0]` @0x15d18a — AddLog is STATIC, r0 is the first short),
 *    +2 voice s16 (`strh r8,[r4,#2]` @0x15d196), +4 text string, +8 body
 *    colour int, +0xc name colour int, +0x10 wrapped text lines, +0x14/+0x18
 *    voice-button clones. `BackLogDataManager::AddLog(static:
 *    speaker,voice,text,bodyColor,nameColor) @0x15d161` never trims (NO CAP);
 *    `Reset @0x15d1f9` destroys every node (@0x15d222-2e).
 *  - Two loggers: `PrintTalk::PrintTextStart @0x163dc6` (op64: speaker, voice,
 *    text, -1=white body, colour) and `EventTalkMono::SetMono @0x163a24`
 *    (ops 69/70/71: -1, -1, text, -1, 0xff94b8c0). Talk colour =
 *    `EventChar::CheckSameCharacter(speaker, s16[EventChar+0x32c]) @0x161418`
 *    ? 0xff94b8c0 : 0xff627fa2 (@0x163dba-62); the check returns 0 when either
 *    side is -1 (@0x161424-32) else (a%100)==(b%100) (@0x161434-62).
 *  - Cleared at EVERY `FireScript` entry (@0x142d78, unconditional) and by
 *    op72/73 via `CloseBackLogAndPrintWindow @0x163e94` — the backlog holds
 *    only the CURRENT block's lines (the loop hunks H-CB2/H-CB3 carry this).
 *  - Layout (`OnConstruct @0x15cf81`, zoom S=100): line step [0xdc] = 60
 *    (round(60*S/100+0.5) @0x15d04c-84, ties-even 60.5->60), x [0xe0] = 12
 *    (div100 @0x15d060-78), text w [0xe4] = 1144-24 = 1120 (@0x15d09c),
 *    name y [0xe8] = (60-fontH)/2, voice y [0xec] = (60-72)/2 = -6
 *    (@0x15d0a4-b4). Lines per entry = wrapped count at w 1120
 *    (`cflConstStr::GetLineCount @0x201fc0`) + 1 when speaker>=0 (name header
 *    @0x15d6e4-8e); total u16[mgr+0xe] -> container max, opens at total-1 =
 *    BOTTOM (`SetMaxLine @0x19d15c` / `SetCurrentValue(total-1) @0x19ccd4`
 *    @0x15d798-ae).
 *  - Speaker name = `GetXlsString(SET_13[speaker]+0)` when
 *    speaker < `GetXlsCount(0xd)` (@0x15db82-@0x15dc4e-5e; tables.js pool
 *    slot [0] agrees); the >=count leg draws the fixed literal "???"
 *    (@0x7b10c8 via `ldr.w sl,[pc,#0xe4] @0x15db8e`).
 *  - Voice button iff voice >= 0 (`cmp; blt return` @0x15d5e2-84): clones of
 *    the +0xc8/+0xcc templates bound to `OnAction_LogDataVoiceBtn @0x15da19`
 *    (data stashed at [btn+0x30] @0x15d612); placed at (x, lineY-6), el at
 *    (-13,-13) from the sg (@0x15db2a-48, diffs [0x1a8]/[0x1ac]); the sample
 *    twin sits at raw (-14,-14) (@628).
 *    Tap = `ChStopSound(2,0) @0x13dad0` then `ChPlaySound(2,voice,0,1)
 *    @0x13dc94`; voice<0 -> no-op (@0x15da2e-32).
 *  - Scroll: drag via `UIHelper_ScrollContainer::OnKeypress @0x19d35c`; a
 *    held voice button swallows scroll ([0x1b4] @0x15d952-56); press/move/
 *    release route through `__HitTest_VoiceBtn @0x15d871` first. Inputs gated
 *    on appear [0x19c]>99 (@0x15d928-2a).
 *  - Close: `m_sgCloseBtn__OnAction @0x15d825` -> `__Disappear @0x15d7cd`
 *    (fade 100->0 over 10 frames @0x15d810-1c) -> `OnSpriteEnd_CheckClose
 *    @0x15d84d` (state==2) -> `cflUiForm::SetDead @0x1be43c`; hardware back same when
 *    [0x19c]>99 (@0x15d83a-42). Plain modal dismiss (talk resumes).
 *  - Runtime rects = authored + `fnUiAdjustAreaByAnchor @0x1b387c` (shared
 *    with summary.js): scrollbar base right (x=1232), close bar bottom
 *    (touch y=703, visual y=705 — the @428 parent carries 0x08 too), bottom
 *    cap at base bottom (rel y=653). All groups land consistent (record §2).
 *  - Draw coordinates are PANEL-RELATIVE (port adds the contents origin):
 *    forced by the filmstrip y-centre on summary + the voice clones' parent
 *    being the contents panel itself ([0xac] @0x15d5e8-600).
 *
 * Pure: no canvas, no DOM. Paint lives in `src/render/rop6/backlog-paint.js`.
 * Record: `.analysis/rop6/audit/CB-summary-backlog.md`.
 * @module ui/rop6/backlog
 */
import { rop6UiError } from './errors.js';
import { getRoP6Text } from '../core/tables.js';
import { layoutRoP6Text, layoutRoP6DeviceText } from '../render/text.js'; // [p6-TXT]

export const ROP6_BACKLOG_FORM = 29; // cBaseFormBackLog (forms.js registry row 29)
export const ROP6_BACKLOG_NAME_SET = 13; // SET_13 speaker names ([rows+0x30] @0x15dc52)
export const ROP6_BACKLOG_LINE_STEP = 60; // [menu+0xdc] @0x15d084 (S=100)
export const ROP6_BACKLOG_TEXT_X = 12; // [menu+0xe0] @0x15d078
export const ROP6_BACKLOG_TEXT_W = 1120; // [menu+0xe4] = 1144-24 @0x15d09c
export const ROP6_BACKLOG_VOICE_DY = -6; // [menu+0xec] = (60-72)/2 @0x15d0b4

/** [P6-UI-09] The form-29 left frame (`gameui.png/1_28.bin` @76/@112) is
 *  83 px wide. The live backlog lane anchors that red `지난글` frame at the
 *  contents origin (x=90), so its visible spine reaches x=173 while the native
 *  text x [0xe0]=12 starts at x=102 — beneath the strip. Rows now start right
 *  of `SPINE_MIN_X` with a clean gutter and wrap to the same right margin. */
export const ROP6_BACKLOG_SPINE_W = 83; // left-frame art width (form 29 @112)
export const ROP6_BACKLOG_SPINE_MIN_X = 173; // contents 90 + frame 83
export const ROP6_BACKLOG_TEXT_PAD = 24; // clean gutter right of the spine
export const ROP6_BACKLOG_TEXT_LEFT = ROP6_BACKLOG_SPINE_MIN_X + ROP6_BACKLOG_TEXT_PAD; // 197
export const ROP6_BACKLOG_TEXT_VIEW_W = 1013; // contents right 1234 - 24 - 197
export const ROP6_BACKLOG_BOTTOM_GUARD = 12; // keep 34 px between the last row and 닫기 (contents bottom 683)

/** [P6-UI-09] Full-screen modal veil (the device's 80% black FillAlphaRect). */
export const ROP6_BACKLOG_DIM = Object.freeze({
  op: 'dim', x: 0, y: 0, w: 1280, h: 768, alpha: 0.80, css: 'rgba(0,0,0,0.80)',
});
export const ROP6_BACKLOG_COLOR_SAME = 0xff94b8c0; // same-character + mono @0x163dc0/@0x163a1c
export const ROP6_BACKLOG_COLOR_OTHER = 0xff627fa2; // other speaker @0x163dba
export const ROP6_BACKLOG_BODY_COLOR = -1; // both callers pass -1 @0x163da2/@0x163a20 (= white)
export const ROP6_BACKLOG_VOICE_W = 72; // m_sgVoiceBtn_Sample 72x72 @580
export const ROP6_BACKLOG_VOICE_TOUCH = 100; // m_pnlTouch_VoiceBtn_Sample 100x100 @-13,-13 (raw -14,-14)
export const ROP6_BACKLOG_VOICE_TOUCH_OFF = -13; // [0x1a8]/[0x1ac] template diffs (the sample twin sits at raw -14,-14)

/** Runtime rects at design 1280x768 (binder + anchor; raw cites in
 *  gameui `1_28.bin`). */
export const ROP6_BACKLOG_RECTS = Object.freeze({
  contents: Object.freeze({ x: 90, y: 21, w: 1144, h: 662 }), // @160 0x00
  text: Object.freeze({ x: ROP6_BACKLOG_TEXT_LEFT, y: 21, w: ROP6_BACKLOG_TEXT_VIEW_W, h: 662 }), // [P6-UI-09] right of the spine
  scrollBase: Object.freeze({ x: 1232, y: 21, w: 34, h: 662 }), // @228 0x80 right
  scrollBody: Object.freeze({ x: 1232, y: 30, w: 34, h: 644 }), // @332 rel (0,9,h=644)
  scrollTop: Object.freeze({ x: 1232, y: 21, w: 34, h: 10 }), // @304 cap
  scrollBottom: Object.freeze({ x: 1232, y: 673, w: 34, h: 10 }), // @400 rel y=652
  closeTouch: Object.freeze({ x: 482, y: 703, w: 393, h: 65 }), // @548 0x08 bottom
  closeVisual: Object.freeze({ x: 552, y: 705, w: 258, h: 63 }), // @464 via @428 0x08
});

/** `EventChar::CheckSameCharacter @0x161418`: 0 when either side is -1, else
 *  (a%100)==(b%100) (the div100/mls legs @0x161434-5c). */
export function rop6BacklogSameCharacter(a, b) {
  if (!Number.isInteger(a) || !Number.isInteger(b)) return false;
  if (a === -1 || b === -1) return false; // `cbnz r3 -> return 0` @0x161432
  const mod = (v) => v - Math.trunc(v / 100) * 100;
  return mod(a) === mod(b);
}

/** Name colour for a talk line (PrintTextStart @0x163dba-62). */
export function rop6BacklogNameColor(speaker, leadId) {
  return rop6BacklogSameCharacter(speaker, leadId) ? ROP6_BACKLOG_COLOR_SAME : ROP6_BACKLOG_COLOR_OTHER;
}

/** [P6-UI-09] Clamp a row rect to the visible contents bottom (null when the
 *  whole rect sits under the 닫기 bar). */
function clampRoP6BacklogRect(rect, bottom) {
  const h = Math.min(rect.h, bottom - rect.y);
  return h > 0 ? { ...rect, h } : null;
}

function inRect(r, x, y) {
  return x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h;
}

/**
 * The engine's backlog model over the loop's ev.backlog entries.
 * @param {object} args { tables, lines: [{speaker, voice, text, color?}],
 *   leadId (s16[EventChar+0x32c], default -1 = unknown -> OTHER rule),
 *   measure (font advance fn for layoutRoP6Text; host-owned) }
 */
export function mountRoP6BacklogScreen({ tables, lines = [], leadId = -1, measure = null, advance = null } = {}) {
  if (!tables || !tables.sheets || !tables.sheets.SET_13) throw rop6UiError('backlog-tables', 'SET_13 required');
  if (!Array.isArray(lines)) throw rop6UiError('backlog-lines', 'lines must be an array');
  const set13 = tables.sheets.SET_13;
  const dv13 = new DataView(set13.rows.buffer, set13.rows.byteOffset, set13.rows.byteLength);
  const enc = new globalThis.TextEncoder();
  const adv = typeof measure === 'function' ? measure : (() => 20);
  const font = { height: 40, lineHeight: 20, letterSpace: 0 }; // pitch 60 = [0xdc]; metrics host-owned (record §refused)
  // Normalise entries (AddLog @0x15d161 field order) + wrap (GetLineCount @0x201fc0).
  const rows = lines.map((e, i) => {
    const speaker = Number.isInteger(e.speaker) ? e.speaker : -1;
    const voice = Number.isInteger(e.voice) ? e.voice : -1;
    const text = typeof e.text === 'string' ? e.text : '';
    const color = Number.isInteger(e.color) ? e.color : rop6BacklogNameColor(speaker, leadId);
    let name = null;
    let nameRefusal = null;
    if (speaker >= 0) {
      if (speaker < set13.count) { // `cmp sl; bhs fixed-leg` @0x15db82-86
        name = getRoP6Text(tables, dv13.getUint32(speaker * set13.stride, true)); // [rows+spk*16] @0x15dc52-5a
      } else {
        name = '???'; // fixed literal @0x7b10c8 (`ldr.w sl,[pc,#0xe4] @0x15db8e` + `add sl,pc`)
      }
    }
    let textLines = 1;
    try {
      if (typeof advance === 'function') {
        // [p6-TXT] RC2-06: the device line count - the tag dispatch
        // (CalculateLine theater @0x23ba58) at slot 0 over w 1120 ([0xe4]);
        // `advance(cp)` = the host's device glyph advance (text.js).
        textLines = Math.max(1, layoutRoP6DeviceText(enc.encode(text), { slot: 0, maxWidth: ROP6_BACKLOG_TEXT_VIEW_W, advance }).totalLines);
      } else {
        const plan = layoutRoP6Text(enc.encode(text), 0, 0, 0, font, adv, ROP6_BACKLOG_TEXT_VIEW_W, undefined, { allowTags: true });
        textLines = Math.max(1, plan.lines.length);
      }
    } catch {
      textLines = 1;
    }
    const height = textLines + (speaker >= 0 ? 1 : 0); // +1 name header @0x15d6e4-8e
    return { index: i, speaker, voice, text, color, name, nameRefusal, textLines, height, hasVoice: voice >= 0 };
  });
  const total = rows.reduce((a, r) => a + r.height, 0); // u16[mgr+0xe] @0x15d6dc-8c
  const visible = ROP6_BACKLOG_RECTS.contents.h / ROP6_BACKLOG_LINE_STEP; // 663/60
  const maxScroll = Math.max(0, total - visible);
  let scroll = maxScroll; // opens at the BOTTOM (total-1) @0x15d7a2-ae
  const yOfLine = (line) => ROP6_BACKLOG_RECTS.contents.y + (line - scroll) * ROP6_BACKLOG_LINE_STEP;
  const api = {
    totalLines: () => total,
    maxScroll: () => maxScroll,
    scroll: () => scroll,
    rows: () => rows.map((r) => ({ ...r })),
    /** Speaker display name (null + refusal when the device leg is unread). */
    nameOf: (i) => (rows[i] ? { name: rows[i].name, refusal: rows[i].nameRefusal } : { name: null, refusal: 'rop6-backlog-row-oob' }),
    /** Drag-scroll by whole/fractional lines (container OnKeypress @0x19d35c);
     *  clamps 0..max (SetMaxLine @0x19d15c). Positive dy scrolls DOWN
     *  (toward newer lines). */
    dragBy(dLines) {
      if (!Number.isFinite(dLines)) return { kind: 'none', refusal: 'rop6-backlog-drag-nan' };
      scroll = Math.min(maxScroll, Math.max(0, scroll + dLines));
      return { kind: 'scrolled', scroll };
    },
    scrollToBottom() {
      scroll = maxScroll;
      return { kind: 'scrolled', scroll };
    },
    /** Visible line window [first,last] for paint (the GetDrawItemIndex
     *  @0x19cd58 first/last/out-y0 triple, line units). */
    window() {
      if (total <= 0) return { first: 0, last: -1, y0: ROP6_BACKLOG_RECTS.contents.y };
      const first = Math.max(0, Math.floor(scroll));
      const last = Math.min(total - 1, Math.ceil(scroll + visible) - 1);
      return { first, last, y0: yOfLine(first) };
    },
    /** Row paint list: each entry's absolute name/body/voice rects (the
     *  DrawLogData @0x15dae9 / @T 0x1ae9d2 placements, contents-origin added).
     *  [P6-UI-09] Rects start right of the red spine and are clamped to the
     *  contents viewport so no glyph/voice clone reaches the 닫기 bar. */
    paintRows() {
      const c = ROP6_BACKLOG_RECTS.contents;
      const bounce = c.y + c.h - ROP6_BACKLOG_BOTTOM_GUARD;
      const out = [];
      let line = 0;
      for (const r of rows) {
        const top = yOfLine(line);
        const voiceShift = r.hasVoice ? ROP6_BACKLOG_VOICE_W : 0;
        const bodyTop = top + (r.speaker >= 0 ? ROP6_BACKLOG_LINE_STEP : 0);
        const entry = {
          index: r.index, speaker: r.speaker, voice: r.voice, name: r.name, color: r.color,
          text: r.text, top, height: r.height, hasVoice: r.hasVoice,
          nameRect: r.speaker >= 0
            ? clampRoP6BacklogRect({
              x: ROP6_BACKLOG_TEXT_LEFT + voiceShift,
              y: top,
              w: ROP6_BACKLOG_TEXT_VIEW_W - voiceShift,
              h: ROP6_BACKLOG_LINE_STEP,
            }, bounce)
            : null,
          bodyRect: clampRoP6BacklogRect({
            x: ROP6_BACKLOG_TEXT_LEFT, y: bodyTop,
            w: ROP6_BACKLOG_TEXT_VIEW_W, h: r.textLines * ROP6_BACKLOG_LINE_STEP,
          }, bounce),
          voiceRect: null,
          voiceSpriteRect: null,
        };
        if (r.hasVoice && top + ROP6_BACKLOG_VOICE_DY + ROP6_BACKLOG_VOICE_W <= bounce) { // [btn+0x1c]=x, [btn+0x20]=y+[0xec] @0x15db2a-30 + el offset
          entry.voiceSpriteRect = {
            x: ROP6_BACKLOG_TEXT_LEFT,
            y: top + ROP6_BACKLOG_VOICE_DY,
            w: ROP6_BACKLOG_VOICE_W, h: ROP6_BACKLOG_VOICE_W,
          };
          entry.voiceRect = {
            x: ROP6_BACKLOG_TEXT_LEFT + ROP6_BACKLOG_VOICE_TOUCH_OFF,
            y: top + ROP6_BACKLOG_VOICE_DY + ROP6_BACKLOG_VOICE_TOUCH_OFF,
            w: ROP6_BACKLOG_VOICE_TOUCH, h: ROP6_BACKLOG_VOICE_TOUCH,
          };
        }
        out.push(entry);
        line += r.height;
      }
      return out;
    },
    /** Point tap in design px -> the device intent (release-inside).
     *  Voice buttons first (clipped to contents viewport and visible rows
     *  so scrolled-off entries never hijack closeTouch), then close. */
    tap(x, y) {
      const c = ROP6_BACKLOG_RECTS.contents;
      if (inRect(c, x, y)) {
        for (const r of api.paintRows()) {
          const bottom = r.top + r.height * ROP6_BACKLOG_LINE_STEP;
          if (bottom <= c.y || r.top >= c.y + c.h) continue;
          if (r.voiceRect && inRect(r.voiceRect, x, y)) {
            const row = rows[r.index];
            if (row.voice < 0) return { kind: 'none', why: 'voiceless', cite: 's16<0 -> return @0x15da2e-32' };
            return {
              kind: 'replay-voice', index: r.index, voice: row.voice,
              cite: 'ChStopSound(2,0) @0x13dad0 + ChPlaySound(2,voice,0,1) @0x13dc94 (@0x15da34-56)',
            };
          }
        }
      }
      if (inRect(ROP6_BACKLOG_RECTS.closeTouch, x, y)) {
        return { kind: 'close', cite: 'CloseBtn @0x15d825 -> Disappear @0x15d7cd -> CheckClose @0x15d84d -> SetDead @0x1be43c' };
      }
      return { kind: 'none' };
    },
  };
  return api;
}
