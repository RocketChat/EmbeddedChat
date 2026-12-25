import React, { createContext, useContext, useMemo } from 'react';
import PropTypes from 'prop-types';
import { DEFAULT_LANGUAGE, createTranslator } from './translate';

// The default value keeps components working in English when they are
// rendered without a provider, for example in tests and stories.
const TranslationContext = createContext({
  language: DEFAULT_LANGUAGE,
  t: createTranslator(),
});

export const TranslationProvider = ({
  language = DEFAULT_LANGUAGE,
  translations,
  children,
}) => {
  // Keyed on the dictionary's content, so an inline `translations={{ ... }}`
  // object doesn't re-render every consumer on each render of the host app.
  const translationsKey = translations ? JSON.stringify(translations) : '';
  const value = useMemo(
    () => ({ language, t: createTranslator(language, translations) }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [language, translationsKey]
  );

  return (
    <TranslationContext.Provider value={value}>
      {children}
    </TranslationContext.Provider>
  );
};

TranslationProvider.propTypes = {
  language: PropTypes.string,
  translations: PropTypes.objectOf(PropTypes.objectOf(PropTypes.string)),
  children: PropTypes.node,
};

export const useTranslation = () => useContext(TranslationContext);
