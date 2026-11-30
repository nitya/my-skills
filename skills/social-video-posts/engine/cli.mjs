#!/usr/bin/env node
// social-video-posts: turn a repo's saved notebook outputs and files into themed MP4 social posts.
//
//   node <skill>/engine/cli.mjs <command> [--project <repo>/social] [options]
//
// Commands
//   doctor              check Node, ffmpeg/ffprobe, Playwright + Chromium, Ajv and fonts
//   setup               install engine dependencies (in the skill folder), Chromium, and every theme's OFL fonts
//   init                scaffold <repo>/social (config, posts/, captions/, .gitignore). Never overwrites
//   scan                list notebooks with saved outputs (ready-to-paste nb: references) and image assets
//   themes              list built-in themes
//   extract             resolve every reference in posts/ (decode notebook media into .work/), report problems
//   check               validate posts, verbatim checks and layout checks, without rendering video
//   still               PNG stills at --at <seconds>[,<seconds>…] into output/stills/
//   render              render MP4s (runs pre-render hooks first), then the index
//   index               probe MP4s and write output/index.html and output/SUMMARY.md
//   all                 extract, render, index
//
// Options
//   --project <dir>     the social/ folder (default ./social)
//   --post <id,...>     only posts whose file name contains one of these
//   --theme <name|path> override the theme for this run
//   --layout h|v|both   landscape, vertical or both (default both); --vertical is the same as --layout both
//   --jobs <n>          parallel renders (default 3)   --fps <n> (default 30)
//   --no-hooks          skip pre-render hooks
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises';
import { execFileSync, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { basename, join, relative, resolve } from 'node:path';
import { ENGINE, SKILL } from './lib/paths.mjs';
import { FFMPEG, FFPROBE, has } from './lib/media.mjs';
import { CACHE, FONT_CACHE, fetchFonts, listThemes, loadTheme, missingFonts } from './lib/theme.mjs';
import { loadProject } from './lib/project.mjs';

const argv = process.argv.slice(2);
const command = argv[0] && !argv[0].startsWith('--') ? argv.shift() : 'help';
const opts = {};
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (!a.startsWith('--')) continue;
  const key = a.slice(2).replace(/-([a-z])/g, (_, c) => c.toUpperCase());
  if (key.startsWith('no')) { opts[key[2].toLowerCase() + key.slice(3)] = false; continue; }
  const next = argv[i + 1];
  if (next == null || next.startsWith('--')) opts[key] = true; else { opts[key] = next; i++; }
}
if (opts.vertical === true && !opts.layout) opts.layout = 'both';
const require = createRequire(join(ENGINE, 'package.json'));

async function hooks(project, when = 'pre-render') {
  for (const hook of (project.config.hooks || []).filter((h) => (h.when || 'pre-render') === when)) {
    console.log(`🪝 ${hook.name}: ${hook.run}`);
    const r = spawnSync(hook.run, {
      cwd: project.social, shell: true, stdio: 'inherit',
      env: { ...process.env, SOCIAL_DIR: project.social, REPO_ROOT: project.repo, WORK_DIR: project.work, SOCIAL_ENGINE: ENGINE, NODE_PATH: join(ENGINE, 'node_modules') },
    });
    if (r.status !== 0) throw new Error(`hook "${hook.name}" failed (exit ${r.status})`);
    for (const out of hook.outputs || []) if (!existsSync(resolve(project.social, out))) throw new Error(`hook "${hook.name}" did not write ${out}`);
  }
}

async function walk(dir, root, skip, out = []) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const p = join(dir, e.name); const rel = relative(root, p);
    if ((e.name.startsWith('.') && e.name !== '.github') || ['node_modules', 'venv', '__pycache__', 'dist', 'build', 'output'].includes(e.name) || skip.some((s) => rel === s || rel.startsWith(s + '/'))) continue;
    if (e.isDirectory()) await walk(p, root, skip, out); else out.push(rel);
  }
  return out;
}

const commands = {
  async doctor() {
    let bad = 0;
    const ok = (good, label, fix) => { console.log(`${good ? '✅' : '❌'} ${label}${good || !fix ? '' : `\n   → ${fix}`}`); if (!good) bad++; };
    const major = Number(process.versions.node.split('.')[0]);
    ok(major >= 20, `Node.js ${process.versions.node} (need 20+)`, 'Install Node.js 20 or later');
    ok(has(FFMPEG), `ffmpeg (${FFMPEG})`, 'Install ffmpeg (brew install ffmpeg / apt install ffmpeg) or set FFMPEG');
    ok(has(FFPROBE), `ffprobe (${FFPROBE})`, 'Comes with ffmpeg; or set FFPROBE');
    let pw = null; try { pw = require('playwright'); } catch {}
    ok(!!pw, 'Playwright (engine/node_modules)', `cd ${ENGINE} && npm install   (or: node ${join(ENGINE, 'cli.mjs')} setup)`);
    if (pw) { let exe = ''; try { exe = pw.chromium.executablePath(); } catch {} ok(exe && existsSync(exe), 'Chromium for Playwright', `cd ${ENGINE} && npx playwright install chromium`); }
    let ajv = false; try { require('ajv'); ajv = true; } catch {}
    ok(ajv, 'Ajv (schema validation)', `cd ${ENGINE} && npm install`);
    console.log(`ℹ️  font cache: ${FONT_CACHE}`);
    const names = opts.theme ? [opts.theme] : await listThemes();
    for (const name of names) {
      try {
        const theme = await loadTheme({ social: process.cwd(), config: {} }, name);
        const lost = missingFonts(theme);
        console.log(`${lost.length ? '⚠️ ' : '✅'} theme ${name}: fonts ${lost.length ? `missing ${lost.join(', ')} (run setup; fallbacks work)` : 'ready'}`);
      } catch (e) { ok(false, `theme ${name}: ${e.message}`); }
    }
    if (opts.project) { try { const p = await loadProject(opts.project); console.log(`✅ project ${p.social} (repo ${p.repo}, theme ${p.config.theme || 'neutral'})`); } catch (e) { ok(false, e.message); } }
    return bad;
  },

  async setup() {
    if (!existsSync(join(ENGINE, 'node_modules', 'playwright'))) {
      console.log('📦 npm install (engine dependencies, in the skill folder)');
      execFileSync('npm', ['install', '--no-audit', '--no-fund', '--loglevel=error'], { cwd: ENGINE, stdio: 'inherit' });
    }
    console.log('🌐 Playwright Chromium');
    execFileSync(process.execPath, [join(ENGINE, 'node_modules', 'playwright', 'cli.js'), 'install', 'chromium'], { cwd: ENGINE, stdio: 'inherit' });
    console.log(`🔤 OFL fonts into ${FONT_CACHE}`);
    for (const name of opts.theme ? [opts.theme] : await listThemes()) {
      const theme = await loadTheme({ social: process.cwd(), config: {} }, name);
      await fetchFonts(theme);
    }
    return commands.doctor();
  },

  async themes() {
    for (const name of await listThemes()) {
      const t = JSON.parse(await readFile(join(SKILL, 'themes', `${name}.json`), 'utf8'));
      console.log(`${name.padEnd(10)} ${t.label || ''}${t.inspiredBy ? ` · ${t.inspiredBy}` : ''}`);
    }
  },

  async init() {
    const social = resolve(opts.project || 'social');
    const repo = resolve(social, '..');
    await mkdir(join(social, 'posts'), { recursive: true });
    await mkdir(join(social, 'captions'), { recursive: true });
    let link = opts.link;
    if (!link) {
      try {
        const url = execFileSync('git', ['-C', repo, 'remote', 'get-url', 'origin'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
        link = url.replace(/^git@github\.com:/, 'https://github.com/').replace(/\.git$/, '');
      } catch {}
    }
    const files = {
      'social.config.json': JSON.stringify({
        $schema: relative(social, join(SKILL, 'schemas', 'config.schema.json')),
        title: opts.title || `${basename(repo)} · social posts`, language: opts.language || 'en-US', repo: '..', link: link || '', theme: opts.theme || 'neutral',
        footer: (opts.footer || basename(repo)).toUpperCase(), notice: 'From our saved run. Results vary.',
        render: { fps: 30, layout: 'both', jobs: 3 }, hooks: [],
      }, null, 2) + '\n',
      '.gitignore': '# Generated locally by the social-video-posts engine\noutput/\n.work/\n',
      'README.md': `# Social posts\n\nShort MP4 posts made from saved outputs in this repo, with the [social-video-posts](https://github.com/nitya/my-skills/tree/main/skills/social-video-posts) skill. Nothing here calls a model.\n\n- \`posts/*.json\`: one file per post (see the skill's \`schemas/post.schema.json\`)\n- \`captions/*.md\`: LinkedIn and X/Bluesky copy, alt text and hashtags\n- \`theme.json\` (optional): overrides on top of the theme in \`social.config.json\`\n\n\`\`\`bash\nnode <skill>/engine/cli.mjs all --project social   # render, check, write output/index.html\n\`\`\`\n\n\`output/\` and \`.work/\` are generated and ignored by git.\n`,
    };
    for (const [name, text] of Object.entries(files)) {
      const target = join(social, name);
      if (existsSync(target)) { console.log(`·  ${relative(process.cwd(), target)} (exists, kept)`); continue; }
      await writeFile(target, text); console.log(`✓  ${relative(process.cwd(), target)}`);
    }
    console.log(`Next: node ${relative(process.cwd(), join(ENGINE, 'cli.mjs'))} scan --project ${relative(process.cwd(), social) || '.'}`);
  },

  async scan() {
    const project = await loadProject(opts.project);
    const skip = [relative(project.repo, project.social), ...(project.config.scan?.exclude || [])];
    const all = await walk(project.repo, project.repo, skip);
    const notebooks = all.filter((f) => f.endsWith('.ipynb')).sort();
    const report = [];
    for (const nb of notebooks) {
      let cells;
      try { cells = await project.sources.scanNotebook(nb); } catch (e) { console.warn(`⚠️ ${nb}: ${e.message}`); continue; }
      const withOut = cells.filter((c) => c.printed || c.image || c.audio || c.video);
      report.push({ notebook: nb, cells: cells.length, code: cells.filter((c) => c.type === 'code').length, withOutputs: withOut.length, items: withOut });
      console.log(`\n📓 ${nb} · ${cells.length} cells · ${withOut.length} with saved outputs`);
      for (const c of withOut) {
        const bits = [c.printed && `${c.printed} printed`, c.image && `${c.image} image`, c.audio && `${c.audio} audio`, c.video && `${c.video} video`].filter(Boolean).join(', ');
        console.log(`   nb:${nb}#cell-${c.cell}  ${String(c.lines).padStart(3)} lines · ${bits}\n      ${c.first.slice(0, 90)}${c.sample ? `\n      → ${c.sample.slice(0, 90)}` : ''}`);
      }
    }
    const media = all.filter((f) => /\.(png|jpe?g|webp|svg|gif|mp3|wav|mp4)$/i.test(f));
    console.log(`\n🖼️  ${media.length} media files in the repo (asset: candidates; also look here for theme cues)`);
    for (const f of media.slice(0, Number(opts.limit || 60))) console.log(`   asset:${f}`);
    await mkdir(project.work, { recursive: true });
    await writeFile(join(project.work, 'scan.json'), JSON.stringify({ notebooks: report, media }, null, 1));
    console.log(`\nSaved: ${join(project.work, 'scan.json')}`);
  },

  async extract() {
    const project = await loadProject(opts.project);
    const { prepare } = await import('./lib/render.mjs');
    const { posts } = await prepare(project, opts);
    await mkdir(join(project.work, 'resolved'), { recursive: true });
    for (const { post, audio, warnings } of posts) {
      await writeFile(join(project.work, 'resolved', `${post.id}.json`), JSON.stringify({ post, audio: Object.fromEntries(Object.entries(audio).map(([k, v]) => [k, { duration: v.duration, speech: v.speech }])) }, null, 1));
      console.log(`${warnings.length ? '⚠️ ' : '✓ '} ${post.id} · ${post.beats.length} beat(s) · ${post.results?.length || 0} result(s)${post.audio ? ' · audio' : ''}`);
      for (const w of warnings) console.warn(`   ⚠️ ${w}`);
    }
    console.log(`Resolved posts and decoded media in ${project.work}`);
  },

  async check() { const project = await loadProject(opts.project); const { render } = await import('./lib/render.mjs'); return render(project, { ...opts, checkOnly: true }); },

  async still() {
    const project = await loadProject(opts.project); const { render } = await import('./lib/render.mjs');
    return render(project, { ...opts, still: opts.at || opts.still || 10 });
  },

  async render() {
    const project = await loadProject(opts.project);
    if (opts.hooks !== false) await hooks(project);
    const { render } = await import('./lib/render.mjs');
    const failed = await render(project, opts);
    const { buildIndex } = await import('./lib/index.mjs');
    if (!opts.still) await buildIndex(project, opts);
    return failed;
  },

  async index() { const project = await loadProject(opts.project); const { buildIndex } = await import('./lib/index.mjs'); return buildIndex(project, opts); },

  async hooks() { await hooks(await loadProject(opts.project)); },

  async all() { await commands.extract(); return commands.render(); },

  help() {
    const text = readFileSync(join(ENGINE, 'cli.mjs'), 'utf8');
    console.log(text.split('\n').filter((l) => l.startsWith('//')).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
    console.log(`\nSkill: ${SKILL}\nCache: ${CACHE}`);
  },
};

if (!commands[command]) { console.error(`Unknown command "${command}". Try: node ${join(ENGINE, 'cli.mjs')} help`); process.exit(2); }
try {
  const code = await commands[command]();
  process.exit(typeof code === 'number' && code > 0 ? 1 : 0);
} catch (e) {
  console.error(`❌ ${e.message}`);
  if (process.env.DEBUG) console.error(e.stack);
  process.exit(1);
}
