import React, { useState, useMemo } from 'react';
import { isSameDay, format } from 'date-fns';
import {
  Box,
  Sidebar,
  Popup,
  useTheme,
  ActionButton,
  Icon,
} from '@embeddedchat/ui-elements';
import { MessageDivider } from '../../Message/MessageDivider';
import Message from '../../Message/Message';
import getMessageAggregatorStyles from './MessageAggregator.styles';
import { useMessageStore } from '../../../store';
import { useSetMessageList } from '../../../hooks/useSetMessageList';
import LoadingIndicator from './LoadingIndicator';
import NoMessagesIndicator from './NoMessageIndicator';
import FileDisplay from '../../FileMessage/FileMessage';
import useSetExclusiveState from '../../../hooks/useSetExclusiveState';
import { useRCContext } from '../../../context/RCInstance';
import { useJumpToMessage } from '../../../hooks/useJumpToMessage';

export const MessageAggregator = ({
  title,
  iconName,
  noMessageInfo,
  shouldRender,
  fetchedMessageList,
  filterProps,
  searchProps,
  searchFiltered,
  fetching,
  type = 'message',
  viewType = 'Sidebar',
}) => {
  const { theme } = useTheme();
  const styles = getMessageAggregatorStyles(theme);
  const setExclusiveState = useSetExclusiveState();
  const { ECOptions } = useRCContext();
  const showRoles = ECOptions?.showRoles;
  const messages = useMessageStore((state) => state.messages);
  const threadMessages = useMessageStore((state) => state.threadMessages) || [];
  const allMessages = useMemo(
    () => [...messages, ...[...threadMessages].reverse()],
    [messages, threadMessages]
  );

  const [messageRendered, setMessageRendered] = useState(false);
  const { loading, messageList } = useSetMessageList(
    fetchedMessageList || searchFiltered || allMessages,
    shouldRender
  );

  const { jumpToMessage } = useJumpToMessage();

  const setJumpToMessage = (msg) => {
    if (!msg || !msg._id) {
      console.error('Invalid message object:', msg);
      return;
    }
    jumpToMessage(msg);
  };

  const isMessageNewDay = (current, previous) =>
    !previous || !isSameDay(new Date(current.ts), new Date(previous.ts));

  const noMessages = messageList?.length === 0 || !messageRendered;
  const ViewComponent = viewType === 'Popup' ? Popup : Sidebar;

  return (
    <ViewComponent
      title={title}
      iconName={iconName}
      filterProps={filterProps}
      searchProps={searchProps}
      onClose={() => setExclusiveState(null)}
      style={{
        width: '400px',
        padding: 0,
        zIndex: window.innerWidth <= 780 ? 1 : null,
      }}
      {...(viewType === 'Popup'
        ? {
            isPopupHeader: true,
          }
        : {})}
    >
      {fetching || loading ? (
        <LoadingIndicator />
      ) : (
        <Box
          css={[
            styles.listContainerStyles,
            noMessages && styles.noMessageStyles,
          ]}
        >
          {noMessages && (
            <NoMessagesIndicator iconName={iconName} message={noMessageInfo} />
          )}

          {[...new Map(messageList.map((msg) => [msg._id, msg])).values()].map(
            (msg, index, arr) => {
              const newDay = isMessageNewDay(msg, arr[index - 1]);
              if (!messageRendered && shouldRender(msg)) {
                setMessageRendered(true);
              }

              return (
                <React.Fragment key={msg._id}>
                  {type === 'message' && newDay && (
                    <MessageDivider>
                      {format(new Date(msg.ts), 'MMMM d, yyyy')}
                    </MessageDivider>
                  )}
                  {type === 'file' ? (
                    <FileDisplay
                      key={`${msg._id}-aggregated`}
                      fileMessage={msg}
                    />
                  ) : (
                    <Box
                      position="relative"
                      style={{
                        display: 'flex',
                      }}
                    >
                      <Message
                        key={`${msg._id}-aggregated`}
                        message={msg}
                        newDay={false}
                        type="default"
                        showAvatar
                        showToolbox={false}
                        showRoles={showRoles}
                        isInSidebar
                        style={{
                          flex: 1,
                          padding: 0,
                          marginLeft: '15px',
                          minWidth: 0,
                        }}
                      />

                      <ActionButton
                        square
                        ghost
                        onClick={() => setJumpToMessage(msg)}
                        css={{
                          position: 'relative',
                          zIndex: 10,
                          marginRight: '5px',
                        }}
                      >
                        <Icon name="arrow-back" size="1.25rem" />
                      </ActionButton>
                    </Box>
                  )}
                </React.Fragment>
              );
            }
          )}
        </Box>
      )}
    </ViewComponent>
  );
};
