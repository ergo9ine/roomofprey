// Pure saved-order grammar. No source, renderer, clock, game or runtime runs.
// This establishes only request/completion/capture ordering, not pixel,
// instruction, physical-display or whole-game parity.
import assert from 'node:assert/strict';

export const RENDER_OBSERVATION_ORDER_LIMITS = Object.freeze({ max_receipts: 4096, max_rows: 4096, max_events: 12288 });
const MAX_ORDER = RENDER_OBSERVATION_ORDER_LIMITS.max_events - 1;
function numberField(record, field, maximum = Number.MAX_SAFE_INTEGER) {
  assert.ok(record && Object.getPrototypeOf(record) === Object.prototype, 'Plain saved order record');
  const descriptor = Object.getOwnPropertyDescriptor(record, field);
  assert.ok(descriptor && Object.hasOwn(descriptor, 'value'), 'Required own data field: ' + field);
  const value = descriptor.value;
  assert.ok(Number.isSafeInteger(value) && value >= 0 && value <= maximum, 'Bounded integer field: ' + field);
  return value;
}

/** Validate the complete dense total order before using it for correlation. */
export function verifyRenderObservationOrder(receipts, rows) {
  assert.ok(Array.isArray(receipts) && receipts.length <= RENDER_OBSERVATION_ORDER_LIMITS.max_receipts, 'Bounded renderer receipts');
  assert.ok(Array.isArray(rows) && rows.length >= 1 && rows.length <= RENDER_OBSERVATION_ORDER_LIMITS.max_rows, 'Bounded nonempty observations');
  const events = []; let lastRequested = -1, lastObserved = -1;
  for (let i = 0; i < receipts.length; i++) {
    const receipt = receipts[i]; assert.equal(numberField(receipt, 'index'), i, 'Dense receipt index');
    const requested = numberField(receipt, 'requested_order', MAX_ORDER), completed = numberField(receipt, 'completed_order', MAX_ORDER);
    assert.ok(requested > lastRequested, 'Requests retain receipt-index order'); lastRequested = requested;
    assert.ok(completed > requested, 'Completion strictly follows its request');
    events.push({ order: requested, clock: numberField(receipt, 'clock_ms') },
      { order: completed, clock: numberField(receipt, 'completed_clock_ms') });
  }
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i]; assert.equal(numberField(row, 'index'), i, 'Dense observation index');
    const observed = numberField(row, 'observation_order', MAX_ORDER);
    assert.ok(observed > lastObserved, 'Observations retain row-index order'); lastObserved = observed;
    events.push({ order: observed, clock: numberField(row, 'clock_ms') });
  }
  assert.ok(events.length <= RENDER_OBSERVATION_ORDER_LIMITS.max_events);
  events.sort((a, b) => a.order - b.order); let clock = -1;
  for (const [index, event] of events.entries()) {
    assert.equal(event.order, index, 'Merged order must be dense, unique and start at zero');
    assert.ok(event.clock >= clock, 'Merged logical clock cannot move backward'); clock = event.clock;
  }
  return Object.freeze({ requests: receipts.length, completions: receipts.length, observations: rows.length, events: events.length });
}

/** Use only AFTER verifyRenderObservationOrder on the containing arrays. */
export function completedBeforeObservation(receipt, row) {
  return numberField(receipt, 'completed_order', MAX_ORDER) < numberField(row, 'observation_order', MAX_ORDER);
}
