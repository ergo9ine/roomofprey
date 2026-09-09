import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createS14Browser } from './helpers/rop1-s14-browser.js';

let browser;
before(async () => { browser = await createS14Browser(); });
after(async () => { await browser?.close(); });

const app = readFileSync(new URL('../src/app.js', import.meta.url), 'utf8');
const hostClockFunctions = ['resumeTimer', 'timerRemainingMs'].map(name => {
  const source = app.match(new RegExp(`^function ${name}\\([^]*?^\\}`, 'm'))?.[0];
  assert.ok(source, `actual app ${name} function`);
  return source;
}).join('\n');

// MiniGame_SetPop(-1) 0x53888..0x538b8 only changes popup state. After
// KeyProc, Process and family/popup drawing, MiniGame_Render resumes at
// 0x55070..0x55094, immediately before drawTimer(1), tail 0x55038. ID1's
// branch returns to that same tail through 0x55728..0x5572c.
// GameFrame_TimerPause 0x3d100..0x3d104 samples the resume clock here.
for (const id of [0, 1]) {
  test(`S13-V03: ID${id} resumes after the instruction-dismissal picture and before reading the timer`, async () => {
    const game = await browser.game(id);
    try {
      const { page } = game;
      await page.evaluate(source => {
        const state = window.s14;
        // Execute the production host timer functions. The room/UI gates
        // are idle; only their wall-clock provider is deterministic.
        const clock = new Function('now', `
          const Date = { now }, GAME_PACK = { id: 1 };
          const nativeMenu = { isOpen: () => false }, minimapController = nativeMenu;
          const secondary = null, mg = null, paused = false;
          const quickSaveOwnsInput = () => false, shouldResumeTimer = () => true;
          let timerRun = { running: false, remainingMs: 60000, minutes: 1 };
          ${source}
          return { resumeTimer, timerRemainingMs };
        `)(() => state.time);
        state.timerSamples = [];
        state.onTimerPause = paused => { if (!paused) clock.resumeTimer(); };
        state.timerRemainingMs = () => {
          const remaining = clock.timerRemainingMs(true);
          state.timerSamples.push(remaining);
          return remaining;
        };
        state.events.length = 0; state.imageCost = 10;
      }, hostClockFunctions);
      await page.keyboard.down('Enter');
      assert.deepEqual(await page.evaluate(() => window.s14.events), [], 'keydown does not resume or paint');
      assert.equal(await page.evaluate(() => window.s14.frame(10000).popup), -1);
      const events = await page.evaluate(() => window.s14.events);
      const images = events.filter(event => event.kind === 'image');
      assert.ok(images.length > 0, 'the real shipped family picture drew');
      const resumes = events.filter(event => event.kind === 'pause' && !event.paused);
      assert.deepEqual(resumes, [{ kind: 'pause', paused: false, time: 10000 + images.length * 10 }]);
      const resumeIndex = events.findIndex(event => event.kind === 'pause');
      assert.ok(resumeIndex > events.findLastIndex(event => event.kind === 'image'));
      assert.equal(events[resumeIndex + 1].kind, 'timer');
      assert.equal(events[resumeIndex + 1].time, resumes[0].time);
      assert.ok((await page.evaluate(() => window.s14.timerSamples)).every(value => value === 60000),
        'the production host timer charges none of the instruction-dismissal drawing');
      await page.keyboard.up('Enter');
      await page.evaluate(() => {
        window.s14.events.length = 0; window.s14.timerSamples.length = 0;
        window.s14.imageCost = 0; window.s14.frame(window.s14.time + 25);
      });
      assert.deepEqual(await page.evaluate(() => window.s14.events.filter(event => event.kind === 'pause')), []);
      assert.ok((await page.evaluate(() => window.s14.timerSamples)).every(value => value === 59975),
        'later drawing reads the existing running deadline without resuming again');
      assert.deepEqual(game.errors, []);
    } finally { await game.close(); }
  });
}
