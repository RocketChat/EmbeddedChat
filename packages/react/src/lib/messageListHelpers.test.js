/* eslint-env es2020, jest */
import { insertMessage, upsertMessage } from './messageListHelpers';

describe('messageListHelpers', () => {
  test('normalizes tlm.$date when inserting a new message without mutating input', () => {
    const epoch = Date.UTC(2026, 0, 15, 12, 0, 0);
    const iso = new Date(epoch).toISOString();
    const existing = [
      { _id: 'm1', ts: '2026-01-15T10:00:00.000Z', msg: 'older' },
    ];
    const incoming = {
      _id: 'm2',
      ts: '2026-01-15T11:00:00.000Z',
      msg: 'thread root',
      tlm: { $date: epoch },
    };

    const result = upsertMessage(existing, incoming);

    expect(result[0]._id).toBe('m2');
    expect(result[0].tlm).toBe(iso);
    expect(incoming.tlm).toEqual({ $date: epoch });
  });

  test('normalizes tlm.$date when updating an existing message without mutating input', () => {
    const epoch = Date.UTC(2026, 0, 15, 13, 0, 0);
    const iso = new Date(epoch).toISOString();
    const existing = [
      { _id: 'm1', ts: '2026-01-15T10:00:00.000Z', msg: 'before' },
    ];
    const updated = {
      _id: 'm1',
      ts: '2026-01-15T10:00:00.000Z',
      msg: 'after',
      tlm: { $date: epoch },
    };

    const result = upsertMessage(existing, updated);

    expect(result).toHaveLength(1);
    expect(result[0].msg).toBe('after');
    expect(result[0].tlm).toBe(iso);
    expect(updated.tlm).toEqual({ $date: epoch });
  });

  test('preserves messages that already have string tlm or no tlm', () => {
    const existing = [
      { _id: 'm1', ts: '2026-01-15T10:00:00.000Z', msg: 'first' },
    ];
    const incoming = {
      _id: 'm2',
      ts: '2026-01-15T09:00:00.000Z',
      msg: 'second',
      tlm: '2026-01-15T09:30:00.000Z',
    };

    const result = upsertMessage(existing, incoming);

    expect(result.map((m) => m._id)).toEqual(['m1', 'm2']);
    expect(result[1]).toBe(incoming);
    expect(existing).toHaveLength(1);
  });

  test('insertMessage keeps messages sorted newest first', () => {
    const messages = [
      { _id: 'newest', ts: '2026-01-15T12:00:00.000Z' },
      { _id: 'oldest', ts: '2026-01-15T08:00:00.000Z' },
    ];

    insertMessage(messages, { _id: 'middle', ts: '2026-01-15T10:00:00.000Z' });

    expect(messages.map((m) => m._id)).toEqual(['newest', 'middle', 'oldest']);
  });
});
