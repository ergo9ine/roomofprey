/** RoP4 (game pack 4) HELP frame touch + state — Help (2,25), 21_HELP_CONTACT.
 *
 *  Pure host-side controller over the committed plan (render/rop4/help.js):
 *  no DOM, no VM import, no image handling. Every verb mirrors one arm of
 *  `Help::onReleasedComponent @0x9ee34` (PC+8 table base @0x9ee58,
 *  `sub r3,r1,#3 @0x9ee3c / cmp r3,#0xb @0x9ee4c`). The host owns mounting
 *  (the app.js DIFF 'help' phase), the SFX seam and the frame stack.
 *
 *  Tap table (all addresses `libroomofprey4.arm32`):
 *  - comps 9..13 (list01..05, arm @0x9ee8c): topic tab 0..4 of the current
 *    window (window = floor(page/5), 5 tabs @0x9f72c); a tab whose page
 *    leaves the 17 total (@0x9f728) is DEACTIVATED and takes no tap;
 *    SFX 1618 (0x652) @0x9ee8c arm.
 *  - comp 5 (btn_next) / comp 6 (btn_pre), arm @0x9ef8c: page step, SFX
 *    1622 (0x656). Steps CLAMP at 0/16 — no wrap arm is pinned in @0x9ef8c
 *    (the mission CM_MovePage wrap words have no Help twin here), so the
 *    clamped edge is the honest fail-closed, never an invented wrap.
 *  - comp 7 (04_c_tnextp) @0x9efc4 / comp 8 (04_c_tprep) @0x9f00c: shift the
 *    five-page tab window (lands on the first page of the next/previous
 *    window, clamped to the 17-page total); no SFX arm is pinned for these
 *    two in the audit — the controller plays NOTHING (silent, not invented).
 *  - comp 3 (04_c_back) / comp 14 (00_c_close), arm @0x9ef3c:
 *    `ChangeFrame(3,0) @0x9ef58` (ReturnFrame pops to GameFrame — state 4).
 *  - comp 4 (listbg) slot @0x9ee5c: tab-bar background; no target resolved
 *    in save-help-frames.md §3.4 -> chrome tap, parked.
 */

import {
  buildRoP4HelpPage,
  hitRoP4Help,
  ROP4_HELP_PAGES,
  ROP4_HELP_TABS_PER_VIEW,
} from '../../render/rop4/help.js';

/** Dispatch words for the help taps (the tap publication). */
export const ROP4_HELP_DISPATCH = Object.freeze({
  tab: 'help:tab',
  page: 'help:page',
  group: 'help:tab-group',
  close: 'help:close',
  chrome: 'menu:character-menu-inert',
  miss: 'parked:help',
});

function isSeam(fn, name) {
  if (fn === undefined || fn === null) return null;
  if (typeof fn !== 'function') throw new TypeError(`rop4 help controller: ${name} must be a function (host seam) or absent`);
  return fn;
}

/**
 * Create the (2,25) machine at page `page` (0-based, 17 pages). `bank` =
 * decoded t_ko strings (data/t_ko.json payloadB64 -> font.js
 * `decodeTextBank`) for the header/body texts; `sfx(id)` is the sound seam;
 * `changeFrame(verb, sub)` is the frame-stack seam.
 */
export function createRoP4HelpController({ page = 0, bank = null, sfx = null, changeFrame = null } = {}) {
  if (!Number.isInteger(page) || page < 0 || page >= ROP4_HELP_PAGES) {
    throw new RangeError(`rop4 help controller: page ${String(page)} outside Help::Init 0..16 (#0x11 @0x9f728)`);
  }
  const play = isSeam(sfx, 'sfx');
  const change = isSeam(changeFrame, 'changeFrame');
  let current = page;

  const clampPage = (p) => Math.min(ROP4_HELP_PAGES - 1, Math.max(0, p));

  const driver = {
    plan(display) {
      return buildRoP4HelpPage({ w: display?.w, h: display?.h, page: current, bank });
    },

    snapshot() {
      return Object.freeze({ page: current, total: ROP4_HELP_PAGES });
    },

    /** One tap at the live halves. */
    tap(x, y, display) {
      const plan = driver.plan(display);
      const hit = hitRoP4Help(plan, x, y);
      if (!hit) return { action: 'miss', dispatch: ROP4_HELP_DISPATCH.miss, hit: null };
      if (hit.kind === 'tab') return driver.tapTab(hit.tab);
      if (hit.kind === 'page') return driver.tapPage(hit.dir);
      if (hit.kind === 'tab-group') return driver.tapTabGroup(hit.dir);
      if (hit.kind === 'close') return driver.tapClose();
      return { action: 'chrome', comp: hit.comp, dispatch: ROP4_HELP_DISPATCH.chrome, via: 'listbg slot @0x9ee5c target unresolved in the audit (chrome only)' };
    },

    /** Topic tab 0..4 of the CURRENT window (arm @0x9ee8c, SFX 1618). */
    tapTab(tab) {
      if (!Number.isInteger(tab) || tab < 0 || tab >= ROP4_HELP_TABS_PER_VIEW) {
        throw new RangeError(`tapTab: tab ${String(tab)} outside list01..05 (0..4)`);
      }
      const group = Math.floor(current / ROP4_HELP_TABS_PER_VIEW);
      const target = group * ROP4_HELP_TABS_PER_VIEW + tab;
      if (target >= ROP4_HELP_PAGES) {
        return { action: 'none', tab, note: `deactivated past-total tab (window floor(page/5), total #0x11 @0x9f728) takes no tap` };
      }
      current = target;
      play?.(1618); // SFX 0x652 (arm @0x9ee8c)
      return {
        action: 'tab',
        tab,
        comp: 9 + tab,
        page: current,
        sfx: 1618,
        dispatch: ROP4_HELP_DISPATCH.tab,
        via: `Help::onReleasedComponent comp ${9 + tab} -> @0x9ee8c (tab ${tab}, SFX 0x652)`,
      };
    },

    /** btn_next (comp 5) / btn_pre (comp 6), arm @0x9ef8c, SFX 1622. */
    tapPage(dir) {
      if (dir !== 1 && dir !== -1) throw new RangeError(`tapPage: dir ${String(dir)}`);
      const before = current;
      current = clampPage(current + dir);
      play?.(1622); // SFX 0x656 (@0x9ef8c leg)
      return {
        action: 'page',
        direction: dir === 1 ? 'next' : 'prev',
        comp: dir === 1 ? 5 : 6,
        page: current,
        pageBefore: before,
        clamped: current === before,
        sfx: 1622,
        dispatch: ROP4_HELP_DISPATCH.page,
        via: 'btn_next @0x9ee60 / btn_pre @0x9ee64 -> @0x9ef8c (page step, SFX 0x656); no wrap arm pinned -> clamp at 0/16',
      };
    },

    /** 04_c_tnextp (comp 7) @0x9efc4 / 04_c_tprep (comp 8) @0x9f00c: shift
     *  the five-page window; silent (no SFX pinned). */
    tapTabGroup(dir) {
      if (dir !== 1 && dir !== -1) throw new RangeError(`tapTabGroup: dir ${String(dir)}`);
      const window = Math.floor(current / ROP4_HELP_TABS_PER_VIEW);
      const next = Math.min(Math.ceil(ROP4_HELP_PAGES / ROP4_HELP_TABS_PER_VIEW) - 1, Math.max(0, window + dir));
      const before = window;
      current = clampPage(next * ROP4_HELP_TABS_PER_VIEW);
      return {
        action: 'tab-group',
        direction: dir === 1 ? 'forward' : 'back',
        comp: dir === 1 ? 7 : 8,
        window: next,
        windowBefore: before,
        clamped: next === before,
        page: current,
        sfx: null,
        dispatch: ROP4_HELP_DISPATCH.group,
        via: dir === 1 ? '04_c_tnextp @0x9ee68 -> @0x9efc4 (window +1)' : '04_c_tprep @0x9ee6c -> @0x9f00c (window -1)',
      };
    },

    /** Back/close (comps 3/14): ChangeFrame(3,0) @0x9ef58 (pop to GameFrame). */
    tapClose(comp = 14) {
      change?.(3, 0);
      return {
        action: 'close',
        comp,
        changeFrame: [3, 0],
        dispatch: ROP4_HELP_DISPATCH.close,
        via: comp === 14
          ? '00_c_close @0x9ee84 -> @0x9ef3c -> ChangeFrame(3,0) @0x9ef58'
          : '04_c_back @0x9ee58 -> @0x9ef3c -> ChangeFrame(3,0) @0x9ef58',
      };
    },
  };
  return driver;
}
