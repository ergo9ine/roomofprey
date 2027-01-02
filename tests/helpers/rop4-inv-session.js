/** Test harness: the native Inventory frame (src/ui/rop4/frames/inventory.js) over a running pack-4 session (the corridor replays of
 *  tests/rop4-audit-H8-reach.test.js): the frame host of tests/helpers/rop4-hud-host.js with the Inventory as frame 3, its seam over the
 *  session's game (src/game/rop4/invlive4.js, the cells the page uses), the served catalog tables, and real pointer taps on the frame's
 *  own collision rectangles (the same path a player's finger takes). */
import fs from 'node:fs';
import path from 'node:path';
import { createInventory } from '../../src/packs/rop4/presentation/ui/frames/inventory.js';
import { createInvSeam } from '../../src/packs/rop4/domain/inventory-seam.js';
import { createLiveInvCells } from '../../src/packs/rop4/domain/inventory-live-cells.js';
import { createInvTables4 } from '../../src/packs/rop4/domain/inventory-tables.js';
import { createCollectGame } from '../../src/packs/rop4/application/collection.js';
import { emptyCommonLanes4 } from '../../src/packs/rop4/domain/common-record.js';
import { isItemCursor4 } from '../../src/packs/rop4/domain/cursor-type.js';
import { createMxFont, createCp949Encoder } from '../../src/packs/rop4/presentation/render/mx-text.js';
import { makeHudHost } from './rop4-hud-host.js';
import { ROOT } from './rop4-ui-assets.js';

let encoder = null;
const cp949 = () => (encoder ??= createCp949Encoder(createMxFont(JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'assets4', 'font-mx.json'), 'utf8')))));

/** @param {object} session the pack-4 VM session (its `game` is the live state) @param {object} content the served catalog */
export function openInventory(session, content, { slide = false } = {}) {
  const host = makeHudHost({ opt10: slide ? 1 : 0 });
  const cells = createLiveInvCells(() => session.game, () => null);
  const game = createCollectGame({ lanes: emptyCommonLanes4(), inGame: () => true, vm: () => session.game });
  host.game = game;
  host.inv = createInvSeam({
    tables: createInvTables4(content, cp949()), bag: cells.bag, cursorCells: cells.cursorCells, gdCells: cells.gdCells,
    camera: () => ({ x: 18, y: 0, w: 324, h: 240 }), playSound: (...a) => host.playSound(...a),
    hooks: { checkEventValue: () => session.eventWouldFire(2) },
  });
  host.gf.cursor = {
    isItemCursor: () => isItemCursor4(cells.cursorCells), itemIdx: () => cells.cursorCells.item,
    setShow() {}, checkObject() {}, changeCursor() {}, changeHandCursor() {},
  };
  host.gf.haveItem = (i) => host.inv.item.haveItem(i) === 1;
  host.gf.isHero = () => host.inv.gd.isHero() === 1;
  host.gf.setMissionSwitch = (i, v) => { session.setMissionSwitch4?.(i, v); };
  const events = []; // EventMgr::CheckAndDoEvent(-1, id) requests of the GameFrame (event 2 after the bag changed): the caller dispatches them
  host.gf.checkAndDoEvent = (_trigger, id) => { events.push(id); };
  host.factories[3] = createInventory;
  host.takeRequests();
  host.changeFrame(2, 3); // GameFrame::SelectMenu(1)
  const run = (n) => { for (let i = 0; i < n; i += 1) host.step(); };
  run(slide ? 60 : 8);
  const api = {
    host,
    seam: host.inv,
    events,
    /** The Inventory frame while it is up (null once ReturnFrame landed on the GameFrame). */
    get frame() { return host.frame.constructor.name === 'Inventory' ? host.frame : null; },
    get closed() { return host.frame.constructor.name !== 'Inventory'; },
    run,
    /** A tap (press + release) on frame `j` of component `comp`, then a few native frames. */
    tap(comp, j = 0, frames = 3) {
      const r = host.frame.ui.collisionRect(comp, j);
      const x = r.x + (r.w >> 1);
      const y = r.y + (r.h >> 1);
      host.pointer('press', x, y);
      run(2);
      host.pointer('release', x, y);
      run(frames);
    },
    tapCell(slot) { api.tap(2, slot % 8); },
    /** The merge button of comp 1 (frame 1). */
    tapMerge() { api.tap(1, 1); },
    /** Close with the close button (comp 25) and let the GameFrame run its first frames (GameFrame::Process: the bag-changed event 2). */
    close() {
      api.tap(25, 0, 3);
      for (let i = 0; i < 80 && !api.closed; i += 1) host.step();
      run(3);
    },
    /** Dismiss the item-get notices / messages with a release anywhere, until none is up. */
    dismissNotices(max = 8) {
      for (let i = 0; i < max && (host.inv.evt.isEvtPopup() || [4, 5, 6, 7].includes(host.frame.state)); i += 1) {
        host.pointer('press', 200, 150); run(2); host.pointer('release', 200, 150); run(24);
      }
    },
  };
  return api;
}
