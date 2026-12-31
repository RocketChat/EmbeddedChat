import { useCallback, useContext, useEffect, useRef, useMemo } from 'react';
import RCContext from '../context/RCInstance';
import {
  useUserStore,
  useChannelStore,
  useMemberStore,
  useMessageStore,
  useStarredMessageStore,
  usePinnedMessageStore,
} from '../store';

const useFetchChatData = (showRoles) => {
  const { RCInstance } = useContext(RCContext);
  const setMessages = useMessageStore((state) => state.setMessages);
  const setMessagesOffset = useMessageStore((state) => state.setMessagesOffset);
  const setAdmins = useMemberStore((state) => state.setAdmins);
  const setMemberRoles = useMemberStore((state) => state.setMemberRoles);
  const permissionsRef = useRef(null);
  const requestGenerationRef = useRef(0);
  const instanceRef = useRef(RCInstance);
  instanceRef.current = RCInstance;
  const setStarredMessages = useStarredMessageStore(
    (state) => state.setStarredMessages
  );
  const setPinnedMessages = usePinnedMessageStore(
    (state) => state.setPinnedMessages
  );
  const isUserAuthenticated = useUserStore(
    (state) => state.isUserAuthenticated
  );

  useEffect(() => {
    requestGenerationRef.current += 1;
    return () => {
      requestGenerationRef.current += 1;
    };
  }, [RCInstance, isUserAuthenticated]);
  const setViewUserInfoPermissions = useUserStore(
    (state) => state.setViewUserInfoPermissions
  );
  const setDeleteMessageRoles = useMessageStore(
    (state) => state.setDeleteMessageRoles
  );
  const setDeleteOwnMessageRoles = useMessageStore(
    (state) => state.setDeleteOwnMessageRoles
  );
  const setForceDeleteMessageRoles = useMessageStore(
    (state) => state.setForceDeleteMessageRoles
  );
  const setUserPinPermissions = useUserStore(
    (state) => state.setUserPinPermissions
  );
  const setEditMessagePermissions = useMessageStore(
    (state) => state.setEditMessagePermissions
  );

  const setters = useMemo(
    () =>
      new Map([
        ['viewUserInfo', setViewUserInfoPermissions],
        ['deleteMessage', setDeleteMessageRoles],
        ['deleteOwnMessage', setDeleteOwnMessageRoles],
        ['forceDeleteMessage', setForceDeleteMessageRoles],
        ['userPin', setUserPinPermissions],
        ['editMessage', setEditMessagePermissions],
      ]),
    [
      setViewUserInfoPermissions,
      setDeleteMessageRoles,
      setDeleteOwnMessageRoles,
      setForceDeleteMessageRoles,
      setUserPinPermissions,
      setEditMessagePermissions,
    ]
  );

  const permissionKeys = useMemo(
    () =>
      new Map([
        ['viewUserInfo', 'view-full-other-user-info'],
        ['deleteMessage', 'delete-message'],
        ['deleteOwnMessage', 'delete-own-message'],
        ['forceDeleteMessage', 'force-delete-message'],
        ['userPin', 'pin-message'],
        ['editMessage', 'edit-message'],
      ]),
    []
  );

  const applyPermissions = useCallback(
    (permissionsMap) => {
      Array.from(permissionKeys).forEach(([key, permissionId]) => {
        const setter = setters.get(key);
        if (setter) {
          setter(permissionsMap.get(permissionId));
        }
      });
    },
    [permissionKeys, setters]
  );

  const createPermissionsMap = useCallback(
    (permissions) =>
      new Map(permissions.update.map((item) => [item._id, item])),
    []
  );
  const fetchAndSetPermissions = useCallback(async () => {
    try {
      const permissions = await RCInstance.permissionInfo();

      if (
        !permissionsRef.current ||
        JSON.stringify(permissions) !==
          JSON.stringify(permissionsRef.current.raw)
      ) {
        const permissionsMap = createPermissionsMap(permissions);

        permissionsRef.current = {
          raw: permissions,
          map: permissionsMap,
        };

        applyPermissions(permissionsMap);
      }

      return permissionsRef.current.map;
    } catch (error) {
      console.error('Error fetching permissions:', error);
      return null;
    }
  }, [RCInstance, applyPermissions, createPermissionsMap]);

  const getMessagesAndRoles = useCallback(
    async (anonymousMode) => {
      try {
        if (!isUserAuthenticated && !anonymousMode) {
          return;
        }

        requestGenerationRef.current += 1;
        const requestId = requestGenerationRef.current;
        const isStale = () => requestId !== requestGenerationRef.current;

        const requestRoomId = RCInstance.rid;
        let channelIsPrivate = false;
        if (!anonymousMode) {
          const { channelInfo, setChannelInfo, setIsChannelPrivate } =
            useChannelStore.getState();
          if (channelInfo?._id && channelInfo._id === requestRoomId) {
            channelIsPrivate = channelInfo.t === 'p';
          } else {
            const res = await RCInstance.channelInfo();
            if (isStale()) return;
            if (!res?.success) return;
            setChannelInfo(res.room);
            channelIsPrivate = res.room.t === 'p';
            setIsChannelPrivate(channelIsPrivate);
          }
        }

        const { messages, count } = await RCInstance.getMessages(
          anonymousMode,
          undefined,
          channelIsPrivate
        );
        if (isStale()) return;

        if (messages) {
          setMessages(messages.filter((message) => message._hidden !== true));
          setMessagesOffset(count);
        }

        if (!isUserAuthenticated) {
          return;
        }

        if (showRoles) {
          const { roles } = await RCInstance.getChannelRoles(channelIsPrivate);
          if (isStale()) return;
          const fetchedRoles = await RCInstance.getUserRoles();
          if (isStale()) return;
          const fetchedAdmins = fetchedRoles?.result;

          const adminUsernames = fetchedAdmins?.map((user) => user.username);
          setAdmins(adminUsernames);

          const rolesObj =
            roles?.length > 0
              ? roles.reduce(
                  (obj, item) => ({ ...obj, [item.u.username]: item }),
                  {}
                )
              : {};

          setMemberRoles(rolesObj);
        }
      } catch (e) {
        console.error(e);
      }
    },
    [
      isUserAuthenticated,
      RCInstance,
      showRoles,
      setMessages,
      setAdmins,
      setMemberRoles,
    ]
  );

  const getStarredMessages = useCallback(
    async (anonymousMode) => {
      if (isUserAuthenticated) {
        try {
          if (!isUserAuthenticated && !anonymousMode) {
            return;
          }
          const requestInstance = RCInstance;
          const requestRoomId = requestInstance.rid;
          const { messages } = await requestInstance.getStarredMessages();
          if (
            instanceRef.current !== requestInstance ||
            instanceRef.current.rid !== requestRoomId
          ) {
            return;
          }
          setStarredMessages(messages);
        } catch (e) {
          console.error(e);
        }
      }
    },
    [isUserAuthenticated, RCInstance, setStarredMessages]
  );

  const getPinnedMessages = useCallback(
    async (anonymousMode) => {
      if (isUserAuthenticated) {
        try {
          if (!isUserAuthenticated && !anonymousMode) {
            return;
          }
          const requestInstance = RCInstance;
          const requestRoomId = requestInstance.rid;
          const { messages } = await requestInstance.getPinnedMessages();
          if (
            instanceRef.current !== requestInstance ||
            instanceRef.current.rid !== requestRoomId
          ) {
            return;
          }
          setPinnedMessages(messages);
        } catch (e) {
          console.error(e);
        }
      }
    },
    [isUserAuthenticated, RCInstance, setPinnedMessages]
  );

  return {
    getMessagesAndRoles,
    getStarredMessages,
    getPinnedMessages,
    fetchAndSetPermissions,
    permissionsRef,
  };
};

export default useFetchChatData;
