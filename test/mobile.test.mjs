// Every built page fits a phone screen: nothing makes the page scroll sideways
// (wide code and tables must scroll inside their own frame), and chart text
// stays readable. Run after ./build.sh.
import { test } from 'node:test';
import assert from 'node:assert';
import { readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { launch } from './chrome.mjs';

const dist = resolve('dist');
const MIN_CHART_TEXT_PX = 8;

function pages(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === '_orna' ? [] : pages(p);
    return f.endsWith('.html') ? [p] : [];
  });
}

test('pages fit a 390px wide phone', async () => {
  const { tab, close } = await launch();
  const problems = [];
  try {
    await tab.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    for (const page of pages(dist).sort()) {
      if (page === join(dist, '404.html')) continue; // 404.html links from the domain root, so it does not work on file://: see controls.test.mjs.
      await tab.goto('file://' + page);
      const r = await tab.eval(`(() => {
        const vw = document.documentElement.clientWidth;
        const culprits = [...document.querySelectorAll('main *')].filter(el => {
          const b = el.getBoundingClientRect(), p = el.parentElement.getBoundingClientRect();
          return b.right > vw + 1 && p.right <= vw + 1 && !el.closest('pre,.orna-wide,.orna-table-scroll,.orna-slide');
        }).slice(0, 3).map(el => el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(' ')[0] : ''));
        const sizes = [...document.querySelectorAll('.orna-chart text')].map(t => t.getBoundingClientRect().height).filter(h => h > 0);
        return { width: document.documentElement.scrollWidth, vw, culprits, smallest: sizes.length ? Math.min(...sizes) : null };
      })()`);
      const name = relative(dist, page);
      if (/^examples\/(slides|pitch|animations)[./]|^templates\/(?!report-|index)/.test(name)) continue; // a deck scales slides to the screen on purpose
      if (r.width > r.vw) problems.push(`${name}: page is ${r.width}px wide (${r.culprits.join(', ')})`);
      if (r.smallest !== null && r.smallest < MIN_CHART_TEXT_PX) problems.push(`${name}: chart text is ${r.smallest.toFixed(1)}px`);
    }
  } finally {
    await close();
  }
  assert.deepStrictEqual(problems, []);
});
