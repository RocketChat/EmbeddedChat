/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@embeddedchat/ui-elements';
import { UiKitContext } from '@embeddedchat/ui-kit/src/contexts/UiKitContext';
import { UiKitMessage } from '@embeddedchat/ui-kit/src/surfaces';

const plain = (text) => ({ type: 'plain_text', text });
const mrkdwn = (text) => ({ type: 'mrkdwn', text });

function inputBlock(element) {
  return {
    type: 'input',
    blockId: element.actionId,
    label: plain('Label'),
    element,
  };
}

describe('UI Kit text object rendering', () => {
  let action;
  let updateState;
  let root;
  let container;
  let actEnvironmentDescriptor;
  let scrollIntoViewDescriptor;

  beforeEach(() => {
    action = jest.fn();
    updateState = jest.fn();
    actEnvironmentDescriptor = Object.getOwnPropertyDescriptor(
      globalThis,
      'IS_REACT_ACT_ENVIRONMENT'
    );
    scrollIntoViewDescriptor = Object.getOwnPropertyDescriptor(
      Element.prototype,
      'scrollIntoView'
    );
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    Element.prototype.scrollIntoView = jest.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    try {
      act(() => root.unmount());
    } finally {
      container.remove();
      if (actEnvironmentDescriptor) {
        Object.defineProperty(
          globalThis,
          'IS_REACT_ACT_ENVIRONMENT',
          actEnvironmentDescriptor
        );
      } else {
        delete globalThis.IS_REACT_ACT_ENVIRONMENT;
      }
      if (scrollIntoViewDescriptor) {
        Object.defineProperty(
          Element.prototype,
          'scrollIntoView',
          scrollIntoViewDescriptor
        );
      } else {
        delete Element.prototype.scrollIntoView;
      }
    }
  });

  function render(blocks) {
    act(() => {
      root.render(
        <ThemeProvider>
          <UiKitContext.Provider value={{ action, updateState }}>
            {UiKitMessage(blocks)}
          </UiKitContext.Provider>
        </ThemeProvider>
      );
    });
  }

  function click(element) {
    act(() => {
      element.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
  }

  function labelTexts(elements) {
    return [...elements].map((element) => element.textContent);
  }

  test('plain_text_input keeps raw placeholders and handles optional placeholders', () => {
    const singleText = 'What\'s your name? <team> "review"';
    const multilineText = "What's needed from Research & Development?\nCafé ☕";
    render([
      inputBlock({
        type: 'plain_text_input',
        actionId: 'single',
        placeholder: plain(singleText),
      }),
      inputBlock({
        type: 'plain_text_input',
        actionId: 'multiline',
        multiline: true,
        placeholder: plain(multilineText),
      }),
      inputBlock({
        type: 'plain_text_input',
        actionId: 'empty',
        placeholder: plain(''),
      }),
      inputBlock({
        type: 'plain_text_input',
        actionId: 'omitted',
      }),
    ]);

    expect(container.querySelector('#single').placeholder).toBe(singleText);
    expect(container.querySelector('#multiline').placeholder).toBe(
      multilineText
    );
    expect(container.querySelector('#empty').getAttribute('placeholder')).toBe(
      ''
    );
    expect(
      container.querySelector('#omitted').hasAttribute('placeholder')
    ).toBe(false);
  });

  test('static_select keeps raw placeholder, option and selected labels', () => {
    render([
      inputBlock({
        type: 'static_select',
        actionId: 'department',
        placeholder: plain('Choose a team & region'),
        options: [
          { text: plain('Research & Development'), value: 'rnd' },
          {
            text: plain('Tom &amp; Jerry&#x27;s &lt;team&gt;'),
            value: 'entity',
          },
        ],
      }),
    ]);

    expect(
      container.querySelector('.ec-static-select .selected-option').textContent
    ).toBe('Choose a team & region');

    click(container.querySelector('.ec-static-select > div'));
    const options = container.querySelectorAll('.ec-list-box li');
    expect(labelTexts(options)).toEqual([
      'Research & Development',
      'Tom &amp; Jerry&#x27;s &lt;team&gt;',
    ]);

    click(options[0]);
    expect(updateState).toHaveBeenCalledWith(
      expect.objectContaining({ actionId: 'department', value: 'rnd' }),
      expect.anything()
    );
    expect(
      container.querySelector('.ec-static-select .selected-option').textContent
    ).toBe('Research & Development');
  });

  test('multi_static_select keeps raw placeholder, option and chip labels', () => {
    render([
      inputBlock({
        type: 'multi_static_select',
        actionId: 'reviewers',
        placeholder: plain('Choose departments & reviewers'),
        options: [
          { text: plain('Design & Engineering'), value: 'design' },
          { text: plain('Terms & Conditions'), value: 'terms' },
        ],
      }),
    ]);

    const multi = container.querySelector('.ec-multi-select');
    expect(multi.textContent).toBe('Choose departments & reviewers');

    click(multi.firstElementChild);
    const options = multi.querySelectorAll('.ec-list-box li');
    expect(labelTexts(options)).toEqual([
      'Design & Engineering',
      'Terms & Conditions',
    ]);

    click(options[0]);
    expect(updateState).toHaveBeenCalledWith(
      expect.objectContaining({ actionId: 'reviewers', value: ['design'] }),
      expect.anything()
    );
    click(document.body);
    expect(multi.querySelector('.ec-list-box')).toBeNull();
    expect(multi.textContent).toBe('Design & Engineering');
  });

  test('overflow displays the label and dispatches the option value', async () => {
    render([
      {
        type: 'actions',
        blockId: 'request-actions',
        elements: [
          {
            type: 'overflow',
            actionId: 'request-more',
            options: [
              { text: plain('Support & Operations'), value: 'support' },
              { text: plain('Terms & Conditions'), value: 'terms' },
            ],
          },
        ],
      },
    ]);

    click(container.querySelector('button[aria-label="Options"]'));
    const items = container.querySelectorAll('[role="menuitem"]');
    expect(labelTexts(items)).toEqual([
      'Support & Operations',
      'Terms & Conditions',
    ]);
    await act(async () => {
      items[0].click();
    });
    expect(action).toHaveBeenCalledWith(
      expect.objectContaining({ actionId: 'request-more', value: 'support' }),
      expect.anything()
    );
  });

  test('datepicker preserves placeholder text and allows it to be omitted', () => {
    const placeholder = "What's your start date?";
    render([
      inputBlock({
        type: 'datepicker',
        actionId: 'start-date',
        placeholder: plain(placeholder),
      }),
      inputBlock({
        type: 'datepicker',
        actionId: 'optional-date',
      }),
    ]);

    const input = container.querySelector('#start-date');
    expect(input.type).toBe('date');
    expect(input.placeholder).toBe(placeholder);
    expect(input.getAttribute('placeholder')).toBe(placeholder);

    const optionalInput = container.querySelector('#optional-date');
    expect(optionalInput.placeholder).toBe('');
    expect(optionalInput.hasAttribute('placeholder')).toBe(false);
  });

  test('mrkdwn labels are rendered as raw strings instead of serialized HTML', () => {
    render([
      inputBlock({
        type: 'static_select',
        actionId: 'team',
        placeholder: mrkdwn('*Choose a team*'),
        options: [
          { text: mrkdwn('*Research & Development*'), value: 'rnd' },
          { text: mrkdwn('_Sales & Marketing_'), value: 'sales' },
          { text: mrkdwn('Hi :smile:'), value: 'emoji' },
        ],
      }),
    ]);

    expect(
      container.querySelector('.ec-static-select .selected-option').textContent
    ).toBe('*Choose a team*');
    click(container.querySelector('.ec-static-select > div'));
    expect(labelTexts(container.querySelectorAll('.ec-list-box li'))).toEqual([
      '*Research & Development*',
      '_Sales & Marketing_',
      'Hi :smile:',
    ]);
  });

  test('mrkdwn mentions in string-only options stay plain text', () => {
    render([
      inputBlock({
        type: 'static_select',
        actionId: 'mention-team',
        placeholder: plain('Choose a teammate'),
        options: [
          { text: mrkdwn('Hi @alice'), value: 'alice' },
          { text: plain('Research & Development'), value: 'rnd' },
        ],
      }),
    ]);

    expect(
      container.querySelector('.ec-static-select .selected-option').textContent
    ).toBe('Choose a teammate');
    click(container.querySelector('.ec-static-select > div'));
    expect(labelTexts(container.querySelectorAll('.ec-list-box li'))).toEqual([
      'Hi @alice',
      'Research & Development',
    ]);
  });
});
