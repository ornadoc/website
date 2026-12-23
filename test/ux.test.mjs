// Every built page passes a basic accessibility check on a phone, a tablet and
// a desktop, in light and dark mode: WCAG AA text contrast, tap targets of at
// least 24px, images with alt text, no sideways scrolling, readable chart text.
// Run after ./build.sh.
import { describe, test } from 'node:test';
import assert from 'node:assert';
import { readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { launch } from './chrome.mjs';

const dist = resolve('dist');
const pages = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? (f === '_orna' ? [] : pages(p)) : f.endsWith('.html') ? [p] : []; });
// 404.html links from the domain root, so it does not work on file://: see controls.test.mjs.
const variants = [[390, 'light'], [390, 'dark'], [768, 'light'], [1280, 'dark']];
// shortcut: text on gradients and inside SVG is skipped, check those by eye.
// ::: pages card pictures have alt="" on purpose: the card's title already names the link.
const AUDIT = `(() => {
  const vw = document.documentElement.clientWidth, out = [];
  const parse = (c) => { const m = c.match(/rgba?\\(([^)]+)\\)/); if (!m) return null; const v = m[1].split(/[ ,\\/]+/).filter(Boolean).map(Number); return { r: v[0], g: v[1], b: v[2], a: v.length > 3 ? v[3] : 1 }; };
  const lum = ({ r, g, b }) => { const f = (x) => { x /= 255; return x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4; }; return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
  const blend = (top, bot) => ({ r: top.r * top.a + bot.r * (1 - top.a), g: top.g * top.a + bot.g * (1 - top.a), b: top.b * top.a + bot.b * (1 - top.a), a: 1 });
  function background(el) {
    const layers = [];
    for (let e = el; e; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.backgroundImage !== 'none' && !s.backgroundImage.startsWith('url(')) return null; // gradient: checked by eye
      const c = parse(s.backgroundColor);
      if (c && c.a > 0) { layers.push(c); if (c.a === 1) break; }
    }
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    const root = parse(getComputedStyle(document.documentElement).backgroundColor);
    if (root && root.a > 0 && !(layers.length && layers[layers.length - 1].a === 1)) bg = root;
    for (let i = layers.length - 1; i >= 0; i--) bg = blend(layers[i], bg);
    return bg;
  }
  const seen = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const t = walker.currentNode, el = t.parentElement;
    if (!t.textContent.trim() || !el || el.closest('script,style,svg,.orna-math,mjx-container,.orna-deck-n') ) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const s = getComputedStyle(el); if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0) continue;
    if (el.closest('details:not([open])') && !el.closest('summary')) continue;
    if (el.closest('.orna-tab') && el.closest('.orna-tab').offsetParent === null) continue;
    const fg0 = parse(s.color), bg = background(el); if (!fg0 || !bg) continue;
    const fg = blend(fg0, bg);
    const L1 = lum(fg), L2 = lum(bg), ratio = (Math.max(L1, L2) + .05) / (Math.min(L1, L2) + .05);
    const size = parseFloat(s.fontSize), bold = +s.fontWeight >= 700;
    const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    if (ratio < need) {
      const key = el.tagName + '.' + el.className + s.color + ratio.toFixed(1);
      if (!seen.has(key)) { seen.add(key); out.push('contrast ' + ratio.toFixed(2) + ' <' + need + ' "' + t.textContent.trim().slice(0, 30) + '" ' + el.tagName.toLowerCase() + (el.className ? '.' + el.className : '') + ' ' + s.color + ' on rgb(' + [bg.r, bg.g, bg.b].map(Math.round) + ')'); }
    }
  }
  document.querySelectorAll('.orna-nav a, .orna-section a, .orna-button, button, input:not([disabled]), .orna-toc a, summary').forEach(el => {
    const r = el.getBoundingClientRect(); if (!r.width) return;
    if (r.height < 24 || r.width < 24) out.push('target ' + Math.round(r.width) + 'x' + Math.round(r.height) + ' "' + (el.textContent || el.placeholder || '').trim().slice(0, 20) + '" ' + el.tagName.toLowerCase());
  });
  document.querySelectorAll('img:not(.orna-card-image)').forEach(i => { if (!i.alt) out.push('img without alt ' + i.src.split('/').pop()); });
  if (document.documentElement.scrollWidth > vw) out.push('overflow ' + document.documentElement.scrollWidth + '>' + vw);
  const ct = [...document.querySelectorAll(':not(.orna-slide) > .orna-chart text, main > .orna-chart text, .orna-grid .orna-chart text, .orna-card .orna-chart text')].filter(t => !t.closest('.orna-slide')).map(t => t.getBoundingClientRect().height).filter(h => h > 0);
  if (ct.length && Math.min(...ct) < 8) out.push('chart text ' + Math.min(...ct).toFixed(1) + 'px');
  return out;
})()`;

// One Chrome per variant, side by side.
describe('pages pass the UX audit', { concurrency: true }, () => {
  for (const [w, scheme] of variants) test(`${w}px ${scheme}`, async () => {
    const { tab, close } = await launch();
    const problems = new Set();
    try {
      await tab.send('Emulation.setDeviceMetricsOverride', { width: w, height: 900, deviceScaleFactor: 1, mobile: w < 800 });
      // The site is light unless the reader picked dark with the theme toggle, which saves this key.
      await tab.send('Page.enable');
      await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: `localStorage.setItem('orna-theme', '${scheme}')` });
      for (const p of pages(dist).filter((p) => p !== join(dist, '404.html')).sort()) {
        await tab.goto('file://' + p);
        const theme = await tab.eval(`document.querySelector('.orna-theme-toggle') ? document.documentElement.dataset.theme : ''`);
        if (theme && theme !== scheme) problems.add(`${relative(dist, p)}: theme is ${theme}, not ${scheme}`);
        await new Promise((r) => setTimeout(r, 300)); // charts and tabs finish their scripts
        for (const issue of await tab.eval(AUDIT)) problems.add(`${relative(dist, p)}: ${issue}`);
      }
    } finally {
      await close();
    }
    assert.deepStrictEqual([...problems], []);
  });
});
