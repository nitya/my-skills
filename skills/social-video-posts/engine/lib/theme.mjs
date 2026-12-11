// Themes: JSON design tokens -> CSS custom properties, @font-face rules and template motion settings.
// Fonts are downloaded once into a per-user cache (never into the target repo).
import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve, isAbsolute, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
import { SKILL } from './paths.mjs';
import { validate } from './validate.mjs';

export const THEMES = join(SKILL, 'themes');
export const CACHE = process.env.SOCIAL_VIDEO_CACHE || join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'social-video-posts');
export const FONT_CACHE = join(CACHE, 'fonts');

const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
export function merge(a, b) {
  if (!isObj(a) || !isObj(b)) return b === undefined ? a : b;
  const out = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = merge(a[k], v);
  return out;
}

export async function listThemes() {
  return (await readdir(THEMES)).filter((f) => f.endsWith('.json') && f !== 'theme.schema.json').map((f) => f.replace(/\.json$/, '')).sort();
}

// Old built-in names still work, with a warning.
export const ALIASES = { mai: 'microsoft-ai', foundry: 'microsoft-foundry', ignite: 'microsoft-ignite' };
const warned = new Set();
function canonical(spec) {
  if (!ALIASES[spec]) return spec;
  if (!warned.has(spec)) { warned.add(spec); console.warn(`   ⚠️ theme "${spec}" is deprecated; use "${ALIASES[spec]}"`); }
  return ALIASES[spec];
}

// Logo paths are relative to the file that declares them; make them absolute before merging.
const withLogoPath = (t, dir) => {
  if (t?.logo?.src) t = { ...t, logo: { ...t.logo, src: resolve(dir, t.logo.src) } };
  if (t?.layout?.texture?.src) t = { ...t, layout: { ...t.layout, texture: { ...t.layout.texture, src: resolve(dir, t.layout.texture.src) } } };
  return t;
};
// Count top-level comma-separated layers in a CSS background value (ignores commas inside parentheses).
const layers = (v) => { let depth = 0, n = 1; for (const ch of v) { if (ch === '(') depth++; else if (ch === ')') depth--; else if (ch === ',' && !depth) n++; } return n; };

async function readTheme(spec, base, seen = []) {
  spec = canonical(spec);
  const file = /[\\/]|\.json$/.test(spec) ? (isAbsolute(spec) ? spec : resolve(base, spec)) : join(THEMES, `${spec}.json`);
  if (!existsSync(file)) throw new Error(`Theme "${spec}" not found (${file}). Built-in themes: ${(await listThemes()).join(', ')}`);
  if (seen.includes(file)) throw new Error(`Theme "extends" loop: ${[...seen, file].join(' -> ')}`);
  let theme;
  try { theme = JSON.parse(await readFile(file, 'utf8')); } catch (e) { throw new Error(`Theme ${file} is not valid JSON: ${e.message}`); }
  theme = withLogoPath(theme, dirname(file));
  if (theme.extends) { const parent = await readTheme(theme.extends, dirname(file), [...seen, file]); theme = merge(parent, { ...theme, name: theme.name || parent.name }); }
  return theme;
}

// Resolve a project's theme:
//   base   = --theme, else social/theme.json "extends", else social.config.json "theme", else "neutral"
//   tokens = social/theme.json (partial colors/fonts/type/layout/motion/defaults), deep-merged on top
export async function loadTheme(project, flag) {
  const local = join(project.social, 'theme.json');
  let over = null;
  if (existsSync(local)) {
    try { over = JSON.parse(await readFile(local, 'utf8')); } catch (e) { throw new Error(`social/theme.json is not valid JSON: ${e.message}`); }
  }
  const spec = flag || over?.extends || project.config.theme || 'neutral';
  let theme = await readTheme(spec, project.social);
  if (over && (!flag || resolve(project.social, flag) !== local)) {
    const { extends: _, ...tokens } = withLogoPath(over, project.social);
    theme = merge(theme, tokens);
  }
  delete theme.extends;
  validate('theme', theme, `theme "${theme.name || spec}"${over ? ' with social/theme.json overrides' : ''}`);
  return theme;
}

const fontFiles = (theme) => Object.values(theme.fonts).flatMap((f) => [...(f.files || []), ...(f.license?.files || [])]);

export async function fetchFonts(theme, log = console.log) {
  await mkdir(FONT_CACHE, { recursive: true });
  let missing = 0;
  for (const { url, file } of fontFiles(theme)) {
    const target = join(FONT_CACHE, file);
    if (existsSync(target)) continue;
    try {
      const reply = await fetch(url);
      if (!reply.ok) throw new Error(`HTTP ${reply.status}`);
      await writeFile(target, Buffer.from(await reply.arrayBuffer()));
      log(`   ✓ ${file}`);
    } catch (e) { missing++; log(`   ⚠️ ${file}: ${e.message}. The fallback font will be used.`); }
  }
  return missing;
}

export function missingFonts(theme) {
  return fontFiles(theme).filter(({ file }) => /\.(ttf|otf|woff2?)$/.test(file) && !existsSync(join(FONT_CACHE, file))).map((f) => f.file);
}

const stack = (f) => [JSON.stringify(f.family), ...(f.fallbacks || [])].join(', ');
const kebab = (s) => s.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());

export function themeCss(theme) {
  const css = [];
  for (const f of Object.values(theme.fonts)) {
    for (const file of f.files || []) {
      const path = join(FONT_CACHE, file.file);
      if (!existsSync(path)) continue;
      css.push(`@font-face { font-family: ${JSON.stringify(f.family)}; src: url("${pathToFileURL(path).href}"); font-weight: ${file.weight || '100 900'}; font-style: ${file.style || 'normal'}; }`);
    }
  }
  const c = theme.colors; const t = theme.type || {}; const l = theme.layout || {};
  const vars = Object.entries(c).map(([k, v]) => `--${kebab(k)}: ${v};`);
  const shadows = {
    none: 'none',
    soft: `0 24px 60px color-mix(in srgb, ${c.shadow} 13%, transparent), 0 2px 6px color-mix(in srgb, ${c.shadow} 7%, transparent)`,
    hard: `10px 10px 0 ${c.shadow}`,
    glow: `0 0 0 1px color-mix(in srgb, ${c.accent} 35%, transparent), 0 24px 70px color-mix(in srgb, ${c.accent} 22%, transparent)`,
  };
  const grid = l.grid || {};
  const bg = []; const sizes = [];
  if (l.background) { bg.push(l.background); sizes.push(...Array(layers(l.background)).fill('auto')); }
  if (grid.on !== false) { bg.push(`linear-gradient(${c.grid} 1px, transparent 1px)`, `linear-gradient(90deg, ${c.grid} 1px, transparent 1px)`); sizes.push('var(--grid-size) var(--grid-size)', 'var(--grid-size) var(--grid-size)'); }
  if (l.texture?.src) {
    if (!existsSync(l.texture.src)) console.warn(`   ⚠️ theme texture not found: ${l.texture.src}`);
    bg.push(`url("${pathToFileURL(l.texture.src).href}")`); sizes.push(l.texture.size ? `${l.texture.size}px auto` : 'auto');
  }
  vars.push(
    `--display: ${stack(theme.fonts.display)};`, `--serif: ${stack(theme.fonts.body)};`, `--mono: ${stack(theme.fonts.mono)};`,
    `--display-weight: ${t.headlineWeight ?? 400};`, `--display-tracking: ${t.headlineTracking ?? '-0.018em'};`, `--display-case: ${t.headlineCase ?? 'none'};`,
    `--display-style: ${t.headlineStyle ?? 'normal'};`, `--headline-size: ${t.headlineSize ?? 76}px;`, `--body-size: ${t.bodySize ?? 29}px;`,
    `--eyebrow-tracking: ${t.eyebrowTracking ?? '0.14em'};`, `--code: ${t.codeSize ?? 21}px;`, `--lh: ${t.codeLineHeight ?? 34}px;`,
    `--radius: ${l.radius ?? 20}px;`, `--card-radius: ${l.cardRadius ?? 16}px;`, `--pill: ${l.pillRadius ?? 999}px;`,
    `--shadow-css: ${shadows[l.shadow ?? 'soft'] ?? l.shadow};`,
    `--frame: ${l.frame?.on === false ? 'none' : `1px solid ${c.frame ?? c.border}`};`, `--frame-inset: ${l.frame?.inset ?? 28}px;`,
    `--bg-image: ${bg.length ? bg.join(', ') : 'none'};`, `--grid-size: ${grid.size ?? 48}px;`,
    `--lights: ${l.lights === false ? 'none' : 'flex'};`, `--dot-shape: ${l.dotShape === 'square' ? '2px' : '50%'};`,
  );
  vars.push(`--bg-size: ${sizes.length ? sizes.join(', ') : 'auto'};`);
  css.push(`:root {\n  ${vars.join('\n  ')}\n}`);
  if (theme.logo) {
    const g = theme.logo; const at = (o) => ['size', 'left', 'right', 'top', 'bottom'].filter((k) => o?.[k] != null)
      .map((k) => (k === 'size' ? `width: ${o[k]}px; height: ${o[k]}px;` : `${k}: ${o[k]}px;`)).join(' ');
    if (!existsSync(g.src)) console.warn(`   ⚠️ theme logo not found: ${g.src}`);
    css.push(`#stage::after { content: ''; position: absolute; z-index: 0; pointer-events: none; width: 120px; height: 120px; right: 48px; bottom: 48px; background: url("${pathToFileURL(g.src).href}") no-repeat center / contain; opacity: ${g.opacity ?? 1}; ${at(g)} }`);
    if (g.v) css.push(`body.v #stage::after { ${at(g.v)} }`);
  }
  if (theme.css) css.push(theme.css);
  return css.join('\n');
}

export function themeMotion(theme) {
  const m = theme.motion || {};
  return { easing: m.easing || 'cubic', typingCps: m.typingCps || 26, enter: m.enter ?? 22, caretHz: m.caretHz ?? 1.6, introScale: m.introScale ?? 1 };
}
