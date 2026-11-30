// A target project: <repo>/social with social.config.json, posts/*.json and captions/*.md.
import { readFile, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import { validate } from './validate.mjs';
import { Sources, parseRef, verbatimProblems } from '../../sources/index.mjs';
import { analyseAudio, timeCues } from './media.mjs';

export async function loadProject(dir) {
  const social = resolve(dir || 'social');
  const file = join(social, 'social.config.json');
  if (!existsSync(file)) throw new Error(`No social.config.json in ${social}. Run \`init --project ${dir || 'social'}\` first.`);
  let config;
  try { config = JSON.parse(await readFile(file, 'utf8')); } catch (e) { throw new Error(`${file} is not valid JSON: ${e.message}`); }
  validate('config', config, 'social.config.json');
  const repo = resolve(social, config.repo || '..');
  const work = join(social, '.work');
  return { social, repo, config, work, out: join(social, 'output'), sources: new Sources({ repo, work }) };
}

export async function postFiles(project, only) {
  const dir = join(project.social, 'posts');
  if (!existsSync(dir)) return [];
  const files = (await readdir(dir)).filter((f) => f.endsWith('.json')).sort();
  return only ? files.filter((f) => only.split(',').some((o) => f.includes(o))) : files;
}

export async function readPost(project, file) {
  let post;
  try { post = JSON.parse(await readFile(join(project.social, 'posts', file), 'utf8')); } catch (e) { throw new Error(`posts/${file} is not valid JSON: ${e.message}`); }
  validate('post', post, `posts/${file}`);
  if (post.id !== basename(file, '.json')) throw new Error(`posts/${file}: "id" is "${post.id}", but must match the file name ("${basename(file, '.json')}")`);
  return post;
}

const noEmoji = (s) => s.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim();

function costTotal(code) {
  let total = 0; let lineStart = true;
  for (const ch of code) { total += ch === '\n' ? 5 : lineStart && ch === ' ' ? 0.15 : 1; lineStart = ch === '\n' || (lineStart && ch === ' '); }
  return total;
}

// Turn a post's references into concrete text, file URLs and audio data. Returns { post, audio, warnings }.
export async function resolvePost(project, raw, theme, motion) {
  const S = project.sources; const p = structuredClone(raw); const warnings = []; const audio = {}; const files = { audio: {} };
  const d = { ...(theme.defaults || {}), ...Object.fromEntries(['eyebrow', 'footer', 'notice'].filter((k) => project.config[k] != null).map((k) => [k, project.config[k]])) };
  p.eyebrow ??= d.eyebrow || '';
  p.footer ??= d.footer || '';
  if (p.notice === undefined) p.notice = d.notice;
  p.caption ??= `captions/${p.id}.md`;

  const url = async (ref, want = 'image') => pathToFileURL((await S.media(ref, want)).file).href;
  const clip = async (ref) => {
    if (!audio[ref]) {
      const m = await S.media(ref, 'audio');
      audio[ref] = await analyseAudio(m.file, project.work);
      files.audio[ref] = m.file;
    }
    return audio[ref];
  };
  const find = async (from, match, what) => {
    const lines = await S.printed(from);
    const hit = lines.find((l) => l.includes(match));
    if (hit == null) throw new Error(`${what}: no printed line in ${from} contains "${match}"`);
    return noEmoji(hit);
  };

  // Code beats: load or check the code, then time the typing.
  for (const [i, b] of p.beats.entries()) {
    const where = `beat ${i + 1}`;
    if (b.code == null) {
      if (!b.from) throw new Error(`${where}: give "code" or "from"`);
      b.code = (await S.text(b.from)).replace(/\s+$/, '');
    } else if (b.from) {
      const bad = verbatimProblems(b.code, await S.text(b.from), b.edited || []);
      for (const piece of bad) warnings.push(`${where}: not verbatim in ${b.from}: "${piece.slice(0, 90)}"`);
    } else warnings.push(`${where}: no "from", so the code can't be checked against the repo`);
    b.lang ??= /\.ipynb|\.py\b/.test(b.from || '') ? 'python' : 'text';
    const t0 = b.type?.[0] ?? b.at + 0.3;
    const t1 = b.type?.[1] ?? +(t0 + costTotal(b.code) / motion.typingCps).toFixed(2);
    b.type = [t0, t1];
    b.tab ??= 0;
  }

  // Terminal lines: `from` + `match` copies a printed line from the saved output, so numbers are never retyped.
  for (const [i, row] of (p.terminal || []).entries()) {
    if (row.from) {
      let out = await find(row.from, row.match, `terminal line ${i + 1}`);
      for (const cut of row.cut || []) out = out.split(cut).join('').replace(/\s+/g, ' ').trim();
      row.out = out;
    }
  }

  for (const [i, r] of (p.results || []).entries()) {
    const where = `result ${i + 1} (${r.kind})`;
    try {
      if (r.src) r.url = await url(r.src);
      for (const f of r.frames || []) f.url = await url(f.src);
      for (const it of r.items || []) { if (it.src) it.url = await url(it.src); if (it.wave) await clip(it.wave); }
      if (r.kind === 'wave') {
        const c = await clip(r.clip);
        if (r.cueTexts) r.cues = r.cueStarts ? r.cueTexts.map((text, k) => ({ text, start: r.cueStarts[k], end: r.cueStarts[k + 1] ?? c.duration })) : timeCues(c, r.cueTexts);
        if (r.cueFrom) for (const piece of verbatimProblems((r.cueTexts || []).join('\n'), (await S.printed(r.cueFrom)).join('\n') + '\n' + (await S.text(r.cueFrom).catch(() => '')))) warnings.push(`${where}: caption cue not verbatim in ${r.cueFrom}: "${piece.slice(0, 90)}"`);
        else if (r.cueTexts) warnings.push(`${where}: no "cueFrom", so caption cues can't be checked against a saved script or printout`);
      }
      if (r.kind === 'stats') {
        for (const row of r.rows) {
          if (row.from) {
            const line = await find(row.from, row.match, where);
            const m = line.match(new RegExp(row.pattern || '([\\d.]+)\\s*s\\b'));
            if (!m) throw new Error(`${where}: "${line}" has no number matching ${row.pattern || 'N s'}`);
            row.value = Number(m[1]);
          }
        }
      }
      if (r.kind === 'transcript') {
        const re = new RegExp(r.pattern || '^\\[\\s*(?<t>[\\d.]+) s\\] speaker (?<speaker>\\d+): (?<text>.*)$');
        r.lines = (await S.printed(r.from)).map((l) => l.match(re)?.groups).filter(Boolean)
          .map((g) => ({ t: g.t != null ? Number(g.t) : null, speaker: g.speaker ?? '0', text: noEmoji(g.text) })).slice(0, r.max || undefined);
        if (!r.lines.length) throw new Error(`${where}: no printed line in ${r.from} matches ${re}`);
      }
      if (r.kind === 'lines') {
        let lines = r.text ? r.text.split('\n') : await S.printed(r.from);
        if (r.match) { const k = lines.findIndex((l) => l.includes(r.match)); if (k < 0) throw new Error(`${where}: no line in ${r.from} contains "${r.match}"`); lines = lines.slice(k); }
        if (r.text && r.from) for (const piece of verbatimProblems(r.text, (await S.printed(r.from)).join('\n'))) warnings.push(`${where}: not verbatim in ${r.from}: "${piece.slice(0, 90)}"`);
        r.lines = lines.slice(0, r.max || 12).map((l) => l.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, '').replace(/\t/g, '  ').replace(/\s+$/, ''));
      }
    } catch (e) { throw new Error(`${where}: ${e.message}`); }
  }

  if (p.audio) { await clip(p.audio.clip); p.audio.file = files.audio[p.audio.clip]; }
  if (p.audio && p.audio.at + 0 > p.duration) warnings.push(`audio starts after the post ends`);
  const lastBeat = p.beats.at(-1);
  if (lastBeat.type[1] > p.duration) warnings.push(`typing in the last beat ends at ${lastBeat.type[1]}s, after the post ends (${p.duration}s)`);
  return { post: p, audio, warnings };
}

export { parseRef };
