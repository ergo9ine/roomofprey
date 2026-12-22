// WEB layout probe for one generic authored RoP5 form. Exports only; no CLI.
import { createLiveBootHarness } from './rop5_web_trace.mjs';
import { openFormProbe } from './rop5_form_probe.mjs';
import { createCflUiForm } from '../../src/packs/rop5/ui/cfl-ui/form.js';
function fail(message) { throw new TypeError(`rop5_layout_probe: ${message}`); }
function reqInt(value, label) {
  if (!Number.isInteger(value)) fail(`${label} must be an integer`);
  return value;
}
function walkPreorder(roots, label, visit) {
  const seen = new Set();
  const visitNode = (node, depth, at) => {
    if (!node || typeof node !== 'object' || Array.isArray(node)) fail(`${at} must be an object`);
    if (seen.has(node)) fail(`duplicate or cyclic node at ${at}`);
    seen.add(node);
    const children = node.children === undefined ? [] : node.children;
    if (!Array.isArray(children)) fail(`${at}.children must be an array`);
    visit(node, depth, children);
    children.forEach((child, i) => visitNode(child, depth + 1, `${at}[${i}]`));
  };
  roots.forEach((root, i) => visitNode(root, 0, `${label}[${i}]`));
  return seen;
}
function regIndexMap(order, label) {
  const map = new Map();
  if (order === undefined) return map;
  if (!Array.isArray(order)) fail(`${label} must be an array`);
  order.forEach((entry, i) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) fail(`${label}[${i}] must be an object`);
    if (map.has(entry)) fail(`duplicate entry in ${label} at [${i}]`);
    map.set(entry, i);
  });
  return map;
}
function checkRegSubset(reg, seen, label) {
  for (const entry of reg.keys()) if (!seen.has(entry)) fail(`${label} entry is not in the tree`);
}
function describeControls(parsed) {
  const reg = regIndexMap(parsed.regOrder, 'parsed.regOrder');
  const controls = [];
  const seen = walkPreorder(parsed.children, 'parsed.children', (node, depth, children) => {
    const at = `parsed control at layout[${controls.length}]`;
    controls.push({
      offset: reqInt(node.offset, `${at}.offset`), depth, kind: reqInt(node.kind, `${at}.kind`),
      idWord: reqInt(node.idWord, `${at}.idWord`) >>> 0, id16: reqInt(node.id16, `${at}.id16`), flags8: reqInt(node.flags8, `${at}.flags8`),
      x: reqInt(node.x, `${at}.x`), y: reqInt(node.y, `${at}.y`), w: reqInt(node.w, `${at}.w`), h: reqInt(node.h, `${at}.h`),
      regIndex: reg.has(node) ? reg.get(node) : null, childCount: children.length,
    });
  });
  checkRegSubset(reg, seen, 'parsed.regOrder');
  return controls;
}
function collectLayout(form) {
  const reg = regIndexMap(form.regOrder, 'form.regOrder');
  const rows = [];
  const indexByCtrl = new Map();
  const seen = walkPreorder(form.roots, 'form.roots', (ctrl, depth, children) => {
    const at = `retained control at layout[${rows.length}]`;
    const rect = ctrl.rect;
    if (!rect || typeof rect !== 'object' || Array.isArray(rect)) fail(`${at}.rect must be an object`);
    indexByCtrl.set(ctrl, rows.length);
    rows.push({
      depth, kind: reqInt(ctrl.kind, `${at}.kind`), idWord: reqInt(ctrl.idWord, `${at}.idWord`) >>> 0,
      x: reqInt(rect.x, `${at}.rect.x`), y: reqInt(rect.y, `${at}.rect.y`), w: reqInt(rect.w, `${at}.rect.w`),
      h: reqInt(rect.h, `${at}.rect.h`), regIndex: reg.has(ctrl) ? reg.get(ctrl) : null, childCount: children.length,
    });
  });
  checkRegSubset(reg, seen, 'form.regOrder');
  return { rows, indexByCtrl };
}
/**
 * Internal single-traversal description.
 * @param {any} parsed @param {any} form @returns {{data: any, indexByCtrl: Map<any, number>}}
 */
function describeLayoutInternal(parsed, form) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) fail('parsed form must be an object');
  if (!form || typeof form !== 'object' || Array.isArray(form)) fail('retained form must be an object');
  if (!Array.isArray(parsed.children)) fail('parsed.children must be an array');
  if (!Array.isArray(form.roots)) fail('form.roots must be an array');
  const formId = parsed.formId;
  if (!Number.isInteger(formId) || formId <= 0) fail('parsed.formId must be a positive integer');
  if (form.formId !== undefined && form.formId !== formId) fail(`parsed/form formId mismatch (${formId} !== ${form.formId})`);
  if (!parsed.header || typeof parsed.header !== 'object' || Array.isArray(parsed.header)) fail('parsed.header must be an object');
  const layout = collectLayout(form);
  return {
    data: { formId, header: { ...parsed.header }, controls: describeControls(parsed), layout: layout.rows },
    indexByCtrl: layout.indexByCtrl,
  };
}
/**
 * Pure description of parsed controls and retained layout rows.
 * @param {any} parsed @param {any} form @returns {{formId: number, header: any, controls: any[], layout: any[]}}
 */
export function describeRoP5Layout(parsed, form) {
  return describeLayoutInternal(parsed, form).data;
}
function validateTicks(ticks) {
  if (!Array.isArray(ticks) || ticks.length === 0) fail('ticks must be a nonempty array of integers');
  let prev = -1;
  for (const [i, tick] of ticks.entries()) {
    reqInt(tick, `ticks[${i}]`);
    if (tick < 0) fail(`ticks[${i}] must be >= 0`);
    if (tick <= prev) fail('ticks must be strictly increasing (duplicates are rejected)');
    prev = tick;
  }
  return ticks.slice();
}
function validatePoints(points) {
  if (!Array.isArray(points)) fail('points must be an array of [x,y] pairs');
  return points.map((point, i) => {
    if (!Array.isArray(point) || point.length !== 2) fail(`points[${i}] must be a [x,y] pair`);
    return [reqInt(point[0], `points[${i}][0]`), reqInt(point[1], `points[${i}][1]`)];
  });
}
function resolveHits(form, points, idx) {
  if (typeof form.hitTest !== 'function') fail('form.hitTest must be a function');
  return points.map(([x, y]) => {
    const hit = form.hitTest(x, y);
    if (hit === null || hit === undefined) return { x, y, target: -1 };
    if (hit === form) return { x, y, target: -2 };
    if (idx.has(hit)) return { x, y, target: idx.get(hit) };
    fail(`unrecognized hitTest result at ${x},${y}`);
  });
}
/**
 * Probe one authored form on a fresh WEB boot, before any draw.
 * @param {number} formId @param {readonly number[]} [ticks] @param {Array<[number, number]>} [points]
 * @param {?Function} [configure] optional review-only initializer: configure(form, tables)
 * @param {?Array<[number, number]>} [settledPoints] points resampled at tick 45, or null
 * @returns {Promise<any>} result with formId/header/controls/layout/frames/hits/settled
 */
export async function probeRoP5Layout(formId, ticks = [0, 1, 15, 45], points = [], configure = null, settledPoints = null) {
  if (!Number.isInteger(formId) || formId <= 0) fail('formId must be a positive integer');
  const tickList = validateTicks(ticks);
  const pointList = validatePoints(points);
  const settledPointList = settledPoints === null ? null : validatePoints(settledPoints);
  if (settledPointList !== null && tickList[tickList.length - 1] !== 45) fail('settledPoints requires the last tick to be 45');
  const h = createLiveBootHarness();
  try {
    const p = await openFormProbe(h);
    const parsed = await p.surface.load(formId);
    const form = createCflUiForm(parsed, { surface: p.manager.surface, formId });
    if (configure) configure(form, p.tables);
    p.surface.show(form);
    const described = describeLayoutInternal(parsed, form);
    // Native traces include fully transparent sprite parts even though Canvas omits the paint, e.g. tick 0 of 28/29.
    for (const ctrl of described.indexByCtrl.keys()) {
      if (ctrl.kind === 3) ctrl.traceTransparentParts = true;
    }
    const hits = resolveHits(form, pointList, described.indexByCtrl);
    const frames = [];
    let prev = 0;
    for (const tick of tickList) {
      const captured = await p.frame(tick, tick - prev);
      if (!captured || typeof captured !== 'object' || !Array.isArray(captured.ops)) fail(`frame at tick ${tick} missing ops`);
      frames.push({ tick, ops: captured.ops });
      prev = tick;
    }
    let settled = null;
    if (settledPointList !== null) {
      const settledLayout = collectLayout(form);
      settled = {
        tick: 45,
        layout: settledLayout.rows,
        hits: resolveHits(form, settledPointList, settledLayout.indexByCtrl),
      };
    }
    p.close(formId);
    const { header, controls, layout } = described.data;
    return { formId, header, controls, layout, frames, hits, settled };
  } finally { h.dispose(); }
}
