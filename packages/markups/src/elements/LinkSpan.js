import React from 'react';
import PropTypes from 'prop-types';
import { useTheme } from '@embeddedchat/ui-elements';
import PlainSpan from './PlainSpan';
import StrikeSpan from './StrikeSpan';
import ItalicSpan from './ItalicSpan';
import BoldSpan from './BoldSpan';

const getBaseURI = () => {
  if (document.baseURI) {
    return document.baseURI;
  }

  // Should be exactly one tag:
  //   https://developer.mozilla.org/en-US/docs/Web/HTML/Element/base
  const base = document.getElementsByTagName('base');

  // Return location from BASE tag.
  if (base.length > 0) {
    return base[0].href;
  }

  // Else use implementation of documentURI:
  //   http://www.w3.org/TR/DOM-Level-3-Core/core.html#Node3-baseURI
  return document.URL;
};

const isExternal = (href) => {
  try {
    const base = new URL(getBaseURI());
    const url = new URL(href, base);

    return (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.origin !== base.origin
    );
  } catch {
    return false;
  }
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

  if (isExternal(href)) {
    return (
      <a
        href={href}
        title={href}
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
      href={href}
      title={href}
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
