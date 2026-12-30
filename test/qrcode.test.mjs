// End-to-end: the examples on the QR codes page are drawn (qrcode plugin). Run after ./build.sh.
import { test } from 'node:test';
import assert from 'node:assert';
import { resolve } from 'node:path';
import { launch } from './chrome.mjs';

test('the QR code examples are drawn', async () => {
  const { tab, close } = await launch();
  try {
    await tab.goto('file://' + resolve('dist/plugins/qrcode/index.html'));
    const codes = JSON.parse(await tab.eval(`JSON.stringify([...document.querySelectorAll('.qr')].map((e) => [e.querySelector('svg')?.getAttribute('aria-label'), e.offsetWidth]))`));
    assert.deepStrictEqual(codes, [
      ['QR code: https://ornadoc.com/docs/', 160],
      ['QR code: WIFI:T:WPA;S:Guests;P:welcome-2026;;', 160],
      ['QR code: https://ornadoc.com', 80],
      ['QR code: https://ornadoc.com/docs/getting-started/', 240],
    ]);
  } finally { await close(); }
});
