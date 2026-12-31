import React from 'react';
import { css } from '@emotion/react';
import { Box } from '../Box';
import { useComponentOverrides } from '../../hooks';

const getSafeImageUrl = (rawUrl) => {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return null;
  }
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.href;
    }
    return null;
  } catch {
    return null;
  }
};

const MessageGenericPreviewCoverImage = ({
  className = '',
  style = {},
  url,
  width,
  height,
  ...props
}) => {
  const { classNames, styleOverrides } = useComponentOverrides(
    'MessageGenericPreviewCoverImage'
  );

  const safeUrl = getSafeImageUrl(url);
  const numericWidth = Number(width);
  const numericHeight = Number(height);
  const aspectRatioPadding =
    Number.isFinite(numericWidth) &&
    Number.isFinite(numericHeight) &&
    numericWidth > 0 &&
    numericHeight > 0
      ? (numericHeight / numericWidth) * 100
      : 0;

  return (
    <Box
      css={css`
        ${safeUrl ? `background-image: url(${JSON.stringify(safeUrl)});` : ''}
        background-repeat: no-repeat;
        background-position: center;
        background-size: cover;
        width: 100%;
        max-width: 100%;
        overflow: hidden;
      `}
      className={`ec-message-generic-preview__preview ${className} ${classNames}`}
      style={{ ...style, ...styleOverrides }}
      {...props}
    >
      {aspectRatioPadding > 0 && (
        <Box style={{ paddingTop: `${aspectRatioPadding}%` }} />
      )}
    </Box>
  );
};

export default MessageGenericPreviewCoverImage;
