import React, { useState, useContext } from 'react';
import { format } from 'date-fns';
import { css } from '@emotion/react';
import PropTypes from 'prop-types';
import { Box, Avatar, useTheme, Icon } from '@embeddedchat/ui-elements';
import { parse } from '@rocket.chat/message-parser';
import AttachmentMetadata from './AttachmentMetadata';
import RCContext from '../../context/RCInstance';
import { Markdown } from '../Markdown';
import AudioAttachment from './AudioAttachment';
import VideoAttachment from './VideoAttachment';
import ImageAttachment from './ImageAttachment';

const resolveAttachmentUrl = (host, rawPath) => {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    return '';
  }

  // Strip ASCII control characters so obfuscated schemes (e.g. java\tscript:) cannot bypass checks
  const trimmedPath = Array.from(rawPath)
    .filter((ch) => {
      const code = ch.charCodeAt(0);
      return code > 31 && code !== 127;
    })
    .join('')
    .trim();
  if (!trimmedPath) {
    return '';
  }

  if (/^(https?:|blob:)/i.test(trimmedPath)) {
    try {
      const parsed = new URL(trimmedPath);
      if (
        parsed.protocol === 'http:' ||
        parsed.protocol === 'https:' ||
        parsed.protocol === 'blob:'
      ) {
        return trimmedPath;
      }
    } catch {
      return '';
    }
    return '';
  }

  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(trimmedPath)) {
    return '';
  }

  if (typeof host !== 'string' || !host.trim()) {
    return trimmedPath.startsWith('/') ? trimmedPath : `/${trimmedPath}`;
  }

  const normalizedHost = host.trim().replace(/\/+$/, '');
  const normalizedPath = trimmedPath.startsWith('/')
    ? trimmedPath
    : `/${trimmedPath}`;

  try {
    const baseUrl = new URL(normalizedHost);
    const basePath = baseUrl.pathname.replace(/\/+$/, '');
    if (
      basePath &&
      basePath !== '/' &&
      (normalizedPath === basePath || normalizedPath.startsWith(`${basePath}/`))
    ) {
      return `${baseUrl.origin}${normalizedPath}`;
    }
    return `${baseUrl.origin}${basePath}${normalizedPath}`;
  } catch {
    if (
      normalizedHost.startsWith('/') &&
      (normalizedPath === normalizedHost ||
        normalizedPath.startsWith(`${normalizedHost}/`))
    ) {
      return normalizedPath;
    }
    return `${normalizedHost}${normalizedPath}`;
  }
};

const FileAttachment = ({
  attachment,
  host,
  type,
  variantStyles = {},
  msg,
}) => {
  const { RCInstance } = useContext(RCContext);
  const { theme, mode } = useTheme();
  const [isExpanded, setIsExpanded] = useState(true);

  const getUserAvatarUrl = (icon) => {
    const instanceHost = RCInstance?.getHost?.() ?? host;
    return resolveAttachmentUrl(instanceHost, icon);
  };

  const resolvedTitleLink = resolveAttachmentUrl(host, attachment?.title_link);

  const toggleExpanded = () => {
    setIsExpanded((prevState) => !prevState);
  };

  const getMessageIdFromAttachment = (quoteAttachment) => {
    const link = quoteAttachment?.title_link || quoteAttachment?.message_link;
    if (!link) return null;

    try {
      const query = link.includes('?') ? link.split('?')[1] : '';
      const params = new URLSearchParams(query);
      return params.get('msg');
    } catch {
      return null;
    }
  };

  const handleQuoteClick = (quoteAttachment) => {
    const msgId = getMessageIdFromAttachment(quoteAttachment);
    if (!msgId) return;

    const element = document.getElementById(`ec-message-body-${msgId}`);
    if (!element) return;

    const container = element.closest('.ec-message');
    if (!container) return;

    container.scrollIntoView({ behavior: 'smooth', block: 'center' });

    const highlightColor =
      mode === 'light' ? theme.colors.warningForeground : theme.colors.warning;

    container.style.transition = 'background-color 1s ease-out';
    container.style.backgroundColor = highlightColor;

    setTimeout(() => {
      container.style.backgroundColor = '';
    }, 2000);
  };

  const getTimeString = (ts) => {
    if (!ts) return null;
    if (typeof ts === 'object' && ts.$date) {
      ts = ts.$date;
    }
    const date = new Date(ts);
    return !Number.isNaN(date.getTime()) ? format(date, 'h:mm a') : ts;
  };

  const formatFileSize = (bytes) => {
    if (!bytes || bytes === 0) return '0 B';

    const units = ['B', 'KB', 'MB', 'GB'];
    const k = 1024;

    const i = Math.floor(Math.log(bytes) / Math.log(k));

    const unitIndex = Math.min(i, units.length - 1);

    const size = bytes / k ** unitIndex;
    const decimals = unitIndex === 0 ? 0 : unitIndex === 1 ? 1 : 2;

    return `${size.toFixed(decimals)} ${units[unitIndex]}`;
  };

  const getFileSizeWithFormat = (size, fileFormat) => {
    const formattedSize = formatFileSize(size);
    return fileFormat ? `${formattedSize} - ${fileFormat}` : formattedSize;
  };

  return (
    <Box css={variantStyles.fileAttachmentContainer}>
      <Box
        css={[
          css`
            border-radius: 4px;
            line-height: 0;
            padding: 0.5rem;
            background: ${theme.colors.background};
          `,
          (type ? variantStyles.pinnedContainer : '') ||
            css`
              ${type === 'file'
                ? `border: 2px solid ${theme.colors.border};`
                : ''}
            `,
        ]}
      >
        {attachment?.author_name && (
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
              url={getUserAvatarUrl(attachment?.author_icon)}
              alt="avatar"
              size="1.2em"
            />
            <Box>@{attachment?.author_name}</Box>
            {getTimeString(attachment?.ts) && (
              <Box
                onClick={() => handleQuoteClick(attachment)}
                css={css`
                  font-size: 0.75rem;
                  color: ${theme.colors.mutedForeground};
                  cursor: pointer;
                  &:hover {
                    text-decoration: underline;
                  }
                `}
              >
                {getTimeString(attachment.ts)}
              </Box>
            )}
          </Box>
        )}

        {!attachment?.text && !attachment?.attachments && (
          <AttachmentMetadata
            attachment={attachment}
            url={resolvedTitleLink}
            variantStyles={variantStyles}
            msg={msg}
            onExpandCollapseClick={toggleExpanded}
            isExpanded={isExpanded}
          />
        )}
        {isExpanded && (attachment?.title_link || attachment?.text) && (
          <Box
            css={css`
              margin-top: 0.5rem;
              white-space: pre-line;
              background: ${theme.colors.background};
              padding: 8px 12px;
              border-radius: 4px;
              border: 1px solid ${theme.colors.border};
              line-height: normal;
            `}
          >
            {attachment?.text ? (
              attachment.text[0] === '[' ? (
                attachment.text.match(/\n(.*)/)?.[1] || ''
              ) : (
                <Markdown
                  body={attachment.text}
                  md={parse(attachment?.text)}
                  isReaction={false}
                />
              )
            ) : !attachment.attachments ? (
              <Box
                css={css`
                  display: flex;
                  align-items: center;
                  margin-top: 0.5rem;
                  background: ${theme.colors.background};
                  padding: 8px 12px;
                  border-radius: 4px;
                  gap: 8px;
                  border: 1px solid ${theme.colors.border};
                `}
              >
                <Icon name="file" size="40px" />
                <Box
                  css={css`
                    display: flex;
                    flex-direction: column;
                    gap: 2px;
                    line-height: normal;
                  `}
                >
                  <a
                    href={resolvedTitleLink || undefined}
                    download={
                      resolvedTitleLink
                        ? attachment.title_link_download
                        : undefined
                    }
                    css={css`
                      text-decoration: none;
                      font-size: 0.875rem;
                      &:hover {
                        text-decoration: underline;
                      }
                    `}
                  >
                    {attachment.title}
                  </a>
                  <Box
                    css={css`
                      font-size: 0.75rem;
                    `}
                  >
                    {getFileSizeWithFormat(attachment.size, attachment.format)}
                  </Box>
                </Box>
              </Box>
            ) : (
              ''
            )}
          </Box>
        )}
        {attachment?.attachments &&
          Array.isArray(attachment.attachments) &&
          attachment.attachments.map((nestedAttachment, index) => {
            if (nestedAttachment?.audio_url) {
              return (
                <AudioAttachment
                  attachment={nestedAttachment}
                  host={host}
                  author={{
                    authorIcon: nestedAttachment?.author_icon,
                    authorName: nestedAttachment?.author_name,
                  }}
                  variantStyles={variantStyles}
                  msg={msg}
                  key={index}
                />
              );
            }
            if (nestedAttachment?.video_url) {
              return (
                <VideoAttachment
                  attachment={nestedAttachment}
                  host={host}
                  author={{
                    authorIcon: nestedAttachment?.author_icon,
                    authorName: nestedAttachment?.author_name,
                  }}
                  variantStyles={variantStyles}
                  msg={msg}
                  key={index}
                />
              );
            }
            if (nestedAttachment?.image_url) {
              return (
                <ImageAttachment
                  attachment={nestedAttachment}
                  host={host}
                  author={{
                    authorIcon: nestedAttachment?.author_icon,
                    authorName: nestedAttachment?.author_name,
                  }}
                  variantStyles={variantStyles}
                  msg={msg}
                  key={index}
                />
              );
            }
            // Check for wrapped attachments (mirroring Attachment.js logic)
            if (nestedAttachment?.attachments?.[0]?.audio_url) {
              return (
                <AudioAttachment
                  attachment={nestedAttachment.attachments[0]}
                  host={host}
                  author={{
                    authorIcon: nestedAttachment.attachments[0]?.author_icon,
                    authorName: nestedAttachment.attachments[0]?.author_name,
                  }}
                  variantStyles={variantStyles}
                  msg={msg}
                  key={index}
                />
              );
            }
            if (nestedAttachment?.attachments?.[0]?.video_url) {
              return (
                <VideoAttachment
                  attachment={nestedAttachment.attachments[0]}
                  host={host}
                  author={{
                    authorIcon: nestedAttachment.attachments[0]?.author_icon,
                    authorName: nestedAttachment.attachments[0]?.author_name,
                  }}
                  variantStyles={variantStyles}
                  msg={msg}
                  key={index}
                />
              );
            }
            if (nestedAttachment?.attachments?.[0]?.image_url) {
              return (
                <ImageAttachment
                  attachment={nestedAttachment.attachments[0]}
                  host={host}
                  author={{
                    authorIcon: nestedAttachment.attachments[0]?.author_icon,
                    authorName: nestedAttachment.attachments[0]?.author_name,
                  }}
                  variantStyles={variantStyles}
                  msg={msg}
                  key={index}
                />
              );
            }

            return (
              <Box
                css={[
                  css`
                    display: flex;
                    flex-direction: column;
                    letter-spacing: 0rem;
                    font-size: 0.875rem;
                    font-weight: 400;
                    word-break: break-word;
                    border-inline-start: 3px solid ${theme.colors.border};
                    margin-top: 0.75rem;
                    padding: 0.5rem;
                  `,
                  (nestedAttachment?.type
                    ? variantStyles.pinnedContainer
                    : '') ||
                    css`
                      ${!attachment?.type
                        ? `border: 2px solid ${theme.colors.border};`
                        : ''}
                    `,
                  css`
                    ${variantStyles.name !== undefined &&
                    variantStyles.name.includes('bubble')
                      ? `border-bottom-left-radius: 0.75rem; border-bottom-right-radius: 0.75rem`
                      : ''}
                  `,
                ]}
                key={index}
              >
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
                  {nestedAttachment?.author_name && (
                    <>
                      <Avatar
                        url={getUserAvatarUrl(nestedAttachment?.author_icon)}
                        alt="avatar"
                        size="1.2em"
                      />
                      <Box>@{nestedAttachment?.author_name}</Box>
                      {getTimeString(nestedAttachment?.ts) && (
                        <Box
                          onClick={() => handleQuoteClick(nestedAttachment)}
                          css={css`
                            font-size: 0.75rem;
                            color: ${theme.colors.mutedForeground};
                            cursor: pointer;
                            &:hover {
                              text-decoration: underline;
                            }
                          `}
                        >
                          {getTimeString(nestedAttachment.ts)}
                        </Box>
                      )}
                    </>
                  )}
                </Box>

                {!nestedAttachment?.text && !nestedAttachment?.attachments && (
                  <AttachmentMetadata
                    attachment={nestedAttachment}
                    url={resolveAttachmentUrl(
                      host,
                      nestedAttachment?.title_link
                    )}
                    variantStyles={variantStyles}
                    onExpandCollapseClick={toggleExpanded}
                    isExpanded={isExpanded}
                  />
                )}

                {isExpanded && (
                  <Box
                    css={css`
                      margin-top: 0.5rem;
                      white-space: pre-line;
                    `}
                  >
                    {nestedAttachment?.text ? (
                      nestedAttachment.text[0] === '[' ? (
                        nestedAttachment.text.match(/\n(.*)/)?.[1] || ''
                      ) : (
                        <Markdown
                          body={nestedAttachment.text}
                          md={nestedAttachment.md}
                          isReaction={false}
                        />
                      )
                    ) : (
                      <Box
                        css={css`
                          display: flex;
                          align-items: center;
                          margin-top: 0.5rem;
                          background: ${theme.colors.background};
                          padding: 8px 12px;
                          border-radius: 4px;
                          gap: 8px;
                          border: 1px solid ${theme.colors.border};
                        `}
                      >
                        <Icon name="file" size="40px" />
                        <Box
                          css={css`
                            display: flex;
                            flex-direction: column;
                            gap: 2px;
                            line-height: normal;
                          `}
                        >
                          {(() => {
                            const nestedHref = resolveAttachmentUrl(
                              host,
                              nestedAttachment?.title_link
                            );
                            return (
                              <a
                                href={nestedHref || undefined}
                                download={
                                  nestedHref
                                    ? nestedAttachment?.title_link_download
                                    : undefined
                                }
                                css={css`
                                  text-decoration: none;
                                  font-size: 0.875rem;
                                  &:hover {
                                    text-decoration: underline;
                                  }
                                `}
                              >
                                {nestedAttachment?.title}
                              </a>
                            );
                          })()}
                          <Box
                            css={css`
                              font-size: 0.75rem;
                            `}
                          >
                            {getFileSizeWithFormat(
                              nestedAttachment?.size,
                              nestedAttachment?.format
                            )}
                          </Box>
                        </Box>
                      </Box>
                    )}
                  </Box>
                )}
              </Box>
            );
          })}
      </Box>
    </Box>
  );
};

export default FileAttachment;

FileAttachment.propTypes = {
  attachment: PropTypes.object,
  host: PropTypes.string,
  type: PropTypes.string,
  variantStyles: PropTypes.object,
  msg: PropTypes.object,
};
