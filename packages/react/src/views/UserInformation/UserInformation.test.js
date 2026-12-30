/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import RCContext from '../../context/RCInstance';
import { useUserStore } from '../../store';
import UserInformation from './UserInformation';

jest.mock('@embeddedchat/ui-elements', () => ({
  Box: jest.fn(({ children }) => <div>{children}</div>),
  Sidebar: jest.fn(({ children }) => <div>{children}</div>),
  Popup: jest.fn(({ children }) => <div>{children}</div>),
  Avatar: jest.fn(() => null),
  Icon: jest.fn(() => null),
  Throbber: jest.fn(() => <div>loading</div>),
  useComponentOverrides: () => ({ variantOverrides: {} }),
  appendClassNames: (name) => name,
  useTheme: () => ({
    mode: 'light',
    theme: { colors: { info: '#000', warningForeground: '#000' } },
  }),
}));

jest.mock('../../hooks/useSetExclusiveState', () => () => jest.fn());
jest.mock('../Markdown', () => ({
  Markdown: jest.fn(({ body }) => <div>{body}</div>),
}));
jest.mock('./UserInformation.styles', () => () => ({}));
jest.mock('./UserInfoField', () =>
  jest.fn(({ label, value }) => <div data-label={label}>{value}</div>)
);

describe('UserInformation empty and invalid fields', () => {
  let container;
  let root;

  const renderWithUser = async (currentUser, userResponse) => {
    const userData = jest.fn().mockResolvedValue(userResponse);
    useUserStore.setState({
      currentUser,
      roles: ['admin'],
      userId: 'u1',
      viewUserInfoPermissions: { roles: ['admin'] },
    });

    await act(async () => {
      root.render(
        <RCContext.Provider
          value={{
            RCInstance: {
              userData,
              getHost: () => 'https://example.com',
            },
          }}
        >
          <UserInformation />
        </RCContext.Provider>
      );
    });

    return userData;
  };

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    root = createRoot(container);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('does not render a stray 0 when roles is empty', async () => {
    await renderWithUser(
      { username: 'alice' },
      {
        user: {
          _id: 'u2',
          username: 'alice',
          name: 'Alice',
          roles: [],
        },
      }
    );

    expect(container.textContent).not.toContain('0');
    expect(container.querySelector('[data-label="Roles"]')).toBeNull();
  });

  test('handles missing lastLogin and invalid createdAt', async () => {
    await renderWithUser(
      { username: 'alice' },
      {
        user: {
          _id: 'u2',
          username: 'alice',
          name: 'Alice',
          roles: ['user'],
          lastLogin: null,
          createdAt: 'not-a-date',
        },
      }
    );

    const lastLogin = container.querySelector('[data-label="Last login"]');
    expect(lastLogin.textContent).toBe('Never');
    expect(container.textContent).not.toContain('Invalid Date');
    expect(container.querySelector('[data-label="Created at"]')).toBeNull();
  });

  test('renders valid lastLogin and createdAt dates', async () => {
    await renderWithUser(
      { username: 'alice' },
      {
        user: {
          _id: 'u2',
          username: 'alice',
          name: 'Alice',
          roles: ['admin'],
          lastLogin: '2026-12-29T10:00:00.000Z',
          createdAt: '2025-01-15T00:00:00.000Z',
        },
      }
    );

    const lastLogin = container.querySelector('[data-label="Last login"]');
    const createdAt = container.querySelector('[data-label="Created at"]');
    expect(lastLogin.textContent).not.toBe('Never');
    expect(lastLogin.textContent).not.toContain('Invalid Date');
    expect(createdAt.textContent).toContain('2025');
  });

  test('skips fetching when currentUser username is missing', async () => {
    const userData = await renderWithUser({}, { user: null });
    expect(userData).not.toHaveBeenCalled();
  });
});
