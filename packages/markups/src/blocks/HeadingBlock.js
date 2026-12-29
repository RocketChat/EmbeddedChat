import PropTypes from 'prop-types';
import React from 'react';
import InlineElements from '../elements/InlineElements';

const HeadingBlock = ({ contents, level = 1 }) => {
  const HeadingTag = `h${level}`;
  return (
    <HeadingTag>
      <InlineElements contents={contents} />
    </HeadingTag>
  );
};

export default HeadingBlock;

HeadingBlock.propTypes = {
  contents: PropTypes.arrayOf(PropTypes.object),
  level: PropTypes.number,
};
