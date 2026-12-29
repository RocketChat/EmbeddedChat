/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { TranslationProvider, useTranslation } from './TranslationContext';

const Label = () => {
  const { t, language } = useTranslation();
  return <span data-language={language}>{t('Copy_link')}</span>;
};

const seenTranslators = [];
const RecordTranslator = () => {
  seenTranslators.push(useTranslation().t);
  return null;
};

describe('TranslationProvider', () => {
  let container;
  let root;

  const render = (element) => act(() => root.render(element));
  const label = () => container.querySelector('span');

  beforeAll(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  });

  beforeEach(() => {
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(() => act(() => root.unmount()));

  test('uses English without a provider', () => {
    render(<Label />);
    expect(label().textContent).toBe('Copy link');
    expect(label().dataset.language).toBe('en');
  });

  test('uses English when no language is given', () => {
    render(
      <TranslationProvider>
        <Label />
      </TranslationProvider>
    );
    expect(label().textContent).toBe('Copy link');
  });

  test('re-renders when the language changes', () => {
    render(
      <TranslationProvider language="es">
        <Label />
      </TranslationProvider>
    );
    expect(label().textContent).toBe('Copiar enlace');

    render(
      <TranslationProvider language="en">
        <Label />
      </TranslationProvider>
    );
    expect(label().textContent).toBe('Copy link');
  });

  test('keeps the same translator for an equal inline translations object', () => {
    seenTranslators.length = 0;
    const renderInline = () =>
      render(
        <TranslationProvider
          language="fr"
          translations={{ fr: { Copy_link: 'Copier le lien' } }}
        >
          <RecordTranslator />
        </TranslationProvider>
      );
    renderInline();
    renderInline();
    expect(seenTranslators).toHaveLength(2);
    expect(seenTranslators[0]).toBe(seenTranslators[1]);

    render(
      <TranslationProvider
        language="fr"
        translations={{ fr: { Copy_link: 'Copier le permalien' } }}
      >
        <RecordTranslator />
      </TranslationProvider>
    );
    expect(seenTranslators[2]).not.toBe(seenTranslators[1]);
    expect(seenTranslators[2]('Copy_link')).toBe('Copier le permalien');
  });

  test('applies integrator overrides', () => {
    render(
      <TranslationProvider
        language="fr"
        translations={{ fr: { Copy_link: 'Copier le lien' } }}
      >
        <Label />
      </TranslationProvider>
    );
    expect(label().textContent).toBe('Copier le lien');
  });
});
