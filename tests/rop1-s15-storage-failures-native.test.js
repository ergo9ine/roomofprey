import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

function nativeProbe() {
  const env = { ...process.env };
  delete env.PYTHONPATH;
  const output = execFileSync(process.execPath, ['../../scripts/run-python.mjs', 's15-native-storage.py'], {
    cwd: new URL('helpers/', import.meta.url), env, encoding: 'utf8', timeout: 120000, windowsHide: true,
  });
  return JSON.parse(output);
}
const native = nativeProbe();

test('S15-V02: APK confirmation reserves loader6 after preview, and a later failed read selects map105', () => {
  // NewGameSub_LoadFile 0x59d64, NewGameSub_KeyPressed 0x5a254..0x5a270,
  // GameData_LoadGame 0x3bd00..0x3bd08 / 0x3be20..0x3be30.
  assert.deepEqual(native.checkpoint, {
    savedBytes: 276, preview: 1, reserved: true, readDuringConfirm: false,
    mapToLoad: 105, playtime: 98765, readFailureBranch: true,
  });
});

test('S15-V03: APK failed-open write returns -1106 yet publishes the latest record as present', () => {
  // MX_sdSaveData 0x2c2e4 / failure 0x2c37c..0x2c398;
  // Network_WriteMyRank 0x57294..0x572ac; NetMenu_Render 0x59328.
  assert.deepEqual(native.rank.failedOpen, {
    before: 0, after: 1, result: -1106, records: [100, 100, -1, -1],
    opens: 1, failureBranch: true, formattedLatest: '00:01:40',
  });
  assert.deepEqual(native.rank.writeResults, [0, 1].flatMap(before => [-1, -2, -1106, 0, 32].map(result => ({
    before, result, after: result === -1 ? before : 1,
  }))));
});
