/** routes-data coverage: every item id / transfer row referenced by the tracked
 * browser data + route modules (and the late c/ JSON when present) resolves
 * through `tests/headless/routes-data.mjs`, with names identical to the
 * original catalog (`public/assets/catalogs.json` via the product loader).
 *
 * No browser, no campaign: pure table coverage so a late-ending conversion
 * never dies on "native slot names undefined" for items 46..70 or a missing
 * character row. Skips file-backed checks when the artifact is absent (clean
 * clone); the in-memory table assertions still hold.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  loadCatalogs,
  getRowCount,
  getItemName,
  getCharacterProfile,
  getProfileName,
} from '../src/resources/catalogs.js';
import { ITEM_NAMES, CHARACTERS } from './headless/routes-data.mjs';
import { FIRST_CHAPTER_ROUTE } from './headless/first-chapter-data.mjs';
import { ENDING1_ROUTE } from './headless/fresh-ending1-data.mjs';
import { ENDING2_CHAIN_ROUTE } from './headless/fresh-ending2-route.mjs';
import { ENDING3_STEPS } from './headless/fresh-ending3-route.mjs';
import { ENDING4_ROUTE } from './headless/fresh-ending4-data.mjs';
import { ENDING5_STEPS } from './headless/fresh-ending5-data.mjs';
import { ENDING6_ROUTE } from './headless/fresh-ending6-data.mjs';
import { ENDING7_NEW_STEPS } from './headless/fresh-ending7-data.mjs';
import { ENDING8_STEP127 } from './headless/fresh-ending8-data.mjs';
import { ENDING9_ROUTE } from './headless/fresh-ending9-data.mjs';
import { ENDING10_ROUTE } from './headless/fresh-ending10-data.mjs';
import { ENDING11_ROUTE } from './headless/fresh-ending11-data.mjs';
import { ENDING12_NEW_STEPS } from './headless/fresh-ending12-data.mjs';
import { ENDING13_NEW_STEPS } from './headless/fresh-ending13-data.mjs';
import { ENDING14_ROUTE } from './headless/fresh-ending14-data.mjs';
import { ENDING15_NEW_STEPS } from './headless/fresh-ending15-data.mjs';
import { ENDING17_NEW_STEPS } from './headless/fresh-ending17-data.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

function loadCatalog() {
  let json;
  try {
    json = JSON.parse(fs.readFileSync(path.join(root, 'public', 'assets', 'catalogs.json'), 'utf-8'));
  } catch {
    return null;
  }
  return loadCatalogs(json);
}

function pushInvIds(into, arr) {
  if (!Array.isArray(arr)) return;
  for (const v of arr) {
    if (Number.isInteger(v) && v >= 0) into.add(v);
  }
}

function pushUseTuple(into, tuple) {
  if (!Array.isArray(tuple) || tuple.length < 1) return;
  if (Number.isInteger(tuple[0]) && tuple[0] >= 0) into.add(tuple[0]);
}

// Item ids + transfer rows referenced by one route step, across every step
// schema in tree (TypeA action-object, flat inspect/use legs, ending3-style
// top-level legs). Mini schedules, world points, labels and bank keys are
// never item ids and are never collected here.
function collectStep(step, items, rows) {
  const holders = [step];
  if (step && typeof step.action === 'object' && step.action !== null) holders.push(step.action);
  for (const h of holders) {
    if (!h || typeof h !== 'object') continue;
    if (Number.isInteger(h.use) && h.use >= 0) items.add(h.use);
    if (Number.isInteger(h.disassemble) && h.disassemble >= 0) items.add(h.disassemble);
    if (Array.isArray(h.combine)) pushInvIds(items, h.combine);
    if (h.transfer && typeof h.transfer === 'object') {
      if (Number.isInteger(h.transfer.item) && h.transfer.item >= 0) items.add(h.transfer.item);
      if (Number.isInteger(h.transfer.row) && h.transfer.row >= 0) rows.add(h.transfer.row);
    }
    if (Number.isInteger(h.transferRow) && h.transferRow >= 0) rows.add(h.transferRow);
  }
  pushInvIds(items, step.inv);
  pushInvIds(items, step.expInv);
  pushUseTuple(items, step.useBefore);
  pushUseTuple(items, step.expUse);
  if (step.before && typeof step.before === 'object') {
    pushInvIds(items, step.before.inv);
    pushUseTuple(items, step.before.use);
  }
  if (step.after && typeof step.after === 'object') {
    pushInvIds(items, step.after.inv);
    pushUseTuple(items, step.after.use);
  }
}

function collectSteps(steps, items, rows) {
  const list = Array.isArray(steps) ? steps : [steps];
  for (const s of list) {
    if (s && typeof s === 'object') collectStep(s, items, rows);
  }
}

const TRACKED = [
  ['first-chapter', FIRST_CHAPTER_ROUTE],
  ['ending1', ENDING1_ROUTE],
  ['ending3', ENDING3_STEPS],
  ['ending4', ENDING4_ROUTE],
  ['ending5', ENDING5_STEPS],
  ['ending6', ENDING6_ROUTE],
  ['ending7', ENDING7_NEW_STEPS],
  ['ending8-tail', ENDING8_STEP127],
  ['ending9', ENDING9_ROUTE],
  ['ending10', ENDING10_ROUTE],
  ['ending11', ENDING11_ROUTE],
  ['ending12', ENDING12_NEW_STEPS],
  ['ending13', ENDING13_NEW_STEPS],
  ['ending14', ENDING14_ROUTE],
  ['ending15', ENDING15_NEW_STEPS],
  ['ending17', ENDING17_NEW_STEPS],
];

test('ITEM_NAMES covers every referenced item id with the catalog name', () => {
  const catalogs = loadCatalog();
  if (catalogs === null) return;
  assert.equal(getRowCount(catalogs, 0), 71);
  const items = new Set();
  const rows = new Set();
  for (const [, steps] of TRACKED) collectSteps(steps, items, rows);
  collectSteps([ENDING2_CHAIN_ROUTE.door, ENDING2_CHAIN_ROUTE.box], items, rows);
  const lateDir = path.join(root, '.analysis', 'claude', 'routes', 'c');
  if (fs.existsSync(lateDir)) {
    for (let n = 13; n <= 17; n++) {
      const file = path.join(lateDir, `ending-${n}.json`);
      if (!fs.existsSync(file)) continue;
      const route = JSON.parse(fs.readFileSync(file, 'utf-8'));
      collectSteps(route.steps, items, rows);
    }
  }
  const missing = [...items].filter((id) => ITEM_NAMES[id] === undefined).sort((a, b) => a - b);
  assert.deepEqual(missing, [], `ITEM_NAMES lacks ids [${missing}]`);
  for (const id of items) {
    assert.equal(ITEM_NAMES[id], getItemName(catalogs, id), `ITEM_NAMES[${id}] matches the catalog`);
  }
  for (const key of Object.keys(ITEM_NAMES)) {
    const id = Number(key);
    assert.ok(Number.isInteger(id) && id >= 0 && id < getRowCount(catalogs, 0), `ITEM_NAMES key ${key} is a catalog item`);
    assert.equal(ITEM_NAMES[key], getItemName(catalogs, id), `ITEM_NAMES[${key}] matches the catalog`);
  }
});

test('CHARACTERS covers every referenced transfer row with the catalog row', () => {
  const catalogs = loadCatalog();
  if (catalogs === null) return;
  const items = new Set();
  const rows = new Set();
  for (const [, steps] of TRACKED) collectSteps(steps, items, rows);
  const lateDir = path.join(root, '.analysis', 'claude', 'routes', 'c');
  if (fs.existsSync(lateDir)) {
    for (let n = 13; n <= 17; n++) {
      const file = path.join(lateDir, `ending-${n}.json`);
      if (!fs.existsSync(file)) continue;
      const route = JSON.parse(fs.readFileSync(file, 'utf-8'));
      collectSteps(route.steps, items, rows);
    }
  }
  const missing = [...rows].filter((row) => CHARACTERS[row] === undefined).sort((a, b) => a - b);
  assert.deepEqual(missing, [], `CHARACTERS lacks rows [${missing}]`);
  for (const row of rows) {
    const profile = getCharacterProfile(catalogs, row);
    assert.equal(CHARACTERS[row].profile, profile, `CHARACTERS[${row}] profile matches the catalog`);
    assert.equal(CHARACTERS[row].name, getProfileName(catalogs, profile), `CHARACTERS[${row}] name matches the catalog`);
  }
});
