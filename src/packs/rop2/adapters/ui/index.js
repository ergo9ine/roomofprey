// @ts-check
/* RoP2 HOST ADAPTER LAYER — uniform entry point (adapter owner).
 *
 * Turns the committed pure modules into mountable browser-surface adapters so
 * the final src/app.js wiring is a handful of calls. See contract.js for the
 * ctx shape and the uniform lifecycle every returned adapter implements:
 *   mount / tick(dtMs) / paint / handlePointer(lx,ly) / handleClientPointer /
 *   handleKey / dismiss / unmount / status
 * plus per-surface extras (audio.handle(event), saves.saveRun(), title.plan()).
 *
 * Isolation guarantees:
 *  - audio.js  — the ONLY file in the pack that touches Web Audio /
 *                HTMLAudioElement (executes src/game/rop2/audio.js intents
 *                against src/resources/rop2/audio-manifest.js paths).
 *  - saves.js  — the ONLY file that touches localStorage (native records via
 *                src/game/rop2/saves.js under the ROP2_PACK.storage keys).
 *  - every session-facing call goes through ONE documented `ctx.session`
 *    seam object per adapter (callSeam) — the vm-rop2/state2/boot refactor
 *    only has to keep this seam's method names, not the adapters.
 *
 * Dataset keys published (headless-assertable, following the committed
 * rop2Menu/rop2MenuPaint/rop2Band convention): rop2Title*, rop2Select*,
 * rop2Acq*, rop2GameOver*, rop2Credits*, rop2Audio*, rop2Save* — the full
 * list is documented in each adapter's header.
 */
import { createRoP2TitleAdapter } from './title.js';
import { createRoP2SelectAdapter } from './select.js';
import { createRoP2AcquisitionAdapter } from './acquisition.js';
import { createRoP2GameOverAdapter } from './game-over.js';
import { createRoP2CreditsAdapter } from './credits.js';
import { createRoP2CollectionHubAdapter } from './collection-hub.js';
import { createRoP2AudioAdapter } from './audio.js';
import { createRoP2SavesAdapter } from './saves.js';
import { DEFAULT_TICK_MS as ROP2_HOST_TICK_MS, makeFrameClock } from '../../../../platform/primitives/frame-clock.js';
import { SURFACE_ADAPTER_LIFECYCLE as ROP2_ADAPTER_LIFECYCLE } from '../../../../platform/shell/surface-contract.js';

export {
  createRoP2TitleAdapter,
  createRoP2SelectAdapter,
  createRoP2AcquisitionAdapter,
  createRoP2GameOverAdapter,
  createRoP2CreditsAdapter,
  createRoP2CollectionHubAdapter,
  createRoP2AudioAdapter,
  createRoP2SavesAdapter,
  ROP2_ADAPTER_LIFECYCLE,
  ROP2_HOST_TICK_MS,
  resolveRoP2InstalledElementOwner,
  makeFrameClock,
};

/**
 * @typedef {{ rop2GameStarted?: boolean, rop2Menu?: any, rop2OptOverlay?: any, rop2Qm?: any, rop2Mini?: any, rop2CollectionHub?: any, rop2Title?: any, rop2PendingLoadWhat3?: boolean, session?: any }} RoP2InstalledElementOwnerInput
 * @typedef {Record<string, any>} RoP2HostAdaptersMap
 */

/**
 * @param {any} rop2Menu
 * @returns {string | null}
 */
function resolveMenuElementOwner(rop2Menu) {
  if (!rop2Menu || typeof rop2Menu.isOpen !== 'function' || !rop2Menu.isOpen()) return null;
  const msnap = typeof rop2Menu.snapshot === 'function' ? rop2Menu.snapshot() : rop2Menu.state;
  if (msnap && !msnap.overview && (msnap.installed ?? msnap.tab) === 4) return 'OptMenu';
  return 'GameMenu';
}

/**
 * @param {boolean} rop2GameStarted
 * @param {any} session
 * @returns {string | null}
 */
function resolveGameStartedElementOwner(rop2GameStarted, session) {
  if (!rop2GameStarted) return null;
  const snap = session && typeof session.snapshot === 'function' ? session.snapshot() : null;
  const wait = snap !== null ? snap?.wait : session?.wait;
  if (wait === 'loader' || wait === 'minigame' || snap?.pendingLoader != null || session?.pendingLoader != null) {
    return 'LoadFrame';
  }
  const eventOwns = (snap?.queue?.length ?? 0) > 0 || (wait !== 'none' && wait != null);
  return eventOwns ? 'EventMgr' : 'GameFrame';
}

/**
 * @param {any} rop2CollectionHub
 * @returns {string | null}
 */
function resolveCollectionElementOwner(rop2CollectionHub) {
  if (!rop2CollectionHub || typeof rop2CollectionHub.status !== 'function') return null;
  const csnap = rop2CollectionHub.status();
  if (!csnap || !csnap.mounted) return null;
  // ORIGINAL-BUG P2-S16-R2-V01: CharMenu_OnMsgOpen @0x2fabc (@0x2fb18) installs ungated MainFrame_ShowNotifySM @0x5c014, arming main-menu BGM on out-of-game Collection resume
  // ORIGINAL-BUG P2-S07-R2-13: CharMenu_OnMsgOpen @0x2fabc installs ungated MainFrame_ShowNotifySM @0x5c014 even before a run starts
  return csnap.view === 'char' ? 'CharMenu' : 'Collection';
}

/**
 * @param {any} rop2Title
 * @returns {string | null}
 */
function resolveTitleElementOwner(rop2Title) {
  if (!rop2Title || typeof rop2Title.status !== 'function') return null;
  const tsnap = rop2Title.status();
  if (!tsnap || !tsnap.mounted) return null;
  if (tsnap.phase === 'title' || tsnap.phase === 'title-exit') return 'Title';
  if (tsnap.phase === 'menu') return 'MenuFrame';
  return null;
}

/* Resolve which native element currently owns the screen in Pack 2.
 *
 * Native element registration (MainFrame_ElementAt @0x5b980):
 * - EventMgr_OnMsgEvent @0x39bec: MainFrame_GameShowNotifySM @0x5bfe8 (arms BGM if _bInGame != 0)
 * - GameMenu_SetElementFunc @0x45d2c: MainFrame_GameShowNotifySM @0x5bfe8 (arms BGM if _bInGame != 0)
 * - GameFrame_SetElementFunc @0x4336c: GameFrame_ShowNotify @0x43138 (arms BGM via SM_PlayBg(1))
 * - MiniGame_SetElementFunc @0x67d88: GameFrame_ShowNotify @0x43138 (arms BGM via SM_PlayBg(1))
 * - QuickMenu_OnMsgOpen @0x70a1c: MainFrame_GameShowNotifySM @0x5bfe8
 * - LoadFrame_SetElementFunc @0x5b53c: MainFrame_Null @0x5b884 for both hide/show (@0x5b568-@0x5b578; defers playback to next callback)
 * - OptMenu_OnMsgOpen @0x46dc4: frees BGM and registers MainFrame_Null @0x5b884 (stays silent)
 * - Out-of-game / title / ending screens register MainFrame_Null or Title_ShowNotify (stays silent)
 */
/**
 * @param {RoP2InstalledElementOwnerInput} [input]
 * @returns {string | null}
 */
function resolveRoP2InstalledElementOwner({
  rop2GameStarted = false,
  rop2Menu = null,
  rop2OptOverlay = null,
  rop2Qm = null,
  rop2Mini = null,
  rop2CollectionHub = null,
  rop2Title = null,
  rop2PendingLoadWhat3 = false,
  session = null,
} = {}) {
  if (rop2OptOverlay) return 'OptMenu';
  const menuOwner = resolveMenuElementOwner(rop2Menu);
  if (menuOwner) return menuOwner;
  if (rop2Qm && rop2Qm.open) return 'GameMenu';
  if (rop2Mini) return 'MiniGame';
  const startedOwner = resolveGameStartedElementOwner(rop2GameStarted, session);
  if (startedOwner) return startedOwner;
  if (rop2PendingLoadWhat3) return 'LoadFrame';
  const collectionOwner = resolveCollectionElementOwner(rop2CollectionHub);
  if (collectionOwner) return collectionOwner;
  return resolveTitleElementOwner(rop2Title);
}

/* One-call mount of the whole layer. `only` restricts the set (a mount-order
 *  driven wiring may create audio/saves first and the visual surfaces later).
 *  NOTE: the collection HUB (collection-hub.js) is exported above but NOT
 *  registered here — it is a pre-game singleton app.js owns directly (it
 *  mounts from the title start menu, outside the in-game adapter set). */
/**
 * @param {any} [ctx]
 * @param {{ only?: string[] | null, autoMount?: boolean }} [options]
 * @returns {RoP2HostAdaptersMap}
 */
export function createRoP2HostAdapters(ctx = {}, { only = null, autoMount = false } = {}) {
  const factories = {
    audio: createRoP2AudioAdapter,
    saves: createRoP2SavesAdapter,
    title: createRoP2TitleAdapter,
    select: createRoP2SelectAdapter,
    acquisition: createRoP2AcquisitionAdapter,
    gameover: createRoP2GameOverAdapter,
    credits: createRoP2CreditsAdapter,
  };
  /** @type {RoP2HostAdaptersMap} */
  const adapters = {};
  for (const [name, factory] of Object.entries(factories)) {
    if (only && !only.includes(name)) continue;
    const adapter = factory(ctx);
    if (autoMount) adapter.mount();
    adapters[name] = adapter;
  }
  return adapters;
}

