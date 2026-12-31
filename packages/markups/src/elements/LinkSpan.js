import React from 'react';
import PropTypes from 'prop-types';
import { useTheme } from '@embeddedchat/ui-elements';
import PlainSpan from './PlainSpan';
import StrikeSpan from './StrikeSpan';
import ItalicSpan from './ItalicSpan';
import BoldSpan from './BoldSpan';

const SAFE_PROTOCOLS = new Set(['http:', 'https:', 'mailto:', 'tel:']);

export const sanitizeHref = (href) => {
  if (typeof href !== 'string') {
    return null;
  }
  const trimmed = href.trim();
  if (!trimmed) {
    return null;
  }
  if (/^(?:\/(?!\/)|\.\/?|\.\.\/?|#)/.test(trimmed)) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    return SAFE_PROTOCOLS.has(parsed.protocol) ? trimmed : null;
  } catch {
    return null;
  }
};

const getBaseURI = () => {
  if (typeof document === 'undefined') {
    return '';
  }
  if (document.baseURI) {
    return document.baseURI;
  }

  const base = document.getElementsByTagName('base');
  if (base.length > 0) {
    return base[0].href;
  }

  return document.URL || '';
};

const isExternal = (href) => {
  const baseURI = getBaseURI();
  return !baseURI || href.indexOf(baseURI) !== 0;
};

const LinkSpan = ({ href, label }) => {
  const { theme } = useTheme();
  const { mode } = useTheme();

  const contents = React.useMemo(() => {
    const labelArray = Array.isArray(label) ? label : [label];

    const labelElements = labelArray.map((content, index) => {
      switch (content.type) {
        case 'PLAIN_TEXT':
          return <PlainSpan key={index} contents={content.value} />;

        case 'STRIKE':
          return <StrikeSpan key={index} contents={content.value} />;

        case 'ITALIC':
          return <ItalicSpan key={index} contents={content.value} />;

        case 'BOLD':
          return <BoldSpan key={index} contents={content.value} />;

        default:
          return null;
      }
    });

    return labelElements;
  }, [label]);

  const safeHref = sanitizeHref(href);
  if (!safeHref) {
    return <span>{contents}</span>;
  }

  if (isExternal(safeHref)) {
    return (
      <a
        href={safeHref}
        title={safeHref}
        style={{
          color:
            mode === 'light'
              ? theme.colors.info
              : theme.colors.warningForeground,
        }}
        rel="noopener noreferrer"
        target="_blank"
      >
        {contents}
      </a>
    );
  }
  return (
    <a
      href={safeHref}
      title={safeHref}
      style={{
        color:
          mode === 'light' ? theme.colors.info : theme.colors.warningForeground,
      }}
    >
      {contents}
    </a>
  );
};

export default LinkSpan;

LinkSpan.propTypes = {
  href: PropTypes.string,
  label: PropTypes.array,
};
