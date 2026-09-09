import test from 'node:test';
import assert from 'node:assert/strict';
import { MiniGameSession } from '../src/minigames/session.js';

// Session regression for the input-earned original pointer hold/release trace:
// scratch/rop1-audit-results/mini1-pointer-master-19dc76c-20261003-v1/native.json
// SHA256 f1b112c06c15a9724ec5c0f0b4f3a273044ac75cb36bc8ed8d29d8a9cc283187.
// MiniGame_Process 0x53ee4..0x53ef8 clears exhausted heat and release time.
// This unit check does not itself execute the original APK or mounted view.
test('ID1 cooling to zero clears its release timestamp without clearing other cold cells', () => {
  const session = new MiniGameSession({ id: 1 });
  const render = now => { session.tick(now); session.didRender(); };
  session.didRender(); session.dispatch({ type: 'confirm' }); render(50);
  session.dispatch({ type: 'release', atMs: 50, keyRelease: true });
  session.dispatch({ type: 'press', index: 1, atMs: 75 });
  for (const now of [175, 275, 375, 475, 476, 575]) render(now);
  assert.equal(session.snapshot().heat[1], 500);
  assert.equal(session.snapshot().stages[1], 0);
  session.dispatch({ type: 'release', atMs: 600 });
  for (let now = 850; now <= 3350; now += 250) render(now);
  render(3599);
  assert.equal(session.snapshot().releasedAt[1], 600);
  assert.equal(session.snapshot().decayDelay[1], 3000);
  render(3600);
  assert.equal(session.snapshot().heat[1], 500, 'grace boundary does not cool');
  assert.equal(session.snapshot().releasedAt[1], 3600);
  assert.equal(session.snapshot().decayDelay[1], 0);
  render(3601);
  assert.equal(session.snapshot().heat[1], 499);
  assert.equal(session.snapshot().stages[1], -1);
  render(3850); render(4100);
  assert.equal(session.snapshot().heat[1], 0);
  assert.equal(session.snapshot().releasedAt[1], null, 'ARM clears the exhausted release stamp');
  render(4150);
  assert.equal(session.snapshot().releasedAt[1], null, 'later cold frames preserve the clear state');
  assert.equal(session.snapshot().releasedAt[0], null, 'OK release with no hold does not stamp another cell');
});
