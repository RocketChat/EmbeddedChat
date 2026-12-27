/** @jest-environment jsdom */
/* eslint-env jest */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ThemeProvider } from '@embeddedchat/ui-elements';
import DefaultTheme from '../../theme/DefaultTheme';
import LinkPreview from './LinkPreview';

const pageUrl = 'https://news.example/articles/story?ref=chat#section';

const thumbnailSrc = (meta, url = pageUrl) => {
  const container = document.createElement('div');
  container.innerHTML = renderToStaticMarkup(
    <ThemeProvider theme={DefaultTheme}>
      <LinkPreview url={url} meta={meta} showDropdown={false} />
    </ThemeProvider>
  );
  return container.querySelector('img')?.getAttribute('src');
};

describe('LinkPreview thumbnails', () => {
  it.each([
    ['/cover.jpg', 'https://news.example/cover.jpg'],
    ['images/cover.jpg', 'https://news.example/articles/images/cover.jpg'],
    ['//cdn.example/cover.jpg', 'https://cdn.example/cover.jpg'],
    ['https://cdn.example/cover.jpg', 'https://cdn.example/cover.jpg'],
  ])('resolves %s against the linked page', (ogImage, expected) => {
    expect(thumbnailSrc({ ogImage })).toBe(expected);
  });

  it('resolves the preferred oEmbed thumbnail before falling back to ogImage', () => {
    expect(
      thumbnailSrc({
        oembedThumbnailUrl: '../photo.jpg',
        ogImage: '/other.jpg',
      })
    ).toBe('https://news.example/photo.jpg');
  });

  it('keeps an absolute image when the page URL is invalid', () => {
    const ogImage = 'https://cdn.example/cover.jpg';
    expect(thumbnailSrc({ ogImage }, 'invalid')).toBe(ogImage);
  });
});
