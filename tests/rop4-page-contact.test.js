/** Contact frame 24: expectations read from the v6 guest, not the phase-1 shell. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Contact, createContact, CONTACT_CONTAINERS } from '../src/ui/rop4/frames/contact.js';
import { createFrontEnd } from '../src/ui/rop4/frontend.js';
import { createPageHooks, ROP4_CONTACT_LINKS } from '../src/ui/rop4/page-hooks.js';
import { createRoP4OfflineService } from '../src/ui/rop4/offline-service.js';
import { createOpPainter } from '../src/ui/rop4/oppaint.js';
import { prepareImage } from '../src/render/rop4/ui565.js';
import { saveRoP4Cash, loadRoP4Cash } from '../src/game/rop4/save4.js';
import { makeHost } from './helpers/rop4-ui-host.js';

const fetchJson = async p => JSON.parse(fs.readFileSync(new URL(`../public/${p}`, import.meta.url), 'utf8'));
function memoryStorage() {
  const entries = new Map();
  return { entries, getItem: k => entries.get(k) ?? null, setItem: (k, v) => entries.set(k, String(v)), removeItem: k => entries.delete(k) };
}
function fixture(slide = 0) {
  const storage = memoryStorage(), urls = [], loaded = [], freed = [];
  const offlineService = createRoP4OfflineService({ storage });
  const pages = createPageHooks({ fetchJson, content: {}, storage, openUrl: (url, kind) => urls.push([url, kind]) });
  const host = makeHost({ factories: { 24: createContact }, services: { pages, offlineService } });
  const load = host.loadTextChunk, free = host.freeTextChunk;
  host.loadTextChunk = id => { loaded.push(id); return load(id); };
  host.freeTextChunk = id => { freed.push(id); return free(id); };
  host.options[10] = slide;
  host.cVar.gfxReady = true; host.cVar.op = 0;
  host.opChange(0);
  const parent = host.frame;
  host.opCall(24);
  host.takeRequests();
  return { host, page: host.frame, parent, storage, offlineService, pages, urls, loaded, freed };
}
const body = ops => ops.filter(o => o.op === 'text' || CONTACT_CONTAINERS.includes(o.rec));
function tap(host, x, y, rx = x, ry = y) {
  host.pointer('press', x, y); host.step();
  host.pointer('release', rx, ry); return host.step();
}

test('Init 0x580cc prepares chunk3, original art, panel10/chains and the shipped close control', () => {
  const { host, page, loaded } = fixture();
  assert.ok(page instanceof Contact);
  assert.equal(host.cGVar.contact, page);
  assert.deepEqual(CONTACT_CONTAINERS, ['df2129_0', 'df2130_0']);
  assert.deepEqual(loaded, [3]);
  assert.equal(page.UI_GetSceneIndex(), 21);
  assert.equal(page.UI_GetComponentAction(1), 10);
  assert.deepEqual([1, 2, 3, 14].map(i => page.UI_GetComponentActivated(i)), [1, 1, 0, 1]);
  assert.equal(page.pressed, 0);
  assert.equal(page.popupState, -1); assert.equal(page.popupType, 0);
  assert.equal(page.termsPressed, false); assert.equal(page.privacyPressed, false);
});

test('PreRender 0x57fe4 clears the full LCD then blends only native320x240 with mode3', () => {
  const { host, page } = fixture();
  host.gfx.reset(); page.preRender(host.gfx);
  assert.deepEqual(host.gfx.ops, [
    { op: 'fill', x: 0, y: 0, w: 400, h: 240, rgb: 0 },
    { op: 'fillBlend', x: 0, y: 0, w: 320, h: 240, mode: 3, argb: 0xff6e685c },
  ]);
});

test('PostRender 0x57d2c has native text encoding, positions, colours, and privacy/terms/footer draw order', () => {
  const { host } = fixture();
  const ops = body(host.step());
  assert.equal(ops.length, 6);
  assert.deepEqual(ops[0], { op: 'text', x: 200, y: 35, w: 400, id: null, enc: 65, hex: '762e312e302e39', args: [0, 0, 7, 1, 0x222222, 0xcbc4ba, 1, 0, 0] });
  for (const [at, id, y] of [[1, 0x65, 50], [2, 0x66, 115]]) {
    const str = host.strings.get(id);
    assert.deepEqual(ops[at], { op: 'text', x: 200, y, w: 220, id, enc: str.enc, hex: str.hex, args: [0, 0, str.n, 1, 0x260b00, 0x645a4e, 0, 0, 0] });
    assert.equal(str.enc, 0, 'SDKString wide text is not converted through ASCII cstr');
  }
  assert.deepEqual(ops.slice(3).map(o => [o.rec, o.child, o.x, o.y, o.w, o.h, o.anchor]), [
    ['df2130_0', 0, 225, 177, 87, 37, 9], ['df2130_0', 1, 96, 177, 88, 36, 9], ['df2129_0', 0, 200, 220, 217, 11, 18],
  ]);
  assert.match(Buffer.from(ops[1].hex, 'hex').toString('utf16le'), /TEL 02-3018-8870;www\.eamobile\.co\.kr;support@eamobile\.co\.kr/);
});

test('PostRender suppresses the whole body during panel13/14, then reveals it on the sprite-end draw', () => {
  const { host, page } = fixture(1);
  assert.equal(page.UI_GetComponentAction(1), 13);
  for (let n = 1; n <= 4; n += 1) {
    assert.deepEqual(body(host.step()), [], `native entry draw${n} still has no body`);
    assert.equal(page.UI_GetComponentAction(1), 13);
  }
  host.step(); // original Unicorn draw5 invokes 0x57888 before PostRender
  assert.equal(page.UI_GetComponentAction(1), 10);
  assert.equal(body(host.gfx.ops).length, 6);
  assert.equal(page.UI_GetComponentActivated(14), 1);
  page.onReleasedComponent(14);
  assert.equal(page.UI_GetComponentAction(1), 14);
  host.takeRequests();
  for (let n = 1; n <= 3; n += 1) {
    assert.deepEqual(body(host.step()), [], `native exit draw${n} has no body`);
    assert.equal(host.frame, page, 'ChangeFrame is applied on the next update');
    assert.deepEqual(host.takeRequests().filter(r => r[0] === 'ChangeFrame'), n === 3 ? [['ChangeFrame', 3, 0]] : []);
  }
  host.step(); assert.equal(host.frame.id, 0);
});

test('TermsTouchCheck 0x57978 and PrivacyTouchCheck 0x579dc keep every asymmetric edge on 320/400 LCDs', () => {
  const { host, page } = fixture();
  for (const w of [320, 400]) {
    host.screen.w = w;
    const cx = w >> 1, cy = host.screen.h >> 1;
    for (const [x, y, want] of [[-104, 58, false], [-103, 58, true], [-17, 92, true], [-16, 58, false], [-50, 57, false], [-50, 93, false]]) {
      assert.equal(page.termsTouchCheck(cx + x, cy + y), want, `terms ${w}:${x},${y}`);
    }
    for (const [x, y, want] of [[25, 58, false], [26, 58, true], [111, 93, true], [112, 58, false], [50, 57, false], [50, 94, false]]) {
      assert.equal(page.privacyTouchCheck(cx + x, cy + y), want, `privacy ${w}:${x},${y}`);
    }
  }
});

for (const [kind, x, flag, expected] of [
  ['terms', 110, 'termsPressed', 'https://tos.ea.com/legalapp/WEBTERMS/US/ko/PC/'],
  ['privacy', 250, 'privacyPressed', 'https://tos.ea.com/legalapp/WEBPRIVACY/US/ko/PC/'],
]) {
  test(`${kind} press/release invokes the real shared browser hook once and clears its flag`, async () => {
    const { host, page, pages, urls } = fixture();
    await pages.ready();
    host.pointer('press', x, 190); host.step();
    assert.equal(page[flag], true); assert.deepEqual(urls, []);
    host.pointer('release', x, 190); host.step(); host.step();
    assert.equal(page[flag], false);
    assert.deepEqual(urls, [[expected, kind]]);
    assert.equal(ROP4_CONTACT_LINKS[kind], expected);
    assert.equal(host.cVar.press.x, -1); assert.equal(host.cVar.release.x, -1);
    assert.ok(!host.takeRequests().some(r => r[0].startsWith('Network_')));
  });
}

test('Touch_Proc retains native press-coordinate release semantics and ignores a release without a press', () => {
  const { host, urls } = fixture();
  tap(host, 110, 190, 250, 190); // native 0x57b08 / 0x57ba8 read +0x3c/+0x40, not release coordinates
  assert.deepEqual(urls, [[ROP4_CONTACT_LINKS.terms, 'terms']]);
  host.pointer('release', 250, 190); host.step();
  assert.equal(urls.length, 1);
});

test('drag cancels both legal press flags and retained coordinates, including a drag back before release', () => {
  for (const [x, flag] of [[110, 'termsPressed'], [250, 'privacyPressed']]) {
    const { host, page, urls } = fixture();
    host.pointer('press', x, 190); host.step();
    assert.equal(page[flag], true);
    host.pointer('drag', 20, 20); host.pointer('drag', 20, 20); host.step();
    assert.equal(page[flag], false); assert.equal(host.cVar.press.x, -1);
    host.pointer('drag', x, 190); host.step();
    host.pointer('release', x, 190); host.step();
    assert.deepEqual(urls, []);
  }
});

test('ChangeGammaPal 0x9c5d0 darkens original opaque RGB565 pixels by51 with the native following-draw delay', () => {
  const { host, page } = fixture();
  const painter = createOpPainter({ assets: host.images });
  const rgba = new Uint8ClampedArray(400 * 240 * 4);
  const src = prepareImage(host.images.childData('df2130_0', 0));
  const pixels = ops => { painter.paint(rgba, ops); return Uint16Array.from(painter.fb.data); };
  const original = pixels(host.step());
  host.pointer('press', 250, 190);
  assert.deepEqual(pixels(host.step()), original, 'gamma is changed after the first pressed draw');
  assert.equal(page.linkGamma[0], 6);
  const dark = pixels(host.step());
  let changed = 0;
  for (let y = 0; y < src.h; y += 1) for (let x = 0; x < src.w; x += 1) {
    const at = y * src.w + x, out = (177 + y) * 400 + 225 + x;
    if (!src.opaque[at]) { assert.equal(dark[out], original[out]); continue; }
    const p = src.words[at];
    const r = Math.max(0, ((p & 0xf800) >> 8) - 51);
    const g = Math.max(0, ((p & 0x7e0) >> 3) - 51);
    const b = Math.max(0, ((p & 31) << 3) - 51);
    assert.equal(dark[out], ((r >> 3) << 11) | ((g >> 2) << 5) | (b >> 3));
    if (dark[out] !== original[out]) changed += 1;
  }
  assert.ok(changed > 100);
  host.pointer('release', 250, 190);
  assert.deepEqual(pixels(host.step()), dark, 'gamma restore also follows the release draw');
  assert.deepEqual(pixels(host.step()), original);
});

test('native dormant call popup keeps text105/mode0, selection dismissal and browser-safe platform no-op', () => {
  const { host, page } = fixture();
  page.setPopupState(0, 7); // native unused second argument does not arm popupType
  assert.equal(page.popupType, 0);
  assert.deepEqual([page.popup.x, page.popup.y, page.popup.c, page.popup.d, page.popup.msg.id, page.popup.mode], [200, 120, 0, -30, 0x69, 0]);
  let calls = 0;
  const connect = page.callConnect.bind(page);
  page.callConnect = () => { calls += 1; return connect(); };
  page.popupType = 1; page.selectPop(1);
  assert.equal(page.popupType, 0); assert.equal(calls, 0);
  page.popupType = 1; page.selectPop(0);
  assert.equal(page.popupType, 0); assert.equal(calls, 1);
  assert.equal(page.callConnect(), -1);
  page.setPopupState(1, 1); page.popupType = 1; page.selectPop(0);
  assert.equal(calls, 2); assert.equal(page.popupType, 1);
  host.gfx.reset(); page.drawPopup(host.gfx);
  assert.ok(host.gfx.ops.some(o => o.op === 'text' && o.id === 0x69));
  assert.ok(!host.takeRequests().some(r => r[0].startsWith('Network_')));
});

for (const slide of [0, 1]) for (const component of [14]) {
  test(`component${component} returns to the same parent with option10=${slide} and no ExternalFrame`, () => {
    const { host, page, parent, freed } = fixture(slide);
    for (let n = 0; n < 80 && page.UI_GetComponentAction(1) !== 10; n += 1) host.step();
    assert.equal(page.UI_GetComponentActivated(3), 0, 'Contact Init @0x580cc leaves component 3 inactive');
    host.takeRequests();
    page.onPressedComponent(component);
    assert.equal(page.pressed, component); assert.equal(page.UI_GetComponentAction(component), 1);
    page.onDraggedComponent();
    assert.equal(page.UI_GetComponentAction(component), 0);
    assert.equal(page.pressed, component, '0x577dc preserves the remembered component');
    page.onReleasedComponent(component);
    assert.equal(page.pressed, -1);
    if (slide) {
      assert.equal(page.UI_GetComponentAction(1), 14);
      assert.deepEqual([3, 14].map(i => page.UI_GetComponentActivated(i)), [0, 0]);
      assert.ok(!host.requests.some(r => r[0] === 'ChangeFrame'));
    }
    for (let n = 0; n < 80 && host.frame === page; n += 1) host.step();
    assert.equal(host.frame, parent); assert.equal(parent.prev, null);
    const requests = host.takeRequests();
    assert.deepEqual(requests.filter(r => r[0] === 'ChangeFrame'), [['ChangeFrame', 3, 0]]);
    assert.ok(requests.some(r => JSON.stringify(r) === JSON.stringify(['PlaySound', 0x652, 1, 0])));
    assert.ok(!requests.some(r => r[0] === 'ExternalFrame'));
    assert.deepEqual(freed, [3]); assert.equal(host.cGVar.contact, null); assert.equal(page.popup, null);
  });
}

test('inactive component 3 keeps its native handler without a reachable control', () => {
  const { host, page } = fixture(0);
  assert.equal(page.UI_GetComponentActivated(3), 0);
  page.onReleasedComponent(3);
  assert.deepEqual(host.takeRequests().filter(r => r[0] === 'ChangeFrame'), [['ChangeFrame', 3, 0]]);
});

test('real frontend/network/offline service opens Contact locally and leaves Cash, ranks and versions untouched', async () => {
  const storage = memoryStorage(), urls = [];
  saveRoP4Cash(storage, [3, 2, 1]);
  const offlineService = createRoP4OfflineService({ storage });
  offlineService.records.record('mini', { round: 4, timeMs: 1234 });
  offlineService.versions.save(1, new Array(36).fill(7));
  const before = Object.fromEntries(storage.entries);
  const pages = createPageHooks({ fetchJson, storage, openUrl: (url, kind) => urls.push([url, kind]) });
  const fe = await createFrontEnd({ fetchJson, services: { pages, offlineService, storage } });
  assert.equal(fe.host.network.offline, offlineService);
  assert.equal(fe.host.pages, fe.host.services.pages);
  fe.host.options[10] = 0; fe.start(0);
  const parent = fe.frame;
  fe.host.changeFrame(2, 24); fe.tick();
  assert.ok(fe.frame instanceof Contact); assert.equal(fe.frame.prev, parent);
  assert.equal(body(fe.ops).length, 6);
  fe.pointer('press', 110, 190); fe.tick(); fe.pointer('release', 110, 190); fe.tick();
  assert.deepEqual(urls, [[ROP4_CONTACT_LINKS.terms, 'terms']]);
  fe.frame.callConnect(); fe.frame.process();
  fe.frame.onReleasedComponent(14); fe.tick();
  assert.equal(fe.frame, parent);
  const requests = fe.takeRequests();
  assert.ok(!requests.some(r => r[0].startsWith('Network_') || r[0] === 'ExternalFrame'));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.deepEqual(Object.fromEntries(storage.entries), before);
  assert.deepEqual(loadRoP4Cash(storage), [3, 2, 1]);
  const reload = createRoP4OfflineService({ storage });
  assert.deepEqual(reload.records.read('mini'), [{ round: 4, timeMs: 1234 }]);
  assert.deepEqual(reload.versions.read(1), new Array(36).fill(7));
});
