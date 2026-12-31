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
  _id: 'file-1',
  name: 'photo.png',
  path: '/photo.png',
  uploadedAt: '2026-11-20T00:00:00Z',
};
const pdf = {
  _id: 'file-2',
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
    useRCContext.mockReturnValue({ RCInstance: { getAllFiles } });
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

  test('removes deleted file immediately via onDeleteFile', async () => {
    await renderGallery();
    expect(props().searchFiltered).toEqual([pdf, image]);

    await act(async () => props().onDeleteFile(image));
    expect(props().searchFiltered).toEqual([pdf]);
  });

  test('ignores stale getAllFiles response after deletion', async () => {
    let resolveStaleRefresh;
    await renderGallery();
    expect(props().searchFiltered).toEqual([pdf, image]);

    getAllFiles.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          resolveStaleRefresh = resolve;
        })
    );
    messages = [{ _id: 'message-2', msg: 'Trigger background refresh' }];
    await renderGallery();

    await act(async () => props().onDeleteFile(image));
    expect(props().searchFiltered).toEqual([pdf]);

    await act(async () => resolveStaleRefresh({ files: [image, pdf] }));
    expect(props().searchFiltered).toEqual([pdf]);
  });
});
