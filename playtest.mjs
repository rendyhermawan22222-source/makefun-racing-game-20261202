// Live playtest: drives the real game in headless Chromium via CDP.
// 1. ?drive=1 autopilot race on track 0: countdown -> racing -> finish -> results.
// 2. Plain load: press Enter on the title, hold ArrowUp, check the cart moves.
import { execFile } from 'node:child_process';

const CHROME = '/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome';
const PORT = Number(process.argv[2] ?? 8123);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getJson(path) {
  for (let i = 0; i < 50; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:9223${path}`);
      if (res.ok) return await res.json();
    } catch { /* not up yet */ }
    await sleep(200);
  }
  throw new Error('CDP not reachable');
}

const chrome = execFile(CHROME, [
  '--headless=new', '--no-sandbox', '--disable-gpu', '--hide-scrollbars',
  '--force-device-scale-factor=1', '--window-size=1280,480',
  '--remote-debugging-port=9223', '--user-data-dir=/tmp/runlantern-playtest-profile',
  'about:blank',
], () => {});

try {
  const targets = await getJson('/json');
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  let id = 0;
  const pending = new Map();
  const events = [];
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id !== undefined && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    else if (msg.method) events.push(msg);
  };
  const send = (method, params = {}) => new Promise((resolve) => {
    const mid = ++id; pending.set(mid, resolve);
    ws.send(JSON.stringify({ id: mid, method, params }));
  });
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 480, deviceScaleFactor: 1, mobile: false });
  const evalJs = async (expr) => {
    const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
    return r?.result?.result?.value;
  };

  // --- Test 1: autopilot plays a whole race ---
  await send('Page.navigate', { url: `http://localhost:${PORT}/?drive=1&track=0&seed=42` });
  await sleep(1500);
  let state = await evalJs('window.__race');
  console.log('t+1.5s:', JSON.stringify(state));
  const seen = new Set();
  let lastState = state;
  for (let i = 0; i < 120; i += 1) {
    await sleep(1000);
    state = await evalJs('window.__race');
    if (!state) { console.log('NO __race!'); break; }
    const key = `${state.screen}/${state.phase}/lap${state.lap}`;
    if (!seen.has(key)) { seen.add(key); console.log(`t+${(i + 2.5).toFixed(0)}s:`, JSON.stringify(state)); }
    lastState = state;
    if (state.screen === 'results') break;
  }
  const errors1 = events.filter((e) => e.method === 'Runtime.exceptionThrown');
  console.log('test1 errors:', errors1.length, errors1.slice(0, 2).map((e) => JSON.stringify(e.params).slice(0, 300)));
  console.log('test1 final:', JSON.stringify(lastState));
  console.log('test1 PASS:', lastState && lastState.screen === 'results' && lastState.finished === true && lastState.lap >= 3 ? 'YES' : 'NO');

  // --- Test 2: keyboard drives the cart ---
  events.length = 0;
  await send('Page.navigate', { url: `http://localhost:${PORT}/` });
  await sleep(1200);
  console.log('test2 title:', JSON.stringify(await evalJs('window.__race')));
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await sleep(500);
  console.log('test2 after Enter:', JSON.stringify(await evalJs('window.__race')));
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 });
  await sleep(4000);
  const mid = await evalJs('window.__race');
  console.log('test2 after 4s throttle:', JSON.stringify(mid));
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 });
  // Pause with P, check the screen changes.
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'p', code: 'KeyP', windowsVirtualKeyCode: 80 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'p', code: 'KeyP', windowsVirtualKeyCode: 80 });
  await sleep(400);
  console.log('test2 after P:', JSON.stringify(await evalJs('window.__race')));
  const errors2 = events.filter((e) => e.method === 'Runtime.exceptionThrown');
  console.log('test2 errors:', errors2.length);
  console.log('test2 PASS:', mid && mid.speed > 50 && mid.raceTime > 0 ? 'YES' : 'NO');
  ws.close();
} finally {
  chrome.kill();
}
