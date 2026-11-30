---
name: social-video-posts
description: Turn a repo's Jupyter notebooks (and other saved files) into short, themed MP4 social-media posts, 16:9 and 9:16, with captions, alt text and a review page. Each post types a real code cell or prompt, prints the saved output, then reveals the saved result (image, audio with waveform and captions, transcript, stats, printed lines). Uses only outputs already saved in the repo; never calls a model or API. Use when asked to make social videos, promo clips, LinkedIn/X/Bluesky posts or teasers from notebooks, samples, labs or workshops.
---

# social-video-posts

Render short code-walkthrough videos from what a repo **already contains**. The engine lives in this
skill folder and runs in place; the target repo only gets a `social/` folder of JSON and Markdown.

```bash
SKILL=<path to this skill>            # e.g. ~/.copilot/skills/social-video-posts
CLI="node $SKILL/engine/cli.mjs"
```

## Ground rules

- **No content generation.** Don't run notebook cells, call models, Azure, or any paid API. Use saved
  outputs, files and assets only. Downloading OFL fonts, npm packages and Playwright Chromium is fine.
- **Never commit, push or open a PR** in any repo without the user's explicit approval. Leave changes uncommitted.
- **Honesty.** Label saved-run timings as such ("from our saved run"), say when a model or feature is in
  preview, and say results vary. Don't retype numbers: use `from` + `match` so they're copied from output.
- **Themes are "inspired" treatments.** Derive them from the repo's own visible assets (banners, SVGs,
  badges, CSS, slides, screenshots) or public pages, cite each cue in the theme's `sources`, and set
  `inspiredBy`. Never invent official brand specs, logos or endorsements; don't draw logos.

## Language

Write every piece of generated copy (eyebrows, headlines, body, steps, notices, captions, alt text,
review notes) in the project's `language` from `social.config.json` (BCP 47, default `"en-US"`, so
American spelling: summarize, color, customize, behavior, center). A repo can set `"language": "en-GB"`
or any other tag. Never change code, printed output, quoted notebook or source text, file names, or
product names to match: those stay verbatim.

## Workflow

1. **Check prerequisites.** `$CLI doctor`. If anything is missing, `$CLI setup` (installs engine
   packages into the skill folder, Chromium, and every theme's OFL fonts into `~/.cache/social-video-posts`).
   Needs Node 20+, and `ffmpeg` + `ffprobe` on PATH.
2. **Scaffold.** `$CLI init --project <repo>/social --theme <name>`. Creates `social.config.json`,
   `posts/`, `captions/`, `.gitignore` (output/ and .work/) and a short README. Never overwrites.
3. **Scan.** `$CLI scan --project <repo>/social`. Lists every notebook cell with saved outputs as a
   ready-to-paste reference (`nb:path#cell-12`), with printed/image/audio/video counts and the first
   printed line, plus media files in the repo. Read the strongest candidates in full.
4. **Propose a post list and wait for approval.** For each post: the story in one line, source cells,
   the result to reveal, audio or not, honesty notes (preview, saved timings). Usually 3 to 7 posts,
   one idea each, 13 to 28 s. A series opener can stitch several notebooks.
5. **Pick or derive a theme** (`$CLI themes`). To derive one, see *Themes* below.
6. **Author posts** in `social/posts/<id>.json` (schema: `schemas/post.schema.json`; see *Post anatomy*).
7. **Check fast.** `$CLI check --project …` validates JSON, resolves every reference, runs the
   verbatim check and the layout checks without encoding video. `$CLI still --at 4,10,16` writes PNG
   stills to `output/stills/`. **Look at the stills.** Fix every ⚠️.
8. **Render.** `$CLI render --project …` (runs pre-render hooks first, then both layouts, then the index).
   `--post 03` for one, `--layout h` for landscape only.
9. **Verify.** The index runs `ffprobe` on every MP4 (size, H.264/yuv420p, fps, duration, audio
   present when expected) and repeats layout, verbatim and caption checks. Then **open the contact
   sheets** in `output/contact/` and look at them yourself: overlaps, clipped text, legibility, pacing,
   a result card that hides the code too early.
10. **Write captions** in `social/captions/<id>.md` (template below). The index counts LinkedIn
    words and X/Bluesky characters.
11. **Show the index**: `social/output/index.html` (and `SUMMARY.md`). Report paths, MP4 count, any
    remaining warnings, and that nothing is committed.

## Post anatomy

A 16:9 frame (vertical is a stacked layout, not a crop): left column with a mono **eyebrow** and dot,
a 1 to 3 line **headline**, a short **body**, numbered **steps** that light up at `stepAt`, a mono
**footer** and an italic **notice**; right, a rounded **editor** with tabs that types code with a
caret, a **terminal** strip that prints saved output, then **result cards** that rise in.

```jsonc
{
  "id": "02-poster", "title": "Prompt to poster", "source": "01-build.ipynb", "section": "1.5",
  "duration": 22,
  "eyebrow": "MODEL · FEATURE", "headline": ["A launch poster", "from one prompt."],
  "body": "One prompt. <b>Model-X</b> draws it.", "notice": "From our saved run. Every run is different.",
  "steps": ["Describe", "Generate", "Check"], "stepAt": [0.9, 8.4, 11],
  "tabs": ["01-build.ipynb"],
  "beats": [
    // `from` + no `code`: the whole cell (or a line range) is typed.  `from` + `code`: code is checked verbatim; use … for cuts.
    { "at": 1.0, "tab": 0, "lang": "python", "from": "nb:01-build.ipynb#cell-14", "code": "poster = generate(POSTER, …)", "type": [1.4, 8.0] }
  ],
  "terminal": [
    { "at": 8.4, "cmd": "run <b>01-build.ipynb</b> · section 1.5" },
    { "at": 9.3, "from": "nb:01-build.ipynb#cell-14/text", "match": "launch-poster", "cut": ["(saved earlier)"] }
  ],
  "results": [
    { "at": 9.8, "kind": "image", "src": "nb:01-build.ipynb#cell-14/image-0", "h": 650, "vh": 760, "label": "poster.webp", "meta": "1024 × 1536", "chip": "Model-X", "chipAccent": true }
  ],
  "audio": { "clip": "nb:02-voice.ipynb#cell-9/audio-0", "at": 7.8 }   // optional; muxed as AAC
}
```

**References** (`sources/index.mjs`): `nb:path.ipynb#cell-N` (0-based over all cells, as `scan`
prints), `…#cell-N/L3-L9`, `…#cell-N/text`, `…#cell-N/image-0`, `…/audio-0`, `…/video-0`,
`…/output-2`; `file:path#L10-L40`; `md:path#Heading`; `asset:path`. Paths are repo-relative.
Notebook images come from `image/*` outputs **and** `data:image/...;base64` URIs inside HTML
outputs; audio likewise (`data:audio/...`).

**Result kinds**: `image` (`h` or `w`), `sequence` (frames that cross-fade at `at`), `grid` (thumbnails,
`pick` + `pickAt` outlines one), `compare` (side by side, later items slide in at `at`), `wave` (waveform
that fills with the audio; `cueTexts` + `cueStarts` for captions, or `cueTexts` alone to snap cues to
pauses), `transcript` (printed `[t s] speaker n: text` lines; `pattern` for other formats), `stats`
(bars; values from `from` + `match` + `pattern`), `tiles` (mixed image/wave/text squares), `lines`
(printed output as a card), `quote`. Every kind takes `at`, `until`, `pos`/`vpos`
(`left|right|top|bottom` px), `label`, `meta`, and `v`-prefixed vertical overrides (`vh`, `vw`, `vcell`…).

**Timing tips.** Type for 3 to 7 s per beat (omit the end of `type` to use the theme's typing speed).
Reveal the result 0.3 to 0.6 s after its terminal line. Hold the final card at least 4 s. Keep code
under ~70 columns (the check warns when a line overflows). Two terminal lines show at a time.

## Themes

`themes/*.json` are design tokens (schema: `themes/theme.schema.json`): colors by role (canvas,
surface, paper, text, muted, border, accent, onAccent, highlight, dot, grid, code*, terminal*,
shadow), fonts (display/body/mono with OFL download URLs and license), type scale, layout (grid,
frame, background layers, radii, shadow, editor lights, dot shape), motion (easing, typing speed,
entrance distance, caret blink) and defaults (eyebrow, footer, notice). The engine maps them to CSS
variables.

**Standard themes** (pick one by name in `social.config.json` → `"theme"`):

| Name | Treatment |
| --- | --- |
| `neutral` | Brand-free default |
| `microsoft-ai` | Microsoft AI-inspired: parchment, walnut, deep teal; Source Serif 4 + Red Hat Mono |
| `microsoft-foundry` | Microsoft Foundry-inspired: indigo from the supplied Foundry icon gradients; Open Sans + Cascadia Code |
| `microsoft-ignite` | Microsoft Ignite 2026-inspired: navy, neon stripes sampled from the LAB663 banner |

The old names `mai`, `foundry` and `ignite` still work as deprecated aliases.

**Per-repo overrides.** Add `social/theme.json` with `extends` (a standard name or a path) and only
the tokens you want to change. It is deep-merged on top, and the result is schema-validated:

```json
{ "extends": "microsoft-ignite",
  "colors": { "accent": "#53F3FF", "onAccent": "#030940" },
  "defaults": { "footer": "MY TEAM · IGNITE 2026" } }
```

Text defaults resolve as: theme `defaults` < `social.config.json` (`eyebrow`, `footer`, `notice`) < the post itself.

`extends` there takes precedence over `social.config.json` → `theme`; `--theme` on the command line
overrides both for one run (the repo's token overrides still apply). To derive a new theme:

1. Look for the repo's own visual assets: README banner and badges, `assets/`, `img/`, SVG banners
   (read their hex codes), CSS, slide exports, screenshots. Check repo skills/guides for palette notes.
2. Sample PNG colors if needed (any stdlib PNG reader; round and pick dominant swatches). Public
   product pages are fine too; cite the URL.
3. Map colors to roles; check contrast (body text on canvas, text on accent, terminal text).
4. Choose OFL fonts that approximate the look; say they're stand-ins.
5. Write `sources` (what + where) and `notes` (what's approximate). Render a still and compare.

## Hooks

`social.config.json` → `"hooks": [{ "name", "run", "when": "pre-render", "outputs": [...] }]`.
A hook is any shell command run in `social/` with `SOCIAL_DIR`, `REPO_ROOT`, `WORK_DIR` and
`SOCIAL_ENGINE` set, before rendering. Use it to screenshot a locally built page, convert a file, etc.
Write into `.work/`. Node hooks can use `await import(\`${process.env.SOCIAL_ENGINE}/hooks-api.mjs\`)`
for `screenshot({ file | url, out })` and `serve(dir)`. Hooks must not call models or paid APIs.
See `examples/demo/social/hooks/shot-site.mjs`.

## Captions template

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

## Troubleshooting

- `doctor` says Chromium missing: `cd $SKILL/engine && npx playwright install chromium`.
- Fonts look like Georgia/Menlo: run `setup` (fonts are cached per user, not in the repo).
- `not verbatim in …`: the shown code differs from the source. Fix it, mark the cut with `…`, or list
  the line in `edited` and explain the change in the caption.
- `card … covers the terminal` / `outside the frame`: adjust `h`/`w` or `pos`/`vpos`.
- Slow machine: `--jobs 1`. A full post renders in roughly 20 to 40 s per layout.
