/** Shared replay for tests/rop3-parity-room-camera.test.js: runs one native
 *  vector case (tools/rop-audit/rop3-world-cpu.py) through
 *  src/packs/rop3/domain/world.js with the SAME deterministic callee models the
 *  generator stubs, and returns the per-call trace in the generator's shape. */
import * as W from '../../src/packs/rop3/domain/world.js';

const s8 = (v) => ((v & 0xff) << 24) >> 24;
const s16 = (v) => ((v & 0xffff) << 16) >> 16;
const hex = (b) => Buffer.from(b).toString('hex');

export function maxframe(bank, action, dir) {
  return ((bank * 7 + (action & 0xff) * 3 + (dir & 0xff)) % 6) + 1;
}

const FN = {
  Map_setEvtDirectCamera: (w, a) => W.mapSetEvtDirectCamera(w, s16(a[0]), s16(a[1])),
  Map_setEvtSmoothCamera: (w, a) => W.mapSetEvtSmoothCamera(w, s16(a[0]), s16(a[1]), s8(a[2]), a[3] & 0xff),
  Map_setZoomIn: (w, a) => W.mapSetZoomIn(w, s16(a[0]), s16(a[1]), s8(a[2])),
  Map_setZoomOut: (w, a) => W.mapSetZoomOut(w, a[0] | 0),
  Map_setFlashLight: (w, a) => W.mapSetFlashLight(w, a[0]),
  Map_setFlashLightZoom: (w, a) => W.mapSetFlashLightZoom(w, a[0], a[1] | 0),
  Map_setBlind: (w, a) => W.mapSetBlind(w, a[0], a[1] | 0),
  Map_SetEffFlash: (w, a) => W.mapSetEffFlash(w, a[0], a[1]),
  Map_SetEffShakeMove: (w, a) => W.mapSetEffShakeMove(w, a[0], a[1]),
  Map_setCircleOnOff: (w, a) => W.mapSetCircleOnOff(w, a[0]),
  Map_setMapReverse: (w, a) => W.mapSetMapReverse(w, a[0]),
  Map_setMapDelete: (w, a) => W.mapSetMapDelete(w, a[0], a[1]),
  Map_setFadeInOUt: (w, a) => W.mapSetFadeInOut(w, a[0], a[1], a[2] | 0, a[3] | 0),
  Map_setToneAlpha: (w, a) => W.mapSetToneAlpha(w, a[0], a[1], a[2] | 0, a[3] | 0, a[4] | 0),
  Map_changeToneAlpha: (w, a) => W.mapChangeToneAlpha(w, a[0] | 0, a[1] | 0, a[2] | 0),
  Map_setFireEffect: (w, a) => W.mapSetFireEffect(w, a[0]),
  Map_SetEffCoverIn: (w, a) => W.mapSetEffCoverIn(w, a[0], a[1]),
  Map_SetEffCoverOut: (w, a) => W.mapSetEffCoverOut(w, a[0], a[1]),
  Map_setEffScroll: (w, a) => W.mapSetEffScroll(w, s16(a[0]), s16(a[1]), s8(a[2])),
  Map_SetEffShake: (w, a) => W.mapSetEffShake(w, a[0]),
  Map_setPinLight: (w) => W.mapSetPinLight(w),
  Map_setSmoothCameraPixel: (w, a) => W.mapSetSmoothCameraPixel(w, s16(a[0]), s16(a[1])),
  Map_setDirectCameraPixel: (w, a) => W.mapSetDirectCameraPixel(w, s16(a[0]), s16(a[1])),
  Map_procCamera: (w) => W.mapProcCamera(w),
  Map_procMovingCamera: (w) => W.mapProcMovingCamera(w),
  Cursor_procCursor: (w) => W.cursorProcCursor(w),
  Map_drawMap: (w, a, log, c) => W.mapDrawMap(w, a[0], {
    def: c.lists.def, top: c.lists.top, par: c.lists.par,
    col: (kind, idx) => c.cols[`${kind}:${idx}`],
  }, { fgiOption: c.fgi !== 0, bgiOption: (c.bgi ?? 0) !== 0, particles: c.particles !== 0, emit: (o) => log.push(drawLog(o)) }),
  Cursor_drawCursor: (w, a, log) => W.cursorDrawCursor(w, (op) => {
    log.push(cursorLog(op));
  }),
  Cursor_forTouchMoveY: (w, a) => W.cursorForTouchMoveY(w, s16(a[0])),
  Cursor_forTouchMoveX: (w, a) => W.cursorForTouchMoveX(w, s16(a[0])),
  Cursor_moveAndCheck: (w, a) => W.cursorMoveAndCheck(w, a[0]),
  Cursor_moveX: (w, a) => W.cursorMoveX(w, s16(a[0])),
  Cursor_moveY: (w, a) => W.cursorMoveY(w, s16(a[0])),
  Cursor_setNextMove: (w, a) => W.cursorSetNextMove(w, a[0], s16(a[1]), s16(a[2]), s8(a[3])),
  Cursor_pressOkKey: (w) => W.cursorPressOkKey(w),
  Cursor_doingOkKey: (w) => W.cursorDoingOkKey(w),
  Cursor_setItemCursor: (w, a) => W.cursorSetItemCursor(w, s16(a[0]), s16(a[1])),
  Cursor_changeCursor: (w, a) => W.cursorChangeCursor(w, a[0]),
  Cursor_changeItem: (w, a) => W.cursorChangeItem(w, s16(a[0])),
  Cursor_changeHandCursor: (w) => W.cursorChangeHandCursor(w),
  Cursor_moveCenter: (w, a) => W.cursorMoveCenter(w, a[0]),
  Cursor_checkMapEdge: (w) => W.cursorCheckMapEdge(w),
  Cursor_setShow: (w, a) => W.cursorSetShow(w, a[0]),
};

function cursorLog(o) {
  if (o.kind === 'sprite') return ['spr', o.bank, o.action, o.dir, o.frame, o.x, o.y];
  return ['effect', o.x, o.y, 1000 + o.child, 2000 + o.child, o.flip, o.angle, o.scaleX, o.scaleY, o.blend, o.alpha, o.mode, o.anchor];
}

function drawLog(o) {
  switch (o.op) {
    case 'fill': return ['fill', o.x, o.y, o.w, o.h, o.color >>> 0];
    case 'fillAlpha': return ['fillAlpha', o.x, o.y, o.w, o.h, o.pct, o.color >>> 0];
    case 'fillBlend': return ['fillBlend', o.x, o.y, o.w, o.h, o.mode, o.color >>> 0];
    case 'fillBlendAlpha': return ['fillBlendAlpha', o.x, o.y, o.w, o.h, o.mode, o.alphaPct, o.color >>> 0];
    case 'object': return ['object', o.kind, o.idx, o.x, o.y, o.effect, o.alpha];
    case 'mapImg': return ['mapImg', o.x, o.y, o.w, o.h, o.sx, o.sy, o.effect];
    case 'mask': return ['mask', o.x, o.y, o.shape, o.radius];
    case 'lcdShape': return ['lcdShape', o.cx, o.cy, o.mode, o.a, o.b];
    case 'sprite': return ['spr', o.slot === 0x28 ? 3 : o.slot === 'fgi' ? 4 : 2, o.action, o.dir, o.frame, o.x, o.y];
    case 'clip': return ['clip', o.x, o.y, o.w, o.h, o.imgW, o.imgH, o.sx, o.sy, o.flip, o.angle, o.scaleX, o.scaleY, o.blend, o.alpha, o.mode, o.anchor];
    case 'effect': return ['effect', o.x, o.y, o.imgW, o.imgH, o.flip, o.angle, o.scaleX, o.scaleY, o.blend, o.alpha, o.mode, o.anchor];
    case 'cursor': return cursorLog(o);
    default: return [o.op];
  }
}

export function replayWorldCase(c) {
  let rng = c.seed >>> 0;
  let skipByte = 0;
  let now = 0;
  let banner = 0;
  const log = [];
  const env = {
    skip: () => skipByte !== 0,
    rand: (lo, hi) => { rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0; return lo + ((rng >>> 16) % (hi - lo + 1)); },
    canMoveMap: (d) => d >= 0 && ((c.canMove >> d) & 1) === 1,
    objects: () => c.objects,
    curScrCheck: () => log.push(['scr']),
    okKey: (id) => log.push(['ok', id]),
    moveEdge: (d) => log.push(['edge', d]),
    timerPause: () => { log.push(['tp', 1]); log.push(['rtp', 1]); },
    particle: (x, y) => log.push(['par', x, y]),
    itemCount: () => c.itemCount,
    changeUseItem: (id) => log.push(['use', id]),
    initUseChar: () => log.push(['initUse']),
    now: () => now,
    scrollMaxFrame: (action) => maxframe(2, action, 0),
    cursorMaxFrame: (bank, action, dir) => maxframe(bank, action, dir),
    coverImgH: () => c.coverH,
    coverDrawn: (action, frame) => { const m = s8(maxframe(3, action, 0)); return frame > m || frame < 0 ? 0 : frame; },
    scrollDrawn: (action, frame) => { const m = s8(maxframe(2, action, 0)); return frame > m || frame < 0 ? 0 : frame; },
    vibrate: (ms) => log.push(['vib', ms]),
    loadImage: (name) => { log.push(['img', name]); const d = c.images?.[name]; return d ? { w: d[0], h: d[1] } : { w: 0, h: 0 }; },
    freePinLight: () => log.push(['pinfree']),
    loadSpr: (off) => log.push(['load', off]),
    releaseSpr: (off) => log.push(['rel', off]),
    fgiMaxFrame: (action, dir) => maxframe(4, action, dir),
    change255Alpha: (v) => v, // the generator stubs DM_change255Alpha as identity
    frameCount: () => 0,
  };
  const w = W.createRoP3World({ lcdW: c.lcd[0], lcdH: c.lcd[1], env });
  const trace = [];
  for (const o of c.ops) {
    log.length = 0;
    const [name, ...a] = o;
    if (name === 'load') {
      W.mapLoad(w, a[0], a[1]);
    } else if (name === 'curinit') {
      banner = a[0];
      W.cursorInitValue(w, banner, c.cash);
    } else if (name === 'skip') {
      skipByte = a[0];
    } else if (name === 'set') {
      const [k, v] = a;
      if (k === 'mtype') w.cameraMoveType = s8(v);
      else if (k === 'dbl') w.isDoubleClick = v & 0xff;
      else if (k === 'mtime') w.mouseCTime = v;
      else if (k === 'now') now = v;
      else if (k === 'fast') w.isFastMotionSet = v & 0xff;
      else if (k === 'alert') w.isCursorAllert = v & 0xff;
    } else if (name === 'loop') {
      for (let i = 0; i < a[1]; i += 1) FN[a[0]](w, [], log, c);
    } else {
      const fn = FN[name];
      if (!fn) throw new Error(`replay: no JS twin for ${name}`);
      fn(w, a, log, c);
    }
    trace.push([name, hex(w.cam), hex(w.cur), w.cameraState, s8(w.cameraMoveType), w.sprFrame[0], w.sprFrame[1],
      w.isDoubleClick, w.mouseCTime, w.isFastMotionSet, w.playMotCnt, w.isCursorAllert, w.bCursorCheckPoint,
      log.map((e) => [...e])]);
  }
  return trace;
}
