import React, { memo, useMemo, useCallback } from 'react';

import { MultiSelect } from '@embeddedchat/ui-elements';
import { useUiKitState } from '../hooks/useUiKitState';
import { fromTextObjectToString } from '../utils/fromTextObjectToString';

const MultiStaticSelectElement = ({ block, context }) => {
  const [{ loading, value }, action] = useUiKitState(block, context);

  const options = useMemo(
    () =>
      block.options.map((option) => ({
        value: option.value,
        label: fromTextObjectToString(option.text) ?? '',
      })),
    [block.options]
  );

  const handleChange = useCallback(
    (val) => {
      action({ target: { value: val } });
    },
    [action]
  );

  return (
    <MultiSelect
      options={options}
      value={value}
      placeholder={fromTextObjectToString(block.placeholder)}
      disabled={loading}
      onChange={handleChange}
    />
  );
};

export default memo(MultiStaticSelectElement);
