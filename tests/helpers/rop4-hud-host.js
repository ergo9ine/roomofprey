/** Test harness of the in-game HUD frame (src/ui/rop4/frames/gamehud.js): a frame host with the GameHud as frame 2 over the node
 *  assets, the `host.gf` seam of the other native modules answered from the oracle scenario's `meta` (the GameData cells, the camera
 *  view, the option byte), and a replay of an oracle trace (tools/rop-audit/rop4-ui-hud-cpu.py). */
import { createFrameHost, BaseFrame } from '../../src/packs/rop4/presentation/ui/frame-controller.js';
import { createGameHud } from '../../src/packs/rop4/presentation/ui/frames/game-hud.js';
import { nodeAssets, uiStringsDoc } from './rop4-ui-assets.js';
import { createUiStrings } from '../../src/packs/rop4/presentation/ui/ui-text.js';
import { firstDiff } from './rop4-ui-host.js';

/** Frames the HUD pushes (SelectMenu / SelectSystemMenu ChangeFrame targets): inert stubs - the oracle trace is cut at the request. */
class Inert extends BaseFrame {}

export function makeHudHost(meta = {}) {
  const assets = nodeAssets();
  const factories = new Proxy({ 2: createGameHud }, { get: (t, k) => t[k] ?? ((h, id) => new Inert(h, Number(id))) });
  const host = createFrameHost({
    data: assets.uiData, sprites: assets.sprites, images: assets, strings: createUiStrings(uiStringsDoc()), factories,
  });
  host.options[10] = meta.opt10 ?? 1;
  host.cVar.announceGame = false; // the page's game boot request is not under test
  const gdBytes = new Map(Object.entries(meta.gd ?? {}).map(([k, v]) => [Number(k), v]));
  const cG = new Map(Object.entries(meta.cG ?? {}).map(([k, v]) => [Number(k), v]));
  const cam = meta.camera ?? { x: 18, y: 0, w: 324, h: 240 };
  host.gf = {
    cGByte: (o) => cG.get(o) ?? 0,
    cGSet: (o, v) => { cG.set(o, v & 0xff); },
    gd: (o) => gdBytes.get(o) ?? 0,
    gdSet: (o, v) => { gdBytes.set(o, v & 0xff); },
    cursor: {
      item: meta.item ?? -1,
      isItemCursor() { return this.item >= 0; },
      itemIdx() { return this.item; },
      setShow() {}, checkObject() {}, changeCursor() {}, changeHandCursor() {},
    },
    timerPause() {}, insTimerPause() {}, allTimerPause() {},
    camera: () => cam,
    isHero: () => meta.hero ?? true, // the booted game plays the hero (use char == [gd+0], GameData::GetCurUserIsHero @0x90214)
    haveItem: () => !!meta.haveItem,
    miniMapGate: () => (meta.miniGate ?? 1),
    setMissionSwitch(i, v) { host.request('SetMissionSwitch', i, v); },
    playGameBgMusic: () => (meta.bgm ?? 6),
    stopSound: () => host.stopSound(),
    checkAndDoEvent(a, b) { host.request('CheckAndDoEvent', a, b); },
  };
  host.boot();
  host.cVar.gfxReady = true;
  host.cVar.op = 1; host.cVar.idx = 2;
  host.framemgrProc();
  host.hud = host.frame;
  host.hud.setGFState(3);
  host.takeRequests();
  return host;
}

const compState = (ui) => ui.comps.map((c, i) => [i, ...c]).filter(([i]) => i >= 5);

/** Replays a scenario ({meta, trace}) against the host; returns the first mismatches. */
export function replayHud(doc, host) {
  const bad = [];
  let prevDraws = null;
  for (const [n, ent] of doc.trace.entries()) {
    if (ent.in) {
      const [kind, a, b] = ent.in;
      host.pointer(kind, a, b);
      const got = host.takeRequests();
      const want = ent.r ?? [];
      if (JSON.stringify(got) !== JSON.stringify(want)) bad.push({ step: n, what: `input ${ent.in.join(',')} requests`, got, want });
      if (ent.k) {
        const k = cells(host.hud);
        if (JSON.stringify(k) !== JSON.stringify(ent.k)) bad.push({ step: n, what: 'cells', got: k, want: ent.k });
      }
      if (ent.u) {
        const u = host.hud.ui.state();
        const gotU = compState(JSON.parse(JSON.stringify(u)));
        const wantU = compState(ent.u);
        if (JSON.stringify(gotU) !== JSON.stringify(wantU)) bad.push({ step: n, what: 'ui', got: firstDiff(gotU, wantU), want: null });
      }
    } else {
      const draws = host.step();
      const reqs = host.takeRequests();
      if (ent.d) prevDraws = ent.d;
      const gotDraws = JSON.parse(JSON.stringify(draws));
      if (JSON.stringify(gotDraws) !== JSON.stringify(prevDraws ?? [])) bad.push({ step: n, what: 'draws', got: firstDiff(gotDraws, prevDraws ?? []), want: null });
      if (JSON.stringify(reqs) !== JSON.stringify(ent.r ?? [])) bad.push({ step: n, what: 'requests', got: reqs, want: ent.r ?? [] });
      if (ent.u) {
        const gotU = compState(JSON.parse(JSON.stringify(host.hud.ui.state())));
        const wantU = compState(ent.u);
        if (JSON.stringify(gotU) !== JSON.stringify(wantU)) bad.push({ step: n, what: 'ui', got: firstDiff(gotU, wantU), want: null });
      }
      if (ent.k) {
        const k = cells(host.hud);
        if (JSON.stringify(k) !== JSON.stringify(ent.k)) bad.push({ step: n, what: 'cells', got: k, want: ent.k });
      }
    }
    if (bad.length >= 3) return bad;
  }
  return bad;
}

export function cells(h) { return { gf: h.state, press: h.pressed, lock: h.lock, hold: h.hold, quit: h.quit }; }
