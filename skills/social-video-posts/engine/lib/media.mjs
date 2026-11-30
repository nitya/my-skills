// ffmpeg / ffprobe helpers: run a process, probe a file, analyse an audio clip.
import { spawn, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join } from 'node:path';

export const FFMPEG = process.env.FFMPEG || 'ffmpeg';
export const FFPROBE = process.env.FFPROBE || 'ffprobe';

export function run(cmd, argv, { input, capture = false, cwd, env } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(cmd, argv, { cwd, env, stdio: [input ? 'pipe' : 'ignore', capture ? 'pipe' : 'ignore', 'pipe'] });
    const out = []; let err = '';
    if (capture) p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => { err += d; if (err.length > 200000) err = err.slice(-100000); });
    p.on('error', (e) => reject(new Error(`${cmd}: ${e.message}`)));
    p.on('close', (code) => (code === 0 ? resolve({ stdout: Buffer.concat(out), stderr: err }) : reject(new Error(`${cmd} exited ${code}\n${err.slice(-1500)}`))));
    if (input) input(p.stdin);
  });
}

export function probe(file) {
  const info = JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' }));
  const v = info.streams.find((s) => s.codec_type === 'video');
  const a = info.streams.find((s) => s.codec_type === 'audio');
  const [n, d] = (v?.r_frame_rate || '0/1').split('/').map(Number);
  return {
    width: v?.width, height: v?.height, codec: v?.codec_name, pix: v?.pix_fmt, fps: d ? Math.round((n / d) * 100) / 100 : 0,
    duration: Number(Number(info.format.duration).toFixed(2)),
    audio: a ? `${a.codec_name} ${a.sample_rate / 1000} kHz` : 'none', mb: Number((Number(info.format.size) / 1e6).toFixed(1)),
  };
}

// Duration, waveform peaks (0..1, `perSecond` per second) and speech segments ([start, end] from silencedetect).
// Cached in .work/audio by content hash, so re-renders are quick.
export async function analyseAudio(file, work, perSecond = 40) {
  const bytes = await readFile(file);
  const key = createHash('sha1').update(bytes).digest('hex').slice(0, 12);
  const cache = join(work, 'audio', `${key}.json`);
  if (existsSync(cache)) return JSON.parse(await readFile(cache, 'utf8'));
  const duration = probe(file).duration;
  const rate = 8000;
  const { stdout: raw } = await run(FFMPEG, ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(rate), '-f', 's16le', '-'], { capture: true });
  const step = rate / perSecond; const peaks = [];
  for (let i = 0; i + 1 < raw.length / 2; i += step) {
    let max = 0;
    for (let j = i; j < Math.min(i + step, raw.length / 2); j++) max = Math.max(max, Math.abs(raw.readInt16LE(j * 2)));
    peaks.push(max / 32768);
  }
  const top = Math.max(...peaks, 1e-6);
  const { stderr } = await run(FFMPEG, ['-v', 'info', '-i', file, '-af', 'silencedetect=noise=-35dB:d=0.18', '-f', 'null', '-']);
  const starts = [...stderr.matchAll(/silence_start: ([\d.]+)/g)].map((m) => Number(m[1]));
  const ends = [...stderr.matchAll(/silence_end: ([\d.]+)/g)].map((m) => Number(m[1]));
  const speech = []; let cursor = 0;
  starts.forEach((s, i) => { if (s - cursor > 0.05) speech.push([+cursor.toFixed(3), +s.toFixed(3)]); cursor = ends[i] ?? duration; });
  if (duration - cursor > 0.05) speech.push([+cursor.toFixed(3), +duration.toFixed(3)]);
  if (!speech.length) speech.push([0, duration]);
  const result = { duration, peaks: peaks.map((v) => +(v / top).toFixed(3)), speech };
  await mkdir(join(work, 'audio'), { recursive: true });
  await writeFile(cache, JSON.stringify(result));
  return result;
}

// Spread caption cues over the speech in a clip, snapping each boundary to the nearest pause.
export function timeCues(clip, texts) {
  const { speech } = clip;
  const total = speech.reduce((s, [a, b]) => s + (b - a), 0);
  const toWall = (tau) => { for (const [a, b] of speech) { if (tau <= b - a) return a + tau; tau -= b - a; } return speech.at(-1)[1]; };
  const gaps = speech.slice(1).map(([a], i) => [speech[i][1], a]);
  const weights = texts.map((t) => t.length); const sum = weights.reduce((a, b) => a + b, 0);
  const cues = []; let acc = 0; let start = speech[0][0]; let used = -1;
  texts.forEach((text, i) => {
    acc += weights[i];
    if (i < texts.length - 1) {
      const guess = toWall((total * acc) / sum);
      let best = -1; let bestD = Infinity;
      gaps.forEach(([a, b], g) => { const d = Math.abs((a + b) / 2 - guess); if (g > used && d < bestD) { best = g; bestD = d; } });
      if (best >= 0) { used = best; cues.push({ text, start, end: gaps[best][0] }); start = gaps[best][1]; return; }
    }
    cues.push({ text, start, end: speech.at(-1)[1] });
  });
  return cues;
}

export function has(cmd, args = ['-version']) {
  try { execFileSync(cmd, args, { stdio: 'ignore' }); return true; } catch { return false; }
}
