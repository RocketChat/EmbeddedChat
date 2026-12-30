import React, { useEffect, useState } from 'react';
import {
  Box,
  ActionButton,
  Icon,
  Button,
  Throbber,
  useTheme,
  ReactPortal,
} from '@embeddedchat/ui-elements';
import { useRCContext } from '../../context/RCInstance';
import { Swiper, SwiperSlide } from './Swiper';
import getImageGalleryStyles from './ImageGallery.styles';

export const sortFilesChronologically = (rawFiles = []) => {
  if (!Array.isArray(rawFiles)) {
    return [];
  }
  const validFiles = rawFiles.filter((file) => Boolean(file?._id));
  // Rocket.Chat /v1/rooms.images returns newest-first; reverse to oldest-first
  // so slide order matches the chat message timeline (oldest top -> newest bottom).
  const reversed = [...validFiles].reverse();
  return reversed.sort((a, b) => {
    const timeA = Date.parse(a?.uploadedAt || a?.ts || '');
    const timeB = Date.parse(b?.uploadedAt || b?.ts || '');
    if (Number.isFinite(timeA) && Number.isFinite(timeB)) {
      return timeA - timeB;
    }
    return 0;
  });
};

const GallerySlideImage = ({ url, imageStyle, fallbackColor }) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [url]);

  if (!url || hasError) {
    return (
      <Box
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '8px',
          color: fallbackColor,
        }}
      >
        <Icon name="image" size="2.5rem" />
        <Box is="span">Unable to load image</Box>
      </Box>
    );
  }

  return <img src={url} css={imageStyle} onError={() => setHasError(true)} />;
};

const ImageGallery = ({ currentFileId, setShowGallery }) => {
  const { theme } = useTheme();
  const styles = getImageGalleryStyles(theme);
  const { RCInstance } = useRCContext();
  const [files, setFiles] = useState([]);
  const [currentFileIndex, setCurrentFileIndex] = useState(-1);
  const [loading, setLoading] = useState(true);
  const [imgFetchErr, setImgFetchErr] = useState(false);

  useEffect(() => {
    let isMounted = true;
    setLoading(true);
    setImgFetchErr(false);
    const fetchAllImages = async () => {
      try {
        const res = await RCInstance?.getAllImages?.();
        if (!isMounted) {
          return;
        }
        if (res && res.success !== false && Array.isArray(res.files)) {
          const orderedFiles = sortFilesChronologically(res.files);
          setFiles(orderedFiles);
          const fileIndex = orderedFiles.findIndex(
            (file) => file._id === currentFileId
          );
          setCurrentFileIndex(fileIndex);
        } else {
          setImgFetchErr(true);
        }
      } catch (err) {
        if (isMounted) {
          setImgFetchErr(true);
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    };
    fetchAllImages();
    return () => {
      isMounted = false;
    };
  }, [RCInstance, setFiles, setCurrentFileIndex, currentFileId]);

  return (
    <ReactPortal wrapperId="overlay-items">
      <Box css={styles.overlay}>
        <ActionButton
          css={styles.exit}
          onClick={() => setShowGallery(false)}
          size="medium"
        >
          <Icon name="cross" />
        </ActionButton>
        {loading && (
          <Box css={styles.throbberContainer}>
            <Throbber />
          </Box>
        )}

        {!loading && (imgFetchErr || currentFileIndex === -1) && (
          <Box
            css={styles.fetchErrorContainer}
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <Icon
              name="magnifier"
              size="3rem"
              style={{ padding: '0.5rem', color: theme.colors.destructive }}
            />
            <Box
              is="span"
              style={{
                fontSize: '1.2rem',
                fontWeight: 'bold',
                color: theme.colors.primaryForeground,
              }}
            >
              Something went wrong
            </Box>
            <Button
              type="primary"
              onClick={() => setShowGallery(false)}
              style={{
                alignSelf: 'auto',
                margin: '10px',
              }}
            >
              Close
            </Button>
          </Box>
        )}

        {!loading &&
          !imgFetchErr &&
          currentFileIndex >= 0 &&
          files.length > 0 && (
            <Box css={styles.swiperContainer}>
              <Swiper
                navigation
                pagination={{ clickable: true }}
                keyboard
                initialSlide={currentFileIndex}
                injectStyles={[styles.swiperInject]}
              >
                {files.map(({ _id, url }) => (
                  <SwiperSlide key={_id}>
                    <Box css={styles.imageContainer}>
                      <GallerySlideImage
                        url={url}
                        imageStyle={styles.image}
                        fallbackColor={theme.colors.primaryForeground}
                      />
                    </Box>
                  </SwiperSlide>
                ))}
              </Swiper>
            </Box>
          )}
      </Box>
    </ReactPortal>
  );
};

export default ImageGallery;
