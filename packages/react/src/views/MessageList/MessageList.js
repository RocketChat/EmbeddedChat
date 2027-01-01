import React from 'react';
import PropTypes from 'prop-types';
import { css } from '@emotion/react';
import { isSameDay } from 'date-fns';
import { Box, Icon, Throbber, useTheme } from '@embeddedchat/ui-elements';
import { useMessageStore } from '../../store';
import MessageReportWindow from '../ReportMessage/MessageReportWindow';
import isMessageSequential from '../../lib/isMessageSequential';
import { Message } from '../Message';
import isMessageLastSequential from '../../lib/isMessageLastSequential';
import { MessageBody } from '../Message/MessageBody';
import { MessageDivider } from '../Message/MessageDivider';
import LocalAIMessage from '../LocalAIMessage';

const MessageList = ({
  messages,
  loadingOlderMessages,
  isUserAuthenticated,
  hasMoreMessages,
  firstUnreadMessageId,
  catchUps = [],
  onDismissCatchUp,
}) => {
  const showReportMessage = useMessageStore((state) => state.showReportMessage);
  const messageToReport = useMessageStore((state) => state.messageToReport);
  const isMessageLoaded = useMessageStore((state) => state.isMessageLoaded);
  const { theme } = useTheme();

  const isMessageNewDay = (current, previous) =>
    !previous || !isSameDay(new Date(current.ts), new Date(previous.ts));

  // tshow marks thread replies that were also sent to the channel
  const filteredMessages = messages.filter((msg) => !msg.tmid || msg.tshow);

  const reportedMessage = messages.find((msg) => msg._id === messageToReport);

  return (
    <>
      {filteredMessages.length === 0 ? (
        <Box
          css={css`
            text-align: center;
            margin: auto;
          `}
        >
          <Icon name="thread" size="2rem" />
          <Box>
            {isMessageLoaded
              ? 'No messages'
              : 'Ready to chat? Login now to join the fun.'}
          </Box>
        </Box>
      ) : (
        <>
          {!hasMoreMessages && isUserAuthenticated && (
            <MessageBody
              style={{
                position: 'absolute',
                top: 0,
                left: '50%',
                transform: 'translateX(-50%)',
                padding: '8px 16px',
                zIndex: 10,
              }}
            >
              Start of conversation
            </MessageBody>
          )}
          {loadingOlderMessages && isUserAuthenticated && (
            <Box
              css={css`
                position: absolute;
                top: 0;
                left: 50%;
                transform: translateX(-50%);
                padding: 8px 16px;
                z-index: 10;
              `}
            >
              <Throbber />
            </Box>
          )}
          {filteredMessages
            .slice()
            .reverse()
            .map((msg, index, arr) => {
              const prev = arr[index - 1];
              const next = arr[index + 1];

              if (!msg) return null;
              const newDay = isMessageNewDay(msg, prev);
              const sequential = isMessageSequential(msg, prev, 300);
              const lastSequential =
                sequential && isMessageLastSequential(msg, next);
              const showUnreadDivider =
                firstUnreadMessageId && msg._id === firstUnreadMessageId;

              return (
                <React.Fragment key={msg._id}>
                  {showUnreadDivider && (
                    <MessageDivider unread>Unread Messages</MessageDivider>
                  )}
                  <Message
                    message={msg}
                    newDay={newDay}
                    sequential={sequential}
                    lastSequential={lastSequential}
                    type="default"
                    showAvatar
                  />
                </React.Fragment>
              );
            })}
          {catchUps.map((catchUp) => (
            <LocalAIMessage
              key={catchUp.id}
              catchUp={catchUp}
              onDismiss={onDismissCatchUp}
            />
          ))}
          {showReportMessage && (
            <MessageReportWindow
              messageId={messageToReport}
              message={reportedMessage}
            />
          )}
        </>
      )}
    </>
  );
};

MessageList.propTypes = {
  messages: PropTypes.arrayOf(PropTypes.shape),
  catchUps: PropTypes.arrayOf(PropTypes.object),
  onDismissCatchUp: PropTypes.func,
};

export default MessageList;
