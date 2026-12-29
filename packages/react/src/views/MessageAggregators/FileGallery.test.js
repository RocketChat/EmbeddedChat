/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { useComponentOverrides } from '@embeddedchat/ui-elements';
import { useRCContext } from '../../context/RCInstance';
import { useChannelStore, useMessageStore } from '../../store';
import { MessageAggregator } from './common/MessageAggregator';
import FileGallery from './FileGallery';

jest.mock('@embeddedchat/ui-elements', () => ({
  useComponentOverrides: jest.fn(),
}));
jest.mock('../../context/RCInstance', () => ({ useRCContext: jest.fn() }));
jest.mock('../../store', () => ({
  useChannelStore: jest.fn(),
  useMessageStore: jest.fn(),
}));
jest.mock('./common/MessageAggregator', () => ({
  MessageAggregator: jest.fn(),
}));

const image = {
  name: 'photo.png',
  path: '/photo.png',
  uploadedAt: '2026-11-20T00:00:00Z',
};
const pdf = {
  name: 'document.pdf',
  path: '/document.pdf',
  uploadedAt: '2026-11-21T00:00:00Z',
};

describe('File Gallery file-type filter', () => {
  let root;
  let messages;
  let getAllFiles;

  const props = () => MessageAggregator.mock.calls.at(-1)[0];
  const renderGallery = () => act(async () => root.render(<FileGallery />));
  const select = (filter) =>
    act(async () => props().filterProps.handleFilterSelect(filter));

  beforeEach(() => {
    jest.clearAllMocks();
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    root = createRoot(document.createElement('div'));
    messages = [];
    getAllFiles = jest.fn(async (isPrivate, typeGroup) => ({
      files: typeGroup === 'image' ? [image] : [image, pdf],
    }));
    useRCContext.mockReturnValue({
      RCInstance: { host: 'https://chat.example', rid: 'room-a', getAllFiles },
    });
    useComponentOverrides.mockReturnValue({ variantOverrides: {} });
    useMessageStore.mockImplementation((selector) => selector({ messages }));
    useChannelStore.mockImplementation((selector) =>
      selector({ isChannelPrivate: false })
    );
    MessageAggregator.mockReturnValue(null);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  });

  test('refreshes using the selected file type when a message arrives', async () => {
    await renderGallery();
    expect(getAllFiles).toHaveBeenLastCalledWith(false, '');
    expect(props().searchFiltered).toEqual([pdf, image]);

    await select('image');
    expect(props().searchFiltered).toEqual([image]);

    messages = [{ _id: 'message-1', msg: 'A new plain-text message' }];
    await renderGallery();

    expect(getAllFiles).toHaveBeenLastCalledWith(false, 'image');
    expect(props().filterProps.value).toBe('image');
    expect(props().searchFiltered).toEqual([image]);

    await select('all');
    expect(getAllFiles).toHaveBeenLastCalledWith(false, '');
    expect(props().searchFiltered).toEqual([pdf, image]);
  });

  test.each([
    ['https://chat.example', 'room-b', { files: [pdf] }],
    ['https://other.example', 'room-a', new Error('Files unavailable')],
  ])(
    'clears previous files while loading %s / %s',
    async (host, rid, result) => {
      await renderGallery();
      await select('image');
      expect(props().searchFiltered).toEqual([image]);

      let finish;
      const loadFiles = jest.fn(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          })
      );
      useRCContext.mockReturnValue({
        RCInstance: { host, rid, getAllFiles: loadFiles },
      });
      await renderGallery();

      expect(props().searchFiltered).toEqual([]);
      expect(props().fetching).toBe(true);
      expect(loadFiles).toHaveBeenCalledWith(false, '');

      // The API returns the error object when a request fails.
      await act(async () => finish(result));
      expect(props().fetching).toBe(false);
      expect(props().searchFiltered).toEqual(result.files || []);
    }
  );

  test('ignores a pending refresh for the previous filter', async () => {
    let resolveRefresh;
    getAllFiles.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveRefresh = resolve;
        })
    );

    await renderGallery();
    await select('image');
    await act(async () => resolveRefresh({ files: [image, pdf] }));

    expect(props().filterProps.value).toBe('image');
    expect(props().searchFiltered).toEqual([image]);
  });
});
