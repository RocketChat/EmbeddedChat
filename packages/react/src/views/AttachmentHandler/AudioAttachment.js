import React, { useState, useContext } from 'react';
import PropTypes from 'prop-types';
import { css } from '@emotion/react';
import { Box, Avatar, useTheme } from '@embeddedchat/ui-elements';
import AttachmentMetadata from './AttachmentMetadata';
import RCContext from '../../context/RCInstance';

const ABSOLUTE_URL_PATTERN = /^(?:[a-z][a-z\d+.-]*:|\/\/)/i;

const getHostSubpath = (host) => {
  try {
    return new URL(host).pathname.replace(/^\/+|\/+$/g, '');
  } catch {
    return host
      .replace(/^[a-z][a-z\d+.-]*:\/\/[^/]+/i, '')
      .replace(/^\/+|\/+$/g, '');
  }
};

const resolveAttachmentUrl = (host, path) => {
  if (!path) return path;
  if (ABSOLUTE_URL_PATTERN.test(path)) return path;

  const normalizedHost = (host || '').replace(/\/+$/, '');
  const normalizedPath = path.replace(/^\/+/, '');
  if (!normalizedHost) return normalizedPath;

  const hostSubpath = getHostSubpath(normalizedHost);
  if (
    hostSubpath &&
    (normalizedPath === hostSubpath ||
      normalizedPath.startsWith(`${hostSubpath}/`))
  ) {
    const remainingPath = normalizedPath
      .slice(hostSubpath.length)
      .replace(/^\/+/, '');
    return remainingPath
      ? `${normalizedHost}/${remainingPath}`
      : normalizedHost;
  }

  return `${normalizedHost}/${normalizedPath}`;
};

const AudioAttachment = ({
  attachment,
  host,
  type,
  author,
  variantStyles,
  msg,
}) => {
  const { RCInstance } = useContext(RCContext);
  const { theme } = useTheme();
  const getUserAvatarUrl = (icon) => {
    const instanceHost = RCInstance.getHost();
    const URL = `${instanceHost}${icon}`;
    return URL;
  };
  const { authorIcon, authorName } = author;

  const [isExpanded, setIsExpanded] = useState(true);
  const toggleExpanded = () => {
    setIsExpanded((prevState) => !prevState);
  };

  return (
    <Box>
      <Box
        css={[
          css`
            line-height: 0;
            border-radius: inherit;
            padding: 0.5rem;
          `,
          (type ? variantStyles.pinnedContainer : '') ||
            css`
              ${type === 'file'
                ? `border: 3px solid ${theme.colors.border};`
                : ''}
            `,
        ]}
      >
        {type === 'file' ? (
          <>
            <Box
              css={[
                css`
                  display: flex;
                  gap: 0.3rem;
                  align-items: center;
                `,
                variantStyles.textUserInfo,
              ]}
            >
              <Avatar
                url={getUserAvatarUrl(authorIcon)}
                alt="avatar"
                size="1.2em"
              />
              <Box>@{authorName}</Box>
            </Box>
          </>
        ) : (
          ''
        )}
        <Box
          css={css`
            @media (max-width: 450px) {
              margin-top: 0.4rem;
            }
          `}
        >
          <AttachmentMetadata
            attachment={attachment}
            url={resolveAttachmentUrl(
              host,
              attachment.title_link ||
                attachment.title_url ||
                attachment.audio_url
            )}
            variantStyles={variantStyles}
            msg={msg}
            onExpandCollapseClick={toggleExpanded}
            isExpanded={isExpanded}
          />
        </Box>
        {isExpanded && (
          <audio
            src={resolveAttachmentUrl(host, attachment.audio_url)}
            style={{ maxHeight: '100%', maxWidth: '100%' }}
            controls
          />
        )}

        {attachment.attachments &&
          attachment.attachments.map((nestedAttachment, index) => (
            <Box key={index}>
              <Box
                css={[
                  css`
                    line-height: 0;
                    border-radius: inherit;
                    padding: 0.5rem;
                  `,
                  (nestedAttachment.type
                    ? variantStyles.pinnedContainer
                    : variantStyles.quoteContainer) ||
                    css`
                      ${nestedAttachment.type === 'file'
                        ? `border: 3px solid ${theme.colors.border};`
                        : ''}
                    `,
                ]}
              >
                {nestedAttachment.type === 'file' ? (
                  <>
                    <Box
                      css={[
                        css`
                          display: flex;
                          gap: 0.3rem;
                          align-items: center;
                        `,
                        variantStyles.textUserInfo,
                      ]}
                    >
                      <Avatar
                        url={getUserAvatarUrl(nestedAttachment.author_icon)}
                        alt="avatar"
                        size="1.2em"
                      />
                      <Box>@{nestedAttachment.author_name}</Box>
                    </Box>
                  </>
                ) : (
                  ''
                )}
                <AttachmentMetadata
                  attachment={nestedAttachment}
                  url={resolveAttachmentUrl(
                    host,
                    nestedAttachment.title_link ||
                      nestedAttachment.title_url ||
                      nestedAttachment.audio_url
                  )}
                  variantStyles={variantStyles}
                />
                <audio
                  src={resolveAttachmentUrl(host, nestedAttachment.audio_url)}
                  style={{ maxHeight: '100%', maxWidth: '100%' }}
                  controls
                />
              </Box>
            </Box>
          ))}
      </Box>
    </Box>
  );
};

export default AudioAttachment;

AudioAttachment.propTypes = {
  attachment: PropTypes.object,
  host: PropTypes.string,
};
