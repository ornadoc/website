// End-to-end: types into ::: search on the built site (file://) in headless
// Chrome and checks the results. Run after ./build.sh.
import { test } from 'node:test';
import assert from 'node:assert';
import { resolve } from 'node:path';
import { launch } from './chrome.mjs';

test('site search finds pages and links to them', async () => {
  const { tab, close } = await launch();
  try {
    await tab.goto('file://' + resolve('dist/docs/syntax/index.html'));
    const search = (q) => tab.eval(`(async () => {
      const i = document.querySelector('.orna-search input');
      i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event('input'));
      for (let n = 0; n < 50 && !document.querySelector('.orna-search-results li'); n++) await new Promise(r => setTimeout(r, 50));
      return [...document.querySelectorAll('.orna-search-results li')].map(li => [li.querySelector('b')?.textContent || li.textContent, li.querySelector('a')?.href || '']);
    })()`);

    const donut = await search('donut');
    assert.ok(donut.some(([t, href]) => t === 'Data & charts - Ornadoc' && href.endsWith('/dist/docs/data/')), JSON.stringify(donut));
    const vscode = await search('snippets settings');
    assert.ok(vscode.some(([, href]) => href.endsWith('/dist/vscode/')), JSON.stringify(vscode));
    const none = await search('zzqx-nothing');
    assert.deepStrictEqual(none, [['No results', '']]);
  } finally {
    await close();
  }
});
