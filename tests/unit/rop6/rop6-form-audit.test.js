/**
 * Pack 6 form audit sprite comparisons against a synthetic native reference.
 *
 * The synthetic reference uses production web layout and formHitAt results
 * so its layout and hit rows pass the strict reference checks. Sprite ops
 * are generated through the retained tree and production frame planner and
 * then mutated per test to pin clip and identity counting.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { auditRop6Forms } from '../../../tools/diff-harness/rop6_form_audit.mjs';
import { parseRoP6Form, ROP6_ID_SELF_HIT } from '../../../src/packs/rop6/ui/forms.js';
import { rop6AdjustFormTree, rop6CloneFormAdjusted } from '../../../src/packs/rop6/ui/summary.js';
import { formHitAt } from '../../../src/packs/rop6/ui/hittest.js';
import { createRop6FormTree } from '../../../src/packs/rop6/ui/form-tree.js';
import { parseRoP6SpriteSet } from '../../../src/packs/rop6/render/sprite.js';
import { planRoP6Frame } from '../../../src/packs/rop6/render/frame.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..', '..');
const GAMEUI_DIR = path.join(ROOT, 'public', 'assets6', 'blobs', 'gameui.png');
const SPRITE_DIR = path.join(ROOT, 'public', 'assets6', 'blobs', 'sprite.png');
const INFO_BYTES = new Uint8Array(fs.readFileSync(path.join(GAMEUI_DIR, '0.bin')));
const SPRITE_SETS = new Map();

function readBlob(dir, name) {
  return new Uint8Array(fs.readFileSync(path.join(dir, name)));
}

function spriteSet(set) {
  if (!SPRITE_SETS.has(set)) {
    SPRITE_SETS.set(set, parseRoP6SpriteSet(readBlob(SPRITE_DIR, `1_${set}.bin`), set));
  }
  return SPRITE_SETS.get(set);
}

function probePoints(rows) {
  const points = new Map();
  const add = (x, y) => {
    if (x < 0 || x >= 1280 || y < 0 || y >= 768) return;
    const key = `${x},${y}`;
    if (!points.has(key)) points.set(key, { x, y });
  };
  add(0, 0);
  add(1279, 0);
  add(0, 767);
  add(1279, 767);
  add(640, 384);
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

function buildReferenceForm(formId) {
  const bytes = readBlob(GAMEUI_DIR, `1_${formId - 1}.bin`);
  const parsed = parseRoP6Form(bytes, { formIndex: formId - 1 });
  const adjusted = rop6CloneFormAdjusted(
    parsed, rop6AdjustFormTree(parsed, bytes, 1280, 768),
  );
  const layout = [];
  const indexByControl = new Map();
  let nextReg = 0;
  const walk = (nodes, depth, parentX, parentY) => {
    for (const node of nodes) {
      const x = parentX + node.runtimeX;
      const y = parentY + node.runtimeY;
      indexByControl.set(node, layout.length);
      layout.push({
        depth,
        kind: node.kind,
        id16: node.id16,
        idWord: node.idWord >>> 0,
        x,
        y,
        w: node.runtimeW,
        h: node.runtimeH,
        regIndex: node.link >= 0 ? nextReg++ : null,
        childCount: node.children.length,
      });
      walk(node.children, depth + 1, x, y);
    }
  };
  walk(adjusted.children, 0, 0, 0);
  const hits = probePoints(layout).map((point) => {
    const hit = formHitAt(adjusted, point.x, point.y, { runtimeW: 1280, runtimeH: 768 });
    let target = -1;
    if (hit && (hit.control === null || hit.control === undefined)) target = -2;
    else if (hit) target = indexByControl.get(hit.control);
    return { x: point.x, y: point.y, target };
  });
  const tree = createRop6FormTree(parsed, { formBytes: bytes, infoBytes: INFO_BYTES });
  const ops = [];
  for (const op of tree.collectVisibleSprites()) {
    spriteSet(op.set);
    const plan = planRoP6Frame({
      slots: [{ set: op.set, data: op.data }],
      cutIdx: op.cutIdx,
      sets: SPRITE_SETS,
      x: op.rect.x,
      y: op.rect.y,
    });
    if (!plan) continue;
    for (const part of plan.frame.parts) {
      ops.push({
        kind: 'sprite',
        formId,
        setNo: op.set,
        dataIdx: op.data,
        cutIdx: op.cutIdx,
        imgNo: part.image,
        clip: [op.clip.x, op.clip.y, op.clip.w, op.clip.h],
      });
    }
  }
  return { formId, layout, hits, ops };
}

function buildReference() {
  return {
    format: 'rop6-form-reference-v1',
    variant: 'theater',
    surface: { width: 1280, height: 768 },
    forms: Array.from({ length: 56 }, (_, index) => buildReferenceForm(index + 1)),
  };
}

const FULL_REFERENCE = buildReference();

test('empty native ops count every web sprite part as a mismatch', () => {
  const reference = structuredClone(FULL_REFERENCE);
  for (const form of reference.forms) form.ops = [];
  const report = auditRop6Forms(reference);
  assert.equal(report.format, 'rop6-form-audit-v1');
  assert.equal(report.totals.forms, 56);
  assert.equal(report.totals.spriteParts, 875);
  assert.equal(report.totals.spriteMismatches, 875);
  assert.equal(report.ok, false);
  let parts = 0;
  let mismatches = 0;
  let zeroForms = 0;
  for (const form of report.forms) {
    assert.ok(Number.isInteger(form.spriteParts));
    assert.ok(Number.isInteger(form.spriteMismatches));
    parts += form.spriteParts;
    mismatches += form.spriteMismatches;
    if (form.spriteParts === 0) {
      zeroForms += 1;
      assert.equal(form.spriteMismatches, 0);
    } else {
      assert.equal(form.spriteMismatches, form.spriteParts);
    }
  }
  assert.equal(parts, report.totals.spriteParts);
  assert.equal(mismatches, report.totals.spriteMismatches);
  assert.ok(zeroForms > 0);
  assert.ok(report.forms[0].mismatches.some(
    (entry) => entry.type === 'sprite' && entry.field === 'part',
  ));
});

test('injected clip and identity fields count once per part', () => {
  const reference = structuredClone(FULL_REFERENCE);
  const target = reference.forms.find((form) => form.ops.length >= 2);
  target.ops[0].clip[0] += 1;
  target.ops[1].setNo += 1;
  target.ops[1].imgNo += 1;
  const report = auditRop6Forms(reference);
  const record = report.forms.find((form) => form.formId === target.formId);
  assert.equal(report.totals.spriteParts, 875);
  assert.equal(report.totals.spriteMismatches, 2);
  assert.equal(record.spriteMismatches, 2);
  assert.ok(record.mismatches.some(
    (entry) => entry.type === 'sprite' && entry.index === 0 && entry.field === 'clip',
  ));
  assert.ok(record.mismatches.some(
    (entry) => entry.type === 'sprite' && entry.index === 1 && entry.field === 'setNo',
  ));
  assert.ok(record.mismatches.some(
    (entry) => entry.type === 'sprite' && entry.index === 1 && entry.field === 'imgNo',
  ));
});

test('malformed sprite ops fail closed', () => {
  const mutations = [
    (form) => { form.ops[0].kind = 'image'; },
    (form) => { form.ops[0].formId += 1; },
    (form) => { form.ops[0].clip = [0, 0, 0]; },
    (form) => { form.ops[0].clip[1] = 1.5; },
    (form) => { form.ops[0].setNo = -1; },
  ];
  for (const mutate of mutations) {
    const reference = structuredClone(FULL_REFERENCE);
    const form = reference.forms.find((entry) => entry.ops.length > 0);
    mutate(form);
    assert.throws(() => auditRop6Forms(reference), Error);
  }
});
