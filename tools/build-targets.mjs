// Renders both card faces from /card/?face=… to PNG and compiles them into
// the MindAR image-target file the AR mode loads (public/targets/card.mind).
//   node tools/build-targets.mjs        (needs Google Chrome installed)
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { extname, join, normalize } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../public/', import.meta.url));
const PORT = 5179;
const DEBUG_PORT = 9229;
const SIZE = { width: 1020, height: 612 }; // 3× the 340×204 design = 90×54 mm
const CHROME =
  process.env.CHROME_PATH ??
  (process.platform === 'win32'
    ? 'C:/Program Files/Google/Chrome/Application/chrome.exe'
    : process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : 'google-chrome');

const COMPILE_PAGE = `<!doctype html><meta charset="utf-8"><script type="module">
import { Compiler } from '/assets/mindar-image.prod-BKKAPGWV.js';
const load = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
window.compile = async () => {
  const images = await Promise.all(['/card/card-front.png', '/card/card-back.png'].map(load));
  const compiler = new Compiler();
  await compiler.compileImageTargets(images, (p) => console.log('progress ' + p.toFixed(0) + '%'));
  const data = compiler.exportData();
  let s = '';
  for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(s);
};
window.ready = true;
</script>`;

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/__compile.html') return res.writeHead(200, { 'content-type': 'text/html' }).end(COMPILE_PAGE);
  try {
    let file = normalize(join(ROOT, path));
    if (!file.startsWith(normalize(ROOT))) throw new Error('outside root');
    if (path.endsWith('/')) file = join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(PORT);

const profile = join(tmpdir(), `card-targets-${Date.now()}`);
const chrome = spawn(CHROME, ['--headless=new', '--hide-scrollbars', `--remote-debugging-port=${DEBUG_PORT}`, `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });

async function cdpTarget() {
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('Chrome did not start');
}

const ws = new WebSocket(await cdpTarget());
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 0;
const pending = new Map();
ws.addEventListener('message', (e) => {
  const msg = JSON.parse(e.data);
  if (msg.method === 'Runtime.consoleAPICalled') console.log('  [page]', msg.params.args.map((a) => a.value ?? a.description).join(' '));
  if (msg.method === 'Runtime.exceptionThrown') console.log('  [page error]', msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
  if (msg.id && pending.has(msg.id)) {
    pending.get(msg.id)(msg);
    pending.delete(msg.id);
  }
});
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, (m) => (m.error ? reject(new Error(`${method}: ${m.error.message}`)) : resolve(m.result)));
    ws.send(JSON.stringify({ id, method, params }));
  });
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
  return r.result.value;
};
const open = async (url, ready) => {
  await send('Page.navigate', { url: `http://127.0.0.1:${PORT}${url}` });
  for (let i = 0; i < 100; i++) {
    if (await evaluate(ready).catch(() => false)) return;
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`timed out loading ${url}`);
};

try {
  await send('Page.enable');
  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { ...SIZE, deviceScaleFactor: 1, mobile: false });
  for (const face of ['front', 'back']) {
    await open(`/card/?face=${face}`, `document.readyState === 'complete'`);
    await evaluate(`document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 500)))`);
    const { data } = await send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, ...SIZE, scale: 1 } });
    await writeFile(join(ROOT, `card/card-${face}.png`), Buffer.from(data, 'base64'));
    console.log(`card/card-${face}.png`);
  }
  await open('/__compile.html', 'window.ready === true');
  console.log('compiling image targets…');
  const mind = await evaluate('window.compile()');
  await mkdir(join(ROOT, 'targets'), { recursive: true });
  await writeFile(join(ROOT, 'targets/card.mind'), Buffer.from(mind, 'base64'));
  console.log('targets/card.mind');
} finally {
  ws.close();
  chrome.kill();
  server.close();
  await rm(profile, { recursive: true, force: true }).catch(() => {});
}
