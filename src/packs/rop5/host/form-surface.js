// @ts-check
import { parseRoP5Form } from '../ui/forms.js';
import { traceCflUiSpriteFrame } from '../ui/cfl-ui/draw-container.js';
import { createRoP5FieldView, roP5FieldSceneView } from '../render/field.js';
import { paintRoP5Scene, planRoP5Scene } from '../render/scene.js';
import { rop5WithDesignTransform } from '../render/surface.js';
import { rop5AudioEventFromNative, rop5ApplyScreenFxEvent, rop5CreateScreenFx, rop5StepScreenFx } from './boot.js';

// The game draws the field, UI, and screen effects in that order. A modal
// presentation can keep the scene clock independent of the input clock.
function createBackdrop(state) {
  const mount = state.artMount;
  const { width: viewW, height: viewH } = state.designSurface;
  const onStateChange = (name, code) => state.cflUi.emitReq(['screenfx_state', name, code]);
  let effects = rop5CreateScreenFx();
  let field = null;
  let fade1 = null;
  let active = false;
  let owner = 1;

  function paint(drawForms) {
    if (!active) return drawForms();
    const ctx = state.boot.ctx2dOf();
    const map = field ? roP5FieldSceneView(field, { assets: mount, inGameMode: 1 }) : {};
    const plan = planRoP5Scene({ viewW, viewH, ...map, ...(fade1 ? { state1: true, fade1 } : {}), screenfx: effects });
    const paintLayer = (ops, formId) => {
      if (!ops.length) return;
      const traceSink = (op) => state.ports.diag.emitTrace?.({ kind: 'cflUiDrawOp', op });
      const onSpriteFrame = (sprite, frame, clip) => traceCflUiSpriteFrame(sprite, frame, {
        formId, traceSink, projectScale: true,
        clip: clip ? [clip.x, clip.y, clip.w, clip.h] : [0, 0, viewW, viewH],
      });
      rop5WithDesignTransform(ctx, viewW, viewH, () => {
        paintRoP5Scene(ctx, { ...plan, ops }, { ...mount.assets, onSpriteFrame });
      });
    };
    const overlay = plan.ops.findIndex((op) => op.stage === 'screenfx' || op.stage === 'fade1');
    paintLayer(overlay < 0 ? plan.ops : plan.ops.slice(0, overlay), owner);
    drawForms();
    if (overlay >= 0) paintLayer(plan.ops.slice(overlay), state.cflUi.topForm()?.formId ?? owner);
  }

  return {
    paint,
    setFade(fade) {
      fade1 = fade;
      active = true;
    },
    async loadField(index) {
      if (!Number.isInteger(index) || index < 0) throw new RangeError('Invalid field id');
      const bytes = await state.ports.net.fetchBytes(`blobs/slm.png/1_${index}.bin`);
      field = createRoP5FieldView(bytes, { viewW, viewH, fitBackdrop: true });
      active = true;
    },
    enable(event, formId) {
      effects = rop5ApplyScreenFxEvent(effects, event, { onStateChange });
      active = true;
      owner = formId;
    },
    step() {
      if (active) effects = rop5StepScreenFx(effects, { mount, onStateChange });
    },
  };
}

// Capture the request at the controller boundary. Muting, loading and
// gesture policy affect media actions independently of the caller's request.
function requestAudio(state, event) {
  const action = rop5AudioEventFromNative(event);
  const result = state.audioHost.playAudioEvent(event);
  if (!action) return result;
  const emit = state.cflUi.emitReq;
  switch (event.k) {
    case 'chPlayBgm': emit(['bgm_play', action.id]); break;
    case 'chPlayVoice': emit(['voice_play', action.id]); break;
    case 'chStopBgm': emit(['bgm_stop', action.ch]); break;
    case 'evtPlaySound': emit(['evt_sound', action.bus, action.ch, action.id]); break;
    case 'playVib': emit(['vib_play', action.mode]); break;
  }
  return result;
}

// Forms mounted directly on the manager share the session's design surface,
// asset cache and diagnostic ports. They can be pumped independently of the
// title and the VM while their owner holds the application's frame callback.
export function createFormSurface(state, isStandaloneForm, drawForms) {
  const backdrop = createBackdrop(state);
  const pending = new Set();
  return Object.freeze({
    async load(formId) {
      if (!Number.isInteger(formId) || formId <= 0) throw new RangeError('Invalid UI form id');
      const formIndex = formId - 1;
      const bytes = await state.ports.net.fetchBytes(`blobs/gameui.png/1_${formIndex}.bin`);
      return parseRoP5Form(bytes, { formIndex });
    },
    show(form, { activateOnTick = false } = {}) {
      const shown = state.cflUi.showForm(form);
      if (shown && activateOnTick) {
        pending.add(shown);
        state.cflUi.hideForm(shown);
      }
      if (shown) state.cflUi.emitReq(['form_open', shown.formId]);
      return shown;
    },
    close(id) {
      pending.delete(state.cflUi.getForm(id));
      if (!state.cflUi.destroyForm(id)) return false;
      state.cflUi.emitReq(['form_close', id]);
      return true;
    },
    tick({ foreground = false, present = true } = {}) {
      for (const form of pending) {
        if (state.cflUi.getForm(form.formId) === form) form.show(true);
      }
      pending.clear();
      const visible = state.cflUi.visibleForms();
      for (const form of foreground ? visible.slice(-1) : visible) {
        if (isStandaloneForm(state, form)) form.processTick?.(state.artMount.spriteSet, present);
      }
    },
    present() {
      for (const form of state.cflUi.visibleForms()) {
        if (isStandaloneForm(state, form)) form.presentationTick?.(state.artMount.spriteSet);
      }
    },
    spriteSet: (setNo) => state.artMount.spriteSet(setNo),
    draw: () => backdrop.paint(drawForms),
    stepEffects: backdrop.step,
    enableEffect: (event, formId = state.cflUi.topForm()?.formId ?? 1) => backdrop.enable(event, formId),
    loadField: backdrop.loadField,
    setFade: backdrop.setFade,
    playSound: (id) => state.audioHost.playUiSound(id),
    playOption: (line, id) => state.audioHost.playUiSoundForOption(line, id),
    playAudio: (event) => requestAudio(state, event),
    pending: () => state.artMount.pendingCount(),
    drain: () => state.artMount.drain(),
  });
}
