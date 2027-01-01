import * as UiKit from '@rocket.chat/ui-kit';
import React, { memo, useEffect, useState } from 'react';
import {
  Box,
  Skeleton,
  useComponentOverrides,
  useTheme,
} from '@embeddedchat/ui-elements';
import { ImageBlockStyles as styles } from './blocks.styles';

const maxSize = 360;
const defaultSize = {
  width: maxSize,
  height: (maxSize * 9) / 21,
};

const fetchImageState = (img, hasError = false) => {
  if (hasError) {
    return {
      loading: false,
      error: true,
      ...defaultSize,
    };
  }

  if (!img.complete) {
    return {
      loading: true,
      error: false,
      ...defaultSize,
    };
  }

  const { naturalWidth, naturalHeight } = img;

  if (!naturalWidth || !naturalHeight) {
    return {
      loading: false,
      error: true,
      ...defaultSize,
    };
  }

  const scaleRatio =
    naturalWidth > naturalHeight
      ? Math.min(naturalWidth, maxSize) / naturalWidth
      : Math.min(naturalHeight, maxSize) / naturalHeight;

  return {
    loading: false,
    error: false,
    width: naturalWidth * scaleRatio,
    height: naturalHeight * scaleRatio,
  };
};

const ImageBlock = ({ className, block, surfaceRenderer }) => {
  const { classNames, styleOverrides } = useComponentOverrides('ImageBlock');
  const { theme } = useTheme();

  const [{ loading, error, width, height }, setState] = useState(() => {
    if (!block?.imageUrl) {
      return {
        loading: false,
        error: true,
        ...defaultSize,
      };
    }
    const img = document.createElement('img');
    img.src = block.imageUrl;
    return fetchImageState(img);
  });

  useEffect(() => {
    if (!block?.imageUrl) {
      setState({
        loading: false,
        error: true,
        ...defaultSize,
      });
      return undefined;
    }

    let active = true;
    const img = document.createElement('img');

    const handleLoad = () => {
      if (!active) return;
      setState(fetchImageState(img));
    };

    const handleError = () => {
      if (!active) return;
      setState(fetchImageState(img, true));
    };

    img.addEventListener('load', handleLoad);
    img.addEventListener('error', handleError);
    img.src = block.imageUrl;

    if (img.complete) {
      img.removeEventListener('load', handleLoad);
      img.removeEventListener('error', handleError);
      setState(fetchImageState(img));
    } else {
      setState({
        loading: true,
        error: false,
        ...defaultSize,
      });
    }

    return () => {
      active = false;
      img.removeEventListener('load', handleLoad);
      img.removeEventListener('error', handleError);
    };
  }, [block?.imageUrl]);

  return (
    <Box
      css={styles.imageBlock}
      className={`ec-image-block ${className} ${classNames}`}
      style={styleOverrides}
    >
      <Box style={{ overflow: 'hidden', width }}>
        {block.title && (
          <Box css={styles.imageTitle}>
            {surfaceRenderer.renderTextObject(
              block.title,
              0,
              UiKit.BlockContext.NONE
            )}
          </Box>
        )}
        {loading ? (
          <Skeleton variant="rect" width={width} height={height} />
        ) : error ? (
          (() => {
            const errorMessage = block.altText
              ? `Failed to load image: ${block.altText}`
              : 'Image failed to load';
            return (
              <Box
                css={styles.imageError(width, height, theme)}
                width={width}
                height={height}
                role="img"
                aria-label={errorMessage}
              >
                {errorMessage}
              </Box>
            );
          })()
        ) : (
          <Box
            css={styles.image(block.imageUrl, width, height)}
            width={width}
            height={height}
            aria-label={block.altText}
          />
        )}
      </Box>
    </Box>
  );
};

export default memo(ImageBlock);
