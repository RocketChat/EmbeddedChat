import React, { useState, useContext, useEffect, useRef } from 'react';
import { useComponentOverrides } from '@embeddedchat/ui-elements';
import RCContext from '../../context/RCInstance';
import { MessageAggregator } from './common/MessageAggregator';

const SearchMessages = () => {
  const { variantOverrides } = useComponentOverrides('SearchMessages');
  const viewType = variantOverrides.viewType || 'Sidebar';
  const { RCInstance } = useContext(RCContext);
  const [text, setText] = useState('');
  const [results, setResults] = useState({
    instance: RCInstance,
    messages: [],
  });
  const latestRequest = useRef(0);
  const messageList = results.instance === RCInstance ? results.messages : [];

  const handleInputChange = (e) => {
    latestRequest.current += 1;
    setText(e.target.value);
  };

  useEffect(() => {
    const requestId = latestRequest.current + 1;
    latestRequest.current = requestId;
    if (!text.trim()) {
      setResults({ instance: RCInstance, messages: [] });
      return undefined;
    }

    const timeoutId = setTimeout(async () => {
      try {
        const res = await RCInstance.getSearchMessages(text);
        if (latestRequest.current === requestId) {
          setResults({
            instance: RCInstance,
            messages: Array.isArray(res?.messages) ? res.messages : [],
          });
        }
      } catch {
        if (latestRequest.current === requestId) {
          setResults({ instance: RCInstance, messages: [] });
        }
      }
    }, 500);

    return () => {
      clearTimeout(timeoutId);
      latestRequest.current += 1;
    };
  }, [text, RCInstance]);

  return (
    <MessageAggregator
      title="Search Messages"
      iconName="magnifier"
      noMessageInfo="No results found"
      searchProps={{
        isSearch: true,
        handleInputChange,
        placeholder: 'Search Messages',
      }}
      searchFiltered={messageList}
      shouldRender={(msg) => !!msg}
      viewType={viewType}
    />
  );
};
export default SearchMessages;
