import { getTokenStorage } from './auth';
import {
  getDraftMessage,
  saveDraftMessage,
  deleteDraftMessage,
} from './draftMessage';

describe('safe localStorage access', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('handles SecurityError from Storage.prototype methods without throwing', async () => {
    const securityError = new DOMException('Access denied', 'SecurityError');
    jest.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw securityError;
    });
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw securityError;
    });
    jest.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw securityError;
    });

    const storage = getTokenStorage(false, 'ec_token_test');

    await expect(storage.getToken()).resolves.toBeNull();
    await expect(storage.saveToken('token-123')).resolves.toBeUndefined();
    await expect(storage.deleteToken()).resolves.toBeUndefined();

    expect(
      getDraftMessage('room-1', undefined, 'user-1', 'https://example.com')
    ).toBeNull();
    expect(() =>
      saveDraftMessage(
        'room-1',
        undefined,
        'user-1',
        'https://example.com',
        'hello'
      )
    ).not.toThrow();
    expect(() =>
      saveDraftMessage(
        'room-1',
        undefined,
        'user-1',
        'https://example.com',
        '   '
      )
    ).not.toThrow();
    expect(() =>
      deleteDraftMessage('room-1', undefined, 'user-1', 'https://example.com')
    ).not.toThrow();
  });

  test('handles QuotaExceededError on write without throwing', async () => {
    const quotaError = new DOMException('Quota exceeded', 'QuotaExceededError');
    jest.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw quotaError;
    });

    const storage = getTokenStorage(false, 'ec_token_test');

    await expect(storage.saveToken('token-123')).resolves.toBeUndefined();
    expect(() =>
      saveDraftMessage(
        'room-1',
        undefined,
        'user-1',
        'https://example.com',
        'hello'
      )
    ).not.toThrow();
  });
});
