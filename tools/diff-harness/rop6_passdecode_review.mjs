#!/usr/bin/env node
// @ts-check
/**
 * Pack 6 numeric passDecode theater audit node side.
 * Importing this module runs nothing.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRoP6Minigame } from '../../src/packs/rop6/core/minigames/minigame.js';
import { createRop6MinigamesHost } from '../../src/packs/rop6/host/minigames.js';
import { parseRoP6Form } from '../../src/packs/rop6/ui/forms.js';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ASSETS6 = path.join(ROOT, 'public', 'assets6');
const GAMEUI = path.join(ASSETS6, 'blobs', 'gameui.png');
const FIRST_KEY_REG = 52;
const KEY_LABELS = Object.freeze([
  'Key1', 'Key2', 'Key3', 'Key4', 'Key5', 'Key6', 'Key7',
  'Key8', 'Key9', 'KeyStar', 'Key0', 'KeySharp', 'KeyBack', 'KeyEnter',
]);
const AUDIT_SPEC = Object.freeze({ game: 'passDecode', keyText: '962', maxTries: 6, win: 35, lose: 36 });

/** @param {boolean} ok @param {string} message @returns {void} */
function check(ok, message) {
  if (!ok) throw new Error(message);
}

/**
 * Create a passDecode minigame with the real minigame host and staged Form 42.
 * @param {any} spec
 * @returns {{mg: any, host: any, ds: Object<string, string>, sounds: string[], linkedSounds: unknown[][], mount: any}}
 */
export function createPassDecodeHarness(spec) {
  check(Boolean(spec) && typeof spec === 'object' && !Array.isArray(spec), 'passDecode harness spec is missing');
  check(spec.game === 'passDecode', 'passDecode harness spec game mismatch');
  const infoBytes = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '0.bin')));
  const bytes = new Uint8Array(fs.readFileSync(path.join(GAMEUI, '1_41.bin')));
  const form = parseRoP6Form(bytes, { formIndex: 41 });
  const mg = createRoP6Minigame(spec);
  check(!mg.state.refused, `passDecode minigame refused ${mg.state.refused}`);
  const sounds = [];
  const linkedSounds = [];
  /** @type {Record<string, string>} */
  const ds = {};
  const play = {
    block: 0,
    verdictState: () => ({ minigame: { game: 'passDecode' } }),
    minigameInput(action, ...args) {
      if (typeof action === 'function') return action.call(mg.state);
      const fn = mg.state[action];
      return typeof fn === 'function' ? fn.apply(mg.state, args) : undefined;
    },
  };
  const host = createRop6MinigamesHost({
    canvas: { width: 1280, height: 768, dataset: {} },
    ctx2d: { save() {}, restore() {}, setTransform() {} },
    assetsHost: { infoBytes },
    boot: { assets: { loadImage: () => Promise.resolve({ w: 1, h: 1 }) } },
    fetchBytes6: (rel) => new Uint8Array(fs.readFileSync(path.join(ASSETS6, rel))),
    memBudget: 160 * 1024 * 1024,
    play,
    rop6DsSet: (key, value) => { ds[key] = value; },
    rop6FetchForm: () => ({ bytes, form, st: 'ready' }),
    rop6SpriteMap: new Map(),
    rop6PortraitImgCache: new Map(),
    rop6PpTakeTrail: () => [],
    rop6ToDesign: (point) => point,
    rop6UiSound: (name) => sounds.push(name),
    rop6UiSoundLinked: (...args) => linkedSounds.push(args),
    refusalOf: (err) => String(err?.message ?? err),
    guestInputAllowed: () => true,
  });
  const mount = host.rop6MgMount(42);
  check(Boolean(mount), 'passDecode Form 42 mount is missing');
  return { mg, host, ds, sounds, linkedSounds, mount };
}

/**
 * Validate supplied key centres against reg identity and design bounds.
 * @param {any} payload
 * @returns {Array<{reg: number, x: number, y: number, label: string}>}
 */
function parseKeys(payload) {
  check(Boolean(payload) && typeof payload === 'object' && !Array.isArray(payload), 'passDecode input payload mismatch');
  check(Object.keys(payload).length === 1 && Array.isArray(payload.keys), 'passDecode input keys mismatch');
  check(payload.keys.length === KEY_LABELS.length, 'passDecode key count mismatch');
  return payload.keys.map((entry, index) => {
    check(Array.isArray(entry) && entry.length === 3, `passDecode key ${index} shape mismatch`);
    const [reg, x, y] = entry;
    check(reg === FIRST_KEY_REG + index, `passDecode key ${index} reg mismatch`);
    check(Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < 1280 && y >= 0 && y < 768,
      `passDecode key ${reg} centre mismatch`);
    return Object.freeze({ reg, x, y, label: KEY_LABELS[index] });
  });
}

/**
 * Verify each supplied centre hits its named Form 42 touch panel on the real mount.
 * @param {{host: any, mount: any}} harness
 * @param {Array<{reg: number, x: number, y: number, label: string}>} keys
 * @returns {void}
 */
function checkMountHits(harness, keys) {
  for (const key of keys) {
    const hit = harness.host.rop6MgHitNamed(harness.mount, key.x, key.y);
    check(Boolean(hit) && hit.name === `m_pnlTouch_${key.label}`, `passDecode mount hit mismatch for reg ${key.reg}`);
    const rect = hit.rect;
    check(Boolean(rect) && Number.isFinite(rect.x) && Number.isFinite(rect.y)
      && Number.isFinite(rect.w) && Number.isFinite(rect.h) && rect.w > 0 && rect.h > 0
      && key.x >= rect.x && key.x < rect.x + rect.w && key.y >= rect.y && key.y < rect.y + rect.h,
      `passDecode mount rect mismatch for reg ${key.reg}`);
  }
}

/**
 * Read active key regs from the published hit rects.
 * @param {{ds: Object<string, string>}} harness
 * @param {Array<{reg: number, x: number, y: number, label: string}>} keys
 * @returns {number[]}
 */
function activeRegs(harness, keys) {
  const raw = harness.ds.rop6MinigameHits;
  check(typeof raw === 'string', 'passDecode published hits mismatch');
  const parts = raw === '' ? [] : raw.split(';');
  const seen = new Set();
  const active = [];
  for (const part of parts) {
    check(part.length > 0, 'passDecode published hit mismatch');
    const sep = part.indexOf(':');
    check(sep > 0 && sep < part.length - 1, 'passDecode published hit mismatch');
    const label = part.slice(0, sep);
    check(!seen.has(label), `passDecode published hit duplicate ${label}`);
    seen.add(label);
    const values = part.slice(sep + 1).split(',');
    check(values.length === 4 && values.every((value) => /^-?\d+$/.test(value)),
      `passDecode published rect mismatch for ${label}`);
    const [x, y, w, h] = values.map(Number);
    check(w > 0 && h > 0, `passDecode published rect mismatch for ${label}`);
    const keyIndex = KEY_LABELS.indexOf(label);
    if (keyIndex === -1) {
      check(label === 'CancelBtn' || label === 'TutorialBtn', `passDecode published hit unknown ${label}`);
      continue;
    }
    const key = keys[keyIndex];
    check(key.x >= x && key.x < x + w && key.y >= y && key.y < y + h,
      `passDecode published rect misplaced for ${label}`);
    active.push(key.reg);
  }
  return active.sort((a, b) => a - b);
}

/**
 * Drive one independent win or lose audit run.
 * @param {boolean} winning
 * @param {Array<{reg: number, x: number, y: number, label: string}>} keys
 * @returns {Array<[string, number, number[]]>}
 */
function runScenario(winning, keys) {
  const harness = createPassDecodeHarness({ ...AUDIT_SPEC });
  checkMountHits(harness, keys);
  const observations = [];
  /** @param {string} event @returns {void} */
  const sample = (event) => {
    const snap = harness.host.rop6MgSnapshot();
    check(Boolean(snap), 'passDecode snapshot mismatch');
    check(Number.isInteger(snap.mode), 'passDecode snapshot mode mismatch');
    harness.host.rop6MgPublish(snap);
    observations.push([event, snap.mode, activeRegs(harness, keys)]);
  };
  /** @param {number} count @returns {void} */
  const tick = (count) => {
    for (let step = 1; step <= count; step += 1) {
      harness.mg.state.tick();
      sample(`tick${step}`);
    }
  };
  /** @param {string} code @returns {void} */
  const submit = (code) => {
    for (const digit of code) {
      harness.mg.state.keyPress(Number(digit));
      sample('digit');
    }
    harness.mg.state.enter();
    sample('enter');
  };
  sample('open');
  tick(11);
  if (winning) {
    submit('000');
    tick(11);
    submit('962');
  } else {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      submit('000');
      if (attempt < 5) tick(11);
    }
  }
  tick(31);
  tick(9);
  check(observations.length === (winning ? 71 : 131), 'passDecode observation count mismatch');
  return observations;
}

/**
 * Read the JSON payload supplied on stdin.
 * @returns {Promise<any>}
 */
async function readStdinPayload() {
  let raw = '';
  process.stdin.setEncoding('utf8');
  for await (const chunk of process.stdin) raw += chunk;
  return JSON.parse(raw);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const keys = parseKeys(await readStdinPayload());
  const win = runScenario(true, keys);
  const lose = runScenario(false, keys);
  process.stdout.write(`${JSON.stringify({ win, lose })}\n`);
}
