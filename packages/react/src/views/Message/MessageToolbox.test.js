/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@embeddedchat/ui-elements';
import { RCInstanceProvider } from '../../context/RCInstance';
import { TranslationProvider } from '../../i18n';
import DefaultTheme from '../../theme/DefaultTheme';
import { MessageToolbox } from './MessageToolbox';

jest.mock('../EmojiPicker', () => ({ EmojiPicker: () => null }));
jest.mock('../Markdown', () => ({ Markdown: () => null }));
jest.mock('../AttachmentHandler/Attachment', () => () => null);

const message = {
  _id: 'message-1',
  rid: 'room-1',
  msg: 'Hello',
  u: { _id: 'someone-else' },
};

const rcContext = {
  RCInstance: { getHost: () => 'https://chat.example' },
  ECOptions: {},
};

describe('MessageToolbox translations', () => {
  let container;
  let root;

  const renderToolbox = (translationProps = {}) =>
    act(() =>
      root.render(
        <TranslationProvider {...translationProps}>
          <ThemeProvider theme={DefaultTheme} mode="light">
            <RCInstanceProvider value={rcContext}>
              <MessageToolbox
                message={message}
                authenticatedUserId="me"
                userRoles={['admin']}
                pinRoles={new Set(['admin'])}
                deleteMessageRoles={new Set(['admin'])}
                deleteOwnMessageRoles={new Set()}
                forceDeleteMessageRoles={new Set()}
                editMessageRoles={new Set(['admin'])}
                handleOpenThread={() => () => {}}
              />
            </RCInstanceProvider>
          </ThemeProvider>
        </TranslationProvider>
      )
    );

  const buttonLabels = () =>
    Array.from(container.querySelectorAll('button[aria-label]')).map((button) =>
      button.getAttribute('aria-label')
    );

  beforeAll(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  });

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  test('keeps the English labels by default', () => {
    renderToolbox();
    expect(buttonLabels()).toEqual([
      'Add reaction',
      'Reply in thread',
      'Quote',
      'Star',
      'Copy message',
      'Copy link',
      'Pin',
      'Edit',
      'Delete',
      'Report',
    ]);
  });

  test('shows the labels in Spanish', () => {
    renderToolbox({ language: 'es' });
    expect(buttonLabels()).toEqual([
      'Añadir reacción',
      'Responder en hilo',
      'Cita',
      'Destacar',
      'Copiar mensaje',
      'Copiar enlace',
      'Fijar',
      'Editar',
      'Eliminar',
      'Denunciar',
    ]);
  });

  test('translates the delete confirmation', () => {
    renderToolbox({ language: 'es' });
    act(() => container.querySelector('button[aria-label="Eliminar"]').click());

    const pageText = document.body.textContent;
    expect(pageText).toContain('¿Eliminar este mensaje?');
    expect(pageText).toContain('Cancelar');
    expect(pageText).toContain('Eliminar mensaje');
  });

  test('uses integrator overrides', () => {
    renderToolbox({ translations: { en: { Copy_link: 'Copy permalink' } } });
    expect(buttonLabels()).toContain('Copy permalink');
  });
});
