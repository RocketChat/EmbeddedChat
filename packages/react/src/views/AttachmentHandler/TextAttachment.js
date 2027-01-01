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
import {
  getMessageIdFromLink,
  useJumpToMessage,
} from '../../hooks/useJumpToMessage';

const FileAttachment = ({
  attachment,
  host,
  type,
  variantStyles = {},
  msg,
}) => {
  const { RCInstance } = useContext(RCContext);
  const { theme } = useTheme();
  const [isExpanded, setIsExpanded] = useState(true);
  const { jumpToMessage } = useJumpToMessage();

  const getUserAvatarUrl = (icon) => {
    const instanceHost = RCInstance.getHost();
    return `${instanceHost}${icon}`;
  };

  const toggleExpanded = () => {
    setIsExpanded((prevState) => !prevState);
  };

  const handleQuoteClick = (e, quoteAttachment) => {
    if (e?.target?.closest?.('a, button')) {
      return;
    }
    jumpToMessage(quoteAttachment);
  };

  const handleQuoteKeyDown = (e, quoteAttachment) => {
    if (
      e.target !== e.currentTarget ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      e.shiftKey ||
      e.nativeEvent?.isComposing
    ) {
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      jumpToMessage(quoteAttachment);
    }
  };

  const hasQuoteTarget = Boolean(
    getMessageIdFromLink(attachment?.title_link || attachment?.message_link)
  );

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
                role={hasQuoteTarget ? 'button' : undefined}
                tabIndex={hasQuoteTarget ? 0 : undefined}
                onClick={
                  hasQuoteTarget
                    ? (e) => handleQuoteClick(e, attachment)
                    : undefined
                }
                onKeyDown={
                  hasQuoteTarget
                    ? (e) => handleQuoteKeyDown(e, attachment)
                    : undefined
                }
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
            url={host + attachment.title_link}
            variantStyles={variantStyles}
            msg={msg}
            onExpandCollapseClick={toggleExpanded}
            isExpanded={isExpanded}
          />
        )}
        {isExpanded && (attachment?.title_link || attachment?.text) && (
          <Box
            onClick={
              hasQuoteTarget
                ? (e) => handleQuoteClick(e, attachment)
                : undefined
            }
            css={css`
              margin-top: 0.5rem;
              white-space: pre-line;
              background: ${theme.colors.background};
              padding: 8px 12px;
              border-radius: 4px;
              border: 1px solid ${theme.colors.border};
              line-height: normal;
              ${hasQuoteTarget ? 'cursor: pointer;' : ''}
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
                    href={host + attachment.title_link}
                    download={attachment.title_link_download}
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
                      {getTimeString(nestedAttachment?.ts) &&
                        (() => {
                          const nestedTsHasTarget = Boolean(
                            getMessageIdFromLink(
                              nestedAttachment?.title_link ||
                                nestedAttachment?.message_link
                            )
                          );
                          return (
                            <Box
                              role={nestedTsHasTarget ? 'button' : undefined}
                              tabIndex={nestedTsHasTarget ? 0 : undefined}
                              onClick={
                                nestedTsHasTarget
                                  ? (e) => handleQuoteClick(e, nestedAttachment)
                                  : undefined
                              }
                              onKeyDown={
                                nestedTsHasTarget
                                  ? (e) =>
                                      handleQuoteKeyDown(e, nestedAttachment)
                                  : undefined
                              }
                              css={css`
                                font-size: 0.75rem;
                                color: ${theme.colors.mutedForeground};
                                ${nestedTsHasTarget ? 'cursor: pointer;' : ''}
                                &:hover {
                                  text-decoration: ${nestedTsHasTarget
                                    ? 'underline'
                                    : 'none'};
                                }
                              `}
                            >
                              {getTimeString(nestedAttachment.ts)}
                            </Box>
                          );
                        })()}
                    </>
                  )}
                </Box>

                {!nestedAttachment?.text && !nestedAttachment?.attachments && (
                  <AttachmentMetadata
                    attachment={nestedAttachment}
                    url={host + (nestedAttachment?.title_link || '')}
                    variantStyles={variantStyles}
                    onExpandCollapseClick={toggleExpanded}
                    isExpanded={isExpanded}
                  />
                )}

                {isExpanded &&
                  (() => {
                    const nestedHasQuoteTarget = Boolean(
                      getMessageIdFromLink(
                        nestedAttachment?.title_link ||
                          nestedAttachment?.message_link
                      )
                    );
                    return (
                      <Box
                        onClick={
                          nestedHasQuoteTarget
                            ? (e) => handleQuoteClick(e, nestedAttachment)
                            : undefined
                        }
                        css={css`
                          margin-top: 0.5rem;
                          white-space: pre-line;
                          ${nestedHasQuoteTarget ? 'cursor: pointer;' : ''}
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
                              <a
                                href={
                                  host + (nestedAttachment?.title_link || ' ')
                                }
                                download={nestedAttachment?.title_link_download}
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
                    );
                  })()}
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
