---
name: social-video-posts
description: Turn a repo's Jupyter notebooks (and other saved files) into short, themed MP4 social-media posts, 16:9 and 9:16, with captions, alt text and a review page. Each post types a real code cell or prompt, prints the saved output, then reveals the saved result (image, audio with waveform and captions, transcript, stats, printed lines). Uses only outputs already saved in the repo; never calls a model or API. Use when asked to make social videos, promo clips, LinkedIn/X/Bluesky posts or teasers from notebooks, samples, labs or workshops.
---

# social-video-posts

Make short code-walkthrough videos from content a repo **already contains**. Each post types real code,
prints the saved output, then reveals a saved result. A local engine renders landscape (1920×1080) and
vertical (1080×1920) MP4s, plus a review page that checks every video and caption.

You write the inputs: `social/posts/<id>.json` (what appears on screen, and when) and
`social/captions/<id>.md` (social copy and alt text). The engine does the rest. Read only what the task
needs:

- [README.md](README.md): field reference for posts, references, result kinds, themes, hooks, the
  caption template, output files and troubleshooting.
- [TUTORIAL.md](TUTORIAL.md): the user's step-by-step walkthrough. Point first-time users to it.

## Where things are

```bash
CLI=<this skill folder>/engine/cli.mjs   # in the my-skills Codespace: skills/social-video-posts/engine/cli.mjs
node "$CLI" help                         # every command and option
```

- The project folder is `<target repo>/social`; pass it as `--project`. Paths in references are
  relative to the target repo root.
- In the `my-skills` Codespace, target repos are cloned into `workspace/<repo>` (ignored by Git). If the
  user gives a repo URL, clone it there; the project is then `workspace/<repo>/social`.
- Generated files go to `social/output/` and `social/.work/`. Both are ignored by Git.

## Ground rules

- **No content generation.** Don't run notebook cells or call models, Azure or any paid API. Use saved
  outputs, files and assets only. Downloading npm packages, Chromium and OFL fonts is fine.
- **Never commit, push or open a PR** in any repo without the user's explicit approval.
- **Honesty.** Label saved-run timings as such ("from our saved run"), say when a model or feature is in
  preview, and say results vary. Copy numbers with `from` + `match`; never retype them.
- **Verbatim code.** Shown code must come from `from`. Mark cuts with `…`; list deliberate edits in
  `edited` and explain them in the caption.
- **Inspired themes only.** Derive colors from the repo's own visible assets or public pages, cite them in
  the theme's `sources`, and set `inspiredBy`. Never invent official brand specs or draw logos.
- **Language.** Write all generated copy in `language` from `social.config.json` (default `en-US`).
  Never respell code, printed output, quoted source text, file names or product names.

## Workflow

1. **Check the environment:** `node "$CLI" doctor`. If anything fails, run `node "$CLI" setup`.
2. **Scaffold** (never overwrites): `node "$CLI" init --project <repo>/social --theme neutral`.
3. **Find material:** `node "$CLI" scan --project <repo>/social` lists every notebook cell with saved
   output as `nb:path#cell-N` (zero-based), plus media files. Read only the strongest candidates in full.
4. **Propose, then wait for approval.** For each post, give the story in one line, source cells, the
   result to reveal, audio or not, honesty notes, layout and theme. Default to 1 post, landscape only,
   for a first run; usually 3 to 7 posts of 13 to 28 s, one idea each.
5. **Write** `posts/<id>.json` and `captions/<id>.md`. The `id` must match the file name. Start from the
   closest example post in the `my-skills` checkout: `examples/social-video-posts/starter` (minimal) or
   `examples/social-video-posts/weather-demo` (chart, lines card, hook).
6. **Preview cheaply:** `node "$CLI" still --project … --post <id> --layout h --at 4,10`. This also runs
   the schema, reference, verbatim and layout checks. **Look at the PNGs** in `output/stills/`; fix every ⚠️.
7. **Render only what's needed:** `node "$CLI" render --project … --post <id> --layout h`.
   `render` runs pre-render hooks first. Use `render`, not `all`, when a post needs a hook's output.
8. **Verify:** open the contact sheets in `output/contact/` and check for overlaps, clipped text and
   pacing. Fix the warnings shown on `output/index.html` (video format, layout, verbatim, caption length).
9. **Report:** paths to the MP4s and `output/index.html`, the remaining warnings, and that nothing was
   committed. In a Codespace, explain how to download `output/` (right-click, then **Download**).

After a caption-only edit, run `node "$CLI" index --project …` instead of re-rendering.
