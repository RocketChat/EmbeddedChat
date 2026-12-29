/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { within } from '@testing-library/react';
import { ThemeProvider } from '@embeddedchat/ui-elements';
import { UiKitMessage } from '@embeddedchat/ui-kit/src/surfaces';

describe('UI Kit message input hints', () => {
  let root;
  let container;

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  function renderInput(props = {}) {
    const block = {
      type: 'input',
      appId: 'app',
      blockId: 'profile',
      label: { type: 'plain_text', text: 'Name' },
      element: { type: 'plain_text_input', actionId: 'name' },
      ...props,
    };
    act(() => {
      root.render(<ThemeProvider>{UiKitMessage([block])}</ThemeProvider>);
    });
    return within(container).getByRole('textbox', { name: 'Name' });
  }

  it.each([
    ['plain text', { type: 'plain_text', text: 'Full name' }],
    ['legacy string', 'Full name'],
  ])('renders a %s hint once after the input', (_, hint) => {
    const input = renderInput({ hint });
    const help = within(container).getByText('Full name');
    expect(input.compareDocumentPosition(help)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
  });

  it('renders only the label and input when the hint is omitted', () => {
    renderInput();
    expect(container.textContent.trim()).toBe('Name');
  });

  it('renders an empty plain-text hint like an omitted hint', () => {
    renderInput();
    const label = within(container).getByText('Name');
    const rows = label.parentElement.childElementCount;

    renderInput({ hint: { type: 'plain_text', text: '' } });
    expect(
      within(container).getByText('Name').parentElement.childElementCount
    ).toBe(rows);
  });
});
