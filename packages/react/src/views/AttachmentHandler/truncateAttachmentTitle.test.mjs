import assert from 'node:assert/strict';
import test from 'node:test';
import truncateAttachmentTitle from './truncateAttachmentTitle.js';

test('preserves missing and short titles and truncates long ASCII titles', () => {
  assert.equal(truncateAttachmentTitle(undefined), undefined);
  assert.equal(truncateAttachmentTitle('photo.png'), 'photo.png');
  const prefix = 'a'.repeat(22);
  assert.equal(truncateAttachmentTitle(prefix), prefix);
  assert.equal(truncateAttachmentTitle(`${prefix}.png`), `${prefix}...`);
});

test('keeps complete characters at the attachment title limit', () => {
  for (const character of ['🚀', '👩🏽‍💻', '🇮🇳', 'e\u0301']) {
    const title = 'a'.repeat(21) + character;
    assert.equal(truncateAttachmentTitle(title), title);
    assert.equal(truncateAttachmentTitle(`${title}.png`), `${title}...`);
  }
});
