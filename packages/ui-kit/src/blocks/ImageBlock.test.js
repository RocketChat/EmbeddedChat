/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import ImageBlock from './ImageBlock';

jest.mock('@embeddedchat/ui-elements', () => ({
  Box: ({ children, css, ...props }) => <div {...props}>{children}</div>,
  Skeleton: ({ width, height, ...props }) => (
    <div
      data-testid="image-skeleton"
      data-width={String(width)}
      data-height={String(height)}
      {...props}
    />
  ),
  useComponentOverrides: () => ({
    classNames: '',
    styleOverrides: {},
  }),
  useTheme: () => ({
    theme: {
      colors: {
        border: '#e4e4e7',
        secondary: '#f4f4f5',
        foreground: '#09090b',
        mutedForeground: '#71717a',
      },
    },
  }),
}));

describe('ImageBlock', () => {
  let container;
  let root;
  let createdImages;
  const originalCreateElement = document.createElement.bind(document);

  beforeEach(() => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    createdImages = [];

    jest
      .spyOn(document, 'createElement')
      .mockImplementation((tagName, options) => {
        const el = originalCreateElement(tagName, options);
        if (String(tagName).toLowerCase() === 'img') {
          createdImages.push(el);
        }
        return el;
      });
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
    jest.restoreAllMocks();
  });

  const surfaceRenderer = {
    renderTextObject: (textObj) => textObj?.text || '',
  };

  it('stops showing Skeleton when the image fails to load', () => {
    act(() => {
      root.render(
        <ImageBlock
          block={{
            type: 'image',
            imageUrl: 'https://example.com/missing.png',
            altText: 'Broken image',
          }}
          surfaceRenderer={surfaceRenderer}
        />
      );
    });

    expect(
      container.querySelector('[data-testid="image-skeleton"]')
    ).not.toBeNull();

    const effectImg = createdImages[createdImages.length - 1];
    act(() => {
      effectImg.dispatchEvent(new Event('error'));
    });

    expect(
      container.querySelector('[data-testid="image-skeleton"]')
    ).toBeNull();
    const imgBox = container.querySelector(
      '[aria-label="Failed to load image: Broken image"]'
    );
    expect(imgBox).not.toBeNull();
    expect(imgBox.getAttribute('role')).toBe('img');
    expect(imgBox.textContent).toBe('Failed to load image: Broken image');
    expect(imgBox.getAttribute('width')).not.toBe('NaN');
    expect(imgBox.getAttribute('height')).not.toBe('NaN');
  });

  it('avoids NaN dimensions when a completed image reports 0x0 natural dimensions', () => {
    jest
      .spyOn(document, 'createElement')
      .mockImplementation((tagName, options) => {
        const el = originalCreateElement(tagName, options);
        if (String(tagName).toLowerCase() === 'img') {
          Object.defineProperty(el, 'complete', {
            configurable: true,
            get: () => true,
          });
          Object.defineProperty(el, 'naturalWidth', {
            configurable: true,
            get: () => 0,
          });
          Object.defineProperty(el, 'naturalHeight', {
            configurable: true,
            get: () => 0,
          });
          createdImages.push(el);
        }
        return el;
      });

    act(() => {
      root.render(
        <ImageBlock
          block={{
            type: 'image',
            imageUrl: 'https://example.com/empty.png',
            altText: 'Empty image',
          }}
          surfaceRenderer={surfaceRenderer}
        />
      );
    });

    expect(
      container.querySelector('[data-testid="image-skeleton"]')
    ).toBeNull();
    const imgBox = container.querySelector(
      '[aria-label="Failed to load image: Empty image"]'
    );
    expect(imgBox).not.toBeNull();
    expect(Number.isFinite(Number(imgBox.getAttribute('width')))).toBe(true);
    expect(Number.isFinite(Number(imgBox.getAttribute('height')))).toBe(true);
  });

  it('scales valid loaded images proportionally up to maxSize', () => {
    act(() => {
      root.render(
        <ImageBlock
          block={{
            type: 'image',
            imageUrl: 'https://example.com/photo.png',
            altText: 'Valid photo',
          }}
          surfaceRenderer={surfaceRenderer}
        />
      );
    });

    const effectImg = createdImages[createdImages.length - 1];
    Object.defineProperty(effectImg, 'complete', {
      configurable: true,
      get: () => true,
    });
    Object.defineProperty(effectImg, 'naturalWidth', {
      configurable: true,
      get: () => 720,
    });
    Object.defineProperty(effectImg, 'naturalHeight', {
      configurable: true,
      get: () => 360,
    });

    act(() => {
      effectImg.dispatchEvent(new Event('load'));
    });

    expect(
      container.querySelector('[data-testid="image-skeleton"]')
    ).toBeNull();
    const imgBox = container.querySelector('[aria-label="Valid photo"]');
    expect(imgBox).not.toBeNull();
    expect(Number(imgBox.getAttribute('width'))).toBe(360);
    expect(Number(imgBox.getAttribute('height'))).toBe(180);
  });

  it('handles missing imageUrl without creating an img element or staying in loading state', () => {
    act(() => {
      root.render(
        <ImageBlock
          block={{
            type: 'image',
            imageUrl: undefined,
            altText: 'Missing URL',
          }}
          surfaceRenderer={surfaceRenderer}
        />
      );
    });

    expect(createdImages).toHaveLength(0);
    expect(
      container.querySelector('[data-testid="image-skeleton"]')
    ).toBeNull();
  });

  it('ignores late load/error events after imageUrl changes', () => {
    act(() => {
      root.render(
        <ImageBlock
          block={{
            type: 'image',
            imageUrl: 'https://example.com/first.png',
            altText: 'First image',
          }}
          surfaceRenderer={surfaceRenderer}
        />
      );
    });

    const firstImg = createdImages[createdImages.length - 1];

    act(() => {
      root.render(
        <ImageBlock
          block={{
            type: 'image',
            imageUrl: 'https://example.com/second.png',
            altText: 'Second image',
          }}
          surfaceRenderer={surfaceRenderer}
        />
      );
    });

    expect(
      container.querySelector('[data-testid="image-skeleton"]')
    ).not.toBeNull();

    act(() => {
      firstImg.dispatchEvent(new Event('error'));
    });

    expect(
      container.querySelector('[data-testid="image-skeleton"]')
    ).not.toBeNull();
  });

  it('renders generic error text when altText is omitted', () => {
    act(() => {
      root.render(
        <ImageBlock
          block={{
            type: 'image',
            imageUrl: 'https://example.com/missing-no-alt.png',
          }}
          surfaceRenderer={surfaceRenderer}
        />
      );
    });

    const effectImg = createdImages[createdImages.length - 1];
    act(() => {
      effectImg.dispatchEvent(new Event('error'));
    });

    const imgBox = container.querySelector(
      '[aria-label="Image failed to load"]'
    );
    expect(imgBox).not.toBeNull();
    expect(imgBox.textContent).toBe('Image failed to load');
  });

  it('removes both load and error listeners on unmount', () => {
    act(() => {
      root.render(
        <ImageBlock
          block={{
            type: 'image',
            imageUrl: 'https://example.com/pending.png',
            altText: 'Pending image',
          }}
          surfaceRenderer={surfaceRenderer}
        />
      );
    });

    const effectImg = createdImages[createdImages.length - 1];
    const removeSpy = jest.spyOn(effectImg, 'removeEventListener');

    act(() => {
      root.unmount();
    });

    const removedEvents = removeSpy.mock.calls.map(([eventName]) => eventName);
    expect(removedEvents).toContain('load');
    expect(removedEvents).toContain('error');
  });
});
