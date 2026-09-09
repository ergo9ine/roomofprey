/** Pack-6 (회색도시 2) ScreenRate screen (G11): the title's first-run
 * aspect-ratio choice (form 31).
 *
 * The choice: type 0 = original 5:3 ratio (SET_07 row 102), type 1 = fit
 * the device screen (row 103); title row 101 ("화면 비율 설정"), BG image
 * name row 104 ("465"). Tapping a type calls `SetFullView @0x152fd8`
 * (stores `[GS+0x329dc]`, display-manager mode 2 for type 0 / 1 for type 1);
 * the decision button disappears the form and `__FromScreenRateMenu
 * @0x17e0a9` stores `[GS+0x329dd] = 1`, saves, and goes to the main menu.
 *
 * Provenance: main binary; record `.analysis/rop6/audit/CF-small-surfaces.md`
 * §G11. Member joins by literal reads of `cBaseFormScreenRateMenu::
 * OnConstruct @0x137484` + the +0x30 type words in `ScreenRateMenu::
 * OnConstruct @0x177be0` (touch panels carry 0/1: `@0x177c68/@0x177ccc`;
 * the `@0x177c48/@0x177cb0` pair are the notice stores).
 */

import { parseRoP6Form } from './forms.js';
import { rop6UiFormElements } from './binder.js';
import { formHitAt } from './hittest.js';

/** ScreenRate form id (blob 1_30.bin). */
export const ROP6_SCREENRATE_FORM = 31;

/** Gate bytes (`TitleMenu::OnSpriteEnd_StateCheck @0x17e0e9`, state-2
 *  sprite-end leg): `[GS+0x329dd] != 0` → main menu (`cmp @0x17e11c`,
 *  `bne @0x17e11e`); else `[ServerData+0x2e5] == 0` → main menu
 *  (`ldrb.w @0x17e128`, `beq @0x17e12e`); else `ScreenRateMenu::Create
 *  @0x1783a0` (`bl @0x17e144`). The +0x2e5 byte's writer is the T4 leg
 *  (`result_switch == 1` → `strb.w @0x198694` in `OnHttpSuccess`), and
 *  the bridge sends `result_switch: 1` baked + unconditional (single
 *  occurrence @0x11e001, three route-body appends) — so after the login
 *  chain a FRESH device (chosen 0) SHOWS form 31, and once
 *  `__FromScreenRateMenu` stores chosen = 1 it never shows again.
 *  (Gate AV27 refutes the old never-appears reading.) Second reader:
 *  `OptionMenu::__Appear @0x17bc54`. */
export const ROP6_SCREENRATE_GATE = Object.freeze({ chosen: 0x329dd, serverFlag: 0x2e5 });

/** Fullview store byte (`SetFullView @0x152fd8`: `[GS+0x329dc] = type`). */
export const ROP6_SCREENRATE_FULLVIEW = 0x329dc;

/** Display-manager mode by type (`SetFullView @0x152fd8`: type 0 → 2,
 *  type 1 → 1, via vtbl+0x18c; the callee is refused). */
export const ROP6_SCREENRATE_MODES = Object.freeze({ 0: 2, 1: 1 });

/** Release-inside tap sounds (the twin handler `@0x1781b4` plays AFTER
 *  `__ChangeSelectedType @0x178120`, unconditionally — even a same-type
 *  re-tap sounds, since the handler never checks the store): type 0 →
 *  `screenrate_menu_oriscreen_btn` (`@0x1781e8`: pool 0x6399c4 @0x178204 +
 *  pc 0x1781e8 = 0x7b1bac, SET_03 rec122 id 446 → s446.mp3), type 1 →
 *  `screenrate_menu_fullscreen_btn` (`@0x1781fa`: pool 0x6399d2 @0x17820c +
 *  pc 0x1781fa = 0x7b1bcc, rec123 id 446). Types > 1 return silently
 *  (`bls @0x1781be`). One-shot @vol 100, slot 2. */
export const ROP6_SCREENRATE_SOUNDS = Object.freeze({
  0: 'screenrate_menu_oriscreen_btn',
  1: 'screenrate_menu_fullscreen_btn',
});

/** SET_07 rows (stride 4, `[mgr+0x18]` cache): title 101, notices 102/103,
 *  BG image name 104 (`@0x177b88` +0x194, `@0x177ce8` +0x198, +0x19c,
 *  `@0x178222` +0x1a0). */
export const ROP6_SCREENRATE_ROWS = Object.freeze({ set: 7, title: 101, notice0: 102, notice1: 103, bg: 104 });

/** Form-31 cells (1_30.bin) by blob name. */
export const ROP6_SCREENRATE_CELLS = Object.freeze({
  touch0: 'm_pnlTouch_ScreenTypeBtn0',
  touch1: 'm_pnlTouch_ScreenTypeBtn1',
  touchDecision: 'm_pnlTouch_DecisionBtn',
  notice0: 'm_pnlNoticeText0',
  notice1: 'm_pnlNoticeText1',
  title: 'm_pnlTitleText',
  bg: 'm_pnlBGArea',
  act0: 'm_sgScreenTypeBtn0_Act',
  noAct0: 'm_sgScreenTypeBtn0_NoAct',
  act1: 'm_sgScreenTypeBtn1_Act',
  noAct1: 'm_sgScreenTypeBtn1_NoAct',
  decision: 'm_sgDecisionBtn',
});

/**
 * Running visibility (form 31): the type twins are authored-visible
 * (0x4001); the decision twin is authored-hidden (0xc001) and shown while
 * the screen runs (shower refused: virtual `Show`), or the decision is
 * unreachable (the sprite never hits: no id-bit14).
 */
export const ROP6_SCREENRATE_RUNNING_SHOWN = Object.freeze(['m_pnlTouch_DecisionBtn']);

/** Mount form 31: parse + named elements (+ running visibility). */
export function mountRoP6ScreenRate(formBytes, infoBytes, opts = {}) {
  let form;
  try {
    form = parseRoP6Form(formBytes, { formIndex: ROP6_SCREENRATE_FORM - 1 });
  } catch (err) {
    return { refusal: `rop6-screenrate-bad-blob (form 31: ${err?.message ?? err})` };
  }
  let elements;
  try {
    elements = rop6UiFormElements(formBytes, infoBytes, form);
  } catch (err) {
    return { refusal: `rop6-screenrate-bad-names (form 31: ${err?.message ?? err})` };
  }
  const byName = new Map();
  for (const el of elements) byName.set(el.name, el);
  const shown = opts.blobView ? [] : (opts.shown ?? ROP6_SCREENRATE_RUNNING_SHOWN);
  return { formId: ROP6_SCREENRATE_FORM, form, elements, byName, shown: [...shown] };
}

/** Named hit-test (the shared `formHitAt` rule + running visibility). */
export function roP6ScreenRateHit(mount, x, y) {
  if (!mount || !mount.form) return { refusal: 'rop6-screenrate-no-mount (hit needs a mount)' };
  const shownOffsets = new Set(
    (mount.elements || []).filter((el) => (mount.shown || []).includes(el.name)).map((el) => el.offset),
  );
  const opts = {
    idWordOf: (control) => (shownOffsets.has(control.offset)
      ? ((control.idWord >>> 0) & ~0x8000) >>> 0
      : (control.idWord >>> 0)),
  };
  let hit;
  try {
    hit = formHitAt(mount.form, Math.trunc(x), Math.trunc(y), opts);
  } catch (err) {
    return { refusal: `rop6-screenrate-hit-threw (${err?.message ?? err})` };
  }
  if (!hit || !hit.control) return { hit: null };
  const found = (mount.elements || []).find((el) => el.offset === hit.control.offset);
  if (!found) return { refusal: `rop6-screenrate-hit-unnamed (form 31 offset ${hit.control.offset})` };
  return { hit: { name: found.name, rect: { ...found.rect }, kind: found.kindName, offset: found.offset } };
}

/**
 * Gate predicate (`StateCheck @0x17e0e9`): show iff chosen == 0 (fresh
 * `[GS+0x329dd]`) AND serverFlag != 0 (`[ServerData+0x2e5]`, armed by the
 * login chain's T4). First run after login shows form 31; any run with
 * chosen already stored skips straight to the main menu.
 */
export function roP6ScreenRateShouldShow({ chosen = 0, serverFlag = 0 } = {}) {
  return chosen === 0 && serverFlag !== 0;
}

/**
 * The choice state (`[this+0x114]` selected type, -1 fresh;
 * `__Init @0x178215` pre-selects the stored `[GS+0x329dc]` byte).
 */
export function createRoP6ScreenRate({ fullview = 0 } = {}) {
  const initial = fullview === 0 || fullview === 1 ? fullview : -1;
  return {
    /** Selected type (`[this+0x114]`). */
    selected: initial,
    /** Fade alpha (`[this+0x128]`, ramped by `ProcessTick @0x177bb4`). */
    alpha: 0,
    /**
     * `__ChangeSelectedType(type, 0) @0x178121`: same-type = no-op;
     * else swap the Act/NoAct pairs (`Show` + `ChangeState(1)`), run
     * `SetFullView(type)`, store. Types > 1 store WITHOUT visuals.
     */
    select(type) {
      const t = type | 0;
      if (t === this.selected) return { changed: false, selected: this.selected };
      this.selected = t;
      if (t === 0 || t === 1) {
        return { changed: true, selected: t, fullview: t, mode: ROP6_SCREENRATE_MODES[t] };
      }
      return { changed: true, selected: t, fullview: null, mode: null };
    },
    /** One fade tick (alpha chases 100; the device step is float). */
    tick() {
      this.alpha = Math.min(100, this.alpha + 10);
      return { alpha: this.alpha };
    },
    /**
     * Decision tap (`m_sgDecisionBtn__OnAction @0x17806d`): selected > 1
     * (unsigned) = no-op; else `__Disappear @0x177ff8`, and on the
     * sprite-end state-2 leg (`CheckClose @0x178085`) the owner callback
     * `__FromScreenRateMenu @0x17e0a9` stores `[GS+0x329dd] = 1`
     * (`strb @0x17e0c6`), saves (`Save(3,-1,-1)`, `bl @0x17e0d0`), and
     * goes mainmenu (`b.w @0x17e0da`).
     */
    decide() {
      if (!(this.selected === 0 || this.selected === 1)) {
        return { refusal: `rop6-screenrate-decide-invalid (selected ${this.selected}; device no-ops @0x178076)` };
      }
      return {
        k: 'screenrate-decision',
        selected: this.selected,
        stores: { fullview: this.selected, chosen: 1 },
        save: { slot: 3, a: -1, b: -1 },
        go: 'mainmenu',
      };
    },
  };
}

/**
 * Route a form-31 tap. Touch cells carry their type in the runtime +0x30
 * word (`OnConstruct @0x177c68/@0x177ccc`: touch0 → 0, touch1 → 1);
 * release-inside (`CheckAreaTouchTypeState == 3 @0x1781c8`) selects.
 * Types > 1 (impossible from the blob) refuse like the device ignores.
 */
export function roP6ScreenRateTap(mount, screen, x, y, phase = 'release') {
  const hit = roP6ScreenRateHit(mount, x, y);
  if (hit.refusal) return hit;
  if (!hit.hit) return { refusal: `rop6-screenrate-miss (form 31 tap at ${x},${y} hits nothing)` };
  const C = ROP6_SCREENRATE_CELLS;
  const name = hit.hit.name;
  if (name === C.touch0 || name === C.touch1) {
    const type = name === C.touch0 ? 0 : 1;
    if (phase !== 'release') return { k: 'screenrate-press', type };
    const r = screen.select(type);
    return { k: 'screenrate-select', ...r, sound: ROP6_SCREENRATE_SOUNDS[type] };
  }
  if (name === C.touchDecision || name === C.decision) {
    if (phase !== 'release') return { k: 'screenrate-decide-press' };
    return screen.decide();
  }
  return { refusal: `rop6-screenrate-dead-cell (form 31 '${name}' is display-only)` };
}
