/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import MessageList from './MessageList';

jest.mock('../Message', () => ({
  Message: ({ message }) => <p>{message.msg}</p>,
}));
jest.mock('../Message/MessageDivider', () => ({ MessageDivider: () => null }));
jest.mock('../ReportMessage/MessageReportWindow', () => () => null);
jest.mock('../LocalAIMessage', () => () => null);

const message = (id, minute, extra = {}) => ({
  _id: id,
  msg: id,
  ts: `2027-01-01T10:0${minute}:00.000Z`,
  u: { _id: 'user' },
  ...extra,
});

test('shows a thread reply in the main chat only when it was shared', async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  const root = createRoot(container);
  const messages = [
    message('shared', 2, { tmid: 'parent', tshow: true }),
    message('normal', 1, { tmid: 'parent' }),
    message('parent', 0),
  ];

  await act(async () => root.render(<MessageList messages={messages} />));

  const shown = [...container.querySelectorAll('p')].map((p) => p.textContent);
  expect(shown).toEqual(['parent', 'shared']);

  await act(async () => root.unmount());
  delete globalThis.IS_REACT_ACT_ENVIRONMENT;
});
