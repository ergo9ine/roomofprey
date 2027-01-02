/** Shared replay for tests/rop3-parity-room-mapimg.test.js: one native
 *  vector case (tools/rop-audit/rop3-mapimg-cpu.py) through
 *  src/packs/rop3/domain/world.js with the generator's callee models. */
import * as W from '../../src/packs/rop3/domain/world.js';
import { maxframe } from './rop3-world-replay.mjs';

const s8 = (v) => ((v & 0xff) << 24) >> 24;
const s16 = (v) => ((v & 0xffff) << 16) >> 16;
const hex = (b) => Buffer.from(b).toString('hex');

function drawLog(o) {
  switch (o.op) {
    case 'fill': return ['fill', o.x, o.y, o.w, o.h, o.color >>> 0];
    case 'fillBlend': return ['fillBlend', o.x, o.y, o.w, o.h, o.mode, o.color >>> 0];
    case 'clip': return ['clip', o.x, o.y, o.w, o.h, o.imgW, o.imgH, o.sx, o.sy, o.flip, o.angle, o.scaleX, o.scaleY, o.blend, o.alpha, o.mode, o.anchor];
    case 'effect': return ['effect', o.x, o.y, o.imgW, o.imgH, o.flip, o.angle, o.scaleX, o.scaleY, o.blend, o.alpha, o.mode, o.anchor];
    case 'sprite': return ['spr', 4, o.action, o.dir, o.frame, o.x, o.y];
    case 'fillAlpha': return ['fillAlpha', o.x, o.y, o.w, o.h, o.pct, o.color >>> 0];
    case 'fillBlendAlpha': return ['fillBlendAlpha', o.x, o.y, o.w, o.h, o.mode, o.alphaPct, o.color >>> 0];
    case 'mapImg': return ['mapImg', o.x, o.y, o.w, o.h, o.sx, o.sy, o.effect];
    case 'mask': return ['mask', o.x, o.y, o.shape, o.radius];
    default: return [o.op];
  }
}

export function replayMapImgCase(c) {
  const log = [];
  let frame = 0;
  const opts = { fgiOption: 0, bgiOption: 0 };
  const env = {
    loadImage: (name) => { log.push(['img', name]); const d = c.images[name]; return d ? { w: d[0], h: d[1] } : { w: 0, h: 0 }; },
    loadFgiSprite: (a, b) => log.push(['sprload', a, b]),
    fgiMaxFrame: (action, dir) => maxframe(4, action, dir),
    frameCount: () => frame,
    change255Alpha: (v) => v, // the generator stubs DM_change255Alpha as identity
    freePinLight: () => log.push(['pinfree']),
    rand: (lo) => lo,
  };
  const w = W.createRoP3World({ lcdW: c.lcd[0], lcdH: c.lcd[1], env });
  const emit = { push: (o) => log.push(drawLog(o)) };
  const trace = [];
  for (const [name, ...a] of c.ops) {
    log.length = 0;
    switch (name) {
      case 'mapload': W.mapLoad(w, a[0], a[1]); break;
      case 'opt': if (a[0] === 3) opts.fgiOption = a[1]; else opts.bgiOption = a[1]; break;
      case 'frame': frame = a[0]; break;
      case 'shake': w.cam[W.CAM.SHAKE_X] = a[0]; w.cam[W.CAM.SHAKE_Y] = a[1]; break;
      case 'poke16': w.map[a[0]] = a[1] & 0xff; w.map[a[0] + 1] = (a[1] >> 8) & 0xff; break;
      case 'poke8': w.map[a[0]] = a[1] & 0xff; break;
      case 'Map_setBgiType': W.mapSetBgiType(w, a[0], a[1], a[2]); break;
      case 'Map_setFgiRgbType': W.mapSetFgiRgbType(w, a[0], a[1], a[2], a[3]); break;
      case 'Map_setDirectCameraPixel': W.mapSetDirectCameraPixel(w, s16(a[0]), s16(a[1])); break;
      case 'Map_setSmoothCameraPixel': W.mapSetSmoothCameraPixel(w, s16(a[0]), s16(a[1])); break;
      case 'Map_procCamera': W.mapProcCamera(w); break;
      case 'loop': for (let i = 0; i < a[1]; i += 1) W.mapProcCamera(w); break;
      case 'Map_setPinLight': W.mapSetPinLight(w); break;
      case 'Map_drawMap': W.mapDrawMap(w, a[0], {}, { ...opts, emit: (o) => log.push(drawLog(o)) }); break;
      case 'Map_drawTape': W.mapDrawTape(w, emit); break;
      case 'Map_drawFireEffect': W.mapDrawFireEffect(w, emit); break;
      case 'Map_drawBgi': W.mapDrawBgi(w, emit, opts); break;
      case 'Map_drawFgi': W.mapDrawFgi(w, emit, opts); break;
      default: throw new Error(`no JS twin for ${name}`);
    }
    trace.push([name, hex(w.map), hex(w.cam), log.map((e) => [...e])]);
  }
  return trace;
}

