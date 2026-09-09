/** Pack-4 (RoP4) dialogue box (EventMgr text ops 0x3d..0x4e): the TALK page of the event frame replayed against
 *  vectors produced by running the shipped game under unicorn (tools/rop-audit/rop4-dialogue-cpu.py ->
 *  tests/fixtures/rop4-parity-dialogue/dialogue-vectors.json): real EventMgr::onFunction(op, token) on the first room's
 *  GameFrame, real GameImpl::update + SDKCanvas::paint frames, key / pointer events injected between frames.
 *  Guest: .analysis/rop4/native/libroomofprey4.arm32.  The room itself (letterbox fills, map) is the room frame's and is
 *  filtered from the native list; everything the event frame draws (black bar, UI scene sprites, text, default singles)
 *  is compared op by op, plus the text machine cells and the UI component state after every call.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createFrameHost, BaseFrame } from '../src/ui/rop4/framehost.js';
import { EventMgrUi } from '../src/ui/rop4/eventmgr.js';
import { nodeAssets } from './helpers/rop4-ui-assets.js';
import crypto from 'node:crypto';
import { createMxFont, createCp949Encoder } from '../src/render/rop4/mxtext.js';
import { changeHsb565v4 } from '../src/render/rop4/hsb565.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN_PATH = path.join(ROOT, '.analysis', 'rop4', 'native', 'libroomofprey4.arm32');
const BIN = fs.existsSync(BIN_PATH) ? fs.readFileSync(BIN_PATH) : null;
const V = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-dialogue', 'dialogue-vectors.json'), 'utf8'));
const word = (a) => BIN.readUInt32LE(a);
const SCEN = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'scenario.json'), 'utf8'));
const STRINGS = new Map(SCEN.scenes.find((sc) => sc.id === 163).strings.entries.map((e) => {
  const b = Uint8Array.from(Buffer.from(e.hex, 'hex'));
  const z = b.indexOf(0);
  return [e.id, z < 0 ? b : b.subarray(0, z)];
}));
// Scene::InitVar @0xa7a04 view struct of the oracle's room (324x240 map on the 360x240 playfield)
const VIEW = { s2: 0, s4: 0, s6: 360, s8: 240, viewX: 18, viewY: 0, viewW: 324, viewH: 240 };
// the room frame's own fills (clear, letterbox) the guest draws under the event frame
const ROOM_FILLS = new Set(['0,0,400,240', '18,0,324,240', '0,0,18,240', '342,0,20,240', '360,0,40,240']);
const isRoomOp = (o) => (o.op === 'fillA' && o.x === 0 && o.y === 0 && o.w === 400 && o.h === 240)
  || (o.op === 'fill' && ROOM_FILLS.has(`${o.x},${o.y},${o.w},${o.h}`));

// the name sources of DrawNameBox @0x83c10: the character table (content.chars), SDKUtils::getString(id + 0x130) (t_ko.json) and
// the rodata string for ids above 99 ('???')
const CONTENT = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'content.json'), 'utf8'));
const T_KO = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'data', 't_ko.json'), 'utf8'));
const cp949 = createCp949Encoder(createMxFont(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'font-mx.json'), 'utf8'))));
const ASSETS = nodeAssets();
const ENV = {
  lcd: { w: 400, h: 240 },
  def: (id) => ASSETS.def(id),
  container: (name, sub) => ASSETS.handle(name, sub),
  single: (id) => { const c = ASSETS.childData(`df${id}_0`, 0); return { rec: `df${id}_0`, child: null, w: c.w, h: c.h }; }, // GrpMgr::LoadGbm (one image, no merger)
  costume: () => 0, // GameData::GetCostume of a fresh game
  charSet: () => 1, // [G+0x16] == 1 (the booted option byte)
  hero: () => 1, // [GameData+0]: the oracle's hero (scene 163)
  charName: (id) => cp949(CONTENT.chars[id].name),
  npcName: (id) => cp949(T_KO.strings[0x130 + id]),
  unknownName: () => Uint8Array.from([0x3f, 0x3f, 0x3f]),
};

class DialogueFrame extends BaseFrame {
  constructor(host, id) {
    super(host, id);
    this.log = [];
    this.em = new EventMgrUi({
      frame: this, view: VIEW, now: () => host.now(), getString: (i) => STRINGS.get(i),
      sinks: { se: (i) => this.log.push(['se', i]) }, env: ENV,
    });
    const em = this.em;
    const orig = em.keyPressedInTextBox.bind(em);
    em.keyPressedInTextBox = () => { this.log.push(['qkey']); return orig(); };
  }

  open(op, bytes) { return this.em.onFunction(op, bytes); }
  touchProc() { this.em.touchProc(this.host); } // GameFrame::Touch_Proc state 2 -> EventMgr::Touch_Proc @0x89124
  onPressedComponent(i, j) { this.em.onPressedComponent(i, j); }
  onReleasedComponent(i, j) { this.em.onReleasedComponent(i, j); }
  uiOnSpriteEndFrame(i, a) { this.em.uiOnSpriteEndFrame(i, a); }
  keyReleased(code) { if (!this.em.keyReleased(code)) super.keyReleased(code); }
  preRender(g) { this.em.preRender(g); }
  // GameFrame::PostRender state 2 @0x96294: EventMgr::PostRender (@0x96494), then DrawDefSingle (@0x96338)
  postRender(g) { this.em.postRender(g); this.em.drawDefSingle(g); }
}

function makeHost() {
  const assets = nodeAssets();
  const host = createFrameHost({ data: assets.uiData, sprites: assets.sprites, images: assets, factories: { 2: (h, id) => new DialogueFrame(h, id) } });
  host.cVar.gfxReady = true;
  host.cVar.op = 1; host.cVar.idx = 2;
  host.framemgrProc();
  return host;
}

const compsOf = (frame) => frame.ui.comps.flatMap((c, i) => (c.activated || c.single ? [[i, c.activated ? 1 : 0, c.single ? 1 : 0]] : []));
// slot halfwords of an EMPTY slot (id -1) past the id are stack residue of ReleaseAllFaceData @0x80bc8 (11 halfwords copied from a
// template of which only 12 bytes are initialised): not compared
const maskSlots = (slots) => {
  const out = slots.slice();
  out[7] = null; out[8] = null; // spare halfwords: never read by any routine (they keep the same residue)
  if (out[0] === -1) for (let i = 1; i < 11; i += 1) out[i] = null;
  return out;
};
const cellsOf = (em, frame) => {
  const t = em.tb;
  const fm = em.fm;
  return {
    start: t.start, cur: t.cur, plen: t.plen, size: t.size, page: t.page, lock: t.lock, speed: t.speed & 0xff, full: t.full,
    pause: t.pauseState, pauseCount: t.pauseCount, op: em.op, scene: frame.UI_GetSceneIndex(), comps: compsOf(frame),
    talker: em.talker, lastTalker: em.lastTalker, owner: fm.owner, cx: fm.cx,
    slots: maskSlots([...fm.A, fm.B[0]]), bslots: fm.B[0] === -1 ? [-1] : 'present',
    res: fm.res.slice(0, 9).map((r) => [r.loaded ? 1 : 0, r.frame]), bright: fm.bright.slice(0, 9).map((v) => ((v & 0xff) << 24) >> 24),
  };
};
const KEYS = ['start', 'cur', 'plen', 'size', 'page', 'lock', 'speed', 'full', 'pause', 'pauseCount', 'op', 'scene', 'comps'];
const nativeCells = (c) => ({
  ...Object.fromEntries(KEYS.map((k) => [k, c[k]])),
  talker: c.face.talker, lastTalker: c.f32e, owner: c.face.owner, cx: c.face.cx,
  slots: maskSlots(c.face.slots), bslots: c.face.slots[11] === -1 ? [-1] : 'present',
  res: c.face.res, bright: c.face.bright,
});
const plain = (o) => JSON.parse(JSON.stringify(o));

let comparedFrames = 0;
function replay(sc) {
  const host = makeHost();
  const frame = host.frame;
  const bad = [];
  const cmp = (tag, got, want) => {
    if (JSON.stringify(got) === JSON.stringify(want) || bad.length >= 2) return;
    let detail = `\n  port   ${JSON.stringify(got).slice(0, 500)}\n  native ${JSON.stringify(want).slice(0, 500)}`;
    if (Array.isArray(got) && Array.isArray(want)) {
      let k = 0;
      while (k < Math.min(got.length, want.length) && JSON.stringify(got[k]) === JSON.stringify(want[k])) k += 1;
      detail = `\n  op ${k} of ${got.length} (native ${want.length}):\n  port   ${JSON.stringify(got[k])}\n  native ${JSON.stringify(want[k])}`;
    }
    bad.push(`${sc.name} ${tag}${detail}`);
  };
  // the oracle's EventMgr carries the residue of the first room's intro dialogue (face cells, frame bytes, brightness)
  const em0 = frame.em;
  const sd = sc.seed;
  em0.tb.plen = sd.plen;
  em0.talker = sd.face.talker; em0.lastTalker = sd.f32e; em0.fm.cx = sd.face.cx; em0.fm.owner = sd.face.owner;
  for (let i = 0; i < 11; i += 1) em0.fm.A[i] = sd.face.slots[i];
  em0.fm.B[0] = sd.face.slots[11];
  sd.face.res.forEach(([loaded, fr], k) => { em0.fm.res[k].frame = fr; if (loaded) em0.fm.loadFace(k); });
  sd.face.bright.forEach((v, k) => { em0.fm.bright[k] = v; });
  frame.open(sc.op, sc.bytes);
  const o = sc.open;
  cmp('open scene/comps', { scene: frame.UI_GetSceneIndex(), comps: compsOf(frame) }, { scene: o.scene, comps: o.comps.map((c) => c.slice(0, 3)) });
  { const nc = nativeCells(o); const pc = cellsOf(frame.em, frame); for (const k of ['talker', 'lastTalker', 'owner', 'cx', 'slots', 'bslots', 'res', 'bright']) cmp(`open ${k}`, pc[k], nc[k]); }
  frame.log.splice(0);
  for (const fr of sc.frames) {
    if (fr.next) { // the next op of the script starts when the previous one released (Interpreter::tick -> EventMgr::onFunction)
      frame.open(fr.next.op, fr.next.bytes);
      const nc = nativeCells(fr.next.cells); const pc = cellsOf(frame.em, frame);
      // (the last x / y of a slot filled by ReleaseAllFaceData's template are stack residue until the first draw)
      const noXY = (v) => (Array.isArray(v) && v.length === 12 ? v.map((x, i) => (i === 9 || i === 10 ? null : x)) : v);
      for (const k of ['op', 'comps', 'talker', 'lastTalker', 'owner', 'cx', 'slots', 'bslots', 'res', 'bright']) cmp(`f${fr.f} next ${k}`, noXY(pc[k]), noXY(nc[k]));
      frame.log.splice(0);
    }
    for (const pre of fr.pre) {
      const [kind, a, b] = pre.ev;
      if (kind === 'press' || kind === 'release' || kind === 'drag') host.pointer(kind, a, b);
      else if (kind === 'keyr') host.key('release', a);
      else if (kind === 'keyp') host.key('press', a);
      cmp(`f${fr.f} pre ${kind} cells`, cellsOf(frame.em, frame), nativeCells(pre.cells));
      cmp(`f${fr.f} pre ${kind} log`, frame.log.splice(0), pre.log.filter((l) => l[0] !== 'stopskip' && l[0] !== 'init'));
    }
    // the guest GameFrame leaves the event state when the script releases (UI scene 0 = map HUD): not the dialogue's
    if (![1, 2].includes(fr.cells.scene)) break;
    comparedFrames += 1;
    const ops = plain(host.step());
    const nat = fr.ops.filter((x) => !isRoomOp(x));
    cmp(`f${fr.f} cells`, cellsOf(frame.em, frame), nativeCells(fr.cells));
    cmp(`f${fr.f} log`, frame.log.splice(0), fr.log.filter((l) => l[0] !== 'init'));
    cmp(`f${fr.f} ops`, ops, nat);
    if (bad.length >= 2) break;
  }
  return bad;
}

test('D1: the dialogue box replays the guest frame by frame (text ops 61 / 71 / 72 / 73 / 78)', () => {
  // op 74 (SetTextPopup + EvtPopup::DrawEvtPopup, the acquisition popup) is not ported on the frame host yet
  const names = Object.keys(V.scenes).filter((n) => n !== 'op74-popup');
  assert.ok(names.length >= 10, `${names.length} scenarios`);
  const bad = [];
  for (const name of names) bad.push(...replay(V.scenes[name]));
  assert.deepEqual(bad.slice(0, 3), [], `${bad.length} mismatches`);
  assert.ok(comparedFrames >= 500, `${comparedFrames} frames compared`);
});

test('D3: the face brightness (EventMgr::SetBright -> GrpMgr::ChangeHSB) palettes equal the guest over every palette word', () => {
  const hv = JSON.parse(fs.readFileSync(path.join(ROOT, 'tests', 'fixtures', 'rop4-parity-dialogue', 'hsb-vectors.json'), 'utf8'));
  for (const [level, sha] of Object.entries(hv.levels)) {
    const out = Buffer.alloc(hv.count * 2);
    for (let w = 0; w < hv.count; w += 1) out.writeUInt16LE(changeHsb565v4(w, 0, 0, Number(level), hv.key), w * 2);
    assert.equal(crypto.createHash('sha256').update(out).digest('hex'), sha, `brightness ${level}`);
  }
});
