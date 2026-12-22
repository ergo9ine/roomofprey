// @ts-check
/**
 * Pack 6 inspect only live UI audit snapshot and diagnostic pick.
 * Active forms come from session mode, hub slot, overlay state and host stack.
 * Runtime and layout forms stay tagged and router owned rects supply targets.
 */

import { createRop6FormTree } from '../ui/form-tree.js';
import {
  parseRoP6Form,
  ROP6_ID_DRAWPAGE,
  ROP6_ID_HIDDEN,
  ROP6_ID_SELF_HIT,
  ROP6_ID_SWALLOW,
  ROP6_ID_TOUCHABLE_MASK,
} from '../ui/forms.js';
import { ROP6_BACKLOG_RECTS } from '../ui/backlog.js';
import { listBarHidden } from '../ui/theater-lists.js';
import { rop6AuditMenuTargets, rop6AuditTheaterTargets } from './ui-audit-routes.js';
import { applyRoP6PauseVisibility, rop6PausePickLayer } from './ui-audit-pause.js';
import { hasRop6EntryModal } from './entry-modal.js';

const SURFACE = Object.freeze({ width: 1280, height: 768 });
const SURFACE_RECT = Object.freeze({ x: 0, y: 0, w: 1280, h: 768 });
const MAX_NODES = 10000;
const MAX_DEPTH = 64;
const CONTAINER_KINDS = new Set([9, 10, 15, 18]);

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} AuditRect
 * @typedef {{ key: string, formId: number, offset: number | null, regIndex: number | null, kind: number | null, name: string | null, rect: AuditRect, clip: AuditRect | null, visible: boolean | null, touchable: boolean | null, source: string }} AuditNode
 */

const HUB_FORM_BY_KIND = Object.freeze({
  shop: 30, cashshop: 26, postbox: 27, options: 22, summary: 19,
  collection: 21, character: 20, event: 41, recommend: 37,
});

const DRIVER_FORM_BY_NAME = Object.freeze({
  InGameMenu: 17, InvenGame: 14, MissionMenu: 18, SummaryMenu: 19,
  CharacterMenu: 20, CollectionMenu: 21, OptionMenu: 22, MainMenu: 25,
  EpisodeMenu: 28, BackLogMenu: 29, ScreenRateMenu: 31, TitleMenu: 33,
  CommonPop: 3, ItemPop: 15, EventTalkNarr: 16, EventMapMission: 6, EventOnlySkipUI: 40,
});

const STACK_KEY_FORM = Object.freeze({
  popup: 3, itempop: 15, backlog: 29, banner: 6, mono: 16, skipui: 40,
  screenrate: 31, episode: 28, 'pause-menu': 17, inven: 14, recommend: 37,
});

const MODAL_SOURCES = new Set([
  'popup', 'backlog', 'itempop', 'hub-screen', 'console', 'recommend',
  'pause-menu', 'pause-mode', 'inven', 'voice-ask', 'mono', 'modal',
  'shop', 'cashshop', 'postbox', 'options', 'summary', 'collection',
  'character', 'event', 'theater', 'cashshop-help', 'entry-guide',
]);
const MODAL_FORMS = new Set([3, 15, 29, 14, 17, 18, 19, 20, 21, 22, 26, 27, 30, 37, 41]);
const BASE_FORM_BY_MODE = Object.freeze({ title: 33, mainmenu: 25, screenrate: 31, episode: 28, play: 1 });
const THEATER_BAR_NAME = /^m_(?:pnl|sg)(?:Top|Bottom)Bar_(?:Edit_)?Touch_[A-Za-z0-9_]+$/;

/** @param {any} value @returns {boolean} */
function isObj(value) {
  return Boolean(value) && typeof value === 'object';
}

/** @param {any} value @returns {boolean} */
function isFiniteNum(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/** @param {any} value @param {number} min @param {number} max @returns {number | null} */
function boundedInt(value, min, max) {
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

/** @param {string[]} issues @param {string} text @returns {void} */
function addIssue(issues, text) {
  if (!issues.includes(text)) issues.push(text);
}

/**
 * Static UI identifiers only. Asset control names use letters, digits and
 * underscores. Anything else is treated as possible user text.
 * @param {any} value @returns {string | null}
 */
function identifierOf(value) {
  if (typeof value !== 'string' || value.length < 1 || value.length > 128) return null;
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(value) ? value : null;
}

/** @param {any} value @returns {string | null} */
function codeOf(value) {
  return typeof value === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(value) ? value : null;
}

/** @param {any} value @returns {AuditRect | null} */
function rectOf(value) {
  if (Array.isArray(value)) {
    if (value.length < 4 || ![value[0], value[1], value[2], value[3]].every(isFiniteNum)) return null;
    return { x: value[0], y: value[1], w: value[2], h: value[3] };
  }
  if (!isObj(value)) return null;
  const rect = {
    x: isFiniteNum(value.x) ? value.x : value.left,
    y: isFiniteNum(value.y) ? value.y : value.top,
    w: isFiniteNum(value.w) ? value.w : value.width,
    h: isFiniteNum(value.h) ? value.h : value.height,
  };
  return [rect.x, rect.y, rect.w, rect.h].every(isFiniteNum) ? rect : null;
}

/** @param {AuditRect} a @param {AuditRect} b @returns {AuditRect} */
function intersectRect(a, b) {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  return {
    x, y,
    w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - x),
    h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - y),
  };
}

/** @param {any} value @returns {boolean} */
function looksLikeForm(value) {
  return isObj(value) && Array.isArray(value.children);
}

/**
 * Unique key within one snapshot.
 * @param {Set<string>} seen @param {string} base @returns {string}
 */
function uniqueKey(seen, base) {
  if (!seen.has(base)) {
    seen.add(base);
    return base;
  }
  let suffix = 2;
  while (seen.has(`${base}#${suffix}`)) suffix += 1;
  const key = `${base}#${suffix}`;
  seen.add(key);
  return key;
}

/**
 * Session mode and patch mode from actual context fields with unknown modes as issue codes.
 * @param {any} ctx @param {string[]} issues @returns {{ rawMode: string | null, mode: string | null, patchMode: string | null }}
 */
function modesOf(ctx, issues) {
  const raw = typeof ctx.mode === 'string' ? ctx.mode : null;
  const known = new Set(['title', 'mainmenu', 'screenrate', 'episode', 'play']);
  const rawMode = raw !== null && known.has(raw) ? raw : null;
  if (raw !== null && rawMode === null) addIssue(issues, 'mode-unknown');
  const fromDataset = ctx.canvas?.dataset?.rop6PatchMode;
  const fromPolicy = ctx.patchPolicy?.mode;
  const candidate = fromDataset === 'patched' || fromDataset === 'strict-original' ? fromDataset : fromPolicy;
  const patchMode = candidate === 'patched' || candidate === 'strict-original' ? candidate : null;
  return { rawMode, mode: rawMode, patchMode };
}

/** @param {any} screenObj @param {any} dataset @returns {number | null} */
function theaterFormIdOf(screenObj, dataset) {
  const popupForm = boundedInt(screenObj?.state?.popup?.form, 43, 56);
  if (popupForm !== null) return popupForm;
  if (screenObj?.state?.screen === 'play') return null;
  const screenForm = boundedInt(screenObj?.state?.screen, 43, 56);
  if (screenForm !== null) return screenForm;
  const raw = dataset?.rop6Theater;
  if (typeof raw !== 'string') return null;
  const match = /^screen:(\d{2})(?::|$)/.exec(raw.trim());
  return match ? boundedInt(Number(match[1]), 43, 56) : null;
}

/** @param {any} entry @param {number | null} hubFormId @param {number | null} menuModeFormId @returns {number | null} */
function stackEntryFormIdOf(entry, hubFormId, menuModeFormId) {
  const direct = boundedInt(entry?.formId, 1, 56);
  if (direct !== null) return direct;
  const key = codeOf(entry?.key);
  if (key === null) return null;
  if (key === 'hub-screen') return hubFormId;
  if (key === 'pause-mode') {
    const driver = codeOf(entry?.payload?.kind);
    return menuModeFormId
      ?? (driver !== null ? DRIVER_FORM_BY_NAME[/** @type {keyof typeof DRIVER_FORM_BY_NAME} */ (driver)] ?? null : null);
  }
  return STACK_KEY_FORM[/** @type {keyof typeof STACK_KEY_FORM} */ (key)] ?? null;
}

/** @param {any[]} stack @param {any} formId @param {string} source @returns {void} */
function addStackEntry(stack, formId, source) {
  const id = boundedInt(formId, 1, 56);
  if (id === null) return;
  const existing = stack.findIndex((entry) => entry.formId === id);
  if (existing >= 0) stack.splice(existing, 1);
  stack.push({ formId: id, source });
}

/** @param {any} hubScreenObj @param {string | null} hubKind @param {number | null} theaterFormId @returns {number | null} */
function hubFormIdOf(hubScreenObj, hubKind, theaterFormId) {
  const direct = boundedInt(hubScreenObj?.formId, 1, 56);
  if (direct !== null) return direct;
  if (hubKind !== null) return HUB_FORM_BY_KIND[/** @type {keyof typeof HUB_FORM_BY_KIND} */ (hubKind)] ?? theaterFormId;
  return theaterFormId;
}

/** @param {any} menuMode @returns {number | null} */
function menuModeFormIdOf(menuMode) {
  const direct = boundedInt(menuMode?.screen?.formId, 1, 56);
  if (direct !== null) return direct;
  const driver = codeOf(menuMode?.driver) ?? codeOf(menuMode?.screen?.driver);
  return driver !== null ? DRIVER_FORM_BY_NAME[/** @type {keyof typeof DRIVER_FORM_BY_NAME} */ (driver)] ?? null : null;
}

/** @param {any} ctx @param {any} hostState @returns {boolean} */
function recommendShowingOf(ctx, hostState) {
  return ctx.toolsHost?.couponScreen?.kind === 'recommend'
    || hostState.tools?.couponScreen?.kind === 'recommend';
}

/**
 * Active manual cash help from the hub screen wrapper.
 * Only the presence of the controller object is read here.
 * @param {any} hubScreen @param {string | null} hubKind @returns {boolean}
 */
function cashHelpActiveOf(hubScreen, hubKind) {
  if (hubKind !== 'cashshop' || !hubScreen) return false;
  try {
    const controller = hubScreen.cashHelp;
    return (typeof controller === 'object' && controller !== null) || typeof controller === 'function';
  } catch {
    return false;
  }
}

/**
 * Active first entry guide from the runtime modal store.
 * The dataset marker alone never activates the audit layer.
 * @param {any} hostState @returns {boolean}
 */
function entryGuideActiveOf(hostState) {
  try {
    return hasRop6EntryModal(hostState) === true;
  } catch {
    return false;
  }
}

/** Hub and ingame parts resolved once for stack, runtime and router use. @param {any} ctx @returns {any} */
function hubPartsOf(ctx) {
  const hostState = ctx.hostState ?? {};
  const hub = hostState.hub ?? {};
  const ingame = hostState.ingame ?? {};
  const hubKind = codeOf(hub.screen?.kind);
  const hubScreenObj = hub.screen?.screen ?? null;
  const theaterPlay = hubKind === 'theater' && hubScreenObj?.state?.screen === 'play' && !hubScreenObj?.state?.popup;
  const theaterFormId = hubKind === 'theater' ? theaterFormIdOf(hubScreenObj, ctx.canvas?.dataset ?? {}) : null;
  const menuMode = ingame.menuMode ?? null;
  return {
    hostState, hub, overlays: hostState.overlays ?? {}, ingame, hubKind, hubScreenObj, theaterFormId, theaterPlay,
    hubFormId: hubFormIdOf(hubScreenObj, hubKind, theaterFormId),
    menuMode, menuModeFormId: menuModeFormIdOf(menuMode),
    consoleShowing: ctx.toolsHost?.consoleScreen?.view?.showing === true,
    recommendShowing: recommendShowingOf(ctx, hostState),
    cashHelpActive: cashHelpActiveOf(hub.screen, hubKind),
    entryGuideActive: entryGuideActiveOf(hostState),
  };
}

/** @param {any[]} stack @param {any} ctx @param {any} parts @param {any} modes @returns {void} */
function addBaseStack(stack, ctx, parts, modes) {
  if (modes.rawMode === null) return;
  const baseFormId = BASE_FORM_BY_MODE[/** @type {keyof typeof BASE_FORM_BY_MODE} */ (modes.rawMode)];
  let source = modes.rawMode;
  if (modes.rawMode === 'title' && ctx.titleHosts) source = 'titleHosts';
  if (modes.rawMode === 'mainmenu' && parts.hub.current) source = 'hub';
  addStackEntry(stack, baseFormId, source);
}

/** @param {any[]} stack @param {any} parts @returns {void} */
function addOverlayStack(stack, parts) {
  const overlays = parts.overlays;
  const rows = [
    ['banner', 6, overlays.banner], ['mono', 16, overlays.mono],
    ['skipui', 40, overlays.skipui], ['itempop', 15, overlays.itempop],
    ['popup', 3, overlays.popup || overlays.popupPending],
    ['backlog', 29, overlays.backlog?.screen],
  ];
  for (const [source, formId, present] of rows) {
    if (present) addStackEntry(stack, formId, source);
  }
  if (parts.ingame.menu) addStackEntry(stack, 17, 'pause-menu');
  if (parts.menuMode && parts.menuModeFormId !== null) addStackEntry(stack, parts.menuModeFormId, 'pause-mode');
  if (parts.ingame.inven) addStackEntry(stack, 14, 'inven');
}

/** @param {any[]} stack @param {any} parts @returns {void} */
function addHubStack(stack, parts) {
  if (parts.hubKind === 'theater') {
    addStackEntry(stack, parts.theaterFormId, 'theater');
  } else {
    addStackEntry(stack, parts.hubFormId, parts.hubKind ?? 'hub-screen');
  }
  if (parts.recommendShowing) addStackEntry(stack, 37, 'recommend');
}

/** @param {any[]} stack @param {any} parts @returns {void} */
function applyFormStack(stack, parts) {
  const formStack = parts.hostState?.formStack;
  if (typeof formStack?.entries !== 'function') return;
  const entries = formStack.entries();
  if (!Array.isArray(entries)) return;
  for (const entry of entries) {
    if (!isObj(entry)) continue;
    const key = codeOf(entry.key);
    if (key === 'entry-guide') continue;
    if ((key === 'episode' || key === 'screenrate') && parts.rawMode !== null && key !== parts.rawMode) continue;
    const formId = stackEntryFormIdOf(entry, parts.hubFormId, parts.menuModeFormId);
    addStackEntry(stack, formId, key ?? 'formStack');
  }
}

/**
 * Form 36 cash help above the cashshop form 26 while its controller is present.
 * Higher precedence overlays are restored above the help form.
 * @param {any[]} stack @param {any} parts @returns {void}
 */
function applyCashHelpStack(stack, parts) {
  if (!parts.cashHelpActive) return;
  addStackEntry(stack, 36, 'cashshop-help');
  const overlays = parts.overlays;
  if (overlays.backlog?.screen) addStackEntry(stack, 29, 'backlog');
  if (overlays.popup || overlays.popupPending) addStackEntry(stack, 3, 'popup');
  if (parts.recommendShowing) addStackEntry(stack, 37, 'recommend');
}

/**
 * Form 36 entry guide above every retained parent layer while active.
 * The runtime store is authoritative so a stale stack entry stays out.
 * @param {any[]} stack @param {any} parts @returns {void}
 */
function applyEntryGuideStack(stack, parts) {
  if (!parts.entryGuideActive) return;
  addStackEntry(stack, 36, 'entry-guide');
}

/** @param {any} parts @param {any} modes @returns {string | null} */
function screenOf(parts, modes) {
  const overlays = parts.overlays;
  const candidates = [
    ['entry-guide', parts.entryGuideActive],
    ['console', parts.consoleShowing], ['recommend', parts.recommendShowing],
    ['popup', overlays.popup || overlays.popupPending], ['backlog', overlays.backlog?.screen],
    ['cashshop-help', parts.cashHelpActive],
    ['pause-mode', parts.menuMode], ['pause-menu', parts.ingame.menu],
    ['inven', parts.ingame.inven], ['itempop', overlays.itempop],
    ['mono', overlays.mono], ['skipui', overlays.skipui], ['banner', overlays.banner],
    ['theater-play', parts.theaterPlay], ['hub', parts.hubKind], ['mode', modes.rawMode],
  ];
  for (const [name, present] of candidates) {
    if (present) return name === 'hub' ? parts.hubKind : name === 'mode' ? modes.rawMode : name;
  }
  return null;
}

/** Active stack and screen label in bottom to top order. @param {any} ctx @returns {any} */
function buildStack(ctx) {
  const parts = hubPartsOf(ctx);
  const issues = [];
  const modes = modesOf(ctx, issues);
  /** @type {any[]} */
  const stack = [];
  addBaseStack(stack, ctx, parts, modes);
  addOverlayStack(stack, parts);
  addHubStack(stack, parts);
  applyFormStack(stack, parts);
  applyCashHelpStack(stack, parts);
  applyEntryGuideStack(stack, parts);
  if (parts.theaterPlay) stack.splice(0, stack.length, ...stack.filter((entry) => entry.formId !== 25));
  if (parts.hubKind === 'theater' && parts.theaterFormId === null && !parts.theaterPlay) addIssue(issues, 'theater-form-unknown');
  if (parts.consoleShowing) addIssue(issues, 'console-dom-only');
  if (ctx.canvas?.dataset?.rop6State === 'refused') addIssue(issues, 'host-refused');
  return {
    ...parts, stack, issues,
    screen: screenOf(parts, modes),
    rawMode: modes.rawMode, mode: modes.mode, patchMode: modes.patchMode,
  };
}

/**
 * Cached ready forms through the bounded cache iterator without lookup order refresh.
 * @param {any} blobs @returns {Map<number, any>}
 */
function cachedFormsOf(blobs) {
  /** @type {Map<number, any>} */
  const out = new Map();
  if (typeof blobs?.entries !== 'function') return out;
  for (const [key, rec] of blobs.entries()) {
    if (!isObj(rec) || (rec.st !== undefined && rec.st !== 'ready')) continue;
    let formId = boundedInt(rec.form?.formId ?? rec.formId, 1, 56);
    if (formId === null && Number.isInteger(key) && key >= 0 && key <= 55) formId = key + 1;
    if (formId !== null && !out.has(formId)) out.set(formId, rec);
  }
  return out;
}

/** @param {any} env @param {number} formId @returns {Uint8Array | null} */
function bytesOf(env, formId) {
  const recBytes = env.cached.get(formId)?.bytes;
  if (recBytes instanceof Uint8Array) return recBytes;
  if (formId === 28 && env.menuForms?.formBytes28 instanceof Uint8Array) return env.menuForms.formBytes28;
  if (formId === 25 && env.menuForms?.formBytes25 instanceof Uint8Array) return env.menuForms.formBytes25;
  const value = env.formBytes?.get?.(`blobs/gameui.png/1_${formId - 1}.bin`);
  return value instanceof Uint8Array ? value : null;
}

/** @param {any} env @param {number} formId @param {string[]} issues @returns {any} */
function layoutFormOf(env, formId, issues) {
  const rec = env.cached.get(formId);
  if (looksLikeForm(rec?.form)) return rec.form;
  if (formId === 28 && looksLikeForm(env.menuForms?.form28)) return env.menuForms.form28;
  if (formId === 25 && looksLikeForm(env.menuForms?.form25)) return env.menuForms.form25;
  const bytes = bytesOf(env, formId);
  if (!bytes) return null;
  try {
    return parseRoP6Form(bytes, { formIndex: formId - 1 });
  } catch {
    addIssue(issues, `form-${formId}-parse-unavailable`);
    return null;
  }
}

/** @param {any} root @param {number | null} expectedFormId @returns {any} */
function directFormOf(root, expectedFormId) {
  if (!isObj(root)) return null;
  const candidates = [
    root.formAdj, root.form, root.screen?.formAdj, root.screen?.form,
    root.screen?.layout?.form, root.layout?.form, root.mount?.form,
    root.route?.mount?.formAdj, root.route?.mount?.form, root.route?.screen?.form,
    root.mono?.form, root.screen?.screen?.form,
  ];
  for (const form of candidates) {
    if (!looksLikeForm(form)) continue;
    const formId = boundedInt(form.formId, 1, 56);
    if (expectedFormId === null || formId === expectedFormId || formId === null) return form;
  }
  return null;
}

/** @param {any} root @returns {Set<string>} */
function shownNamesOf(root) {
  const out = new Set();
  for (const holder of [root, root?.screen]) {
    if (!isObj(holder)) continue;
    for (const prop of ['visible', 'shown', 'shownTwins']) {
      const value = holder[prop];
      const list = value instanceof Set ? [...value] : Array.isArray(value) ? value : null;
      if (!list || list.length === 0 || !list.every((item) => identifierOf(item) !== null)) continue;
      for (const item of list) out.add(item);
    }
  }
  return out;
}

/**
 * Offsets of shown twins from the screen element directory. This aligns
 * runtime visibility by offset when tree names are unresolved.
 * @param {any} root @param {Set<string>} shownNames @returns {Set<number>}
 */
function shownOffsetsOf(root, shownNames) {
  const out = new Set();
  for (const holder of [root, root?.screen]) {
    if (!Array.isArray(holder?.elements)) continue;
    for (const entry of holder.elements) {
      const name = identifierOf(entry?.name);
      const offset = boundedInt(entry?.offset, 0, 0xffffff);
      if (name !== null && offset !== null && shownNames.has(name)) out.add(offset);
    }
  }
  return out;
}

/** @param {any} ctx @param {any} parts @returns {Map<number, { form: any, root: any }>} */
function runtimeFormsOf(ctx, parts) {
  /** @type {Map<number, { form: any, root: any }>} */
  const out = new Map();
  const pairs = [
    [ctx.titleHosts, 33], [parts.hub.current?.hub, 25], [parts.hub.current, 25],
    [parts.hub.screenRate?.route?.mount, 31], [parts.hub.screen, parts.hubFormId],
    [parts.ingame.menu, 17], [parts.ingame.menuMode, parts.menuModeFormId],
    [parts.overlays.mono, 16], [parts.overlays.skipui, 40],
    [ctx.toolsHost?.couponScreen, 37], [ctx.rop6EpState, 28],
  ];
  for (const [root, expected] of pairs) {
    const form = directFormOf(root, expected);
    const formId = boundedInt(form?.formId, 1, 56) ?? expected;
    if (form && formId !== null && !out.has(formId)) out.set(formId, { form, root });
  }
  const mounted = parts.hubScreenObj?.mounted;
  const mountedForm = parts.theaterFormId !== null && mounted instanceof Map ? mounted.get(parts.theaterFormId) : null;
  if (looksLikeForm(mountedForm?.form) && parts.theaterFormId !== null && !out.has(parts.theaterFormId)) {
    out.set(parts.theaterFormId, { form: mountedForm.form, root: mountedForm });
  }
  return out;
}

/** @param {any} node @param {any} walk @returns {any} */
function flagsOf(node, walk) {
  const idWord = (Number.isInteger(node.idWord) ? node.idWord : 0) >>> 0;
  const name = identifierOf(node.name);
  const offset = boundedInt(node.offset, 0, 0xffffff);
  const shown = (name !== null && walk.shownNames.has(name))
    || (offset !== null && walk.shownOffsets?.has(offset) === true);
  let selfHidden = node.ownHidden === true;
  if (node.visibleOverride === false) selfHidden = true;
  else if (node.visibleOverride === true) selfHidden = false;
  if (shown) selfHidden = false;
  const hidden = walk.ancestorHidden || selfHidden;
  const swallow = walk.ancestorSwallow || (idWord & ROP6_ID_SWALLOW) !== 0;
  const effectiveIdWord = shown ? (idWord & ~ROP6_ID_HIDDEN) >>> 0 : idWord;
  const rawTouchable = (effectiveIdWord & ROP6_ID_TOUCHABLE_MASK) === ROP6_ID_SELF_HIT;
  return {
    idWord, name, hidden, swallow,
    visible: !hidden && !walk.drawBlocked,
    touchable: rawTouchable && !hidden && !swallow && !walk.drawBlocked,
    offset,
    regIndex: boundedInt(node.regIndex, 0, 0xffffff),
    kind: boundedInt(node.kind, 0, 0xff),
  };
}

/** @param {any} node @param {any} walk @param {any} flags @returns {AuditRect | null} */
function childClipOf(node, walk, flags) {
  const children = Array.isArray(node.children) ? node.children : [];
  const isContainer = children.length > 0 || CONTAINER_KINDS.has(flags.kind ?? -1);
  if (!isContainer) return walk.clipChain;
  const rect = rectOf(node.rect) ?? SURFACE_RECT;
  return walk.clipChain ? intersectRect(walk.clipChain, rect) : intersectRect(SURFACE_RECT, rect);
}

/** @param {any} node @param {any} walk @returns {void} */
function walkTreeNode(node, walk) {
  if (walk.seen.has(node)) {
    addIssue(walk.issues, 'tree-cycle');
    return;
  }
  if (walk.depth > MAX_DEPTH) {
    addIssue(walk.issues, 'tree-too-deep');
    return;
  }
  if (walk.out.length >= MAX_NODES) return;
  const rect = rectOf(node.rect);
  if (!rect) addIssue(walk.issues, `form-${walk.formId}-rect-unavailable`);
  const flags = flagsOf(node, walk);
  const identity = flags.regIndex !== null
    ? `r${flags.regIndex}`
    : flags.offset !== null
      ? `o${flags.offset}`
      : `p${walk.path}`;
  walk.out.push({
    key: uniqueKey(walk.seenKeys, `${walk.source === 'runtime' ? 'r' : 'l'}${walk.formId}:${identity}`),
    formId: walk.formId,
    offset: flags.offset, regIndex: flags.regIndex, kind: flags.kind, name: flags.name,
    rect: rect ?? { x: 0, y: 0, w: 0, h: 0 },
    clip: walk.clipChain ? { ...walk.clipChain } : null,
    visible: flags.visible, touchable: flags.touchable, source: walk.source,
  });
  const children = Array.isArray(node.children) ? node.children : [];
  const clipChain = childClipOf(node, walk, flags);
  const isDrawPage = (flags.idWord & ROP6_ID_DRAWPAGE) !== 0;
  const drawPage = Number.isInteger(node.drawPage) ? node.drawPage : 0;
  walk.seen.add(node);
  try {
    for (let index = 0; index < children.length; index += 1) {
      walkTreeNode(children[index], {
        ...walk, depth: walk.depth + 1, path: `${walk.path}.${index}`,
        ancestorHidden: flags.hidden, ancestorSwallow: flags.swallow,
        drawBlocked: walk.drawBlocked || (isDrawPage && index !== drawPage), clipChain,
      });
      if (walk.out.length >= MAX_NODES) break;
    }
  } finally {
    walk.seen.delete(node);
  }
}

/** @param {any} job one object holding form, bytes, info and output sinks @returns {boolean} */
function emitFormNodes(job) {
  if (!looksLikeForm(job.form)) return false;
  /** @type {any} */
  let tree = null;
  try {
    tree = createRop6FormTree(job.form, {
      formBytes: job.bytes, infoBytes: job.infoBytes,
      surface: { width: SURFACE.width, height: SURFACE.height },
    });
  } catch {
    addIssue(job.issues, `form-${job.formId}-tree-bytes-unavailable`);
  }
  if (!tree) {
    try {
      tree = createRop6FormTree(job.form, { surface: { width: SURFACE.width, height: SURFACE.height } });
    } catch {
      addIssue(job.issues, `form-${job.formId}-tree-unavailable`);
      return false;
    }
  }
  const roots = tree.snapshot?.()?.nodes;
  if (!Array.isArray(roots)) return false;
  const before = job.out.length;
  for (let index = 0; index < roots.length; index += 1) {
    walkTreeNode(roots[index], {
      formId: job.formId, source: job.source, shownNames: job.shownNames, shownOffsets: job.shownOffsets ?? new Set(),
      seenKeys: job.seenKeys, out: job.out, issues: job.issues,
      seen: new Set(), depth: 0, path: `${index}`,
      ancestorHidden: false, ancestorSwallow: false, drawBlocked: false, clipChain: null,
    });
  }
  return job.out.length > before;
}

/** @param {AuditNode[]} nodes @returns {any} */
function lookupOf(nodes) {
  const byOffset = new Map();
  const byName = new Map();
  for (const source of ['runtime', 'layout']) {
    for (const node of nodes) {
      if (node.source !== source) continue;
      if (node.offset !== null && !byOffset.has(`${node.formId}:${node.offset}`)) byOffset.set(`${node.formId}:${node.offset}`, node);
      if (node.name !== null && !byName.has(`${node.formId}:${node.name}`)) byName.set(`${node.formId}:${node.name}`, node);
    }
  }
  return { byOffset, byName };
}

/** @param {any} entry @returns {AuditRect | null} */
function rowRectOf(entry) {
  return rectOf(entry?.rect) ?? rectOf(entry?.hitRect) ?? rectOf(entry?.touchRect) ?? rectOf(entry?.area) ?? rectOf(entry);
}

/** @param {any} entry @param {number} formId @param {any} lookup @returns {any} */
function matchedNodeOf(entry, formId, lookup) {
  const offset = boundedInt(entry?.offset ?? entry?.control?.offset, 0, 0xffffff);
  if (offset !== null) {
    const node = lookup.byOffset.get(`${formId}:${offset}`) ?? null;
    if (node) return node;
  }
  const name = identifierOf(entry?.name) ?? identifierOf(entry?.key);
  return name !== null ? lookup.byName.get(`${formId}:${name}`) ?? null : null;
}

/** @param {any} entry @param {any} matched @returns {string | null} */
function rowNameOf(entry, matched) {
  const direct = identifierOf(entry?.name);
  if (direct !== null) return direct;
  const keyName = identifierOf(entry?.key);
  if (keyName !== null && keyName.includes('_')) return keyName;
  return matched?.name ?? null;
}

/** @param {number | null} regIndex @param {number | null} offset @param {string | null} name @param {AuditRect} rect @returns {string} */
function rowIdentityOf(regIndex, offset, name, rect) {
  if (regIndex !== null) return `r${regIndex}`;
  if (offset !== null) return `o${offset}`;
  return name ?? `x${Math.trunc(rect.x)},${Math.trunc(rect.y)}`;
}

/** @param {any} entry @param {any} env @returns {AuditNode | null} */
function targetOfRow(entry, env) {
  if (!isObj(entry)) return null;
  const rect = rowRectOf(entry);
  if (!rect || !(rect.w > 0) || !(rect.h > 0)) return null;
  const matched = matchedNodeOf(entry, env.formId, env.lookup);
  const name = rowNameOf(entry, matched);
  const regIndex = boundedInt(entry.regIndex ?? entry.reg ?? matched?.regIndex, 0, 0xffffff);
  const offset = boundedInt(entry.offset ?? entry.control?.offset, 0, 0xffffff) ?? matched?.offset ?? null;
  const disabled = entry.disabled === true || entry.touchable === false || entry.touch === false;
  return {
    key: uniqueKey(env.keys, `router${env.formId}:${rowIdentityOf(regIndex, offset, name, rect)}`),
    formId: env.formId, offset, regIndex,
    kind: boundedInt(entry.kind ?? entry.control?.kind ?? matched?.kind, 0, 0xff),
    name, rect, clip: rectOf(entry.clip),
    visible: entry.visible !== false, touchable: !disabled, source: 'router',
  };
}

/** @param {any} entry @param {any} env @returns {void} */
function pushTargetRow(entry, env) {
  if (env.out.length >= MAX_NODES) return;
  const target = targetOfRow(entry, env);
  if (target) env.out.push(target);
}

/** @param {any} entry @param {any} env @returns {boolean} */
function directoryHitProven(entry, env) {
  const name = identifierOf(entry?.name);
  if (name !== null && env.shownNames.has(name)) return true;
  return matchedNodeOf(entry, env.formId, env.lookup)?.touchable === true;
}

/**
 * Directory rect resolution from mounted alignment metadata with anchored, adjusted and runtime rects in that order.
 * @param {any} entry @param {any} container @param {any} env @returns {any}
 */
function resolvedDirectoryEntry(entry, container, env) {
  const name = identifierOf(entry?.name);
  const anchored = name !== null && container.anchoredByName instanceof Map
    ? rectOf(container.anchoredByName.get(name))
    : null;
  if (anchored) return { ...entry, rect: anchored };
  const offset = boundedInt(entry?.offset, 0, 0xffffff);
  const adjusted = offset !== null && container.adj instanceof Map ? rectOf(container.adj.get(offset)) : null;
  if (adjusted) return { ...entry, rect: adjusted };
  const matched = matchedNodeOf(entry, env.formId, env.lookup);
  return matched?.source === 'runtime' ? { ...entry, rect: { ...matched.rect } } : entry;
}

/** @param {any} entry @param {any} formId @returns {boolean} */
function isTheaterBarEntry(entry, formId) {
  if (boundedInt(formId, 43, 46) === null) return false;
  const name = identifierOf(entry?.name);
  return name !== null && THEATER_BAR_NAME.test(name);
}

/** @param {any} container @param {any} env @returns {void} */
function collectDirectory(container, env) {
  if (Array.isArray(container.elements)) {
    for (const entry of container.elements) {
      if (isTheaterBarEntry(entry, env.formId)) continue;
      if (directoryHitProven(entry, env)) pushTargetRow(resolvedDirectoryEntry(entry, container, env), env);
    }
  }
  if (!(container.byName instanceof Map)) return;
  for (const [name, entry] of container.byName) {
    if (!isObj(entry)) continue;
    const named = { ...entry, name: identifierOf(entry.name) ?? identifierOf(name) ?? name };
    if (isTheaterBarEntry(named, env.formId)) continue;
    if (directoryHitProven(named, env)) pushTargetRow(resolvedDirectoryEntry(named, container, env), env);
  }
}

/** @param {any} container @param {any} env @returns {void} */
function collectFromContainer(container, env) {
  if (!isObj(container)) return;
  for (const prop of ['hits', 'twins', 'controls', 'rows', 'misc', 'tabs', 'cells']) {
    const list = container[prop];
    if (Array.isArray(list)) for (const entry of list) pushTargetRow(entry, env);
  }
  if (isObj(container.buttons) && !Array.isArray(container.buttons)) {
    for (const entry of Object.values(container.buttons)) pushTargetRow(entry, env);
  }
  for (const prop of ['cancel', 'close', 'closeRect', 'cancelRect']) {
    if (isObj(container[prop]) && rowRectOf(container[prop])) pushTargetRow(container[prop], env);
  }
  collectDirectory(container, env);
}

/** @param {any} root @returns {any[]} */
function containersOf(root) {
  const out = [];
  for (const item of [root, root?.screen, root?.mount, root?.layout, root?.route?.screen, root?.route?.mount]) {
    if (isObj(item) && !out.includes(item)) out.push(item);
  }
  return out;
}

/** @param {any} root @param {any} env @returns {void} */
function collectBacklogTargets(root, env) {
  /** @type {any[]} */
  let rows = [];
  try {
    const painted = typeof root?.paintRows === 'function' ? root.paintRows() : null;
    if (Array.isArray(painted)) rows = painted;
  } catch {
    addIssue(env.issues, 'backlog-rows-unavailable');
  }
  if (rows.length === 0 && Array.isArray(root?.rows)) rows = root.rows;
  for (const row of rows) {
    const rect = rectOf(row?.voiceRect);
    if (!rect || !(rect.w > 0) || !(rect.h > 0)) continue;
    const index = boundedInt(row?.index, 0, 0xffffff);
    env.out.push({
      key: uniqueKey(env.keys, `router29:v${index ?? env.out.length}`),
      formId: 29, offset: null, regIndex: null, kind: null, name: null,
      rect, clip: { ...ROP6_BACKLOG_RECTS.contents }, visible: true, touchable: true, source: 'router',
    });
  }
  const closeNode = env.lookup.byName.get('29:m_pnlTouch_CloseBtn') ?? null;
  env.out.push({
    key: uniqueKey(env.keys, 'router29:close'),
    formId: 29,
    offset: closeNode?.offset ?? null, regIndex: closeNode?.regIndex ?? null, kind: closeNode?.kind ?? null,
    name: 'm_pnlTouch_CloseBtn', rect: { ...ROP6_BACKLOG_RECTS.closeTouch },
    clip: null, visible: true, touchable: true, source: 'router',
  });
}

/** @param {any} root @param {any} env @returns {void} */
function collectMonoTarget(root, env) {
  for (const holder of [root, root?.mono, root?.mount]) {
    if (!(holder?.byName instanceof Map)) continue;
    for (const name of ['_pnlTTalk', '_sgSkipBut']) {
      const entry = holder.byName.get(name);
      const rect = (holder.adj instanceof Map ? rectOf(holder.adj.get(entry?.offset)) : null) ?? rectOf(entry?.rect) ?? rectOf(entry);
      if (!rect || !(rect.w > 0) || !(rect.h > 0)) continue;
      env.out.push({
        key: uniqueKey(env.keys, `router16:${name}`), formId: 16, offset: boundedInt(entry?.offset, 0, 0xffffff),
        regIndex: null, kind: boundedInt(entry?.kind, 0, 0xff), name, rect, clip: null, visible: true, touchable: true, source: 'router',
      });
    }
  }
}

/** @param {any} root @param {any} env @returns {void} */
function collectRouterTargets(root, env) {
  if (!isObj(root)) return;
  const childEnv = { ...env, shownNames: shownNamesOf(root) };
  for (const container of containersOf(root)) collectFromContainer(container, childEnv);
  if (env.formId === 29) collectBacklogTargets(root, env);
  if (env.formId === 16) collectMonoTarget(root, env);
}

/** @param {any} ctx @param {any} parts @param {Map<number, any>} runtimeByForm @returns {Map<number, any[]>} */
function routerRootsOf(ctx, parts, runtimeByForm) {
  /** @type {Map<number, any[]>} */
  const out = new Map();
  /** @param {any} formId @param {any} root */
  const add = (formId, root) => {
    const id = boundedInt(formId, 1, 56);
    if (id === null || !isObj(root)) return;
    const list = out.get(id) ?? [];
    if (!list.includes(root)) list.push(root);
    out.set(id, list);
  };
  for (const [formId, runtime] of runtimeByForm) add(formId, runtime.root);
  add(25, parts.hub.current?.hub);
  add(31, parts.hub.screenRate?.route?.mount);
  add(parts.hubFormId, parts.hubScreenObj);
  add(28, ctx.rop6EpState);
  add(3, parts.overlays.popup);
  add(29, parts.overlays.backlog?.screen);
  add(16, parts.overlays.mono);
  add(17, parts.ingame.menu?.screen);
  add(17, parts.ingame.menu);
  add(parts.menuModeFormId, parts.ingame.menuMode?.screen);
  add(37, ctx.toolsHost?.couponScreen);
  const mounted = parts.hubScreenObj?.mounted;
  if (parts.theaterFormId !== null && mounted instanceof Map) add(parts.theaterFormId, mounted.get(parts.theaterFormId));
  return out;
}

/** @param {AuditNode[]} targets @returns {AuditNode[]} */
function dedupeTargets(targets) {
  const out = [];
  const seen = new Set();
  for (const target of targets) {
    const identity = target.offset !== null
      ? `${target.formId}:${target.offset}`
      : `${target.formId}:${target.name ?? ''}:${target.rect.x},${target.rect.y},${target.rect.w},${target.rect.h}`;
    if (seen.has(identity)) continue;
    seen.add(identity);
    out.push(target);
  }
  return out;
}

const EPISODE_NODE_NAME = Object.freeze({
  close: 'm_pnlTouch_CloseBtn',
  new: 'm_pnlTouch_NewStartBtn',
  continue: 'm_pnlTouch_ContinueBtn',
  down0: 'm_pnlTouch_MainMissionBtn_Down',
  down1: 'm_pnlTouch_ShortStoryBtn_Down',
  down2: 'm_pnlTouch_SecretMissionBtn_Down',
});

/** @param {string} name @returns {boolean} */
function episodeHitNameValid(name) {
  if (/^(close|new|continue|list-close)$/.test(name)) return true;
  if (/^down[0-2]$/.test(name)) return true;
  if (/^arrow-(left|right)$/.test(name)) return true;
  if (/^tab[0-2]$/.test(name)) return true;
  return /^(start|unlock)-\d{1,3}-(?:g\d{1,3}|e\d{1,3})$/.test(name);
}

/** @param {string} segment @returns {{ name: string, rect: AuditRect } | null} */
function parseEpisodeHitSegment(segment) {
  const match = /^([a-z][a-z0-9-]*):(-?\d{1,4}),(-?\d{1,4}),(\d{1,4}),(\d{1,4})$/.exec(segment);
  if (!match || !episodeHitNameValid(match[1])) return null;
  const rect = { x: Number(match[2]), y: Number(match[3]), w: Number(match[4]), h: Number(match[5]) };
  if (rect.w < 1 || rect.h < 1 || rect.w > 1280 || rect.h > 768) return null;
  if (rect.x < -1280 || rect.x > 1280 || rect.y < -768 || rect.y > 768) return null;
  if (rect.x + rect.w <= 0 || rect.y + rect.h <= 0 || rect.x >= 1280 || rect.y >= 768) return null;
  return { name: match[1], rect };
}

/**
 * Episode router targets from the published hit dataset with strict allowlisted segment shapes only.
 * @param {any} ctx @param {any} lookup @param {Set<string>} targetKeys @param {string[]} issues @returns {AuditNode[]}
 */
function episodeTargetsOf(ctx, lookup, targetKeys, issues) {
  const raw = ctx.canvas?.dataset?.rop6EpisodeHits;
  if (raw === undefined || raw === null || raw === '') return [];
  if (typeof raw !== 'string' || raw.length > 4096) {
    addIssue(issues, 'episode-hits-rejected');
    return [];
  }
  const segments = raw.split(';');
  if (segments.length > 64) {
    addIssue(issues, 'episode-hits-rejected');
    return [];
  }
  /** @type {AuditNode[]} */
  const out = [];
  for (const segment of segments) {
    const parsed = parseEpisodeHitSegment(segment);
    if (!parsed) {
      addIssue(issues, 'episode-hits-rejected');
      continue;
    }
    const nodeName = EPISODE_NODE_NAME[/** @type {keyof typeof EPISODE_NODE_NAME} */ (parsed.name)] ?? null;
    const node = nodeName !== null ? lookup.byName.get(`28:${nodeName}`) ?? null : null;
    out.push({
      key: uniqueKey(targetKeys, `router28:${parsed.name}`),
      formId: 28,
      offset: node?.offset ?? null, regIndex: node?.regIndex ?? null, kind: node?.kind ?? null,
      name: parsed.name, rect: parsed.rect, clip: null,
      visible: true, touchable: true, source: 'router',
    });
  }
  return out;
}

/** @param {any} job holds stack parts, env, runtime map and output sinks @returns {void} */
function emitStackNodes(job) {
  for (const entry of job.parts.stack) {
    const formId = entry.formId;
    const bytes = bytesOf(job.env, formId);
    const runtime = job.runtimeByForm.get(formId) ?? null;
    let emitted = false;
    if (runtime) {
      const shownNames = shownNamesOf(runtime.root);
      emitted = emitFormNodes({
        form: runtime.form, bytes, infoBytes: job.infoBytes, formId, source: 'runtime',
        shownNames, shownOffsets: shownOffsetsOf(runtime.root, shownNames),
        out: job.nodes, issues: job.issues, seenKeys: job.seenKeys,
      }) || emitted;
    }
    if (!emitted) {
      const layout = layoutFormOf(job.env, formId, job.issues);
      if (layout && layout !== runtime?.form) {
        emitted = emitFormNodes({
          form: layout, bytes, infoBytes: job.infoBytes, formId, source: 'layout',
          shownNames: new Set(), out: job.nodes, issues: job.issues, seenKeys: job.seenKeys,
        }) || emitted;
      }
    }
    if (!emitted) addIssue(job.issues, `form-${formId}-unavailable`);
    if (job.nodes.length >= MAX_NODES) {
      addIssue(job.issues, 'truncated');
      break;
    }
  }
}

/** @param {any} parts @returns {{ state: any, formId: number } | null} */
function theaterBarStateOf(parts) {
  const state = parts.hubScreenObj?.state;
  if (!isObj(state) || state.popup) return null;
  const formId = boundedInt(state.screen, 43, 46) ?? boundedInt(parts.theaterFormId, 43, 46);
  return formId !== null ? { state, formId } : null;
}

/**
 * Docked theater bar targets from mounted element rects for the active nonpopup list form.
 * @param {any} job holds context, parts, runtime map, lookup and sinks
 * @param {number} formId @param {AuditNode[]} out @param {Set<string>} targetKeys @returns {void}
 */
function collectTheaterBarTargets(job, formId, out, targetKeys) {
  const barState = theaterBarStateOf(job.parts);
  if (!barState || barState.formId !== formId) return;
  const mounted = job.parts.hubScreenObj?.mounted;
  const elements = mounted instanceof Map ? mounted.get(formId)?.elements : null;
  if (!Array.isArray(elements)) return;
  const env = { formId, lookup: job.lookup, keys: targetKeys, out, issues: job.issues };
  for (const entry of elements) {
    const name = identifierOf(entry?.name);
    if (name === null || !THEATER_BAR_NAME.test(name)) continue;
    if (listBarHidden(barState.state, name)) continue;
    pushTargetRow(entry, env);
  }
}

/** @param {any} job holds parts, lookup and sinks @param {number} formId @param {AuditNode[]} out @param {Set<string>} keys @returns {void} */
function collectTheaterTargets(job, formId, out, keys) {
  const rows = rop6AuditTheaterTargets(formId, job.parts.hubScreenObj, job.ctx.canvas?.dataset);
  if (!Array.isArray(rows)) return;
  const env = { formId, lookup: job.lookup, keys, out, issues: job.issues };
  for (const row of rows) {
    const name = identifierOf(row?.name);
    const rect = rectOf(row?.rect);
    if (name === null || !rect || !(rect.w > 0) || !(rect.h > 0)) continue;
    for (let index = out.length - 1; index >= 0; index -= 1) {
      if (out[index].formId === formId && out[index].name === name) out.splice(index, 1);
    }
    pushTargetRow({ ...row, name, rect }, env);
  }
}

/** @param {any} screen @returns {boolean} */
function hasVisibleFn(screen) {
  return typeof screen?.visible === 'function';
}

/** @param {any} screen @returns {boolean} */
function hasControlsHitAt(screen) {
  return Array.isArray(screen?.controls) && typeof screen?.hitAt === 'function';
}

/**
 * Mounted screen candidate at the root or its nested screen container.
 * @param {any} root @param {(screen: any) => boolean} usable @returns {any}
 */
function mountedScreenOf(root, usable) {
  for (const candidate of [root, root?.screen]) {
    if (isObj(candidate) && usable(candidate)) return candidate;
  }
  return null;
}

/** @param {any} job @param {any} root @param {AuditNode[]} out @param {Set<string>} keys @returns {boolean} */
function collectPeerMenuTargets(job, root, out, keys) {
  const env = { formId: job.formId, lookup: job.lookup, keys, out, issues: job.issues };
  for (const candidate of [root, root?.screen]) {
    if (!isObj(candidate)) continue;
    const rows = rop6AuditMenuTargets(job.formId, candidate);
    if (!Array.isArray(rows)) continue;
    for (const entry of rows) pushTargetRow(entry, env);
    return true;
  }
  return false;
}

/** @param {any} job @param {any} root @param {AuditNode[]} out @param {Set<string>} keys @returns {boolean} */
function collectOptionsTargets(job, root, out, keys) {
  const screen = mountedScreenOf(root, hasVisibleFn);
  if (!screen) return false;
  if (screen.popup) return true;
  const rows = screen.visible();
  if (!Array.isArray(rows)) return true;
  const env = { formId: 22, lookup: job.lookup, keys, out, issues: job.issues };
  for (const entry of rows) {
    if (!isObj(entry)) continue;
    pushTargetRow({ ...entry, offset: boundedInt(entry.blob, 0, 0xffffff) ?? entry.offset }, env);
  }
  return true;
}

/** @param {any} job @param {any} root @param {AuditNode[]} out @param {Set<string>} keys @returns {boolean} */
function collectCharacterTargets(job, root, out, keys) {
  const screen = mountedScreenOf(root, hasControlsHitAt);
  if (!screen) return false;
  const env = { formId: 20, lookup: job.lookup, keys, out, issues: job.issues };
  for (const control of screen.controls) {
    if (!isObj(control)) continue;
    const offset = boundedInt(control.offset ?? control.control?.offset, 0, 0xffffff);
    if (offset === null) continue;
    const matched = job.lookup.byOffset.get(`20:${offset}`) ?? null;
    if (!matched || matched.source !== 'runtime') continue;
    const clip = rectOf(matched.clip);
    const clipped = clip ? intersectRect(matched.rect, clip) : matched.rect;
    if (!(clipped.w > 0) || !(clipped.h > 0)) continue;
    const cx = Math.floor(clipped.x + clipped.w / 2);
    const cy = Math.floor(clipped.y + clipped.h / 2);
    /** @type {number | null} */
    let hitOffset = null;
    try {
      hitOffset = boundedInt(screen.hitAt(cx, cy)?.offset, 0, 0xffffff);
    } catch {
      continue;
    }
    if (hitOffset !== offset) continue;
    pushTargetRow({ ...control, name: matched.name, rect: matched.rect, clip: matched.clip }, env);
  }
  return true;
}

/**
 * Mounted menu targets for summary, character, collection and options with handled roots skipping generic fallback.
 * @param {any} job @param {number} formId @param {any} root @param {AuditNode[]} out @param {Set<string>} keys @returns {boolean}
 */
function collectMountedMenuTargets(job, formId, root, out, keys) {
  if (formId === 19 || formId === 21) {
    return collectPeerMenuTargets({ ...job, formId }, root, out, keys);
  }
  if (formId === 22) return collectOptionsTargets(job, root, out, keys);
  if (formId === 20) return collectCharacterTargets(job, root, out, keys);
  return false;
}

/**
 * Full surface dismiss target for active cash help.
 * The target stays present through loading and closing statuses because those
 * statuses keep the controller on the hub screen wrapper.
 * @param {any} job holds parts and sinks @param {any} entry @param {AuditNode[]} out @param {Set<string>} keys @returns {void}
 */
function collectCashHelpTarget(job, entry, out, keys) {
  if (entry.formId !== 36 || entry.source !== 'cashshop-help' || job.parts.cashHelpActive !== true) return;
  out.push({
    key: uniqueKey(keys, 'router36:cashshop-help-dismiss'), formId: 36,
    offset: null, regIndex: null, kind: null, name: 'cashshop-help-dismiss',
    rect: { ...SURFACE_RECT }, clip: null, visible: true, touchable: true, source: 'router',
  });
}

/**
 * Full surface dismiss target for the active entry guide.
 * It is collected ahead of the underlying controls on its stack entry.
 * @param {any} job holds parts and sinks @param {any} entry @param {AuditNode[]} out @param {Set<string>} keys @returns {void}
 */
function collectEntryGuideTarget(job, entry, out, keys) {
  if (entry.formId !== 36 || entry.source !== 'entry-guide' || job.parts.entryGuideActive !== true) return;
  out.push({
    key: uniqueKey(keys, 'router36:entry-guide-dismiss'), formId: 36,
    offset: null, regIndex: null, kind: null, name: 'entry-guide-dismiss',
    rect: { ...SURFACE_RECT }, clip: null, visible: true, touchable: true, source: 'router',
  });
}

/** @param {any} job holds context, parts, runtime map, lookup and sinks @returns {AuditNode[]} */
function collectStackTargets(job) {
  /** @type {AuditNode[]} */
  const targets = [];
  const targetKeys = new Set(job.seenKeys);
  const rootsByForm = routerRootsOf(job.ctx, job.parts, job.runtimeByForm);
  for (const entry of job.parts.stack) {
    if (entry.formId === 33 && typeof job.ctx.titleHosts?.formHost?.handleInput === 'function') {
      targets.push({
        key: uniqueKey(targetKeys, 'router33:allover'), formId: 33,
        offset: job.lookup.byName.get('33:m_pnlTouch_AllOver')?.offset ?? null,
        regIndex: null, kind: null, name: 'm_pnlTouch_AllOver',
        rect: { ...SURFACE_RECT }, clip: null, visible: true, touchable: true, source: 'router',
      });
    }
    collectEntryGuideTarget(job, entry, targets, targetKeys);
    collectCashHelpTarget(job, entry, targets, targetKeys);
    if (boundedInt(entry.formId, 43, 46) !== null) collectTheaterBarTargets(job, entry.formId, targets, targetKeys);
    /** @type {Set<any>} */
    const handledRoots = new Set();
    const menuRoots = rootsByForm.get(entry.formId) ?? [];
    if (boundedInt(entry.formId, 19, 22) !== null) {
      for (const root of menuRoots) {
        if (collectMountedMenuTargets(job, entry.formId, root, targets, targetKeys)) handledRoots.add(root);
      }
    }
    for (const root of menuRoots) {
      if (handledRoots.has(root)) continue;
      collectRouterTargets(root, { formId: entry.formId, lookup: job.lookup, keys: targetKeys, out: targets, issues: job.issues });
    }
    if (entry.formId >= 47 && entry.formId === job.parts.theaterFormId) {
      collectTheaterTargets(job, entry.formId, targets, targetKeys);
    }
    if (entry.formId === 28 && job.parts.mode === 'episode') {
      targets.push(...episodeTargetsOf(job.ctx, job.lookup, targetKeys, job.issues));
    }
    if (targets.length >= MAX_NODES) {
      addIssue(job.issues, 'truncated');
      break;
    }
  }
  return dedupeTargets(targets);
}

/**
 * Snapshot of the live Pack 6 UI in design coordinates as detached plain data.
 * @param {any} c live host session context after stack install @returns {any} detached audit snapshot
 */
export function snapshotRoP6Ui(c) {
  if (!isObj(c)) {
    return {
      format: 'rop6-ui-audit-v1',
      surface: { width: SURFACE.width, height: SURFACE.height },
      mode: null, screen: null, patchMode: null,
      stack: [], nodes: [], targets: [], issues: ['host-context-absent'],
    };
  }
  const parts = buildStack(c);
  const issues = [...parts.issues];
  const assetsHost = c.assetsHost ?? {};
  const env = {
    cached: cachedFormsOf(assetsHost.rop6FormBlobs),
    menuForms: isObj(assetsHost.menuForms) ? assetsHost.menuForms : null,
    formBytes: c.formBytes ?? null,
  };
  const runtimeByForm = runtimeFormsOf(c, parts);
  /** @type {AuditNode[]} */
  const nodes = [];
  const seenKeys = new Set();
  emitStackNodes({
    parts, env, runtimeByForm,
    infoBytes: assetsHost.infoBytes instanceof Uint8Array ? assetsHost.infoBytes : null,
    nodes, issues, seenKeys,
  });
  if (parts.stack.length === 0 && nodes.length === 0 && !parts.theaterPlay) addIssue(issues, 'active-ui-unavailable');
  const targets = collectStackTargets({
    ctx: c, parts, runtimeByForm, lookup: lookupOf(nodes), issues, seenKeys,
  });
  applyRoP6PauseVisibility(parts.ingame, nodes, targets);
  return {
    format: 'rop6-ui-audit-v1',
    surface: { width: SURFACE.width, height: SURFACE.height },
    mode: parts.mode, screen: parts.screen, patchMode: parts.patchMode,
    stack: parts.stack.map((entry) => ({ formId: entry.formId, source: entry.source })),
    nodes, targets, issues,
  };
}

/** @param {any} item @param {boolean} isTarget @returns {number} */
function pickRankOf(item, isTarget) {
  if (isTarget || item.source === 'router') return 3;
  return { runtime: 2, layout: 1 }[item.source] ?? 0;
}

/** @param {any} stackList @returns {number} */
function modalLayerOf(stackList) {
  let modalLayer = -1;
  stackList.forEach((entry, index) => {
    const formId = boundedInt(entry?.formId, 1, 56);
    if (formId === null) return;
    const source = typeof entry?.source === 'string' ? entry.source : '';
    if (MODAL_SOURCES.has(source) || MODAL_FORMS.has(formId) || formId >= 43) {
      modalLayer = Math.max(modalLayer, index);
    }
  });
  return modalLayer;
}

/**
 * Diagnostic pick in design coordinates where topmost layer and router targets win with modal blocking below.
 * @param {any} snapshot snapshot from `snapshotRoP6Ui` or a matching mock @param {number} x design x @param {number} y design y
 * @returns {any | null} detached picked node or null
 */
export function pickRoP6Ui(snapshot, x, y) {
  if (!isObj(snapshot) || !isFiniteNum(x) || !isFiniteNum(y)) return null;
  const width = boundedInt(snapshot.surface?.width, 1, 100000) ?? SURFACE.width;
  const height = boundedInt(snapshot.surface?.height, 1, 100000) ?? SURFACE.height;
  if (x < 0 || y < 0 || x >= width || y >= height) return null;
  const stackList = Array.isArray(snapshot.stack) ? snapshot.stack : [];
  /** @type {Map<number, number>} */
  const layerOf = new Map();
  stackList.forEach((entry, index) => {
    const formId = boundedInt(entry?.formId, 1, 56);
    if (formId !== null) layerOf.set(formId, index);
  });
  const modalLayer = modalLayerOf(stackList);
  const inside = (/** @type {AuditRect} */ rect) => x >= rect.x && x < rect.x + rect.w && y >= rect.y && y < rect.y + rect.h;
  /** @type {any} */
  let best = null;
  /** @type {[number, number, number] | null} */
  let bestScore = null;
  /**
   * @param {any} item @param {number} index @param {boolean} isTarget @returns {void}
   */
  const consider = (item, index, isTarget) => {
    if (!isObj(item) || item.visible === false || item.touchable === false) return;
    const rect = rectOf(item.rect);
    if (!rect || !(rect.w > 0) || !(rect.h > 0) || !inside(rect)) return;
    const clip = rectOf(item.clip);
    if (clip && !inside(clip)) return;
    const formId = boundedInt(item.formId, 1, 56);
    const layer = rop6PausePickLayer(stackList, modalLayer, item, isTarget, formId !== null ? layerOf.get(formId) ?? -1 : -1);
    if (modalLayer >= 0 && layer < modalLayer) return;
    const rank = pickRankOf(item, isTarget);
    /** @type {[number, number, number]} */
    const score = [layer, rank, index];
    if (bestScore === null || score[0] > bestScore[0]
      || (score[0] === bestScore[0] && score[1] > bestScore[1])
      || (score[0] === bestScore[0] && score[1] === bestScore[1] && score[2] > bestScore[2])) {
      best = item;
      bestScore = score;
    }
  };
  const nodeList = Array.isArray(snapshot.nodes) ? snapshot.nodes : [];
  const targetList = Array.isArray(snapshot.targets) ? snapshot.targets : [];
  nodeList.forEach((node, index) => consider(node, index, false));
  targetList.forEach((target, index) => consider(target, nodeList.length + index, true));
  if (!best) return null;
  const out = { ...best };
  if (isObj(best.rect)) out.rect = { ...best.rect };
  if (isObj(best.clip)) out.clip = { ...best.clip };
  return out;
}
