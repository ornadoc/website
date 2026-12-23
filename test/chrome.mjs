// Starts headless Chrome and drives one tab over the DevTools protocol.
// ORNA_CHROME picks the browser (default google-chrome). Needs Node 22+.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

async function connect(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
  };
  const send = (method, params = {}) => new Promise((ok) => { const n = ++id; waiting.set(n, ok); ws.send(JSON.stringify({ id: n, method, params })); });
  return { send, close: () => ws.close() };
}

/** Launches Chrome; returns { tab, close }. tab.goto(url), tab.eval(js), tab.send(method, params). */
export async function launch() {
  const profile = mkdtempSync(join(tmpdir(), 'orna-chrome-'));
  const proc = spawn(process.env.ORNA_CHROME || 'google-chrome',
    ['--headless=new', '--disable-gpu', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank']);
  const exited = new Promise((r) => proc.once('exit', r));
  const wsUrl = await new Promise((ok, fail) => {
    let err = '';
    proc.stderr.on('data', (d) => { err += d; const m = err.match(/ws:\/\/\S+/); if (m) ok(m[0]); });
    proc.on('exit', () => fail(new Error('chrome exited: ' + err)));
  });
  const browser = await connect(wsUrl);
  const targets = await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json`)).json();
  const page = await connect(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  const tab = {
    send: page.send,
    eval: async (expression) => (await page.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result.result.value,
    goto: async (url) => {
      await page.send('Page.navigate', { url });
      // wait for the new page: right after navigate, the old one can still answer "complete"
      // a deck adds #1 to its address itself
      const loaded = `[${JSON.stringify(url)}, ${JSON.stringify(url + '#1')}].includes(location.href) && document.readyState === 'complete'`;
      for (let i = 0; i < 200 && !(await tab.eval(loaded)); i++) await new Promise((r) => setTimeout(r, 50));
      await new Promise((r) => setTimeout(r, 300)); // let page scripts (tabs, mermaid) settle
    },
  };
  const close = async () => {
    page.close();
    await Promise.race([browser.send('Browser.close'), new Promise((r) => setTimeout(r, 3000))]);
    browser.close();
    // give Chrome and its helper processes time to exit before removing the profile
    const timeout = new Promise((r) => setTimeout(() => r('timeout'), 5000));
    if ((await Promise.race([exited, timeout])) === 'timeout') { proc.kill(); await exited; }
    rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 });
  };
  return { tab, close };
}
