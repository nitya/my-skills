// Helpers for pre-render hooks (declared in social.config.json "hooks"). A hook is any command; it runs in
// the social/ folder with SOCIAL_DIR, REPO_ROOT, WORK_DIR and SOCIAL_ENGINE set. From a Node hook:
//
//   const { screenshot, serve } = await import(`${process.env.SOCIAL_ENGINE}/hooks-api.mjs`);
//   await screenshot({ file: 'examples/site/index.html', out: '.work/shots/site.png' });
//
// Hooks must not call models or paid APIs. Write their outputs under .work/ so git ignores them.
import { createServer } from 'node:http';
import { mkdir, readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, extname, join, normalize, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const TYPES = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg' };

// Serve a folder of static files on a random local port. Returns { url, close }.
export async function serve(dir) {
  const root = resolve(process.env.REPO_ROOT || '.', dir);
  const server = createServer(async (req, res) => {
    const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[\\/])+/, '');
    let file = join(root, path);
    try { if ((await stat(file)).isDirectory()) file = join(file, 'index.html'); } catch { file = `${file}.html`; }
    try { res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }); res.end(await readFile(file)); } catch { res.writeHead(404); res.end('not found'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, close: () => server.close() };
}

// Screenshot a local HTML file (repo-relative `file`) or a `url`. `out` is relative to the social/ folder.
export async function screenshot({ file, url, out, width = 1280, height = 800, scale = 1.5, fullPage = false }) {
  const { chromium } = require('playwright');
  const target = resolve(process.env.SOCIAL_DIR || '.', out);
  await mkdir(dirname(target), { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: scale });
    await page.goto(url || pathToFileURL(resolve(process.env.REPO_ROOT || '.', file)).href, { waitUntil: 'load' });
    await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode().catch(() => {}))));
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: target, fullPage });
    console.log(`   📸 ${out}`);
  } finally { await browser.close(); }
}
