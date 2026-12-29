const titleLimit = 22;
const segmenter =
  typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

export default function truncateAttachmentTitle(title) {
  if (!title || title.length <= titleLimit) return title;

  const characters = (segmenter ? segmenter.segment(title) : title)[
    Symbol.iterator
  ]();
  let prefix = '';
  let count = 0;
  let character = characters.next();

  while (!character.done && count < titleLimit) {
    prefix += segmenter ? character.value.segment : character.value;
    count += 1;
    character = characters.next();
  }

  return character.done ? title : `${prefix}...`;
}
