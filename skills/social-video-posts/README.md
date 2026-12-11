# social-video-posts

An agent skill that turns content already saved in a repo (notebook cells, files, images, audio) into
short, themed MP4 posts for LinkedIn, X and Bluesky. Each post types real code, prints the saved
output, then reveals the saved result. It renders landscape (1920×1080) and vertical (1080×1920)
H.264 videos, contact sheets, and a review page with captions and alt text.

It **never calls a model or API**. Everything on screen comes from files already in the repo.

| Document | Audience | Covers |
| --- | --- | --- |
| [SKILL.md](SKILL.md) | The agent (Copilot) | What the skill does, ground rules, workflow |
| README.md (this file) | Maintainers and power users | Components, architecture, dependencies, reference, known challenges |
| [TUTORIAL.md](TUTORIAL.md) | First-time users | A step-by-step walkthrough in a Codespace, using the weather example |

## Components

```text
skills/social-video-posts/
├── SKILL.md, README.md, TUTORIAL.md
├── engine/                   runs in place; the target repo only gets a social/ folder
│   ├── cli.mjs               the command-line tool (doctor, setup, init, scan, still, render, …)
│   ├── hooks-api.mjs         screenshot() and serve() helpers for pre-render hooks
│   ├── lib/
│   │   ├── project.mjs       loads social/, validates posts, resolves references into concrete content
│   │   ├── render.mjs        drives Chromium frame by frame and pipes JPEGs into ffmpeg
│   │   ├── index.mjs         probes each MP4 and writes output/index.html and SUMMARY.md
│   │   ├── theme.mjs         theme JSON → CSS variables and @font-face; font download and cache
│   │   ├── media.mjs         ffmpeg/ffprobe helpers, audio peaks, pause detection for caption cues
│   │   ├── validate.mjs      JSON Schema validation (Ajv)
│   │   └── paths.mjs         folder constants
│   ├── template/             index.html, post.js (deterministic frame renderer), style.css
│   └── package.json          playwright, ajv (installed into engine/node_modules)
├── sources/index.mjs         reference parsing (nb:, file:, md:, asset:) and the verbatim check
├── schemas/                  post.schema.json, config.schema.json
└── themes/                   theme.schema.json, four built-in themes, assets/ (reference SVGs)
```

Runnable examples live outside the skill, in the `my-skills` repo:
[`examples/social-video-posts/`](../../examples/social-video-posts/) (`starter` and `weather-demo`).
They're not copied when you install the skill folder elsewhere.

## Architecture

```text
social/posts/*.json ──► project.mjs + sources/ ──► resolved post: code, printed lines, media files, audio peaks
                         (references, verbatim check)            │
themes/*.json + social/theme.json ──► theme.mjs ──► CSS variables + fonts
                                                                 ▼
          template/ ── setup(post) once, then renderAt(t) for every frame ◄── Playwright (Chromium)
                                                                 │ one JPEG per frame
                                                                 ▼
                                    ffmpeg: H.264 yuv420p (+ AAC if the post has audio) ──► output/<id>.mp4
                                                                 ▼
                                    contact sheet ──► ffprobe checks ──► output/index.html, SUMMARY.md
```

1. **Load and validate.** `social.config.json` and each post are validated against the JSON Schemas.
   A post's `id` must match its file name.
2. **Resolve references.** Each `from`/`src`/`clip` reference becomes concrete text or a file. Notebook
   media is decoded into `.work/media/`; audio is analyzed once and cached by content hash.
3. **Check honesty.** Shown code must be a verbatim fragment of its source (whitespace aside). Printed
   lines and stats are copied from saved output by `match`, never typed in.
4. **Render.** `renderAt(t)` sets every style for second `t`, with no CSS transitions or timers, so each
   frame is deterministic. The engine also measures layout (overlaps, clipped text, overflowing code).
5. **Encode and review.** ffmpeg encodes and muxes audio; `index` probes every MP4 and checks size,
   codec, fps, duration, audio presence and caption lengths.

## Where it runs and what it needs

**Recommended:** open the `my-skills` repo in a **GitHub Codespace**. The dev container installs every
dependency, and target repos are cloned into `workspace/` (ignored by Git). See [TUTORIAL.md](TUTORIAL.md).
A 4-core machine renders a 15-second post in roughly 20 to 40 seconds per layout.

| Dependency | Used for | Installed by | Location |
| --- | --- | --- | --- |
| Node.js 20+ | Runs the engine | Dev container, or you | System |
| ffmpeg and ffprobe | Encoding, audio analysis, checks | Dev container (`post-create.sh`), or you | System `PATH` (override with `FFMPEG`, `FFPROBE`) |
| Playwright, Ajv | Frame capture, schema validation | `cli.mjs setup` | `engine/node_modules/` |
| Chromium | The browser that renders frames | `cli.mjs setup` | Playwright's browser cache |
| OFL fonts | Theme typefaces | `cli.mjs setup` (needs network) | `~/.cache/social-video-posts` (override with `SOCIAL_VIDEO_CACHE`) |

Python isn't needed; notebooks are read as JSON and never executed.

**For developers:** install the skill on your own machine instead. Clone `my-skills`, then either symlink
`skills/social-video-posts` into `~/.copilot/skills/` (all repos) or copy it into a repo's
`.github/skills/` (one repo; add `.github/skills/social-video-posts/engine/node_modules/` to that
repo's `.gitignore`). Install Node and ffmpeg, then run `node <skill>/engine/cli.mjs setup`.
A symlink stays current with `git pull`; a copy doesn't.

## Configuration reference

### Project folder

```text
<repo>/social/
├── social.config.json   project settings (below)
├── theme.json           optional theme overrides
├── posts/<id>.json      one post each
├── captions/<id>.md     social copy and alt text for each post
├── hooks/               optional pre-render scripts
├── .gitignore           output/ and .work/
├── .work/               generated: decoded media, audio analysis, scan.json, hook outputs, report.json
└── output/              generated: MP4s, contact/, stills/, index.html, SUMMARY.md
```

### `social.config.json`

| Key | Meaning | Default |
| --- | --- | --- |
| `title` | Title of the review page | `<repo> · social posts` |
| `language` | BCP 47 tag for generated copy | `en-US` |
| `repo` | Repo root, relative to `social/` | `..` |
| `link` | Repo URL for captions | From `git remote` |
| `theme` | Built-in theme name, or a path to a theme JSON file | `neutral` |
| `eyebrow`, `footer`, `notice` | Default text for posts that don't set their own | From the theme |
| `render.layout` | `h` (landscape), `v` (vertical) or `both` | `both` |
| `render.fps`, `render.jobs`, `render.crf` | Frame rate, parallel renders, quality (lower is better) | `30`, `3`, `18` |
| `scan.exclude` | Repo-relative folders that `scan` skips | none |
| `hooks` | Pre-render commands: `{ "name", "run", "when": "pre-render", "outputs": [...] }` | none |

### Commands

Run as `node <skill>/engine/cli.mjs <command> [options]`.

| Command | What it does |
| --- | --- |
| `doctor` | Checks Node, ffmpeg/ffprobe, Playwright, Chromium, Ajv and theme fonts (and `--project` if given) |
| `setup` | Installs engine packages and Chromium, downloads fonts (`--theme <name>` for one theme only) |
| `init` | Scaffolds `social/` (never overwrites). Options: `--theme`, `--title`, `--link`, `--footer`, `--language` |
| `scan` | Lists notebook cells with saved output as `nb:` references, plus media files |
| `themes` | Lists built-in themes |
| `extract` | Resolves every reference and decodes notebook media into `.work/` |
| `check` | Schema, reference, verbatim and layout checks; no images or video |
| `still --at 4,10` | Checks, then writes PNG stills to `output/stills/<id>-<t>s.png` |
| `render` | Runs hooks, renders MP4s for the selected layouts, writes contact sheets, then runs `index` |
| `index` | Probes MP4s, checks captions, writes `output/index.html` and `SUMMARY.md` |
| `all` | `extract`, then `render` (fails if a post needs a hook's output that doesn't exist yet) |

| Option | Meaning |
| --- | --- |
| `--project <dir>` | The `social/` folder (default `./social`) |
| `--post <id,...>` | Only posts whose file name contains one of these |
| `--theme <name\|path>` | Use this theme for one run; `social/theme.json` overrides still apply on top |
| `--layout h\|v\|both` | Which videos to make (default from `render.layout`) |
| `--jobs <n>`, `--fps <n>` | Parallel renders, frame rate |
| `--no-hooks` | Skip pre-render hooks |

Environment variables: `SOCIAL_VIDEO_CACHE` (font cache), `FFMPEG`, `FFPROBE`, `DEBUG` (stack traces).

## Post reference

Schema: [`schemas/post.schema.json`](schemas/post.schema.json). Required: `id`, `title`, `source`,
`duration` (3 to 90 s), `headline` (1 to 3 lines) and `beats` (at least one). Everything else is optional.
Times are seconds from the start of the video.

A 16:9 frame has a left column (eyebrow and dot, headline, body, numbered steps, footer, italic notice)
and, on the right, an editor with tabs that types code, a terminal strip that prints saved output, and
result cards that rise in. The vertical layout stacks the same elements; it isn't a crop.

```jsonc
{
  "id": "02-poster", "title": "Prompt to poster", "source": "01-build.ipynb", "section": "1.5",
  "duration": 22, "layouts": ["h", "v"],
  "eyebrow": "MODEL · FEATURE", "headline": ["A launch poster", "from one prompt."], "headlineAccent": 1,
  "body": "One prompt. <b>Model-X</b> draws it.", "notice": "From our saved run. Every run is different.",
  "steps": ["Describe", "Generate", "Check"], "vsteps": ["Describe", "Make", "Check"], "stepAt": [0.9, 8.4, 11],
  "tabs": ["01-build.ipynb"],
  "beats": [
    // `from` without `code`: type the whole cell or line range. `from` with `code`: check it verbatim; … marks cuts.
    { "at": 1.0, "tab": 0, "lang": "python", "from": "nb:01-build.ipynb#cell-14", "code": "poster = generate(POSTER, …)", "type": [1.4, 8.0] }
  ],
  "terminal": [
    { "at": 8.4, "cmd": "run <b>01-build.ipynb</b> · section 1.5" },
    { "at": 9.3, "from": "nb:01-build.ipynb#cell-14/text", "match": "launch-poster", "cut": ["(saved earlier)"] }
  ],
  "results": [
    { "at": 9.8, "kind": "image", "src": "nb:01-build.ipynb#cell-14/image-0", "h": 650, "vh": 760,
      "label": "poster.webp", "meta": "1024 × 1536", "chip": "Model-X", "chipAccent": true }
  ],
  "audio": { "clip": "nb:02-voice.ipynb#cell-9/audio-0", "at": 7.8 }
}
```

**Text precedence:** theme `defaults` < `social.config.json` (`eyebrow`, `footer`, `notice`) < the post.
Set `"notice": null` in a post to hide the notice.

### References

Paths are relative to the repo root. Cell numbers are zero-based over all cells, as `scan` prints them.

| Reference | Resolves to |
| --- | --- |
| `nb:path.ipynb#cell-N` | The cell's source |
| `…#cell-N/L3-L9` | Lines 3 to 9 of the source (1-based, inclusive) |
| `…#cell-N/text` | What the cell printed |
| `…#cell-N/image-0`, `/audio-0`, `/video-0` | The cell's first image, audio clip or video (including `data:` URIs in HTML output) |
| `…#cell-N/output-2` | Output 2: its first media item, or its text |
| `file:path#L10-L40` | A text file, or a line range |
| `md:path#Heading` | One Markdown section, up to the next heading of the same or higher level |
| `asset:path` | A binary file used as is |

### Result kinds

Every kind takes `at`, `until`, `pos`/`vpos` (`left`, `right`, `top`, `bottom` in px), `label`, `meta`,
`dim` (dim the code while shown; default `true`) and `v`-prefixed overrides for the vertical layout
(`vh`, `vw`, `vcell`, …).

| Kind | Shows | Key fields |
| --- | --- | --- |
| `image` | One image | `src`, `h` or `w`, `crop`, `chip` |
| `sequence` | Frames that cross-fade | `frames[]` with `src` and `at` |
| `grid` | Thumbnails, one outlined | `items[]`, `cols`, `pick`, `pickAt` |
| `compare` | Items side by side, sliding in | `items[]` with `at` |
| `wave` | Waveform that fills with the audio, with caption cues | `clip`, `cueTexts`, `cueStarts` or pause-snapped, `cueFrom` |
| `transcript` | Printed `[t s] speaker n: text` lines | `from`, `pattern`, `max` |
| `stats` | Bars that fill in turn (about 2 s for three rows) | `rows[]` with `label` and `value`, or `from` + `match` + `pattern` |
| `tiles` | Mixed image, wave and text squares | `items[]` |
| `lines` | Printed output as a card | `from` or `text`, `match`, `max`, `title` |
| `quote` | A quotation | `text` |

**Timing tips:** type for 3 to 7 s per beat (omit the end of `type` to use the theme's typing speed).
Reveal a result 0.3 to 0.6 s after its terminal line. Hold the final card for at least 4 s. Keep code
under about 70 columns. The terminal shows two lines at a time.

## Themes

A theme is a JSON file of design tokens ([`themes/theme.schema.json`](themes/theme.schema.json)):
`colors` by role, `fonts` (display, body, mono, with OFL download URLs and licenses), `type`, `layout`
(grid, frame, background, texture, radii, shadow, editor lights, dot shape), `motion` (easing, typing speed,
entrance distance, caret blink), `defaults` (eyebrow, footer, notice), an optional `logo` and optional raw `css`.

| Built-in | Treatment |
| --- | --- |
| `neutral` | Brand-free default |
| `microsoft-ai` | Microsoft AI-inspired: parchment, walnut, deep teal; Source Serif 4 and Red Hat Mono |
| `microsoft-foundry` | Microsoft Foundry-inspired: indigo from the supplied Foundry icon gradients; Open Sans and Cascadia Code |
| `microsoft-ignite` | Microsoft Ignite 2026-inspired: navy, neon stripes sampled from the LAB663 banner |
| `model-mondays` | Model Mondays-inspired: dark teal and teal headlines from the Season 4 Reactor decks, magenta-to-blue hexagon-border gradient, the deck's hexagon line texture, and its hexagon-framed color splash as a logo; Open Sans and Cascadia Code |

The old names `mai`, `foundry` and `ignite` still work, with a deprecation warning.
`themes/assets/<theme>/` holds the reference artwork each theme's colors were sampled from.

**Logo.** A theme can draw one image on every frame with `logo`: `src` (relative to the theme file, or to
`social/` in a project's `theme.json`), `size` in px, `left`/`right`/`top`/`bottom` in px, `opacity`, and a
`v` object with vertical-layout overrides. Default: 120 px, 48 px from the bottom-right corner. Only
`model-mondays` uses one. The layout check doesn't measure the logo, so keep it in a corner the layout
leaves empty and check a still in both layouts. To hide it in a project: `{ "logo": { "opacity": 0 } }` in `social/theme.json`.

**Texture.** `layout.texture` repeats an image tile behind everything: `src` (relative to the theme file)
and `size` (tile width in px). Bake the color and transparency into the PNG, keep it seamless, and keep
lines faint (about 15% alpha): render a real MP4 and check a frame, since H.264 can blur fine lines.

**How a project's theme is chosen:**

1. Base theme: `--theme` on the command line, else `extends` in `social/theme.json`, else `theme` in
   `social.config.json`, else `neutral`.
2. The rest of `social/theme.json` (any partial tokens) is deep-merged on top, even with `--theme`.

```json
{ "extends": "microsoft-ignite",
  "colors": { "accent": "#53F3FF", "onAccent": "#030940" },
  "defaults": { "footer": "MY TEAM · IGNITE 2026" } }
```

**Deriving a theme from a repo:** look at its README banner, badges, SVGs (read their hex codes), CSS,
slides and screenshots, or a public product page. Map colors to roles and check contrast. Choose OFL fonts
that approximate the look and say they're stand-ins. Record each cue in `sources` and what's approximate in
`notes`, set `inspiredBy`, then render a still and compare.

## Hooks

A hook is a shell command declared in `social.config.json` → `hooks`. `render` runs it in `social/`
before rendering, with `SOCIAL_DIR`, `REPO_ROOT`, `WORK_DIR` and `SOCIAL_ENGINE` set, and fails if a
listed `outputs` file is missing afterwards. Write outputs under `.work/`. Node hooks can import
`screenshot({ file | url, out })` and `serve(dir)` from `${process.env.SOCIAL_ENGINE}/hooks-api.mjs`.
Hooks must not call models or paid APIs. See the
[weather demo hook](../../examples/social-video-posts/weather-demo/social/hooks/shot-site.mjs).

## Captions

`captions/<id>.md` (or the post's `caption` path). `index` checks LinkedIn length (aim for 60 to 100
words), the X/Bluesky limit (280 characters, links counted in full) and that alt text exists.

```markdown
# <title>

Video: `output/<id>.mp4` (1920×1080) and `output/<id>-vertical.mp4` (1080×1920)
Link: <repo or notebook URL>

## LinkedIn
<60-100 words: a hook question, what the clip shows, the honesty note (saved run, preview, results vary), the link>

## X / Bluesky
<under 280 characters including the link>

## Alt text
<what's on screen, in order: headline, code typed, printed line, result; and "No audio" or what's heard>

## Hashtags
<3-5 tags>
```

## Output

| File | Contents |
| --- | --- |
| `output/<id>.mp4` | 1920×1080, H.264 `yuv420p`, AAC audio if the post has `audio` |
| `output/<id>-vertical.mp4` | 1080×1920, same format |
| `output/contact/<id>[-vertical].png` | A grid of frames across the whole video, for quick review |
| `output/stills/<id>[-vertical]-<t>s.png` | Full-size frames from `still` |
| `output/index.html`, `output/SUMMARY.md` | Review page: videos, format checks, warnings, captions |

## Design decisions

- **No generation.** Videos only show what the repo already saved, so they're cheap, repeatable and
  honest. Copilot's only cost is choosing material and writing JSON and captions.
- **The engine stays outside the target repo.** Targets only get a small `social/` folder of JSON and
  Markdown; dependencies are installed once, in the skill folder and user cache.
- **Deterministic frames.** Rendering is a pure function of time, so videos are reproducible and frames
  can be rendered in any order or in parallel.
- **Inspired themes.** Themes approximate a look from cited public cues; they aren't official brand specs.

## Known challenges

- **Hooks run only during `render`.** `check`, `still`, `extract` and `all` resolve references before
  any hook runs, so a post that shows a hook's output fails until `render` has run once.
- **Rendering is CPU-bound.** Each frame is a browser screenshot. Preview with `still`, render one post
  and one layout while iterating, and use `--jobs 1` on small machines.
- **Timing is hand-authored.** Every beat, line and card has explicit times, which makes new posts slow to
  write from scratch. Reusable post patterns are planned.
- **The layout assumes a code editor.** Content without code (episode recordings, slides, talks) doesn't
  fit yet, and notebook video can be extracted but not shown (there's no `video` result kind).
- **Private target repos in Codespaces.** The Codespace token can only read `my-skills`; cloning another
  private repo needs `gh auth login` (see the tutorial).
- **No automated tests.** Run the two examples after engine changes:
  `npm --prefix skills/social-video-posts/engine run demo` and the starter in TUTORIAL.md.
- **Caption limits are approximate.** X counts links as 23 characters; the check counts them in full.

## Lessons carried over

From the pipeline this was generalized from (an MAI workshop's `social/` folder):

- Quote the **notebook's printed output**, not side logs; saved runs differ.
- If a shown value must differ from the notebook, list the line in `edited` and say why in the caption.
- Strip emoji from terminal lines; keep the palette calm.
- Use the notebook's embedded audio bytes, not similar files elsewhere in the repo.
- Caption cues come from pauses (`silencedetect`) or hand-set starts. There's no speech recognition.
- Anything that needs building (a site to screenshot) belongs in a **hook** that writes to `.work/`.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `doctor` says Playwright, Ajv or Chromium is missing | `node <skill>/engine/cli.mjs setup` |
| Fonts look like Georgia or Menlo | Run `setup` (without `--theme` for every theme) |
| `File not found: social/.work/...` | The file comes from a hook; run `render` instead of `all`, `check` or `still` |
| `not verbatim in …` | The shown code differs from the source. Fix it, mark cuts with `…`, or list the line in `edited` |
| `no printed line … contains "…"` | Change `match` to text that appears in the cell's saved output |
| `card … covers the terminal` / `outside the frame` | Adjust `h`/`w` or `pos`/`vpos` (or `vh`, `vpos` for vertical) |
| Rendering is slow | Use `--post` and `--layout h` while iterating; `--jobs 1` on small machines |

## License and fonts

Code: see the repository license. Fonts are downloaded at setup time from
[google/fonts](https://github.com/google/fonts) under the SIL Open Font License 1.1, with their license
files, into a per-user cache. Themes are *inspired* treatments and are not official brand specifications.
