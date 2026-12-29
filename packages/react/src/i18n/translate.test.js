/* eslint-env jest */
import { builtInTranslations, createTranslator } from './translate';

describe('createTranslator', () => {
  test('defaults to English', () => {
    expect(createTranslator()('Copy_link')).toBe('Copy link');
  });

  test('translates into a built-in language', () => {
    expect(createTranslator('es')('Copy_link')).toBe('Copiar enlace');
  });

  test('falls back to the base language for a regional code', () => {
    expect(createTranslator('es-MX')('Copy_link')).toBe('Copiar enlace');
    expect(createTranslator('es_MX')('Copy_link')).toBe('Copiar enlace');
  });

  test('falls back to English for an unknown language', () => {
    expect(createTranslator('xx')('Copy_link')).toBe('Copy link');
  });

  test.each([undefined, null, '', 42])(
    'falls back to English for the invalid language %p',
    (language) => {
      expect(createTranslator(language)('Copy_link')).toBe('Copy link');
    }
  );

  test('falls back to English for a key the language is missing', () => {
    const t = createTranslator('fr', { fr: { Quote: 'Citer' } });
    expect(t('Quote')).toBe('Citer');
    expect(t('Copy_link')).toBe('Copy link');
  });

  test('returns the key when no language has it', () => {
    expect(createTranslator('es')('Not_a_real_key')).toBe('Not_a_real_key');
    expect(createTranslator()('constructor')).toBe('constructor');
  });

  test('overrides take priority over built-in text', () => {
    const overrides = {
      es: { Copy_link: 'Copiar vínculo' },
      en: { Quote: 'Quote message' },
    };
    const t = createTranslator('es', overrides);
    expect(t('Copy_link')).toBe('Copiar vínculo');
    expect(t('Delete')).toBe('Eliminar');
    expect(createTranslator('en', overrides)('Quote')).toBe('Quote message');
  });

  test('a regional override wins over the base language', () => {
    const t = createTranslator('es-MX', { 'es-MX': { Delete: 'Borrar' } });
    expect(t('Delete')).toBe('Borrar');
    expect(t('Edit')).toBe('Editar');
  });

  test('fills in placeholders', () => {
    const t = createTranslator('en', {
      en: { Greeting: 'Hi {{ name }}, you have {{count}} messages' },
    });
    expect(t('Greeting', { name: 'Ana', count: 0 })).toBe(
      'Hi Ana, you have 0 messages'
    );
    expect(t('Greeting', { name: 'Ana' })).toBe(
      'Hi Ana, you have {{count}} messages'
    );
    expect(t('Greeting')).toBe('Hi {{ name }}, you have {{count}} messages');
  });

  test('ignores inherited and non-object placeholder values', () => {
    const t = createTranslator('en', { en: { Label: 'Value: {{toString}}' } });
    expect(t('Label', {})).toBe('Value: {{toString}}');
    expect(t('Label', 'not an object')).toBe('Value: {{toString}}');
  });
});

describe('built-in languages', () => {
  const englishKeys = Object.keys(builtInTranslations.en).sort();

  test.each(Object.keys(builtInTranslations))(
    '%s has exactly the English keys, all with text',
    (language) => {
      const dictionary = builtInTranslations[language];
      expect(Object.keys(dictionary).sort()).toEqual(englishKeys);
      Object.values(dictionary).forEach((text) => {
        expect(typeof text).toBe('string');
        expect(text.trim()).not.toBe('');
      });
    }
  );
});
