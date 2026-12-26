/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act, useState } from 'react';
import { createRoot } from 'react-dom/client';
import useSearchMentionUser from './useSearchMentionUser';

const members = [
  { name: 'Sam Lee', username: 'samuel' },
  { name: 'Alice', username: 'alice' },
];

describe('mention suggestions after editing the draft', () => {
  let root;
  let type;
  let suggestions;
  let selectedIndex;
  let visible;

  const Composer = () => {
    const [reading, setReading] = useState(false);
    const [filtered, setFiltered] = useState([]);
    const [index, setIndex] = useState(-1);
    const [show, setShow] = useState(false);
    type = useSearchMentionUser(
      members,
      reading,
      setReading,
      setFiltered,
      setIndex,
      setShow
    );
    suggestions = filtered;
    selectedIndex = index;
    visible = show;
    return null;
  };

  beforeEach(async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    root = createRoot(document.createElement('div'));
    await act(async () => root.render(<Composer />));
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('dismisses the picker when plain text replaces a mention', async () => {
    await act(async () => type('@'));
    await act(async () => type('@sa'));
    expect(suggestions).toEqual([members[0]]);
    expect(visible).toBe(true);

    await act(async () => type('sam'));
    expect(visible).toBe(false);
    expect(suggestions).toEqual([]);
    expect(selectedIndex).toBe(-1);
  });

  test('stops reading mentions even if the replacement initially has no matches', async () => {
    await act(async () => type('@'));
    await act(async () => type('samx'));
    await act(async () => type('sam'));
    expect(visible).toBe(false);
  });

  test('ignores an earlier mention when the current trigger is replaced', async () => {
    await act(async () => type('@sam @'));
    await act(async () => type('@sam le'));
    expect(visible).toBe(false);
    expect(suggestions).toEqual([]);
  });

  test('can start a new mention after replacing a draft', async () => {
    await act(async () => type('@'));
    await act(async () => type('sam'));
    await act(async () => type('sam @'));
    await act(async () => type('sam @ALI'));
    expect(visible).toBe(true);
    expect(suggestions).toEqual([members[1]]);
    expect(selectedIndex).toBe(0);
  });
});
