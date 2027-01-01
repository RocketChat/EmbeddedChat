import React from 'react';
import PropTypes from 'prop-types';
import { Box, Icon, useTheme } from '@embeddedchat/ui-elements';
import { useMessageStore } from '../../store';
import { getThreadReplyLabelStyles } from './Message.styles';

const ThreadReplyLabel = ({ threadId, handleOpenThread }) => {
  const { theme } = useTheme();
  const styles = getThreadReplyLabelStyles(theme);
  // The parent can be missing when it is older than the loaded messages
  const parentMessage = useMessageStore((state) =>
    state.messages.find((msg) => msg._id === threadId)
  );

  return (
    <Box
      is="button"
      type="button"
      className="ec-thread-reply-label"
      css={styles.label}
      disabled={!parentMessage}
      onClick={parentMessage && handleOpenThread(parentMessage)}
    >
      <Icon name="thread" size="0.875rem" />
      Replied in thread
    </Box>
  );
};

ThreadReplyLabel.propTypes = {
  threadId: PropTypes.string.isRequired,
  handleOpenThread: PropTypes.func.isRequired,
};

export default ThreadReplyLabel;
