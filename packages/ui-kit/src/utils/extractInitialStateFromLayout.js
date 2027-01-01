/* eslint-disable no-restricted-syntax */
import { getInitialValue } from './getInitialValue';
import { hasElement } from './hasElement';
import { hasElements } from './hasElements';

const isActionableElement = (element) =>
  Boolean(
    element &&
      typeof element === 'object' &&
      'actionId' in element &&
      typeof element.actionId === 'string'
  );

const reduceInitialValuesFromLayoutBlock = (state, block) => {
  if (!block || typeof block !== 'object') {
    return state;
  }

  if (block.accessory && isActionableElement(block.accessory)) {
    state[block.accessory.actionId] = {
      value: getInitialValue(block.accessory),
      blockId: block.blockId,
    };
  }

  if (hasElement(block)) {
    if (isActionableElement(block.element)) {
      state[block.element.actionId] = {
        value: getInitialValue(block.element),
        blockId: block.blockId,
      };
    }
  }

  if (hasElements(block)) {
    for (const element of block.elements) {
      if (isActionableElement(element)) {
        state[element.actionId] = {
          value: getInitialValue(element),
          blockId: block.blockId,
        };
      }
    }
  }

  return state;
};

export const extractInitialStateFromLayout = (blocks) =>
  Array.isArray(blocks)
    ? blocks.reduce(reduceInitialValuesFromLayoutBlock, {})
    : {};
