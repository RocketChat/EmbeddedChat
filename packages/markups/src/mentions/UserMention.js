import React, { useContext } from 'react';
import PropTypes from 'prop-types';
import { Box, Tooltip } from '@embeddedchat/ui-elements';
import { useUserStore } from '@embeddedchat/react/src/store';
import useSetExclusiveState from '@embeddedchat/react/src/hooks/useSetExclusiveState';
import RCContext from '@embeddedchat/react/src/context/RCInstance';
import { MarkupInteractionContext } from '../MarkupInteractionContext';
import useMentionStyles from '../elements/elements.styles';

const UserMention = ({ contents }) => {
  const { members = [], username = '' } =
    useContext(MarkupInteractionContext) || {};
  const { RCInstance } = useContext(RCContext) || {};
  const setExclusiveState = useSetExclusiveState();
  const { setShowCurrentUserInfo, setCurrentUser } = useUserStore((state) => ({
    setShowCurrentUserInfo: state.setShowCurrentUserInfo,
    setCurrentUser: state.setCurrentUser,
  }));

  const handleUserInfo = async (uname) => {
    try {
      const data = await RCInstance?.userData(uname);
      if (!data?.user) {
        return;
      }
      setCurrentUser({
        _id: data.user._id,
        username: data.user.username,
        name: data.user.name,
      });
      setExclusiveState(setShowCurrentUserInfo);
    } catch (error) {
      console.error('Failed to fetch user info:', error);
    }
  };

  const hasMember = (user) => {
    if (user === 'all' || user === 'here') {
      return true;
    }
    if (!members || typeof members !== 'object') {
      return false;
    }
    return Object.values(members).some((member) => member?.username === user);
  };

  const styles = useMentionStyles(contents, username);

  const handleClick = () => {
    if (!['here', 'all'].includes(contents?.value)) {
      handleUserInfo(contents?.value);
    }
  };

  const tooltipMap = {
    all: 'Mentions all the room members',
    here: 'Mentions online room members',
    ...(username ? { [username]: 'Mentions you' } : {}),
  };
  const tooltipText = tooltipMap[contents?.value] || 'Mentions user';

  return (
    <>
      {hasMember(contents?.value) ? (
        <Tooltip
          text={tooltipText}
          position="top"
          key={username || contents?.value}
        >
          <Box is="span" css={styles.mention} onClick={handleClick}>
            {contents?.value}
          </Box>
        </Tooltip>
      ) : (
        `@${contents?.value}`
      )}
    </>
  );
};

UserMention.propTypes = {
  contents: PropTypes.any.isRequired,
};

export default UserMention;
