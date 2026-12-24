// Keyboard, search, tabs and anchors in a real browser. Run after ./build.sh.
import { test } from 'node:test';
import assert from 'node:assert';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { launch } from './chrome.mjs';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function press(tab, key, text) {
  const code = { Enter: 13, ' ': 32, ArrowRight: 39 }[key];
  await tab.send('Input.dispatchKeyEvent', { type: 'keyDown', key, text, windowsVirtualKeyCode: code });
  await tab.send('Input.dispatchKeyEvent', { type: 'keyUp', key, windowsVirtualKeyCode: code });
  await wait(100);
}

test('controls in decks, tabs and tables', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'orna-controls-'));
  const build = (name, src) => {
    writeFileSync(join(dir, name + '.orna'), src);
    execFileSync(process.env.ORNA || resolve('.bin/orna'), ['build', join(dir, name + '.orna')]);
    return 'file://' + join(dir, name + '.html');
  };
  const { tab, close } = await launch();
  try {
    await tab.goto(build('deck', '---\nlayout: slides\n---\n# One\n\n[link](#x)\n\n```csv search\nN\n"1.234,56"\n"2,5"\n"99,9"\n```\n\n---\n\n# Two\n'));
    const current = '[...document.querySelectorAll(".orna-slide")].findIndex(s => getComputedStyle(s).display !== "none" && s.getBoundingClientRect().width > 0 && getComputedStyle(s).visibility !== "hidden")';
    assert.strictEqual(await tab.eval(current), 0);
    await tab.eval('document.querySelector(".orna-slide input").focus()');
    await press(tab, 'a', 'a'); await press(tab, ' ', ' '); await press(tab, 'ArrowRight');
    assert.strictEqual(await tab.eval('document.querySelector(".orna-slide input").value'), 'a ');
    assert.strictEqual(await tab.eval(current), 0, 'typing changed the slide');
    await tab.eval('window.clicks=0;var l=document.querySelector(".orna-slide a");l.onclick=()=>{window.clicks++;return false};l.focus()');
    await press(tab, 'Enter', '\r');
    assert.strictEqual(await tab.eval('window.clicks'), 1, 'Enter did not open the link');
    await tab.eval('document.activeElement.blur()');
    await press(tab, 'ArrowRight');
    assert.strictEqual(await tab.eval(current), 1, 'the arrow key no longer changes slides');

    await tab.goto(build('page', '[jump](#deep)\n\n::: tabs\n::: tab title:A\na\n:::\n::: tab title:B\n## Deep\n:::\n:::\n\n```csv sortable\nN\n"1.234,56"\n"2,5"\n"99,9"\n```\n\n```csv sortable\nN\n"1,200"\n"900"\n```\n'));
    const open = 'document.querySelector("[role=tab][aria-selected=true]").textContent';
    await tab.eval('document.querySelector("a[href=\\"#deep\\"]").click()');
    assert.strictEqual(await tab.eval(open), 'B', 'a link into a hidden tab must open it');
    await tab.eval('document.querySelector("[role=tab][aria-selected=true]").focus()');
    await press(tab, 'ArrowRight');
    assert.strictEqual(await tab.eval(open), 'A');
    const sorted = (n) => tab.eval(`(() => { const t = document.querySelectorAll('table')[${n}]; (t.querySelector('th button') || t.querySelector('th')).click();
      return [...t.querySelectorAll('tbody td')].map(c => c.textContent).join(' ') })()`);
    assert.strictEqual(await sorted(0), '2,5 99,9 1.234,56');
    assert.strictEqual(await sorted(1), '900 1,200');
  } finally {
    await close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test('search follows the last input, covers long pages and closes', async () => {
  const { tab, close } = await launch();
  try {
    const results = '[...document.querySelectorAll(".orna-search-results li")].map(l => l.textContent).join("|")';
    const type = (q) => `(() => { const i = document.querySelector('.orna-search input'); i.value = ${JSON.stringify(q)}; i.dispatchEvent(new Event('input')) })()`;
    await tab.goto('file://' + resolve('dist/docs/syntax/index.html'));
    await tab.eval(type('zzqx') + ';' + type('per-page')); // the second before the index has loaded
    await wait(500);
    assert.match(await tab.eval(results), /Blocks/);
    await tab.eval(type('ORNA_CHROME'));
    assert.match(await tab.eval(results), /Command line/);
    await tab.eval('document.querySelector("h1").click()');
    assert.strictEqual(await tab.eval(results), '');
  } finally {
    await close();
  }
});

test('phone menus stay short and show the current page', async () => {
  const { tab, close } = await launch();
  try {
    for (const width of [360, 390]) {
      await tab.send('Emulation.setDeviceMetricsOverride', { width, height: 780, deviceScaleFactor: 1, mobile: true });
      await tab.goto('file://' + resolve('dist/docs/faq/index.html')); // near the end of the docs menu
      const [top, docs, left, right] = await tab.eval(`(() => { const box = (q) => document.querySelector(q).getBoundingClientRect(), a = box('#docbar [aria-current]');
        return [box('#topbar').height, box('#docbar').height, a.left, a.right]; })()`);
      assert.ok(top <= 125, `${width}px: the header is ${top}px high, more than two rows`);
      assert.ok(docs <= 60, `${width}px: the docs menu is ${docs}px high, more than one row`);
      assert.ok(left >= 0 && right <= width - 40, `${width}px: the current link is at ${left}-${right}`);
    }
  } finally {
    await close();
  }
});

test('phone anchors are not covered by the header', async () => {
  const { tab, close } = await launch();
  try {
    await tab.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    for (const [page, id] of [['blocks', 'section'], ['cli', 'orna-check']]) {
      await tab.goto('file://' + resolve(`dist/docs/${page}/index.html`) + '#' + id);
      const r = await tab.eval(`[document.getElementById('${id}').getBoundingClientRect().top, document.getElementById('topbar').getBoundingClientRect().bottom]`);
      assert.ok(r[0] >= 0 && r[0] < 400 && r[0] >= r[1], `${page}#${id}: heading at ${r[0]}, header ends at ${r[1]}`);
    }
  } finally {
    await close();
  }
});

test('the 404 page works at any depth', async () => {
  const types = { css: 'text/css', js: 'text/javascript', svg: 'image/svg+xml' };
  const server = createServer((req, res) => {
    let f = join(resolve('dist'), new URL(req.url, 'http://x').pathname);
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    const ok = existsSync(f);
    res.writeHead(ok ? 200 : 404, { 'Content-Type': ok && types[f.split('.').pop()] || 'text/html' });
    res.end(readFileSync(ok ? f : resolve('dist/404.html')));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const { tab, close } = await launch();
  try {
    await tab.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await tab.goto(`http://127.0.0.1:${server.address().port}/docs/nope/deeper/`);
    await wait(500);
    const r = await tab.eval(`(async () => ({
      heading: document.querySelector('h1').textContent,
      styled: getComputedStyle(document.getElementById('topbar')).position,
      icons: document.querySelectorAll('svg.svg-inline--fa').length,
      broken: (await Promise.all([...document.querySelectorAll('a[href^="/"]')].map(async (a) => (await fetch(a.href)).ok ? '' : a.href))).filter(Boolean),
    }))()`);
    assert.strictEqual(r.heading, 'Page not found');
    assert.strictEqual(r.styled, 'relative');
    assert.ok(r.icons > 0, 'icons not drawn');
    assert.deepStrictEqual(r.broken, []);
  } finally {
    await close();
    server.close();
    server.closeAllConnections();
  }
});

test('the header is the same on every page and scrolls away', async () => {
  const { tab, close } = await launch();
  try {
    for (const width of [1300, 950, 500]) {
      await tab.send('Emulation.setDeviceMetricsOverride', { width, height: 800, deviceScaleFactor: 1, mobile: false });
      const header = async (page) => {
        await tab.goto('file://' + resolve(`dist/${page}index.html`));
        return tab.eval(`(async () => {
          const box = (q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); };
          const input = document.querySelector('.orna-search input');
          const r = { bar: box('#topbar'), logo: box('#topbar img'), search: box('.orna-search input'), colors: [getComputedStyle(input).backgroundColor, getComputedStyle(input).color] };
          window.scrollTo(0, 600);
          await new Promise((ok) => setTimeout(ok, 100));
          return { ...r, gone: box('#topbar')[1] < 0 };
        })()`);
      };
      const home = await header('');
      assert.ok(home.gone);
      for (const page of ['docs/', 'download/', 'plugins/']) assert.deepStrictEqual(await header(page), home, `${page} at ${width}px`);
    }
  } finally {
    await close();
  }
});
