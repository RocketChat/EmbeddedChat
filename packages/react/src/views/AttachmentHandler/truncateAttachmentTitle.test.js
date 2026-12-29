/* eslint-env jest */
import truncateAttachmentTitle from './truncateAttachmentTitle';

test('preserves missing and short titles and truncates long ASCII titles', () => {
  expect(truncateAttachmentTitle(undefined)).toBeUndefined();
  expect(truncateAttachmentTitle('')).toBe('');
  expect(truncateAttachmentTitle('photo.png')).toBe('photo.png');
  const prefix = 'a'.repeat(22);
  expect(truncateAttachmentTitle(prefix)).toBe(prefix);
  expect(truncateAttachmentTitle(`${prefix}.png`)).toBe(`${prefix}...`);
});

test.each(['🚀', '👩🏽‍💻', '🇮🇳', 'e\u0301'])(
  'keeps complete graphemes at the attachment title limit (%s)',
  (character) => {
    const title = 'a'.repeat(21) + character;
    expect(truncateAttachmentTitle(title)).toBe(title);
    expect(truncateAttachmentTitle(`${title}.png`)).toBe(`${title}...`);
  }
);

test('preserves surrogate pairs without Intl.Segmenter', () => {
  const { Segmenter } = Intl;
  try {
    Intl.Segmenter = undefined;
    jest.isolateModules(() => {
      const truncate = jest.requireActual('./truncateAttachmentTitle').default;
      const title = `${'a'.repeat(21)}🚀`;
      expect(truncate(`${title}.png`)).toBe(`${title}...`);
    });
  } finally {
    Intl.Segmenter = Segmenter;
  }
});
