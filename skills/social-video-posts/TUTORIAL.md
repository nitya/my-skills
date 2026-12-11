# Tutorial: your first social videos

In about 30 minutes, you'll render short videos from a sample notebook, change their theme, layout and
on-screen content, write captions, and then make a video from your own repo. Everything runs in a
GitHub Codespace, so you don't install anything on your computer.

You need a GitHub account that can create Codespaces. GitHub Copilot is optional (step 11).

The example is a small weather notebook in
[`examples/social-video-posts/weather-demo`](../../examples/social-video-posts/weather-demo/). Its cells
already contain their output, so nothing is run and no AI model is called. The videos only show what's
saved in the notebook.

## 1. Open a Codespace

1. On the [my-skills repo](https://github.com/nitya/my-skills) page, select **Code** → **Codespaces** →
   **…** → **New with options**.
2. Choose the branch (usually `main`) and a **4-core** machine type. Smaller machines work, but render
   more slowly. Select **Create codespace**.
3. Wait for setup to finish. The first time, it takes several minutes to install ffmpeg, a browser for
   rendering, and fonts.

When VS Code opens in your browser, open a terminal (**Terminal** → **New Terminal**) and run these
commands. Every command in this tutorial runs from the repo root, which is where new terminals start.

```bash
CLI=skills/social-video-posts/engine/cli.mjs
DEMO=examples/social-video-posts/weather-demo/social
node $CLI doctor
```

Every line should show ✅. If one shows ❌, run `node $CLI setup`, then `doctor` again.

> [!TIP]
> If you open a new terminal, run the `CLI=` and `DEMO=` lines again.

## 2. Look at the example

```text
examples/social-video-posts/weather-demo/
├── weather.ipynb                 the notebook, with saved output (open it; don't run it)
├── site/index.html               a small web page that one video screenshots
└── social/                       everything the skill uses
    ├── social.config.json        project settings: title, theme, default text, layouts, hooks
    ├── theme.json                theme changes: starts from "neutral", with a teal accent
    ├── posts/
    │   ├── 01-summary-to-chart.json   video 1: summary numbers, then a chart
    │   └── 02-readme-to-board.json    video 2: README text, then a web page screenshot
    ├── captions/                 social copy and alt text for each video
    └── hooks/shot-site.mjs       a script that screenshots site/index.html before rendering
```

You write the files in `social/`. The skill creates two more folders in it, `output/` and `.work/`,
which Git ignores.

## 3. Render your first video

```bash
node $CLI render --project $DEMO --post 01 --layout h
```

`--post 01` renders only the post whose file name contains `01`, and `--layout h` makes only the
landscape (16:9) version. It takes 20 to 40 seconds. The first line of output shows a screenshot script
running; video 2 uses it.

The video is `examples/social-video-posts/weather-demo/social/output/01-summary-to-chart.mp4`. Select it
in the Explorer to play it.

## 4. Open the review page

```bash
python3 -m http.server 8000 --directory $DEMO/output
```

Select **Open in Browser** in the notification (or open the **Ports** tab and select the globe icon next
to port 8000). The review page shows, for each video:

- the video itself, with its size, length and whether it has audio
- **✓ checks pass**, or a ⚠️ list of problems (wrong format, clipped text, code that doesn't match the
  notebook)
- a **contact sheet**: a grid of frames from the whole video, for a quick visual check
- the caption, with LinkedIn word and X/Bluesky character counts

Press **Ctrl+C** in the terminal to stop the server when you're done. Run the same command whenever you
want to see the page again.

## 5. Preview with stills

A still is one frame saved as an image. It takes about a second, while a video takes half a minute, so
use stills while you're making changes.

```bash
node $CLI still --project $DEMO --post 01 --layout h --at 3,6.5,12
```

This writes `01-summary-to-chart-3s.png`, `-6.5s.png` and `-12s.png` to `$DEMO/output/stills/`. Select
them in the Explorer. `still` also runs every check and prints ⚠️ for any problem it finds.

## 6. Change the theme

A theme sets the colors, fonts and motion. There are four built-in themes (`node $CLI themes` lists them):

| Theme | Look |
| --- | --- |
| `neutral` | Light and brand-free |
| `microsoft-ai` | Warm parchment and deep teal |
| `microsoft-foundry` | Cool indigo |
| `microsoft-ignite` | Dark navy with neon accents |
| `model-mondays` | Dark teal hexagon texture, teal headlines and the color-splash logo |

**Try one for a single run** with `--theme`:

```bash
node $CLI still --project $DEMO --post 01 --layout h --at 12 --theme microsoft-ignite
```

The background and fonts change, but the accent is still teal: `social/theme.json` changes the accent
color, and its changes apply on top of any theme.

**Change it for good** by editing `social/theme.json`. Replace its contents with:

```json
{ "extends": "microsoft-ignite" }
```

Run `still` again without `--theme` to see the pure Ignite look. To customize it, add only the colors you
want to change:

```json
{ "extends": "microsoft-ignite", "colors": { "accent": "#FFB000", "dot": "#FFB000" } }
```

`accent` colors the active step, the typing caret, chips and bars; `dot` colors the dot before the
eyebrow. Some themes, such as Ignite, style the headline themselves. The [README](README.md#themes)
lists every color, font and motion setting. If a project has no `theme.json`, the `theme` setting in
`social.config.json` picks the theme.

## 7. Choose the layouts

| `--layout` | Makes | Size |
| --- | --- | --- |
| `h` | `<id>.mp4` | 1920×1080, for LinkedIn and X |
| `v` | `<id>-vertical.mp4` | 1080×1920, for phones, Reels and Shorts |
| `both` | Both files | |

```bash
node $CLI still --project $DEMO --post 01 --layout v --at 12
```

The vertical layout rearranges the same content; it isn't a crop. Without `--layout`, the skill uses
`render.layout` in `social.config.json` (`both` in this example). To limit a single post, add
`"layouts": ["v"]` to it. Fields that start with `v` (such as `vh`, `vsteps` and `vpos`) apply only to
the vertical layout.

## 8. Choose what appears on screen

Each part of the frame comes from a field in the post file:

```text
┌───────────────────────────────┬──────────────────────────────────────────┐
│ ● eyebrow                     │  tabs                                    │
│ headline  (headlineAccent     │  editor: types the code in "beats"       │
│            colors one line)   │                                          │
│ body                          │                     ┌─ results ──────┐   │
│                               │                     │ chart, stats,  │   │
│ ① steps  (lit at "stepAt")    │                     │ printed lines… │   │
│ ② …                           │                     └────────────────┘   │
│ ─ footer                      │  terminal: "terminal" lines              │
│ notice (italic)               │                                          │
└───────────────────────────────┴──────────────────────────────────────────┘
```

Open `social/posts/01-summary-to-chart.json`. Times are seconds from the start of the video:

| Field | In this post |
| --- | --- |
| `duration` | The video is 16 seconds long |
| `headline`, `headlineAccent`, `body` | Two headline lines; line 1 (counting from 0) is in the accent color |
| `steps`, `stepAt` | "Summarize" lights up at 0.9 s, "Chart" at 7.4 s |
| `beats` | At 0.9 s, type all of notebook cell 2; at 7.4 s, type two lines of cell 3 |
| `terminal` | Print a command, then lines copied from the cells' saved output |
| `results` | A card of printed lines (5.9 to 7.2 s), then the saved chart (from 9.9 s) |

Only `id`, `title`, `source`, `duration`, `headline` and `beats` are required. The
[starter post](../../examples/social-video-posts/starter/social/posts/weekly-average.json) shows a
complete video with just those fields, a body and one terminal line. Eyebrow, footer and notice come
from `social.config.json` unless a post sets its own.

Try these changes, running a `still` after each one.

**a. Change the words.** Edit `headline` and `body`, and add `"notice": "Sample data. Not a forecast."`
(or `"notice": null` to hide it). Check with `--at 3`.

**b. Show a bar chart of the numbers.** Replace the first item in `results` (the `"kind": "lines"` card)
with:

```json
{ "at": 5.9, "until": 8.0, "kind": "stats", "title": "mean temperature", "unit": " °C",
  "rows": [
    { "label": "Lisbon", "from": "nb:weather.ipynb#cell-2/text", "match": "Lisbon", "pattern": "mean\\s+([\\d.]+)" },
    { "label": "Oslo", "from": "nb:weather.ipynb#cell-2/text", "match": "Oslo", "pattern": "mean\\s+([\\d.]+)" },
    { "label": "Nairobi", "from": "nb:weather.ipynb#cell-2/text", "match": "Nairobi", "pattern": "mean\\s+([\\d.]+)" }
  ] }
```

Check with `--at 7.8`. You never type the numbers. Each row finds the printed line containing `match`
in cell 2's saved output (`/text`), and `pattern` picks the number. If the notebook changes, the chart
does too. The bars fill one after another over about 2 seconds, so the card stays until 8.0 s.

**c. See the honesty check.** In the second beat, change `size=(640, 400)` to `size=(800, 400)` in
`code`, then run `still`. You'll see `⚠️ … not verbatim in nb:weather.ipynb#cell-3`: shown code must
match the notebook. Change it back. A beat without `code` types the cell exactly; `…` in `code` marks a
deliberate cut.

**d. Change the timing.** Make `duration` 18 and change the chart's `at` to 10.5. Notebook cell numbers
count from 0, including Markdown cells; `node $CLI scan --project $DEMO` lists them.

When you're happy, render the video again:

```bash
node $CLI render --project $DEMO --post 01 --layout h
```

## 9. Write the caption

Open `social/captions/01-summary-to-chart.md`. It has these sections; the review page checks them:

| Section | Guideline |
| --- | --- |
| `## LinkedIn` | 60 to 100 words: a question, what the clip shows, an honesty note, the link |
| `## X / Bluesky` | Under 280 characters, including the link |
| `## Alt text` | What's on screen, in order, for people using screen readers; say whether there's audio |
| `## Hashtags` | 3 to 5 tags |

After editing a caption, refresh the review page without re-rendering:

```bash
node $CLI index --project $DEMO
```

## 10. Show a web page with a hook

Video 2 ends with a screenshot of `site/index.html`. A *hook* creates it: `social.config.json` lists
`hooks/shot-site.mjs`, which `render` runs first. The script saves `.work/shots/site.png`, and the post
shows it with `"src": "asset:social/.work/shots/site.png"`.

```bash
node $CLI render --project $DEMO --post 02 --layout h
```

`still` and `check` don't run hooks. Run `render` once first, or they report that the screenshot is
missing.

## 11. Make videos from your own repo

Clone the repo into the `workspace/` folder, which Git ignores. Replace `OWNER/REPO` and `REPO`:

```bash
git clone https://github.com/OWNER/REPO workspace/REPO
P=workspace/REPO/social
node $CLI init --project $P --theme neutral
node $CLI scan --project $P
```

`init` creates `social/` with a config file and empty `posts/` and `captions/` folders. `scan` lists
every notebook cell with saved output, as references like `nb:labs/intro.ipynb#cell-4`.

> [!NOTE]
> A Codespace can only clone public repos and `my-skills`. For a private repo, run `unset GITHUB_TOKEN`,
> then `gh auth login`, then `gh repo clone OWNER/REPO workspace/REPO`.

**With Copilot:** open Copilot Chat in **Agent** mode and ask, for example:

> Use the social-video-posts skill (skills/social-video-posts/SKILL.md) to make one landscape video from
> cell 4 of `labs/intro.ipynb` in `workspace/REPO`. Use the neutral theme and only saved outputs. Draft
> the post and caption, show me a still, then render that post only.

Naming one notebook and cell keeps it quick. Copilot proposes the post and waits for your approval.

**By hand:** copy the starter post and caption, then edit them as in step 8:

```bash
cp examples/social-video-posts/starter/social/posts/weekly-average.json $P/posts/
cp examples/social-video-posts/starter/social/captions/weekly-average.md $P/captions/
```

In the post, set `source` and `tabs` to your notebook, set `beats[0].from` to a reference from `scan`,
and set `terminal[0].from` to the same reference with `/text` added, with `match` set to some text from
the line you want to show. Then preview and render:

```bash
node $CLI still --project $P --post weekly-average --layout h --at 7
node $CLI render --project $P --post weekly-average --layout h
```

## 12. Download your videos

Right-click `workspace/REPO/social/output` in the Explorer and select **Download**. Download before you
delete the Codespace; `workspace/` isn't saved anywhere else.

To keep the posts and captions with your repo, commit `social/` from `workspace/REPO` if you have write
access. `output/` and `.work/` are ignored, so only the small JSON and Markdown files are committed.

## Undo the tutorial changes

```bash
git checkout -- examples/social-video-posts/weather-demo
```

For every option and field, see the [README](README.md). If something goes wrong, see
[Troubleshooting](README.md#troubleshooting).
