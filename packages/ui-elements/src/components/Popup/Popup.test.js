/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '../../context/ThemeContextProvider';
import DefaultTheme from '../../theme/DefaultTheme';
import Popup from './Popup';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function renderPopup(onClose) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  act(() => {
    root.render(
      <ThemeProvider theme={DefaultTheme}>
        <Popup onClose={onClose}>
          <div data-testid="popup-child">Inside Popup</div>
        </Popup>
      </ThemeProvider>
    );
  });

  return {
    cleanup: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('Popup click-outside handling', () => {
  test('does not close when clicking a child element inside .ec-menu-item', () => {
    const onClose = jest.fn();
    const { cleanup } = renderPopup(onClose);

    const menuItem = document.createElement('div');
    menuItem.className = 'ec-menu-item';
    const nestedIcon = document.createElement('span');
    menuItem.appendChild(nestedIcon);
    document.body.appendChild(menuItem);

    try {
      act(() => {
        nestedIcon.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(onClose).not.toHaveBeenCalled();
    } finally {
      menuItem.remove();
      cleanup();
    }
  });

  test('closes without throwing when clicking outside or on a non-Element target', () => {
    const onClose = jest.fn();
    const { cleanup } = renderPopup(onClose);

    const outside = document.createElement('div');
    const textNode = document.createTextNode('outside');
    outside.appendChild(textNode);
    document.body.appendChild(outside);

    try {
      act(() => {
        textNode.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(onClose).toHaveBeenCalledTimes(1);

      act(() => {
        outside.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(onClose).toHaveBeenCalledTimes(2);
    } finally {
      outside.remove();
      cleanup();
    }
  });

  test('does not close when clicking inside the popup', () => {
    const onClose = jest.fn();
    const { cleanup } = renderPopup(onClose);

    try {
      const child = document.querySelector('[data-testid="popup-child"]');
      act(() => {
        child.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(onClose).not.toHaveBeenCalled();
    } finally {
      cleanup();
    }
  });
});
