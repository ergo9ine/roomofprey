import { getRoP5SubsAns, getRoP5SubsClue } from '../../src/packs/rop5/core/tables.js';
import { rop5PlayInsightCols } from '../../src/packs/rop5/host/boot-play-events.js';
import {
  createRoP5InsightView, roP5InsightActivate, rop5InsightTick,
  createRoP5SubsView, roP5SubsActivate, roP5SubsSetQuestion, roP5SubsTick,
  roP5SubsAnswer, roP5SubsReveal, roP5SubsRevealCount, roP5SubsClueImageSet,
} from '../../src/packs/rop5/ui/inquiry.js';

async function insight(p, frames) {
  const left = rop5PlayInsightCols({ tables: p.tables }, 0);
  const right = rop5PlayInsightCols({ tables: p.tables }, 0);
  let view = createRoP5InsightView({ stage: 'title', left, right, text: '단서', candles: 0, intu: 109 });
  const emit = (fx) => {
    for (const event of fx) if (event.type === 'sound') p.surface.playSound(event.id);
  };
  function action({ panel }) {
    const result = roP5InsightActivate(view, { panel });
    view = result.view;
    emit(result.fx);
    if (view.stage === 'confirm') panelForm.setState({ phase: view.stage });
  }
  function step() {
    view = rop5InsightTick(view, { spriteSet: p.surface.spriteSet });
    emit(view.fx);
  }
  const panelForm = await p.open(22, 'insight', {
    phase: view.stage, prompt: view.text, left, right, candles: view.candles, intuitionCount: view.intu,
    confirmText: p.models.label(76), onAllTouch: action, onCombine: action, onConfirm: action,
    onTitleClosed() {
      // Title exit starts the two columns' appearance while the reducer
      // keeps the input gate closed until the entry animation ends.
      panelForm.setState({ phase: 'select' });
      p.pump.afterTick = step;
    },
  });
  p.begin();
  p.pump.present = false;
  frames.push(await p.frame(10, 10));
  frames.push(await p.frame(45, 35));
  p.tap(480, 320);
  frames.push(await p.frame(95, 50));
  p.surface.present();
  p.tap(479, 190);
  frames.push(await p.frame(115, 20));
  p.pump.afterTick = null;
  p.close(22);
}

export async function insightAndSubs(p) {
  const frames = [];
  await insight(p, frames);
  const clueTexts = [0, 1, 2, 3, 4].map((col) => getRoP5SubsClue(p.tables, 0, col));
  const clueAns = [0, 1, 2, 3, 4].map((col) => getRoP5SubsAns(p.tables, 0, col));
  const clueImgSet = roP5SubsClueImageSet(p.tables, 0);
  let view = createRoP5SubsView({ idx: 0, text: '질문', n: 0, clueTexts, clueAns, clueImgSet, filmSetNo: clueImgSet });
  const subs = await p.open(34, 'subs', {
    phase: view.stage, title: view.text, filmSetNo: view.filmSetNo,
    onSelect(index) {
      const result = roP5SubsActivate(view, { kind: 'clue', index });
      view = result.view;
      subs.setState({ phase: view.stage, selectedIdx: view.selected });
    },
    onAllTouch({ panel }) {
      const result = roP5SubsActivate(view, { panel });
      view = result.view;
      for (const event of result.fx) if (event.type === 'sound') p.surface.playSound(event.id);
      subs.setState({ phase: view.stage });
    },
  });
  frames.push(await p.frame(125, 10));
  p.tap(480, 320);
  frames.push(await p.frame(170, 45));
  p.surface.present();
  view = roP5SubsSetQuestion(view, 0, '질문', 0, 0, 0);
  view = roP5SubsAnswer(view, getRoP5SubsAns(p.tables, view.idx, 0));
  view = roP5SubsReveal(view, roP5SubsRevealCount(p.tables, view.idx));
  subs.setState({ phase: view.stage, title: view.question.text, clueImgSet, questions: clueTexts.slice(0, view.shown) });
  p.pump.present = true;
  p.advance(45);
  const rect = subs.form.controlByReg(7).rect;
  p.pump.afterTick = () => {
    const before = view.stage;
    view = roP5SubsTick(view);
    if (before !== view.stage) subs.setState({ phase: view.stage });
  };
  p.tap(rect.x + (rect.w >> 1), rect.y + (rect.h >> 1));
  p.advance(19);
  if (view.stage !== 'confirm') throw new Error('Expected a selected clue after its highlight and zoom');
  await p.open(8, 'popup', { mode: 'yesno', popupType: 1, playAppear: true, intuitionCount: 109 });
  p.surface.playSound(80);
  frames.push(await p.frame(235, 1));
  p.pump.afterTick = null;
  return frames;
}
