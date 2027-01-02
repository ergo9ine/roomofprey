// @ts-check
/**
 * Accessible browser panels for the playable host (plain readable
 * controls; no pixel imitation of native skins).
 *
 * Every describe* function is pure over (snapshot, catalogs, mapRecord)
 * and surfaces exact original content only: acquired items in actual
 * slot order, unlocked characters/keywords, original choice labels, and
 * catalog popup text. Every mount* function builds real buttons/lists
 * with the injected document (no global at import time) and routes all
 * state-changing actions through caller callbacks (which the app
 * serializes with paint/input).
 *
 * Browser-safe pure models; DOM work stays inside mount* (safe to import
 * in Node tests with a stub document).
 */
import {
  INVENTORY_CAPACITY,
  characterFileEntries,
  choiceOptions,
  listInventory,
  unlockedCharacters,
  unlockedKeywords,
} from '../../application/player-actions.js';
import {
  getEndingOutline,
  getEndingTitle,
  getKeywordDsc,
  getKeywordSubject,
  getItemDsc,
  getItemName,
  getProfileName,
  getCharacterProfile,
  getCharacterDsc,
  getUiText,
} from '../../../../resources/catalogs.js';
import { getCreditsCloser, getCreditsLines } from '../../../../resources/linked-text.js';
import { getActivePatchPolicy } from '../../../../platform/contracts/patch-policy.js';
import {
  ENDING_IDS,
  canStartNewCycle,
  unlockedEndingIds,
} from '../../../../storage/profile.js';

export { INVENTORY_CAPACITY };

/** Minimal element builder against an injected document. */
export function h(/** @type {any} */ doc, /** @type {any} */ tag, /** @type {any} */ attrs = {}, /** @type {any} */ children = []) {
  const el = doc.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value === null || value === undefined) continue;
    if (key === 'text') el.textContent = value;
    else if (key === 'hidden') el.hidden = Boolean(value);
    else if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2), value);
    } else if (key === 'disabled') el.disabled = Boolean(value);
    else el.setAttribute(key, String(value));
  }
  for (const child of children) {
    if (child === null || child === undefined) continue;
    el.append(typeof child === 'string' ? doc.createTextNode(child) : child);
  }
  return el;
}

/**
 * Empty a container using actual child removal. `replaceChildren()` is
 * preferred; the fallback removes `firstChild` via `removeChild`
 * (never `remove(child)`: real DOM `Element.remove()` takes no argument
 * and removes the element itself, which loops forever here).
 */
export function clear(/** @type {any} */ el) {
  if (!el) throw new TypeError('panels: element required');
  if (typeof el.replaceChildren === 'function') {
    el.replaceChildren();
    return;
  }
  while (el.firstChild) el.removeChild(el.firstChild);
}

/** Inventory model: acquired items in actual slot order + use selection.
 * Extended with the selected recipient profile so the combined
 * item+recipient status stays visible (transfer confirm sets both
 * useData[0..1] and useData[2]; direct character selection also flows
 * through the same profile id). New fields are additive only.
 */
export function describeInventory(/** @type {any} */ snapshot, /** @type {any} */ catalogs) {
  const entries = listInventory(snapshot, catalogs);
  const useData = snapshot?.useData ? [...snapshot.useData] : [-1, -1, -1];
  const selectedProfile = useData[2];
  let selectedProfileName = null;
  if (Number.isInteger(selectedProfile) && selectedProfile >= 0) {
    try {
      selectedProfileName = getProfileName(catalogs, selectedProfile);
    } catch {
      selectedProfileName = null;
    }
  }
  const selectedEntry = entries.find((/** @type {any} */ entry) => entry.slot === useData[1]) ?? null;
  return {
    entries,
    selectedType: useData[0],
    selectedSlot: useData[1],
    selectedProfile,
    selectedProfileName,
    selectedItemName: selectedEntry ? selectedEntry.name : null,
    capacity: INVENTORY_CAPACITY,
    occupied: entries.length,
  };
}

export function mountInventory(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ model, /** @type {any} */ actions = {}) {
  clear(el);
  const patchPolicy = actions.patchPolicy ?? getActivePatchPolicy();
  // Approved ROP1-B381 (S08-02): the APK serves RTGM 6 '아이템가방' verbatim (drawDscBox 0x4add8); the port serves '아이템 가방' via getUiText and here in the fallback.
  el.append(h(doc, 'h2', { text: `${inventoryBagTitle(actions.catalogs, patchPolicy)} (${model.occupied}/${model.capacity})` }));
  if (model.selectedSlot !== null && model.selectedSlot !== undefined && model.selectedSlot >= 0) {
    const recipient = model.selectedProfileName ?? '인물 미선택';
    const itemLabel = model.selectedItemName ?? '아이템';
    el.append(h(doc, 'p', {
      text: `선택: ${itemLabel} + ${recipient} — 조사 지점을 터치하세요.`,
      'data-status': 'use-selection',
    }));
  }
  if (model.entries.length === 0) {
    el.append(h(doc, 'p', { text: '획득한 아이템이 없습니다.' }));
    return;
  }
  const list = h(doc, 'ul', {});
  for (const entry of model.entries) {
    const selected = entry.slot === model.selectedSlot ? ' [선택됨]' : '';
    const item = h(doc, 'li', { 'data-slot': String(entry.slot) }, [
      h(doc, 'strong', { text: `${entry.name}${selected}` }),
      doc.createTextNode(` — ${entry.dsc} `),
    ]);
    // Read-only evidence mode (native menu owns all actions): rows carry
    // slot identity for readers but no gameplay buttons. Ordinary mounts
    // keep the action buttons below.
    if (actions.readOnly === true) {
      list.append(item);
      continue;
    }
    const buttons = h(doc, 'span', {}, [
      h(doc, 'button', { type: 'button', 'data-action': 'inspect', 'data-slot': String(entry.slot), onclick: () => actions.onInspect?.(entry.slot), text: '보기' }),
      doc.createTextNode(' '),
      h(doc, 'button', { type: 'button', 'data-action': 'pick-use', 'data-slot': String(entry.slot), onclick: () => actions.onPickUse?.(entry.slot), text: '사용선택' }),
      doc.createTextNode(' '),
      h(doc, 'button', { type: 'button', 'data-action': 'transfer', 'data-slot': String(entry.slot), onclick: () => actions.onTransfer?.(entry.slot), text: getUiTextSafe(actions.catalogs, 10, '전달', patchPolicy) }),
      doc.createTextNode(' '),
      h(doc, 'button', { type: 'button', 'data-action': 'combine', 'data-slot': String(entry.slot), onclick: () => actions.onCombine?.(entry.slot), text: '조합' }),
      doc.createTextNode(' '),
      h(doc, 'button', { type: 'button', 'data-action': 'disassemble', 'data-slot': String(entry.slot), onclick: () => actions.onDisassemble?.(entry.slot), text: '분해' }),
    ]);
    item.append(buttons);
    list.append(item);
  }
  el.append(list);
}

/**
 * Item-transfer draft model (native 아이템 전달, keyword 7):
 * inventory item selected, then 전달, then character list, then the
 * chosen recipient uses it. Pure: draft is { slot } or null (host-owned,
 * never VM state). Returns null without a draft. Recipients are strictly
 * state-1 rows (getCountEnableChar(0)); state-2 reference rows and locked
 * rows never appear. No removal, quest, or useData mutation happens here —
 * confirm applies the transferItemTo tuple through the caller.
 */
export function describeTransfer(/** @type {any} */ snapshot, /** @type {any} */ catalogs, /** @type {any} */ draft) {
  if (!draft) return null;
  const slot = draft.slot;
  const slots = Array.isArray(snapshot?.inventory) ? snapshot.inventory : [];
  if (!Number.isInteger(slot) || slot < 0 || slot >= slots.length) return null;
  const type = slots[slot];
  if (type === null || type === undefined) return null;
  return {
    slot,
    type,
    name: getItemName(catalogs, type),
    dsc: getItemDsc(catalogs, type),
    recipients: unlockedCharacters(snapshot, catalogs),
  };
}

export function mountTransfer(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ model, /** @type {any} */ actions = {}) {
  clear(el);
  if (!model) return;
  const patchPolicy = actions.patchPolicy ?? getActivePatchPolicy();
  el.append(h(doc, 'h2', { text: `${getUiTextSafe(actions.catalogs, 10, '전달', patchPolicy)}: ${model.name}` }));
  el.append(h(doc, 'p', { text: '사용하게 할 인물을 고르세요. 확인 전까지 아이템·인물 선택이 바뀌지 않습니다.' }));
  if (model.recipients.length === 0) {
    el.append(h(doc, 'p', { text: '등록된 인물이 없습니다.' }));
  } else {
    const list = h(doc, 'ul', {});
    for (const entry of model.recipients) {
      const item = h(doc, 'li', { 'data-row': String(entry.row) }, [
        h(doc, 'strong', { text: entry.name }),
        doc.createTextNode(` — ${entry.job} / ${entry.skill} `),
      ]);
      // Read-only evidence mode: the native chooser owns confirmation.
      if (actions.readOnly !== true) {
        item.append(h(doc, 'button', {
          type: 'button',
          'data-action': 'transfer-confirm',
          'data-row': String(entry.row),
          onclick: () => actions.onConfirm?.(entry.row),
          text: '이 인물에게 전달',
        }));
      }
      list.append(item);
    }
    el.append(list);
  }
  if (actions.readOnly !== true) {
    el.append(h(doc, 'button', {
      type: 'button',
      'data-action': 'transfer-cancel',
      onclick: () => actions.onCancel?.(),
      text: '취소',
    }));
  }
}

function getUiTextSafe(/** @type {any} */ catalogs, /** @type {any} */ id, /** @type {any} */ fallback, /** @type {any} */ policy = null) {
  try {
    return catalogs ? getUiText(catalogs, id, { policy }) : fallback;
  } catch {
    return fallback;
  }
}

/**
 * RTGM 6 bag title (Approved ROP1-B381, S08-02). Catalog text is
 * policy-scoped; the native unspaced fallback is served in strict-original
 * and the spaced correction only emits PatchPolicy telemetry when it is
 * actually used in place of an absent catalog.
 */
function inventoryBagTitle(/** @type {any} */ catalogs, /** @type {any} */ policy) {
  let text = null;
  try {
    text = catalogs ? getUiText(catalogs, 6, { policy }) : null;
  } catch {
    text = null;
  }
  if (typeof text === 'string') return text;
  if (!policy.isEnabled('ROP1-B381')) return '아이템가방';
  policy.patchFired({
    id: 'ROP1-B381',
    site: 'panels.mountInventory.bagTitleFallback',
    detail: { id: 6, fallback: true },
  });
  return '아이템 가방';
}

/**
 * Character file model: general reference rows (native states 1 and 2).
 * useData[2] holds the selected RDI4 profile id (not the RDI5 row);
 * visual selection is profile-consistent. `entries` stays the reference
 * row list (duplicate-profile rows preserved, unregistered state-0 rows
 * hidden, each entry carrying its state). State-2 rows are view-only:
 * selection and 전달 candidacy always require state 1 (see
 * describeTransfer). `selectedProfile` is authoritative; `selectedRows`
 * lists the acquired rows sharing it; `selectedRow` is the first such row
 * (or -1 when none) for callers that still read a single row.
 */
export function describeCharacters(/** @type {any} */ snapshot, /** @type {any} */ catalogs) {
  const useData = snapshot?.useData ? [...snapshot.useData] : [-1, -1, -1];
  const selectedProfile = useData[2];
  const entries = characterFileEntries(snapshot, catalogs);
  const selectedRows = entries
    .filter((/** @type {any} */ entry) => entry.profile === selectedProfile)
    .map((/** @type {any} */ entry) => entry.row);
  return {
    entries,
    selectedProfile,
    selectedRows,
    selectedRow: selectedRows.length > 0 ? selectedRows[0] : -1,
  };
}

export function mountCharacters(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ model, /** @type {any} */ actions = {}) {
  clear(el);
  el.append(h(doc, 'h2', { text: '인물 파일' }));
  if (model.entries.length === 0) {
    el.append(h(doc, 'p', { text: '등록된 인물이 없습니다.' }));
    return;
  }
  const list = h(doc, 'ul', {});
  const hasProfile = model.selectedProfile !== undefined;
  for (const entry of model.entries) {
    const selected = hasProfile
      ? (entry.profile === model.selectedProfile ? ' [선택됨]' : '')
      : (model.selectedRow === entry.row ? ' [선택됨]' : '');
    const item = h(doc, 'li', { 'data-row': String(entry.row) }, [
      h(doc, 'strong', { text: `${entry.name}${selected}` }),
      doc.createTextNode(` — ${entry.job} / ${entry.skill}: ${entry.dsc} `),
    ]);
    // Read-only evidence mode: reference rows only, no use selection.
    if (actions.readOnly !== true && typeof actions.onSelectUse === 'function') {
      item.append(h(doc, 'button', {
        type: 'button',
        'data-action': 'char-use',
        'data-row': String(entry.row),
        onclick: () => actions.onSelectUse?.(entry.row),
        text: '사용선택',
      }));
    }
    list.append(item);
  }
  el.append(list);
}

/** Keyword file model: only acquired keywords (value 2), grouped by category. */
export function describeKeywords(/** @type {any} */ snapshot, /** @type {any} */ catalogs) {
  return { entries: unlockedKeywords(snapshot, catalogs) };
}

export function mountKeywords(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ model) {
  clear(el);
  el.append(h(doc, 'h2', { text: '키워드 파일' }));
  if (model.entries.length === 0) {
    el.append(h(doc, 'p', { text: '아직 아무런 키워드도 얻지 못했다.' }));
    return;
  }
  const list = h(doc, 'ul', {});
  for (const entry of model.entries) {
    list.append(h(doc, 'li', {}, [
      h(doc, 'strong', { text: `${entry.categoryLabel}: ${entry.subject}` }),
      doc.createTextNode(` — ${entry.dsc}`),
    ]));
  }
  el.append(list);
}

/** Blocking choice model with original body + option labels. */
export function describeChoice(/** @type {any} */ snapshot) {
  if (snapshot?.wait !== 'select' || snapshot.select === null) return null;
  return {
    body: snapshot.dialogue?.rawText ?? '',
    options: choiceOptions(snapshot),
  };
}

export function mountChoice(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ model, /** @type {any} */ actions = {}) {
  clear(el);
  if (!model) return;
  el.append(h(doc, 'h2', { text: '선택' }));
  el.append(h(doc, 'p', { text: model.body }));
  const list = h(doc, 'ol', {});
  model.options.forEach((/** @type {any} */ option) => {
    list.append(h(doc, 'li', {}, [
      h(doc, 'button', {
        type: 'button',
        onclick: () => actions.onChoose?.(option.index),
        text: option.labelText,
      }),
    ]));
  });
  el.append(list);
}

/** Acquisition popup model with exact catalog text + heading. */
export function describePopup(/** @type {any} */ snapshot, /** @type {any} */ catalogs) {
  if (snapshot?.wait !== 'popup' || snapshot.popup === null) return null;
  const popup = snapshot.popup;
  if (popup.type === 0) {
    return {
      type: 0,
      heading: getUiText(catalogs, 26),
      subject: getItemName(catalogs, popup.itemId),
      text: getItemDsc(catalogs, popup.itemId),
    };
  }
  if (popup.type === 1) {
    const profile = getCharacterProfile(catalogs, popup.characterRow);
    return {
      type: 1,
      heading: getUiText(catalogs, 27),
      subject: getProfileName(catalogs, profile),
      text: getCharacterDsc(catalogs, popup.characterRow),
    };
  }
  if (popup.type === 2) {
    return {
      type: 2,
      heading: getUiText(catalogs, 28),
      subject: getKeywordSubject(catalogs, popup.keywordId),
      text: getKeywordDsc(catalogs, popup.keywordId),
    };
  }
  return { type: popup.type, heading: '', subject: '', text: '' };
}

export function mountPopup(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ model, /** @type {any} */ actions = {}) {
  clear(el);
  if (!model) return;
  el.append(h(doc, 'h2', { text: model.heading }));
  el.append(h(doc, 'p', {}, [h(doc, 'strong', { text: model.subject })]));
  el.append(h(doc, 'p', { text: model.text }));
  el.append(h(doc, 'button', { type: 'button', onclick: () => actions.onDismiss?.(model.type), text: '확인' }));
}

/** Timer model (host-owned countdown of native minutes). */
export function describeTimer(/** @type {any} */ snapshot) {
  const timer = snapshot?.timer ?? { minutes: 0, running: false };
  return { minutes: timer.minutes, running: Boolean(timer.running) };
}

/** Map title model from the loaded map record (floor + room name). */
export function describeTitle(/** @type {any} */ mapRecord) {
  if (!mapRecord) return null;
  return { floor: mapRecord.floor, name: mapRecord.name, mapId: mapRecord.id };
}

/** Save-slot overview model (from storage listSaves output). */
export function describeSaveSlots(/** @type {any} */ slots) {
  return (slots ?? []).map((/** @type {any} */ slot) => ({ ...slot }));
}

export function mountSaveSlots(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ model, /** @type {any} */ actions = {}) {
  clear(el);
  el.append(h(doc, 'h2', { text: '저장 / 불러오기' }));
  const list = h(doc, 'ul', {});
  for (const slot of model) {
    const label = slot.state === 'empty'
      ? `${slot.slot}: 빈슬롯`
      : slot.state === 'invalid'
        ? `${slot.slot}: 손상됨 (${slot.reason})`
        : `${slot.slot}: ${slot.mapTitle ?? `맵 ${slot.mapId}`} · ${slot.savedAt}`;
    const item = h(doc, 'li', {}, [doc.createTextNode(`${label} `)]);
    item.append(h(doc, 'button', {
      type: 'button',
      disabled: slot.state !== 'empty' && slot.state !== 'ready' ? true : undefined,
      hidden: actions.allowSave === false ? true : undefined,
      onclick: () => actions.onSave?.(slot.slot),
      text: '저장',
    }));
    item.append(doc.createTextNode(' '));
    item.append(h(doc, 'button', {
      type: 'button',
      disabled: slot.state !== 'ready' ? true : undefined,
      onclick: () => actions.onLoad?.(slot.slot),
      text: '불러오기',
    }));
    list.append(item);
  }
  el.append(list);
}

/** Minigame/ending/gameover notices (typed pending screen, never fake success). */
export function describePendingRequest(/** @type {any} */ snapshot) {
  if (snapshot?.pendingRequest === null || snapshot?.pendingRequest === undefined) return null;
  return { ...snapshot.pendingRequest };
}

export function mountPendingRequest(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ model) {
  clear(el);
  if (!model) return;
  if (model.type === 'minigame') {
    el.append(h(doc, 'h2', { text: '미니게임' }));
    el.append(h(doc, 'p', { text: `미니게임 ${model.id}번이 필요하지만 아직 지원되지 않습니다. 저장을 권장합니다.` }));
  } else if (model.type === 'gameover') {
    el.append(h(doc, 'h2', { text: '게임 오버' }));
    el.append(h(doc, 'p', { text: `게임 오버 ${model.id}번. 불러오기·재시도·새 게임으로 계속하세요.` }));
  }
}

/** Profile model: acquired endings (catalog titles where they exist,
 *  locked IDs hidden; ids without catalog rows show the id only). */
export function describeProfile(/** @type {any} */ profile, /** @type {any} */ catalogs) {
  if (!profile || !catalogs) return null;
  const ids = unlockedEndingIds(profile);
  return {
    unlocked: ids.map((/** @type {any} */ id) => {
      let title = null;
      let outline = '';
      try {
        title = getEndingTitle(catalogs, id);
        outline = getEndingOutline(catalogs, id);
      } catch {
        title = null;
      }
      return { id, title: title ?? `엔딩 ${id}번`, outline };
    }),
    lockedCount: ENDING_IDS.length - ids.length,
    canNewCycle: canStartNewCycle(profile),
    options: [...profile.options],
  };
}

export function mountProfile(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ model, /** @type {any} */ actions = {}) {
  clear(el);
  if (!model) return;
  el.append(h(doc, 'h2', { text: '프로필 · 엔딩 기록' }));
  if (model.unlocked.length === 0) {
    el.append(h(doc, 'p', { text: '아직 해금된 엔딩이 없습니다.' }));
  } else {
    const list = h(doc, 'ul', {});
    for (const ending of model.unlocked) {
      list.append(h(doc, 'li', {}, [
        h(doc, 'strong', { text: ending.title }),
        doc.createTextNode(` — ${ending.outline}`),
      ]));
    }
    el.append(list);
  }
  el.append(h(doc, 'p', { text: `미해금 ${model.lockedCount}종은 표시되지 않습니다.` }));
  if (model.canNewCycle) {
    el.append(h(doc, 'button', { type: 'button', onclick: () => actions.onNewCycle?.(), text: '새로운 시작 (2주차)' }));
  }
}
/** Kind-specific game-over evidence (host renders, core owns result).
 * The original presentation is automatic canvas-only with null input:
 * this panel is READONLY evidence (no confirm/menu buttons, no hidden
 * gameplay controls). The host resolves via the native terminal owner. */
export function describeGameOver(/** @type {any} */ snapshot) {
  if (snapshot?.wait !== 'gameover') return null;
  return { kind: snapshot.pendingRequest?.id ?? -1 };
}

/** @type {any} */
const GAMEOVER_TEXT = {
  0: '체크포인트로 돌아가 재시도합니다 (맵 16).',
  1: '새로운 가능성으로 다시 시작합니다 (맵 105, 2주차 루트).',
  2: '엔딩 크레딧을 봅니다.',
  3: '메뉴로 돌아갑니다.',
};

export function mountGameOver(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ model, /** @type {any} */ actions = {}) {
  clear(el);
  if (!model) return;
  void actions;
  el.append(h(doc, 'h2', { text: '게임 오버' }));
  el.append(h(doc, 'p', { text: GAMEOVER_TEXT[model.kind] ?? `게임 오버 ${model.kind}번.` }));
  // Native terminal owner: automatic canvas presentation, no manual
  // confirmation here. Readonly evidence only (kind label for QA).
  el.append(h(doc, 'p', { text: `원작 게임오버 연출(종류 ${model.kind})이 캔버스에 표시됩니다. 조작 없이 자동으로 진행됩니다.` }));
}

/** Original credits model (t/_T_S roll + closer; never invented). */
export function describeCredits(/** @type {any} */ linked) {
  if (!linked) return null;
  return { lines: getCreditsLines(linked), closer: getCreditsCloser(linked) };
}

export function mountCredits(/** @type {any} */ doc, /** @type {any} */ el, /** @type {any} */ model, /** @type {any} */ actions = {}) {
  clear(el);
  if (!model) return;
  void actions;
  el.append(h(doc, 'h2', { text: '엔딩 크레딧' }));
  // Native credits are a staged canvas bitmap roll, not an HTML list:
  // keep only a readonly notice (no list, no menu button). The exact
  // roll/THE END paints on canvas; completion returns automatically.
  el.append(h(doc, 'p', { text: '원작 엔딩 크레딧이 캔버스에 표시됩니다. 조작 없이 자동으로 진행됩니다.' }));
}
