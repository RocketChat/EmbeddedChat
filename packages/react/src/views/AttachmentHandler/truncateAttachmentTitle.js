const titleLimit = 22;
const segmenter =
  typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
    : null;

export default function truncateAttachmentTitle(title) {
  if (!title || title.length <= titleLimit) return title;

  const characters = segmenter
    ? Array.from(segmenter.segment(title), ({ segment }) => segment)
    : Array.from(title);

  return characters.length > titleLimit
    ? `${characters.slice(0, titleLimit).join('')}...`
    : title;
}
