// End-to-end: the site starts in light mode, the ::: theme-toggle in the nav switches light/dark and the
// choice survives a page change. Run after ./build.sh.
import { test } from 'node:test';
import assert from 'node:assert';
import { resolve } from 'node:path';
import { launch } from './chrome.mjs';

test('the site starts light; the theme toggle switches and remembers the theme', async () => {
  const { tab, close } = await launch();
  try {
    await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'dark' }] });
    await tab.goto('file://' + resolve('dist/index.html'));
    const state = () => tab.eval(`[document.documentElement.dataset.theme, getComputedStyle(document.documentElement).colorScheme,
      document.querySelector('.orna-theme-toggle').getAttribute('aria-pressed')].join()`);
    const before = await state();
    assert.strictEqual(before, 'light,light,false'); // light by default, even on a dark system
    await tab.eval(`document.querySelector('.orna-theme-toggle').click()`);
    const after = await state();
    assert.notStrictEqual(after, before);
    assert.match(after, /^(dark,dark,true|light,light,false)$/);
    await tab.goto('file://' + resolve('dist/docs/index.html'));
    assert.strictEqual(await state(), after);
    await tab.eval(`localStorage.removeItem('orna-theme')`);
  } finally {
    await close();
  }
});
