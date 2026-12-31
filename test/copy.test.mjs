// The Copy button of the code-copy plugin, on the site's commands and the full .ornarc example.
import { test } from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { launch } from './chrome.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

test('commands and the full .ornarc example can be copied', async () => {
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    try {
      const body = await readFile(join(resolve('dist'), path.endsWith('/') ? path + 'index.html' : path));
      res.writeHead(200, { 'content-type': TYPES[extname(path) || '.html'] || 'application/octet-stream' }).end(body);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok)); // browsers offer the clipboard on localhost, not on file://
  const base = `http://127.0.0.1:${server.address().port}`;
  const { tab, close } = await launch();
  // What the button of the first code block that has text would put on the clipboard.
  const copied = (text) => tab.eval(`new Promise((ok) => { navigator.clipboard.writeText = (t) => { ok(t); return Promise.resolve(); };
    const box = [...document.querySelectorAll('.code-copy')].find((b) => b.textContent.includes(${JSON.stringify(text)})); box ? box.querySelector('button').click() : ok('no button'); })`);
  try {
    await tab.goto(base + '/');
    assert.strictEqual(await tab.eval(`document.querySelectorAll('.no-copy pre').length > 0 && document.querySelectorAll('.no-copy .code-copy').length`), 0, 'no Copy buttons in the hero, which has class:no-copy');
    assert.ok(await tab.eval(`[...document.querySelectorAll('#download pre')].every((pre) => pre.parentNode.matches('.code-copy') && pre.nextSibling.matches('button'))`), 'every command under "Start creating with Ornadoc" has one');
    assert.strictEqual(await copied('install.sh'), 'curl -fsSL https://ornadoc.com/install.sh | sh');
    assert.match(await tab.eval(`getComputedStyle(document.querySelector('#terminal > pre code'), '::before').content`), /\$/, 'the terminal still shows its $');
    await tab.goto(base + '/docs/getting-started/');
    assert.strictEqual(await copied('install.sh'), 'curl -fsSL https://ornadoc.com/install.sh | sh');
    await tab.goto(base + '/docs/page-settings/');
    const example = (await readFile('site/docs/_default-ornarc.orna', 'utf8')).replace(/^```yaml\n|\n```\n$/g, '');
    assert.strictEqual(await copied('Ornadoc shared settings (.ornarc)'), example.trimEnd());
  } finally { await close(); server.close(); }
});
