import JSON5 from 'json5';

const isPlainObject = (val) =>
  val !== null && typeof val === 'object' && !Array.isArray(val);

export const overrideECProps = (prevConfig, remoteConfig) => {
  if (!remoteConfig || Object.keys(remoteConfig).length === 0) {
    return prevConfig;
  }

  const parseTheme = (themeValue) => {
    if (isPlainObject(themeValue)) {
      return themeValue;
    }
    if (typeof themeValue !== 'string') {
      return null;
    }
    try {
      const parsed = JSON5.parse(themeValue);
      return isPlainObject(parsed) ? parsed : null;
    } catch (e) {
      console.error('Failed to parse theme: ', e);
      return null;
    }
  };

  const updatedConfig = {
    ...prevConfig,
    ...Object.keys(remoteConfig).reduce((acc, key) => {
      const value = remoteConfig[key];
      if (value !== '' && value !== undefined) {
        if (key === 'theme') {
          const parsedTheme = parseTheme(value);
          if (parsedTheme) {
            acc[key] = parsedTheme;
          }
        } else {
          acc[key] = value;
        }
      }
      return acc;
    }, {}),
  };

  return updatedConfig;
};
