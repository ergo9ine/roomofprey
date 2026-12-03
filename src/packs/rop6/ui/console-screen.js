/** RoP6 (grey-city 2) console screen: the debug console's visible surface —
 * the CommandConsoleBridge dialog (title, help hint, RED/GRAY output, the
 * input field) over the 12 commands' real output.
 *
 * [p6-EB step 2]. NATIVE GROUND (bridge classes.dex class #15
 * CommandConsoleBridge; code offsets re-read for console.js, see its header):
 * - show() @040378 posts showInternal @0403b0 (guards: !finishing/
 *   !destroyed, dialog null-or-not-showing @0403c0-ec). Dialog: title
 *   string@0x3211, help TextView = R$string.console_help_hint @04043a, gray
 *   0xFF444444, selectable; EditText hint dex "help" @040482, inputType
 *   0x00080001, IME 6 (SEND); terminalSubmission=false @0404b0; negative
 *   string@0x325b (null listener = auto-dismiss); positive string@0x3264
 *   with null listener REWIRED on show to execute (lambda$showInternal$3
 *   @0402f0) + IME-action listener; dismiss listener
 *   lambda$showInternal$4 @04034c: dialog=null; if !terminalSubmission ->
 *   commandConsoleCancelled() (@04036a); terminalSubmission=false reset.
 * - execute @03ffc8: response = commandConsoleSubmitted(input) (@03ffe8).
 *   null (if-nez @03fff4) -> output = string@0x3200 red 0xFFFF0000, stay
 *   open. Else split at first \n (indexOf @04000e): no newline ->
 *   head=ERROR, body=whole (@040018-22). ERROR/NONE -> inline output
 *   (ERROR red, else gray) @040204-1a, stay open. STATUS -> output = body
 *   (+ "\n" + maintenanceStatus() @04009e iff MainActivity @040074), gray,
 *   input CLEARED (@0400c2-c6), stay open. Anything else:
 *   terminalSubmission=true, dismiss, then RESET -> confirmReset @03fee0 /
 *   RESTART -> non-cancelable dialog / EXPORT_* -> requestExport /
 *   IMPORT_SAVE -> requestImport / UNDO_IMPORT -> requestUndo.
 * - maintenanceStatus (MainActivity @042fac): string@0x324d iff the undo
 *   file exists else string@0x324e.
 *
 * This module is the dialog chrome over createRoP6Console (which already
 * models submit/dispatch/execute incl. the catch-all red null-body leg):
 * the show guard, the input buffer (= the EditText text; the host's DOM
 * input is the editor, like the recommend field), the output view (text +
 * RED/GRAY color per head), and the dismiss -> cancel mapping (cancel
 * runs only on NON-terminal dismiss, @040362-6a). Pure: no canvas, no
 * DOM; the app hunk paints ops() and hosts the DOM input.
 */
import {
  ROP6_CONSOLE_RED,
  ROP6_CONSOLE_GRAY,
  ROP6_CONSOLE_STRINGS,
  ROP6_CONSOLE_HEADS,
  createRoP6Console,
} from '../core/console.js';

export const ROP6_CONSOLESCREEN_RED = ROP6_CONSOLE_RED;
export const ROP6_CONSOLESCREEN_GRAY = ROP6_CONSOLE_GRAY;

/**
 * Mount the console dialog.
 *
 * @param {object} [opts]
 * @param {object} [opts.console] — a createRoP6Console() instance (default:
 *   created from opts.hooks).
 * @param {object} [opts.hooks] — console hooks when console is omitted.
 */
export function mountRoP6ConsoleScreen(opts = {}) {
  const dialog = opts.console ?? createRoP6Console(opts.hooks ?? {});
  const S = ROP6_CONSOLE_STRINGS;
  const H = ROP6_CONSOLE_HEADS;
  let submitSeq = 0;
  const view = {
    showing: false,
    terminal: false,
    input: '',
    output: { text: '', color: ROP6_CONSOLE_GRAY },
    last: null,
  };

  /** Show guard (@0403c0-ec): a showing dialog never re-shows. exchange =
   *  the gate input {token, url, ready, word}. */
  function show(exchange = {}) {
    if (view.showing) return { opened: false, already: true, armed: dialog.armed };
    const out = dialog.open(exchange);
    if (out.opened) {
      view.showing = true;
      view.terminal = false;
      view.input = '';
      view.output = { text: '', color: ROP6_CONSOLE_GRAY };
      view.last = null;
    }
    return out;
  }

  /** execute @03ffc8 over the input buffer: {head, body, action, output,
   *  cleared, dismissed}. STATUS clears the input (@0400c2-c6); terminal
   *  heads dismiss without cancel. */
  function submit() {
    if (!view.showing) return { refusal: 'rop6-consolescreen-not-showing' };
    const r = dialog.submit(view.input);
    const color = r.head === H.ERROR ? ROP6_CONSOLE_RED : ROP6_CONSOLE_GRAY;
    let text = r.body;
    if (r.head === H.STATUS && r.action && r.action.maintenance !== null && r.action.maintenance !== undefined) {
      text = `${r.body}\n${r.action.maintenance}`;
    }
    view.output = { text, color };
    submitSeq += 1;
    view.last = { head: r.head, body: r.body, seq: submitSeq };
    const dismissed = r.action.dismiss === true;
    if (r.head === H.STATUS) view.input = '';
    if (dismissed) {
      view.showing = false;
      view.terminal = true;
    }
    return {
      head: r.head,
      body: r.body,
      action: r.action,
      output: { ...view.output },
      cleared: r.head === H.STATUS,
      dismissed,
    };
  }

  /** The negative button / outside dismiss (@04034c): dialog=null; cancel
   *  (re-arm) only when the dismiss is non-terminal (@040362-6a). */
  function dismiss() {
    if (!view.showing) return { dismissed: false, reArmed: false };
    view.showing = false;
    if (view.terminal) return { dismissed: true, reArmed: false };
    const out = dialog.cancel();
    return { dismissed: true, reArmed: out.reArmed === true };
  }

  return {
    view,
    show,
    submit,
    dismiss,
    /** Replace the EditText buffer (the host's DOM input is the editor;
     *  IME SEND/Enter submits, like @0402f0 + the IME-action listener). */
    type(text) {
      view.input = typeof text === 'string' ? text : '';
      return { input: view.input };
    },
    /** Paint ops for the app hunk: title, hint, output + color, input echo.
     *  Colors are the dex ints (@03fff0 red / @040046 gray). */
    ops() {
      return {
        title: S.DEX_TITLE,
        hint: S.HELP,
        helpSelectable: true,
        output: { ...view.output },
        input: view.input,
        inputHint: 'help',
        ok: S.DEX_OK,
        cancel: S.DEX_CANCEL,
      };
    },
  };
}
