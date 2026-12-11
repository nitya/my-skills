# social-video-posts examples

| Example | Shows | Render it (from the repo root) |
| --- | --- | --- |
| [`starter`](starter/) | The smallest complete post: one notebook cell and its printed line | `node skills/social-video-posts/engine/cli.mjs render --project examples/social-video-posts/starter/social` |
| [`weather-demo`](weather-demo/) | A saved chart, a printed-lines card, and a web page screenshot made by a hook | `npm --prefix skills/social-video-posts/engine run demo` |
| [`model-mondays/s3-e15`](model-mondays/s3-e15/) | A promo kit for a real Model Mondays episode: replay, pull quote and takeaways, from one `episode.yaml` and the transcript | `node skills/social-video-posts/engine/cli.mjs render --project examples/social-video-posts/model-mondays/s3-e15/social` |

Videos and the review page are written to each example's `social/output/` folder, which Git ignores.
To learn how to change themes, layouts and on-screen content, follow the
[tutorial](../../skills/social-video-posts/TUTORIAL.md).
