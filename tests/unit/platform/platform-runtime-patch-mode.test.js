// Shared runtime URL + selector-return contracts (X-03 / X-04).
import assert from 'node:assert/strict';
import test from 'node:test';

import { resolvePackSelection } from '../../../src/runtime/runtime.js';
import { navigateToPackSelector } from '../../../src/runtime/shell.js';
import * as hostShell from '../../../src/platform/shell/host-shell.js';

const SERIES_LAST_KEY = 'roomofprey.series.last';

function fakeStorage() {
  const store = new Map();
  return {
    store,
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(key, String(value)); },
  };
}

function fakeLocation({ pathname = '/roomofprey/', search = '' } = {}) {
  const assigned = [];
  return {
    assigned,
    pathname,
    search,
    assign: (url) => { assigned.push(url); },
  };
}

function fakeDoc(pack) {
  return { documentElement: { dataset: pack === undefined ? {} : { pack: String(pack) } } };
}

// --- X-03: resolvePackSelection ?patchMode= / ?patch= -------------------------

test('resolvePackSelection: ?patch=strict-original selects strict-original', () => {
  assert.equal(resolvePackSelection('?game=4&patch=strict-original').patchMode, 'strict-original');
});

test('resolvePackSelection: ?patchMode=strict-original selects strict-original (incl. game 5)', () => {
  assert.equal(resolvePackSelection('?game=5&patchMode=strict-original').patchMode, 'strict-original');
  assert.equal(resolvePackSelection('?patchMode=strict-original').patchMode, 'strict-original');
});

test('resolvePackSelection: patchMode wins when both patchMode and patch are present', () => {
  assert.equal(
    resolvePackSelection('?patchMode=strict-original&patch=patched').patchMode,
    'strict-original',
  );
  assert.equal(
    resolvePackSelection('?patchMode=patched&patch=strict-original').patchMode,
    'patched',
  );
});

test('resolvePackSelection: default and invalid values fall back to patched', () => {
  assert.equal(resolvePackSelection('?game=2').patchMode, 'patched');
  assert.equal(resolvePackSelection('').patchMode, 'patched');
  assert.equal(resolvePackSelection('?patch=patched').patchMode, 'patched');
  assert.equal(resolvePackSelection('?patchMode=patched').patchMode, 'patched');
  assert.equal(resolvePackSelection('?patch=strict').patchMode, 'patched');
  assert.equal(resolvePackSelection('?patchMode=bogus').patchMode, 'patched');
  assert.equal(resolvePackSelection('?patchMode=').patchMode, 'patched');
});

// --- X-04: navigateToPackSelector records roomofprey.series.last -------------

test('navigateToPackSelector records data-pack 2..6, then navigates', () => {
  for (const packId of [2, 3, 4, 5, 6]) {
    const storage = fakeStorage();
    const locationObj = fakeLocation({ pathname: '/roomofprey/' });
    assert.equal(
      navigateToPackSelector({ locationObj, doc: fakeDoc(packId), storage }),
      true,
      `pack ${packId} navigation succeeds`,
    );
    assert.equal(storage.store.get(SERIES_LAST_KEY), String(packId), `pack ${packId} recorded`);
    assert.deepEqual(locationObj.assigned, ['/roomofprey/']);
  }
});

test('navigateToPackSelector records ?game=5 when no data-pack is present', () => {
  const storage = fakeStorage();
  const locationObj = fakeLocation({ pathname: '', search: '?game=5' });
  assert.equal(navigateToPackSelector({ locationObj, doc: fakeDoc(), storage }), true);
  assert.equal(storage.store.get(SERIES_LAST_KEY), '5');
  assert.deepEqual(locationObj.assigned, ['?select=1']);
});

test('navigateToPackSelector prefers explicit packId over data-pack and ?game=', () => {
  const storage = fakeStorage();
  const locationObj = fakeLocation({ search: '?game=5' });
  assert.equal(
    navigateToPackSelector({ locationObj, doc: fakeDoc(2), storage, packId: 3 }),
    true,
  );
  assert.equal(storage.store.get(SERIES_LAST_KEY), '3');
});

test('navigateToPackSelector does not record when ?inspect is present', () => {
  const storage = fakeStorage();
  const locationObj = fakeLocation({ search: '?game=2&inspect=1' });
  assert.equal(
    navigateToPackSelector({ locationObj, doc: fakeDoc(2), storage }),
    true,
  );
  assert.equal(storage.store.has(SERIES_LAST_KEY), false);
  assert.deepEqual(locationObj.assigned, ['/roomofprey/']);
});

test('navigateToPackSelector returns false cleanly on locationObj: null', () => {
  const storage = fakeStorage();
  assert.equal(
    navigateToPackSelector({ locationObj: null, doc: fakeDoc(4), storage, packId: 4 }),
    false,
  );
  assert.equal(storage.store.has(SERIES_LAST_KEY), false);
});

test('navigateToPackSelector tolerates a throwing storage.setItem', () => {
  const locationObj = fakeLocation({ search: '?game=6' });
  const storage = {
    setItem() { throw new Error('storage blocked'); },
  };
  assert.equal(
    navigateToPackSelector({ locationObj, doc: fakeDoc(6), storage }),
    true,
  );
  assert.deepEqual(locationObj.assigned, ['/roomofprey/']);
});

test('navigateToPackSelector still navigates via href when no pack id resolves', () => {
  const storage = fakeStorage();
  const locationObj = { pathname: '/roomofprey/', search: '', href: '/roomofprey/?game=2' };
  assert.equal(
    navigateToPackSelector({ locationObj, doc: fakeDoc(), storage }),
    true,
  );
  assert.equal(locationObj.href, '/roomofprey/');
  assert.equal(storage.store.has(SERIES_LAST_KEY), false);
});

// --- X-04 regression pin: single canonical navigateToPackSelector -------------

test('host-shell has no navigateToPackSelector; canonical records series.last 2..6 before navigating', () => {
  assert.equal('navigateToPackSelector' in hostShell, false);
  for (const packId of [2, 3, 4, 5, 6]) {
    const order = [];
    const storage = { setItem: (key, value) => { order.push(`set:${key}:${value}`); } };
    const locationObj = {
      pathname: '/roomofprey/',
      search: '',
      assign: (url) => { order.push(`assign:${url}`); },
    };
    assert.equal(
      navigateToPackSelector({ locationObj, doc: fakeDoc(packId), storage }),
      true,
      `pack ${packId} navigation succeeds`,
    );
    assert.deepEqual(order, [
      `set:${SERIES_LAST_KEY}:${packId}`,
      'assign:/roomofprey/',
    ], `pack ${packId} recorded before navigating`);
  }
});
