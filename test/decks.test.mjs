// Every slide of every built deck fits its slide box, and the slide fits the
// window, on a phone held both ways and on a desktop. Run after ./build.sh.
import { describe, test } from 'node:test';
import assert from 'node:assert';
import { readdirSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { launch } from './chrome.mjs';

const dist = resolve('dist');
const decks = readdirSync(dist, { recursive: true }).filter((f) => f.endsWith('.html')).map((f) => resolve(dist, f))
  .filter((f) => readFileSync(f, 'utf8').includes('class="orna-slide"')).sort();
const CUT = `[...document.querySelectorAll('.orna-slide')].flatMap((s, i) => {
  const b = s.getBoundingClientRect(), out = [];
  if (b.left < -1 || b.top < -1 || b.right > document.documentElement.clientWidth + 1 || b.bottom > innerHeight + 1) out.push('#' + (i + 1) + ' is bigger than the window');
  for (const c of s.children) {
    const r = c.getBoundingClientRect();
    const over = Math.max(b.top - r.top, r.bottom - b.bottom, b.left - r.left, r.right - b.right);
    if (r.height && over > 1) out.push('#' + (i + 1) + ' cuts <' + c.tagName.toLowerCase() + ' class="' + c.className + '"> by ' + Math.round(over) + 'px');
  }
  return out;
})`;

describe('slides are not cut', { concurrency: true }, () => {
  for (const [name, width, height] of [['phone', 360, 670], ['phone on its side', 780, 300], ['desktop', 1280, 720]]) test(name, async () => {
    const { tab, close } = await launch();
    const problems = [];
    try {
      assert.ok(decks.length > 0, 'no decks in dist/');
      await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 800 });
      // Entrance animations move blocks while they play.
      await tab.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      for (const f of decks) {
        await tab.goto('file://' + f + '#1'); // the deck script adds #1 itself
        for (const p of await tab.eval(CUT)) problems.push(`${relative(dist, f)} ${p}`);
      }
    } finally {
      await close();
    }
    assert.deepStrictEqual(problems, []);
  });
});
