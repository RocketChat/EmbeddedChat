import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import Markup from './Markup.js';
import LinkSpan, { sanitizeHref } from './elements/LinkSpan.js';

describe('Markup safety and rendering', () => {
  it('returns null when tokens is null, undefined, or non-array', () => {
    assert.equal(Markup({ tokens: null }), null);
    assert.equal(Markup({}), null);
  });

  it('sanitizes unsafe URL schemes while preserving safe links', () => {
    assert.equal(sanitizeHref('javascript:alert(1)'), null);
    assert.equal(sanitizeHref('  JaVaScRiPt:alert(1)'), null);
    assert.equal(sanitizeHref('data:text/html,<script>alert(1)</script>'), null);
    assert.equal(sanitizeHref('//evil.example.com'), null);
    assert.equal(sanitizeHref('https://rocket.chat'), 'https://rocket.chat');
    assert.equal(sanitizeHref('mailto:support@rocket.chat'), 'mailto:support@rocket.chat');
    assert.equal(sanitizeHref('/channel/general'), '/channel/general');
    assert.equal(sanitizeHref('#section'), '#section');
  });

  it('returns a plain span element for javascript: links in SSR/Node', () => {
    const el = LinkSpan({
      href: 'javascript:alert(document.cookie)',
      label: [{ type: 'PLAIN_TEXT', value: 'Click me' }],
    });
    assert.equal(el.type, 'span');
  });

  it('returns a safe external anchor element with rel=noopener noreferrer in SSR/Node', () => {
    const el = LinkSpan({
      href: 'https://rocket.chat',
      label: [{ type: 'PLAIN_TEXT', value: 'Rocket.Chat' }],
    });
    assert.equal(el.type, 'a');
    assert.equal(el.props.href, 'https://rocket.chat');
    assert.equal(el.props.rel, 'noopener noreferrer');
  });
});
