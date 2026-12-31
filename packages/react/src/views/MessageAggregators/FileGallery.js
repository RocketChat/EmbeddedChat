import React, {
  useState,
  useMemo,
  useEffect,
  useRef,
  useCallback,
} from 'react';
import { useComponentOverrides } from '@embeddedchat/ui-elements';
import { useChannelStore, useMessageStore } from '../../store';
import { useRCContext } from '../../context/RCInstance';
import { MessageAggregator } from './common/MessageAggregator';

const FileGallery = () => {
  const { RCInstance } = useRCContext();
  const { variantOverrides } = useComponentOverrides('FileGallery');
  const viewType = variantOverrides.viewType || 'Sidebar';

  const isChannelPrivate = useChannelStore((state) => state.isChannelPrivate);
  const messages = useMessageStore((state) => state.messages);

  const [text, setText] = useState('');
  const [isFetching, setIsFetching] = useState(true);
  const [files, setFiles] = useState([]);
  const [selectedFilter, setSelectedFilter] = useState('all');
  const requestSequence = useRef(0);

  const options = [
    { value: 'all', label: 'All' },
    { value: 'application', label: 'Files' },
    { value: 'video', label: 'Videos' },
    { value: 'image', label: 'Images' },
    { value: 'audio', label: 'Audios' },
    { value: 'text', label: 'Texts' },
  ];

  const handleInputChange = (e) => {
    setText(e.target.value);
  };

  const filteredFiles = useMemo(
    () =>
      files.filter((file) =>
        file.name?.toLowerCase().includes(text.toLowerCase())
      ),
    [files, text]
  );

  useEffect(() => {
    requestSequence.current += 1;
    const requestId = requestSequence.current;

    const fetchFiles = async () => {
      try {
        const typeGroup = selectedFilter === 'all' ? '' : selectedFilter;
        const res = await RCInstance.getAllFiles(isChannelPrivate, typeGroup);
        if (requestId !== requestSequence.current) return;

        if (Array.isArray(res?.files)) {
          const sortedFiles = [...res.files].sort(
            (a, b) => new Date(b.uploadedAt) - new Date(a.uploadedAt)
          );
          setFiles(sortedFiles);
        }
      } catch (error) {
        console.error('Error fetching files:', error);
      } finally {
        if (requestId === requestSequence.current) {
          setIsFetching(false);
        }
      }
    };
    fetchFiles();

    return () => {
      requestSequence.current += 1;
    };
  }, [RCInstance, isChannelPrivate, messages, selectedFilter]);

  const handleFilterSelect = (val) => {
    if (val === selectedFilter) return;
    setIsFetching(true);
    setFiles([]);
    setSelectedFilter(val);
  };

  const handleDeleteFile = useCallback((deletedFile) => {
    if (!deletedFile?._id) return;

    requestSequence.current += 1;
    setFiles((prevFiles) =>
      prevFiles.filter((file) => file._id !== deletedFile._id)
    );
    setIsFetching(false);
  }, []);

  return (
    <MessageAggregator
      title="Files"
      iconName="attachment"
      noMessageInfo="No Files Found"
      filterProps={{
        isFile: true,
        options,
        value: selectedFilter,
        handleFilterSelect,
      }}
      searchProps={{
        isSearch: true,
        handleInputChange,
        placeholder: 'Search Files',
      }}
      fetching={isFetching}
      shouldRender={(file) => file.path}
      type="file"
      searchFiltered={filteredFiles}
      viewType={viewType}
      onDeleteFile={handleDeleteFile}
    />
  );
};

export default FileGallery;
