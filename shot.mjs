// Screenshot driver: launches headless Chromium with CDP, navigates to each
// ?shot= URL, waits for window.__shotReady, captures a JPEG. Usage:
//   node shot.mjs <port> <outdir>   (reads shots.json beside this file)
import { execFile } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const PORT = Number(process.argv[2] ?? 8123);
const OUT = process.argv[3] ?? 'screenshots';
const shots = JSON.parse(readFileSync(new URL('./shots.json', import.meta.url), 'utf8'));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(path) {
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:9222${path}`);
      if (res.ok) return await res.json();
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('CDP not reachable');
}

const chrome = execFile(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--force-device-scale-factor=1', '--window-size=1280,480',
  '--remote-debugging-port=9222', '--user-data-dir=/tmp/runlantern-chrome-profile',
  'about:blank',
], () => {});

try {
  const targets = await getJson('/json');
  const page = targets.find((t) => t.type === 'page');
  if (!page) throw new Error('no page target');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id !== undefined && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method) events.push(msg);
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const mid = ++id;
    pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 480, deviceScaleFactor: 1, mobile: false });

  for (const shot of shots) {
    events.length = 0;
    await send('Page.navigate', { url: `http://localhost:${PORT}/${shot.query}` });
    // Wait for the staged scene to paint (window.__shotReady) or 20 s.
    let ready = false;
    for (let i = 0; i < 100; i += 1) {
      await sleep(200);
      const r = await send('Runtime.evaluate', { expression: 'window.__shotReady === true', returnByValue: true });
      if (r?.result?.result?.value === true) { ready = true; break; }
    }
    const errors = events.filter((e) => e.method === 'Runtime.exceptionThrown' || (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error'));
    const shot2 = await send('Page.captureScreenshot', { format: 'jpeg', quality: 85 });
    const data = shot2?.result?.data;
    if (!data) throw new Error(`no screenshot data for ${shot.name}`);
    writeFileSync(`${OUT}/${shot.name}`, Buffer.from(data, 'base64'));
    console.log(`${shot.name}: ready=${ready} errors=${errors.length} bytes=${Buffer.from(data, 'base64').length}`);
    for (const e of errors.slice(0, 3)) console.log('  ERR', JSON.stringify(e.params).slice(0, 400));
  }
  ws.close();
} finally {
  chrome.kill();
}
