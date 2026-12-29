/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import * as UiKit from '@rocket.chat/ui-kit';
import { UiKitContext } from '../contexts/UiKitContext';
import { useUiKitState } from './useUiKitState';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

function renderUseUiKitState(element, context, contextValue = {}) {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = createRoot(container);

  let latest;
  const Harness = () => {
    latest = useUiKitState(element, context);
    return null;
  };

  act(() => {
    root.render(
      <UiKitContext.Provider
        value={{
          action: jest.fn(),
          updateState: jest.fn(),
          ...contextValue,
        }}
      >
        <Harness />
      </UiKitContext.Provider>
    );
  });

  return {
    getCurrent: () => latest,
    cleanup: () => {
      act(() => {
        root.unmount();
      });
      container.remove();
    },
  };
}

describe('useUiKitState', () => {
  test('replaces array state instead of nesting when action receives an array', async () => {
    const action = jest.fn().mockResolvedValue(undefined);
    const updateState = jest.fn().mockResolvedValue(undefined);
    const element = {
      type: 'multi_static_select',
      actionId: 'multi',
      blockId: 'block-1',
      initialOptions: [{ value: 'opt1' }],
    };

    const { getCurrent, cleanup } = renderUseUiKitState(
      element,
      UiKit.BlockContext.ACTION,
      { action, updateState }
    );

    try {
      expect(getCurrent()[0].value).toEqual(['opt1']);

      await act(async () => {
        await getCurrent()[1]({ target: { value: ['opt1', 'opt2'] } });
      });
      expect(getCurrent()[0].value).toEqual(['opt1', 'opt2']);

      await act(async () => {
        await getCurrent()[1]({ target: { value: [] } });
      });
      expect(getCurrent()[0].value).toEqual([]);
    } finally {
      cleanup();
    }
  });

  test('toggles scalar item when current state is an array', async () => {
    const action = jest.fn().mockResolvedValue(undefined);
    const element = {
      type: 'multi_static_select',
      actionId: 'multi-toggle',
      blockId: 'block-2',
      initialOptions: [{ value: 'opt1' }],
    };

    const { getCurrent, cleanup } = renderUseUiKitState(
      element,
      UiKit.BlockContext.ACTION,
      { action }
    );

    try {
      await act(async () => {
        await getCurrent()[1]({ target: { value: 'opt2' } });
      });
      expect(getCurrent()[0].value).toEqual(['opt1', 'opt2']);

      await act(async () => {
        await getCurrent()[1]({ target: { value: 'opt1' } });
      });
      expect(getCurrent()[0].value).toEqual(['opt2']);
    } finally {
      cleanup();
    }
  });
});
