import en from './locales/en';
import es from './locales/es';

export const DEFAULT_LANGUAGE = 'en';

export const builtInTranslations = { en, es };

const PLACEHOLDER = /\{\{\s*(\w+)\s*\}\}/g;

const interpolate = (text, params) =>
  params && typeof params === 'object'
    ? text.replace(PLACEHOLDER, (placeholder, name) =>
        Object.prototype.hasOwnProperty.call(params, name)
          ? String(params[name])
          : placeholder
      )
    : text;

// 'pt-BR' is looked up as 'pt-BR', then 'pt', then English.
const getLanguageChain = (language) => {
  const code =
    typeof language === 'string' && language ? language : DEFAULT_LANGUAGE;
  const [baseCode] = code.split(/[-_]/);
  return [...new Set([code, baseCode, DEFAULT_LANGUAGE])];
};

/**
 * Creates the `t(key, params)` function for a language.
 *
 * A key is looked up in the integrator's overrides first, then in the built-in
 * dictionary, for each language in the chain. A key that isn't found anywhere
 * is returned as is, so missing translations stay visible but never crash.
 *
 * @param {string} [language] Defaults to English.
 * @param {Object<string, Object<string, string>>} [overrides] `{ [language]: { [key]: text } }`
 * @returns {(key: string, params?: Object<string, string | number>) => string}
 */
export const createTranslator = (language, overrides) => {
  const dictionaries = getLanguageChain(language)
    .flatMap((code) => [overrides?.[code], builtInTranslations[code]])
    .filter(Boolean);

  return (key, params) => {
    const dictionary = dictionaries.find(
      (candidate) => typeof candidate[key] === 'string'
    );
    return interpolate(dictionary ? dictionary[key] : key, params);
  };
};
