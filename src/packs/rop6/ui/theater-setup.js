// Theater setup: the five native list models (P6-C36) and the anchored
// form-55/56 metadata, built once at mount (extracted from
// mountRoP6Theater; shared constants/factories arrive via ctx).

import { rop6UiElementName } from './binder.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from './summary.js';
import { createRoP6TheaterParamHold } from './theater-editor-schema.js';

function nodeName(m, infoBytes, node) {
  return rop6UiElementName(m.bytes, infoBytes, node);
}

function findTheaterNode(nodes, name, m, infoBytes) {
  for (const n of nodes) {
    if (nodeName(m, infoBytes, n) === name) return n;
    if (n.children && n.children.length) {
      const hit = findTheaterNode(n.children, name, m, infoBytes);
      if (hit) return hit;
    }
  }
  return null;
}

function containsTheaterNode(node, target) {
  for (const k of node.children) {
    if (k === target || containsTheaterNode(k, target)) return true;
  }
  return false;
}

function topLevelTheaterAncestor(nodes, target) {
  for (const n of nodes) {
    if (n === target || containsTheaterNode(n, target)) return n;
  }
  return null;
}

function collectTheaterSubtree(adj, node, sub) {
  const a = adj.get(node.offset);
  if (a) sub.set(node.offset, a);
  for (const k of node.children) collectTheaterSubtree(adj, k, sub);
}

function walkTwinOffsets(adj, baseAbs, map, node, m, infoBytes) {
  const nm = nodeName(m, infoBytes, node);
  const a = adj.get(node.offset);
  if (nm && a) map.set(nm, { x: a.x - baseAbs.x, y: a.y - baseAbs.y, w: a.w, h: a.h });
  for (const k of node.children) walkTwinOffsets(adj, baseAbs, map, k, m, infoBytes);
}

function twinOffsetsForBase(adj, baseNode, baseAbs, m, infoBytes) {
  const map = new Map();
  walkTwinOffsets(adj, baseAbs, map, baseNode, m, infoBytes);
  return map;
}

function directChildNamed(m, infoBytes, nodes, name) {
  return nodes.find((c) => nodeName(m, infoBytes, c) === name) ?? null;
}

function buildRealChildren({ id, desc, m, infoBytes, listNode, hitForm, adj, listRect }) {
  const realNames = [];
  if (desc.header) realNames.push(desc.header);
  realNames.push('m_pnlCurSlotCountText', 'm_pnlSlotBuy');
  if (id === 54) realNames.push('m_pnlTestPlay');
  const realChildren = [];
  for (const rn of realNames) {
    const node = directChildNamed(m, infoBytes, listNode.children, rn);
    if (!node) continue;
    const a = adj.get(node.offset);
    realChildren.push({
      name: rn,
      node: findTheaterNode(hitForm.children, rn, m, infoBytes),
      relX: a.x - listRect.x,
      relY: a.y - listRect.y,
    });
  }
  return realChildren;
}

export function buildSingleTheaterList(ctx, id) {
  const { mounted, infoBytes, policy, ROP6_THEATER_LISTS, createRoP6TheaterContainer } = ctx;
  const d = ROP6_THEATER_LISTS[id];
  const m = mounted.get(id);
  const adj = rop6AdjustFormTree(m.form, m.bytes);
  const listNode = directChildNamed(m, infoBytes, m.form.children, 'm_pnlItemList');
  const scrollTwin = findTheaterNode(m.form.children, 'm_pnlTouch_ScrollBtn_Top', m, infoBytes);
  const scrollRoot = scrollTwin ? topLevelTheaterAncestor(m.form.children, scrollTwin) : null;
  if (!listNode || !scrollRoot) throw new Error(`rop6-theater-list-shape:${id}`);
  const sub = new Map();
  collectTheaterSubtree(adj, listNode, sub);
  collectTheaterSubtree(adj, scrollRoot, sub);
  // P6-B011 mfix A-04: the top bar rides the same OnResize anchor cascade
  // (@0x243f9c, rop6AdjustFormTree) as the list/scroll subtrees.
  const topBar = directChildNamed(m, infoBytes, m.form.children, 'm_pnlTopBar');
  if (topBar) collectTheaterSubtree(adj, topBar, sub);
  const hitForm = rop6CloneFormAdjusted(m.form, sub);
  const listRect = adj.get(listNode.offset);
  const baseNames = [d.base, d.talk].filter(Boolean);
  const baseHeights = {};
  const twinOffsets = new Map(); // base -> Map(twinName -> rect rel. to base)
  for (const bn of baseNames) {
    const baseNode = findTheaterNode(m.form.children, bn, m, infoBytes);
    if (!baseNode) throw new Error(`rop6-theater-list-shape:${id}:${bn}`);
    const baseAbs = adj.get(baseNode.offset);
    baseHeights[bn] = baseAbs.h;
    twinOffsets.set(bn, twinOffsetsForBase(adj, baseNode, baseAbs, m, infoBytes));
  }
  const headerH = d.header
    ? adj.get(findTheaterNode(m.form.children, d.header, m, infoBytes).offset).h
    : baseHeights[d.base];
  // VSBar1 track = m_pnlScrollbar_Body.h (VSBar1::Init @0x208cb4).
  const bodyNode = findTheaterNode(m.form.children, 'm_pnlScrollbar_Body', m, infoBytes);
  const barTrack = bodyNode && adj.get(bodyNode.offset) ? adj.get(bodyNode.offset).h : 0;
  const realChildren = buildRealChildren({ id, desc: d, m, infoBytes, listNode, hitForm, adj, listRect });
  return {
    id,
    desc: d,
    bytes: m.bytes,
    hitForm,
    listRect,
    baseHeights,
    headerH,
    twinOffsets,
    realChildren,
    container: createRoP6TheaterContainer({ viewport: listRect.h, barTrack, patchPolicy: policy }),
    rows: [],
    absMap: new Map(),
    hide: new Set(),
    sig: '',
    backup: 0,
    pending: null,
    hold: { dir: 0, armed: false, counter: 0 },
  };
}

export function buildTheaterLists(ctx) {
  const lists = new Map();
  for (const id of [43, 44, 48, 49, 54]) lists.set(id, buildSingleTheaterList(ctx, id));
  return lists;
}

function rectOfFactory(m, adj) {
  const byName = new Map(m.elements.map((e) => [e.name, e.offset]));
  return (name) => {
    const off = byName.get(name);
    const a = off === undefined ? null : adj.get(off);
    return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : null;
  };
}

export function buildEd55Meta(mounted) {
  const m = mounted.get(55);
  const adj = rop6AdjustFormTree(m.form, m.bytes);
  const rectOf = rectOfFactory(m, adj);
  return {
    hitForm: rop6CloneFormAdjusted(m.form, adj),
    names: new Map(m.elements.map((e) => [e.offset, e.name])),
    rectOf,
    tabArea: rectOf('m_pnlTabArea'), // {-2,287,1284,89}
  };
}

function pickerConfirmRect(m) {
  const list = m?.elements?.find?.((e) => e.name === 'm_pnlListArea')?.rect;
  if (!list) return null;
  return { x: list.x + list.w - 168, y: list.y + 4, w: 160, h: 40 };
}

export function buildPk56Meta(mounted) {
  const m = mounted.get(56);
  const adj = rop6AdjustFormTree(m.form, m.bytes);
  const rectOf = rectOfFactory(m, adj);
  const catBase = rectOf('m_pnlCategoryItemBase');
  return {
    hitForm: rop6CloneFormAdjusted(m.form, adj),
    names: new Map(m.elements.map((e) => [e.offset, e.name])),
    rectOf,
    list: rectOf('m_pnlListArea'), // {98,513,1082,181}: viewport = w (Init @0x22ea3a)
    itemW: rectOf('m_pnlThumbnailItemBase').w, // 146: item size (Init @0x22ea3c)
    thumb: rectOf('m_pnlTouch_ThumbnailArea'), // {103,551,126,143} ([0x238] rel to ItemBase)
    text: rectOf('m_pnlTouch_TextArea'), // {103,551,126,143} ([0x258])
    buy: rectOf('m_pnlTouch_ItemBuyBtn'), // {98,513,138,76} ([0x270])
    catTouch: rectOf('m_pnlTouch_CategoryBtn'), // {641,47,208,60}
    catDown: rectOf('m_pnlCategoryItemBase_D').y - catBase.y, // 60 ([0x294])
    catRight: rectOf('m_pnlCategoryItemBase_R').x - catBase.x, // 205 ([0x298])
    confirm: pickerConfirmRect(m), // explicit "선택" CTA (port affordance)
  };
}

export function newScriptEditer(policy) {
  return { play: null, textK: -1, hold: createRoP6TheaterParamHold(policy), tabArm: -1 };
}

export function createInitialTheaterState(policy) {
  return {
    screen: 0, // 0 = not entered; else 43..56 or 'play'
    stack: [],
    popup: null, // { form, mode, ... }
    stories: [],
    scenes: [],
    storyOrder: [],
    sceneOrder: [],
    selStory: -1,
    selScene: -1,
    selScript: -1,
    itemEditMode: 0, // SceneEditer [0x255]
    editor: null, // ScriptEditer [0x35c] shown: { cat, tab, content, draft, at, alpha, complete, twins, ... }
    scriptEditer: newScriptEditer(policy),
    picker: null, // ParamSelecter (form 56)
    capture: null, // cflUi::ProcessInputEvent_Touch DOWN capture
    draft: { ci: 3, params: [] }, // paint projection only (stable public shape)
    draft55: null, // paint projection: items/cat/tab/content for the 55 plan
    tab55: 0, // paint projection only
    tabLabels: null, // paint projection: localized tab captions for form 55
    strings: null, // ThUiHelper_XlsStringMgr map (localized titles/labels)
    keys: 0, // key counter shown in the top-right badge (0 is a real value)
    upload: { st: '', ss: '', sp: 0, ev: 0 },
    declareReason: -1,
    linkSel: new Set(),
    editSel: new Set(),
    editMode: false,
    playing: null, // { kind: 'story'|'scene', storyIdx, scenes, at, player }
    lastResult: 0,
    lastMessage: '',
    lastStatic: null,
    log: [],
  };
}
