/* eslint-env jest */
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import useSearchMentionUser from './useSearchMentionUser';

const bot = { _id: '1', username: 'Helper.Bot' };
const guest = { _id: '2', name: 'Guest Helper', username: null };
const members = [bot, guest, { _id: '3', name: null }];

function search(query) {
  const setMembers = jest.fn();
  const setIndex = jest.fn();
  const setVisible = jest.fn();
  let filter;
  function Composer() {
    filter = useSearchMentionUser(
      members,
      true,
      jest.fn(),
      setMembers,
      setIndex,
      setVisible
    );
    return null;
  }
  renderToStaticMarkup(<Composer />);
  filter(query);
  return { setMembers, setIndex, setVisible };
}

it('matches either available field case-insensitively in room order', () => {
  const { setMembers, setIndex, setVisible } = search('@HELP');
  expect(setMembers).toHaveBeenCalledWith([bot, guest]);
  expect(setIndex).toHaveBeenCalledWith(0);
  expect(setVisible).toHaveBeenCalledWith(true);
});

it('hides suggestions when no available field matches', () => {
  const { setMembers, setIndex, setVisible } = search('@undefined');
  expect(setMembers).toHaveBeenCalledWith([]);
  expect(setIndex).toHaveBeenCalledWith(-1);
  expect(setVisible).toHaveBeenCalledWith(false);
});
