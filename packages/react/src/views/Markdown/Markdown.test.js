/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@embeddedchat/ui-elements';
import DefaultTheme from '../../theme/DefaultTheme';
import RCContext from '../../context/RCInstance';
import { useMemberStore } from '../../store';
import Markdown from './Markdown';

// The syntax highlighter themes are ESM only, which Jest does not load.
jest.mock('react-syntax-highlighter/dist/esm/styles/hljs', () => ({
  vs: {},
  monokai: {},
}));

const plain = (value) => ({ type: 'PLAIN_TEXT', value });

// Rocket.Chat 9.0 and later parse inline content inside headings.
const heading = (...value) => [{ type: 'HEADING', level: 2, value }];

describe('Markdown headings', () => {
  let container;
  let root;

  const render = (md) =>
    act(async () => {
      root.render(
        <RCContext.Provider value={{ RCInstance: {}, ECOptions: {} }}>
          <ThemeProvider theme={DefaultTheme}>
            <Markdown body={{ md }} md={md} />
          </ThemeProvider>
        </RCContext.Provider>
      );
    });

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    useMemberStore.setState({ members: [{ _id: '1', username: 'john' }] });
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(() => act(async () => root.unmount()));

  it('renders plain text', async () => {
    await render(heading(plain('Release notes')));
    expect(container.querySelector('h2').textContent).toBe('Release notes');
  });

  it('renders a user mention', async () => {
    await render(
      heading(plain('Hello '), { type: 'MENTION_USER', value: plain('john') })
    );
    expect(container.querySelector('h2').textContent).toContain('Hello john');
  });

  it('renders bold text, links and emoji', async () => {
    const url = 'https://rocket.chat';
    await render(
      heading(
        { type: 'BOLD', value: [plain('Read')] },
        plain(' '),
        { type: 'LINK', value: { src: plain(url), label: [plain('this')] } },
        plain(' '),
        { type: 'EMOJI', value: plain('rocket'), shortCode: 'rocket' }
      )
    );
    const h2 = container.querySelector('h2');
    expect(h2.querySelector('strong').textContent).toBe('Read');
    expect(h2.querySelector('a').getAttribute('href')).toBe(url);
    expect(h2.querySelector('a').textContent).toBe('this');
    expect(h2.querySelector('img')).not.toBeNull();
  });
});
