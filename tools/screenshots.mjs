// Regenerates screenshots/ from the current dashboard, so the images the dossier ships cannot go
// stale against the page they claim to show.
//
//   node tools/screenshots.mjs --input ../input/snapshot.json
//   node tools/screenshots.mjs --from out            # reuse a build instead of rebuilding
//
// It builds the entry the way main.ts does (into a temporary directory), serves that directory from
// 127.0.0.1, and drives Chromium through the three views the gate asks for: the ranked board, a
// protocol's detail view with its farm plan, and a filtered board. The PNGs overwrite
// screenshots/1-board.png, 2-detail.png and 3-filtered.png in place.
//
// The images are 1440x1120 full-colour PNGs: the largest a screenshot may be (long side at most 1440,
// short side at least 800), which keeps the type readable for the judge and every file far inside the
// 512 KiB cap. The two optional packages are needed only by this script, never by main.ts:
//
//   npm install --no-save playwright sharp
//   npx playwright install chromium
//
// Without `playwright` it refuses with that instruction; `sharp` is used only with --palette, to cut
// each image to an 8-colour palette (about 20-30 KB, for a thumbnail or a very small dossier).
//
// Flags: --input <snapshot.json|dir>  the sealed snapshot to build from (default /input)
//        --from <dir>                 use an existing build instead of running main.ts
//        --out <dir>                  where the PNGs go (default screenshots/)
//        --palette                    write 8-colour palette PNGs instead of full colour
//        --keep                       leave the temporary build in place and print its path
//        --port <n>                   serve on a fixed port instead of a free one

import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('..', import.meta.url));
const VIEWPORT = { width: 1440, height: 1120 };
const PNG_CAP = 512 * 1024;
const NAMES = ['1-board.png', '2-detail.png', '3-filtered.png'];
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.png': 'image/png' };

// --name <value> out of the arguments, or the fallback.
function arg(name, fallback) {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1];
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const flag = (name) => process.argv.includes(`--${name}`);

// A build directory: the one given by --from, or main.ts's own output in a fresh temporary directory.
function build() {
  const from = arg('from', null);
  if (from !== null) {
    const dir = resolve(from);
    if (!existsSync(join(dir, 'dashboard', 'index.html'))) {
      process.stderr.write(`screenshots: ${dir} holds no dashboard/index.html: pass --from a directory main.ts wrote\n`);
      process.exit(2);
    }
    return { dir, temp: null };
  }
  const dir = mkdtempSync(join(tmpdir(), 'radar-shots-'));
  const input = arg('input', '/input');
  // main.ts run to completion, its own output passed through, so a build error is the one on screen.
  const built = spawnSync(process.execPath, [join(here, 'main.ts'), '--input', input], { stdio: 'inherit', env: { ...process.env, MAKEFUN_OUTPUT_DIR: dir } });
  if (built.status !== 0) {
    process.stderr.write(`screenshots: main.ts exited ${String(built.status ?? built.signal)}: fix the build before capturing it\n`);
    process.exit(built.status ?? 1);
  }
  return { dir, temp: dir };
}

// The static server the page is read from: one directory, no directory listing, no network beyond
// this loopback port.
function serve(dir) {
  const server = createServer((request, response) => {
    try {
      const path = decodeURIComponent((request.url ?? '/').split('?')[0]);
      const file = join(dir, path === '/' ? 'index.html' : path);
      // Nothing outside the build directory: `..` in a request is not a file this server has.
      if (!file.startsWith(`${dir}/`)) throw new Error('outside the build');
      if (!statSync(file).isFile()) throw new Error('not a file');
      const body = readFileSync(file);
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      response.end(body);
      return;
    } catch {
      response.writeHead(404).end('not found');
      return;
    }
  });

  const port = Number(arg('port', '0'));
  return new Promise((keep, fail) => {
    server.once('error', fail);
    server.listen(port, '127.0.0.1', () => keep({ server, port: server.address().port }));
  });
}

// Chromium, or a message naming the one install that is missing.
async function browser() {
  let playwright;
  try {
    playwright = await import('playwright');
  } catch {
    process.stderr.write('screenshots: playwright is not installed: run `npm install --no-save playwright` and `npx playwright install chromium`\n');
    process.exitCode = 3;
    return null;
  }
  try {
    return await playwright.chromium.launch();
  } catch (err) {
    process.stderr.write(`screenshots: chromium did not start: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}\n`);
    process.exitCode = 3;
    return null;
  }
}

// With --palette and Sharp installed: eight colours, no dither, a fraction of the bytes.
async function quantise(png) {
  if (!flag('palette')) return png;
  let sharp;
  try {
    sharp = (await import('sharp')).default;
  } catch {
    process.stderr.write('screenshots: --palette needs sharp: run `npm install --no-save sharp`, writing full colour instead\n');
    return png;
  }
  return sharp(png).png({ palette: true, colours: 8, dither: 0, compressionLevel: 9, effort: 10 }).toBuffer();
}

// The PNG's width and height out of its IHDR, or null when it is not a whole PNG.
function pngSize(png) {
  const magic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (png.length < 24 || !magic.every((b, i) => png[i] === b) || png.toString('ascii', 12, 16) !== 'IHDR') return null;
  return { width: png.readUInt32BE(16), height: png.readUInt32BE(20) };
}

const { dir, temp } = build();
const { server, port } = await serve(dir);
const origin = `http://127.0.0.1:${port}`;

let started = null;
try {
  started = await browser();
  if (started === null) throw new Error('no browser');
  const context = await started.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 });
  const page = await context.newPage();
  const console_errors = [];
  page.on('pageerror', (err) => console_errors.push(err.message));
  page.on('console', (message) => {
    if (message.type() === 'error') console_errors.push(message.text());
  });

  const shot = async (name) => {
    const png = await page.screenshot({ type: 'png' });
    const out = resolve(arg('out', join(here, 'screenshots')), name);
    writeFileSync(out, await quantise(png));
    const size = pngSize(readFileSync(out));
    const bytes = statSync(out).size;
    const ok = size !== null && size.width === VIEWPORT.width && size.height === VIEWPORT.height && bytes <= PNG_CAP;
    process.stdout.write(`screenshots: ${name} ${size === null ? 'not a PNG' : `${size.width}x${size.height}`}, ${bytes} bytes ${ok ? '' : `(FAILS: needs ${VIEWPORT.width}x${VIEWPORT.height} and at most ${PNG_CAP} bytes)`}\n`);
    if (!ok) process.exitCode = 1;
    return out;
  };

  // The board: the ranked table, loaded and settled.
  await page.goto(`${origin}/dashboard/index.html`, { waitUntil: 'load' });
  await page.waitForFunction(() => document.querySelectorAll('table tbody tr').length > 1, null, { timeout: 15000 });
  await shot(NAMES[0]);

  // The detail view: the top row's own factors and its farm plan, in the dialog.
  await page.click('table tbody tr');
  await page.waitForSelector('dialog[open]', { timeout: 5000 });
  await page.waitForFunction(() => document.querySelectorAll('dialog[open] .steps li').length >= 3, null, { timeout: 5000 });
  await shot(NAMES[1]);

  // The filtered board: the dialog closed, one search term narrowing the table.
  await page.click('dialog[open] .close');
  await page.fill('input[type="search"]', 'solana');
  await page.waitForFunction(() => document.querySelectorAll('table tbody tr').length > 0 && document.querySelectorAll('table tbody tr').length < 40, null, { timeout: 5000 });
  await shot(NAMES[2]);

  if (console_errors.length > 0) {
    process.stderr.write(`screenshots: the page reported ${console_errors.length} error${console_errors.length === 1 ? '' : 's'}: ${console_errors.slice(0, 3).join('; ')}\n`);
    process.exitCode = 1;
  }
} catch (err) {
  // A missing playwright or chromium has already said so and set the exit code; anything else is new.
  if (process.exitCode !== 3) {
    process.stderr.write(`screenshots: ${err instanceof Error ? err.message.split('\n')[0] : String(err)}\n`);
    process.exitCode = 1;
  }
} finally {
  if (started !== null) await started.close();
  server.close();
  if (temp !== null && !flag('keep')) rmSync(temp, { recursive: true, force: true });
  else if (temp !== null) process.stdout.write(`screenshots: build kept at ${temp}\n`);
}
