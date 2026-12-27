import React from 'react';
import { expect, userEvent, within } from '@storybook/test';
import { ThemeProvider } from '../../context/ThemeContextProvider';
import DefaultTheme from '../../theme/DefaultTheme';
import StaticSelect from './StaticSelect';

export default {
  title: 'Components/StaticSelect',
  component: StaticSelect,
};

export const Default = {
  args: {
    options: [
      { value: 'option1', label: 'Option 1' },
      { value: 'option2', label: 'Option 2' },
      { value: 'option3', label: 'Option 3' },
    ],
    placeholder: 'Select an option...',
    value: '',
    disabled: false,
  },
  render: (args) => (
    <ThemeProvider theme={DefaultTheme}>
      <StaticSelect {...args} />
    </ThemeProvider>
  ),
};

const ResetExample = ({ options, ...args }) => {
  const [value, setValue] = React.useState('');
  const [removed, setRemoved] = React.useState(false);

  return (
    <ThemeProvider theme={DefaultTheme}>
      <StaticSelect
        {...args}
        options={removed ? options.slice(1) : options}
        value={value}
        onSelect={setValue}
      />
      <button type="button" onClick={() => setValue('')}>
        Clear
      </button>
      <button type="button" onClick={() => setRemoved(!removed)}>
        {removed ? 'Restore' : 'Remove'} Option 1
      </button>
    </ThemeProvider>
  );
};

export const ResetSelection = {
  args: Default.args,
  render: (args) => <ResetExample {...args} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const selectFirst = async () => {
      await userEvent.click(canvas.getByText('Select an option...'));
      await userEvent.click(canvas.getByText('Option 1'));
    };

    await selectFirst();
    await userEvent.click(canvas.getByText('Clear'));
    await expect(canvas.getByText('Select an option...')).toBeVisible();

    await selectFirst();
    await userEvent.click(canvas.getByText('Remove Option 1'));
    await expect(canvas.getByText('Select an option...')).toBeVisible();
    await userEvent.click(canvas.getByText('Restore Option 1'));
    await expect(canvas.getByText('Option 1')).toBeVisible();
  },
};
