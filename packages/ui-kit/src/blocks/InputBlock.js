import * as UiKit from '@rocket.chat/ui-kit';
import React, { memo, useMemo } from 'react';
import { Box, useTheme } from '@embeddedchat/ui-elements';

import { useUiKitState } from '../hooks/useUiKitState';

const InputBlock = ({ className, block, surfaceRenderer, context }) => {
  const {
    theme: { colors },
  } = useTheme();
  const inputElement = useMemo(
    () => ({
      ...block.element,
      appId: block.element.appId ?? block.appId,
      blockId: block.element.blockId ?? block.blockId,
    }),
    [block.element, block.appId, block.blockId]
  );

  const [{ error }] = useUiKitState(inputElement, context);
  const hint =
    typeof block.hint === 'string'
      ? { type: 'plain_text', text: block.hint }
      : block.hint;

  return (
    <Box
      className={className}
      style={{ display: 'flex', flexDirection: 'column', gap: '0.1rem' }}
    >
      {block.label && (
        <Box is="label" htmlFor={inputElement.actionId}>
          {surfaceRenderer.renderTextObject(
            block.label,
            0,
            UiKit.BlockContext.NONE
          )}
        </Box>
      )}
      <Box style={{ display: 'flex' }}>
        {surfaceRenderer.renderInputBlockElement(inputElement, 0)}
      </Box>
      {error && <Box style={{ color: colors.destructive }}>{error}</Box>}
      {hint?.text && (
        <Box style={{ color: colors.info }}>
          {surfaceRenderer.renderTextObject(hint, 0, UiKit.BlockContext.NONE)}
        </Box>
      )}
    </Box>
  );
};

export default memo(InputBlock);
