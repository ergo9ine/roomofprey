// @ts-check
/**
 * Pack 6 form layout and hit audit against a native generic form reference.
 *
 * The reference document uses format rop6-form-reference-v1 with variant
 * theater or original and a 1280 by 768 surface. It must carry every form
 * id from 1 to 56 exactly once. Layout rows must form a valid preorder
 * forest with the native child counts and native registration sequence.
 * Hit rows must match the probe set recomputed from the native layout
 * rows exactly in sorted x then y order with no missing or extra points.
 * Any missing or malformed reference data stops the audit with an error.
 *
 * The web side reads the shipped gameui blobs under public/assets6 by
 * default. Each blob is parsed with the production form parser. The
 * anchored layout comes from rop6AdjustFormTree and rop6CloneFormAdjusted.
 * Layout comparison covers depth and kind and id16 and idWord and x and y
 * and w and h and regIndex and childCount for every row. The retained
 * form tree built by createRop6FormTree supplies names and effective
 * visibility and its own layout rows.
 *
 * Every recomputed probe runs through production formHitAt on the
 * anchored clone and through tree.hitTest on the retained tree. A native
 * form target of minus two maps to null for the tree only because the
 * tree returns a node or null. Layout counts count mismatched rows.
 * Hit counts count mismatched points. Tree counts add tree layout rows
 * and tree hit points. All mismatches are counted while the per form
 * samples keep at most twenty entries for each mismatch type.
 *
 * Sprite parts come from the retained tree visible sprite ops. Each set
 * is loaded once per audit run from the sprite container and planned
 * with the production frame planner. Web parts are compared with the
 * native sprite ops in order by set and data and cut and image and
 * clip. Sprite counts include missing and extra parts and any sprite
 * mismatch makes the report not ok.
 *
 * Usage runs as a CLI with a reference path and an output path and an
 * optional assets directory. The report is always written when the index
 * completes. The CLI exit code is one when any mismatch was counted and
 * two when the audit could not complete.
 * @module rop6_form_audit
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseRoP6Form,
  ROP6_FORM_MAP,
  ROP6_ID_HIDDEN,
  ROP6_ID_SELF_HIT,
} from '../../src/packs/rop6/ui/forms.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from '../../src/packs/rop6/ui/summary.js';
import { formHitAt, isTouchable } from '../../src/packs/rop6/ui/hittest.js';
import { createRop6FormTree } from '../../src/packs/rop6/ui/form-tree.js';
import { parseRoP6SpriteSet } from '../../src/packs/rop6/render/sprite.js';
import { planRoP6Frame } from '../../src/packs/rop6/render/frame.js';

export const ROP6_FORM_AUDIT_FORMAT = 'rop6-form-audit-v1';
export const ROP6_FORM_AUDIT_USAGE = [
  'Pack 6 form audit (native reference vs production web layout and hits)',
  'Usage',
  '  node tools/diff-harness/rop6_form_audit.mjs --reference <path> --out <path> [--assets-dir <path>]',
  '  node tools/diff-harness/rop6_form_audit.mjs --help',
  'Options',
  '  --reference <path>   Native rop6-form-reference-v1 JSON document',
  '  --out <path>         Write the rop6-form-audit-v1 JSON report to this path',
  '  --assets-dir <path>  Assets root holding blobs/gameui.png (default public/assets6 under the repo root)',
  '  --help, -h           Show this help',
].join('\n');

const REFERENCE_FORMAT = 'rop6-form-reference-v1';
const SURFACE_WIDTH = 1280;
const SURFACE_HEIGHT = 768;
const EXPECTED_FORM_COUNT = 56;
const SAMPLE_LIMIT = 20;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, '..', '..');
const DEFAULT_ASSETS_DIR = path.join(REPO_ROOT, 'public', 'assets6');
const CONTAINER_KINDS = new Set([9, 10, 15, 18]);
const LAYOUT_FIELDS = Object.freeze([
  'depth', 'kind', 'id16', 'idWord', 'x', 'y', 'w', 'h', 'regIndex', 'childCount',
]);
const TREE_LAYOUT_FIELDS = Object.freeze([
  'depth', 'kind', 'idWord', 'x', 'y', 'w', 'h', 'regIndex', 'childCount',
]);
const SPRITE_IDENTITY_FIELDS = Object.freeze(['setNo', 'dataIdx', 'cutIdx', 'imgNo']);
const FORM_MAP_BY_ID = new Map(ROP6_FORM_MAP.map((row) => [row.formId, row]));

/** @param {string} message @returns {never} */
function fail(message) {
  throw new Error(`rop6_form_audit - ${message}`);
}

/** @param {unknown} value @returns {boolean} */
function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * @param {unknown} value
 * @param {string} label
 * @returns {Record<string, unknown>}
 */
function requirePlainObject(value, label) {
  if (!isPlainObject(value)) fail(`${label} must be an object`);
  return /** @type {Record<string, unknown>} */ (value);
}

/** @param {unknown} value @returns {string} */
function showValue(value) {
  if (typeof value === 'string') return JSON.stringify(value);
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return String(value);
}

/**
 * @param {unknown} value
 * @param {string} label
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
function requireIntegerInRange(value, label, min, max) {
  if (!Number.isInteger(value) || /** @type {number} */ (value) < min || /** @type {number} */ (value) > max) {
    fail(`${label} must be an integer from ${min} to ${max} and got ${showValue(value)}`);
  }
  return /** @type {number} */ (value);
}

/**
 * @param {unknown} value
 * @param {string} label
 * @returns {number}
 */
function requireSafeInteger(value, label) {
  if (!Number.isSafeInteger(value)) {
    fail(`${label} must be a safe integer and got ${showValue(value)}`);
  }
  return /** @type {number} */ (value);
}

/** @param {unknown} err @returns {string} */
function errorText(err) {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Compute the native probe set from native layout rows.
 * @param {object[]} rows native layout rows.
 * @returns {{x: number, y: number}[]} sorted unique in bounds probes.
 */
function computeProbePoints(rows) {
  const points = new Map();
  const add = (x, y) => {
    if (x < 0 || x >= SURFACE_WIDTH || y < 0 || y >= SURFACE_HEIGHT) return;
    const key = `${x},${y}`;
    if (!points.has(key)) points.set(key, { x, y });
  };
  add(0, 0);
  add(SURFACE_WIDTH - 1, 0);
  add(0, SURFACE_HEIGHT - 1);
  add(SURFACE_WIDTH - 1, SURFACE_HEIGHT - 1);
  add(Math.floor(SURFACE_WIDTH / 2), Math.floor(SURFACE_HEIGHT / 2));
  for (const row of rows) {
    const cx = row.x + Math.floor(row.w / 2);
    const cy = row.y + Math.floor(row.h / 2);
    add(cx, cy);
    if ((row.idWord & ROP6_ID_SELF_HIT) !== 0) {
      add(row.x - 1, cy);
      add(row.x, cy);
      add(row.x + row.w - 1, cy);
      add(row.x + row.w, cy);
      add(cx, row.y - 1);
      add(cx, row.y);
      add(cx, row.y + row.h - 1);
      add(cx, row.y + row.h);
    }
  }
  return [...points.values()].sort((a, b) => (a.x - b.x) || (a.y - b.y));
}

/**
 * Validate the native preorder forest encoded by depth and childCount.
 * @param {object[]} rows native layout rows.
 * @param {number} formId form id for diagnostics.
 */
function validateLayoutTree(rows, formId) {
  const stack = [];
  const closeFrame = (frame) => {
    if (frame.seen !== frame.childCount) {
      fail(
        `form ${formId} layout node at depth ${frame.depth} `
        + `has childCount ${frame.childCount} but ${frame.seen} children in the row sequence`,
      );
    }
  };
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (row.depth > 512) fail(`form ${formId} layout row ${i} depth ${row.depth} exceeds the native guard`);
    while (stack.length > 0 && stack[stack.length - 1].depth >= row.depth) {
      closeFrame(stack.pop());
    }
    if (row.depth > 0) {
      const parent = stack[stack.length - 1];
      if (!parent || parent.depth !== row.depth - 1) {
        fail(`form ${formId} layout row ${i} depth ${row.depth} has no parent row at depth ${row.depth - 1}`);
      }
      parent.seen += 1;
      if (parent.seen > parent.childCount) {
        fail(`form ${formId} layout row ${i} exceeds the childCount ${parent.childCount} of its parent`);
      }
    }
    stack.push({ depth: row.depth, childCount: row.childCount, seen: 0 });
  }
  while (stack.length > 0) closeFrame(stack.pop());
}

/**
 * Validate one native layout row.
 * @param {unknown} value candidate row.
 * @param {number} formId form id for diagnostics.
 * @param {number} index row index for diagnostics.
 * @returns {object} the validated row.
 */
function validateLayoutRow(value, formId, index) {
  const label = `form ${formId} layout row ${index}`;
  const row = requirePlainObject(value, label);
  requireIntegerInRange(row.depth, `${label} depth`, 0, 100000);
  const kind = requireIntegerInRange(row.kind, `${label} kind`, 0, 255);
  requireIntegerInRange(row.id16, `${label} id16`, 0, 65535);
  requireIntegerInRange(row.idWord, `${label} idWord`, 0, 4294967295);
  requireSafeInteger(row.x, `${label} x`);
  requireSafeInteger(row.y, `${label} y`);
  requireSafeInteger(row.w, `${label} w`);
  requireSafeInteger(row.h, `${label} h`);
  if (row.regIndex !== null) requireIntegerInRange(row.regIndex, `${label} regIndex`, 0, 1000000);
  requireIntegerInRange(row.childCount, `${label} childCount`, 0, 100000);
  if (!CONTAINER_KINDS.has(kind) && row.childCount !== 0) {
    fail(`${label} kind ${kind} is not a native container kind and must have childCount 0`);
  }
  return row;
}

/**
 * Validate native layout rows and the registration sequence.
 * @param {unknown} value candidate layout array.
 * @param {number} formId form id for diagnostics.
 * @returns {object[]} the validated rows.
 */
function validateLayoutRows(value, formId) {
  if (!Array.isArray(value)) fail(`form ${formId} layout must be an array`);
  const rows = value.map((row, index) => validateLayoutRow(row, formId, index));
  validateLayoutTree(rows, formId);
  let expectedReg = 0;
  for (let i = 0; i < rows.length; i += 1) {
    if (rows[i].regIndex !== null) {
      if (rows[i].regIndex !== expectedReg) {
        fail(
          `form ${formId} layout row ${i} regIndex ${rows[i].regIndex} breaks the `
          + `preorder registration sequence at ${expectedReg}`,
        );
      }
      expectedReg += 1;
    }
  }
  return rows;
}

/**
 * Validate native hits against the probe set recomputed from native rows.
 * @param {unknown} value candidate hits array.
 * @param {object[]} rows native layout rows.
 * @param {number} formId form id for diagnostics.
 * @returns {{points: {x: number, y: number}[], hits: object[]}} validated hits and probes.
 */
function validateHits(value, rows, formId) {
  if (!Array.isArray(value)) fail(`form ${formId} hits must be an array`);
  const points = computeProbePoints(rows);
  if (value.length !== points.length) {
    fail(
      `form ${formId} hits are incomplete or contain extra points - `
      + `the recomputed probe set has ${points.length} points and the reference has ${value.length}`,
    );
  }
  const hits = value.map((candidate, index) => {
    const label = `form ${formId} hit ${index}`;
    const hit = requirePlainObject(candidate, label);
    const x = requireIntegerInRange(hit.x, `${label} x`, 0, SURFACE_WIDTH - 1);
    const y = requireIntegerInRange(hit.y, `${label} y`, 0, SURFACE_HEIGHT - 1);
    const target = requireSafeInteger(hit.target, `${label} target`);
    if (target < -2 || target >= rows.length) {
      fail(`${label} target ${target} is invalid for a layout with ${rows.length} rows`);
    }
    if (x !== points[index].x || y !== points[index].y) {
      fail(
        `${label} point ${x},${y} breaks the sorted recomputed probe set at `
        + `${points[index].x},${points[index].y} sorted by x then y`,
      );
    }
    return hit;
  });
  return { points, hits };
}

/**
 * Validate native sprite ops for one form.
 * @param {unknown} value candidate ops array.
 * @param {number} formId form id for diagnostics.
 * @returns {object[]} validated sprite ops with integer clips.
 */
function validateSpriteOps(value, formId) {
  if (!Array.isArray(value)) fail(`form ${formId} ops must be an array`);
  return value.map((candidate, index) => {
    const label = `form ${formId} ops ${index}`;
    const op = requirePlainObject(candidate, label);
    if (op.kind !== 'sprite') fail(`${label} kind must be sprite and got ${showValue(op.kind)}`);
    const opFormId = requireIntegerInRange(op.formId, `${label} formId`, 1, 56);
    if (opFormId !== formId) fail(`${label} formId ${opFormId} does not match form ${formId}`);
    const identity = {};
    for (const field of SPRITE_IDENTITY_FIELDS) {
      identity[field] = requireIntegerInRange(op[field], `${label} ${field}`, 0, 2147483647);
    }
    if (!Array.isArray(op.clip) || op.clip.length !== 4) {
      fail(`${label} clip must have 4 integer entries`);
    }
    const clip = op.clip.map((entry, clipIndex) => (
      requireSafeInteger(entry, `${label} clip ${clipIndex}`)
    ));
    return { kind: 'sprite', formId, ...identity, clip };
  });
}

/**
 * Validate the whole native reference document.
 * @param {unknown} reference candidate reference document.
 * @returns {object} validated reference views sorted by form id.
 */
function validateReference(reference) {
  const doc = requirePlainObject(reference, 'reference');
  if (doc.format !== REFERENCE_FORMAT) {
    fail(`reference format must be ${REFERENCE_FORMAT} and got ${showValue(doc.format)}`);
  }
  if (doc.variant !== 'theater' && doc.variant !== 'original') {
    fail(`reference variant must be theater or original and got ${showValue(doc.variant)}`);
  }
  const surface = requirePlainObject(doc.surface, 'reference surface');
  if (surface.width !== SURFACE_WIDTH || surface.height !== SURFACE_HEIGHT) {
    fail(
      `reference surface must be ${SURFACE_WIDTH} by ${SURFACE_HEIGHT} and got `
      + `${showValue(surface.width)} by ${showValue(surface.height)}`,
    );
  }
  if (!Array.isArray(doc.forms)) fail('reference forms must be an array');
  if (doc.forms.length !== EXPECTED_FORM_COUNT) {
    fail(
      `reference is incomplete - all ${EXPECTED_FORM_COUNT} forms are required and got ${doc.forms.length}`,
    );
  }
  const seen = new Set();
  const forms = doc.forms.map((candidate, entryIndex) => {
    const entry = requirePlainObject(candidate, `reference forms entry ${entryIndex}`);
    const formId = requireIntegerInRange(entry.formId, `reference forms entry ${entryIndex} formId`, 1, 56);
    if (seen.has(formId)) fail(`reference repeats form id ${formId}`);
    seen.add(formId);
    const layout = validateLayoutRows(entry.layout, formId);
    const ops = validateSpriteOps(entry.ops, formId);
    const { points, hits } = validateHits(entry.hits, layout, formId);
    return { formId, layout, hits, points, ops };
  });
  const missing = [];
  for (let formId = 1; formId <= EXPECTED_FORM_COUNT; formId += 1) {
    if (!seen.has(formId)) missing.push(formId);
  }
  if (missing.length > 0) fail(`reference is incomplete - missing form ids ${missing.join(',')}`);
  forms.sort((a, b) => a.formId - b.formId);
  return {
    variant: doc.variant,
    surface: { width: SURFACE_WIDTH, height: SURFACE_HEIGHT },
    forms,
  };
}

/**
 * Resolve the assets directory for blob reads.
 * @param {unknown} assetsDir caller supplied assets directory.
 * @returns {string} absolute assets directory.
 */
function resolveAssetsDir(assetsDir) {
  if (assetsDir === undefined) return DEFAULT_ASSETS_DIR;
  if (typeof assetsDir !== 'string' || assetsDir.trim().length === 0) {
    fail(`assetsDir must be a non empty path and got ${showValue(assetsDir)}`);
  }
  return path.resolve(assetsDir);
}

/**
 * Read one shipped blob file as a plain Uint8Array copy.
 * @param {string} filePath blob file path.
 * @param {string} label diagnostic blob label.
 * @returns {Uint8Array} blob bytes.
 */
function readBlobFile(filePath, label) {
  let bytes;
  try {
    bytes = fs.readFileSync(filePath);
  } catch (err) {
    const code = err && typeof err === 'object' && typeof err.code === 'string' ? err.code : 'read-error';
    fail(`missing or unreadable ${label} at ${filePath} with code ${code}`);
  }
  if (!bytes || bytes.length === 0) fail(`${label} at ${filePath} is empty`);
  return new Uint8Array(bytes);
}

/**
 * Read one shipped gameui blob.
 * @param {string} assetsDir assets root.
 * @param {string} name blob file name under blobs/gameui.png.
 * @returns {Uint8Array} blob bytes.
 */
function readGameuiBlob(assetsDir, name) {
  return readBlobFile(
    path.join(assetsDir, 'blobs', 'gameui.png', name),
    `gameui blob ${name}`,
  );
}

/**
 * Load and cache one parsed sprite set for this audit run.
 * @param {object} context assets directory and sprite set cache.
 * @param {number} set sprite set number.
 * @returns {object} parsed sprite set.
 */
function loadSpriteSet(context, set) {
  if (context.spriteSets.has(set)) return context.spriteSets.get(set);
  const name = `1_${set}.bin`;
  const bytes = readBlobFile(
    path.join(context.assetsDir, 'blobs', 'sprite.png', name),
    `sprite blob ${name}`,
  );
  let parsed;
  try {
    parsed = parseRoP6SpriteSet(bytes, set);
  } catch (err) {
    throw new Error(`sprite set ${set} could not be parsed - ${errorText(err)}`);
  }
  context.spriteSets.set(set, parsed);
  return parsed;
}

/**
 * Collect web sprite parts from the retained tree for one form.
 * @param {object} web web build state.
 * @param {object} context assets directory and sprite set cache.
 * @returns {object} collected parts and any collection error.
 */
function collectWebSpriteParts(web, context) {
  const parts = [];
  let error = null;
  try {
    if (!web.tree) throw web.treeBuildError ?? new Error('web form tree was not built');
    for (const op of web.tree.collectVisibleSprites()) {
      loadSpriteSet(context, op.set);
      const plan = planRoP6Frame({
        slots: [{ set: op.set, data: op.data }],
        cutIdx: op.cutIdx,
        sets: context.spriteSets,
        dims: undefined,
        x: op.rect.x,
        y: op.rect.y,
      });
      if (!plan || !plan.frame || !Array.isArray(plan.frame.parts)) continue;
      for (const part of plan.frame.parts) {
        parts.push({
          setNo: op.set,
          dataIdx: op.data,
          cutIdx: op.cutIdx,
          imgNo: part.image,
          clip: [op.clip.x, op.clip.y, op.clip.w, op.clip.h],
        });
      }
    }
  } catch (err) {
    error = err;
  }
  return { parts, error };
}

/** @param {object} op validated native sprite op. @returns {object} comparable sprite part. */
function spritePartOf(op) {
  return { setNo: op.setNo, dataIdx: op.dataIdx, cutIdx: op.cutIdx, imgNo: op.imgNo, clip: [...op.clip] };
}

/** @param {number[]} a first clip. @param {number[]} b second clip. @returns {boolean} clip equality. */
function sameClip(a, b) {
  return a.length === b.length && a.every((entry, index) => entry === b[index]);
}

/**
 * Count ordered sprite part mismatches including missing and extra parts.
 * @param {object[]} expectedOps validated native sprite ops.
 * @param {object} collected collected web sprite parts.
 * @param {object} collector per form sample collector.
 * @returns {number} mismatched part count.
 */
function countSpriteMismatches(expectedOps, collected, collector) {
  const actualParts = collected.parts;
  let mismatches = 0;
  const shared = Math.min(expectedOps.length, actualParts.length);
  for (let i = 0; i < shared; i += 1) {
    const expected = spritePartOf(expectedOps[i]);
    const actual = actualParts[i];
    let partMismatch = false;
    for (const field of SPRITE_IDENTITY_FIELDS) {
      if (expected[field] !== actual[field]) {
        partMismatch = true;
        collector.addSample({
          type: 'sprite', index: i, field, expected: expected[field], actual: actual[field] ?? null,
        });
      }
    }
    if (!sameClip(expected.clip, actual.clip)) {
      partMismatch = true;
      collector.addSample({
        type: 'sprite', index: i, field: 'clip', expected: expected.clip, actual: [...actual.clip],
      });
    }
    if (partMismatch) mismatches += 1;
  }
  for (let i = shared; i < expectedOps.length; i += 1) {
    mismatches += 1;
    collector.addSample({
      type: 'sprite', index: i, field: 'part', expected: spritePartOf(expectedOps[i]), actual: null,
    });
  }
  for (let i = shared; i < actualParts.length; i += 1) {
    mismatches += 1;
    collector.addSample({
      type: 'sprite',
      index: i,
      field: 'part',
      expected: null,
      actual: { ...actualParts[i], clip: [...actualParts[i].clip] },
    });
  }
  if (collected.error) {
    collector.addSample({
      type: 'sprite',
      index: actualParts.length,
      field: 'error',
      expected: null,
      actual: null,
      error: errorText(collected.error),
    });
  }
  return mismatches;
}

/** @returns {{samples: object[], addSample: Function}} bounded per form sample collector. */
function makeSampleCollector() {
  const samples = [];
  const counts = new Map();
  const addSample = (entry) => {
    const seenCount = counts.get(entry.type) ?? 0;
    counts.set(entry.type, seenCount + 1);
    if (seenCount < SAMPLE_LIMIT) samples.push(entry);
  };
  return { samples, addSample };
}

/**
 * Collect registration indexes in preorder from a parsed form.
 * @param {object[]} children parsed top level controls.
 * @returns {(number | null)[]} preorder registration indexes.
 */
function collectRegisteredIndexes(children) {
  const rows = [];
  let next = 0;
  const walk = (nodes) => {
    for (const node of nodes) {
      if (node.registered) {
        rows.push(next);
        next += 1;
      } else {
        rows.push(null);
      }
      walk(node.children ?? []);
    }
  };
  walk(children ?? []);
  return rows;
}

/**
 * Flatten the anchored clone in preorder with absolute adjusted rects.
 * @param {object[]} children anchored clone top level controls.
 * @returns {object} preorder rows and a control identity index map.
 */
function collectAdjustedRows(children) {
  const rows = [];
  const indexByControl = new Map();
  const walk = (nodes, depth, parentX, parentY, ancestorHidden) => {
    for (const node of nodes) {
      const x = parentX + (node.runtimeX ?? node.x);
      const y = parentY + (node.runtimeY ?? node.y);
      const hidden = ancestorHidden || (((node.idWord >>> 0) & ROP6_ID_HIDDEN) !== 0);
      indexByControl.set(node, rows.length);
      rows.push({
        depth,
        kind: node.kind,
        id16: node.id16,
        idWord: node.idWord >>> 0,
        x,
        y,
        w: node.runtimeW ?? node.w,
        h: node.runtimeH ?? node.h,
        childCount: (node.children ?? []).length,
        offset: node.offset,
        visible: !hidden,
        touchable: isTouchable(node),
      });
      walk(node.children ?? [], depth + 1, x, y, hidden);
    }
  };
  walk(children ?? [], 0, 0, 0, false);
  return { rows, indexByControl };
}

/**
 * Flatten a retained tree snapshot in preorder with absolute rects.
 * @param {object[]} roots snapshot root nodes.
 * @returns {object[]} preorder tree rows.
 */
function collectTreeRows(roots) {
  const rows = [];
  const walk = (nodes, depth) => {
    for (const node of nodes) {
      rows.push({
        depth,
        kind: node.kind,
        idWord: node.idWord >>> 0,
        x: node.rect.x,
        y: node.rect.y,
        w: node.rect.w,
        h: node.rect.h,
        regIndex: node.regIndex ?? null,
        childCount: (node.children ?? []).length,
        offset: node.offset,
        name: node.name ?? null,
        effectiveVisible: node.effectiveVisible === true,
      });
      walk(node.children ?? [], depth + 1);
    }
  };
  walk(roots ?? [], 0);
  return rows;
}

/** @param {object} row tree row for signature keys. @returns {string} row signature. */
function treeRowKey(row) {
  return [row.offset, row.kind, row.idWord, row.regIndex, row.x, row.y, row.w, row.h].join('|');
}

/** @param {object} node live tree node for signature keys. @returns {string} node signature. */
function treeNodeKey(node) {
  return [
    node.offset, node.kind, node.idWord >>> 0, node.regIndex ?? null,
    node.rect.x, node.rect.y, node.rect.w, node.rect.h,
  ].join('|');
}

/**
 * Build web layout rows and tree rows for one form.
 * @param {Uint8Array} formBytes decoded form blob bytes.
 * @param {Uint8Array} infoBytes decoded info blob bytes.
 * @param {number} formId form id for parsing.
 * @returns {object} web build state for comparison and probing.
 */
function buildWebForm(formBytes, infoBytes, formId) {
  let parsed = null;
  let adjustedForm = null;
  let indexByControl = new Map();
  let internalRows = [];
  let regIndexes = [];
  let buildError = null;
  try {
    parsed = parseRoP6Form(formBytes, { formIndex: formId - 1 });
    const adj = rop6AdjustFormTree(parsed, formBytes, SURFACE_WIDTH, SURFACE_HEIGHT);
    adjustedForm = rop6CloneFormAdjusted(parsed, adj);
    regIndexes = collectRegisteredIndexes(parsed.children);
    const collected = collectAdjustedRows(adjustedForm.children);
    internalRows = collected.rows;
    indexByControl = collected.indexByControl;
  } catch (err) {
    buildError = err;
  }
  let tree = null;
  let treeBuildError = buildError;
  let treeRows = [];
  if (parsed) {
    try {
      tree = createRop6FormTree(parsed, { formBytes, infoBytes });
      treeBuildError = null;
    } catch (err) {
      tree = null;
      treeBuildError = err;
    }
    if (tree) {
      try {
        treeRows = collectTreeRows(tree.snapshot().nodes);
      } catch (err) {
        treeRows = [];
        if (!treeBuildError) treeBuildError = err;
      }
    }
  }
  const layout = internalRows.map((row, index) => ({
    depth: row.depth,
    kind: row.kind,
    id16: row.id16,
    idWord: row.idWord,
    x: row.x,
    y: row.y,
    w: row.w,
    h: row.h,
    regIndex: regIndexes[index] ?? null,
    childCount: row.childCount,
    offset: row.offset,
    name: treeRows[index]?.name ?? null,
    visible: treeRows[index] ? treeRows[index].effectiveVisible : row.visible,
    touchable: row.touchable,
  }));
  const treeIndexByKey = new Map();
  for (let i = 0; i < treeRows.length; i += 1) {
    const key = treeRowKey(treeRows[i]);
    if (!treeIndexByKey.has(key)) treeIndexByKey.set(key, i);
  }
  return {
    layout,
    treeRows,
    treeIndexByKey,
    adjustedForm,
    indexByControl,
    buildError,
    tree,
    treeBuildError,
  };
}

/**
 * Compare row lists field by field and sample the differences.
 * @param {object[]} expectedRows native rows.
 * @param {object[]} actualRows web or tree rows.
 * @param {ReadonlyArray<string>} fields fields to compare.
 * @param {string} type sample type label.
 * @param {object} collector per form sample collector.
 * @returns {number} number of mismatched rows.
 */
function compareRows(expectedRows, actualRows, fields, type, collector) {
  let mismatches = 0;
  const shared = Math.min(expectedRows.length, actualRows.length);
  for (let i = 0; i < shared; i += 1) {
    let rowMismatch = false;
    for (const field of fields) {
      if (expectedRows[i][field] !== actualRows[i][field]) {
        rowMismatch = true;
        collector.addSample({
          type,
          index: i,
          field,
          expected: expectedRows[i][field] ?? null,
          actual: actualRows[i][field] ?? null,
        });
      }
    }
    if (rowMismatch) mismatches += 1;
  }
  for (let i = shared; i < expectedRows.length; i += 1) {
    mismatches += 1;
    collector.addSample({
      type,
      index: i,
      field: 'row',
      expected: { ...expectedRows[i] },
      actual: null,
    });
  }
  for (let i = shared; i < actualRows.length; i += 1) {
    mismatches += 1;
    collector.addSample({
      type,
      index: i,
      field: 'row',
      expected: null,
      actual: { ...actualRows[i] },
    });
  }
  return mismatches;
}

/**
 * Probe one point through production formHitAt and map the result.
 * @param {object} web web build state.
 * @param {number} x probe x.
 * @param {number} y probe y.
 * @returns {object} mapped target or an unmapped marker.
 */
function probeFormHit(web, x, y) {
  if (!web.adjustedForm) throw web.buildError ?? new Error('web form was not built');
  const hit = formHitAt(web.adjustedForm, x, y, {
    runtimeW: SURFACE_WIDTH,
    runtimeH: SURFACE_HEIGHT,
  });
  if (hit === null || hit === undefined) return { target: -1 };
  if (!('control' in hit)) return { target: -2 };
  const control = hit.control;
  if (control === null || control === undefined) return { target: -2 };
  const mapped = web.indexByControl.get(control);
  if (mapped === undefined) return { target: null, actualOffset: control.offset ?? null };
  return { target: mapped };
}

/**
 * Count formHitAt mismatches over every validated probe.
 * @param {object} web web build state.
 * @param {object} validated validated native form entry.
 * @param {object} collector per form sample collector.
 * @returns {number} mismatched point count.
 */
function countFormHitMismatches(web, validated, collector) {
  let mismatches = 0;
  for (let i = 0; i < validated.points.length; i += 1) {
    const point = validated.points[i];
    const expected = validated.hits[i].target;
    try {
      const probed = probeFormHit(web, point.x, point.y);
      if (probed.target !== expected) {
        mismatches += 1;
        collector.addSample({
          type: 'hit',
          index: i,
          field: 'target',
          expected,
          actual: probed.target,
          x: point.x,
          y: point.y,
          ...(probed.actualOffset !== undefined ? { actualOffset: probed.actualOffset } : {}),
        });
      }
    } catch (err) {
      mismatches += 1;
      collector.addSample({
        type: 'hit',
        index: i,
        field: 'target',
        expected,
        actual: null,
        x: point.x,
        y: point.y,
        error: errorText(err),
      });
    }
  }
  return mismatches;
}

/**
 * Count tree hit test mismatches over every validated probe.
 * @param {object} web web build state.
 * @param {object} validated validated native form entry.
 * @param {object} collector per form sample collector.
 * @returns {number} mismatched point count.
 */
function countTreeHitMismatches(web, validated, collector) {
  let mismatches = 0;
  for (let i = 0; i < validated.points.length; i += 1) {
    const point = validated.points[i];
    const nativeTarget = validated.hits[i].target;
    const expected = nativeTarget >= 0 ? nativeTarget : null;
    try {
      if (!web.tree) throw web.treeBuildError ?? new Error('web form tree was not built');
      const node = web.tree.hitTest(point.x, point.y);
      let actual = null;
      let unmapped = false;
      let actualOffset;
      if (node !== null && node !== undefined) {
        actualOffset = node.offset ?? null;
        const mapped = web.treeIndexByKey.get(treeNodeKey(node));
        if (mapped === undefined) unmapped = true;
        else actual = mapped;
      }
      if (unmapped || actual !== expected) {
        mismatches += 1;
        collector.addSample({
          type: 'tree-hit',
          index: i,
          field: 'target',
          expected,
          actual,
          x: point.x,
          y: point.y,
          nativeTarget,
          ...(actualOffset !== undefined ? { actualOffset } : {}),
        });
      }
    } catch (err) {
      mismatches += 1;
      collector.addSample({
        type: 'tree-hit',
        index: i,
        field: 'target',
        expected,
        actual: null,
        x: point.x,
        y: point.y,
        nativeTarget,
        error: errorText(err),
      });
    }
  }
  return mismatches;
}

/**
 * Audit one validated form against its shipped blob.
 * @param {object} validated validated native form entry.
 * @param {object} context assets directory and decoded info blob.
 * @param {Uint8Array} infoBytes decoded info blob bytes.
 * @returns {object} per form audit record.
 */
function auditOneForm(validated, context, infoBytes) {
  const formBytes = readGameuiBlob(context.assetsDir, `1_${validated.formId - 1}.bin`);
  const registryRow = FORM_MAP_BY_ID.get(validated.formId);
  if (!registryRow) fail(`production form map has no row for form ${validated.formId}`);
  const web = buildWebForm(formBytes, infoBytes, validated.formId);
  const collector = makeSampleCollector();
  const layoutMismatches = compareRows(
    validated.layout, web.layout, LAYOUT_FIELDS, 'layout', collector,
  );
  const hitMismatches = countFormHitMismatches(web, validated, collector);
  const treeLayoutMismatches = compareRows(
    validated.layout, web.treeRows, TREE_LAYOUT_FIELDS, 'tree-layout', collector,
  );
  const treeHitMismatches = countTreeHitMismatches(web, validated, collector);
  const spriteCollected = collectWebSpriteParts(web, context);
  const spriteMismatches = countSpriteMismatches(validated.ops, spriteCollected, collector);
  const registered = web.layout.filter((row) => row.regIndex !== null).length;
  return {
    formId: validated.formId,
    driver: registryRow.driver ?? null,
    verdict: registryRow.verdict,
    controls: web.layout.length,
    registered,
    probes: validated.points.length,
    layoutMismatches,
    hitMismatches,
    treeMismatches: treeLayoutMismatches + treeHitMismatches,
    spriteParts: spriteCollected.parts.length,
    spriteMismatches,
    layout: web.layout,
    mismatches: collector.samples,
  };
}

/**
 * Audit production web forms against a native reference document.
 *
 * The reference must use format rop6-form-reference-v1 and carry all 56
 * forms with layout rows and hit rows that pass the strict probe and
 * registration checks described in the module header. The assets
 * directory defaults to public/assets6 under the repo root and must hold
 * blobs/gameui.png/0.bin plus blobs/gameui.png/1_0.bin through
 * blobs/gameui.png/1_55.bin. Missing assets or malformed reference data
 * throws an error and produces no report. Completed audits return the
 * report object and count every mismatched row or point.
 * @param {object} reference parsed native reference document.
 * @param {object} [options] audit options.
 * @param {string} [options.assetsDir] assets root override.
 * @returns {object} the rop6-form-audit-v1 report.
 */
export function auditRop6Forms(reference, { assetsDir } = {}) {
  const validated = validateReference(reference);
  const resolvedAssetsDir = resolveAssetsDir(assetsDir);
  const infoBytes = readGameuiBlob(resolvedAssetsDir, '0.bin');
  if (infoBytes.length < 12) {
    fail(`gameui info blob 0.bin has ${infoBytes.length} bytes and needs at least 12`);
  }
  const infoCount = (
    infoBytes[0] | (infoBytes[1] << 8) | (infoBytes[2] << 16) | (infoBytes[3] << 24)
  ) >>> 0;
  if (infoCount !== EXPECTED_FORM_COUNT) {
    fail(`gameui info blob 0.bin claims ${infoCount} forms and the audit needs ${EXPECTED_FORM_COUNT}`);
  }
  const forms = [];
  const totals = {
    forms: 0,
    controls: 0,
    registered: 0,
    probes: 0,
    layoutMismatches: 0,
    hitMismatches: 0,
    treeMismatches: 0,
    spriteParts: 0,
    spriteMismatches: 0,
  };
  const spriteSets = new Map();
  for (const form of validated.forms) {
    const record = auditOneForm(
      form, { assetsDir: resolvedAssetsDir, spriteSets }, infoBytes,
    );
    forms.push(record);
    totals.forms += 1;
    totals.controls += record.controls;
    totals.registered += record.registered;
    totals.probes += record.probes;
    totals.layoutMismatches += record.layoutMismatches;
    totals.hitMismatches += record.hitMismatches;
    totals.treeMismatches += record.treeMismatches;
    totals.spriteParts += record.spriteParts;
    totals.spriteMismatches += record.spriteMismatches;
  }
  return {
    format: ROP6_FORM_AUDIT_FORMAT,
    variant: validated.variant,
    surface: validated.surface,
    ok: totals.layoutMismatches === 0
      && totals.hitMismatches === 0
      && totals.treeMismatches === 0
      && totals.spriteMismatches === 0,
    totals,
    forms,
  };
}

/**
 * Parse CLI arguments for the form audit.
 * @param {string[]} argv arguments after the script name.
 * @returns {object} parsed CLI options.
 */
function parseArgs(argv) {
  const opts = { reference: null, out: null, assetsDir: undefined, help: false };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg === '--reference' || arg === '--out' || arg === '--assets-dir') {
      const value = argv[i + 1];
      if (value === undefined) fail(`${arg} needs a path value`);
      i += 1;
      if (arg === '--reference') {
        if (opts.reference !== null) fail('--reference was given twice');
        opts.reference = value;
      } else if (arg === '--out') {
        if (opts.out !== null) fail('--out was given twice');
        opts.out = value;
      } else {
        if (opts.assetsDir !== undefined) fail('--assets-dir was given twice');
        opts.assetsDir = value;
      }
    } else {
      fail(`unknown argument ${showValue(arg)} - see --help`);
    }
  }
  return opts;
}

/** @param {string} filePath path to read. @returns {string} file text. */
function readReferenceText(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch (err) {
    const code = err && typeof err === 'object' && typeof err.code === 'string' ? err.code : 'read-error';
    fail(`cannot read reference at ${filePath} with code ${code}`);
  }
}

/**
 * Run the form audit CLI.
 *
 * The report is written to the requested output path whenever the audit
 * completes. The return value is one for a completed audit with counted
 * mismatches and zero for a clean audit. Errors set the return value to
 * two through the caller handling in main.
 * @param {string[]} [argv] arguments after the script name.
 * @returns {number} process style exit code.
 */
export function main(argv = process.argv.slice(2)) {
  let code = 2;
  try {
    const opts = parseArgs(argv);
    if (opts.help) {
      process.stdout.write(`${ROP6_FORM_AUDIT_USAGE}\n`);
      return 0;
    }
    if (opts.reference === null) fail('--reference is required - see --help');
    if (opts.out === null) fail('--out is required - see --help');
    const referencePath = path.resolve(opts.reference);
    const text = readReferenceText(referencePath);
    let reference;
    try {
      reference = JSON.parse(text);
    } catch (err) {
      fail(`reference at ${referencePath} is not valid JSON - ${errorText(err)}`);
    }
    const report = auditRop6Forms(
      reference,
      opts.assetsDir === undefined ? {} : { assetsDir: opts.assetsDir },
    );
    const outPath = path.resolve(opts.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    code = report.ok ? 0 : 1;
  } catch (err) {
    process.stderr.write(`${errorText(err)}\n`);
    code = 2;
  }
  process.exitCode = code;
  return code;
}

const isMainModule = Boolean(process.argv[1])
  && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMainModule) {
  main(process.argv.slice(2));
}
