/** Shared replay for tests/rop3-parity-room-evtfx.test.js (the
 *  tools/rop-audit/rop3-evtfx-cpu.py vectors) through src/packs/rop3/domain/event-effects.js. */
import * as E from '../../src/packs/rop3/domain/event-effects.js';

const s32 = (v) => v | 0;
const hex = (b) => Buffer.from(b).toString('hex');

export function replayEvtFxCase(c) {
  const fx = E.createEvtFx();
  let skip = 0;
  const trace = [];
  for (const [name, ...a] of c.ops) {
    switch (name) {
      case 'skip': skip = a[0]; break;
      case 'poke': fx.w8(a[0], a[1]); break;
      case 'loop': for (let i = 0; i < a[0]; i += 1) E.evtProcEvt(fx, skip !== 0); break;
      case 'EventMgr_setPTone': E.evtSetPTone(fx, skip !== 0, s32(a[0]), a[1] >>> 0, s32(a[2]), s32(a[3]), s32(a[4])); break;
      case 'EventMgr_setSTone': E.evtSetSTone(fx, skip !== 0, s32(a[0]), a[1] >>> 0, s32(a[2]), s32(a[3]), s32(a[4])); break;
      case 'EventMgr_changePTone': E.evtChangePTone(fx, skip !== 0, s32(a[0]), s32(a[1]), s32(a[2])); break;
      case 'EventMgr_changeSTone': E.evtChangeSTone(fx, skip !== 0, s32(a[0]), s32(a[1]), s32(a[2])); break;
      case 'EventMgr_setMosaic': E.evtSetMosaic(fx, skip !== 0, s32(a[0]), s32(a[1])); break;
      default: throw new Error(`no JS twin for ${name}`);
    }
    trace.push([name, hex(fx.bytes)]);
  }
  return trace;
}
