import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { css } from '@emotion/react';
import PropTypes from 'prop-types';
import {
  Box,
  Heading,
  Icon,
  Menu,
  useToastBarDispatch,
  useComponentOverrides,
  useTheme,
  Avatar,
} from '@embeddedchat/ui-elements';
import { useRCContext } from '../../context/RCInstance';
import {
  useUserStore,
  useMessageStore,
  useMemberStore,
  useSearchMessageStore,
  useChannelStore,
  useThreadsMessageStore,
  useMentionsStore,
  usePinnedMessageStore,
  useStarredMessageStore,
  useFileStore,
  useSidebarStore,
  useAiStore,
} from '../../store';
import { DynamicHeader } from '../DynamicHeader';
import useFetchChatData from '../../hooks/useFetchChatData';
import useSettingsStore from '../../store/settingsStore';
import getChatHeaderStyles from './ChatHeader.styles';
import useSetExclusiveState from '../../hooks/useSetExclusiveState';
import SurfaceMenu from '../SurfaceMenu/SurfaceMenu';

const ROOM_CHANGE_TYPES = new Set([
  'r',
  'room_changed_topic',
  'room_changed_announcement',
  'room_changed_description',
  'room_changed_privacy',
]);

const GlobeIcon = ({ size }) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ marginRight: '4px', flexShrink: 0 }}
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="2" y1="12" x2="22" y2="12" />
    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z" />
  </svg>
);

const ChatHeader = ({
  isClosable,
  setClosableState,
  fullScreen,
  setFullScreen,
  className = '',
  style = {},
  optionConfig = {
    surfaceItems: ['catch-up', 'minmax', 'close'],
    menuItems: [
      'thread',
      'mentions',
      'starred',
      'pinned',
      'files',
      'members',
      'search',
      'rInfo',
      'logout',
    ],
  },
}) => {
  const { classNames, styleOverrides, configOverrides } =
    useComponentOverrides('ChatHeader');

  const surfaceItems =
    configOverrides.optionConfig?.surfaceItems || optionConfig.surfaceItems;
  const menuItems =
    configOverrides.optionConfig?.menuItems || optionConfig.menuItems;
  const theme = useTheme();
  const styles = getChatHeaderStyles(theme);
  const setExclusiveState = useSetExclusiveState();
  const channelInfo = useChannelStore((state) => state.channelInfo);
  const setChannelInfo = useChannelStore((state) => state.setChannelInfo);
  const setShowChannelinfo = useChannelStore(
    (state) => state.setShowChannelinfo
  );
  const isChannelPrivate = useChannelStore((state) => state.isChannelPrivate);
  const setIsChannelPrivate = useChannelStore(
    (state) => state.setIsChannelPrivate
  );
  const setIsChannelArchived = useChannelStore(
    (state) => state.setIsChannelArchived
  );
  const isRoomTeam = useChannelStore((state) => state.isRoomTeam);
  const setIsRoomTeam = useChannelStore((state) => state.setIsRoomTeam);
  const setIsChannelReadOnly = useChannelStore(
    (state) => state.setIsChannelReadOnly
  );
  const workspaceLevelRoles = useUserStore((state) => state.roles);

  const { RCInstance, ECOptions } = useRCContext();
  const {
    channelName,
    anonymousMode,
    showRoles,
    theme: configTheme,
  } = ECOptions ?? {};

  const isFederated = channelInfo?.federated || configTheme === 'matrix';

  const isUserAuthenticated = useUserStore(
    (state) => state.isUserAuthenticated
  );
  const setIsUserAuthenticated = useUserStore(
    (state) => state.setIsUserAuthenticated
  );
  const setShowSidebar = useSidebarStore((state) => state.setShowSidebar);
  const dispatchToastMessage = useToastBarDispatch();
  const { getMessagesAndRoles } = useFetchChatData(showRoles);
  const setMessageLimit = useSettingsStore((state) => state.setMessageLimit);
  const setMessages = useMessageStore((state) => state.setMessages);
  const avatarUrl = useUserStore((state) => state.avatarUrl);
  const setUserAvatarUrl = useUserStore((state) => state.setUserAvatarUrl);
  const headerTitle = useMessageStore((state) => state.headerTitle);
  const filtered = useMessageStore((state) => state.filtered);
  const setFilter = useMessageStore((state) => state.setFilter);
  const setCanSendMsg = useUserStore((state) => state.setCanSendMsg);
  const authenticatedUserId = useUserStore((state) => state.userId);
  const addCatchUp = useAiStore((state) => state.addCatchUp);
  const isCatchUpProcessing = useAiStore((state) => state.isCatchUpProcessing);
  const setCatchUpProcessing = useAiStore(
    (state) => state.setCatchUpProcessing
  );
  const [isAiAvailable, setIsAiAvailable] = useState(false);

  const isThreadOpen = useMessageStore((state) => state.isThreadOpen);
  const threadMainMessage = useMessageStore((state) => state.threadMainMessage);

  const closeThread = useMessageStore((state) => state.closeThread);

  useEffect(() => {
    if (!ECOptions?.aiAdapter?.isAvailable) {
      setIsAiAvailable(false);
      return undefined;
    }

    let active = true;
    ECOptions.aiAdapter
      .isAvailable()
      .then((available) => active && setIsAiAvailable(available))
      .catch(() => active && setIsAiAvailable(false));

    return () => {
      active = false;
    };
  }, [ECOptions?.aiAdapter]);

  const handleCatchUp = useCallback(async () => {
    if (!ECOptions?.aiAdapter?.summarize || isCatchUpProcessing) return;

    const threadId = isThreadOpen ? threadMainMessage?._id : null;
    const sourceMessages = threadId
      ? [
          threadMainMessage,
          ...useMessageStore.getState().threadMessages,
        ].filter(Boolean)
      : useMessageStore.getState().messages;

    if (!sourceMessages.length) return;
    const recentMessages = [...sourceMessages]
      .sort((first, second) => new Date(first.ts) - new Date(second.ts))
      .slice(-20);

    setCatchUpProcessing(true);
    try {
      const text = await ECOptions.aiAdapter.summarize(recentMessages, {
        roomId: ECOptions.roomId,
        userId: authenticatedUserId,
        history: recentMessages,
      });
      if (text) addCatchUp({ text, threadId });
    } catch (error) {
      console.error('[AI Adapter] catch up failed:', error);
      dispatchToastMessage({
        type: 'error',
        message: 'Could not generate a catch up. Please try again.',
      });
    } finally {
      setCatchUpProcessing(false);
    }
  }, [
    ECOptions,
    isCatchUpProcessing,
    isThreadOpen,
    threadMainMessage,
    authenticatedUserId,
    setCatchUpProcessing,
    addCatchUp,
    dispatchToastMessage,
  ]);

  const setShowMembers = useMemberStore((state) => state.setShowMembers);
  const setShowSearch = useSearchMessageStore((state) => state.setShowSearch);
  const setShowPinned = usePinnedMessageStore((state) => state.setShowPinned);
  const setShowStarred = useStarredMessageStore(
    (state) => state.setShowStarred
  );
  const setShowAllThreads = useThreadsMessageStore(
    (state) => state.setShowAllThreads
  );
  const setShowAllFiles = useFileStore((state) => state.setShowAllFiles);
  const setShowMentions = useMentionsStore((state) => state.setShowMentions);
  const getChannelAvatarURL = (channelname) => {
    const host = RCInstance.getHost();
    return `${host}/avatar/${channelname}`;
  };
  const handleGoBack = async () => {
    if (isUserAuthenticated) {
      getMessagesAndRoles();
    } else {
      getMessagesAndRoles(anonymousMode);
    }
    setFilter(false);
  };
  const handleLogout = useCallback(async () => {
    try {
      const error = await RCInstance.logout();
      if (error) throw error;
    } catch (e) {
      dispatchToastMessage({
        type: 'error',
        message: 'Could not finish signing out of Rocket.Chat.',
      });
    } finally {
      setMessages([]);
      setChannelInfo({});
      setShowSidebar(false);
      setUserAvatarUrl(null);
      useMessageStore.setState({ isMessageLoaded: false });
      setIsUserAuthenticated(false);
    }
  }, [
    RCInstance,
    dispatchToastMessage,
    setIsUserAuthenticated,
    setMessages,
    setChannelInfo,
    setShowSidebar,
    setUserAvatarUrl,
  ]);

  useEffect(() => {
    const getMessageLimit = async () => {
      try {
        const messageLimitObj = await RCInstance.getMessageLimit();
        setMessageLimit(messageLimitObj?.value);
      } catch (e) {
        console.error('Failed to fetch message limit', e);
        setMessageLimit(undefined);
      }
    };

    let isActive = true;
    const requestRoomId = RCInstance.rid;

    const setMessageAllowed = async (privateChannel = isChannelPrivate) => {
      const permissionRes = await RCInstance.permissionInfo();
      const channelRolesRes = await RCInstance.getChannelRoles(privateChannel);
      if (!isActive || RCInstance.rid !== requestRoomId) return;

      if (permissionRes.success && channelRolesRes.success) {
        const postMsgRoles =
          permissionRes.update.find(({ _id }) => _id === 'post-readonly')
            ?.roles || [];
        const channelLevelRoles = channelRolesRes.roles
          .filter((chRole) => chRole.u?._id === authenticatedUserId)
          .flatMap((chRole) => chRole.roles);

        const allRoles = [...channelLevelRoles, ...workspaceLevelRoles];
        const canSendMsg = postMsgRoles.some((role) => allRoles.includes(role));

        setCanSendMsg(canSendMsg);
      }
    };

    const getChannelInfo = async () => {
      const res = await RCInstance.channelInfo();
      if (!isActive || RCInstance.rid !== requestRoomId) return;
      if (res.success) {
        setChannelInfo(res.room);
        setIsChannelPrivate(res.room.t === 'p');
        setIsRoomTeam(Boolean(res.room?.teamMain));
        setIsChannelReadOnly(Boolean(res.room?.ro));
        if (res.room?.ro) {
          setCanSendMsg(false);
          setMessageAllowed(res.room.t === 'p');
        } else {
          setCanSendMsg(true);
        }
      } else if (
        'errorType' in res &&
        res.errorType === 'error-room-not-found'
      ) {
        dispatchToastMessage({
          type: 'error',
          message: "Channel doesn't exist. Logging out.",
        });
        await handleLogout();
      } else if (
        'errorType' in res &&
        res.errorType === 'error-room-archived'
      ) {
        setIsChannelArchived(true);
        const roomInfo = await RCInstance.getRoomInfo();
        if (!isActive || RCInstance.rid !== requestRoomId) return;
        setChannelInfo(roomInfo?.room);
      } else if ('errorType' in res && res.errorType === 'Not Allowed') {
        dispatchToastMessage({
          type: 'error',
          message:
            "You don't have permission to access this channel. Logging out",
        });
        await handleLogout();
      }
    };

    if (isUserAuthenticated) {
      getChannelInfo();
      getMessageLimit();
    }

    return () => {
      isActive = false;
    };
  }, [
    isUserAuthenticated,
    RCInstance,
    setChannelInfo,
    setIsChannelPrivate,
    dispatchToastMessage,
    isChannelPrivate,
    setCanSendMsg,
    authenticatedUserId,
    setMessageLimit,
    workspaceLevelRoles,
    setIsChannelReadOnly,
    handleLogout,
  ]);

  // Room setting changes only arrive as system messages, so refetch the room to show the new values.
  useEffect(() => {
    if (!isUserAuthenticated) return undefined;
    const onRoomChanged = async (message) => {
      if (!ROOM_CHANGE_TYPES.has(message?.t)) return;
      const res = await RCInstance.channelInfo();
      if (res?.success) {
        setChannelInfo(res.room);
        setIsChannelPrivate(res.room.t === 'p');
      }
    };
    RCInstance.addMessageListener(onRoomChanged);
    return () => RCInstance.removeMessageListener(onRoomChanged);
  }, [RCInstance, isUserAuthenticated, setChannelInfo, setIsChannelPrivate]);

  const options = useMemo(
    () => ({
      'catch-up': {
        label: isCatchUpProcessing ? 'Creating catch up' : 'Catch up',
        id: 'catch-up',
        onClick: handleCatchUp,
        iconName: 'summarize',
        visible: Boolean(
          isAiAvailable &&
            ECOptions?.aiAdapter?.summarize &&
            isUserAuthenticated
        ),
      },
      minmax: {
        label: `${fullScreen ? 'Minimize' : 'Maximize'}`,
        id: 'minmax',
        onClick: () => setFullScreen((prev) => !prev),
        iconName: `${fullScreen ? 'collapse' : 'expand'}`,
        visible: true,
      },
      close: {
        label: 'Close',
        id: 'close',
        onClick: () => setClosableState((prev) => !prev),
        iconName: 'cross',
        visible: isClosable,
      },
      thread: {
        label: 'Threads',
        id: 'thread',
        onClick: () => setExclusiveState(setShowAllThreads),
        iconName: 'thread',
        visible: true,
      },
      mentions: {
        label: 'Mentions',
        id: 'mention',
        onClick: () => setExclusiveState(setShowMentions),
        iconName: 'at',
        visible: true,
      },
      starred: {
        label: 'Starred Messages',
        id: 'starred',
        onClick: () => setExclusiveState(setShowStarred),
        iconName: 'star',
        visible: true,
      },
      pinned: {
        label: 'Pinned Messages',
        id: 'pinned',
        onClick: () => setExclusiveState(setShowPinned),
        iconName: 'pin',
        visible: true,
      },
      members: {
        label: 'Members',
        id: 'members',
        onClick: () => setExclusiveState(setShowMembers),
        iconName: 'members',
        visible: isUserAuthenticated,
      },
      files: {
        label: 'Files',
        id: 'files',
        onClick: () => setExclusiveState(setShowAllFiles),
        iconName: 'clip',
        visible: isUserAuthenticated,
      },
      search: {
        label: 'Search Messages',
        id: 'search',
        onClick: () => setExclusiveState(setShowSearch),
        iconName: 'magnifier',
        visible: isUserAuthenticated,
      },
      rInfo: {
        label: 'Room Information',
        id: 'rInfo',
        onClick: () => setExclusiveState(setShowChannelinfo),
        iconName: 'info',
        visible: isUserAuthenticated,
      },
      logout: {
        label: 'Logout',
        id: 'logout',
        onClick: handleLogout,
        iconName: 'reply-directly',
        visible: isUserAuthenticated,
      },
    }),
    [
      fullScreen,
      ECOptions?.aiAdapter?.summarize,
      handleCatchUp,
      isAiAvailable,
      isCatchUpProcessing,
      isClosable,
      isUserAuthenticated,
      handleLogout,
      setFullScreen,
      setClosableState,
      setExclusiveState,
      setShowAllThreads,
      setShowMentions,
      setShowStarred,
      setShowPinned,
      setShowMembers,
      setShowAllFiles,
      setShowSearch,
      setShowChannelinfo,
    ]
  );

  const menuOptions = menuItems
    ?.map((item) => {
      if (item in options && options[item].visible) {
        return {
          id: options[item].id,
          action: options[item].onClick,
          label: options[item].label,
          icon: options[item].iconName,
        };
      }
      return null;
    })
    .filter((option) => option !== null);

  const surfaceOptions = surfaceItems
    ?.map((item) => {
      if (item in options && options[item].visible) {
        return {
          id: options[item].id,
          onClick: options[item].onClick,
          label: options[item].label,
          iconName: options[item].iconName,
        };
      }
      return null;
    })
    .filter((option) => option !== null);

  return (
    <Box
      css={styles.chatHeaderParent}
      className={`ec-chat-header ${classNames} ${className}`}
      style={{ ...styleOverrides, ...style }}
    >
      <Box css={styles.chatHeaderChild}>
        <Box css={styles.channelDescription}>
          <Box>
            {isUserAuthenticated ? (
              <>
                <Heading
                  level={3}
                  className="ec-chat-header--channelName"
                  css={styles.clearSpacing}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.2rem',
                  }}
                >
                  <Avatar
                    size="36px"
                    style={{ marginRight: '6px' }}
                    url={getChannelAvatarURL(channelInfo.name || channelName)}
                  />
                  <Box css={styles.channelInfoContainer}>
                    <Box
                      css={styles.channelName}
                      onClick={() => setExclusiveState(setShowChannelinfo)}
                    >
                      {isFederated ? (
                        <GlobeIcon size={fullScreen ? '1.25rem' : '1rem'} />
                      ) : (
                        <Icon
                          name={
                            isRoomTeam
                              ? 'team'
                              : isChannelPrivate
                              ? 'hash_lock'
                              : 'hash'
                          }
                          size={fullScreen ? '1.25rem' : '1rem'}
                        />
                      )}
                      <div
                        css={css`
                          font-size: ${fullScreen ? '1.3rem' : '1.25rem'};
                          overflow: hidden;
                          text-overflow: ellipsis;
                          white-space: nowrap;
                        `}
                      >
                        {channelInfo.name || channelName || 'channelName'}
                      </div>
                    </Box>
                    {fullScreen && (
                      <Box
                        className="ec-chat-header--channelDescription"
                        css={styles.channelTopic}
                      >
                        {channelInfo.topic || ''}
                      </Box>
                    )}
                  </Box>
                </Heading>
              </>
            ) : (
              <Heading
                level={3}
                className="ec-chat-header--channelName"
                css={styles.clearSpacing}
              >
                {channelName || 'Login to chat'}
              </Heading>
            )}
          </Box>
        </Box>
        <Box css={styles.chatHeaderIconRow}>
          {avatarUrl && (
            <img
              width="20px"
              height="20px"
              src={avatarUrl || null}
              alt="avatar"
            />
          )}

          {surfaceOptions.length > 0 && (
            <SurfaceMenu options={surfaceOptions} />
          )}
          {menuOptions.length > 0 && <Menu options={menuOptions} />}
        </Box>
      </Box>

      {isThreadOpen && (
        <DynamicHeader
          title={threadMainMessage}
          handleClose={closeThread}
          iconName="arrow-back"
        />
      )}

      {!isThreadOpen && filtered && (
        <DynamicHeader
          title={headerTitle}
          handleClose={handleGoBack}
          iconName="arrow-back"
          isHeaderIcon
          headerIconName={
            headerTitle && headerTitle.includes('Pin') ? 'pin' : 'star'
          }
        />
      )}
    </Box>
  );
};

export default ChatHeader;

ChatHeader.propTypes = {
  isClosable: PropTypes.bool,
  fullScreen: PropTypes.bool,
  setClosableState: PropTypes.func,
  setFullScreen: PropTypes.func,
  className: PropTypes.string,
  style: PropTypes.object,
};
