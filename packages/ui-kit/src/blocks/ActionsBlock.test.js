/**
 * @jest-environment jsdom
 */

import React, { act } from 'react';

import { createRoot } from 'react-dom/client';

import ActionsBlock from './ActionsBlock';

global.IS_REACT_ACT_ENVIRONMENT = true;

let mockSurfaceType = 'message';

jest.mock('../hooks/useSurfaceType', () => ({
  useSurfaceType: () => mockSurfaceType,
}));

jest.mock('@rocket.chat/ui-kit', () => ({
  BlockContext: { NONE: 'none' },
}));

jest.mock('@embeddedchat/ui-elements', () => ({
  Box: ({ children }) => <div>{children}</div>,
  Button: ({ children, onClick }) => (
    <button type="button" onClick={onClick}>
      {children}
    </button>
  ),
  useComponentOverrides: () => ({ classNames: '', styleOverrides: {} }),
}));

jest.mock('./ActionsBlock.Action', () => ({ element }) => (
  <div>{element.actionId}</div>
));

const surfaceRenderer = {
  renderTextObject: (textObject) => textObject.text,
};

const makeBlock = (blockId, count) => ({
  appId: 'app-1',
  blockId,
  elements: Array.from({ length: count }, (_, i) => ({
    type: 'button',
    actionId: `${blockId}-action-${i + 1}`,
  })),
});

const renderBlock = (block) => {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  const render = (nextBlock) => {
    act(() => {
      root.render(
        <ActionsBlock block={nextBlock} surfaceRenderer={surfaceRenderer} />
      );
    });
  };

  render(block);

  return {
    container,
    rerender: render,
    unmount: () => {
      act(() => root.unmount());
      container.remove();
    },
  };
};

const showMoreButton = (container) =>
  [...container.querySelectorAll('button')].find(
    (button) => button.textContent === 'Show more...'
  );

describe('ActionsBlock', () => {
  beforeEach(() => {
    mockSurfaceType = 'message';
  });

  it('shows "Show more..." when a block grows past five elements', () => {
    const { container, rerender, unmount } = renderBlock(
      makeBlock('block-1', 3)
    );

    rerender(makeBlock('block-1', 8));

    expect(container.textContent).toContain('block-1-action-5');
    expect(container.textContent).not.toContain('block-1-action-6');
    expect(showMoreButton(container)).toBeTruthy();

    unmount();
  });

  it('expands on click and truncates again for a different block', () => {
    const { container, rerender, unmount } = renderBlock(
      makeBlock('block-1', 8)
    );

    act(() => {
      showMoreButton(container).click();
    });

    expect(container.textContent).toContain('block-1-action-8');
    expect(showMoreButton(container)).toBeFalsy();

    rerender(makeBlock('block-2', 8));

    expect(container.textContent).not.toContain('block-2-action-6');
    expect(showMoreButton(container)).toBeTruthy();

    unmount();
  });

  it('does not truncate on the banner surface', () => {
    mockSurfaceType = 'banner';

    const { container, unmount } = renderBlock(makeBlock('block-1', 8));

    expect(container.textContent).toContain('block-1-action-8');
    expect(showMoreButton(container)).toBeFalsy();

    unmount();
  });
});
