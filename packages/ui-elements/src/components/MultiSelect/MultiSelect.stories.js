import React from 'react';
import { expect, fn, userEvent, within } from '@storybook/test';
import { ThemeProvider } from '../../context/ThemeContextProvider';
import DefaultTheme from '../../theme/DefaultTheme';
import MultiSelect from './MultiSelect';

export default {
  title: 'Components/MultiSelect',
  component: MultiSelect,
};

export const Default = {
  args: {
    options: [
      { value: 'option1', label: 'Option 1' },
      { value: 'option2', label: 'Option 2' },
      { value: 'option3', label: 'Option 3' },
    ],
    placeholder: 'Select options...',
    value: '',
    disabled: false,
  },
  render: (args) => (
    <ThemeProvider theme={DefaultTheme}>
      <MultiSelect {...args} />
    </ThemeProvider>
  ),
};

export const ToggleOnce = {
  ...Default,
  args: { ...Default.args, value: [], onChange: fn() },
  play: async ({ canvasElement, args }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText(args.placeholder));
    const checkbox = canvas.getAllByRole('checkbox', { hidden: true })[1];
    const label = checkbox.closest('label');

    await userEvent.click(label);
    await expect(args.onChange).toHaveBeenCalledTimes(1);
    await expect(checkbox).toBeChecked();

    await userEvent.click(canvas.getByText('Option 1'));
    await expect(args.onChange).toHaveBeenCalledTimes(2);
    await expect(args.onChange).toHaveBeenLastCalledWith([
      'option2',
      'option1',
    ]);

    await userEvent.click(label);
    await expect(args.onChange).toHaveBeenCalledTimes(3);
    await expect(checkbox).not.toBeChecked();
  },
};
