// @ts-check
import {
  createRoP2CollectionHubAdapter, createRoP2HostAdapters,
} from '../ui/index.js';
import { sceneMusicByteOf, drainRop2Audio } from './audio.js';
import { createRop2HostContext, buildRop2HostArt, ensureRop2HostArt } from './host-art.js';
import { createRop2SessionSeam } from './seams.js';
import { rop2VmFnOf, rop2InstalledElementOwner, rop2HubKwImage, openRop2CollectionHub, publishRop2WaitState, buildRop2RunDigest } from './shared.js';

/**
 * The loader frame (LoadFrame lw3/lw5) runs GameFrame_ReleaseRes: the
 * abandoned run's EventMgr state dies (initTemp), so a later map load never
 * finds a parked script, pending request or banked op24 latch.
 * @param {any} c
 * @returns {void}
 */
export function releaseRop2RunInterpreter(c) {
  c.recoverRop2PendingProfile?.();
  c.rop2.menuLoading = null;
  const s = c.rop2.session;
  try {
    s.endEventToIdle();
    s.pendingRequest = null;
    s.pendingMapId = null;
    s.pendingEventDispatch = null;
    s.op21HandoffFrame = false;
    s.ev45a = 0;
    // S18-R4-05: do NOT clear s.playTimePaused. G+0x38 is a process-lifetime
    // byte preserved across GameFrame_ReleaseRes @ 0x44c70 and LoadGame @ 0x42298.
  } catch { /* expected: a halted VM stays halted; the load reports it */ }
}

/**
 * Install the session bridge (session seam, host context, adapter set, hub)
 * and publish its API on the shared host context `c`.
 * @param {any} c
 * @returns {any}
 */
export function createRop2SessionBridgeHost(c) {
  const rop2Session = createRop2SessionSeam(c);
  const hostCtx = createRop2HostContext(c, rop2Session);
  c.state.session.sessionObj = rop2Session;
  c.state.session.hostCtx = hostCtx;
  c.state.session.host = createRoP2HostAdapters(hostCtx);
  // The collection HUB is a pre-game singleton (start-menu row 3), owned here
  // rather than by the in-game adapter set: it mounts from the title start
  // menu before any run starts and paints over the title canvas.
  c.state.session.collectionHub = createRoP2CollectionHubAdapter(hostCtx);
  const api = {
    rop2HubKwImage: /** @param {any} idx */ (idx) => rop2HubKwImage(c, idx),
    rop2VmFn: /** @param {any} name */ (name) => rop2VmFnOf(c, name),
    rop2InstalledElementOwner: () => rop2InstalledElementOwner(c),
    openRop2CollectionHub: () => openRop2CollectionHub(c),
    buildRop2HostArt: () => buildRop2HostArt(c),
    ensureRop2HostArt: () => ensureRop2HostArt(c),
    rop2PublishWaitState: /** @param {any} snap */ (snap) => publishRop2WaitState(c, snap),
    runDigest: () => buildRop2RunDigest(c),
    sceneMusicByte: /** @param {any} mapId */ (mapId) => sceneMusicByteOf(c, mapId),
    drainRop2Audio: () => drainRop2Audio(c),
    rop2ReleaseRunInterpreter: () => releaseRop2RunInterpreter(c),
  };
  Object.assign(c, api);
  return api;
}
