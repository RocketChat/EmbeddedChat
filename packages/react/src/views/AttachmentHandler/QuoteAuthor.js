import React from 'react';
import { css } from '@emotion/react';
import PropTypes from 'prop-types';
import { Avatar, Box } from '@embeddedchat/ui-elements';
import useSetExclusiveState from '../../hooks/useSetExclusiveState';
import { useMemberStore, useUserStore } from '../../store';

const authorButtonStyle = css`
  display: inline-flex;
  align-items: center;
  background: transparent;
  border: 0;
  padding: 0;
  margin: 0;
  color: inherit;
  font: inherit;
  line-height: normal;
  cursor: pointer;
`;

const normalizeUsername = (value) =>
  typeof value === 'string' ? value.replace(/^@/, '').trim() : '';

const QuoteAuthor = ({
  avatarUrl = '',
  avatarSize = '1.2em',
  gap = '0.3rem',
  username = '',
  user = null,
  label = undefined,
}) => {
  const setExclusiveState = useSetExclusiveState();
  const { setShowCurrentUserInfo, setCurrentUser } = useUserStore((state) => ({
    setShowCurrentUserInfo: state.setShowCurrentUserInfo,
    setCurrentUser: state.setCurrentUser,
  }));

  const targetUsername = normalizeUsername(user?.username || username);
  const fallbackLabel = targetUsername ? `@${targetUsername}` : '';
  const displayLabel = label !== undefined ? label : fallbackLabel;

  const handleClick = (event) => {
    if (event && typeof event.stopPropagation === 'function') {
      event.stopPropagation();
    }
    if (!targetUsername) {
      return;
    }

    const members =
      typeof useMemberStore.getState === 'function'
        ? useMemberStore.getState().members || []
        : [];
    const matchedMember = members.find(
      (member) => member?.username === targetUsername
    );
    const fallbackUser = user
      ? { ...user, username: targetUsername }
      : { username: targetUsername };

    setExclusiveState(setShowCurrentUserInfo);
    setCurrentUser(matchedMember || fallbackUser);
  };

  return (
    <Box
      is="button"
      type="button"
      css={[
        authorButtonStyle,
        css`
          gap: ${gap};
        `,
      ]}
      aria-label={
        targetUsername
          ? `View profile for ${targetUsername}`
          : 'View user profile'
      }
      onClick={handleClick}
    >
      <Avatar url={avatarUrl} alt="avatar" size={avatarSize} />
      <Box is="span">{displayLabel}</Box>
    </Box>
  );
};

export default QuoteAuthor;

QuoteAuthor.propTypes = {
  avatarUrl: PropTypes.string,
  avatarSize: PropTypes.string,
  gap: PropTypes.string,
  username: PropTypes.string,
  user: PropTypes.object,
  label: PropTypes.string,
};
