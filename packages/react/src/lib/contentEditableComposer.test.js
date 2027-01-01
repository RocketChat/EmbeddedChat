/** @jest-environment jsdom */
import { renderComposerMarkdown } from './contentEditableComposer';

const preview = (markdown) => {
  const element = document.createElement('span');
  renderComposerMarkdown(element, markdown);
  return element;
};

describe('composer link previews', () => {
  it('renders balanced destinations and multiple links independently', () => {
    const element = preview(
      '[Foo](https://example.org/Foo_(bar)) and [Baz](https://example.org/baz).'
    );
    expect(Array.from(element.querySelectorAll('a'), (a) => a.href)).toEqual([
      'https://example.org/Foo_(bar)',
      'https://example.org/baz',
    ]);
    expect(element.textContent).toBe('Foo and Baz.');
  });

  it.each(['(', ')'])('keeps an escaped %s in the URL', (paren) => {
    const element = preview('[x](https://example.org/a\\' + paren + 'b)');
    expect(element.querySelector('a').href).toBe(
      'https://example.org/a' + paren + 'b'
    );
    expect(element.textContent).toBe('x');
  });

  it('leaves an unclosed destination as text', () => {
    const source = '[x](https://example.org/(open)';
    const element = preview(source);
    expect(element.querySelector('a')).toBeNull();
    expect(element.textContent).toBe(source);
  });

  it('stops at whitespace so later prose and links survive', () => {
    const prefix = '[x](https://example.org/(open) later ) ';
    const element = preview(prefix + '[next](https://example.org/next)');
    expect(element.textContent).toBe(prefix + 'next');
    expect(element.querySelectorAll('a')).toHaveLength(1);
    expect(element.querySelector('a').href).toBe('https://example.org/next');
  });
});
