/* eslint-env es2020, jest */
import { overrideECProps } from './overrideECProps';

describe('overrideECProps', () => {
  let consoleErrorSpy;

  beforeEach(() => {
    consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    consoleErrorSpy.mockRestore();
  });

  test('does not insert theme: undefined when remote theme fails to parse and prevConfig is empty', () => {
    const result = overrideECProps({}, { theme: '{invalid', width: '400px' });

    expect(result).toEqual({ width: '400px' });
    expect('theme' in result).toBe(false);

    // Spreading remoteOverrides onto host props preserves local props.theme
    const merged = { theme: { color: 'blue' }, ...result };
    expect(merged.theme).toEqual({ color: 'blue' });
  });

  test('preserves existing prevConfig.theme when remote theme fails to parse', () => {
    const prev = { theme: { color: 'green' } };
    const result = overrideECProps(prev, { theme: '{invalid' });

    expect(result).toEqual({ theme: { color: 'green' } });
  });

  test('accepts both JSON5 theme strings and already-parsed theme objects', () => {
    const fromString = overrideECProps({}, { theme: "{ color: 'red' }" });
    expect(fromString).toEqual({ theme: { color: 'red' } });

    const themeObj = { color: 'purple' };
    const fromObject = overrideECProps({}, { theme: themeObj });
    expect(fromObject).toEqual({ theme: themeObj });
  });

  test('ignores undefined and empty-string remote values without overwriting prevConfig', () => {
    const prev = { width: '500px', height: '600px' };
    const result = overrideECProps(prev, {
      width: undefined,
      height: '',
      className: 'custom',
    });

    expect(result).toEqual({
      width: '500px',
      height: '600px',
      className: 'custom',
    });
  });
});
