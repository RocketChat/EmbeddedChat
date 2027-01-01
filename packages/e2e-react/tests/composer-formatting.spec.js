import { test, expect } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const cases = [
  ['selected text', 'hello world', 6, 11, 'hello *world*', 7, 12],
  ['remove bold', 'hello *world*', 7, 12, 'hello world', 6, 11],
  ['empty composer', '', 0, 0, '**', 1, 1],
  ['collapsed caret', 'abcd', 2, 2, 'ab**cd', 3, 3],
  ['emoji before selection', ':smile: hi', 8, 10, '😄 *hi*', 4, 6],
  ['selected emoji', 'hi :smile:', 3, 10, 'hi *😄*', 4, 6],
  ['emoji after selection', 'hi :smile:!', 0, 2, '*hi* 😄!', 1, 3],
];

for (const [name, text, start, end, value, from, to] of cases) {
  test(`composer formatting: ${name}`, async ({ page }) => {
    // Load the real DOM helpers in isolation, without a Rocket.Chat session.
    await page.route('/composer', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<div contenteditable="true"></div>',
      })
    );
    for (const module of ['contentEditableComposer', 'formatSelection']) {
      const url = new URL(`../../react/src/lib/${module}.js`, import.meta.url);
      await page.route(`/${module}.js`, (route) =>
        route.fulfill({ path: fileURLToPath(url), contentType: 'text/javascript' })
      );
    }
    await page.goto('/composer');

    const result = await page.evaluate(
      async ({ text, start, end }) => {
        const { installContentEditableApi, replaceComposerEmoji } = await import(
          '/contentEditableComposer.js'
        );
        const { default: formatSelection } = await import('/formatSelection.js');
        const input = document.querySelector('div');
        installContentEditableApi(input);
        input.value = text;
        input.focus();
        input.setSelectionRange(start, end);

        let events = 0;
        document.body.addEventListener('input', () => {
          events += 1;
          const message = input.value;
          const parsed = message.replace(':smile:', '😄');
          if (parsed !== message) replaceComposerEmoji(input, message, parsed);
        });

        formatSelection({ current: input }, '*{{text}}*');
        return [input.value, input.selectionStart, input.selectionEnd, events];
      },
      { text, start, end }
    );

    expect(result).toEqual([value, from, to, 1]);
  });
}
