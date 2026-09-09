/** Focused native notebook acquisition contract checks (types 1/2 slice).
 *
 * Exercises the real contract against the real catalogs, not
 * implementation mirrors:
 * - RTGM26/27/28 common texts resolve from public/assets/catalogs.json;
 * - genuine popup identities accept exactly the three native (type, id)
 *   shapes and reject unknown types / negative ids / invented fields;
 * - a delayed acknowledgment stays valid only while BOTH the popup
 *   identity and the popup sequence match (a later equal-id popup
 *   repeated from the same function is stale by sequence);
 * - ordinary story popups acknowledge on ArrowDown (native -2) and '#'
 *   with modified/editable/repeat guards, while Escape/up/8/OK-path keys
 *   never route through this helper and the menu queue stays OK-only.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {
  acquisitionIdentityOf,
  describeAcquisitionDraw,
  isOrdinaryPopupAckEvent,
  popupAckStillValid,
  sameAcquisitionIdentity,
} from '../src/ui/native-acquisition.js';
import * as acquisitionUi from '../src/ui/native-acquisition.js';
import { loadCatalogs, getUiText } from '../src/resources/catalogs.js';

const catalogs = loadCatalogs(
  JSON.parse(fs.readFileSync(new URL('../public/assets/catalogs.json', import.meta.url), 'utf8')),
);

describe('acquisition common texts (real catalogs)', () => {
  it('RTGM[type+26] resolves the three native headings', () => {
    assert.equal(getUiText(catalogs, 26), '아이템 입수');
    assert.equal(getUiText(catalogs, 27), '캐릭터 갱신');
    assert.equal(getUiText(catalogs, 28), '키워드 입수');
  });
});

describe('acquisition popup identity', () => {
  it('accepts exactly the three genuine (type, id) shapes', () => {
    assert.deepEqual(acquisitionIdentityOf({ type: 0, itemId: 7, arg: 0 }), { type: 0, itemId: 7 });
    assert.deepEqual(acquisitionIdentityOf({ type: 1, characterRow: 3, arg: -1 }), { type: 1, characterRow: 3 });
    assert.deepEqual(acquisitionIdentityOf({ type: 2, keywordId: 5, arg: -1 }), { type: 2, keywordId: 5 });
    // Draw plans carry the same identity fields.
    assert.deepEqual(
      acquisitionIdentityOf(describeAcquisitionDraw({ type: 1, characterRow: 3, name: 'n', common: 'c' })),
      { type: 1, characterRow: 3 },
    );
  });
  it('rejects unknown types, negative ids and invented identity', () => {
    assert.equal(acquisitionIdentityOf(null), null);
    assert.equal(acquisitionIdentityOf({}), null);
    assert.equal(acquisitionIdentityOf({ type: 3, itemId: 1 }), null);
    assert.equal(acquisitionIdentityOf({ type: 0, itemId: -1 }), null);
    assert.equal(acquisitionIdentityOf({ type: 0 }), null);
    assert.equal(acquisitionIdentityOf({ type: 1, characterRow: -1 }), null);
    assert.equal(acquisitionIdentityOf({ type: 1, itemId: 3 }), null);
    assert.equal(acquisitionIdentityOf({ type: 2, keywordId: -1 }), null);
    assert.equal(acquisitionIdentityOf({ type: 2, itemId: 3 }), null);
  });
  it('sameAcquisitionIdentity compares by (type, id), never across types', () => {
    assert.equal(sameAcquisitionIdentity({ type: 0, itemId: 7 }, { type: 0, itemId: 7 }), true);
    assert.equal(sameAcquisitionIdentity({ type: 0, itemId: 7 }, { type: 0, itemId: 8 }), false);
    assert.equal(sameAcquisitionIdentity({ type: 1, characterRow: 1 }, { type: 1, characterRow: 1 }), true);
    assert.equal(sameAcquisitionIdentity({ type: 2, keywordId: 1 }, { type: 2, keywordId: 2 }), false);
    assert.equal(sameAcquisitionIdentity({ type: 0, itemId: 1 }, { type: 1, characterRow: 1 }), false);
    assert.equal(sameAcquisitionIdentity(null, { type: 0, itemId: 1 }), false);
    assert.equal(sameAcquisitionIdentity({ type: 0, itemId: 1 }, null), false);
  });
});

describe('queued acknowledgment validity', () => {
  it('one ack stays valid while identity and sequence match', () => {
    const captured = { type: 2, keywordId: 5 };
    assert.equal(popupAckStillValid(captured, { type: 2, keywordId: 5 }, 4, 4), true);
  });
  it('a later equal-id popup repeated from the same function is stale by sequence', () => {
    const captured = { type: 0, itemId: 7 };
    assert.equal(popupAckStillValid(captured, { type: 0, itemId: 7 }, 4, 5), false);
  });
  it('a different popup id is stale even on the same sequence', () => {
    assert.equal(
      popupAckStillValid({ type: 1, characterRow: 3 }, { type: 1, characterRow: 4 }, 4, 4),
      false,
    );
    assert.equal(
      popupAckStillValid({ type: 0, itemId: 7 }, { type: 2, keywordId: 7 }, 4, 4),
      false,
    );
  });
  it('retired (null) identities never acknowledge', () => {
    assert.equal(popupAckStillValid(null, { type: 0, itemId: 7 }, 4, 4), false);
    assert.equal(popupAckStillValid({ type: 0, itemId: 7 }, null, 4, 4), false);
  });
});

describe('ordinary versus menu key decisions', () => {
  const key = (overrides = {}) => ({ key: '', code: '', target: null, ...overrides });
  it('ordinary popups accept ArrowDown (native -2) and # only', () => {
    assert.equal(isOrdinaryPopupAckEvent(key({ key: 'ArrowDown', code: 'ArrowDown' })), true);
    assert.equal(isOrdinaryPopupAckEvent(key({ code: 'ArrowDown' })), true);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: '#', code: 'Digit3' })), true);
  });
  it('Escape, up, numeric 8 and the OK path never route through this helper', () => {
    assert.equal(isOrdinaryPopupAckEvent(key({ key: 'Escape', code: 'Escape' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: 'ArrowUp', code: 'ArrowUp' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: '8', code: 'Digit8' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: '8', code: 'Numpad8' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: 'Enter', code: 'Enter' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: ' ', code: 'Space' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: '5', code: 'Digit5' })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ key: 'ArrowLeft', code: 'ArrowLeft' })), false);
    assert.equal(isOrdinaryPopupAckEvent(null), false);
  });
  it('modified, editable, composing and repeat events never acknowledge', () => {
    const down = { key: 'ArrowDown', code: 'ArrowDown' };
    const hash = { key: '#', code: 'Digit3' };
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, ctrlKey: true })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, altKey: true })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...hash, metaKey: true })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, isComposing: true })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, repeat: true })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...hash, repeat: true })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, target: { tagName: 'INPUT' } })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, target: { tagName: 'TEXTAREA' } })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...hash, target: { tagName: 'SELECT' } })), false);
    assert.equal(isOrdinaryPopupAckEvent(key({ ...down, target: { tagName: 'DIV', isContentEditable: true } })), false);
  });
  it('type0 presentation shape stays compatible', () => {
    const ops = describeAcquisitionDraw({ type: 0, itemId: 2, name: '핀', common: '아이템 입수' });
    assert.equal(ops.kind, 'native-acquisition');
    assert.equal(ops.type, 0);
    assert.equal(ops.itemId, 2);
    assert.deepEqual({ ...ops.frame }, { x: 61, y: 131, w: 117, h: 51 });
    assert.ok(!('dsc' in ops) && !('text' in ops) && !('description' in ops));
  });
});

describe('session mount owner (actual host wiring, simulated DOM/VM)', () => {
  // Executes the shipped src/app.js owner seam itself — the actual
  // syncAcquireLayer / retireAcquireMount / dismissPopupOfType function
  // sources run in a vm context against an explicitly simulated DOM and
  // VM (NOT gameplay proof, and NOT the pure helper fed chosen numbers:
  // the sequence moves only through the real dismissal path). No
  // analysis files are imported; the scenario below is reimplemented
  // from the observed equal-id repeat shape.
  const APP_SOURCE = fs.readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');

  function matchBrace(source, open) {
    let depth = 0;
    let i = open;
    while (i < source.length) {
      const c = source[i];
      if (c === '/' && source[i + 1] === '/') {
        while (i < source.length && source[i] !== '\n') i += 1;
        continue;
      }
      if (c === '/' && source[i + 1] === '*') {
        i += 2;
        while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) i += 1;
        i += 2;
        continue;
      }
      if (c === "'" || c === '"' || c === '`') {
        i = skipString(source, i);
        continue;
      }
      if (c === '{') depth += 1;
      else if (c === '}') {
        depth -= 1;
        if (depth === 0) return i;
      }
      i += 1;
    }
    throw new Error('test rig: unbalanced braces in host function');
  }

  function skipString(source, start) {
    const quote = source[start];
    let i = start + 1;
    while (i < source.length) {
      const c = source[i];
      if (c === '\\') { i += 2; continue; }
      if (quote === '`' && c === '$' && source[i + 1] === '{') {
        i = matchBrace(source, i + 1) + 1;
        continue;
      }
      if (c === quote) return i + 1;
      i += 1;
    }
    throw new Error('test rig: unterminated string in host function');
  }

  function extractHostFunction(source, name) {
    const start = source.indexOf(`function ${name}(`);
    if (start < 0) throw new Error(`test rig: missing actual host function ${name}`);
    const open = source.indexOf('{', start);
    if (open < 0) throw new Error(`test rig: unterminated host function ${name}`);
    return source.slice(start, matchBrace(source, open) + 1);
  }

  // NOTE: the rig assumes the extracted owner functions contain no
  // regex literals (true today); a violation fails loudly here, never
  // silently.
  const OWNER_PARTS = ['syncAcquireLayer', 'retireAcquireMount', 'dismissPopupOfType']
    .map((name) => extractHostFunction(APP_SOURCE, name))
    .join('\n');

  function element(doc) {
    return {
      children: [],
      hidden: true,
      style: {},
      attrs: {},
      listeners: {},
      isConnected: false,
      setAttribute(k, v) { this.attrs[k] = v; },
      removeAttribute(k) { delete this.attrs[k]; },
      getAttribute(k) { return this.attrs[k] ?? null; },
      replaceChildren() { for (const c of this.children) c.isConnected = false; this.children = []; },
      append(c) { c.isConnected = true; this.children.push(c); },
      contains(c) { return this.children.includes(c); },
      querySelector() { return this.children[0] ?? null; },
      addEventListener(k, f) { this.listeners[k] = f; },
      click() { this.listeners.click?.(); },
      focus() { doc.activeElement = this; },
    };
  }

  function makeRig() {
    const doc = { activeElement: null, createElement() { return element(doc); } };
    const layer = element(doc);
    const pending = [];
    const state = { dismissed: 0 };
    const session = {
      popup: { type: 0, itemId: 12 },
      snapshot() { return { wait: 'popup', popup: this.popup }; },
    };
    const ctx = vm.createContext({
      ...acquisitionUi,
      catalogs: {},
      document: doc,
      console,
      nativeMenu: { isOpen: () => false },
      menuAcquireQueue: [],
      menuAcquireGen: 0,
      acquireMount: null,
      acquireMountSig: null,
      sessionPopupSeq: 0,
      session,
      ensureAcquireLayer: () => layer,
      sessionAcquireModel: () => acquisitionUi.describeAcquisitionDraw({
        type: 0, itemId: 12, name: 'spanner', common: 'item',
      }),
      acquireModelKey: (m) => m.itemId,
      runAction: (label, fn) => { pending.push(fn); },
      dismissAcquisition: () => {
        state.dismissed += 1;
        // Same function synchronously repeats the IDENTICAL popup.
        session.popup = { type: 0, itemId: 12 };
        return { heading: 'item', subject: 'spanner' };
      },
      ackMenuAcquire: () => { throw new Error('test rig: menu ack must not fire on the session owner'); },
      pageIndex: 0,
      revealShown: 0,
      lastSnap: session.snapshot(),
      lastDialogueKey: null,
      dialogueKeyOf: () => null,
      gameFrame: 0,
      portraits: { reset() {} },
      consumeEntryEffects() {},
      syncPlacedBank() {},
      ensureTrack() {},
      trackKeyFor: () => null,
      notify() {},
      lastPanelSig: null,
      syncChrome() { ctx.syncAcquireLayer(); },
      renderGame() {},
      paintOwner: { busy: () => true },
    });
    vm.runInContext(OWNER_PARTS, ctx);
    const drain = () => { while (pending.length > 0) pending.shift()(1); };
    return { ctx, layer, pending, session, state, drain };
  }

  it('equal-id consecutive popup retires the old control; stale clicks stay inert', () => {
    const rig = makeRig();
    rig.ctx.syncAcquireLayer();
    const first = rig.layer.children[0];
    assert.ok(first, 'session control mounted');
    // Two acknowledgments queued before paint (paint owner stays busy).
    first.click();
    first.click();
    assert.equal(rig.pending.length, 2);
    rig.drain();
    assert.equal(rig.state.dismissed, 1, 'two queued acks dismiss exactly once');
    // The dismissal synchronously entered the SAME type/id popup: the
    // owner must have retired the old control and mounted the new one.
    const current = rig.layer.children[0];
    assert.ok(current && current !== first, 'identical repeat re-mounts a new control');
    assert.equal(first.isConnected, false, 'old control retired');
    // A stale click on the retired control queues nothing at all.
    first.click();
    assert.equal(rig.pending.length, 0, 'retired control captures nothing at click time');
    rig.drain();
    assert.equal(rig.state.dismissed, 1, 'stale old control cannot acknowledge the replacement');
    // The replacement owner still acknowledges exactly once.
    current.click();
    assert.equal(rig.pending.length, 1);
    rig.drain();
    assert.equal(rig.state.dismissed, 2, 'replacement owner still acknowledges');
  });

  it('a still-connected stale callback cannot capture the replacement identity', () => {
    const rig = makeRig();
    rig.ctx.syncAcquireLayer();
    const oldBtn = rig.layer.children[0];
    assert.ok(oldBtn, 'session control mounted');
    // The repeat advanced sequence + popup with no remount yet: the old
    // callback is stale while still connected. It must capture nothing.
    rig.ctx.sessionPopupSeq = 7;
    rig.session.popup = { type: 0, itemId: 12 };
    oldBtn.click();
    assert.equal(rig.pending.length, 0, 'stale sequence captures nothing at click time');
    assert.equal(rig.state.dismissed, 0);
    // A swapped session is rejected by the same mount-time ownership.
    rig.ctx.session = {
      popup: { type: 0, itemId: 12 },
      snapshot() { return { wait: 'popup', popup: this.popup }; },
    };
    oldBtn.click();
    assert.equal(rig.pending.length, 0, 'swapped session captures nothing at click time');
    assert.equal(rig.state.dismissed, 0);
    // A proper sync re-mounts the current owner, which works normally.
    rig.ctx.syncAcquireLayer();
    const current = rig.layer.children[0];
    assert.ok(current && current !== oldBtn, 'current owner re-mounted');
    current.click();
    assert.equal(rig.pending.length, 1);
    rig.drain();
    assert.equal(rig.state.dismissed, 1, 'current owner acknowledges after re-mount');
  });
});
