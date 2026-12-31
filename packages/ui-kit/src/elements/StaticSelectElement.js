import React, { memo, useMemo, useCallback } from 'react';

import { StaticSelect } from '@embeddedchat/ui-elements';
import { useUiKitState } from '../hooks/useUiKitState';
import { fromTextObjectToString } from '../utils/fromTextObjectToString';

const StaticSelectElement = ({ block, context }) => {
  const [{ loading, value }, action] = useUiKitState(block, context);

  const options = useMemo(
    () =>
      block.options.map((option) => ({
        value: option.value,
        label: fromTextObjectToString(option.text) ?? '',
      })),
    [block.options]
  );

  const handleSelect = useCallback(
    (selectedValue) => {
      action({ target: { value: selectedValue } });
    },
    [action]
  );
  return (
    <StaticSelect
      value={value}
      options={options}
      disabled={loading}
      placeholder={fromTextObjectToString(block.placeholder)}
      onSelect={handleSelect}
    />
  );
};

export default memo(StaticSelectElement);
