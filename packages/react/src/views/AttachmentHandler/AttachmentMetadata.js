import React, { useContext, useState } from 'react';
import { css } from '@emotion/react';
import PropTypes from 'prop-types';
import {
  ActionButton,
  Box,
  Tooltip,
  useToastBarDispatch,
} from '@embeddedchat/ui-elements';
import { Markdown } from '../Markdown';
import RCContext from '../../context/RCInstance';
import {
  fetchProtectedMediaResult,
  isProtectedFileUpload,
  resolveMediaUrl,
} from '../../hooks/useAuthenticatedMediaUrl';

const triggerBlobDownload = (blob, filename) => {
  const downloadUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = downloadUrl;
  anchor.download = filename || 'download';

  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(downloadUrl);
};

const triggerExternalDownload = (url, filename) => {
  const parsed = new URL(url);
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  const anchor = document.createElement('a');
  anchor.href = parsed.toString();
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.download = filename || 'download';

  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  return true;
};

const AttachmentMetadata = ({
  attachment,
  url,
  variantStyles = {},
  msg,
  onExpandCollapseClick,
  isExpanded,
}) => {
  const { RCInstance } = useContext(RCContext);
  const dispatchToastMessage = useToastBarDispatch();
  const [isDownloading, setIsDownloading] = useState(false);

  const handleDownload = async () => {
    const sourceUrl =
      attachment?.title_link ||
      attachment?.image_url ||
      attachment?.audio_url ||
      attachment?.video_url ||
      url;

    if (!sourceUrl || isDownloading) {
      return;
    }

    setIsDownloading(true);
    try {
      const host = RCInstance?.getHost?.() || '';
      const resolvedUrl = resolveMediaUrl(sourceUrl, host);
      const isProtected = isProtectedFileUpload(sourceUrl, host);
      const token =
        RCInstance?.auth?.currentUser?.authToken ||
        RCInstance?.auth?.currentUser?.data?.authToken ||
        RCInstance?.token ||
        null;
      const userId =
        RCInstance?.auth?.currentUser?.userId ||
        RCInstance?.auth?.currentUser?.data?.userId ||
        RCInstance?.auth?.currentUser?._id ||
        RCInstance?.userId ||
        null;

      const filename = attachment?.title || 'download';

      const fetchExternalOrFallback = async (externalUrl) => {
        try {
          const response = await fetch(externalUrl, { redirect: 'error' });
          if (!response.ok) {
            if (response.status === 401 || response.status === 403) {
              dispatchToastMessage({
                type: 'error',
                message:
                  'Access denied. You do not have permission to download this file.',
              });
            } else {
              dispatchToastMessage({
                type: 'error',
                message: `Download failed with status ${response.status}`,
              });
            }
            return;
          }
          const blob = await response.blob();
          triggerBlobDownload(blob, filename);
        } catch (fetchErr) {
          // If cross-origin storage (e.g. S3/GCS) omits CORS headers, fetch throws
          // TypeError; fall back to opening the validated external URL directly.
          // Never fall back for unauthenticated Rocket.Chat /file-upload/ URLs.
          if (
            fetchErr?.name === 'TypeError' &&
            !isProtectedFileUpload(externalUrl, host)
          ) {
            const opened = triggerExternalDownload(externalUrl, filename);
            if (opened) {
              return;
            }
          }
          throw fetchErr;
        }
      };

      if (isProtected && token && userId) {
        const result = await fetchProtectedMediaResult({
          url: resolvedUrl,
          token,
          userId,
        });
        if (result.kind === 'blob') {
          triggerBlobDownload(result.blob, filename);
        } else {
          await fetchExternalOrFallback(result.url);
        }
      } else if (/^https?:\/\//i.test(sourceUrl)) {
        await fetchExternalOrFallback(sourceUrl);
      } else {
        const response = await fetch(sourceUrl);
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            dispatchToastMessage({
              type: 'error',
              message:
                'Access denied. You do not have permission to download this file.',
            });
          } else {
            dispatchToastMessage({
              type: 'error',
              message: `Download failed with status ${response.status}`,
            });
          }
          return;
        }
        const blob = await response.blob();
        triggerBlobDownload(blob, filename);
      }
    } catch (error) {
      console.error('Error downloading the file:', error);
      if (error?.status === 401 || error?.status === 403) {
        dispatchToastMessage({
          type: 'error',
          message:
            'Access denied. You do not have permission to download this file.',
        });
      } else if (error?.status) {
        dispatchToastMessage({
          type: 'error',
          message: `Download failed with status ${error.status}`,
        });
      } else {
        dispatchToastMessage({
          type: 'error',
          message: 'Error downloading the file. Please try again.',
        });
      }
    } finally {
      setIsDownloading(false);
    }
  };

  const getFormattedFileSize = () => {
    let sizeInBytes;

    if (attachment?.image_type && attachment?.image_size) {
      sizeInBytes = attachment.image_size;
    } else if (attachment?.video_type && attachment?.video_size) {
      sizeInBytes = attachment.video_size;
    } else if (attachment?.audio_type && attachment?.audio_size) {
      sizeInBytes = attachment.audio_size;
    } else if (attachment?.size) {
      sizeInBytes = attachment.size;
    } else {
      return null;
    }

    const sizeInKB = (sizeInBytes / 1024).toFixed(2);
    return `${sizeInKB} kB`;
  };

  const fileSize = getFormattedFileSize();

  return (
    <Box
      css={[
        css`
          display: flex;
          flex-direction: column;
          @media (max-width: 420px) {
            flex-direction: column;
            align-items: flex-start;
          }
        `,
        variantStyles.attachmentMetaContainer,
      ]}
    >
      {attachment?.description && (
        <div
          css={css`
            margin: 10px 0px;
            @media (max-width: 420px) {
              margin: 5px 0px;
            }
          `}
        >
          {msg ? (
            <Markdown body={msg} md={attachment?.descriptionMd} />
          ) : (
            attachment?.description
          )}
        </div>
      )}

      <Box
        css={css`
          display: flex;
          flex-direction: row;
          align-items: center;
          gap: 8px;
          @media (max-width: 420px) {
            flex-direction: column;
            align-items: flex-start;
          }
        `}
      >
        <Box
          css={css`
            display: flex;
            flex-direction: row;
            align-items: center;
            gap: 4px;
            @media (max-width: 420px) {
              flex-direction: column;
              align-items: flex-start;
            }
          `}
        >
          <Tooltip text={attachment?.title} position="down">
            <p
              css={css`
                margin: 0;
                font-size: 12px;
                opacity: 0.7;
              `}
            >
              {attachment?.title?.length > 22
                ? `${attachment.title.substring(0, 22)}...`
                : attachment?.title}
            </p>
          </Tooltip>
          {fileSize && (
            <Box
              css={css`
                font-size: 12px;
                opacity: 0.7;
                @media (max-width: 420px) {
                  margin-left: 0;
                }
              `}
            >
              ({fileSize})
            </Box>
          )}
        </Box>

        <Box
          css={css`
            display: flex;
            flex-direction: row;
            align-items: center;
            gap: 8px;
            @media (max-width: 420px) {
              margin-top: 5px;
            }
          `}
        >
          <Tooltip text={isExpanded ? 'Collapse' : 'Expand'} position="top">
            <ActionButton
              ghost
              icon={isExpanded ? 'chevron-down' : 'chevron-left'}
              size="small"
              onClick={onExpandCollapseClick}
            />
          </Tooltip>
          <Tooltip text="Download" position="top">
            <ActionButton
              ghost
              icon="download"
              size="small"
              onClick={handleDownload}
              disabled={isDownloading}
            />
          </Tooltip>
        </Box>
      </Box>
    </Box>
  );
};

AttachmentMetadata.propTypes = {
  attachment: PropTypes.object,
  url: PropTypes.string,
  variantStyles: PropTypes.object,
  msg: PropTypes.any,
  onExpandCollapseClick: PropTypes.func,
  isExpanded: PropTypes.bool,
};

export default AttachmentMetadata;
