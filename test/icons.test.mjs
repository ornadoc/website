// End-to-end: every :fa[...] icon on the built site (fontawesome plugin) is
// drawn: no label left as text, no "?" for an unknown name. Run after ./build.sh.
import { test } from 'node:test';
import assert from 'node:assert';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { launch } from './chrome.mjs';

const dist = resolve('dist');

function pages(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return pages(p);
    return f.endsWith('.html') && readFileSync(p, 'utf8').includes('<span class="fa" data-label=') ? [p] : [];
  });
}

test('every Font Awesome icon is drawn', async () => {
  const list = pages(dist).filter((p) => p !== join(dist, '404.html')); // 404.html links from the domain root, so it does not work on file://: see controls.test.mjs.
  assert.ok(list.length > 0, 'no page uses :fa[...]');
  const { tab, close } = await launch();
  try {
    for (const p of list) {
      await tab.goto('file://' + p);
      // The library draws on the next animation frame: wait until no label is left.
      const state = `JSON.stringify({left: [...document.querySelectorAll('span.fa, span.fa-bad')].map((s) => s.dataset.label),
        missing: [...document.querySelectorAll('svg.svg-inline--fa')].filter((s) => s.querySelector('.missing')).map((s) => s.dataset.icon),
        drawn: document.querySelectorAll('svg.svg-inline--fa').length})`;
      let r;
      for (let i = 0; i < 50; i++) {
        r = JSON.parse(await tab.eval(state));
        if (r.drawn > 0 && r.left.length === 0) break;
        await new Promise((ok) => setTimeout(ok, 100));
      }
      const page = relative(dist, p);
      assert.deepStrictEqual(r.left, [], `${page}: labels not drawn`);
      assert.deepStrictEqual(r.missing, [], `${page}: unknown icon names`);
      assert.ok(r.drawn > 0, `${page}: no icon drawn`);
    }
  } finally {
    await close();
  }
});
