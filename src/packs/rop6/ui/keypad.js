/** RoP6 (회색도시 2) MiniGame_Keypad digit lane — the keypad-cell-to-digit
 *  join, settled from pack-6 bytes (job rop6-screens2 P6-X). Every address
 *  cites `.analysis/rop6/native/assets/guest/libmyst2.original.4a6c17d3.arm32`
 *  re-read THIS round; nothing is inherited from pack 5.
 *
 *  THE JOIN (settled):
 *   - op228 constructs the form: `MiniGame_Keypad::Create(const char* answer,
 *     int,int,int,int) @0x1a99a4` -> ShowForm<MiniGame_Keypad> @0x1a9949 ->
 *     `__Init @0x1a96ad` which STRCOPYs the answer (blx @0x10e1dc), stores it
 *     at [this+0x1b0] (@0x1a96d2..@0x1a96ce std::string assign @0x74ddf0) and
 *     pins the length: `ldr r3,[r3,#-0xc]; subs r2,r3,#1; cmp r2,#5; bhi
 *     @0x1a9790` @0x1a96da-e2 — a valid answer is 1..6 digits, out-of-band
 *     takes the engine's own refuse leg.
 *   - `MiniGame_Keypad::OnConstruct @0x1a8db4` (after cBaseFormMiniGame_
 *     Keypad::OnConstruct @0x116cbc filled the member slots) writes each
 *     KEY INDEX into its control's runtime word +0x30: member slot -> key
 *     @0x1a8dcc-@0x1a8e26: +0x128->0, +0x100->1, +0x104->2, +0x108->3,
 *     +0x10c->4, +0x110->5, +0x114->6, +0x118->7, +0x11c->8, +0x120->9,
 *     +0x124->0xa, +0x12c->0xb.
 *   - the CONSTRUCTOR `MiniGame_Keypad::MiniGame_Keypad @0x1a9151` seeds the
 *     digit-char table at [this+0x174+key]: `movs r6,#0x30` @0x1a91b6 ->
 *     strb [this,#0x174] @0x1a9220 ('0' at key 0), then '1'..'9' = 0x31..0x39
 *     @0x1a9252-@0x1a9284 (keys 1..9), '*' 0x2a @0x1a9288 (key 10),
 *     '#' 0x23 @0x1a9290 (key 11). So cell -> key -> CHAR is fully proven.
 *
 *  THE INPUT RULE (settled, `OnKeypress_NumberKey @0x1a9364`, shared with the
 *  form's number panels via the static thunk @0x1a9415 `b.w @0x1a9364`):
 *   - sender = [arg+4]; key = [sender+0x30] @0x1a936e; key > 0xb -> handled=1
 *     with NO input @0x1a9370-@0x1a9376 (12 keys only);
 *   - touchType via @0x1be48c (`subs #1; cmp #3; bhi miss; tbb @0x1a9390`):
 *     press -> pressed view (SetView(1) @0x1a93a6), move/release-out -> view 0,
 *     RELEASE-INSIDE (the type-3 activation, J-ui §1.3) -> view 0 @0x1a93ae-
 *     @0x1a93b6 then the APPEND leg @0x1a93b8: count=[this+0x1e0] vs answer
 *     len=[this+0x1b4]; count >= len -> cflSoundEngineController::
 *     PlayUISoundFx @0x13e0d8 @0x1a93d0 and NOTHING is written (the pad is
 *     full — no silent overwrite); else digit = (u8)[this+0x174+key]
 *     @0x1a93de -> [this+0x1c4+4*count] @0x1a93e4, __SetDigitSprite
 *     @0x1a92f8, count+1 @0x1a93f0-@0x1a93fa;
 *   - `m_pnlTouch_KeyBack__OnKeypress @0x1a9418`: release-inside pops —
 *     count<=0 no-op @0x1a9460-@0x1a9462, else count-1 @0x1a9468-@0x1a946a
 *     and the vacated slot [this+0x1c4+4*(count-1)] is zeroed @0x1a947c-
 *     @0x1a9486 (`adds #0x70` + `lsl #2` lands exactly at the 0x1c4 base);
 *   - `m_pnlTouch_KeyEnter__OnKeypress @0x1a95f8`: release-inside plays the
 *     UI sound @0x1a962c then compares [this+0x1c4+4k] against the answer
 *     string bytes (@0x1a9634-@0x1a965a). The compare bytes are cited, but
 *     the WIN/LOSE CONTINUATION (`__ChangeState @0x1a94b8`, IsComplete
 *     @0x1a92c8, and the op228 script park) is the MINIGAME VERDICT — the
 *     P6-R rule owner (`src/render/rop6/minigame.js` ships this round), so
 *     `enter()` here REFUSES BY NAME and never reports a result (no
 *     auto-win; the pad cannot be beaten by this lane).
 *
 *  P6-AD SETTLED THE CELL JOIN (`rop6-ui-keypad-cell-key-unresolved`
 *  RETIRED): every control record DOES carry its own name — a u32 pool
 *  offset at rec+0x10 that `cflUiElement::Construct @0x1b825e-@0x1b8272`
 *  resolves to `[el+0x34] = poolBase + v` (pool = gameui 0.bin + u32@4 = +12
 *  per `cflUiDataManager::LoadInfo @0x1b4d4e`), `cBaseForm*::Register
 *  @0x1127b8` inserts named elements into the map at form+0x88 (insert
 *  @0x112ff0), and `@0x113150` (find-or-insert-null) resolves each member.
 *  The blob names the twelve digit cells `m_pnlTouch_Key0..9` + `_KeyStar` +
 *  `_KeySharp`; the base lookups give Key1->+0x100 ... Key0->+0x128,
 *  KeySharp->+0x12c (cBaseFormMiniGame_Keypad::OnConstruct @0x116cbc), and
 *  the derived `MiniGame_Keypad::OnConstruct @0x1a8db4` stores each cell's
 *  KEY INDEX into [control+0x30] @0x1a8dcc-@0x1a8e26 and binds each cell id 1
 *  (OnKeypress) with fn = [0x93d8e0] = 0x1a9415 (`b.w OnKeypress_NumberKey
 *  @0x1a9364`), bind sites @0x1a8e28-@0x1a8ede. So cell -> key -> char is
 *  byte-settled TWICE over (member-name order and key-store order agree:
 *  Key0..9/Star/Sharp -> 0..9/10/11). The shipped blob's 12 digit panels are
 *  joined in `ROP6_KEYPAD_JOIN` (binder.js); the model keeps `pressKey(key)`
 *  and adds `pressCell(name)` over the same digit lane.
 *
 * Pure: no canvas, no DOM. Record: `.analysis/rop6/audit/X-screens2.md`.
 * @module ui/rop6/keypad
 */
import { rop6UiError } from './errors.js';
import { ROP6_KEYPAD_CELL_JOIN, ROP6_KEYPAD_EXTRA_JOIN } from './binder.js';

export const ROP6_KEYPAD_FORM = 11; // cBaseFormMiniGame_Keypad (forms.js registry row 11)
export const ROP6_KEYPAD_OP = 228; // GameScript op -> MiniGame_Keypad::Create @0x1a99a4
export const ROP6_KEYPAD_MAX_ANSWER = 6; // `subs r2,r3,#1; cmp r2,#5; bhi` @0x1a96dc-@0x1a96de
export const ROP6_KEYPAD_OPS = Object.freeze({ type1: 228, type2: 229, morse: 230 });
export const ROP6_KEYPAD_MODES = Object.freeze({
  type1: Object.freeze({
    mode: 'type1',
    op: 228,
    enforceLengthCap: true,
    morseSkin: false,
    digitLayout: 'centered',
    skinSet: 24,
    cite: 'MiniGame_Keypad::Create (op 228) + __Init @T 0x1ff622-@0x1ff626 (len-1)<=5',
  }),
  type2: Object.freeze({
    mode: 'type2',
    op: 229,
    enforceLengthCap: false,
    morseSkin: false,
    digitLayout: 'type2',
    skinSet: 24,
    cite: 'MiniGame_Keypad::CreateType2 @T 0x1ff7d0 (+0x1e0=1 @T 0x1ff806 bypasses 1..6 len guard; OnDraw_NumberDrawArea_Type2 @T 0x1fec44)',
  }),
  morse: Object.freeze({
    mode: 'morse',
    op: 230,
    enforceLengthCap: true,
    morseSkin: true,
    digitLayout: 'centered',
    skinSet: 877,
    cite: 'MiniGame_Keypad::Create(bool=true) (op 230) @T 0x1ff64e-@0x1ff6b2 (m_sprKeyPush_Morse_* + SetSprite(877,0) @T 0x1ff7a0)',
  }),
});
export const ROP6_KEYPAD_MORSE_CELLS = Object.freeze(ROP6_KEYPAD_CELL_JOIN.map((row) => Object.freeze({
  key: row.key,
  char: row.char,
  touchCell: row.name,
  spriteCell: `m_sprKeyPush_Morse_${row.name.slice('m_pnlTouch_Key'.length)}`,
})));

/** key index -> char, from the ctor table [this+0x174+key] (cites above). */
export const ROP6_KEYPAD_KEYS = Object.freeze([
  { key: 0, char: '0', member: 0x128, store: 0x1a8dcc }, // str [member],[#0x30]=0
  { key: 1, char: '1', member: 0x100, store: 0x1a8dd8 },
  { key: 2, char: '2', member: 0x104, store: 0x1a8dde },
  { key: 3, char: '3', member: 0x108, store: 0x1a8de6 },
  { key: 4, char: '4', member: 0x10c, store: 0x1a8dee },
  { key: 5, char: '5', member: 0x110, store: 0x1a8df6 },
  { key: 6, char: '6', member: 0x114, store: 0x1a8dfe },
  { key: 7, char: '7', member: 0x118, store: 0x1a8e06 },
  { key: 8, char: '8', member: 0x11c, store: 0x1a8e0e },
  { key: 9, char: '9', member: 0x120, store: 0x1a8e16 },
  { key: 10, char: '*', member: 0x124, store: 0x1a8e1e }, // 0x2a @0x1a9288
  { key: 11, char: '#', member: 0x12c, store: 0x1a8e26 }, // 0x23 @0x1a9290
]);

/** The refusal the surface publishes with every event (verdict = P6-R). */
export const ROP6_KEYPAD_VERDICT_REFUSAL = Object.freeze({
  refusal: 'rop6-ui-keypad-verdict-unresolved',
  why: 'the answer compare lands in __ChangeState/IsComplete — the minigame rule owner (P6-R src/render/rop6/minigame.js) decides; this lane never reports win/lose',
  cite: 'KeyEnter compare @0x1a962c-@0x1a965a ([this+0x1c4+4k] vs [this+0x1b0] bytes); IsComplete @0x1a92c8; op228 park vm ROP6_VM_WAITS.minigame=null',
});

/** P6-AD: the cell join is SETTLED (was `rop6-ui-keypad-cell-key-unresolved`)
 *  — cell name -> key/char/member with every cite in `binder.js`
 *  ROP6_KEYPAD_CELL_JOIN; lookup by blob cell name returns the engine key. */
export const ROP6_KEYPAD_JOIN = Object.freeze({
  settled: true,
  cells: ROP6_KEYPAD_CELL_JOIN,
  extra: ROP6_KEYPAD_EXTRA_JOIN,
  cite: 'name u32 rec+0x10 -> [el+0x34] @0x1b8264-@0x1b8272 (pool 0.bin+12, LoadInfo @0x1b4d4e); Register @0x1127b8 insert @0x112ff0; map[name] @0x113150; key store [control+0x30] @0x1a8dcc-@0x1a8e26; bind id1 sites @0x1a8e28-@0x1a8ede, fn [0x93d8e0]=0x1a9415 -> OnKeypress_NumberKey @0x1a9364',
});

/** cell name -> {key, char} | null (the join lookup; never invents a cell). */
export function rop6KeypadCellOf(name) {
  const row = ROP6_KEYPAD_CELL_JOIN.find((r) => r.name === name);
  return row ? { key: row.key, char: row.char, member: row.member } : null;
}

/**
 * The engine's keypad model: an answer string (`type1` op228 / `morse` op230
 * enforce the 1..6 length guard; `type2` op229 bypasses it via `[+0x1e0]=1`
 * @T MiniGame_Keypad::CreateType2 0x1ff7d0), an input buffer written ONLY by
 * release-inside key presses, a pop, and an enter that refuses its verdict.
 * Every number below is a runtime offset from the module header; fresh state
 * mirrors the ctor (@0x1c4 buffer zeroed by str-lanes, count 0 @0x1a93e8 leg
 * reads [this+0x1e0]=0 on a fresh object).
 *
 * @param {{ answer?: string, mode?: 'type1' | 'type2' | 'morse' }} [opts]
 */
export function createRoP6KeypadModel({ answer = '', mode = 'type1' } = {}) {
  const spec = typeof mode === 'string' && Object.prototype.hasOwnProperty.call(ROP6_KEYPAD_MODES, mode)
    ? ROP6_KEYPAD_MODES[mode]
    : null;
  if (!spec) throw rop6UiError('keypad-mode', `unknown keypad mode '${String(mode)}'`);
  if (typeof answer !== 'string') throw rop6UiError('keypad-answer', 'answer must be a string');
  const len = answer.length;
  // engine guard @0x1a96dc: `subs r2,r3,#1; cmp r2,#5; bhi @0x1a9790` — the
  // cmp is UNSIGNED, so len 0 (0-1 = 0xffffffff) takes the refuse leg too.
  // CreateType2 (@T 0x1ff7d0, [+0x1e0]=1) skips this check in __Init (@T 0x1ff620).
  if (spec.enforceLengthCap && (len - 1) >>> 0 > 5) {
    return {
      ok: false,
      mode: spec.mode,
      op: spec.op,
      refusal: 'rop6-ui-keypad-answer-length',
      why: `answer length ${len} outside the engine's 1..6 guard ((len-1) unsigned <= 5)`,
      cite: '__Init @0x1a96da-@0x1a96de subs #1/cmp #5/bhi @0x1a9790 (unsigned)',
    };
  }
  const digits = new Array(len).fill(null); // [this+0x1c4 + 4k]
  let count = 0; // [this+0x1e0]
  const model = {
    ok: true,
    mode: spec.mode,
    op: spec.op,
    morseSkin: spec.morseSkin,
    digitLayout: spec.digitLayout,
    skinSet: spec.skinSet,
    lengthCapped: spec.enforceLengthCap,
    morseCells: spec.morseSkin ? ROP6_KEYPAD_MORSE_CELLS : null,
    answerLength: len, // [this+0x1b4]
    entered: () => digits.slice(0, count).map((d) => (d === null ? null : d.char)).join(''),
    get count() { return count; },
    cellJoin: ROP6_KEYPAD_JOIN,
    /** RELEASE-INSIDE on the named blob cell (P6-AD join): name -> key ->
     *  the engine append rule. Unknown names return a named miss, never a
     *  guess; digit state changes ONLY through the engine key lane. */
    pressCell(name) {
      const row = rop6KeypadCellOf(name);
      if (!row) return { accepted: false, why: `no joined keypad cell '${String(name)}'`, refusal: 'rop6-ui-keypad-cell-unknown' };
      const out = model.pressKey(row.key);
      return { ...out, cell: name, key: row.key };
    },
    /** Back / Enter cells by name (their rules are @0x1a9418/@0x1a95f8). */
    pressNamedCell(name) {
      const row = ROP6_KEYPAD_EXTRA_JOIN.find((r) => r.name === name);
      if (row && row.action === 'back') return { cell: name, ...model.back() };
      if (row && row.action === 'enter') return { cell: name, ...model.enter() };
      if (ROP6_KEYPAD_CELL_JOIN.some((r) => r.name === name)) return model.pressCell(name);
      return { accepted: false, why: `no joined keypad cell '${String(name)}'`, refusal: 'rop6-ui-keypad-cell-unknown' };
    },
    /** One RELEASE-INSIDE on the engine key `key` (0..11) — the tbb leg at
     *  @0x1a93ae + append @0x1a93b8. Press/move types change only the sprite
     *  view (not modelled; no state is consumed by them). */
    pressKey(key) {
      if (!Number.isInteger(key) || key < 0 || key > 11) {
        return { accepted: false, why: 'key>0xb handled with no input', cite: '@0x1a9370 cmp #0xb bls/@0x1a9374 return' };
      }
      const k = ROP6_KEYPAD_KEYS[key];
      if (count >= len) return { accepted: false, why: 'full (PlayUISoundFx, nothing written)', key, cite: '@0x1a93c0 cmp;blt/@0x1a93d0' };
      digits[count] = { key, char: k.char };
      count += 1;
      return { accepted: true, key, char: k.char, at: count - 1 };
    },
    /** `m_pnlTouch_KeyBack__OnKeypress @0x1a9418` release-inside leg. */
    back() {
      if (count <= 0) return { popped: null, cite: '@0x1a9460-@0x1a9462 ble no-op' };
      count -= 1;
      const popped = digits[count];
      digits[count] = null; // zeroed @0x1a947c-@0x1a9486
      return { popped, at: count };
    },
    /** `m_pnlTouch_KeyEnter__OnKeypress @0x1a95f8` release-inside leg — the
     *  compare EXISTS (@0x1a9634-@0x1a965a) but its verdict is P6-R's rule:
     *  REFUSED BY NAME here, never computed, never thrown. */
    enter() {
      return {
        attempted: count === len,
        refusal: ROP6_KEYPAD_VERDICT_REFUSAL.refusal,
        verdict: { ...ROP6_KEYPAD_VERDICT_REFUSAL },
        cite: 'compare loop @0x1a964a-@0x1a9658 (ldrb [ans++]; ldr [buf+4]!); sound leg @0x1a962c',
      };
    },
    /** The exact byte-compare the engine performs (published for the RULE
     *  owner so no one re-derives it; calling it is NOT a win — enter()
     *  stays refused). */
    matchesAnswer() {
      for (let k = 0; k < len; k += 1) {
        if (digits[k] === null || digits[k].char !== answer[k]) return false;
      }
      return true;
    },
  };
  return model;
}
