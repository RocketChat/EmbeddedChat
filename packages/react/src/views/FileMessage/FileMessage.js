import React, { useState, useCallback, memo } from 'react';
import PropTypes from 'prop-types';
import {
  Box,
  Menu,
  Modal,
  Button,
  Icon,
  useToastBarDispatch,
  useComponentOverrides,
  appendClassNames,
  useTheme,
  lighten,
  darken,
} from '@embeddedchat/ui-elements';
import FilePreviewContainer from './FilePreviewContainer';
import FileBodyContainer from '../Message/MessageBodyContainer';

import FilePreviewHeader from './FilePreviewHeader';
import { MessageBody as FileBody } from '../Message/MessageBody';
import { FileMetrics } from './FileMetrics';
import { useRCContext } from '../../context/RCInstance';
import { useMessageStore } from '../../store';
import { fileDisplayStyles as styles } from './Files.styles';

const matchesFile = (message, fileId) =>
  message?.file?._id === fileId ||
  message?.files?.some((item) => item?._id === fileId);

const FileMessage = ({ fileMessage, onDeleteFile }) => {
  const { classNames, styleOverrides } = useComponentOverrides('FileMessage');
  const dispatchToastMessage = useToastBarDispatch();
  const { RCInstance } = useRCContext();
  const messages = useMessageStore((state) => state.messages);
  const threadMessages = useMessageStore((state) => state.threadMessages);
  const removeMessage = useMessageStore((state) => state.removeMessage);
  const theme = useTheme();
  const { mode } = theme;
  const messageStyles = styles.message;

  const hoverStyle = {
    '&:hover': {
      backgroundColor:
        mode === 'light'
          ? darken(theme.theme.colors.background, 0.03)
          : lighten(theme.theme.colors.background, 1),
    },
  };

  const [fileToDelete, setFileToDelete] = useState({});
  const [isDeleting, setIsDeleting] = useState(false);

  const downloadFile = useCallback((url, title) => {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = title;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
  }, []);

  const deleteFile = useCallback(
    async (file) => {
      if (!file?._id || isDeleting) {
        return;
      }

      const candidateMessages = [
        ...(messages || []),
        ...(threadMessages || []),
      ];
      const matchingMessage = candidateMessages.find((message) =>
        matchesFile(message, file._id)
      );
      const targetMsgId = matchingMessage?._id || file.message_id;

      setIsDeleting(true);
      try {
        let res;
        if (targetMsgId && typeof RCInstance?.deleteMessage === 'function') {
          res = await RCInstance.deleteMessage(targetMsgId);
        } else if (typeof RCInstance?.deleteFile === 'function') {
          res = await RCInstance.deleteFile(file._id);
        }

        if (res?.success) {
          const deletedMessageId = targetMsgId || res?.message?._id || res?._id;
          if (deletedMessageId && typeof removeMessage === 'function') {
            removeMessage(deletedMessageId);
          }
          onDeleteFile?.(file);
          dispatchToastMessage({
            type: 'success',
            message: 'File deleted',
          });
        } else {
          dispatchToastMessage({
            type: 'error',
            message: 'Error in deleting file',
          });
        }
      } catch (error) {
        console.error('Error deleting file:', error);
        dispatchToastMessage({
          type: 'error',
          message: 'Error in deleting file',
        });
      } finally {
        setIsDeleting(false);
        setFileToDelete({});
      }
    },
    [
      isDeleting,
      messages,
      threadMessages,
      RCInstance,
      removeMessage,
      onDeleteFile,
      dispatchToastMessage,
    ]
  );

  const handleOnClose = () => {
    if (!isDeleting) {
      setFileToDelete({});
    }
  };

  return (
    <>
      <Box
        className={appendClassNames('ec-file', classNames)}
        style={styleOverrides}
        css={[messageStyles, hoverStyle]}
      >
        <FilePreviewContainer file={fileMessage} />
        <FileBodyContainer style={{ width: '75%' }}>
          <FilePreviewHeader file={fileMessage} isTimeStamped={false} />
          <FileBody>
            <Box css={styles.previewUsername}>
              @{fileMessage.user?.username}
            </Box>
          </FileBody>
          <FileMetrics file={fileMessage} />
        </FileBodyContainer>
        <Menu
          isToolTip={false}
          options={[
            {
              id: 'download',
              action: () => downloadFile(fileMessage?.url, fileMessage?.title),
              label: 'Download',
              icon: 'circle-arrow-down',
            },
            {
              id: 'delete',
              action: () => setFileToDelete(fileMessage),
              label: 'Delete',
              icon: 'trash',
            },
          ]}
        />
      </Box>

      {fileToDelete && Object.keys(fileToDelete).length > 0 && (
        <Modal onClose={handleOnClose}>
          <Modal.Header>
            <Modal.Title>
              <Icon
                name="trash"
                size="1.25rem"
                style={{ marginRight: '0.5rem' }}
              />
              Are you sure?
            </Modal.Title>
            <Modal.Close onClick={handleOnClose} />
          </Modal.Header>
          <Modal.Content css={styles.modalContent}>
            Deleting a file will delete it forever. This cannot be undone.
          </Modal.Content>
          <Modal.Footer>
            <Button
              type="secondary"
              disabled={isDeleting}
              onClick={handleOnClose}
            >
              Cancel
            </Button>
            <Button
              type="destructive"
              disabled={isDeleting}
              onClick={() => deleteFile(fileToDelete)}
            >
              Delete
            </Button>
          </Modal.Footer>
        </Modal>
      )}
    </>
  );
};

FileMessage.propTypes = {
  fileMessage: PropTypes.any.isRequired,
  onDeleteFile: PropTypes.func,
};

export default memo(FileMessage);
