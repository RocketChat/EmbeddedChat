/** @jest-environment jsdom */
/* eslint-env es2020, jest */
import { cleanResponse } from './useAIComposer';

describe('cleanResponse', () => {
  it('strips LLM preambles when the source does not start with them', () => {
    expect(
      cleanResponse('Sure! Here is the corrected text: I went home.', 'i goed')
    ).toBe('I went home.');
    expect(cleanResponse('Of course! Updated text.', 'updated text')).toBe(
      'Updated text.'
    );
  });

  it('preserves legitimate conversational openings from the source', () => {
    expect(
      cleanResponse(
        "Sure, let's meet at 5pm tomorrow.",
        "Sure, let's meet at 5pm tomorrow."
      )
    ).toBe("Sure, let's meet at 5pm tomorrow.");
    expect(
      cleanResponse(
        'Of course! I can help with that.',
        'Of course! I can help with that.'
      )
    ).toBe('Of course! I can help with that.');
    expect(cleanResponse('Sure! Let me check 👍', 'Sure! Let me check')).toBe(
      'Sure! Let me check 👍'
    );
    expect(cleanResponse('Surely this works.', 'fix grammar')).toBe(
      'Surely this works.'
    );
  });

  it('does not consume across newlines for Here is prefixes', () => {
    expect(cleanResponse('Here is a note\nfoo: bar', 'fix grammar')).toBe(
      'Here is a note\nfoo: bar'
    );
    expect(
      cleanResponse(
        'Here is the updated line:\nport: 3000',
        'Here is the updated line:\nport: 3000'
      )
    ).toBe('Here is the updated line:\nport: 3000');
  });

  it('preserves unmatched quotes and inline code backticks', () => {
    expect(
      cleanResponse(
        '`npm install` fails on Windows',
        '`npm install` fails on Windows'
      )
    ).toBe('`npm install` fails on Windows');
    expect(cleanResponse('Run `yarn build`', 'Run `yarn build`')).toBe(
      'Run `yarn build`'
    );
    expect(cleanResponse('`foo` and `bar`', '`foo` and `bar`')).toBe(
      '`foo` and `bar`'
    );
    expect(cleanResponse('She said "hello"', 'She said "hello"')).toBe(
      'She said "hello"'
    );
  });

  it('strips only matching outer wrappers not present in the source', () => {
    expect(cleanResponse('"I went home."', 'i goed home')).toBe('I went home.');
    expect(cleanResponse("'`hello`'", 'hello')).toBe('hello');
    expect(cleanResponse('"Already quoted."', '"Already quoted."')).toBe(
      '"Already quoted."'
    );
    expect(cleanResponse('`inline`', '`inline`')).toBe('`inline`');
  });
});
