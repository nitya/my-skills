// Source adapters. A post refers to repo content with a reference string:
//
//   nb:path/to/x.ipynb                 the whole notebook (all cell sources, for checks and `find`)
//   nb:path/to/x.ipynb#cell-12         cell 12's source (0-based over all cells, as `scan` prints)
//   nb:path/to/x.ipynb#cell-12/L3-L9   lines 3 to 9 of that source (1-based, inclusive)
//   nb:path/to/x.ipynb#cell-12/text    what the cell printed (stream, text/plain)
//   nb:path/to/x.ipynb#cell-12/image-0 the cell's first image (image/* outputs and data:image URIs in HTML)
//   nb:path/to/x.ipynb#cell-12/audio-1 the cell's second audio clip (audio/* outputs and data:audio URIs)
//   nb:path/to/x.ipynb#cell-12/video-0 the cell's first video clip
//   nb:path/to/x.ipynb#cell-12/output-2 output 2: its first media item, or its text
//   file:path/to/x.py                  a text file;  file:path#L10-L40 a line range
//   md:path/to/README.md#Some heading  one Markdown section, up to the next heading of the same or higher level
//   asset:path/to/image.webp           a binary file (image, audio or video) used as is
//
// Paths are relative to the repo root (the folder above social/, or `repo` in social.config.json).
// A bare path with no scheme is treated as `asset:` for media and `file:` for text.
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { extname, join, resolve as resolvePath, relative } from 'node:path';

const MEDIA_EXT = {
  image: ['.png', '.jpg', '.jpeg', '.webp', '.gif', '.svg', '.avif'],
  audio: ['.mp3', '.wav', '.m4a', '.aac', '.ogg', '.flac'],
  video: ['.mp4', '.webm', '.mov'],
};
const EXT_FOR_MIME = {
  'image/png': '.png', 'image/jpeg': '.jpg', 'image/webp': '.webp', 'image/gif': '.gif', 'image/svg+xml': '.svg', 'image/avif': '.avif',
  'audio/mpeg': '.mp3', 'audio/mp3': '.mp3', 'audio/wav': '.wav', 'audio/x-wav': '.wav', 'audio/wave': '.wav', 'audio/mp4': '.m4a', 'audio/aac': '.aac', 'audio/ogg': '.ogg', 'audio/flac': '.flac',
  'video/mp4': '.mp4', 'video/webm': '.webm', 'video/quicktime': '.mov',
};
const DATA_URI = /data:((?:image|audio|video)\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)/g;
const join1 = (v) => (Array.isArray(v) ? v.join('') : v ?? '');

export function mediaKind(pathOrMime) {
  const m = String(pathOrMime).toLowerCase();
  if (m.includes('/') && !m.includes('.')) return m.split('/')[0];
  const ext = extname(m);
  return Object.keys(MEDIA_EXT).find((k) => MEDIA_EXT[k].includes(ext)) || 'text';
}

export function parseRef(ref) {
  if (typeof ref !== 'string' || !ref.trim()) throw new Error(`Empty source reference`);
  let scheme; let rest = ref.trim();
  const m = rest.match(/^(nb|file|md|asset):(.*)$/);
  if (m) { scheme = m[1]; rest = m[2]; } else scheme = mediaKind(rest) === 'text' ? (rest.split('#')[0].endsWith('.ipynb') ? 'nb' : 'file') : 'asset';
  const hash = rest.indexOf('#');
  const path = decodeURI(hash >= 0 ? rest.slice(0, hash) : rest);
  const frag = hash >= 0 ? rest.slice(hash + 1) : '';
  const out = { ref, scheme, path, frag };
  if (scheme === 'nb' && frag) {
    const f = frag.match(/^cell-(\d+)(?:\/(?:(text)|L(\d+)-L?(\d+)|(image|audio|video|output)-(\d+)))?$/);
    if (!f) throw new Error(`Bad notebook fragment "#${frag}" in ${ref}. Use #cell-N, #cell-N/text, #cell-N/L3-L9, #cell-N/image-0, #cell-N/audio-0, #cell-N/video-0 or #cell-N/output-0`);
    out.cell = Number(f[1]);
    if (f[2]) out.part = 'text';
    else if (f[3]) { out.part = 'lines'; out.lines = [Number(f[3]), Number(f[4])]; }
    else if (f[5]) { out.part = f[5]; out.index = Number(f[6]); }
    else out.part = 'source';
  }
  if (scheme === 'file' && frag) {
    const f = frag.match(/^L(\d+)(?:-L?(\d+))?$/);
    if (!f) throw new Error(`Bad file fragment "#${frag}" in ${ref}. Use #L10 or #L10-L40`);
    out.lines = [Number(f[1]), Number(f[2] ?? f[1])];
  }
  if (scheme === 'md') out.heading = frag;
  return out;
}

const sliceLines = (text, [a, b], ref) => {
  const lines = text.split('\n');
  if (a < 1 || b > lines.length || a > b) throw new Error(`Line range L${a}-L${b} is outside ${ref} (${lines.length} lines)`);
  return lines.slice(a - 1, b).join('\n');
};

// One parsed notebook: per cell, its type, source, printed text and media items (in output order).
function parseNotebook(json) {
  return json.cells.map((cell, index) => {
    const text = []; const media = []; const outputs = [];
    for (const [oi, output] of (cell.outputs || []).entries()) {
      const item = { text: [], media: [] };
      if (output.text != null) item.text.push(...join1(output.text).split('\n'));
      const data = output.data || {};
      if (data['text/plain'] != null && !Object.keys(data).some((k) => /^(image|audio|video)\//.test(k) || k === 'text/html')) item.text.push(...join1(data['text/plain']).split('\n'));
      if (output.output_type === 'error') item.text.push(`${output.ename}: ${output.evalue}`);
      for (const [mime, value] of Object.entries(data)) {
        if (/^(image|audio|video)\//.test(mime)) {
          const raw = join1(value);
          const b64 = mime === 'image/svg+xml' ? Buffer.from(raw).toString('base64') : raw.replace(/\s+/g, '');
          item.media.push({ kind: mime.split('/')[0], mime, b64, output: oi });
        }
        if (mime === 'text/html') for (const d of join1(value).matchAll(DATA_URI)) item.media.push({ kind: d[1].split('/')[0], mime: d[1], b64: d[2].replace(/\s+/g, ''), output: oi });
      }
      while (item.text.length && item.text.at(-1) === '') item.text.pop();
      text.push(...item.text); media.push(...item.media); outputs.push(item);
    }
    return { index, type: cell.cell_type, source: join1(cell.source), text, media, outputs };
  });
}

export class Sources {
  constructor({ repo, work }) {
    this.repo = repo; this.work = work; this.notebooks = new Map();
  }

  abs(path) {
    const p = resolvePath(this.repo, path);
    if (!existsSync(p)) throw new Error(`File not found: ${path} (looked in ${p})`);
    return p;
  }

  async notebook(path) {
    if (!this.notebooks.has(path)) {
      let json;
      try { json = JSON.parse(await readFile(this.abs(path), 'utf8')); } catch (e) { throw new Error(`Can't read notebook ${path}: ${e.message}`); }
      this.notebooks.set(path, parseNotebook(json));
    }
    return this.notebooks.get(path);
  }

  async cell(r) {
    const cells = await this.notebook(r.path);
    const c = cells[r.cell];
    if (!c) throw new Error(`${r.ref}: the notebook has ${cells.length} cells (0-based), no cell ${r.cell}`);
    return c;
  }

  // Text for a reference: code, prose or printed lines. Used for typed code and the verbatim check.
  async text(ref) {
    const r = typeof ref === 'string' ? parseRef(ref) : ref;
    if (r.scheme === 'nb') {
      if (r.cell == null) return (await this.notebook(r.path)).map((c) => c.source).join('\n');
      const c = await this.cell(r);
      if (r.part === 'source') return c.source;
      if (r.part === 'lines') return sliceLines(c.source, r.lines, r.ref);
      if (r.part === 'text') return c.text.join('\n');
      if (r.part === 'output') { const o = c.outputs[r.index]; if (!o) throw new Error(`${r.ref}: cell has ${c.outputs.length} outputs`); return o.text.join('\n'); }
      throw new Error(`${r.ref} is media, not text`);
    }
    if (r.scheme === 'file') { const t = await readFile(this.abs(r.path), 'utf8'); return r.lines ? sliceLines(t, r.lines, r.ref) : t; }
    if (r.scheme === 'md') return mdSection(await readFile(this.abs(r.path), 'utf8'), r.heading, r.ref);
    throw new Error(`${r.ref} is an asset, not text`);
  }

  // Printed lines a `find` can search: a cell's printed text, or every printed line in a notebook.
  async printed(ref) {
    const r = typeof ref === 'string' ? parseRef(ref) : ref;
    if (r.scheme !== 'nb') return (await this.text(r)).split('\n');
    if (r.cell == null) return (await this.notebook(r.path)).flatMap((c) => c.text);
    const c = await this.cell(r);
    return r.part === 'output' ? (c.outputs[r.index]?.text || []) : c.text;
  }

  // A media file on disk for a reference: assets are used in place; notebook media is decoded into .work/media.
  async media(ref, want) {
    const r = typeof ref === 'string' ? parseRef(ref) : ref;
    if (r.scheme === 'asset' || r.scheme === 'file') {
      const file = this.abs(r.path); const kind = mediaKind(file);
      if (want && kind !== want) throw new Error(`${r.ref} looks like ${kind}, expected ${want}`);
      return { file, kind, ref: r.ref };
    }
    if (r.scheme !== 'nb' || r.cell == null) throw new Error(`${r.ref} is not media. Use asset:path or nb:path#cell-N/image-0`);
    const c = await this.cell(r);
    let item;
    if (r.part === 'output') item = c.media.find((m) => m.output === r.index);
    else if (['image', 'audio', 'video'].includes(r.part)) item = c.media.filter((m) => m.kind === r.part)[r.index];
    else if (want) item = c.media.filter((m) => m.kind === want)[0];
    if (!item) {
      const have = ['image', 'audio', 'video'].map((k) => `${c.media.filter((m) => m.kind === k).length} ${k}`).join(', ');
      throw new Error(`${r.ref}: no such media in cell ${r.cell} (it has ${have})`);
    }
    if (want && item.kind !== want) throw new Error(`${r.ref} is ${item.kind}, expected ${want}`);
    const bytes = Buffer.from(item.b64, 'base64');
    const hash = createHash('sha1').update(bytes).digest('hex').slice(0, 12);
    const dir = join(this.work, 'media'); await mkdir(dir, { recursive: true });
    const file = join(dir, `${hash}${EXT_FOR_MIME[item.mime] || '.bin'}`);
    if (!existsSync(file)) await writeFile(file, bytes);
    return { file, kind: item.kind, mime: item.mime, ref: r.ref };
  }

  // A short, human summary of every notebook's saved outputs, so authors can pick references.
  async scanNotebook(path) {
    const cells = await this.notebook(path);
    return cells.map((c) => ({
      cell: c.index, type: c.type,
      first: c.source.split('\n').find((l) => l.trim()) || '',
      lines: c.source ? c.source.split('\n').length : 0,
      printed: c.text.length,
      image: c.media.filter((m) => m.kind === 'image').length,
      audio: c.media.filter((m) => m.kind === 'audio').length,
      video: c.media.filter((m) => m.kind === 'video').length,
      sample: c.text.find((l) => l.trim()) || '',
    }));
  }

  rel(file) { return relative(this.repo, file); }
}

export function mdSection(text, heading, ref = 'md') {
  if (!heading) return text;
  const lines = text.split('\n');
  const norm = (s) => s.replace(/[*_`]/g, '').trim().toLowerCase();
  const want = norm(decodeURIComponent(heading).replace(/-/g, ' '));
  const start = lines.findIndex((l) => { const m = l.match(/^(#{1,6})\s+(.*)$/); return m && (norm(m[2]) === want || norm(m[2]).replace(/[^a-z0-9 ]/g, '') === want.replace(/[^a-z0-9 ]/g, '')); });
  if (start < 0) throw new Error(`${ref}: no heading "${heading}"`);
  const level = lines[start].match(/^#+/)[0].length;
  let end = lines.findIndex((l, i) => i > start && (l.match(/^(#{1,6})\s/)?.[1].length ?? 99) <= level);
  if (end < 0) end = lines.length;
  return lines.slice(start, end).join('\n');
}

// Whitespace-insensitive check that every shown line is a verbatim fragment of the source.
// "…" (or "..." before a space or line end) marks a cut; each piece around it is checked. Lines in `edited` are skipped.
export const squash = (s) => s.replace(/\s+/g, ' ').trim();
export function verbatimProblems(shown, source, edited = []) {
  const hay = squash(source); const problems = [];
  for (const line of shown.split('\n')) {
    if (!line.trim() || edited.includes(line)) continue;
    for (const piece of line.split(/…|\.\.\.(?=\s|$)/).map(squash).filter(Boolean)) if (!hay.includes(piece)) problems.push(piece);
  }
  return problems;
}

export async function fileSize(file) { return (await stat(file)).size; }
