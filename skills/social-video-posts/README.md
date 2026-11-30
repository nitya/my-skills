# social-video-posts

An agent skill that turns a repo's notebooks into short, themed MP4 posts for LinkedIn, X and
Bluesky. Each post types a real code cell, prints the output the notebook saved, and reveals the
saved result: an image, a voice clip with a live waveform and captions, a transcript, timing bars.
Landscape (1920×1080) and vertical (1080×1920), H.264, with captions, alt text and a review page.

It **never calls a model or API**. Everything on screen comes from outputs and files already in the repo.

```text
skills/social-video-posts/
├── SKILL.md              agent instructions: workflow, post anatomy, themes, hooks, captions
├── engine/               runs in place; the target repo only gets social/
│   ├── cli.mjs           doctor · setup · init · scan · themes · extract · check · still · render · index · all
│   ├── hooks-api.mjs     screenshot() and serve() for pre-render hooks
│   ├── lib/              project, render, index, theme, media (ffmpeg), validate (Ajv)
│   ├── template/         index.html, post.js (time-driven frame renderer), style.css (CSS variables only)
│   └── package.json      playwright, ajv (installed here, not in the target repo)
├── sources/index.mjs     reference adapters: nb:, file:, md:, asset: + the verbatim check
├── themes/               theme.schema.json, neutral, microsoft-ai, microsoft-foundry, microsoft-ignite
├── schemas/              post.schema.json, config.schema.json
└── examples/demo/        a tiny notebook with saved outputs + 2 posts + a hook, renders end to end
```

## Install

You need **Node.js 20+** and **ffmpeg** (with ffprobe) on your PATH.

```bash
# For you, in every repo (Copilot CLI and other agents that read ~/.copilot/skills)
git clone https://github.com/nitya/my-skills ~/src/my-skills
ln -s ~/src/my-skills/skills/social-video-posts ~/.copilot/skills/social-video-posts

# Or for one repo: copy the folder into that repo
cp -R ~/src/my-skills/skills/social-video-posts <repo>/.github/skills/

# Then, once: engine packages (into the skill folder), Chromium, OFL fonts (into ~/.cache/social-video-posts)
node ~/.copilot/skills/social-video-posts/engine/cli.mjs setup
```

If you copy it into a repo's `.github/skills/`, add `.github/skills/social-video-posts/engine/node_modules/`
to that repo's `.gitignore`. Set `SOCIAL_VIDEO_CACHE` to move the font cache.

Try the demo:

```bash
node ~/.copilot/skills/social-video-posts/engine/cli.mjs all --project ~/.copilot/skills/social-video-posts/examples/demo/social
open ~/.copilot/skills/social-video-posts/examples/demo/social/output/index.html
```

## Use it

### 1. "Make social posts from this repo's notebooks"

> Use the social-video-posts skill to propose three short videos from the notebooks in this repo. Use the neutral theme.

The agent runs:

```bash
CLI="node ~/.copilot/skills/social-video-posts/engine/cli.mjs"
$CLI doctor
$CLI init --project social --theme neutral
$CLI scan --project social          # notebook cells with saved outputs, as nb: references
# … proposes a post list, waits for your OK, writes social/posts/*.json …
$CLI check --project social         # schema, references, verbatim and layout checks
$CLI still --project social --at 3,9,15
$CLI render --project social        # MP4s + contact sheets + output/index.html
```

### 2. "One post, vertical only, in our brand-inspired theme"

> Make a vertical teaser from cell 14 of `labs/02-voice.ipynb`, with the saved audio. Derive a theme from our README banner.

```bash
$CLI scan --project social | grep 02-voice
$CLI render --project social --post 04-voice --layout v --theme ./theme.json
```

### 3. "Re-render after I edited a caption or a post"

> I changed post 02's headline. Re-render it and show me the index.

```bash
$CLI render --project social --post 02
$CLI index --project social
```

## Themes and overrides

Standard themes: `neutral`, `microsoft-ai`, `microsoft-foundry` and
`microsoft-ignite`. Each is an *inspired* treatment, not an official brand spec, and lists its
sources in the JSON. Old names `mai`, `foundry`, `ignite` still work.

Pick one in `social/social.config.json` (`"theme": "microsoft-ignite"`), then override any tokens in
`social/theme.json`. Only the keys you give change; the rest come from the standard theme:

```json
{ "extends": "microsoft-ignite",
  "colors": { "accent": "#53F3FF", "onAccent": "#030940" },
  "defaults": { "footer": "MY TEAM · IGNITE 2026" } }
```

Text defaults resolve as: theme `defaults` < `social.config.json` (`eyebrow`, `footer`, `notice`) < the post itself.

The demo uses this: `examples/demo/social/theme.json` extends `neutral` with a teal accent.

## Theme assets

`themes/assets/microsoft-foundry/` holds reference artwork supplied for the Foundry theme, SVG only:
`foundry-color.svg` (full color, converted from the Illustrator source), `foundry-icon.svg` (18 px
color icon), `foundry-fill.svg` and `foundry-stroke.svg` (white, for dark backgrounds). Themes take
colors from them; the renderer never draws a logo.

## Language

Generated copy defaults to American English (`en-US`). Override per repo in `social/social.config.json`:
`"language": "en-GB"`. Code and quoted source text are never respelled.

## Commands

| Command | What it does |
| --- | --- |
| `doctor` | Checks Node, ffmpeg/ffprobe, Playwright + Chromium, Ajv, each theme's fonts (and `--project`) |
| `setup` | `npm install` in `engine/`, Playwright Chromium, OFL fonts for every theme |
| `init --project <repo>/social [--theme microsoft-ai]` | Scaffolds `social/` (never overwrites) |
| `scan` | Every notebook cell with saved outputs, as `nb:` references; media files in the repo |
| `themes` | Lists built-in themes |
| `extract` | Resolves every reference in `posts/`, decodes notebook media into `.work/`, reports problems |
| `check` | Schema + references + verbatim + layout checks, no video |
| `still --at 4,10` | PNG stills into `output/stills/` |
| `render` | Pre-render hooks, MP4s (both layouts), contact sheets, then `index` |
| `index` | `ffprobe` checks + caption length checks → `output/index.html`, `output/SUMMARY.md` |
| `all` | `extract` then `render` |

Options: `--project`, `--post <id,...>`, `--theme <name|path>`, `--layout h|v|both` (`--vertical` = both),
`--jobs`, `--fps`, `--no-hooks`.

## The target repo

```text
<repo>/social/
├── social.config.json   title, link, theme, default eyebrow/footer/notice, render settings, hooks
├── theme.json           optional token overrides (`"extends": "microsoft-ignite"` + partial tokens)
├── posts/<id>.json      one post each
├── captions/<id>.md     LinkedIn, X/Bluesky, alt text, hashtags
├── hooks/               optional pre-render scripts
├── .gitignore           output/ and .work/
├── .work/               decoded media, audio analysis, layout report (ignored)
└── output/              MP4s, contact/, stills/, index.html, SUMMARY.md (ignored)
```

## How it works

```text
posts/*.json ─► sources (nb:/file:/md:/asset:) ─► resolved post: code, printed lines, file URLs, audio peaks
themes/*.json ─► CSS variables + @font-face ─┐
template/ (setup(post), renderAt(t)) ◄───────┘─► Playwright, one JPEG per frame ─► ffmpeg H.264 + AAC
                                                 ─► contact sheets ─► ffprobe checks ─► index.html
```

`renderAt(t)` sets every style for second `t` with no CSS transitions or timers, so frames are
deterministic. Audio is analyzed with ffmpeg (peaks, and `silencedetect` for pauses that caption cues
snap to). Nothing is transcribed or generated.

## Lessons carried over

From the pipeline this was generalized from (an MAI workshop's `social/` folder):

- Quote the **notebook's printed output**, not side logs; saved runs differ.
- If a shown value must differ from the notebook (e.g. a constant changed to match the saved image),
  list the line in `edited` and say why in the caption.
- Strip emoji from terminal lines; keep the palette calm.
- Use the notebook's embedded audio bytes, not similar files elsewhere in the repo.
- Caption cues come from pauses (`silencedetect`) or hand-set starts. No speech recognition.
- Anything that needs building (a site to screenshot) belongs in a **hook** that writes to `.work/`.

## License and fonts

Code: see the repository license. Fonts are downloaded at setup time from
[google/fonts](https://github.com/google/fonts) under the SIL Open Font License 1.1, with their license
files, into a per-user cache. Themes are *inspired* treatments and are not official brand specifications.
