#!/usr/bin/env node
/** Pack 5 source-UI inventory plus saved live-audit mapping.
 *
 * Source of truth: the actual staged `public/assets5/blobs/gameui.png`
 * container, decoded with the existing `parseRoP5Forms` parser
 * (`src/packs/rop5/ui/forms.js`). All 76 forms (`1_0.bin` .. `1_75.bin`)
 * are inventoried whether or not any sparse port registry (playability /
 * form-map tables) lists the form: live-node mapping below never consults
 * those registries.
 *
 * Usage:
 *   node tools/diff-harness/rop5_form_inventory.mjs --out <inventory.json>
 *   node tools/diff-harness/rop5_form_inventory.mjs --out <inventory.json> --snapshots <dir>
 *   node tools/diff-harness/rop5_form_inventory.mjs --help
 *
 * `--out <json>` writes the deterministic JSON inventory (without `--out`
 * the JSON goes to stdout). `--snapshots <dir>` optionally consumes saved
 * live audit JSON: every top-level `*.json` file in `<dir>` (sorted by
 * file name; subdirectories and non-JSON files are ignored), one
 * `snapshotRoP5Ui` object per file, in the shared contract shape
 * `{version:1, surface:{width,height}, screen, stack:[{formId,screen}],
 * runtime, nodes:[{key,formId,regIndex,kind,name,rect,clip,visible,
 * touchable,source,z,...}], issues:[{code,key,...}]}` (plus optional
 * pointer-history `inputs` and `draws`, which are only counted here).
 * An empty/missing snapshot directory, an empty or unparseable file, or a
 * snapshot violating the contract is rejected before anything is written.
 *
 * Output (`format: "rop5-form-inventory-v1"`, no timestamps):
 *   forms[]           one row per source form: header rect, every control
 *                     in tree pre-order with authored (parent-relative)
 *                     rect, kind, regIndex or null, and its live
 *                     observations matched by (formId, regIndex) into
 *                     regOrder.
 *   snapshots[]       per-file summary (screen, surface, stack, counts).
 *   unknown.forms[]   live nodes whose formId has no source form.
 *   unknown.regs[]    live nodes whose regIndex is past the source
 *                     form's regOrder.
 *   geometryCandidates[] matched nodes whose live rect/kind disagrees
 *                     with the source expectation (see below).
 *   snapshotIssues[]  the snapshots' own `issues`, forwarded with their
 *                     snapshot file and index.
 *   counts            totals for every category above.
 *
 * Observation semantics (registered source controls only):
 *   observed    at least one matched live node was visible.
 *   hidden      matched live nodes exist, but every one was invisible.
 *   unobserved  no saved snapshot contained the node. Absence of evidence
 *               only: unobserved is NEVER reported as an issue, candidate
 *               or bug.
 * Source controls without the register bit keep `regIndex: null`; live
 * nodes with `regIndex: null` are preserved per form in
 * `unregisteredObservedNodes` and are not guessed onto a source control.
 *
 * Geometry semantics: node `rect`/`clip` are design coordinates in the
 * snapshot contract. The expected rect is the ABSOLUTE anchored-layout
 * rect (`roP5AnchoredLayout` at that snapshot's surface), never the raw
 * parent-relative authored x/y, so ancestor offsets and anchor-driven
 * resizing across surfaces do not create false candidates. A visible
 * matched node whose kind, position or size differs, or whose rect is
 * zero-sized/outside the surface, is listed as a review *candidate* with
 * snapshot file, node key, form blob, expected and live rects and delta.
 * Candidates are not proven defects: dynamically placed controls (custom
 * JS forms, scroll offsets, script-moved controls) can legitimately
 * differ from the rest layout, and this tool cannot tell those apart
 * from a real misplacement. Hidden nodes record their delta but only a
 * kind mismatch makes them candidates.
 *
 * Read-only: this tool spawns no browser, loads no game code, and never
 * calls the live audit API; it maps saved JSON files only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseRoP5Forms,
  ROP5_ID_HIDDEN,
  ROP5_ID_SELF_HIT,
  ROP5_ID_TOUCHABLE_MASK,
} from '../../src/packs/rop5/ui/forms.js';
import { roP5AnchoredLayout } from '../../src/packs/rop5/core/coords.js';

export const ROP5_FORM_INVENTORY_FORMAT = 'rop5-form-inventory-v1';
export const ROP5_FORM_INVENTORY_SOURCE = 'public/assets5/blobs/gameui.png';
export const ROP5_FORM_INVENTORY_FORM_COUNT = 76;

const SNAPSHOT_VERSION = 1;

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');
const DEFAULT_ASSETS_DIR = path.join(REPO_ROOT, 'public', 'assets5');

export const ROP5_FORM_INVENTORY_USAGE = [
  'Pack 5 source UI inventory (76 gameui forms + optional saved live-audit snapshots)',
  'Usage:',
  '  node tools/diff-harness/rop5_form_inventory.mjs --out <inventory.json> [--snapshots <dir>]',
  '  node tools/diff-harness/rop5_form_inventory.mjs --help',
  'Options:',
  '  --out <json>        Write the inventory JSON to <json> (default: stdout)',
  '  --snapshots <dir>   Directory of saved snapshotRoP5Ui JSON files (one per *.json file)',
  '  --help, -h          Show this help',
].join('\n');

/**
 * @typedef {{ x: number, y: number, w: number, h: number }} RoP5FormInventoryRect
 * @typedef {object} RoP5ParsedControl
 * @property {number} kind
 * @property {string | null} [kindName]
 * @property {number} [idWord]
 * @property {number} [id16]
 * @property {number} [offset]
 * @property {number} x
 * @property {number} y
 * @property {number} w
 * @property {number} h
 * @property {RoP5ParsedControl[]} [children]
 * @property {{ anchorMode?: number, marginX?: number, marginY?: number } | null} [tail]
 * @typedef {object} RoP5ParsedForm
 * @property {number} formId
 * @property {{ x: number, y: number, w: number, h: number, idWord?: number, id16?: number, count?: number }} header
 * @property {RoP5ParsedControl[]} children
 * @property {RoP5ParsedControl[]} regOrder
 * @typedef {object} RoP5AuditNode
 * @property {string} key
 * @property {number} formId
 * @property {number | null} regIndex
 * @property {number} kind
 * @property {string} name
 * @property {RoP5FormInventoryRect} rect
 * @property {RoP5FormInventoryRect | null} clip
 * @property {boolean} visible
 * @property {boolean} touchable
 * @property {string} source
 * @property {number} z
 * @typedef {object} RoP5AuditSnapshotNormalized
 * @property {number} version
 * @property {{ width: number, height: number }} surface
 * @property {string} screen
 * @property {Array<{ formId: number, screen: string }>} stack
 * @property {Record<string, unknown>} runtime
 * @property {RoP5AuditNode[]} nodes
 * @property {Array<Record<string, unknown>>} issues
 * @property {number} inputCount
 * @property {boolean} inputsPresent
 * @property {boolean} drawsPresent
 * @property {number | null} drawsCount
 * @typedef {object} RoP5FormInventory
 * @property {string} format
 * @property {number} pack
 * @property {Record<string, unknown>} source
 * @property {Record<string, unknown>} snapshotContract
 * @property {string[]} semantics
 * @property {Record<string, number>} counts
 * @property {Array<Record<string, unknown>>} snapshots
 * @property {Array<Record<string, unknown>>} forms
 * @property {{ forms: Array<Record<string, unknown>>, regs: Array<Record<string, unknown>>, unregisteredNodeCount: number }} unknown
 * @property {Array<Record<string, unknown>>} geometryCandidates
 * @property {Array<Record<string, unknown>>} snapshotIssues
 */

/** @param {string} message @returns {never} */
function fail(message) {
  throw new Error(`rop5_form_inventory: ${message}`);
}

/** @param {unknown} value @returns {boolean} */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** @param {unknown} value @returns {boolean} */
function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/** @param {string} a @param {string} b @returns {number} */
function compareStrings(a, b) {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** @param {unknown} value @returns {string} */
function describeValue(value) {
  return typeof value === 'string' ? JSON.stringify(value) : String(value);
}

/**
 * @param {unknown} value
 * @param {string} label
 * @returns {any}
 */
function cloneJson(value, label) {
  try {
    return structuredClone(value);
  } catch (error) {
    fail(`${label} must be JSON-like data (${error instanceof Error ? error.message : String(error)})`);
  }
}

/**
 * @param {unknown} value
 * @param {string} label
 * @returns {RoP5FormInventoryRect}
 */
function validateRect(value, label) {
  if (!isPlainObject(value)) fail(`${label} must be an object {x,y,w,h}`);
  const rect = /** @type {Record<string, unknown>} */ (value);
  for (const field of ['x', 'y', 'w', 'h']) {
    if (!isFiniteNumber(rect[field])) fail(`${label}.${field} must be a finite number`);
  }
  if (/** @type {number} */ (rect.w) < 0 || /** @type {number} */ (rect.h) < 0) {
    fail(`${label}.w/h must be >= 0`);
  }
  return {
    x: /** @type {number} */ (rect.x),
    y: /** @type {number} */ (rect.y),
    w: /** @type {number} */ (rect.w),
    h: /** @type {number} */ (rect.h),
  };
}

/**
 * @param {unknown} raw
 * @param {string} label
 * @returns {RoP5AuditNode}
 */
function normalizeNode(raw, label) {
  if (!isPlainObject(raw)) fail(`${label} must be an object`);
  const node = /** @type {Record<string, unknown>} */ (raw);
  if (typeof node.key !== 'string' || node.key.length === 0) fail(`${label}.key must be a non-empty string`);
  if (!Number.isInteger(node.formId) || /** @type {number} */ (node.formId) < 0) {
    fail(`${label}.formId must be a non-negative integer`);
  }
  if (node.regIndex !== null && (!Number.isInteger(node.regIndex) || /** @type {number} */ (node.regIndex) < 0)) {
    fail(`${label}.regIndex must be null or a non-negative integer`);
  }
  if (!Number.isInteger(node.kind) || /** @type {number} */ (node.kind) < 0) {
    fail(`${label}.kind must be a non-negative integer`);
  }
  if (typeof node.name !== 'string') fail(`${label}.name must be a string`);
  if (typeof node.visible !== 'boolean') fail(`${label}.visible must be a boolean`);
  if (typeof node.touchable !== 'boolean') fail(`${label}.touchable must be a boolean`);
  if (typeof node.source !== 'string') fail(`${label}.source must be a string`);
  if (!isFiniteNumber(node.z)) fail(`${label}.z must be a finite number`);
  return {
    key: node.key,
    formId: /** @type {number} */ (node.formId),
    regIndex: /** @type {number | null} */ (node.regIndex),
    kind: /** @type {number} */ (node.kind),
    name: node.name,
    rect: validateRect(node.rect, `${label}.rect`),
    clip: node.clip === null ? null : validateRect(node.clip, `${label}.clip`),
    visible: node.visible,
    touchable: node.touchable,
    source: node.source,
    z: /** @type {number} */ (node.z),
  };
}

/**
 * Validate and detach one saved live-audit snapshot (`snapshotRoP5Ui`
 * JSON). Auxiliary contract fields (`runtime`, `issues`, `inputs`,
 * `draws`) are optional and default to empty; identity/geometry fields
 * (`version`, `surface`, `screen`, `nodes`) are required, `nodes` must
 * be non-empty. Extra node fields are dropped from the normalized copy.
 * @param {unknown} data parsed snapshot JSON.
 * @param {string} [label] source label used in error messages.
 * @returns {RoP5AuditSnapshotNormalized}
 */
export function validateRoP5AuditSnapshot(data, label = 'snapshot') {
  if (!isPlainObject(data)) fail(`${label} must be a JSON object`);
  const raw = /** @type {Record<string, unknown>} */ (data);
  if (raw.version !== SNAPSHOT_VERSION) {
    fail(`${label}.version must be ${SNAPSHOT_VERSION} (got ${describeValue(raw.version)})`);
  }
  if (!isPlainObject(raw.surface)) fail(`${label}.surface must be an object {width,height}`);
  const surfaceRaw = /** @type {Record<string, unknown>} */ (raw.surface);
  if (!isFiniteNumber(surfaceRaw.width) || /** @type {number} */ (surfaceRaw.width) <= 0
    || !isFiniteNumber(surfaceRaw.height) || /** @type {number} */ (surfaceRaw.height) <= 0) {
    fail(`${label}.surface.width/height must be finite numbers > 0`);
  }
  if (typeof raw.screen !== 'string') fail(`${label}.screen must be a string`);
  if (!Array.isArray(raw.nodes)) fail(`${label}.nodes must be an array`);
  if (raw.nodes.length === 0) fail(`${label}.nodes must not be empty`);
  const stack = normalizeStack(raw.stack, `${label}.stack`);
  const issues = normalizeIssues(raw.issues, `${label}.issues`);
  if (raw.inputs !== undefined && !Array.isArray(raw.inputs)) fail(`${label}.inputs must be an array when present`);
  return {
    version: SNAPSHOT_VERSION,
    surface: {
      width: /** @type {number} */ (surfaceRaw.width),
      height: /** @type {number} */ (surfaceRaw.height),
    },
    screen: raw.screen,
    stack,
    runtime: normalizeRuntime(raw.runtime, `${label}.runtime`),
    nodes: raw.nodes.map((node, i) => normalizeNode(node, `${label}.nodes[${i}]`)),
    issues,
    inputCount: Array.isArray(raw.inputs) ? raw.inputs.length : 0,
    inputsPresent: raw.inputs !== undefined,
    drawsPresent: raw.draws !== undefined,
    drawsCount: Array.isArray(raw.draws) ? raw.draws.length : null,
  };
}

/** @param {unknown} raw @param {string} label @returns {Array<{ formId: number, screen: string }>} */
function normalizeStack(raw, label) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) fail(`${label} must be an array when present`);
  return raw.map((entry, i) => {
    if (!isPlainObject(entry)) fail(`${label}[${i}] must be an object`);
    const row = /** @type {Record<string, unknown>} */ (entry);
    if (!Number.isInteger(row.formId) || /** @type {number} */ (row.formId) < 0) {
      fail(`${label}[${i}].formId must be a non-negative integer`);
    }
    if (typeof row.screen !== 'string') fail(`${label}[${i}].screen must be a string`);
    return { formId: /** @type {number} */ (row.formId), screen: row.screen };
  });
}

/** @param {unknown} raw @param {string} label @returns {Record<string, unknown>} */
function normalizeRuntime(raw, label) {
  if (raw === undefined) return {};
  if (!isPlainObject(raw)) fail(`${label} must be an object when present`);
  return cloneJson(raw, label);
}

/** @param {unknown} raw @param {string} label @returns {Array<Record<string, unknown>>} */
function normalizeIssues(raw, label) {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) fail(`${label} must be an array when present`);
  return raw.map((entry, i) => {
    if (!isPlainObject(entry)) fail(`${label}[${i}] must be an object`);
    const row = /** @type {Record<string, unknown>} */ (entry);
    if (typeof row.code !== 'string' || row.code.length === 0) fail(`${label}[${i}].code must be a non-empty string`);
    if (row.key !== undefined && typeof row.key !== 'string') fail(`${label}[${i}].key must be a string when present`);
    return cloneJson(row, `${label}[${i}]`);
  });
}

/**
 * @param {RoP5ParsedControl} control
 * @param {string} label
 * @returns {void}
 */
function validateControlShape(control, label) {
  if (!isPlainObject(control)) fail(`${label} must be an object`);
  if (!Number.isInteger(control.kind) || control.kind < 0) fail(`${label}.kind must be a non-negative integer`);
  for (const field of ['x', 'y', 'w', 'h']) {
    if (!isFiniteNumber(control[field])) fail(`${label}.${field} must be a finite number`);
  }
  if (control.w < 0 || control.h < 0) fail(`${label}.w/h must be >= 0`);
  if (control.children !== undefined && !Array.isArray(control.children)) fail(`${label}.children must be an array`);
}

/**
 * Build one parsed form's control records in tree pre-order.
 * @param {RoP5ParsedForm} form
 * @returns {{ records: Array<Record<string, any>>, recByReg: Map<number, Record<string, any>> }}
 */
function collectFormRecords(form) {
  const label = `form ${form.formId}`;
  if (!Array.isArray(form.children)) fail(`${label}.children must be an array`);
  if (!Array.isArray(form.regOrder)) fail(`${label}.regOrder must be an array`);
  /** @type {Array<Record<string, any>>} */
  const records = [];
  /** @type {Map<RoP5ParsedControl, Record<string, any>>} */
  const recByControl = new Map();
  const chain = new Set();
  /**
   * @param {RoP5ParsedControl} control
   * @param {number} depth
   * @param {Record<string, any> | null} parent
   */
  const walk = (control, depth, parent) => {
    if (chain.has(control)) fail(`${label}: control cycle in tree at kind ${control?.kind}`);
    validateControlShape(control, `${label} control@${depth}`);
    const rec = { control, depth, parent, regIndex: null, observations: [], observedCount: 0, hiddenCount: 0 };
    records.push(rec);
    recByControl.set(control, rec);
    chain.add(control);
    for (const child of control.children ?? []) walk(child, depth + 1, rec);
    chain.delete(control);
  };
  for (const child of form.children) walk(child, 0, null);
  /** @type {Map<number, Record<string, any>>} */
  const recByReg = new Map();
  form.regOrder.forEach((control, regIndex) => {
    const rec = recByControl.get(control);
    if (!rec) fail(`${label}.regOrder[${regIndex}] is not a control in the tree`);
    if (rec.regIndex !== null) fail(`${label}.regOrder[${regIndex}] registers the same control twice`);
    rec.regIndex = regIndex;
    recByReg.set(regIndex, rec);
  });
  return { records, recByReg };
}

/**
 * @param {Record<string, any>} state
 * @param {Record<string, any>} rec
 * @param {{ width: number, height: number }} surface
 * @returns {RoP5FormInventoryRect | null}
 */
function expectedRectFor(state, rec, surface) {
  const key = `${surface.width}x${surface.height}`;
  let layout = state.layouts.get(key);
  if (!layout) {
    layout = roP5AnchoredLayout(state.form, surface.width, surface.height);
    state.layouts.set(key, layout);
  }
  const rect = layout.get(rec.control);
  return rect ? { x: rect.x, y: rect.y, w: rect.w, h: rect.h } : null;
}

/**
 * @param {Record<string, any>} state
 * @param {Record<string, any>} rec
 * @param {RoP5AuditNode} node
 * @param {{ width: number, height: number }} surface
 * @returns {Record<string, unknown>}
 */
function geometryFor(state, rec, node, surface) {
  const expectedRect = expectedRectFor(state, rec, surface);
  const delta = expectedRect ? {
    dx: node.rect.x - expectedRect.x,
    dy: node.rect.y - expectedRect.y,
    dw: node.rect.w - expectedRect.w,
    dh: node.rect.h - expectedRect.h,
  } : null;
  /** @type {string[]} */
  const reasons = [];
  if (node.kind !== rec.control.kind) reasons.push('kind-mismatch');
  if (node.visible && expectedRect && delta) {
    if (delta.dw !== 0 || delta.dh !== 0) reasons.push('size-mismatch');
    if (delta.dx !== 0 || delta.dy !== 0) reasons.push('position-mismatch');
    if ((node.rect.w === 0 || node.rect.h === 0) && expectedRect.w > 0 && expectedRect.h > 0) reasons.push('zero-size');
    const outside = node.rect.x + node.rect.w <= 0 || node.rect.y + node.rect.h <= 0
      || node.rect.x >= surface.width || node.rect.y >= surface.height;
    if (outside) reasons.push('outside-surface');
  }
  return {
    comparable: expectedRect !== null,
    expectedRect,
    delta,
    candidate: reasons.length > 0,
    reasons,
    surface: { width: surface.width, height: surface.height },
  };
}

/**
 * @param {RoP5AuditNode} node
 * @param {string} snapshotFile
 * @returns {Record<string, unknown>}
 */
function unknownNodeEntry(node, snapshotFile) {
  return {
    snapshotFile,
    key: node.key,
    regIndex: node.regIndex,
    name: node.name,
    kind: node.kind,
    visible: node.visible,
    touchable: node.touchable,
    source: node.source,
    z: node.z,
    rect: { ...node.rect },
    clip: node.clip ? { ...node.clip } : null,
  };
}

/** @param {Array<Record<string, unknown>>} nodes @returns {Array<Record<string, unknown>>} */
function sortNodeEntries(nodes) {
  return [...nodes].sort((a, b) => compareStrings(
    `${String(a.snapshotFile)}\u0000${String(a.key)}`,
    `${String(b.snapshotFile)}\u0000${String(b.key)}`,
  ));
}

/**
 * Build the deterministic Pack 5 form inventory from parsed source forms
 * and saved live-audit snapshots. Pure: inputs are validated and detached,
 * never mutated, and no sparse form registry is consulted.
 * @param {{ forms: RoP5ParsedForm[], snapshots?: Array<{ file: string, data: unknown }> }} input
 * @param {{ sourceLabel?: string }} [opts]
 * @returns {RoP5FormInventory}
 */
export function buildRoP5FormInventory(input, opts = {}) {
  if (!isPlainObject(input)) fail('build input must be an object {forms, snapshots}');
  const { forms, snapshots = [] } = /** @type {Record<string, any>} */ (input);
  if (!Array.isArray(forms) || forms.length === 0) fail('forms must be a non-empty array of parsed forms');
  if (!Array.isArray(snapshots)) fail('snapshots must be an array of {file, data} entries');

  /** @type {Array<Record<string, any>>} */
  const states = [];
  const seenFormIds = new Set();
  for (const form of forms) {
    if (!isPlainObject(form) || !Number.isInteger(form.formId) || form.formId < 1) {
      fail('each form must be an object with an integer formId >= 1');
    }
    if (seenFormIds.has(form.formId)) fail(`duplicate form ${form.formId}`);
    seenFormIds.add(form.formId);
    if (!isPlainObject(form.header)) fail(`form ${form.formId}.header must be an object`);
    const headerRect = validateRect(
      { x: form.header.x, y: form.header.y, w: form.header.w, h: form.header.h },
      `form ${form.formId}.header`,
    );
    const { records, recByReg } = collectFormRecords(form);
    states.push({
      form,
      formId: form.formId,
      headerRect,
      records,
      recByReg,
      layouts: new Map(),
      unregisteredObserved: [],
    });
  }
  states.sort((a, b) => a.formId - b.formId);
  const stateById = new Map(states.map((state) => [state.formId, state]));

  const seenFiles = new Set();
  const wrappers = snapshots.map((entry, i) => {
    if (!isPlainObject(entry) || typeof entry.file !== 'string' || entry.file.length === 0) {
      fail(`snapshots[${i}].file must be a non-empty string`);
    }
    if (seenFiles.has(entry.file)) fail(`duplicate snapshot file label ${JSON.stringify(entry.file)}`);
    seenFiles.add(entry.file);
    return { file: entry.file, data: validateRoP5AuditSnapshot(entry.data, `snapshot ${entry.file}`) };
  }).sort((a, b) => compareStrings(a.file, b.file));

  /** @type {Map<number, { formId: number, nodes: Array<Record<string, unknown>>, files: Set<string> }>} */
  const unknownForms = new Map();
  /** @type {Map<string, { formId: number, regIndex: number, nodes: Array<Record<string, unknown>>, files: Set<string> }>} */
  const unknownRegs = new Map();
  /** @type {Array<Record<string, unknown>>} */
  const geometryCandidates = [];
  /** @type {Array<Record<string, unknown>>} */
  const snapshotIssues = [];
  /** @type {Array<Record<string, unknown>>} */
  const snapshotSummaries = [];
  let totalNodes = 0;
  let matchedNodes = 0;

  for (const { file, data } of wrappers) {
    totalNodes += data.nodes.length;
    snapshotSummaries.push({
      file,
      screen: data.screen,
      surface: { ...data.surface },
      stack: data.stack.map((/** @type {{ formId: number, screen: string }} */ e) => ({ ...e })),
      nodeCount: data.nodes.length,
      issueCount: data.issues.length,
      inputCount: data.inputCount,
      inputsPresent: data.inputsPresent,
      drawsPresent: data.drawsPresent,
      drawsCount: data.drawsCount,
      runtimeKeys: Object.keys(data.runtime).sort(compareStrings),
    });
    data.issues.forEach((/** @type {Record<string, unknown>} */ issue, index) => {
      snapshotIssues.push({
        snapshotFile: file,
        index,
        code: typeof issue.code === 'string' ? issue.code : null,
        key: typeof issue.key === 'string' ? issue.key : null,
        issue,
      });
    });
    for (const node of data.nodes) {
      const state = stateById.get(node.formId);
      if (!state) {
        const group = unknownForms.get(node.formId) ?? { formId: node.formId, nodes: [], files: new Set() };
        group.nodes.push(unknownNodeEntry(node, file));
        group.files.add(file);
        unknownForms.set(node.formId, group);
        continue;
      }
      if (node.regIndex === null) {
        state.unregisteredObserved.push(unknownNodeEntry(node, file));
        continue;
      }
      const rec = state.recByReg.get(node.regIndex);
      if (!rec) {
        const groupKey = `${node.formId}:${node.regIndex}`;
        const group = unknownRegs.get(groupKey)
          ?? { formId: node.formId, regIndex: node.regIndex, nodes: [], files: new Set() };
        group.nodes.push(unknownNodeEntry(node, file));
        group.files.add(file);
        unknownRegs.set(groupKey, group);
        continue;
      }
      matchedNodes += 1;
      const geometry = geometryFor(state, rec, node, data.surface);
      rec.observations.push({
        snapshotFile: file,
        key: node.key,
        name: node.name,
        kind: node.kind,
        visible: node.visible,
        touchable: node.touchable,
        source: node.source,
        z: node.z,
        rect: { ...node.rect },
        clip: node.clip ? { ...node.clip } : null,
        geometry,
      });
      if (node.visible) rec.observedCount += 1;
      else rec.hiddenCount += 1;
      if (geometry.candidate) {
        geometryCandidates.push({
          formId: node.formId,
          regIndex: node.regIndex,
          snapshotFile: file,
          key: node.key,
          name: node.name,
          sourceFile: `public/assets5/blobs/gameui.png/1_${node.formId - 1}.bin`,
          nodeSource: node.source,
          expectedRect: geometry.expectedRect,
          liveRect: { ...node.rect },
          delta: geometry.delta,
          reasons: geometry.reasons,
          surface: { ...data.surface },
        });
      }
    }
  }

  geometryCandidates.sort((a, b) => (/** @type {number} */ (a.formId) - /** @type {number} */ (b.formId))
    || (/** @type {number} */ (a.regIndex) - /** @type {number} */ (b.regIndex))
    || compareStrings(`${String(a.snapshotFile)}\u0000${String(a.key)}`, `${String(b.snapshotFile)}\u0000${String(b.key)}`));

  let controlCount = 0;
  let registeredControlCount = 0;
  let observedControlCount = 0;
  let hiddenControlCount = 0;
  let unobservedControlCount = 0;
  let unregisteredObservedNodeCount = 0;

  const formsOut = states.map((state) => {
    const form = state.form;
    let observed = 0;
    let hidden = 0;
    let unobserved = 0;
    let formCandidates = 0;
    const controls = state.records.map((/** @type {Record<string, any>} */ rec) => {
      const control = rec.control;
      const status = rec.regIndex === null || rec.observations.length === 0
        ? 'unobserved'
        : rec.observedCount > 0 ? 'observed' : 'hidden';
      if (rec.regIndex !== null) {
        if (status === 'observed') observed += 1;
        else if (status === 'hidden') hidden += 1;
        else unobserved += 1;
      }
      formCandidates += rec.observations.filter(
        (/** @type {Record<string, any>} */ o) => o.geometry.candidate,
      ).length;
      const idWord = Number.isInteger(control.idWord) ? (control.idWord >>> 0) : null;
      return {
        regIndex: rec.regIndex,
        registered: rec.regIndex !== null,
        kind: control.kind,
        kindName: typeof control.kindName === 'string' ? control.kindName : null,
        depth: rec.depth,
        parentRegIndex: rec.parent ? rec.parent.regIndex : null,
        offset: Number.isInteger(control.offset) ? control.offset : null,
        idWord,
        id16: Number.isInteger(control.id16) ? control.id16 : null,
        authoredRect: { x: control.x, y: control.y, w: control.w, h: control.h },
        sourceHidden: idWord !== null && (idWord & ROP5_ID_HIDDEN) !== 0,
        sourceTouchable: idWord !== null && (idWord & ROP5_ID_TOUCHABLE_MASK) === ROP5_ID_SELF_HIT,
        observation: status,
        observationCounts: {
          observed: rec.observedCount,
          hidden: rec.hiddenCount,
          total: rec.observations.length,
        },
        observations: rec.observations,
      };
    });
    controlCount += state.records.length;
    registeredControlCount += state.recByReg.size;
    observedControlCount += observed;
    hiddenControlCount += hidden;
    unobservedControlCount += unobserved;
    const unregisteredObserved = sortNodeEntries(state.unregisteredObserved);
    unregisteredObservedNodeCount += unregisteredObserved.length;
    return {
      formId: state.formId,
      sourceFile: `public/assets5/blobs/gameui.png/1_${state.formId - 1}.bin`,
      header: {
        ...state.headerRect,
        idWord: Number.isInteger(form.header.idWord) ? (form.header.idWord >>> 0) : null,
        id16: Number.isInteger(form.header.id16) ? form.header.id16 : null,
        count: Number.isInteger(form.header.count) && form.header.count >= 0
          ? form.header.count
          : form.children.length,
      },
      counts: {
        controls: state.records.length,
        registered: state.recByReg.size,
        unregistered: state.records.length - state.recByReg.size,
        observed,
        hidden,
        unobserved,
        unregisteredObservedNodes: unregisteredObserved.length,
        geometryCandidates: formCandidates,
      },
      controls,
      unregisteredObservedNodes: unregisteredObserved,
    };
  });

  const unknownFormGroups = [...unknownForms.values()]
    .sort((a, b) => a.formId - b.formId)
    .map((group) => ({
      formId: group.formId,
      nodeCount: group.nodes.length,
      snapshotFiles: [...group.files].sort(compareStrings),
      nodes: sortNodeEntries(group.nodes),
    }));
  const unknownRegGroups = [...unknownRegs.values()]
    .sort((a, b) => (a.formId - b.formId) || (a.regIndex - b.regIndex))
    .map((group) => ({
      formId: group.formId,
      regIndex: group.regIndex,
      nodeCount: group.nodes.length,
      snapshotFiles: [...group.files].sort(compareStrings),
      nodes: sortNodeEntries(group.nodes),
    }));
  const unknownFormNodeCount = unknownFormGroups.reduce((sum, g) => sum + g.nodeCount, 0);
  const unknownRegNodeCount = unknownRegGroups.reduce((sum, g) => sum + g.nodeCount, 0);

  return {
    format: ROP5_FORM_INVENTORY_FORMAT,
    pack: 5,
    source: {
      container: opts.sourceLabel ?? ROP5_FORM_INVENTORY_SOURCE,
      infoFile: 'public/assets5/blobs/gameui.png/0.bin',
      formFilePattern: 'public/assets5/blobs/gameui.png/1_<formId-1>.bin',
      parser: 'parseRoP5Forms (src/packs/rop5/ui/forms.js)',
      expectedFormCount: ROP5_FORM_INVENTORY_FORM_COUNT,
    },
    snapshotContract: {
      version: SNAPSHOT_VERSION,
      coordinateSpace: 'design coordinates as emitted in node rect/clip; expected rects are absolute anchored-layout rects at the snapshot surface',
      nodeKey: 'formId + regIndex (regIndex null = unregistered live node, preserved separately, never guessed onto a source control)',
    },
    semantics: [
      'observed: a matched live node was visible in at least one saved snapshot',
      'hidden: matched live nodes exist but every one was invisible',
      'unobserved: no saved snapshot contained the node; absence of evidence only, never a bug or candidate',
      'geometryCandidates are review candidates, not proven defects; dynamically placed controls can legitimately differ from the anchored rest layout',
    ],
    counts: {
      formCount: states.length,
      controlCount,
      registeredControlCount,
      unregisteredControlCount: controlCount - registeredControlCount,
      snapshotCount: wrappers.length,
      snapshotNodeCount: totalNodes,
      matchedNodeCount: matchedNodes,
      observedControlCount,
      hiddenControlCount,
      unobservedControlCount,
      unregisteredObservedNodeCount,
      unknownFormCount: unknownFormGroups.length,
      unknownFormNodeCount,
      unknownRegCount: unknownRegGroups.length,
      unknownRegNodeCount,
      geometryCandidateCount: geometryCandidates.length,
      snapshotIssueCount: snapshotIssues.length,
    },
    snapshots: snapshotSummaries,
    forms: formsOut,
    unknown: {
      forms: unknownFormGroups,
      regs: unknownRegGroups,
      unregisteredNodeCount: unregisteredObservedNodeCount,
    },
    geometryCandidates,
    snapshotIssues,
  };
}

/**
 * Parse CLI arguments for the inventory tool.
 * @param {string[]} argv arguments after the script name.
 * @returns {{ out: string | null, snapshots: string | null, help: boolean }}
 */
export function parseRoP5FormInventoryArgs(argv) {
  /** @type {{ out: string | null, snapshots: string | null, help: boolean }} */
  const opts = { out: null, snapshots: null, help: false };
  const seen = new Set();
  const takeValue = (/** @type {string} */ flag, /** @type {string[] | undefined} */ inline, /** @type {number} */ i) => {
    if (seen.has(flag)) fail(`${flag} may only be given once`);
    seen.add(flag);
    const value = inline ? inline[0] : argv[i + 1];
    if (value === undefined || value.length === 0 || (inline === undefined && value.startsWith('--'))) {
      fail(`${flag} requires a non-empty path value`);
    }
    return value;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--out') {
      opts.out = takeValue('--out', undefined, i);
      i += 1;
    } else if (arg.startsWith('--out=')) {
      opts.out = takeValue('--out', [arg.slice('--out='.length)], i);
    } else if (arg === '--snapshots') {
      opts.snapshots = takeValue('--snapshots', undefined, i);
      i += 1;
    } else if (arg.startsWith('--snapshots=')) {
      opts.snapshots = takeValue('--snapshots', [arg.slice('--snapshots='.length)], i);
    } else {
      fail(`unknown argument: ${arg} (see --help)`);
    }
  }
  return opts;
}

/**
 * Read and parse every top-level `*.json` snapshot file in a directory,
 * sorted by file name. Rejects a missing/non-directory path, a directory
 * with no JSON files, and empty or unparseable files.
 * @param {string} dir snapshots directory.
 * @returns {Array<{ file: string, data: unknown }>}
 */
export function readRoP5AuditSnapshots(dir) {
  const absDir = path.resolve(dir);
  /** @type {fs.Stats} */
  let stat;
  try {
    stat = fs.statSync(absDir);
  } catch (error) {
    fail(`cannot read snapshots directory ${dir}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!stat.isDirectory()) fail(`snapshots path ${dir} is not a directory`);
  const names = fs.readdirSync(absDir)
    .filter((name) => name.endsWith('.json'))
    .filter((name) => {
      try {
        return fs.statSync(path.join(absDir, name)).isFile();
      } catch {
        fail(`cannot stat snapshot file ${name} in ${dir}`);
      }
    })
    .sort(compareStrings);
  if (names.length === 0) fail(`snapshots directory ${dir} contains no *.json files`);
  return names.map((name) => {
    const text = fs.readFileSync(path.join(absDir, name), 'utf8');
    if (text.trim().length === 0) fail(`snapshot file ${name} is empty`);
    try {
      return { file: name, data: JSON.parse(text) };
    } catch (error) {
      fail(`snapshot file ${name} is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
    }
  });
}

/**
 * @param {string} filePath
 * @param {string} label
 * @returns {Uint8Array}
 */
function readBytesChecked(filePath, label) {
  /** @type {Buffer} */
  let buf;
  try {
    buf = fs.readFileSync(filePath);
  } catch (error) {
    fail(`cannot read ${label}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (buf.length === 0) fail(`${label} is empty`);
  return new Uint8Array(buf);
}

/**
 * Load and parse all 76 Pack 5 forms from the staged gameui blobs under
 * `<assetsDir>/blobs/gameui.png` (`0.bin` info plus `1_0.bin`..`1_75.bin`)
 * with the existing `parseRoP5Forms` parser.
 * @param {string} [assetsDir] directory containing `blobs/` (default: the
 *   repository's `public/assets5`).
 * @returns {RoP5ParsedForm[]}
 */
export function loadRoP5GameuiForms(assetsDir = DEFAULT_ASSETS_DIR) {
  const gameuiDir = path.join(assetsDir, 'blobs', 'gameui.png');
  const info = readBytesChecked(path.join(gameuiDir, '0.bin'), 'gameui info blob blobs/gameui.png/0.bin');
  if (info.length < 4) fail(`gameui info blob is ${info.length} bytes (< 4 for the form count)`);
  const claimed = new DataView(info.buffer, info.byteOffset, info.byteLength).getUint32(0, true);
  if (claimed !== ROP5_FORM_INVENTORY_FORM_COUNT) {
    fail(`gameui info claims ${claimed} forms, expected ${ROP5_FORM_INVENTORY_FORM_COUNT}`);
  }
  /** @type {Uint8Array[]} */
  const blobs = [];
  /** @type {string[]} */
  const missing = [];
  for (let i = 0; i < ROP5_FORM_INVENTORY_FORM_COUNT; i += 1) {
    const filePath = path.join(gameuiDir, `1_${i}.bin`);
    if (!fs.existsSync(filePath)) {
      missing.push(`1_${i}.bin`);
      blobs.push(new Uint8Array(0));
      continue;
    }
    blobs.push(readBytesChecked(filePath, `gameui form blob blobs/gameui.png/1_${i}.bin`));
  }
  if (missing.length > 0) fail(`missing gameui form blobs: ${missing.join(', ')}`);
  try {
    return parseRoP5Forms(info, blobs).forms;
  } catch (error) {
    fail(`cannot parse gameui forms: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Run the inventory CLI. With `--out`, writes the JSON inventory to that
 * path (parent directories are created); without it, writes to stdout.
 * @param {string[]} [argv] arguments after the script name.
 * @returns {{ code: number, help: boolean, inventory: RoP5FormInventory | null, out: string | null }}
 */
export function runRoP5FormInventory(argv = process.argv.slice(2)) {
  const opts = parseRoP5FormInventoryArgs(argv);
  if (opts.help) {
    process.stdout.write(`${ROP5_FORM_INVENTORY_USAGE}\n`);
    return { code: 0, help: true, inventory: null, out: null };
  }
  const snapshots = opts.snapshots === null ? [] : readRoP5AuditSnapshots(opts.snapshots);
  const inventory = buildRoP5FormInventory({ forms: loadRoP5GameuiForms(), snapshots });
  const json = `${JSON.stringify(inventory, null, 2)}\n`;
  let out = null;
  if (opts.out !== null) {
    out = path.resolve(opts.out);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, json, 'utf8');
  } else {
    process.stdout.write(json);
  }
  return { code: 0, help: false, inventory, out };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  try {
    const { code } = runRoP5FormInventory(process.argv.slice(2));
    process.exitCode = code;
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 2;
  }
}
