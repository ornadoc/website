// The footer's Cookies link reopens the banner, and declining after accepting
// stops Google Analytics. Run after ./build.sh. Google is blocked, so tests send no visits.
import { test } from 'node:test';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { launch } from './chrome.mjs';

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.svg': 'image/svg+xml' };

test('visitors can change their cookie answer', async () => {
  const server = createServer(async (req, res) => {
    const path = new URL(req.url, 'http://x').pathname;
    const file = path.endsWith('/') ? path + 'index.html' : path;
    try { res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(await readFile(join('dist', file))); }
    catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
  // A subdomain: Google sets its cookies on the parent domain, so deleting must reach it.
  const url = `http://www.orna.localhost:${server.address().port}/docs/`;
  const { tab, close } = await launch();
  const state = () => tab.eval(`({ banners: document.querySelectorAll('body > .ga-consent').length, tags: document.querySelectorAll('script[src*="googletagmanager.com"]').length })`);
  const cookiesLink = () => tab.eval(`document.querySelector('#footer a[href$="#cookie-settings"]').click()`);
  const answer = (v) => tab.eval(`document.querySelector('.ga-consent [data-ga=${v}]').click()`);
  try {
    await tab.send('Network.enable');
    await tab.send('Network.setBlockedURLs', { urls: ['*googletagmanager.com*', '*google-analytics.com*'] });
    await tab.goto(url);
    await cookiesLink();
    assert.deepStrictEqual(await state(), { banners: 1, tags: 0 }, 'the link does not add a second banner');
    await answer('granted');
    assert.deepStrictEqual(await state(), { banners: 0, tags: 1 }, 'accepted');

    await tab.eval(`document.cookie = '_ga=1;path=/;domain=orna.localhost'; document.cookie = '_ga_X=1;path=/'; document.cookie = 'other=1;path=/'`);
    assert.match(await tab.eval('document.cookie'), /_ga=1/, 'the parent domain cookie is set');
    await cookiesLink();
    assert.deepStrictEqual(await state(), { banners: 1, tags: 1 }, 'asked again');
    await answer('denied');
    assert.strictEqual(await tab.eval('document.cookie'), 'other=1', 'only the Google cookies are gone');
    assert.strictEqual(await tab.eval(`Object.keys(window).filter((k) => k.startsWith('ga-disable-G-')).map((k) => window[k]).join()`), 'true', 'the loaded tag is off');

    await cookiesLink();
    await answer('granted');
    assert.deepStrictEqual(await state(), { banners: 0, tags: 1 }, 'accepted again: the tag is not loaded twice');
    assert.strictEqual(await tab.eval(`Object.keys(window).filter((k) => k.startsWith('ga-disable-G-')).map((k) => window[k]).join()`), 'false');

    await cookiesLink();
    await answer('denied');
    await tab.goto(url);
    assert.deepStrictEqual(await state(), { banners: 0, tags: 0 }, 'still declined on the next visit');
  } finally {
    await close();
    server.close();
  }
});
