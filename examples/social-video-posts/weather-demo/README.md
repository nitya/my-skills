# Weather demo

A tiny notebook with saved output, used by the
[social-video-posts tutorial](../../../skills/social-video-posts/TUTORIAL.md).

- `social/posts/01-summary-to-chart.json` types two cells, shows the printed summary, then the chart.
- `social/posts/02-readme-to-board.json` types the *How it works* section below, then shows a screenshot
  of `site/index.html` taken by the pre-render hook in `social/hooks/shot-site.mjs`.

Render both, landscape only, from the repo root:

```bash
npm --prefix skills/social-video-posts/engine run demo -- --layout h
```

<!-- Video 2 types the next section word for word. If you edit it, re-render 02-readme-to-board. -->

## How it works

Load seven days of temperatures for three cities,
summarize them, and draw a line chart.
Everything in `weather.ipynb` is saved output:
no network, no model.
