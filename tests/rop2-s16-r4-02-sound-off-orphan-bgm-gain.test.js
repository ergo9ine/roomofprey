/** S16-R4-02: Sound row 0 OFF updates active SFX gains but leaves surviving
 *  orphan BGM volume unchanged.
 *
 *  Native (libroomofprey2.arm32 + classes.dex):
 *   - OptMenu_setValue @0x467cc (row 0): multiplies slider value by 20 and branches
 *     to SM_SetVolume @0x7137c -> SetEffectVolume @0x71338.
 *   - SetEffectVolume @0x71338: 0x71348..0x7136c loads _pEffectClip[0] and invokes
 *     MC_mdaClipSetVolume @0x7a3e0 on it only. It does not touch _pBgmClip or call
 *     SetBgmVolume @0x71380.
 *   - MC_mdaClipSetVolume @0x7a3e0 routes clip type 3 (effect) to AndroidService
 *     setSoundVolume (AudioBridge.setSoundVolume @0x3b7ec / applySoundVolume @0x3c1d4),
 *     which iterates SoundPool sound streams. The distinct setMusicVolume /
 *     applyMusicVolume (@0x3b842..0x3b866, @0x3c1a4) MediaPlayer path is NOT invoked.
 *   - SetBgmVolume @0x71380 is only invoked when PlayBgmSound @0x715a8 executes.
 *   - ORIGINAL-BUG P2-S16-R4-02: If a leaked or orphan BGM player is still playing,
 *     switching Sound row 0 to OFF updates SoundPool effect streams to 0 but leaves
 *     the surviving BGM player audibly looping at its previous gain (100).
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRoP2AudioAdapter } from '../src/ui/rop2/host/audio.js';
import { bgmSrc, sfxSrc } from '../src/resources/rop2/audio-manifest.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const BIN = fs.readFileSync(path.join(ROOT, '.analysis/rop2/native/assets/guest/libroomofprey2.arm32'));
const u32 = (va) => BIN.readUInt32LE(va);

test('S16-R4-02 native words: OptMenu_setValue @0x467dc -> SM_SetVolume @0x7137c -> SetEffectVolume @0x71338', () => {
  // OptMenu_setValue row 0: mov r0, #0x14; mul r1, r0, r1; ... b SM_SetVolume @0x7137c
  assert.equal(u32(0x467cc), 0xe3a00014, 'mov r0, #0x14 @0x467cc');
  assert.equal(u32(0x467d0), 0xe0010190, 'mul r1, r0, r1 @0x467d0');
  assert.equal(u32(0x467dc), 0xea00aae6, 'b SM_SetVolume @0x467dc');
  // SM_SetVolume: b SetEffectVolume @0x71338
  assert.equal(u32(0x7137c), 0xeaffffed, 'b SetEffectVolume @0x7137c');
  // SetEffectVolume sets effect clip 0 only (ldr r2, [r3, r2] where r2 is _pEffectClip) and calls MC_mdaClipSetVolume
  assert.equal(u32(0x7136c), 0xea00241b, 'b MC_mdaClipSetVolume @0x7136c');
});

test('S16-R4-02: Sound row 0 OFF updates active SFX gains but leaves surviving orphan BGM volume unchanged', () => {
  const players = [];
  const adapter = createRoP2AudioAdapter({
    inGame: () => false,
    elementOwner: () => 'OptMenu',
    createPlayer: (src) => {
      const el = {
        src,
        initialSrc: src,
        loop: false,
        volume: 1.0,
        plays: 0,
        pauseCount: 0,
        play() { this.plays += 1; },
        pause() { this.pauseCount += 1; },
      };
      players.push(el);
      return el;
    },
  });
  adapter.mount();

  // 1. Start a BGM track (e.g. BGM 0) with initial volume 1.0 (gain 100)
  adapter.playIntent({ play: 'bgm', id: 0, loop: 1 });
  assert.equal(players.length, 1);
  const orphanBgm = players[0];
  assert.equal(orphanBgm.initialSrc, bgmSrc(0));
  assert.equal(orphanBgm.volume, 1.0);

  // 2. Play an SFX voice
  adapter.handle({ type: 'cue', cue: 'eventPopup' }); // SFX 0
  const sfxPlayer = players.find((p) => p.initialSrc === sfxSrc(0));
  assert.ok(sfxPlayer, 'SFX player created');
  assert.equal(sfxPlayer.volume, 1.0);

  // 3. User toggles Sound row 0 to OFF (value 0, level 0) in options menu
  // Native: OptMenu_setValue @0x467cc -> SetEffectVolume @0x71338 updates _pEffectClip[0]
  // and classes.dex AudioBridge.applySoundVolume updates SoundPool stream gains only.
  // Music gain is NOT touched by SetEffectVolume/applySoundVolume.
  adapter.handle({ type: 'options', row: 0, value: 0 });

  // SoundPool-equivalent SFX voice is muted to 0
  assert.equal(sfxPlayer.volume, 0, 'active SFX voice muted by Sound OFF');

  // ORIGINAL-BUG P2-S16-R4-02: Surviving orphan BGM player must retain its existing gain (1.0).
  // On the unpatched base, live.bgmEl was incorrectly volume-updated to 0.
  assert.equal(
    orphanBgm.volume,
    1.0,
    'surviving orphan BGM player must retain its previous volume when Sound row 0 becomes OFF',
  );

  // 4. Subsequent new BGM play applies the updated volumeLevel (0 mutes fresh play)
  adapter.handle({ type: 'title', phase: 'enter' });
  const freshBgm = players[players.length - 1];
  assert.equal(freshBgm.volume, 0, 'fresh BGM play applies the updated zero gain via applyVolume');
});
