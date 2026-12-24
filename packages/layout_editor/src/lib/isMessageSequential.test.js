import test from 'node:test';
import assert from 'node:assert/strict';
import isMessageSequential from './isMessageSequential.js';

const GROUPING_RANGE = 300;

const createMessage = (overrides = {}) => ({
  u: { _id: 'user-1', ...overrides.u },
  ts: new Date(2026, 0, 15, 12, 0, 0).toISOString(),
  ...overrides,
});

test('returns false when there is no previous message', () => {
  const current = createMessage();
  assert.equal(isMessageSequential(current, null, GROUPING_RANGE), false);
});

test('returns true for messages from the same user within the grouping range', () => {
  const previous = createMessage({
    ts: new Date(2026, 0, 15, 12, 0, 0).toISOString(),
  });
  const current = createMessage({
    ts: new Date(2026, 0, 15, 12, 1, 0).toISOString(),
  });

  assert.equal(isMessageSequential(current, previous, GROUPING_RANGE), true);
});

test('returns false for different user IDs', () => {
  const previous = createMessage({ u: { _id: 'user-1' } });
  const current = createMessage({
    u: { _id: 'user-2' },
    ts: new Date(2026, 0, 15, 12, 1, 0).toISOString(),
  });

  assert.equal(isMessageSequential(current, previous, GROUPING_RANGE), false);
});

test('returns false when the time gap exceeds the grouping range', () => {
  const previous = createMessage({
    ts: new Date(2026, 0, 15, 12, 0, 0).toISOString(),
  });
  const current = createMessage({
    ts: new Date(2026, 0, 15, 12, 5, 1).toISOString(),
  });

  assert.equal(isMessageSequential(current, previous, GROUPING_RANGE), false);
});

test('returns false when the time gap is exactly equal to the grouping range', () => {
  const previous = createMessage({
    ts: new Date(2026, 0, 15, 12, 0, 0).toISOString(),
  });
  const current = createMessage({
    ts: new Date(2026, 0, 15, 12, 5, 0).toISOString(),
  });

  assert.equal(isMessageSequential(current, previous, GROUPING_RANGE), false);
});

test('returns true when the time gap is one second below the grouping range', () => {
  const previous = createMessage({
    ts: new Date(2026, 0, 15, 12, 0, 0).toISOString(),
  });
  const current = createMessage({
    ts: new Date(2026, 0, 15, 12, 4, 59).toISOString(),
  });

  assert.equal(isMessageSequential(current, previous, GROUPING_RANGE), true);
});

test('returns false when the current message is a system message', () => {
  const previous = createMessage();
  const current = createMessage({
    t: 'uj',
    ts: new Date(2026, 0, 15, 12, 1, 0).toISOString(),
  });

  assert.equal(isMessageSequential(current, previous, GROUPING_RANGE), false);
});

test('returns false when the previous message is a system message', () => {
  const previous = createMessage({ t: 'uj' });
  const current = createMessage({
    ts: new Date(2026, 0, 15, 12, 1, 0).toISOString(),
  });

  assert.equal(isMessageSequential(current, previous, GROUPING_RANGE), false);
});

test('returns false when the current message has groupable: false', () => {
  const previous = createMessage();
  const current = createMessage({
    groupable: false,
    ts: new Date(2026, 0, 15, 12, 1, 0).toISOString(),
  });

  assert.equal(isMessageSequential(current, previous, GROUPING_RANGE), false);
});

test('returns false when aliases differ', () => {
  const previous = createMessage({ alias: 'Bot A' });
  const current = createMessage({
    alias: 'Bot B',
    ts: new Date(2026, 0, 15, 12, 1, 0).toISOString(),
  });

  assert.equal(isMessageSequential(current, previous, GROUPING_RANGE), false);
});

test('returns true when both aliases match and all other grouping conditions are satisfied', () => {
  const previous = createMessage({ alias: 'Bot A' });
  const current = createMessage({
    alias: 'Bot A',
    ts: new Date(2026, 0, 15, 12, 1, 0).toISOString(),
  });

  assert.equal(isMessageSequential(current, previous, GROUPING_RANGE), true);
});

test('returns false when messages cross midnight, even within the grouping range', () => {
  const previous = createMessage({
    ts: new Date(2026, 0, 15, 23, 59, 0).toISOString(),
  });
  const current = createMessage({
    ts: new Date(2026, 0, 16, 0, 1, 0).toISOString(),
  });

  assert.equal(isMessageSequential(current, previous, GROUPING_RANGE), false);
});

test('groups messages normally when optional alias and groupable properties are absent', () => {
  const previous = {
    u: { _id: 'user-1' },
    ts: new Date(2026, 0, 15, 12, 0, 0).toISOString(),
  };
  const current = {
    u: { _id: 'user-1' },
    ts: new Date(2026, 0, 15, 12, 2, 0).toISOString(),
  };

  assert.equal(isMessageSequential(current, previous, GROUPING_RANGE), true);
});
