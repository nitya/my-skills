// Render posts to MP4: Playwright captures the template frame by frame, ffmpeg encodes H.264 (yuv420p)
// and muxes any saved audio. Also writes contact sheets and .work/report.json for the index.
import { mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import { TEMPLATE } from './paths.mjs';
import { FFMPEG, run } from './media.mjs';
import { loadTheme, themeCss, themeMotion, missingFonts } from './theme.mjs';
import { postFiles, readPost, resolvePost } from './project.mjs';

const require = createRequire(import.meta.url);
const SIZES = { h: [1920, 1080], v: [1080, 1920] };

export async function chromium() {
  try { return require('playwright').chromium; } catch {
    throw new Error('Playwright is not installed for the engine. Run `node <skill>/engine/cli.mjs setup` first.');
  }
}

export async function prepare(project, opts) {
  const theme = await loadTheme(project, opts.theme);
  const motion = themeMotion(theme);
  const css = themeCss(theme);
  const lost = missingFonts(theme);
  if (lost.length) console.warn(`   ⚠️ fonts not downloaded (${lost.join(', ')}). Run \`setup\`; fallbacks will be used.`);
  const files = await postFiles(project, opts.post);
  if (!files.length) throw new Error(opts.post ? `No post in posts/ matches "${opts.post}"` : 'No posts in posts/ yet.');
  const posts = [];
  for (const f of files) {
    const raw = await readPost(project, f);
    try { posts.push({ file: f, ...(await resolvePost(project, raw, theme, motion)) }); } catch (e) { throw new Error(`posts/${f}: ${e.message}`); }
  }
  return { theme, motion, css, posts };
}

async function openPage(browser, css, data) {
  const [width, height] = SIZES[data.layout];
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(pathToFileURL(join(TEMPLATE, 'index.html')).href);
  await page.addStyleTag({ content: css });
  await page.evaluate((lang) => { document.documentElement.lang = lang; }, data.language);
  const problems = await page.evaluate((d) => window.setup(d), data);
  if (errors.length) throw new Error(`template error: ${errors.join('; ')}`);
  return { page, problems };
}

const layoutsFor = (post, opts, config) => {
  const want = opts.layout || (opts.vertical ? 'both' : null) || config.render?.layout || 'both';
  const all = { h: ['h'], v: ['v'], both: ['h', 'v'] }[want];
  if (!all) throw new Error(`--layout must be h, v or both (got ${want})`);
  return all.filter((l) => !post.layouts || post.layouts.includes(l));
};

export async function render(project, opts = {}) {
  const { css, motion, theme, posts } = await prepare(project, opts);
  const fps = Number(opts.fps || project.config.render?.fps || 30);
  const jobs = Number(opts.jobs || project.config.render?.jobs || 3);
  const crf = String(project.config.render?.crf ?? 18);
  const still = opts.still != null ? String(opts.still).split(',').map(Number) : null;
  const checkOnly = !!opts.checkOnly;
  const report = existsSync(join(project.work, 'report.json')) ? JSON.parse(await readFile(join(project.work, 'report.json'), 'utf8')) : {};
  await mkdir(project.out, { recursive: true });

  const browser = await (await chromium()).launch();
  const queue = posts.flatMap((p) => layoutsFor(p.post, opts, project.config).map((l) => [p, l]));
  for (const p of posts) report[p.post.id] = { theme: theme.name, warnings: p.warnings, layout: {} };
  for (const p of posts) for (const w of p.warnings) console.warn(`   ⚠️ ${p.post.id}: ${w}`);
  let failures = 0;

  async function one({ post, audio }, layout) {
    const name = post.id + (layout === 'v' ? '-vertical' : '');
    const { page, problems } = await openPage(browser, css, { post, layout, audio, motion, language: project.config.language || 'en-US' });
    report[post.id].layout[layout] = problems;
    for (const pr of problems) console.warn(`   ⚠️ ${name}: ${pr}`);
    try {
      if (checkOnly) { console.log(`${problems.length ? '⚠️ ' : '✓ '} ${name} · ${problems.length} layout problem(s)`); return; }
      if (still) {
        await mkdir(join(project.out, 'stills'), { recursive: true });
        for (const s of still) {
          await page.evaluate((t) => window.renderAt(t), s);
          const target = join(project.out, 'stills', `${name}-${s}s.png`);
          await page.screenshot({ path: target });
          console.log(`🖼️  ${relative(project.social, target)}`);
        }
        return;
      }
      await mkdir(join(project.work, 'silent'), { recursive: true });
      const silent = join(project.work, 'silent', `${name}.mp4`);
      const frames = Math.round(post.duration * fps);
      await run(FFMPEG, ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
        '-vf', 'scale=in_range=pc:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
        '-c:v', 'libx264', '-preset', 'medium', '-crf', crf, '-pix_fmt', 'yuv420p',
        '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-r', String(fps), '-movflags', '+faststart', silent], {
        input: async (stdin) => {
          for (let i = 0; i < frames; i++) {
            await page.evaluate((t) => window.renderAt(t), i / fps);
            const jpg = await page.screenshot({ type: 'jpeg', quality: 94 });
            if (!stdin.write(jpg)) await new Promise((r) => stdin.once('drain', r));
          }
          stdin.end();
        },
      });
      const target = join(project.out, `${name}.mp4`);
      if (post.audio) {
        const delay = Math.round(post.audio.at * 1000);
        const vol = post.audio.volume ?? 1;
        await run(FFMPEG, ['-y', '-v', 'error', '-i', silent, '-i', post.audio.file,
          '-filter_complex', `[1:a]volume=${vol},adelay=${delay}:all=1,apad,atrim=0:${post.duration},afade=t=out:st=${Math.max(0, post.duration - 0.4)}:d=0.4[a]`,
          '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-shortest', '-movflags', '+faststart', target]);
      } else await copyFile(silent, target);

      await mkdir(join(project.out, 'contact'), { recursive: true });
      const cols = layout === 'v' ? 6 : 4; const rows = layout === 'v' ? 2 : 3;
      const border = (theme.colors.border || '#cccccc').replace('#', '0x').slice(0, 8);
      await run(FFMPEG, ['-y', '-v', 'error', '-i', target, '-vf',
        `fps=${(cols * rows) / post.duration},scale=${layout === 'v' ? 360 : 640}:-1,tile=${cols}x${rows}:padding=8:margin=8:color=${border}`, '-frames:v', '1', join(project.out, 'contact', `${name}.png`)]);
      console.log(`🎬 ${relative(project.social, target)} · ${post.duration}s${post.audio ? ' · with audio' : ''}`);
    } finally { await page.close(); }
  }

  const started = Date.now();
  try {
    await Promise.all(Array.from({ length: Math.min(jobs, queue.length) }, async () => {
      while (queue.length) {
        const [p, layout] = queue.shift();
        try { await one(p, layout); } catch (e) { failures++; console.error(`❌ ${p.post.id} (${layout}): ${e.message}`); }
      }
    }));
  } finally { await browser.close(); }
  await mkdir(project.work, { recursive: true });
  await writeFile(join(project.work, 'report.json'), JSON.stringify(report, null, 1));
  if (!still && !checkOnly) await rm(join(project.work, 'silent'), { recursive: true, force: true });
  console.log(`${failures ? '⚠️' : '✅'} ${still ? 'Stills' : checkOnly ? 'Checks' : 'Render'} done in ${Math.round((Date.now() - started) / 1000)} s${failures ? ` · ${failures} failed` : ''}`);
  return failures;
}
