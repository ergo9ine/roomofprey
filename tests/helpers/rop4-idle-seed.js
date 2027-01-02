/** A stored slot-0 run at room idle of the first room (scene 163, the tutorial text already played): `Continue` from the title boots the
 *  page straight to room idle, which the in-process host tests cannot reach by tapping (the scene-163 tutorial box waits for the
 *  player's own action). Returns the localStorage seed ({ key: string }). */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP4Boot } from '../../src/packs/rop4/adapters/boot.js';
import { saveRoP4Slot } from '../../src/packs/rop4/application/save.js';

const A4 = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'assets4');

export async function idleSlotSeed() {
  const fetchJson = async (p) => JSON.parse(fs.readFileSync(path.join(A4, p), 'utf8'));
  const boot = await createRoP4Boot({ fetchJson, canvas: { width: 0, height: 0, getContext: () => null } });
  const mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  await boot.drainOpening({});
  boot.syncSceneFromVm();
  boot.runToIdle({});
  boot.syncSceneFromVm();
  saveRoP4Slot(storage, boot.session, { slot: 0 });
  return Object.fromEntries(mem);
}
