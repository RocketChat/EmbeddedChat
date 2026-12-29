import React from 'react';
import { expect, userEvent, waitFor, within } from '@storybook/test';
import { ThemeProvider } from '../../context/ThemeContextProvider';
import { Avatar } from './Avatar';
import DefaultTheme from '../../theme/DefaultTheme';

// More on how to set up stories at: https://storybook.js.org/docs/react/writing-stories/introduction
export default {
  title: 'Components/Avatar',
  component: Avatar,
};

// More on writing stories with args: https://storybook.js.org/docs/react/writing-stories/args
export const Default = {
  render: (args) => (
    <ThemeProvider theme={DefaultTheme} mode="dark">
      <Avatar {...args} />
    </ThemeProvider>
  ),
};

const validImage = `data:image/svg+xml,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><circle cx="20" cy="20" r="20" fill="teal"/></svg>'
)}`;

const RecoveryExample = () => {
  const [url, setUrl] = React.useState('data:image/png,invalid');
  return (
    <ThemeProvider theme={DefaultTheme}>
      <Avatar url={url} />
      <button type="button" onClick={() => setUrl(validImage)}>
        Load valid avatar
      </button>
    </ThemeProvider>
  );
};

export const RecoverAfterError = {
  render: () => <RecoveryExample />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await waitFor(() => expect(canvasElement.querySelector('img')).toBeNull());
    await userEvent.click(
      canvas.getByRole('button', { name: 'Load valid avatar' })
    );
    await waitFor(() =>
      expect(canvasElement.querySelector('img')?.naturalWidth).toBe(40)
    );
  },
};
