// @ts-check

/** Condition-patch entries, chunk 2 of 3 (verbatim apply logic). */

import {
  conditionNode,
  conditionSignature,
  branchTableMatches,
  wrapBareStreamWithItemGuard,
  prependItemGuard,
} from './shared.js';

export const CONDITION_PATCHES_2 = Object.freeze([
  {
    mapId: 32,
    chunkId: 7,
    approvedId: 'ROP1-B197 + ROP1-B167',
    // Approved ROP1-B197 (S02-W18): the APK's thrown-main-lever branch
    // sub[0] COND 11(22) -> fn 34 has no COND 6(1), so any held item replays
    // the lever line; the port inserts the wrong-item guard COND 11(22) &
    // COND 6(1) -> fn 2 before it (on top of Approved ROP1-B167).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[22,255,255] f34',
        'c6[1] c11[9,10,11] c11[18,19,20] c14[52] c9[5] f35',
        'c6[1] c11[18,19,20] c14[52] c9[5] f36',
        'c6[1] c11[18,19,20] c9[8] c14[52] f37',
        'c6[1] c11[18,19,20] c9[2] c14[52] f38',
        'c6[1] c11[18,19,20] c14[52] f39',
        'c6[1] c11[21,255,255] c14[52] f40',
        'c6[1] f2',
        'c11[21,255,255] f41',
        'c11[18,19,20] f42',
        'c11[23,255,255] f43',
        'f44',
      ])) return;
      table.branches.unshift([conditionNode(11, [22, 255, 255]), conditionNode(6, [1]),
        { kind: 'func', id: 2 }]);
    },
  },
  {
    mapId: 5,
    chunkId: 12,
    approvedId: 'ROP1-B199 + ROP1-B189',
    // Approved ROP1-B199 (S02-X01): the APK's antenna branch sub[1]
    // COND 6(1) & COND 14(17) -> fn 28 lacks the COND 11(34) precondition
    // its sibling fn 29 branch carries, so the antenna fishes the key out
    // while the cabinet is still in place; the port adds COND 11(34) after
    // COND 6(1), on top of Approved ROP1-B189's inserted wrong-item guard.
/** @param {any} nodes */ apply(nodes) {
      const table = /** @type {{ kind?: string, branches: any[][] } | undefined} */ (nodes[0]);
      const branch = table?.kind === 'branch'
        ? table.branches.find((entry) => conditionSignature(entry) === 'c6[1] c14[17] f28')
        : undefined;
      if (branch === undefined) return;
      branch.splice(1, 0, conditionNode(11, [34, 255, 255]));
    },
  },
  {
    mapId: 1,
    chunkId: 6,
    approvedId: 'ROP1-B200',
    // Approved ROP1-B200 (S02-X02): the APK's overturned waste bin event 6
    // has no COND 6(1) item branch, so any held item takes the bare-hand
    // action F14 (the lighter) instead of the wrong-item line F10 the
    // neighbouring objects use; the port inserts COND 6(1) -> fn 10 first.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[7,255,255] f13',
        'f14',
      ])) return;
      table.branches.unshift([conditionNode(6, [1]), { kind: 'func', id: 10 }]);
    },
  },
  {
    mapId: 1,
    chunkId: 7,
    approvedId: 'ROP1-B201',
    // Approved ROP1-B201 (S02-X03): the APK's spilled waste event 7 (second
    // zone of the bin) has the same cursor-blind table as event 6, so any
    // held item takes the bare-hand action F14 (the lighter) instead of the
    // wrong-item line F10; the port inserts COND 6(1) -> fn 10 first.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[7,255,255] f13',
        'f14',
      ])) return;
      table.branches.unshift([conditionNode(6, [1]), { kind: 'func', id: 10 }]);
    },
  },
  {
    mapId: 3,
    chunkId: 16,
    approvedId: 'ROP1-B202',
    // Approved ROP1-B202 (S02-X04): the APK's bed-sheet event 16 is the bare
    // stream C13(1) -> F25 with no COND 6(1), so any held item takes the
    // spanner; the port replaces it with the map 4 event 7 form
    // C13(1) & C6(1) -> F7 / C13(1) -> F25.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'c13[1] f25') return;
      const target = nodes[1];
      const table = {
        kind: 'branch',
        offset: 0,
        byteOffset: 0,
        count: 2,
        branchCount: 2,
        branches: [
          [conditionNode(13, [1]), conditionNode(6, [1]), { kind: 'func', id: 7 }],
          [conditionNode(13, [1]),
            { kind: 'func', id: 25, offset: target.offset, byteOffset: target.byteOffset }],
        ],
      };
      nodes.length = 0;
      nodes.push(table);
    },
  },
  {
    mapId: 33,
    chunkId: 2,
    approvedId: 'ROP1-B203',
    // Approved ROP1-B203 (S02-X05): the APK's closed front-door event 2 has
    // only C11(153) -> F2 (open door / ending) and the unconditional F3 (the
    // 58-line final scene), so any held item on the closed door starts the
    // ending instead of the wrong-item line F8; the port inserts
    // COND 6(1) -> fn 8 before the shipped branches.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[153,255,255] f2',
        'f3',
      ])) return;
      table.branches.unshift([conditionNode(6, [1]), { kind: 'func', id: 8 }]);
    },
  },
  {
    mapId: 2,
    chunkId: 0,
    approvedId: 'ROP1-B204',
    // Approved ROP1-B204 (S02-X06): function 17 puts the searched pile
    // (sprite 0, os/_SPR_ANI_06 motion 1) into a motion with no collision box
    // (checkCollision 0x2ff8c rejects it), so the C11(15) -> F16
    // already-searched branch can never be selected again. The port appends
    // an event zone at the sprite's former box; the C11(15) guard keeps a
    // fresh first-cycle room (before the search) on the sprite-only scan.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[7];
      if (!branchTableMatches(table, [
        'c11[39,255,255] f0',
        'c11[16,255,255] f1',
        'c11[14,255,255] f2',
        'c11[12,255,255] f3',
        'c7[1] f4',
        'f5',
      ])) return;
      // The searched state always has bit 15. Bit 14 marks the revealed pile
      // and is the only gate on the visit-time search (chunk 7 branch 2), so
      // an entry after the reveal but before the search must create the zone
      // too. Both banks are global, so an unrelated room can clear bit 14
      // later while bit 15 stays set; test both bits in separate guarded
      // alternatives (a flat list would stop at the first false condition)
      // and let the ifAbsent guard drop the second identical zone.
      const zone = () => {
        const node = conditionNode(3, [98, 0, 151, 0, 13, 13, 7]);
        node.ifAbsent = true;
        return node;
      };
      nodes.push({
        kind: 'branch',
        offset: 0,
        byteOffset: 0,
        count: 2,
        branchCount: 2,
        branches: [
          [conditionNode(11, [15, 255, 255]), zone()],
          [conditionNode(11, [14, 255, 255]), zone()],
        ],
      });
    },
  },
  {
    mapId: 2,
    chunkId: 4,
    approvedId: 'ROP1-B204',
    // Approved ROP1-B204 (S02-X06): the same zone is created in the visit
    // where event 4 runs F13 (the light/search action that sets bit 14 and
    // _SPR_ANI_06 motion 0) so function 16 becomes selectable immediately
    // after function 17 without a room reload; the branch order and targets
    // stay shipped. ifAbsent covers the case where unrelated rooms cleared
    // bits 13/14 while the searched bit 15 survives: the entry already
    // created the zone, and F13 must not append a second one.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[14,255,255] f11',
        'c11[13,255,255] f12',
        'f13',
      ])) return;
      const zone = conditionNode(3, [98, 0, 151, 0, 13, 13, 7]);
      zone.ifAbsent = true;
      table.branches[2].unshift(zone);
    },
  },
  {
    mapId: 24,
    chunkId: 0,
    approvedId: 'ROP1-B205',
    // Approved ROP1-B205 (S02-X07): function 24 (the chair/lamp-tube scene)
    // puts the lamp frame sprite 2 (os/_SPR_ANI_64) into motion 1, which has
    // no collision box (checkCollision 0x2ff8c rejects it), so after bit 117
    // the C11(117) -> F21 branch of chunk 7 can never be selected. The port
    // appends one event zone at the sprite's former box; motion 0 still has
    // its shipped box, so the sprite wins until the pick-up.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[113,119,114] c7[1] f0',
        'c11[113,119,114] f1',
        'c11[113,114,255] c7[1] f2',
        'c11[113,114,255] f3',
        'c11[118,255,255] f4',
        'c11[111,255,255] f5',
        'c7[1] f6',
        'f7',
      ])) return;
      nodes.push(conditionNode(3, [85, 0, 43, 0, 58, 6, 7]));
    },
  },
  {
    mapId: 24,
    chunkId: 0,
    approvedId: 'ROP1-B248 + ROP1-B17 + ROP1-B207',
    // Approved ROP1-B248 (S02-01): function 17 puts the chair sprite 1
    // (os/_SPR_ANI_65 motion 1) into the degenerate -1x-1 box (141,192,-1,-1),
    // which checkCollision 0x2ff8c still accepts, so the APK answers the
    // already-emptied line F16 on later visits; the port rejects the negative
    // box (Approved ROP1-B17) and the line can never be shown. The port appends
    // a guarded event zone at the chair's former motion-0 box (113,158,56,31)
    // whenever bit 117 is set or item 44 is held; motion 0 keeps its shipped
    // box, so the sprite wins until the pick-up. This patch must run before
    // Approved ROP1-B207 below, which rewrites the entry table this guard reads.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[113,119,114] c7[1] f0',
        'c11[113,119,114] f1',
        'c11[113,114,255] c7[1] f2',
        'c11[113,114,255] f3',
        'c11[118,255,255] f4',
        'c11[111,255,255] f5',
        'c7[1] f6',
        'f7',
      ])) return;
      const zone = () => {
        const node = conditionNode(3, [113, 0, 158, 0, 56, 31, 5]);
        node.ifAbsent = true;
        return node;
      };
      nodes.push({
        kind: 'branch',
        offset: 0,
        byteOffset: 0,
        count: 2,
        branchCount: 2,
        branches: [
          [conditionNode(11, [117, 255, 255]), zone()],
          [conditionNode(8, [44]), zone()],
        ],
      });
    },
  },
  {
    mapId: 24,
    chunkId: 5,
    approvedId: 'ROP1-B248',
    // Approved ROP1-B248 (S02-01): the same chair-former-box zone is created in
    // the visit where event 5 runs F17 (the pick-up), so function 16 becomes
    // selectable immediately after the pick-up without a room reload; the
    // branch order and targets stay shipped. ifAbsent covers re-entry, where
    // the entry patch above already created the zone.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] f8',
        'c11[117,255,255] f16',
        'c8[44] f16',
        'f17',
      ])) return;
      const zone = conditionNode(3, [113, 0, 158, 0, 56, 31, 5]);
      zone.ifAbsent = true;
      table.branches[3].unshift(zone);
    },
  },
  {
    mapId: 28,
    chunkId: 0,
    approvedId: 'ROP1-B206',
    // Approved ROP1-B206 (S02-X08): function 11 puts the opened drawer
    // sprite 0 (os/_SPR_ANI_80) into motion 2, which has no collision box
    // (checkCollision 0x2ff8c rejects it), so after bit 199 the C11(199) ->
    // F12 "drawer is empty" branch of chunk 9 can never be selected. The port
    // appends one event zone at the sprite's former box; motion 0 keeps its
    // shipped box, so the sprite wins until the pick-up.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[164,255,255] f0',
        'f1',
      ])) return;
      nodes.push(conditionNode(3, [153, 0, 113, 0, 51, 14, 9]));
    },
  },
  {
    mapId: 24,
    chunkId: 0,
    approvedId: 'ROP1-B207',
    // Approved ROP1-B207 (S02-X09): os/_SPR_ANI_70 motion 1 (set by the
    // first-cycle entry functions 1 and 3) is a mirrored record (x 10, y 0,
    // w -20, h -13), so checkCollision 0x2ff8c never hits and event 10's
    // first-cycle arm F28 can never be selected. The port creates an event
    // zone at the motion-2 box (100,85,19,12) inside those two first-cycle
    // branches only, so later cycles keep the shipped sprite box.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[113,119,114] c7[1] f0',
        'c11[113,119,114] f1',
        'c11[113,114,255] c7[1] f2',
        'c11[113,114,255] f3',
        'c11[118,255,255] f4',
        'c11[111,255,255] f5',
        'c7[1] f6',
        'f7',
      ])) return;
      /** @type {(index: number, expected: string) => void} */
      const addZone = (index, expected) => {
        const branch = table.branches[index];
        if (conditionSignature(branch) !== expected) return;
        branch.splice(branch.length - 1, 0, conditionNode(3, [100, 0, 85, 0, 19, 12, 10]));
      };
      addZone(1, 'c11[113,119,114] f1');
      addZone(3, 'c11[113,114,255] f3');
    },
  },
  {
    mapId: 0,
    chunkId: 8,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's wall-speaker event 8 is the
    // bare stream F16 with no COND 6(1), so any held item plays the bare-hand
    // line instead of the room's wrong-item F11; the port wraps the stream
    // with COND 6(1) -> fn 11 ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f16') return;
      wrapBareStreamWithItemGuard(nodes, 11);
    },
  },
  {
    mapId: 1,
    chunkId: 10,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's broken-wall event 10 is the
    // bare stream F24 with no COND 6(1), so any held item plays the bare-hand
    // line instead of the room's wrong-item F10; the port wraps the stream
    // with COND 6(1) -> fn 10 ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f24') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 1,
    chunkId: 16,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's half-open-drawer event 16 is
    // the bare stream F30 with no COND 6(1), so any held item plays the
    // bare-hand line instead of the room's wrong-item F10; the port wraps the
    // stream with COND 6(1) -> fn 10 ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f30') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 2,
    chunkId: 4,
    approvedId: 'ROP1-B222 + ROP1-B204',
    // Approved ROP1-B222 (S02-V01): the APK's light-switch event 4 has no
    // COND 6(1), so any held item takes the shipped switch arms instead of
    // the room's wrong-item F20; the port prepends COND 6(1) -> fn 20 to the
    // table Approved ROP1-B204 extends (the entry-zone branch stays last).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[14,255,255] f11',
        'c11[13,255,255] f12',
        'c3[98,0,151,0,13,13,7] f13',
      ])) return;
      prependItemGuard(table, 20);
    },
  },
  {
    mapId: 2,
    chunkId: 5,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's barred-gap event 5 is the bare
    // stream F14 with no COND 6(1), so any held item plays the bare-hand line
    // instead of the room's wrong-item F20; the port wraps the stream with
    // COND 6(1) -> fn 20 ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f14') return;
      wrapBareStreamWithItemGuard(nodes, 20);
    },
  },
  {
    mapId: 2,
    chunkId: 6,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's boxes-and-cans event 6 is the
    // bare stream F15 with no COND 6(1), so any held item plays the bare-hand
    // line instead of the room's wrong-item F20; the port wraps the stream
    // with COND 6(1) -> fn 20 ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f15') return;
      wrapBareStreamWithItemGuard(nodes, 20);
    },
  },
  {
    mapId: 2,
    chunkId: 7,
    approvedId: 'ROP1-B222 + ROP1-B204',
    // Approved ROP1-B222 (S02-V01): the APK's searched-pile event 7 has no
    // COND 6(1), so any held item takes the shipped search arms instead of
    // the room's wrong-item F20; the port prepends COND 6(1) -> fn 20. The
    // pile itself is only selectable through the Approved ROP1-B204 zone.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[15,255,255] f16',
        'c11[14,255,255] f17',
      ])) return;
      prependItemGuard(table, 20);
    },
  },
  {
    mapId: 4,
    chunkId: 11,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's drawer event 11 is the bare
    // stream F26 with no COND 6(1), so any held item plays the bare-hand line
    // instead of the room's wrong-item F10; the port wraps the stream with
    // COND 6(1) -> fn 10 ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f26') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 4,
    chunkId: 12,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's planks event 12 is the bare
    // stream F27 with no COND 6(1), so any held item plays the bare-hand line
    // instead of the room's wrong-item F10; the port wraps the stream with
    // COND 6(1) -> fn 10 ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f27') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 4,
    chunkId: 13,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's fallen-lamp event 13 is the
    // bare stream F28 with no COND 6(1), so any held item plays the bare-hand
    // line instead of the room's wrong-item F10; the port wraps the stream
    // with COND 6(1) -> fn 10 ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f28') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 4,
    chunkId: 14,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's device-above-the-door event 14
    // is the bare stream F29 with no COND 6(1), so any held item plays the
    // bare-hand line instead of the room's wrong-item F10; the port wraps the
    // stream with COND 6(1) -> fn 10 ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f29') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 4,
    chunkId: 15,
    approvedId: 'ROP1-B222',
    // Approved ROP1-B222 (S02-V01): the APK's paint-can event 15 is the bare
    // stream F30 with no COND 6(1), so any held item plays the bare-hand line
    // instead of the room's wrong-item F10; the port wraps the stream with
    // COND 6(1) -> fn 10 ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f30') return;
      wrapBareStreamWithItemGuard(nodes, 10);
    },
  },
  {
    mapId: 3,
    chunkId: 3,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's closed iron door event 3 has no
    // COND 6(1), so a held item on the closed door (the item cursor stays)
    // plays the bare-hand line F6 and a held item on the opened door walks
    // through (F4/F5); the port prepends COND 6(1) -> fn 7 (wrong item).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[22,255,255] f4',
        'c11[18,19,20] f5',
        'f6',
      ])) return;
      prependItemGuard(table, 7);
    },
  },
  {
    mapId: 4,
    chunkId: 3,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's closed door event 3 has no
    // COND 6(1), so a held item on the closed door plays the bare-hand line
    // F9 and a held item on the opened door walks through (F7/F8); the port
    // prepends COND 6(1) -> fn 10 (wrong item).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[29,255,255] f7',
        'c11[26,255,255] f8',
        'f9',
      ])) return;
      prependItemGuard(table, 10);
    },
  },
  {
    mapId: 5,
    chunkId: 2,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's closed door event 2 has no
    // COND 6(1), so a held item on the closed door plays the bare-hand line
    // F6 and a held item on the opened door walks through (F5); the port
    // inserts COND 13(1) & COND 6(1) -> fn 7 (wrong item) before its arms.
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c13[1] c11[37,255,255] f5',
        'c13[1] f6',
      ])) return;
      table.branches.unshift([
        conditionNode(13, [1]), conditionNode(6, [1]), { kind: 'func', id: 7 },
      ]);
    },
  },
  {
    mapId: 7,
    chunkId: 3,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's door event 3 is the bare stream
    // F10 with no COND 6(1), so a held item on the closed door plays the
    // bare-hand line and a held item on the opened door walks through; the
    // port wraps the stream with COND 6(1) -> fn 18 (wrong item) ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f10') return;
      wrapBareStreamWithItemGuard(nodes, 18);
    },
  },
  {
    mapId: 20,
    chunkId: 2,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's closed door event 2 has no
    // COND 6(1), so a held item on the closed door plays the bare-hand line
    // F8 (and F6/F7 with switch 90) and a held item on the opened door walks
    // through (F5); the port prepends COND 6(1) -> fn 11 (wrong item).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[91,255,255] f5',
        'c7[1] c11[90,255,255] f6',
        'c11[90,255,255] f7',
        'f8',
      ])) return;
      prependItemGuard(table, 11);
    },
  },
  {
    mapId: 20,
    chunkId: 3,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's door event 3 is the bare stream
    // F9 with no COND 6(1), so any held item plays the bare-hand line instead
    // of the room's wrong-item F11; the port wraps the stream with
    // COND 6(1) -> fn 11 ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f9') return;
      wrapBareStreamWithItemGuard(nodes, 11);
    },
  },
  {
    mapId: 20,
    chunkId: 4,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's door event 4 is the bare stream
    // F10 with no COND 6(1), so any held item plays the bare-hand line
    // instead of the room's wrong-item F11; the port wraps the stream with
    // COND 6(1) -> fn 11 ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f10') return;
      wrapBareStreamWithItemGuard(nodes, 11);
    },
  },
  {
    mapId: 21,
    chunkId: 2,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's door event 2 is the bare stream
    // F5 with no COND 6(1), so a held item on the closed door plays the
    // bare-hand line and a held item on the opened door walks through; the
    // port wraps the stream with COND 6(1) -> fn 8 (wrong item) ahead of it.
/** @param {any} nodes */ apply(nodes) {
      if (conditionSignature(nodes) !== 'f5') return;
      wrapBareStreamWithItemGuard(nodes, 8);
    },
  },
  {
    mapId: 29,
    chunkId: 2,
    approvedId: 'ROP1-B223',
    // Approved ROP1-B223 (S02-V02): the APK's closed door event 2 has no
    // COND 6(1), so a held item on the closed door plays the bare-hand line
    // F4 and a held item on the opened door walks through (F3); the port
    // prepends COND 6(1) -> fn 7 (wrong item).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c11[145,255,255] f3',
        'f4',
      ])) return;
      prependItemGuard(table, 7);
    },
  },
  {
    mapId: 5,
    chunkId: 13,
    approvedId: 'ROP1-B269',
    // Approved ROP1-B269 (S02-01): the APK's Map 5 floor scratch mark queues empty F8 after bit 37, so the port drops the c11(37) arm and answers F30 (APK silent, port F30).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c6[1] f7',
        'c11[37,255,255] f8',
        'c11[33,255,255] f30',
        'c11[32,255,255] f17',
        'f31',
      ])) return;
      table.branches.splice(1, 1);
      table.count = table.branches.length;
      table.branchCount = table.branches.length;
    },
  },
  {
    mapId: 3,
    chunkId: 18,
    approvedId: 'ROP1-B270',
    // Approved ROP1-B270 (S02-04): the APK's sprite-1 wait ends silent before switch 18, so the port appends c13(1) -> f16 as the bare-hand fallback (APK silent, port F16).
/** @param {any} nodes */ apply(nodes) {
      const table = nodes[0];
      if (!branchTableMatches(table, [
        'c13[1] c11[18,19,255] c6[1] f7',
        'c13[1] c11[18,19,255] f30',
        'c13[1] c6[1] f7',
        'c13[1] c11[18,255,255] f31',
      ])) return;
      table.branches.push([conditionNode(13, [1]), { kind: 'func', id: 16 }]);
      table.count = table.branches.length;
      table.branchCount = table.branches.length;
    },
  },
]);
